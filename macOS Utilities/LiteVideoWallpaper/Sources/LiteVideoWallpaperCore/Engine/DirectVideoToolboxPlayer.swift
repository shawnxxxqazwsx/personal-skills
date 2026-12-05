import AVFoundation
import CoreGraphics
import CoreMedia
import CoreVideo
import Foundation
import QuartzCore

public struct DirectRingTelemetry: Equatable, Sendable {
    public var isHardwareActive: Bool
    public var presentedFrameCount: Int
    public var loopWrapCount: Int
    public var lastSeekMs: Double
    public var maxSeekMs: Double
    public var ringUnderrunCount: Int
    public var currentTimeSeconds: Double
    public var durationSeconds: Double
    public var videoWidth: Int
    public var videoHeight: Int
    public var fps: Double
    public var isPaused: Bool
    public var lastError: String?

    public init(
        isHardwareActive: Bool = false,
        presentedFrameCount: Int = 0,
        loopWrapCount: Int = 0,
        lastSeekMs: Double = 0,
        maxSeekMs: Double = 0,
        ringUnderrunCount: Int = 0,
        currentTimeSeconds: Double = 0,
        durationSeconds: Double = 0,
        videoWidth: Int = 0,
        videoHeight: Int = 0,
        fps: Double = 0,
        isPaused: Bool = false,
        lastError: String? = nil
    ) {
        self.isHardwareActive = isHardwareActive
        self.presentedFrameCount = presentedFrameCount
        self.loopWrapCount = loopWrapCount
        self.lastSeekMs = lastSeekMs
        self.maxSeekMs = maxSeekMs
        self.ringUnderrunCount = ringUnderrunCount
        self.currentTimeSeconds = currentTimeSeconds
        self.durationSeconds = durationSeconds
        self.videoWidth = videoWidth
        self.videoHeight = videoHeight
        self.fps = fps
        self.isPaused = isPaused
        self.lastError = lastError
    }
}

/// Direct VideoToolbox zero-copy 5-slot NV12 `IOSurface` ring-buffer playback engine.
///
/// Bypasses CoreMedia `CAImageQueue` completely by assigning `CALayer.contents = IOSurface` inside
/// explicit non-animated `CATransaction` commits on `@MainActor`, preventing macOS 27 WindowServer
/// desktop-layer idle freezes and eliminating `videomediaconverter` threads:
/// - **Zero-Copy Producer**: Background `DirectVTDecoder` thread reads only the first `.video` track
///   via `AVAssetReader` (`kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange` + `IOSurface`,
///   `alwaysCopiesSampleData = false`), storing raw `CVPixelBuffer`s in a 5-slot ring and releasing
///   each source `CMSampleBuffer` immediately inside `autoreleasepool`.
/// - **Double-Buffer IOSurface Keep-Alive**: Retains both `currentPresentedPixelBuffer` and
///   `previousPresentedPixelBuffer` so CoreVideo never recycles an `IOSurface` while WindowServer is
///   still scanning it out.
/// - **`.strict` High-Precision Mach Timer + Coalesced Main Commit**: A `DispatchSourceTimer` with
///   `flags: .strict` paces frames at drift-free `1/fps` intervals and hands off via a single-slot
///   coalesced `pendingPresentPixelBuffer` so the main queue never builds a backlog.
/// - **App Nap Exemption**: Holds `[.userInitiatedAllowingIdleSystemSleep, .latencyCritical]` while
///   actively playing and releases immediately (with a shutdown latch) on pause, full occlusion, or stop.
public final class DirectVideoToolboxPlayer: @unchecked Sendable {
    public static let ringCapacity: Int = 5

    private struct RingSlot {
        let pixelBuffer: CVPixelBuffer
        let ptsSeconds: Double
        let durationSeconds: Double
        let epoch: UInt64
    }

    @MainActor
    private final class OutputLayerEntry {
        let id: String
        let containerLayer: CALayer
        let surfaceLayer: CALayer
        var isOccluded: Bool

        init(id: String, containerLayer: CALayer, surfaceLayer: CALayer, isOccluded: Bool) {
            self.id = id
            self.containerLayer = containerLayer
            self.surfaceLayer = surfaceLayer
            self.isOccluded = isOccluded
        }
    }

    private struct ProbedTrackMetadata: @unchecked Sendable {
        let track: AVAssetTrack
        let durationSeconds: Double
        let fps: Double
        let preferredTransform: CGAffineTransform
        let naturalSize: CGSize
    }

    /// Producer-thread-exclusive ownership container handed off at thread startup and released in `defer`.
    private final class ProducerResources: @unchecked Sendable {
        let asset: AVURLAsset
        let videoTrack: AVAssetTrack
        var reader: AVAssetReader?
        var output: AVAssetReaderTrackOutput?

        init(
            asset: AVURLAsset,
            videoTrack: AVAssetTrack,
            reader: AVAssetReader?,
            output: AVAssetReaderTrackOutput?
        ) {
            self.asset = asset
            self.videoTrack = videoTrack
            self.reader = reader
            self.output = output
        }

        func cancelAndClear() {
            reader?.cancelReading()
            reader = nil
            output = nil
        }
    }

    // Immutable post-start playback metadata (written only on @MainActor before workers launch)
    private var preferredTransform: CGAffineTransform = .identity
    private var durationSeconds: Double = 0
    private var fps: Double = 30.0
    private var frameDurationSeconds: Double = 1.0 / 30.0
    private var bakedOverlapSeconds: Double = 0.0
    private var loopEndSeconds: Double?
    private var videoWidth: Int = 0
    private var videoHeight: Int = 0

    // Ring buffer & thread coordination (leaf lock — never nested)
    private let condition = NSCondition()
    private var ring: [RingSlot?] = Array(repeating: nil, count: DirectVideoToolboxPlayer.ringCapacity)
    private var ringHead: Int = 0
    private var ringTail: Int = 0
    private var ringCount: Int = 0
    private var ringEpoch: UInt64 = 1
    private var pendingSeekSeconds: Double?
    private var isHardwareActive: Bool = false
    private var isPausedState: Bool = false
    private var isStoppedState: Bool = false
    private var hasCompletedInitialFill: Bool = false
    private var presentedFrameCount: Int = 0
    private var loopWrapCount: Int = 0
    private var lastSeekMs: Double = 0
    private var maxSeekMs: Double = 0
    private var ringUnderrunCount: Int = 0
    private var currentTimeSeconds: Double = 0
    private var lastError: String?

    // Single-slot coalesced handoff to @MainActor (leaf lock — guarantees zero main-queue backlog)
    private let presentLock = NSLock()
    private var pendingPresentPixelBuffer: CVPixelBuffer?
    private var pendingPresentEpoch: UInt64 = 0
    private var isMainPresentScheduled: Bool = false

    // Main-actor-only output surfaces and 2-frame IOSurface scanout keep-alive
    @MainActor private var outputs: [String: OutputLayerEntry] = [:]
    @MainActor private var currentPresentedPixelBuffer: CVPixelBuffer?
    @MainActor private var previousPresentedPixelBuffer: CVPixelBuffer?

    // App Nap activity exemption + timer scheduling + shutdown latch (leaf lock)
    private let activityLock = NSLock()
    private var appNapActivity: NSObjectProtocol?
    private var isActivityShutdownLatched: Bool = false
    private var presenterTimer: DispatchSourceTimer?

    // Background workers
    private let presenterQueue = DispatchQueue(
        label: "LiteVideoWallpaper.DirectVTPresenter",
        qos: .userInteractive
    )
    private var producerThread: Thread?
    private let workersExitGroup = DispatchGroup()

    public init() {}

    deinit {
        shutdown()
    }

    public var isAppNapExemptActive: Bool {
        activityLock.lock()
        defer { activityLock.unlock() }
        return appNapActivity != nil
    }

    // MARK: - Pure Loop-Bound Math (Unit-Tested)

    /// Computes exact loop cutoff for baked overlap files (`_ol1000_`/`_ol500_`):
    /// `max(frameDuration, (duration - bakedOverlap) - frameDuration * 0.5)` when overlap is active,
    /// or `nil` to read through natural EOF.
    public static func computeLoopEndSeconds(
        duration: Double,
        fps: Double,
        bakedOverlapSeconds: Double
    ) -> Double? {
        guard duration.isFinite, duration > 0 else { return nil }
        let safeFps = (fps.isFinite && fps >= 1.0 && fps <= 240.0) ? fps : 30.0
        let frameDur = 1.0 / safeFps
        guard bakedOverlapSeconds.isFinite,
              bakedOverlapSeconds > 0.05,
              duration > bakedOverlapSeconds + 0.5 else {
            return nil
        }
        return max(frameDur, (duration - bakedOverlapSeconds) - frameDur * 0.5)
    }

    // MARK: - Output Layer Management (@MainActor)

    @MainActor
    public func attachOutput(id: String, to containerLayer: CALayer, occluded: Bool = false) {
        if let existing = outputs[id] {
            if existing.containerLayer === containerLayer {
                updateOutputBounds(id: id, bounds: containerLayer.bounds)
                setOutputOccluded(id: id, occluded: occluded)
                return
            }
            detachOutput(id: id)
        }

        let layer = Self.makeSurfaceLayer()
        let entry = OutputLayerEntry(
            id: id,
            containerLayer: containerLayer,
            surfaceLayer: layer,
            isOccluded: occluded
        )
        outputs[id] = entry

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        Self.applyLayout(to: layer, in: containerLayer.bounds, preferredTransform: preferredTransform)
        layer.zPosition = 1
        layer.opacity = 1.0
        layer.isHidden = occluded
        if !occluded, let pb = currentPresentedPixelBuffer,
           let surfaceRef = CVPixelBufferGetIOSurface(pb)?.takeUnretainedValue() {
            layer.contents = surfaceRef
        } else {
            layer.contents = nil
        }
        containerLayer.addSublayer(layer)
        CATransaction.commit()
    }

    @MainActor
    public func detachOutput(id: String) {
        guard let entry = outputs.removeValue(forKey: id) else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        entry.surfaceLayer.contents = nil
        entry.surfaceLayer.removeFromSuperlayer()
        CATransaction.commit()
    }

    @MainActor
    public func updateOutputBounds(id: String, bounds: CGRect) {
        guard let entry = outputs[id] else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        Self.applyLayout(to: entry.surfaceLayer, in: bounds, preferredTransform: preferredTransform)
        CATransaction.commit()
    }

    @MainActor
    public func setOutputOccluded(id: String, occluded: Bool) {
        guard let entry = outputs[id], entry.isOccluded != occluded else { return }
        entry.isOccluded = occluded

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if occluded {
            entry.surfaceLayer.isHidden = true
            entry.surfaceLayer.contents = nil
        } else {
            if let pb = currentPresentedPixelBuffer,
               let surfaceRef = CVPixelBufferGetIOSurface(pb)?.takeUnretainedValue() {
                entry.surfaceLayer.contents = surfaceRef
            }
            entry.surfaceLayer.isHidden = false
        }
        CATransaction.commit()
    }

    @MainActor
    public func surfaceLayer(for id: String) -> CALayer? {
        outputs[id]?.surfaceLayer
    }

    @MainActor
    public func syncAllOutputsVisualState() {
        let surfaceRef: AnyObject? = currentPresentedPixelBuffer.flatMap {
            CVPixelBufferGetIOSurface($0)?.takeUnretainedValue()
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for entry in outputs.values where !entry.isOccluded {
            Self.applyLayout(
                to: entry.surfaceLayer,
                in: entry.containerLayer.bounds,
                preferredTransform: preferredTransform
            )
            entry.surfaceLayer.zPosition = 1
            entry.surfaceLayer.opacity = 1.0
            entry.surfaceLayer.isHidden = false
            if let surfaceRef {
                entry.surfaceLayer.contents = surfaceRef
            }
        }
        CATransaction.commit()
    }

    // MARK: - Lifecycle: Start / Pause / Seek / Telemetry / Shutdown

    /// Synchronously opens `AVAssetReader`, verifies zero-copy `IOSurface` decoding on frame 0,
    /// commits frame 0 directly to all visible `CALayer`s, primes the 5-slot ring buffer, and
    /// launches the Producer thread and `.strict` Mach Presenter timer.
    @MainActor
    public func tryStart(url: URL, bakedOverlapSeconds: Double = 0.0, startPaused: Bool = false) -> Bool {
        shutdown()

        guard FileManager.default.fileExists(atPath: url.path) else {
            setLastError("Video file does not exist: \(url.path)")
            return false
        }

        let urlAsset = AVURLAsset(
            url: url,
            options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
        )

        guard let probed = Self.loadVideoTrackMetadataSynchronously(asset: urlAsset) else {
            setLastError("No readable video track found in \(url.lastPathComponent)")
            return false
        }

        let frameDurSec = 1.0 / probed.fps

        self.preferredTransform = probed.preferredTransform
        self.durationSeconds = probed.durationSeconds
        self.fps = probed.fps
        self.frameDurationSeconds = frameDurSec
        self.bakedOverlapSeconds = bakedOverlapSeconds
        self.loopEndSeconds = Self.computeLoopEndSeconds(
            duration: probed.durationSeconds,
            fps: probed.fps,
            bakedOverlapSeconds: bakedOverlapSeconds
        )

        // Open initial AVAssetReader and synchronously decode frame 0 to verify IOSurface zero-copy.
        guard let (reader, output) = Self.createReader(asset: urlAsset, track: probed.track, startSeconds: 0.0) else {
            setLastError("AVAssetReader failed to start for \(url.lastPathComponent)")
            return false
        }

        var firstPixelBuffer: CVPixelBuffer?
        var firstPtsSeconds: Double = 0.0
        var ioSurfaceBacked = false
        var firstWidth = Int(abs(probed.naturalSize.width))
        var firstHeight = Int(abs(probed.naturalSize.height))

        autoreleasepool {
            if let raw = output.copyNextSampleBuffer(),
               let pixelBuffer = CMSampleBufferGetImageBuffer(raw) {
                ioSurfaceBacked = (CVPixelBufferGetIOSurface(pixelBuffer) != nil)
                if ioSurfaceBacked {
                    firstWidth = CVPixelBufferGetWidth(pixelBuffer)
                    firstHeight = CVPixelBufferGetHeight(pixelBuffer)
                    let pts = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(raw))
                    firstPtsSeconds = (pts.isFinite && pts >= 0) ? pts : 0.0
                    firstPixelBuffer = pixelBuffer
                }
            }
        }

        guard ioSurfaceBacked, let frame0PixelBuffer = firstPixelBuffer else {
            reader.cancelReading()
            setLastError("First decoded frame is not IOSurface-backed hardware NV12")
            return false
        }

        self.videoWidth = firstWidth
        self.videoHeight = firstHeight

        // Apply layout and immediately paint frame 0's IOSurface to all visible outputs (zero black flash).
        self.previousPresentedPixelBuffer = nil
        self.currentPresentedPixelBuffer = frame0PixelBuffer
        let frame0Surface = CVPixelBufferGetIOSurface(frame0PixelBuffer)?.takeUnretainedValue()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for entry in outputs.values {
            Self.applyLayout(
                to: entry.surfaceLayer,
                in: entry.containerLayer.bounds,
                preferredTransform: preferredTransform
            )
            entry.surfaceLayer.isHidden = entry.isOccluded
            entry.surfaceLayer.contents = entry.isOccluded ? nil : frame0Surface
        }
        CATransaction.commit()

        presentLock.lock()
        pendingPresentPixelBuffer = nil
        pendingPresentEpoch = 1
        isMainPresentScheduled = false
        presentLock.unlock()

        condition.lock()
        ring = Array(repeating: nil, count: Self.ringCapacity)
        ringHead = 0
        ringTail = 0
        ringCount = 0
        ringEpoch = 1
        pendingSeekSeconds = nil
        isStoppedState = false
        isPausedState = startPaused
        isHardwareActive = true
        hasCompletedInitialFill = false
        presentedFrameCount = 1
        loopWrapCount = 0
        lastSeekMs = 0
        maxSeekMs = 0
        ringUnderrunCount = 0
        currentTimeSeconds = firstPtsSeconds
        lastError = nil
        condition.unlock()

        // Transfer exclusive ownership of reader/output to ProducerResources and prefill 4 lookahead slots.
        let producerResources = ProducerResources(
            asset: urlAsset,
            videoTrack: probed.track,
            reader: reader,
            output: output
        )
        prefillInitialRingSlots(using: producerResources, targetCount: min(4, Self.ringCapacity))

        // Create `.strict` Mach-timed DispatchSourceTimer on `.userInteractive` queue.
        let exitGroup = workersExitGroup
        let timer = DispatchSource.makeTimerSource(flags: .strict, queue: presenterQueue)
        exitGroup.enter()
        timer.setCancelHandler {
            exitGroup.leave()
        }
        timer.setEventHandler { [weak self] in
            self?.handlePresenterTick()
        }

        activityLock.lock()
        isActivityShutdownLatched = false
        presenterTimer = timer
        activityLock.unlock()

        setActiveSchedulingAndAppNap(active: !startPaused)
        timer.resume()

        // Launch Producer thread with guaranteed exitGroup balance and exclusive resource cleanup.
        exitGroup.enter()
        let prod = Thread { [weak self] in
            defer {
                producerResources.cancelAndClear()
                exitGroup.leave()
            }
            self?.producerLoop(resources: producerResources)
        }
        prod.name = "LiteVideoWallpaper.DirectVTDecoder"
        prod.qualityOfService = .userInitiated
        self.producerThread = prod
        prod.start()

        return true
    }

    public func setPaused(_ paused: Bool) {
        condition.lock()
        guard !isStoppedState, isPausedState != paused else {
            condition.unlock()
            return
        }
        isPausedState = paused
        condition.broadcast()
        condition.unlock()

        setActiveSchedulingAndAppNap(active: !paused)
    }

    public func seek(to seconds: Double) {
        let clamped: Double
        if durationSeconds > 0 {
            let maxSeek = max(0.0, (loopEndSeconds ?? durationSeconds) - frameDurationSeconds)
            clamped = min(max(0.0, seconds.isFinite ? seconds : 0.0), maxSeek)
        } else {
            clamped = max(0.0, seconds.isFinite ? seconds : 0.0)
        }

        condition.lock()
        guard !isStoppedState else {
            condition.unlock()
            return
        }
        ringEpoch &+= 1
        let nextEpoch = ringEpoch
        for idx in 0..<Self.ringCapacity {
            ring[idx] = nil
        }
        ringHead = 0
        ringTail = 0
        ringCount = 0
        hasCompletedInitialFill = false
        pendingSeekSeconds = clamped
        currentTimeSeconds = clamped
        condition.broadcast()
        condition.unlock()

        presentLock.lock()
        pendingPresentPixelBuffer = nil
        pendingPresentEpoch = nextEpoch
        presentLock.unlock()
    }

    public func telemetry() -> DirectRingTelemetry {
        condition.lock()
        defer { condition.unlock() }
        return DirectRingTelemetry(
            isHardwareActive: isHardwareActive && !isStoppedState,
            presentedFrameCount: presentedFrameCount,
            loopWrapCount: loopWrapCount,
            lastSeekMs: lastSeekMs,
            maxSeekMs: maxSeekMs,
            ringUnderrunCount: ringUnderrunCount,
            currentTimeSeconds: currentTimeSeconds,
            durationSeconds: durationSeconds,
            videoWidth: videoWidth,
            videoHeight: videoHeight,
            fps: fps,
            isPaused: isPausedState,
            lastError: lastError
        )
    }

    public func shutdown() {
        condition.lock()
        let hadWorkers = (producerThread != nil || isHardwareActive)
        isStoppedState = true
        isHardwareActive = false
        condition.broadcast()
        condition.unlock()

        let timerToCancel = latchShutdownAndDetachTimer()
        timerToCancel?.cancel()

        presentLock.lock()
        pendingPresentPixelBuffer = nil
        presentLock.unlock()

        if hadWorkers || timerToCancel != nil {
            _ = workersExitGroup.wait(timeout: .now() + 1.5)
        }

        producerThread = nil

        // Producer exclusively owns and tears down AVAssetReader/Output in its own `defer`.
        condition.lock()
        for idx in 0..<Self.ringCapacity {
            ring[idx] = nil
        }
        ringHead = 0
        ringTail = 0
        ringCount = 0
        condition.unlock()
    }

    @MainActor
    public func detachAllOutputsAndShutdown() {
        shutdown()
        let allEntries = Array(outputs.values)
        outputs.removeAll()
        currentPresentedPixelBuffer = nil
        previousPresentedPixelBuffer = nil

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for entry in allEntries {
            entry.surfaceLayer.contents = nil
            entry.surfaceLayer.removeFromSuperlayer()
        }
        CATransaction.commit()
    }

    // MARK: - Producer & Strict-Timer Presenter

    private func prefillInitialRingSlots(using resources: ProducerResources, targetCount: Int) {
        guard targetCount > 0 else { return }
        for _ in 0..<targetCount {
            var slot: RingSlot?
            var reachedEnd = false
            autoreleasepool {
                guard let raw = resources.output?.copyNextSampleBuffer() else {
                    reachedEnd = true
                    return
                }
                let pts = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(raw))
                let safePts = (pts.isFinite && pts >= 0) ? pts : 0.0
                if let loopEnd = loopEndSeconds, safePts >= loopEnd {
                    reachedEnd = true
                    return
                }
                guard let pb = CMSampleBufferGetImageBuffer(raw) else { return }
                let rawDur = CMTimeGetSeconds(CMSampleBufferGetDuration(raw))
                let safeDur = (rawDur.isFinite && rawDur > 0.002 && rawDur < 1.0)
                    ? rawDur
                    : frameDurationSeconds
                slot = RingSlot(pixelBuffer: pb, ptsSeconds: safePts, durationSeconds: safeDur, epoch: 1)
            }
            if reachedEnd { break }
            if let slot {
                condition.lock()
                if ringCount < Self.ringCapacity {
                    ring[ringTail] = slot
                    ringTail = (ringTail + 1) % Self.ringCapacity
                    ringCount += 1
                }
                condition.unlock()
            }
        }
        condition.lock()
        hasCompletedInitialFill = true
        condition.unlock()
    }

    private func producerLoop(resources: ProducerResources) {
        var consecutiveReopenFailures = 0

        while true {
            condition.lock()
            while !isStoppedState && (isPausedState || (ringCount >= Self.ringCapacity && pendingSeekSeconds == nil)) {
                condition.wait()
            }
            if isStoppedState {
                condition.unlock()
                break
            }
            let requestedSeek = pendingSeekSeconds
            pendingSeekSeconds = nil
            let currentEpoch = ringEpoch
            condition.unlock()

            if let seekSec = requestedSeek {
                if Self.reopenReader(resources: resources, from: seekSec) {
                    consecutiveReopenFailures = 0
                } else {
                    consecutiveReopenFailures += 1
                    if consecutiveReopenFailures >= 5 {
                        failEngineFromProducer("AVAssetReader failed repeatedly during seek")
                        break
                    }
                    Thread.sleep(forTimeInterval: 0.05)
                    continue
                }
            }

            var producedSlot: RingSlot?
            var shouldWrap = false

            autoreleasepool {
                guard let output = resources.output else {
                    shouldWrap = true
                    return
                }
                guard let raw = output.copyNextSampleBuffer() else {
                    shouldWrap = true
                    return
                }
                let pts = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(raw))
                let safePts = (pts.isFinite && pts >= 0) ? pts : 0.0

                if let loopEnd = loopEndSeconds, safePts >= loopEnd {
                    // Discard baked overlap duplicate tail frame and wrap seamlessly to 0.0s.
                    shouldWrap = true
                    return
                }

                guard let pb = CMSampleBufferGetImageBuffer(raw) else {
                    return
                }
                let rawDur = CMTimeGetSeconds(CMSampleBufferGetDuration(raw))
                let safeDur = (rawDur.isFinite && rawDur > 0.002 && rawDur < 1.0)
                    ? rawDur
                    : frameDurationSeconds
                producedSlot = RingSlot(
                    pixelBuffer: pb,
                    ptsSeconds: safePts,
                    durationSeconds: safeDur,
                    epoch: currentEpoch
                )
            }

            if shouldWrap {
                let wrapStart = CACurrentMediaTime()
                let reopened = Self.reopenReader(resources: resources, from: 0.0)
                let seekMs = (CACurrentMediaTime() - wrapStart) * 1000.0

                condition.lock()
                if reopened {
                    consecutiveReopenFailures = 0
                    loopWrapCount += 1
                    lastSeekMs = seekMs
                    if seekMs > maxSeekMs {
                        maxSeekMs = seekMs
                    }
                    condition.unlock()
                } else {
                    consecutiveReopenFailures += 1
                    lastError = "AVAssetReader reopen failed on loop wrap"
                    if consecutiveReopenFailures >= 5 {
                        isHardwareActive = false
                        isStoppedState = true
                        condition.broadcast()
                        condition.unlock()
                        parkTimerAndLatchShutdown()
                        break
                    }
                    condition.unlock()
                    Thread.sleep(forTimeInterval: 0.05)
                }
                continue
            }

            guard let slot = producedSlot else {
                continue
            }

            condition.lock()
            while !isStoppedState && ringCount >= Self.ringCapacity && pendingSeekSeconds == nil {
                condition.wait()
            }
            if !isStoppedState && slot.epoch == ringEpoch && ringCount < Self.ringCapacity {
                let wasEmpty = (ringCount == 0)
                ring[ringTail] = slot
                ringTail = (ringTail + 1) % Self.ringCapacity
                ringCount += 1
                hasCompletedInitialFill = true
                if wasEmpty {
                    condition.broadcast()
                }
            }
            condition.unlock()
        }
    }

    private func failEngineFromProducer(_ message: String) {
        condition.lock()
        lastError = message
        isHardwareActive = false
        isStoppedState = true
        condition.broadcast()
        condition.unlock()
        parkTimerAndLatchShutdown()
    }

    /// Invoked on `presenterQueue` by the `.strict` Mach repeating timer at exact `1/fps` cadence.
    private func handlePresenterTick() {
        condition.lock()
        guard !isStoppedState && !isPausedState else {
            condition.unlock()
            return
        }

        if ringCount == 0 {
            let waitBudget = hasCompletedInitialFill
                ? min(0.015, frameDurationSeconds * 0.5)
                : min(0.050, frameDurationSeconds * 1.5)
            let waitDeadline = CACurrentMediaTime() + waitBudget
            while !isStoppedState && !isPausedState && ringCount == 0 {
                let remWait = waitDeadline - CACurrentMediaTime()
                if remWait <= 0.0005 { break }
                _ = condition.wait(until: Date(timeIntervalSinceNow: remWait))
            }
            if isStoppedState || isPausedState {
                condition.unlock()
                return
            }
            if ringCount == 0 {
                if hasCompletedInitialFill {
                    ringUnderrunCount += 1
                }
                condition.unlock()
                return
            }
        }

        guard let slot = ring[ringHead] else {
            ringCount = max(0, ringCount - 1)
            ringHead = (ringHead + 1) % Self.ringCapacity
            condition.broadcast()
            condition.unlock()
            return
        }

        let wasFull = (ringCount >= Self.ringCapacity)
        ring[ringHead] = nil
        ringHead = (ringHead + 1) % Self.ringCapacity
        ringCount -= 1
        let activeEpoch = ringEpoch
        currentTimeSeconds = slot.ptsSeconds
        presentedFrameCount += 1
        if wasFull {
            condition.broadcast()
        }
        condition.unlock()

        enqueuePixelBufferForMainCommit(slot.pixelBuffer, epoch: activeEpoch)
    }

    /// Single-slot coalescing handoff to `@MainActor`: at most one commit block is ever queued on
    /// `DispatchQueue.main`, preventing backlog under main-thread UI pressure.
    private func enqueuePixelBufferForMainCommit(_ pixelBuffer: CVPixelBuffer, epoch: UInt64) {
        presentLock.lock()
        pendingPresentPixelBuffer = pixelBuffer
        pendingPresentEpoch = epoch
        let shouldSchedule = !isMainPresentScheduled
        if shouldSchedule {
            isMainPresentScheduled = true
        }
        presentLock.unlock()

        if shouldSchedule {
            DispatchQueue.main.async { [weak self] in
                self?.drainPendingFrameOnMain()
            }
        }
    }

    @MainActor
    private func drainPendingFrameOnMain() {
        presentLock.lock()
        let pixelBuffer = pendingPresentPixelBuffer
        let frameEpoch = pendingPresentEpoch
        pendingPresentPixelBuffer = nil
        isMainPresentScheduled = false
        presentLock.unlock()

        guard let pixelBuffer else { return }

        condition.lock()
        let valid = !isStoppedState && frameEpoch == ringEpoch
        condition.unlock()
        guard valid else { return }

        // Retain both current and previous CVPixelBuffers so WindowServer scanout never tears.
        previousPresentedPixelBuffer = currentPresentedPixelBuffer
        currentPresentedPixelBuffer = pixelBuffer

        guard let surfaceRef = CVPixelBufferGetIOSurface(pixelBuffer)?.takeUnretainedValue() else {
            return
        }

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for entry in outputs.values where !entry.isOccluded {
            entry.surfaceLayer.contents = surfaceRef
            entry.surfaceLayer.isHidden = false
        }
        CATransaction.commit()
    }

    // MARK: - App Nap & `.strict` Timer Control (Shutdown-Latched)

    private func setActiveSchedulingAndAppNap(active: Bool) {
        activityLock.lock()
        if active {
            guard !isActivityShutdownLatched else {
                activityLock.unlock()
                return
            }
            if appNapActivity == nil {
                appNapActivity = ProcessInfo.processInfo.beginActivity(
                    options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical],
                    reason: "LiteVideoWallpaper active desktop playback"
                )
            }
            if let timer = presenterTimer {
                let intervalNs = max(1_000_000, Int((frameDurationSeconds * 1_000_000_000.0).rounded()))
                timer.schedule(
                    deadline: .now() + .nanoseconds(intervalNs),
                    repeating: .nanoseconds(intervalNs),
                    leeway: .microseconds(500)
                )
            }
        } else {
            presenterTimer?.schedule(deadline: .distantFuture)
            if let token = appNapActivity {
                ProcessInfo.processInfo.endActivity(token)
                appNapActivity = nil
            }
        }
        activityLock.unlock()
    }

    private func parkTimerAndLatchShutdown() {
        activityLock.lock()
        isActivityShutdownLatched = true
        presenterTimer?.schedule(deadline: .distantFuture)
        if let token = appNapActivity {
            ProcessInfo.processInfo.endActivity(token)
            appNapActivity = nil
        }
        activityLock.unlock()
    }

    private func latchShutdownAndDetachTimer() -> DispatchSourceTimer? {
        activityLock.lock()
        isActivityShutdownLatched = true
        let timer = presenterTimer
        presenterTimer = nil
        timer?.schedule(deadline: .distantFuture)
        if let token = appNapActivity {
            ProcessInfo.processInfo.endActivity(token)
            appNapActivity = nil
        }
        activityLock.unlock()
        return timer
    }

    // MARK: - AVAssetReader & Layer Helpers

    private static func reopenReader(resources: ProducerResources, from startSeconds: Double) -> Bool {
        resources.reader?.cancelReading()
        resources.reader = nil
        resources.output = nil

        guard let (newReader, newOutput) = createReader(
            asset: resources.asset,
            track: resources.videoTrack,
            startSeconds: startSeconds
        ) else {
            return false
        }
        resources.reader = newReader
        resources.output = newOutput
        return true
    }

    private static func createReader(
        asset: AVURLAsset,
        track: AVAssetTrack,
        startSeconds: Double
    ) -> (AVAssetReader, AVAssetReaderTrackOutput)? {
        guard let reader = try? AVAssetReader(asset: asset) else { return nil }
        if startSeconds > 0.001 {
            let start = CMTime(seconds: startSeconds, preferredTimescale: 600)
            reader.timeRange = CMTimeRange(start: start, duration: .positiveInfinity)
        }

        let outputSettings: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
            kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any]
        ]
        let trackOutput = AVAssetReaderTrackOutput(track: track, outputSettings: outputSettings)
        trackOutput.alwaysCopiesSampleData = false
        trackOutput.supportsRandomAccess = false

        guard reader.canAdd(trackOutput) else { return nil }
        reader.add(trackOutput)
        guard reader.startReading() else { return nil }
        return (reader, trackOutput)
    }

    private static func loadVideoTrackMetadataSynchronously(asset: AVURLAsset) -> ProbedTrackMetadata? {
        let sem = DispatchSemaphore(value: 0)
        final class Box: @unchecked Sendable {
            var value: ProbedTrackMetadata?
        }
        let box = Box()

        Task.detached(priority: .userInitiated) {
            defer { sem.signal() }
            do {
                let (tracks, rawDuration) = try await asset.load(.tracks, .duration)
                guard let videoTrack = tracks.first(where: { $0.mediaType == .video }) else {
                    return
                }
                let (naturalSize, transform, nominalFps) = try await videoTrack.load(
                    .naturalSize,
                    .preferredTransform,
                    .nominalFrameRate
                )
                let durSec = CMTimeGetSeconds(rawDuration)
                guard durSec.isFinite, durSec > 0 else { return }
                let resolvedFps = (nominalFps.isFinite && nominalFps >= 1.0 && nominalFps <= 240.0)
                    ? Double(nominalFps)
                    : 30.0
                box.value = ProbedTrackMetadata(
                    track: videoTrack,
                    durationSeconds: durSec,
                    fps: resolvedFps,
                    preferredTransform: transform,
                    naturalSize: naturalSize
                )
            } catch {
                box.value = nil
            }
        }

        guard sem.wait(timeout: .now() + 5.0) == .success else { return nil }
        return box.value
    }

    private static func makeSurfaceLayer() -> CALayer {
        let layer = CALayer()
        layer.contentsGravity = .resizeAspectFill
        layer.isOpaque = true
        layer.backgroundColor = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
        layer.masksToBounds = true
        layer.actions = [
            "contents": NSNull(),
            "bounds": NSNull(),
            "position": NSNull(),
            "transform": NSNull(),
            "hidden": NSNull(),
            "opacity": NSNull(),
            "zPosition": NSNull()
        ]
        return layer
    }

    private static func applyLayout(
        to layer: CALayer,
        in containerBounds: CGRect,
        preferredTransform: CGAffineTransform
    ) {
        let rotationOnly = CGAffineTransform(
            a: preferredTransform.a,
            b: preferredTransform.b,
            c: preferredTransform.c,
            d: preferredTransform.d,
            tx: 0,
            ty: 0
        )
        let isIdentity =
            abs(rotationOnly.a - 1.0) < 1e-4 &&
            abs(rotationOnly.b) < 1e-4 &&
            abs(rotationOnly.c) < 1e-4 &&
            abs(rotationOnly.d - 1.0) < 1e-4

        if isIdentity {
            layer.transform = CATransform3DIdentity
            layer.frame = containerBounds
        } else {
            let isQuarterTurn = abs(rotationOnly.a) < 1e-4 && abs(rotationOnly.d) < 1e-4
            let targetSize = isQuarterTurn
                ? CGSize(width: containerBounds.height, height: containerBounds.width)
                : containerBounds.size
            layer.transform = CATransform3DIdentity
            layer.bounds = CGRect(origin: .zero, size: targetSize)
            layer.position = CGPoint(x: containerBounds.midX, y: containerBounds.midY)
            layer.setAffineTransform(rotationOnly)
        }
    }

    private func setLastError(_ message: String) {
        condition.lock()
        lastError = message
        condition.unlock()
    }
}
