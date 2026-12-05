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

/// Direct VideoToolbox zero-copy 5-slot NV12 IOSurface ring-buffer playback engine.
///
/// Mirrors Windows `DirectDxvaPlayer.cs` on macOS / Apple Silicon:
/// - Background Producer thread exclusively owns `AVAssetReader` + `AVAssetReaderTrackOutput`
///   (first `.video` track only, NV12 IOSurface, `alwaysCopiesSampleData = false`, zero audio).
/// - Decoded `CVPixelBuffer`s are wrapped zero-copy into immediate `CMSampleBuffer`s inside a
///   5-slot ring buffer, releasing the source sample immediately to prevent VideoToolbox pool starvation.
/// - Background Presenter thread paces frames on a drift-free monotonic `while` deadline loop
///   and enqueues the exact same zero-copy `CMSampleBuffer` to every non-occluded display's
///   `AVSampleBufferDisplayLayer` serialized per-output via `renderLock`.
/// - On loop end (or `_ol1000_`/`_ol500_` baked overlap cutoff), Producer re-opens `AVAssetReader`
///   at `0.0s` (~5–20ms) while Presenter drains the remaining 4–5 buffered frames (~133–167ms) for
///   0-drop, 0-underrun, 0-layer-swap seamless looping.
public final class DirectVideoToolboxPlayer: @unchecked Sendable {
    public static let ringCapacity: Int = 5

    private struct RingSlot {
        let sampleBuffer: CMSampleBuffer
        let ptsSeconds: Double
        let durationSeconds: Double
        let epoch: UInt64
    }

    private final class OutputLayerEntry {
        let id: String
        let containerLayer: CALayer
        let displayLayer: AVSampleBufferDisplayLayer
        /// Serializes all `AVSampleBufferDisplayLayer` `enqueue`/`flush` calls and occlusion/detach state.
        let renderLock = NSLock()
        var isOccluded: Bool
        var isDetached: Bool = false
        var lastEnqueuedSequence: UInt64 = 0

        init(id: String, containerLayer: CALayer, displayLayer: AVSampleBufferDisplayLayer, isOccluded: Bool) {
            self.id = id
            self.containerLayer = containerLayer
            self.displayLayer = displayLayer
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
        var cachedFormatDescription: CMVideoFormatDescription?

        init(
            asset: AVURLAsset,
            videoTrack: AVAssetTrack,
            reader: AVAssetReader?,
            output: AVAssetReaderTrackOutput?,
            cachedFormatDescription: CMVideoFormatDescription?
        ) {
            self.asset = asset
            self.videoTrack = videoTrack
            self.reader = reader
            self.output = output
            self.cachedFormatDescription = cachedFormatDescription
        }

        func cancelAndClear() {
            reader?.cancelReading()
            reader = nil
            output = nil
            cachedFormatDescription = nil
        }
    }

    // Immutable post-start playback metadata (written only before threads launch)
    private var preferredTransform: CGAffineTransform = .identity
    private var durationSeconds: Double = 0
    private var fps: Double = 30.0
    private var frameDurationSeconds: Double = 1.0 / 30.0
    private var bakedOverlapSeconds: Double = 0.0
    private var loopEndSeconds: Double?
    private var videoWidth: Int = 0
    private var videoHeight: Int = 0

    // Ring buffer & thread coordination (protected by `condition` — leaf lock, never nested)
    private let condition = NSCondition()
    private var ring: [RingSlot?] = Array(repeating: nil, count: DirectVideoToolboxPlayer.ringCapacity)
    private var ringHead: Int = 0
    private var ringTail: Int = 0
    private var ringCount: Int = 0
    private var ringEpoch: UInt64 = 1
    private var pendingSeekSeconds: Double?
    private var needsClockReanchor: Bool = false
    private var isHardwareActive: Bool = false
    private var isPausedState: Bool = false
    private var isStoppedState: Bool = false
    private var hasCompletedInitialFill: Bool = false
    private var lastPresentedSample: CMSampleBuffer?
    private var lastPresentedSequence: UInt64 = 0
    private var presentedFrameCount: Int = 0
    private var loopWrapCount: Int = 0
    private var lastSeekMs: Double = 0
    private var maxSeekMs: Double = 0
    private var ringUnderrunCount: Int = 0
    private var currentTimeSeconds: Double = 0
    private var lastError: String?

    // Multi-display output registry (leaf lock — never held while locking `renderLock` or `condition`)
    private let outputsLock = NSLock()
    private var outputs: [String: OutputLayerEntry] = [:]

    // Worker threads
    private var producerThread: Thread?
    private var presenterThread: Thread?
    private let threadsExitGroup = DispatchGroup()

    public init() {}

    deinit {
        shutdown()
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
        outputsLock.lock()
        let existing = outputs[id]
        outputsLock.unlock()

        if let existing {
            if existing.containerLayer === containerLayer {
                updateOutputBounds(id: id, bounds: containerLayer.bounds)
                setOutputOccluded(id: id, occluded: occluded)
                return
            }
            detachOutput(id: id)
        }

        let displayLayer = Self.makeSampleBufferDisplayLayer()
        let entry = OutputLayerEntry(
            id: id,
            containerLayer: containerLayer,
            displayLayer: displayLayer,
            isOccluded: occluded
        )

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        Self.applyLayout(to: displayLayer, in: containerLayer.bounds, preferredTransform: preferredTransform)
        displayLayer.zPosition = 1
        displayLayer.opacity = 1.0
        displayLayer.isHidden = occluded
        containerLayer.addSublayer(displayLayer)
        CATransaction.commit()

        outputsLock.lock()
        outputs[id] = entry
        outputsLock.unlock()

        if !occluded {
            repaintLastSample(on: entry)
        }
    }

    @MainActor
    public func detachOutput(id: String) {
        outputsLock.lock()
        let removed = outputs.removeValue(forKey: id)
        outputsLock.unlock()

        guard let entry = removed else { return }
        entry.renderLock.lock()
        entry.isDetached = true
        entry.isOccluded = true
        Self.flushDisplayLayer(entry.displayLayer)
        entry.renderLock.unlock()

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        entry.displayLayer.removeFromSuperlayer()
        CATransaction.commit()
    }

    @MainActor
    public func updateOutputBounds(id: String, bounds: CGRect) {
        outputsLock.lock()
        let entry = outputs[id]
        outputsLock.unlock()
        guard let entry else { return }

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        Self.applyLayout(to: entry.displayLayer, in: bounds, preferredTransform: preferredTransform)
        CATransaction.commit()
    }

    @MainActor
    public func setOutputOccluded(id: String, occluded: Bool) {
        outputsLock.lock()
        let entry = outputs[id]
        outputsLock.unlock()
        guard let entry else { return }

        // Read latest presented frame before acquiring `renderLock` to preserve leaf-lock discipline.
        let latest = occluded ? nil : snapshotLastPresentedSample()

        entry.renderLock.lock()
        guard !entry.isDetached, entry.isOccluded != occluded else {
            entry.renderLock.unlock()
            return
        }
        entry.isOccluded = occluded

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        entry.displayLayer.isHidden = occluded
        CATransaction.commit()

        if occluded {
            Self.flushDisplayLayer(entry.displayLayer)
        } else if let latest, latest.sequence >= entry.lastEnqueuedSequence {
            entry.lastEnqueuedSequence = latest.sequence
            Self.enqueueSampleBuffer(latest.sample, on: entry.displayLayer)
        }
        entry.renderLock.unlock()
    }

    @MainActor
    public func displayLayer(for id: String) -> AVSampleBufferDisplayLayer? {
        outputsLock.lock()
        defer { outputsLock.unlock() }
        return outputs[id]?.displayLayer
    }

    @MainActor
    public func syncAllOutputsVisualState() {
        outputsLock.lock()
        let allEntries = Array(outputs.values)
        outputsLock.unlock()

        let latest = snapshotLastPresentedSample()

        for entry in allEntries {
            entry.renderLock.lock()
            guard !entry.isDetached, !entry.isOccluded else {
                entry.renderLock.unlock()
                continue
            }
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            Self.applyLayout(
                to: entry.displayLayer,
                in: entry.containerLayer.bounds,
                preferredTransform: preferredTransform
            )
            entry.displayLayer.isHidden = false
            entry.displayLayer.opacity = 1.0
            entry.displayLayer.zPosition = 1
            CATransaction.commit()

            if let latest, latest.sequence >= entry.lastEnqueuedSequence {
                entry.lastEnqueuedSequence = latest.sequence
                Self.enqueueSampleBuffer(latest.sample, on: entry.displayLayer)
            }
            entry.renderLock.unlock()
        }
    }

    // MARK: - Lifecycle: Start / Pause / Seek / Telemetry / Shutdown

    /// Synchronously opens `AVAssetReader`, verifies zero-copy hardware `IOSurface` decoding on
    /// frame 0, primes the initial frame to all visible outputs, and starts the Producer/Presenter threads.
    /// Returns `false` cleanly if the media cannot be hardware-decoded via `AVAssetReader` so the
    /// caller can fall back to `AVQueuePlayer` + `AVPlayerLooper`.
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

        self.preferredTransform = probed.preferredTransform
        self.durationSeconds = probed.durationSeconds
        self.fps = probed.fps
        self.frameDurationSeconds = 1.0 / probed.fps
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

        var localFormatDescription: CMVideoFormatDescription?
        var firstSlot: RingSlot?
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
                    let safePts = (pts.isFinite && pts >= 0) ? pts : 0.0
                    let rawDur = CMTimeGetSeconds(CMSampleBufferGetDuration(raw))
                    let safeDur = (rawDur.isFinite && rawDur > 0.002 && rawDur < 1.0)
                        ? rawDur
                        : self.frameDurationSeconds
                    if let wrapped = Self.wrapPixelBufferAsImmediateSampleBuffer(
                        pixelBuffer,
                        presentationTime: CMTime(seconds: safePts, preferredTimescale: 600),
                        duration: CMTime(seconds: safeDur, preferredTimescale: 600),
                        cachedFormatDescription: &localFormatDescription
                    ) {
                        firstSlot = RingSlot(
                            sampleBuffer: wrapped,
                            ptsSeconds: safePts,
                            durationSeconds: safeDur,
                            epoch: 1
                        )
                    }
                }
            }
        }

        guard ioSurfaceBacked, let primedFrame = firstSlot else {
            reader.cancelReading()
            setLastError("First decoded frame is not IOSurface-backed hardware NV12")
            return false
        }

        self.videoWidth = firstWidth
        self.videoHeight = firstHeight

        // Update display transforms on any already-attached outputs before painting frame 0.
        outputsLock.lock()
        let existingOutputs = Array(outputs.values)
        outputsLock.unlock()
        for entry in existingOutputs {
            entry.renderLock.lock()
            if !entry.isDetached {
                CATransaction.begin()
                CATransaction.setDisableActions(true)
                Self.applyLayout(
                    to: entry.displayLayer,
                    in: entry.containerLayer.bounds,
                    preferredTransform: preferredTransform
                )
                entry.displayLayer.isHidden = entry.isOccluded
                CATransaction.commit()
                entry.lastEnqueuedSequence = 0
            }
            entry.renderLock.unlock()
        }

        condition.lock()
        ring = Array(repeating: nil, count: Self.ringCapacity)
        ringHead = 0
        ringTail = 0
        ringCount = 0
        ringEpoch = 1
        pendingSeekSeconds = nil
        needsClockReanchor = false
        isStoppedState = false
        isPausedState = startPaused
        isHardwareActive = true
        hasCompletedInitialFill = false
        lastPresentedSample = primedFrame.sampleBuffer
        lastPresentedSequence = 1
        presentedFrameCount = 1
        loopWrapCount = 0
        lastSeekMs = 0
        maxSeekMs = 0
        ringUnderrunCount = 0
        currentTimeSeconds = primedFrame.ptsSeconds
        lastError = nil
        condition.unlock()

        // Present frame 0 immediately to all non-occluded outputs (zero black flash on startup).
        presentSampleBufferToVisibleOutputs(primedFrame.sampleBuffer, sequence: 1)

        // Transfer exclusive ownership of reader/output/formatDesc to ProducerResources,
        // prefill 3 lookahead slots before launching threads, then hand off to Producer thread.
        let producerResources = ProducerResources(
            asset: urlAsset,
            videoTrack: probed.track,
            reader: reader,
            output: output,
            cachedFormatDescription: localFormatDescription
        )
        prefillInitialRingSlots(using: producerResources, targetCount: min(3, Self.ringCapacity))

        // Capture `exitGroup` strongly so `leave()` ALWAYS balances `enter()`, even if `self` deallocates.
        let exitGroup = threadsExitGroup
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

        exitGroup.enter()
        let pres = Thread { [weak self] in
            defer { exitGroup.leave() }
            self?.presenterLoop()
        }
        pres.name = "LiteVideoWallpaper.DirectVTPresenter"
        pres.qualityOfService = .userInteractive

        self.producerThread = prod
        self.presenterThread = pres
        prod.start()
        pres.start()

        return true
    }

    public func setPaused(_ paused: Bool) {
        condition.lock()
        guard isPausedState != paused else {
            condition.unlock()
            return
        }
        isPausedState = paused
        if !paused {
            needsClockReanchor = true
        }
        condition.broadcast()
        condition.unlock()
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
        for idx in 0..<Self.ringCapacity {
            ring[idx] = nil
        }
        ringHead = 0
        ringTail = 0
        ringCount = 0
        hasCompletedInitialFill = false
        needsClockReanchor = true
        pendingSeekSeconds = clamped
        currentTimeSeconds = clamped
        condition.broadcast()
        condition.unlock()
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
        let wasActive = (producerThread != nil || presenterThread != nil || isHardwareActive)
        isStoppedState = true
        isHardwareActive = false
        condition.broadcast()
        condition.unlock()

        if wasActive {
            _ = threadsExitGroup.wait(timeout: .now() + 1.5)
        }

        producerThread = nil
        presenterThread = nil

        // Producer exclusively owns and tears down AVAssetReader/Output in its own `defer`.
        // Only clear condition-protected ring references here.
        condition.lock()
        for idx in 0..<Self.ringCapacity {
            ring[idx] = nil
        }
        ringHead = 0
        ringTail = 0
        ringCount = 0
        lastPresentedSample = nil
        condition.unlock()
    }

    @MainActor
    public func detachAllOutputsAndShutdown() {
        shutdown()
        outputsLock.lock()
        let allEntries = Array(outputs.values)
        outputs.removeAll()
        outputsLock.unlock()

        for entry in allEntries {
            entry.renderLock.lock()
            entry.isDetached = true
            entry.isOccluded = true
            Self.flushDisplayLayer(entry.displayLayer)
            entry.renderLock.unlock()

            CATransaction.begin()
            CATransaction.setDisableActions(true)
            entry.displayLayer.removeFromSuperlayer()
            CATransaction.commit()
        }
    }

    // MARK: - Producer & Presenter Loops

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
                if let wrapped = Self.wrapPixelBufferAsImmediateSampleBuffer(
                    pb,
                    presentationTime: CMTime(seconds: safePts, preferredTimescale: 600),
                    duration: CMTime(seconds: safeDur, preferredTimescale: 600),
                    cachedFormatDescription: &resources.cachedFormatDescription
                ) {
                    slot = RingSlot(sampleBuffer: wrapped, ptsSeconds: safePts, durationSeconds: safeDur, epoch: 1)
                }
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
                    // Discard baked overlap duplicate tail frame and wrap immediately to 0.0s.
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

                if let wrapped = Self.wrapPixelBufferAsImmediateSampleBuffer(
                    pb,
                    presentationTime: CMTime(seconds: safePts, preferredTimescale: 600),
                    duration: CMTime(seconds: safeDur, preferredTimescale: 600),
                    cachedFormatDescription: &resources.cachedFormatDescription
                ) {
                    producedSlot = RingSlot(
                        sampleBuffer: wrapped,
                        ptsSeconds: safePts,
                        durationSeconds: safeDur,
                        epoch: currentEpoch
                    )
                }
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
                // Edge-triggered wake: only signal Presenter when ring transitions empty -> non-empty,
                // eliminating spurious wakeups in steady state.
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
    }

    private func presenterLoop() {
        var nextPresentTime = CACurrentMediaTime() + frameDurationSeconds

        while true {
            condition.lock()
            while !isStoppedState && isPausedState {
                needsClockReanchor = true
                condition.wait()
            }
            if isStoppedState {
                condition.unlock()
                break
            }

            // Strict while-loop deadline pacing: guards against spurious or Producer wakeups
            // so frame cadence remains locked to the video's true FPS.
            while !isStoppedState && !isPausedState {
                if needsClockReanchor {
                    needsClockReanchor = false
                    nextPresentTime = CACurrentMediaTime()
                }
                let remaining = nextPresentTime - CACurrentMediaTime()
                if remaining <= 0.0005 {
                    break
                }
                _ = condition.wait(until: Date(timeIntervalSinceNow: remaining))
            }
            if isStoppedState || isPausedState {
                condition.unlock()
                continue
            }

            // Wait briefly if Producer is still filling after startup or seek; only count underrun if dry.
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
                    continue
                }
                if ringCount == 0 {
                    if hasCompletedInitialFill {
                        ringUnderrunCount += 1
                    }
                    nextPresentTime = CACurrentMediaTime() + frameDurationSeconds * 0.5
                    condition.unlock()
                    continue
                }
            }

            guard let slot = ring[ringHead] else {
                ringCount = max(0, ringCount - 1)
                ringHead = (ringHead + 1) % Self.ringCapacity
                condition.broadcast()
                condition.unlock()
                continue
            }

            let wasFull = (ringCount >= Self.ringCapacity)
            ring[ringHead] = nil
            ringHead = (ringHead + 1) % Self.ringCapacity
            ringCount -= 1
            lastPresentedSequence &+= 1
            let seq = lastPresentedSequence
            lastPresentedSample = slot.sampleBuffer
            currentTimeSeconds = slot.ptsSeconds
            presentedFrameCount += 1
            if wasFull {
                condition.broadcast()
            }
            condition.unlock()

            // Enqueue the zero-copy CMSampleBuffer to every non-occluded display layer under per-output renderLock.
            presentSampleBufferToVisibleOutputs(slot.sampleBuffer, sequence: seq)

            // Drift-free monotonic pacing with stall re-anchoring (> max(4 frames, 250ms)).
            let step = (slot.durationSeconds.isFinite && slot.durationSeconds > 0.002 && slot.durationSeconds < 1.0)
                ? slot.durationSeconds
                : frameDurationSeconds
            nextPresentTime += step
            let afterPresent = CACurrentMediaTime()
            let maxLag = max(frameDurationSeconds * 4.0, 0.25)
            if afterPresent - nextPresentTime > maxLag {
                nextPresentTime = afterPresent + frameDurationSeconds
            }
        }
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

    private static func wrapPixelBufferAsImmediateSampleBuffer(
        _ pixelBuffer: CVPixelBuffer,
        presentationTime: CMTime,
        duration: CMTime,
        cachedFormatDescription: inout CMVideoFormatDescription?
    ) -> CMSampleBuffer? {
        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        let pixFmt = CVPixelBufferGetPixelFormatType(pixelBuffer)

        var resolvedFormatDesc: CMVideoFormatDescription?
        if let existing = cachedFormatDescription {
            let dims = CMVideoFormatDescriptionGetDimensions(existing)
            let subType = CMFormatDescriptionGetMediaSubType(existing)
            if Int(dims.width) == width && Int(dims.height) == height && subType == pixFmt {
                resolvedFormatDesc = existing
            }
        }
        if resolvedFormatDesc == nil {
            var created: CMVideoFormatDescription?
            let status = CMVideoFormatDescriptionCreateForImageBuffer(
                allocator: kCFAllocatorDefault,
                imageBuffer: pixelBuffer,
                formatDescriptionOut: &created
            )
            guard status == noErr, let created else { return nil }
            cachedFormatDescription = created
            resolvedFormatDesc = created
        }
        guard let formatDesc = resolvedFormatDesc else { return nil }

        var timing = CMSampleTimingInfo(
            duration: duration,
            presentationTimeStamp: presentationTime,
            decodeTimeStamp: .invalid
        )
        var sampleBuffer: CMSampleBuffer?
        let sbStatus = CMSampleBufferCreateReadyWithImageBuffer(
            allocator: kCFAllocatorDefault,
            imageBuffer: pixelBuffer,
            formatDescription: formatDesc,
            sampleTiming: &timing,
            sampleBufferOut: &sampleBuffer
        )
        guard sbStatus == noErr, let sb = sampleBuffer else { return nil }

        if let attachments = CMSampleBufferGetSampleAttachmentsArray(sb, createIfNecessary: true) {
            let dict = unsafeBitCast(CFArrayGetValueAtIndex(attachments, 0), to: CFMutableDictionary.self)
            CFDictionarySetValue(
                dict,
                Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(),
                Unmanaged.passUnretained(kCFBooleanTrue).toOpaque()
            )
        }
        return sb
    }

    private func snapshotLastPresentedSample() -> (sample: CMSampleBuffer, sequence: UInt64)? {
        condition.lock()
        defer { condition.unlock() }
        guard let sample = lastPresentedSample else { return nil }
        return (sample, lastPresentedSequence)
    }

    private func presentSampleBufferToVisibleOutputs(_ sampleBuffer: CMSampleBuffer, sequence: UInt64) {
        outputsLock.lock()
        let entries = Array(outputs.values)
        outputsLock.unlock()

        for entry in entries {
            entry.renderLock.lock()
            if !entry.isDetached && !entry.isOccluded && sequence >= entry.lastEnqueuedSequence {
                entry.lastEnqueuedSequence = sequence
                Self.enqueueSampleBuffer(sampleBuffer, on: entry.displayLayer)
            }
            entry.renderLock.unlock()
        }
    }

    private func repaintLastSample(on entry: OutputLayerEntry) {
        guard let latest = snapshotLastPresentedSample() else { return }
        entry.renderLock.lock()
        if !entry.isDetached && !entry.isOccluded && latest.sequence >= entry.lastEnqueuedSequence {
            entry.lastEnqueuedSequence = latest.sequence
            Self.enqueueSampleBuffer(latest.sample, on: entry.displayLayer)
        }
        entry.renderLock.unlock()
    }

    private static func enqueueSampleBuffer(_ sampleBuffer: CMSampleBuffer, on layer: AVSampleBufferDisplayLayer) {
        if #available(macOS 14.0, *) {
            let renderer = layer.sampleBufferRenderer
            if renderer.status == .failed {
                renderer.flush()
            }
            renderer.enqueue(sampleBuffer)
        } else {
            if layer.status == .failed {
                layer.flush()
            }
            layer.enqueue(sampleBuffer)
        }
    }

    private static func flushDisplayLayer(_ layer: AVSampleBufferDisplayLayer) {
        if #available(macOS 14.0, *) {
            layer.sampleBufferRenderer.flush()
        } else {
            layer.flush()
        }
    }

    private static func makeSampleBufferDisplayLayer() -> AVSampleBufferDisplayLayer {
        let layer = AVSampleBufferDisplayLayer()
        layer.videoGravity = .resizeAspectFill
        layer.backgroundColor = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
        layer.masksToBounds = true
        layer.actions = [
            "bounds": NSNull(),
            "position": NSNull(),
            "opacity": NSNull(),
            "zPosition": NSNull(),
            "hidden": NSNull(),
            "transform": NSNull()
        ]
        return layer
    }

    private static func applyLayout(
        to layer: AVSampleBufferDisplayLayer,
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
