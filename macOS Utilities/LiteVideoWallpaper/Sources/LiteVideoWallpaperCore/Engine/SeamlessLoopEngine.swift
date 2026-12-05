import AVFoundation
import CoreGraphics
import Foundation
import QuartzCore

public enum LoopSwapState: String, Equatable, Sendable {
    case idle
    case prerolling
    case prestarting
    case crossfading
    case rearmPending
}

public struct LoopTelemetry: Equatable, Sendable {
    public var durationSeconds: Double
    public var videoSize: CGSize
    public var isDualSlotActive: Bool
    public var isSingleEngineLooperActive: Bool
    public var isDirectRingBufferActive: Bool
    public var directPresentedFrames: Int
    public var directLoopWrapCount: Int
    public var directRingUnderruns: Int
    public var directMaxSeekMs: Double
    public var prerollAttemptCount: Int
    public var prerollReadyCount: Int
    public var seamlessSwapCount: Int
    public var crossfadeStepsObserved: Int
    public var lastSwapDurationMs: Double
    public var errorCount: Int
    public var currentTimeSeconds: Double
    public var isPlaying: Bool
    public var isPaused: Bool
    public var swapState: LoopSwapState

    public init(
        durationSeconds: Double = 0,
        videoSize: CGSize = .zero,
        isDualSlotActive: Bool = false,
        isSingleEngineLooperActive: Bool = false,
        isDirectRingBufferActive: Bool = false,
        directPresentedFrames: Int = 0,
        directLoopWrapCount: Int = 0,
        directRingUnderruns: Int = 0,
        directMaxSeekMs: Double = 0,
        prerollAttemptCount: Int = 0,
        prerollReadyCount: Int = 0,
        seamlessSwapCount: Int = 0,
        crossfadeStepsObserved: Int = 0,
        lastSwapDurationMs: Double = 0,
        errorCount: Int = 0,
        currentTimeSeconds: Double = 0,
        isPlaying: Bool = false,
        isPaused: Bool = false,
        swapState: LoopSwapState = .idle
    ) {
        self.durationSeconds = durationSeconds
        self.videoSize = videoSize
        self.isDualSlotActive = isDualSlotActive
        self.isSingleEngineLooperActive = isSingleEngineLooperActive
        self.isDirectRingBufferActive = isDirectRingBufferActive
        self.directPresentedFrames = directPresentedFrames
        self.directLoopWrapCount = directLoopWrapCount
        self.directRingUnderruns = directRingUnderruns
        self.directMaxSeekMs = directMaxSeekMs
        self.prerollAttemptCount = prerollAttemptCount
        self.prerollReadyCount = prerollReadyCount
        self.seamlessSwapCount = seamlessSwapCount
        self.crossfadeStepsObserved = crossfadeStepsObserved
        self.lastSwapDurationMs = lastSwapDurationMs
        self.errorCount = errorCount
        self.currentTimeSeconds = currentTimeSeconds
        self.isPlaying = isPlaying
        self.isPaused = isPaused
        self.swapState = swapState
    }
}

/// Pure transition actions produced by the deterministic loop state machine evaluator.
public enum LoopStepAction: Equatable, Sendable {
    case none
    case beginPreroll
    case beginPrestart(effectiveFadeSeconds: Double)
    case beginCrossfade
    case updateCrossfade(progress: Double, frontOpacity: Float)
    case performAtomicSwap
    case finishRearm
    case fallbackSeekFrontToZero
}

/// Per-display output surfaces bound to a shared `SeamlessLoopEngine`.
@MainActor
public final class OutputSurfaces {
    public let id: String
    public let containerLayer: CALayer
    public let layerForA: AVPlayerLayer
    public let layerForB: AVPlayerLayer
    public var isOccluded: Bool

    public init(
        id: String,
        containerLayer: CALayer,
        layerForA: AVPlayerLayer,
        layerForB: AVPlayerLayer,
        isOccluded: Bool = false
    ) {
        self.id = id
        self.containerLayer = containerLayer
        self.layerForA = layerForA
        self.layerForB = layerForB
        self.isOccluded = isOccluded
    }
}

/// Hardware-accelerated seamless video loop engine with Zero-Copy Shared Decode Fan-Out
/// and Ultra-Low-Power Single-Engine `AVQueuePlayer` + `AVPlayerLooper` support.
///
/// Operates in one of three regimes depending on `singleEngineMode` and baked overlap tags:
/// - **Single-Engine Ultra-Low-Power (`singleEngineMode == true` && no `_ol1000_`/`_ol500_` tag)**:
///   Uses a single `AVQueuePlayer` + `AVPlayerLooper` with zero second decoder slot, zero Swift loop
///   timer, disabled `.audio` tracks, steady-state `opacity = 1.0`, and zero-copy multi-display fan-out
///   (every visible output binds only `layerForA.player = queuePlayer`; `layerForB` stays hidden/`nil`).
/// - **Sub-Frame Phase-Locked Overlap (`_ol1000_`/`_ol500_` baked overlap tail)**:
///   Starts pre-rolled `backSlot` at `dur - effectiveOverlap` in exact phase lock with `frontSlot`'s
///   pixel-identical overlap tail and swaps via a single `CATransaction` without ever mutating `opacity`.
/// - **Dual-Slot Real-Time Preroll (`singleEngineMode == false`)**:
///   Full five-state machine (`.idle -> .prerolling -> .prestarting -> .crossfading -> .rearmPending`)
///   with GPU Smoothstep crossfade or 0ms pre-rolled direct cut across all visible outputs atomically.
@MainActor
public final class SeamlessLoopEngine {
    public nonisolated static let defaultOutputID: String = "primary"
    public nonisolated static let minimumDualSlotDurationSeconds: Double = 1.5
    public nonisolated static let warmupSeconds: Double = 0.050
    public nonisolated static let directCutTriggerLeadSeconds: Double = 0.045
    public nonisolated static let crossfadeActiveThresholdSeconds: Double = 0.010
    public nonisolated static let bakedOverlapActiveThresholdSeconds: Double = 0.050
    public nonisolated static let rearmDelayMs: Double = 40.0
    public nonisolated static let backSeekFallbackTimeoutMs: Double = 400.0
    public nonisolated static let frontFallbackSeekTimeoutMs: Double = 500.0
    public nonisolated static let postRearmSafetyMarginSeconds: Double = 0.25
    public nonisolated static let minimumPrerollLeadSeconds: Double = 0.15

    public let slotA: VideoPlayerSlot
    public let slotB: VideoPlayerSlot
    public private(set) var frontSlot: VideoPlayerSlot
    public private(set) var backSlot: VideoPlayerSlot

    /// Active Direct VideoToolbox 5-slot zero-copy ring buffer player when `isDirectRingBufferActive == true`.
    public private(set) var directPlayer: DirectVideoToolboxPlayer?
    public private(set) var isDirectRingBufferActive: Bool = false

    /// Active single-engine `AVQueuePlayer` + `AVPlayerLooper` when `isSingleEngineLooperActive == true`.
    public private(set) var queuePlayer: AVQueuePlayer?
    public private(set) var playerLooper: AVPlayerLooper?
    public private(set) var isSingleEngineLooperActive: Bool = false
    public private(set) var bakedOverlapSeconds: Double = 0.0
    public private(set) var singleEngineAudioDisabledVerified: Bool = true
    public private(set) var singleEngineAudioTracksDisabledCount: Int = 0

    public private(set) var currentURL: URL?
    public var singleEngineMode: Bool
    public var preferDirectRingBuffer: Bool
    public private(set) var loopCrossfadeMs: Int
    public private(set) var prerollLeadMs: Int
    public private(set) var isGloballyPaused: Bool = false
    public private(set) var swapState: LoopSwapState = .idle

    public var isPaused: Bool {
        effectivePausedState
    }

    public var areAllOutputsOccluded: Bool {
        !outputs.isEmpty && outputs.values.allSatisfy(\.isOccluded)
    }

    public var outputCount: Int {
        outputs.count
    }

    public var visibleOutputCount: Int {
        outputs.values.filter { !$0.isOccluded }.count
    }

    public var outputIDs: [String] {
        Array(outputs.keys)
    }

    public var hasActiveLoopTimer: Bool {
        tickTimer != nil
    }

    public var isEngineAppNapExemptActive: Bool {
        engineAppNapActivity != nil || (directPlayer?.isAppNapExemptActive == true)
    }

    public private(set) var durationSeconds: Double = 0
    public private(set) var videoSize: CGSize = .zero
    public private(set) var isDualSlotActive: Bool = false
    public private(set) var prerollAttemptCount: Int = 0
    public private(set) var prerollReadyCount: Int = 0
    public private(set) var seamlessSwapCount: Int = 0
    public private(set) var crossfadeStepsObserved: Int = 0
    public private(set) var lastSwapDurationMs: Double = 0
    public private(set) var errorCount: Int = 0

    public var onMetadataReady: (@MainActor (Double, CGSize) -> Void)?
    public var onError: (@MainActor (Error?) -> Void)?
    public var onSwapCompleted: (@MainActor (LoopTelemetry) -> Void)?

    private var outputs: [String: OutputSurfaces] = [:]
    private var currentFrontOpacity: Float = 1.0
    private var isBackLayerVisible: Bool = false
    private var effectivePausedState: Bool = false

    private var loadGeneration: Int = 0
    private var activeCrossfadeMs: Double = 0
    private var prestartStartMediaTime: TimeInterval = 0
    private var swapCycleStartMediaTime: TimeInterval = 0
    private var crossfadeStartMediaTime: TimeInterval = 0
    private var rearmStartMediaTime: TimeInterval = 0
    private var isFrontFallbackSeekPending: Bool = false
    private var frontFallbackSeekStartMediaTime: TimeInterval = 0

    private var singleEngineMetadataReported: Bool = false
    private var singleEngineReadyToPlay: Bool = false
    private var looperStatusObservation: NSKeyValueObservation?
    private var queueCurrentItemObservation: NSKeyValueObservation?
    private var queueItemStatusObservation: NSKeyValueObservation?

    private var tickTimer: Timer?
    private var engineAppNapActivity: NSObjectProtocol?
    private var isShutDown: Bool = false

    public init(
        hostLayer: CALayer? = nil,
        loopCrossfadeMs: Int = AppConfig.defaultCrossfadeMs,
        prerollLeadMs: Int = AppConfig.defaultPrerollLeadMs,
        singleEngineMode: Bool = false,
        preferDirectRingBuffer: Bool = true
    ) {
        self.loopCrossfadeMs = AppConfig.clampCrossfadeMs(loopCrossfadeMs)
        self.prerollLeadMs = AppConfig.clampPrerollLeadMs(prerollLeadMs)
        self.singleEngineMode = singleEngineMode
        self.preferDirectRingBuffer = preferDirectRingBuffer
        let a = VideoPlayerSlot(slotName: "A")
        let b = VideoPlayerSlot(slotName: "B")
        self.slotA = a
        self.slotB = b
        self.frontSlot = a
        self.backSlot = b

        if let hostLayer {
            attachOutput(id: Self.defaultOutputID, to: hostLayer, occluded: false)
        } else {
            self.effectivePausedState = true
        }
    }

    deinit {
        tickTimer?.invalidate()
        looperStatusObservation?.invalidate()
        queueCurrentItemObservation?.invalidate()
        queueItemStatusObservation?.invalidate()
        playerLooper?.disableLooping()
        directPlayer?.shutdown()
        if let token = engineAppNapActivity {
            ProcessInfo.processInfo.endActivity(token)
            engineAppNapActivity = nil
        }
    }

    // MARK: - Pure Math & State Machine Functions (Unit-Tested)

    /// Effective crossfade duration in seconds:
    /// `min(clampedMs / 1000.0, max(0.0, (duration - 0.6) * 0.35))` (0 when duration <= 0.6 or ms <= 0).
    public nonisolated static func effectiveCrossfadeSeconds(duration: Double, requestedCrossfadeMs: Int) -> Double {
        guard duration.isFinite, duration > 0.6, requestedCrossfadeMs > 0 else {
            return 0.0
        }
        let clampedMs = AppConfig.clampCrossfadeMs(requestedCrossfadeMs)
        let requestedSec = Double(clampedMs) / 1000.0
        let maxAllowedSec = max(0.0, (duration - 0.6) * 0.35)
        return min(requestedSec, maxAllowedSec)
    }

    /// Lead time before end-of-video when `back` should begin playing (`prestart`).
    public nonisolated static func triggerLeadSeconds(effectiveFadeSeconds: Double) -> Double {
        guard effectiveFadeSeconds.isFinite, effectiveFadeSeconds > crossfadeActiveThresholdSeconds else {
            return directCutTriggerLeadSeconds
        }
        return effectiveFadeSeconds + warmupSeconds
    }

    /// Trigger lead for baked overlap videos (`_ol1000_`/`_ol500_`): starts `back` at `dur - overlap`
    /// for sub-frame phase-locked zero-opacity direct swap.
    public nonisolated static func phaseLockedTriggerLeadSeconds(
        duration: Double,
        bakedOverlapSeconds: Double
    ) -> Double {
        guard bakedOverlapSeconds.isFinite,
              bakedOverlapSeconds > bakedOverlapActiveThresholdSeconds,
              duration.isFinite,
              duration > 0.6 else {
            return 0.0
        }
        return min(bakedOverlapSeconds, max(0.20, duration * 0.35))
    }

    /// Effective preroll lead window ahead of `triggerLead`, clamped so preroll never overlaps
    /// the post-swap rearm margin on shorter clips.
    public nonisolated static func effectivePrerollLeadSeconds(
        duration: Double,
        effectiveFadeSeconds: Double,
        requestedPrerollLeadMs: Int,
        bakedOverlapSeconds: Double = 0.0
    ) -> Double {
        guard canUseDualSlot(duration: duration, backSlotFailed: false) else {
            return 0.0
        }
        let clampedMs = AppConfig.clampPrerollLeadMs(requestedPrerollLeadMs)
        let requestedSec = Double(clampedMs) / 1000.0
        let triggerLead: Double
        if bakedOverlapSeconds > bakedOverlapActiveThresholdSeconds {
            triggerLead = phaseLockedTriggerLeadSeconds(
                duration: duration,
                bakedOverlapSeconds: bakedOverlapSeconds
            )
        } else {
            triggerLead = triggerLeadSeconds(effectiveFadeSeconds: effectiveFadeSeconds)
        }
        let maxWindow = max(minimumPrerollLeadSeconds, duration - triggerLead - postRearmSafetyMarginSeconds)
        return min(requestedSec, maxWindow)
    }

    /// Cubic Smoothstep `u = t^2 * (3 - 2t)` clamped to `[0, 1]`.
    public nonisolated static func smoothstep(_ t: Double) -> Double {
        guard t.isFinite else { return 0.0 }
        let x = min(1.0, max(0.0, t))
        return x * x * (3.0 - 2.0 * x)
    }

    public nonisolated static func canUseDualSlot(duration: Double, backSlotFailed: Bool) -> Bool {
        !backSlotFailed && duration.isFinite && duration >= minimumDualSlotDurationSeconds
    }

    /// Shortest circular distance between two playback timestamps on a looping timeline `[0, duration)`.
    public nonisolated static func circularTimeDifference(t1: Double, t2: Double, duration: Double) -> Double {
        guard duration.isFinite, duration > 0, t1.isFinite, t2.isFinite else {
            return 0.0
        }
        var a = t1.truncatingRemainder(dividingBy: duration)
        if a < 0 { a += duration }
        var b = t2.truncatingRemainder(dividingBy: duration)
        if b < 0 { b += duration }
        let raw = abs(a - b)
        return min(raw, duration - raw)
    }

    /// Guard zone around the loop seam where Sync-mode drift seeks are suppressed.
    public nonisolated static func syncBoundaryGuardSeconds(
        effectiveFadeSeconds: Double,
        effectivePrerollLeadSeconds: Double
    ) -> Double {
        let fade = effectiveFadeSeconds.isFinite ? max(0.0, effectiveFadeSeconds) : 0.0
        let preroll = effectivePrerollLeadSeconds.isFinite ? max(0.0, effectivePrerollLeadSeconds) : 0.0
        return max(0.8, fade + preroll + 0.4)
    }

    public nonisolated static func isNearLoopBoundary(time: Double, duration: Double, boundaryGuard: Double) -> Bool {
        guard duration.isFinite, duration > 0, time.isFinite, boundaryGuard.isFinite else {
            return true
        }
        let guardSec = max(0.0, boundaryGuard)
        return time < guardSec || (duration - time) < guardSec
    }

    /// Adaptive timer polling interval to minimize idle CPU while staying responsive near transitions.
    public nonisolated static func adaptiveTimerIntervalSeconds(
        swapState: LoopSwapState,
        distanceToPreroll: Double,
        distanceToTrigger: Double,
        isBackSeekPending: Bool
    ) -> TimeInterval {
        switch swapState {
        case .prestarting:
            return 0.010
        case .crossfading:
            return 0.012
        case .rearmPending:
            return 0.016
        case .prerolling:
            if distanceToTrigger <= 0.25 {
                return 0.012
            }
            return min(0.080, max(0.016, distanceToTrigger * 0.35))
        case .idle:
            if !distanceToPreroll.isFinite {
                return 0.250
            }
            if distanceToPreroll <= 0.55 {
                return 0.012
            }
            let raw = max(0.120, min(1.0, distanceToPreroll - 0.40))
            return isBackSeekPending ? min(0.100, raw) : raw
        }
    }

    /// Deterministic state-machine step decision used both in live playback and unit tests.
    public nonisolated static func evaluateStep(
        state: LoopSwapState,
        remainingSeconds: Double,
        durationSeconds: Double,
        requestedCrossfadeMs: Int,
        requestedPrerollLeadMs: Int,
        isDualSlotActive: Bool,
        isBackReady: Bool,
        isBackArmedAtZero: Bool,
        backTimeSeconds: Double,
        prestartElapsedMs: Double,
        activeCrossfadeMs: Double,
        crossfadeElapsedMs: Double,
        rearmElapsedMs: Double,
        isFrontFallbackSeekPending: Bool = false,
        bakedOverlapSeconds: Double = 0.0
    ) -> LoopStepAction {
        if !isDualSlotActive {
            if remainingSeconds <= 0.02 && !isFrontFallbackSeekPending {
                return .fallbackSeekFrontToZero
            }
            return .none
        }

        let isPhaseLockedOverlap = bakedOverlapSeconds > bakedOverlapActiveThresholdSeconds
        let effFade = isPhaseLockedOverlap
            ? 0.0
            : effectiveCrossfadeSeconds(duration: durationSeconds, requestedCrossfadeMs: requestedCrossfadeMs)
        let triggerLead = isPhaseLockedOverlap
            ? phaseLockedTriggerLeadSeconds(duration: durationSeconds, bakedOverlapSeconds: bakedOverlapSeconds)
            : triggerLeadSeconds(effectiveFadeSeconds: effFade)
        let prerollLead = effectivePrerollLeadSeconds(
            duration: durationSeconds,
            effectiveFadeSeconds: effFade,
            requestedPrerollLeadMs: requestedPrerollLeadMs,
            bakedOverlapSeconds: bakedOverlapSeconds
        )
        let prerollTrigger = triggerLead + prerollLead

        switch state {
        case .idle:
            if remainingSeconds <= triggerLead {
                if isBackReady && isBackArmedAtZero {
                    return .beginPrestart(effectiveFadeSeconds: effFade)
                }
                if remainingSeconds <= 0.02 && !isFrontFallbackSeekPending {
                    return .fallbackSeekFrontToZero
                }
                return .none
            }
            if remainingSeconds <= prerollTrigger {
                if isBackReady && isBackArmedAtZero {
                    return .beginPreroll
                }
            }
            return .none

        case .prerolling:
            if remainingSeconds <= triggerLead {
                return .beginPrestart(effectiveFadeSeconds: effFade)
            }
            return .none

        case .prestarting:
            let warmedUp: Bool
            if isPhaseLockedOverlap {
                warmedUp =
                    (backTimeSeconds >= 0.030 && prestartElapsedMs >= 30.0) ||
                    (backTimeSeconds >= 0.005 && prestartElapsedMs >= 50.0) ||
                    prestartElapsedMs >= 80.0 ||
                    remainingSeconds <= 0.015
            } else {
                warmedUp =
                    (backTimeSeconds > 0.025 && prestartElapsedMs >= 25.0) ||
                    (backTimeSeconds > 0.001 && prestartElapsedMs >= 38.0) ||
                    prestartElapsedMs >= 50.0 ||
                    remainingSeconds <= 0.015
            }
            guard warmedUp else { return .none }
            if !isPhaseLockedOverlap && activeCrossfadeMs > crossfadeActiveThresholdSeconds * 1000.0 {
                return .beginCrossfade
            }
            return .performAtomicSwap

        case .crossfading:
            let denom = max(1.0, activeCrossfadeMs)
            let t = min(1.0, max(0.0, crossfadeElapsedMs / denom))
            let u = smoothstep(t)
            let opacity = Float(1.0 - u)
            if t >= 1.0 || remainingSeconds <= 0.010 {
                return .performAtomicSwap
            }
            return .updateCrossfade(progress: t, frontOpacity: opacity)

        case .rearmPending:
            if rearmElapsedMs >= rearmDelayMs {
                return .finishRearm
            }
            return .none
        }
    }

    // MARK: - Multi-Output Surface Management

    /// Convenience single-output attachment using default output ID `"primary"`.
    public func attach(to containerLayer: CALayer) {
        attachOutput(id: Self.defaultOutputID, to: containerLayer, occluded: false)
    }

    /// Attaches a display's `containerLayer` to this shared engine, binding lightweight
    /// `AVPlayerLayer`s zero-copy to the active decoder (`queuePlayer` or `slotA`/`slotB`).
    public func attachOutput(id: String, to containerLayer: CALayer, occluded: Bool = false) {
        guard !isShutDown else { return }

        if let existing = outputs[id] {
            if existing.containerLayer === containerLayer {
                updateOutputBounds(id: id, bounds: containerLayer.bounds)
                setOutputOccluded(id: id, occluded: occluded)
                return
            }
            detachOutput(id: id)
        }

        let initialPlayerA: AVPlayer? = (occluded || isDirectRingBufferActive)
            ? nil
            : (isSingleEngineLooperActive ? queuePlayer : slotA.player)
        let initialPlayerB: AVPlayer? = (occluded || isDirectRingBufferActive || isSingleEngineLooperActive)
            ? nil
            : slotB.player
        let layerA = VideoPlayerSlot.makeOutputLayer(boundTo: initialPlayerA)
        let layerB = VideoPlayerSlot.makeOutputLayer(boundTo: initialPlayerB)
        let surface = OutputSurfaces(
            id: id,
            containerLayer: containerLayer,
            layerForA: layerA,
            layerForB: layerB,
            isOccluded: occluded
        )
        outputs[id] = surface

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let bounds = containerLayer.bounds
        layerA.frame = bounds
        layerB.frame = bounds
        containerLayer.addSublayer(layerA)
        containerLayer.addSublayer(layerB)
        applyVisualState(to: surface)
        CATransaction.commit()

        if isDirectRingBufferActive {
            directPlayer?.attachOutput(id: id, to: containerLayer, occluded: occluded)
        }

        reconcileEffectivePauseState()
    }

    /// Detaches and unbinds a display output from this shared engine.
    public func detachOutput(id: String) {
        directPlayer?.detachOutput(id: id)
        guard let surface = outputs.removeValue(forKey: id) else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        surface.layerForA.player = nil
        surface.layerForB.player = nil
        surface.layerForA.removeFromSuperlayer()
        surface.layerForB.removeFromSuperlayer()
        CATransaction.commit()

        reconcileEffectivePauseState()
    }

    public func updateOutputBounds(id: String, bounds: CGRect) {
        directPlayer?.updateOutputBounds(id: id, bounds: bounds)
        guard let surface = outputs[id] else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        surface.layerForA.frame = bounds
        surface.layerForB.frame = bounds
        CATransaction.commit()
    }

    /// Single-output convenience bounds update (updates default output if present, else all outputs).
    public func updateBounds(_ bounds: CGRect) {
        if outputs[Self.defaultOutputID] != nil {
            updateOutputBounds(id: Self.defaultOutputID, bounds: bounds)
            return
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for surface in outputs.values {
            surface.layerForA.frame = bounds
            surface.layerForB.frame = bounds
            directPlayer?.updateOutputBounds(id: surface.id, bounds: bounds)
        }
        CATransaction.commit()
    }

    /// Updates occlusion for a single display output:
    /// - No-op when `occluded` is unchanged (eliminates redundant periodic `CATransaction`s).
    /// - When occluded: hides its layers and unbinds `player = nil` / flushes display layer.
    /// - When unoccluded: rebinds active player(s) or repaints last direct sample in one transaction.
    /// - Automatically pauses the shared decoder when all outputs are occluded and resumes when visible.
    public func setOutputOccluded(id: String, occluded: Bool) {
        guard let surface = outputs[id], surface.isOccluded != occluded else { return }
        surface.isOccluded = occluded

        if isDirectRingBufferActive {
            directPlayer?.setOutputOccluded(id: id, occluded: occluded)
        }

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        applyVisualState(to: surface)
        CATransaction.commit()

        reconcileEffectivePauseState()
    }

    public func outputSurfaces(for id: String = SeamlessLoopEngine.defaultOutputID) -> OutputSurfaces? {
        outputs[id]
    }

    public func outputLayer(
        forSlot slot: VideoPlayerSlot,
        outputID: String = SeamlessLoopEngine.defaultOutputID
    ) -> AVPlayerLayer? {
        guard let surface = outputs[outputID] else { return nil }
        return layer(for: slot, in: surface)
    }

    /// Re-applies current visual layering & player bindings across all non-occluded outputs in one transaction.
    public func syncAllOutputsVisualState() {
        if isDirectRingBufferActive {
            directPlayer?.syncAllOutputsVisualState()
        }
        applyVisualStateToAllOutputs()
    }

    // MARK: - Public Playback Control API

    public func load(url: URL) {
        loadVideo(url: url)
    }

    public func loadVideo(url: URL) {
        guard !isShutDown else { return }

        loadGeneration += 1
        let gen = loadGeneration
        stopTimer()
        teardownDirectRingBufferPlayer()
        teardownSingleEngineLooper()

        currentURL = url
        swapState = .idle
        durationSeconds = 0
        videoSize = .zero
        isDualSlotActive = false
        isSingleEngineLooperActive = false
        isDirectRingBufferActive = false
        activeCrossfadeMs = 0
        isFrontFallbackSeekPending = false
        frontFallbackSeekStartMediaTime = 0
        prerollAttemptCount = 0
        prerollReadyCount = 0
        seamlessSwapCount = 0
        crossfadeStepsObserved = 0
        lastSwapDurationMs = 0

        frontSlot = slotA
        backSlot = slotB
        currentFrontOpacity = 1.0
        isBackLayerVisible = false

        guard FileManager.default.fileExists(atPath: url.path) else {
            slotA.teardown()
            slotB.teardown()
            bakedOverlapSeconds = 0.0
            applyVisualStateToAllOutputs()
            errorCount += 1
            let err = NSError(
                domain: "LiteVideoWallpaper.SeamlessLoopEngine",
                code: 404,
                userInfo: [NSLocalizedDescriptionKey: "Video file does not exist: \(url.path)"]
            )
            onError?(err)
            return
        }

        let detectedOverlap = VideoBaker.detectBakedOverlapSeconds(path: url.path)
        bakedOverlapSeconds = detectedOverlap

        if singleEngineMode {
            // Prefer Direct VideoToolbox 5-slot NV12 IOSurface ring buffer (handles both normal
            // and _ol1000_/_ol500_ overlap videos with 1 decoder, 0 layer swaps, 0 underruns).
            if preferDirectRingBuffer,
               tryStartDirectRingBufferPlayer(url: url, bakedOverlapSeconds: detectedOverlap) {
                return
            }
            // Automatic fallback: AVQueuePlayer + AVPlayerLooper for non-overlap videos, or
            // phase-locked dual-slot below for _ol1000_/_ol500_ overlap videos.
            if detectedOverlap <= Self.bakedOverlapActiveThresholdSeconds {
                loadSingleEngineLooper(url: url, generation: gen)
                return
            }
        }

        applyVisualStateToAllOutputs()

        let front = frontSlot
        let back = backSlot

        front.load(
            url: url,
            generation: gen,
            onReady: { [weak self, weak front] dur, size in
                guard let self, let slot = front, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotReady(slot: slot, duration: dur, size: size, generation: gen)
            },
            onEnded: { [weak self, weak front] in
                guard let self, let slot = front, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotEnded(slot: slot, generation: gen)
            },
            onFailed: { [weak self, weak front] error in
                guard let self, let slot = front, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotFailed(slot: slot, error: error)
            }
        )

        back.load(
            url: url,
            generation: gen,
            onReady: { [weak self, weak back] dur, size in
                guard let self, let slot = back, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotReady(slot: slot, duration: dur, size: size, generation: gen)
            },
            onEnded: { [weak self, weak back] in
                guard let self, let slot = back, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotEnded(slot: slot, generation: gen)
            },
            onFailed: { [weak self, weak back] error in
                guard let self, let slot = back, self.loadGeneration == gen, !self.isShutDown else { return }
                self.handleSlotFailed(slot: slot, error: error)
            }
        )
    }

    public func updateLoopParameters(crossfadeMs: Int, prerollLeadMs: Int) {
        self.loopCrossfadeMs = AppConfig.clampCrossfadeMs(crossfadeMs)
        self.prerollLeadMs = AppConfig.clampPrerollLeadMs(prerollLeadMs)
        if !isDirectRingBufferActive && !isSingleEngineLooperActive && !effectivePausedState && frontSlot.isReadyToPlay {
            scheduleNextTick()
        }
    }

    public func play() {
        setPaused(false)
    }

    public func pause() {
        setPaused(true)
    }

    public func stop() {
        shutdown()
    }

    public func setPaused(_ paused: Bool) {
        guard !isShutDown else { return }
        isGloballyPaused = paused
        reconcileEffectivePauseState()
    }

    public func seek(to seconds: Double, completion: (@MainActor (Bool) -> Void)? = nil) {
        guard !isShutDown else {
            completion?(false)
            return
        }
        let gen = loadGeneration
        let clamped: Double
        if durationSeconds > 0 {
            clamped = min(max(0.0, seconds), max(0.0, durationSeconds - 0.05))
        } else {
            clamped = max(0.0, seconds)
        }

        if isDirectRingBufferActive {
            directPlayer?.seek(to: clamped)
            completion?(true)
            return
        }

        if isSingleEngineLooperActive {
            guard let qp = queuePlayer else {
                completion?(false)
                return
            }
            let target = CMTime(seconds: clamped, preferredTimescale: 600)
            qp.seek(to: target, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] finished in
                Task { @MainActor [weak self] in
                    guard let self, self.loadGeneration == gen, !self.isShutDown else {
                        completion?(false)
                        return
                    }
                    if !self.effectivePausedState {
                        qp.playImmediately(atRate: 1.0)
                    }
                    completion?(finished)
                }
            }
            return
        }

        guard frontSlot.isReadyToPlay else {
            completion?(false)
            return
        }

        isFrontFallbackSeekPending = false
        resetToIdleVisualState(rearmBack: true)
        frontSlot.seek(to: clamped, generation: gen) { [weak self] finished in
            guard let self, self.loadGeneration == gen, !self.isShutDown else {
                completion?(false)
                return
            }
            if !self.effectivePausedState {
                self.frontSlot.startImmediately()
                self.scheduleNextTick()
            }
            completion?(finished)
        }
    }

    public var telemetry: LoopTelemetry {
        if isDirectRingBufferActive, let dp = directPlayer {
            let d = dp.telemetry()
            return LoopTelemetry(
                durationSeconds: d.durationSeconds,
                videoSize: CGSize(width: d.videoWidth, height: d.videoHeight),
                isDualSlotActive: false,
                isSingleEngineLooperActive: false,
                isDirectRingBufferActive: d.isHardwareActive,
                directPresentedFrames: d.presentedFrameCount,
                directLoopWrapCount: d.loopWrapCount,
                directRingUnderruns: d.ringUnderrunCount,
                directMaxSeekMs: d.maxSeekMs,
                prerollAttemptCount: 0,
                prerollReadyCount: 0,
                seamlessSwapCount: d.loopWrapCount,
                crossfadeStepsObserved: 0,
                lastSwapDurationMs: d.lastSeekMs,
                errorCount: errorCount + (d.lastError != nil ? 1 : 0),
                currentTimeSeconds: d.currentTimeSeconds,
                isPlaying: !effectivePausedState && d.isHardwareActive && !d.isPaused,
                isPaused: effectivePausedState,
                swapState: .idle
            )
        }

        if isSingleEngineLooperActive {
            let rawTime = queuePlayer.map { CMTimeGetSeconds($0.currentTime()) } ?? 0.0
            let currentTime = (rawTime.isFinite && rawTime >= 0) ? rawTime : 0.0
            let playing = !effectivePausedState && ((queuePlayer?.rate ?? 0) > 0.01)
            let looperCount = playerLooper?.loopCount ?? 0
            return LoopTelemetry(
                durationSeconds: durationSeconds,
                videoSize: videoSize,
                isDualSlotActive: false,
                isSingleEngineLooperActive: true,
                prerollAttemptCount: 0,
                prerollReadyCount: 0,
                seamlessSwapCount: looperCount,
                crossfadeStepsObserved: 0,
                lastSwapDurationMs: 0,
                errorCount: errorCount,
                currentTimeSeconds: currentTime,
                isPlaying: playing,
                isPaused: effectivePausedState,
                swapState: .idle
            )
        }

        let currentSize = frontSlot.videoSize != .zero ? frontSlot.videoSize : videoSize
        let dur = frontSlot.durationSeconds > 0 ? frontSlot.durationSeconds : durationSeconds
        return LoopTelemetry(
            durationSeconds: dur,
            videoSize: currentSize,
            isDualSlotActive: isDualSlotActive,
            isSingleEngineLooperActive: false,
            prerollAttemptCount: prerollAttemptCount,
            prerollReadyCount: prerollReadyCount,
            seamlessSwapCount: seamlessSwapCount,
            crossfadeStepsObserved: crossfadeStepsObserved,
            lastSwapDurationMs: lastSwapDurationMs,
            errorCount: errorCount,
            currentTimeSeconds: frontSlot.currentTimeSeconds(),
            isPlaying: !effectivePausedState && frontSlot.isCurrentlyPlaying,
            isPaused: effectivePausedState,
            swapState: swapState
        )
    }

    public func shutdown() {
        guard !isShutDown else { return }
        isShutDown = true
        loadGeneration += 1
        isFrontFallbackSeekPending = false
        stopTimer()
        updateEngineAppNapActivity(active: false)
        teardownDirectRingBufferPlayer()
        teardownSingleEngineLooper()

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for surface in outputs.values {
            surface.layerForA.player = nil
            surface.layerForB.player = nil
            surface.layerForA.removeFromSuperlayer()
            surface.layerForB.removeFromSuperlayer()
        }
        CATransaction.commit()
        outputs.removeAll()

        slotA.teardown()
        slotB.teardown()
        swapState = .idle
        isDualSlotActive = false
        isSingleEngineLooperActive = false
        effectivePausedState = true
    }

    // MARK: - Direct VideoToolbox 5-Slot Ring Buffer Engine

    private func tryStartDirectRingBufferPlayer(url: URL, bakedOverlapSeconds: Double) -> Bool {
        let dp = DirectVideoToolboxPlayer()
        for surface in outputs.values {
            dp.attachOutput(id: surface.id, to: surface.containerLayer, occluded: surface.isOccluded)
        }

        let startPaused = computeShouldPauseDecoder()
        guard dp.tryStart(
            url: url,
            bakedOverlapSeconds: bakedOverlapSeconds,
            startPaused: startPaused
        ) else {
            dp.detachAllOutputsAndShutdown()
            return false
        }

        // Release dual-slot items completely so zero AVPlayer / extra VideoToolbox sessions exist.
        slotA.teardown()
        slotB.teardown()
        stopTimer()
        // DirectVideoToolboxPlayer manages its own App Nap activity token.
        updateEngineAppNapActivity(active: false)

        self.directPlayer = dp
        self.isDirectRingBufferActive = true
        self.isSingleEngineLooperActive = false
        self.isDualSlotActive = false
        self.swapState = .idle
        self.effectivePausedState = startPaused

        let d = dp.telemetry()
        self.durationSeconds = d.durationSeconds
        self.videoSize = CGSize(width: d.videoWidth, height: d.videoHeight)

        // Hide and unbind AVPlayerLayers on all outputs so only AVSampleBufferDisplayLayer renders.
        applyVisualStateToAllOutputs()
        onMetadataReady?(self.durationSeconds, self.videoSize)
        return true
    }

    private func teardownDirectRingBufferPlayer() {
        directPlayer?.detachAllOutputsAndShutdown()
        directPlayer = nil
        isDirectRingBufferActive = false
    }

    // MARK: - Single-Engine Native AVQueuePlayer + AVPlayerLooper

    private func loadSingleEngineLooper(url: URL, generation: Int) {
        // Release dual-slot items completely so zero second decoder / DPB VRAM exists.
        slotA.teardown()
        slotB.teardown()
        stopTimer()

        let qp = AVQueuePlayer()
        qp.isMuted = true
        qp.volume = 0.0
        qp.automaticallyWaitsToMinimizeStalling = false
        qp.allowsExternalPlayback = false
        qp.preventsDisplaySleepDuringVideoPlayback = false
        qp.actionAtItemEnd = .advance

        let asset = AVURLAsset(
            url: url,
            options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
        )
        let templateItem = AVPlayerItem(
            asset: asset,
            automaticallyLoadedAssetKeys: ["duration", "tracks", "playable"]
        )
        templateItem.preferredForwardBufferDuration = 1.0
        templateItem.canUseNetworkResourcesForLiveStreamingWhilePaused = false
        _ = VideoPlayerSlot.disableAudioTracksStatic(on: templateItem)

        let looper = AVPlayerLooper(player: qp, templateItem: templateItem)

        self.queuePlayer = qp
        self.playerLooper = looper
        self.isSingleEngineLooperActive = true
        self.isDualSlotActive = false
        self.swapState = .idle
        self.singleEngineMetadataReported = false
        self.singleEngineReadyToPlay = false
        self.singleEngineAudioDisabledVerified = false
        self.singleEngineAudioTracksDisabledCount = 0

        // Disable audio on any replica items already enqueued by AVPlayerLooper.
        disableAudioOnQueueItems(qp)

        looperStatusObservation = looper.observe(\.status, options: [.initial, .new]) { [weak self] observedLooper, _ in
            let status = observedLooper.status
            let err = observedLooper.error
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation, !self.isShutDown else { return }
                if status == .failed {
                    self.errorCount += 1
                    self.onError?(err)
                }
            }
        }

        queueCurrentItemObservation = qp.observe(\.currentItem, options: [.initial, .new]) { [weak self] observedPlayer, _ in
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation, !self.isShutDown else { return }
                self.disableAudioOnQueueItems(observedPlayer)
                self.observeSingleEngineItem(observedPlayer.currentItem, generation: generation)
            }
        }

        // Bind all visible outputs strictly to queuePlayer on layerForA (layerForB stays nil & hidden).
        applyVisualStateToAllOutputs()
        reconcileEffectivePauseState()
    }

    private func observeSingleEngineItem(_ item: AVPlayerItem?, generation: Int) {
        queueItemStatusObservation?.invalidate()
        queueItemStatusObservation = nil
        guard let item else { return }

        item.preferredForwardBufferDuration = 1.0
        item.canUseNetworkResourcesForLiveStreamingWhilePaused = false
        let initialAudio = VideoPlayerSlot.disableAudioTracksStatic(on: item)
        singleEngineAudioTracksDisabledCount = initialAudio.disabledCount
        singleEngineAudioDisabledVerified = initialAudio.verified

        queueItemStatusObservation = item.observe(\.status, options: [.initial, .new]) { [weak self] observedItem, _ in
            let status = observedItem.status
            let err = observedItem.error
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation, !self.isShutDown else { return }
                switch status {
                case .readyToPlay:
                    let audioRes = VideoPlayerSlot.disableAudioTracksStatic(on: observedItem)
                    self.singleEngineAudioTracksDisabledCount = audioRes.disabledCount
                    self.singleEngineAudioDisabledVerified = audioRes.verified
                    if let qp = self.queuePlayer {
                        self.disableAudioOnQueueItems(qp)
                    }

                    let rawDuration = CMTimeGetSeconds(observedItem.duration)
                    if rawDuration.isFinite && rawDuration > 0 {
                        self.durationSeconds = rawDuration
                    }
                    let presentation = observedItem.presentationSize
                    if presentation.width > 0 && presentation.height > 0 {
                        self.videoSize = presentation
                    } else if self.videoSize == .zero,
                              let videoTrack = observedItem.tracks.first(where: { $0.assetTrack?.mediaType == .video })?.assetTrack {
                        Task { @MainActor [weak self] in
                            guard let self, self.loadGeneration == generation else { return }
                            if let (naturalSize, transform) = try? await videoTrack.load(.naturalSize, .preferredTransform) {
                                let transformed = naturalSize.applying(transform)
                                let resolved = CGSize(width: abs(transformed.width), height: abs(transformed.height))
                                if resolved.width > 0 && resolved.height > 0 {
                                    self.videoSize = resolved
                                }
                            }
                        }
                    }

                    self.singleEngineReadyToPlay = true
                    if !self.singleEngineMetadataReported {
                        self.singleEngineMetadataReported = true
                        self.onMetadataReady?(self.durationSeconds, self.videoSize)
                    }
                    if !self.effectivePausedState, let qp = self.queuePlayer {
                        qp.isMuted = true
                        qp.volume = 0.0
                        qp.playImmediately(atRate: 1.0)
                    }

                case .failed:
                    self.errorCount += 1
                    self.onError?(err)

                case .unknown:
                    break

                @unknown default:
                    break
                }
            }
        }
    }

    private func disableAudioOnQueueItems(_ qp: AVQueuePlayer) {
        var maxDisabled = singleEngineAudioTracksDisabledCount
        var allVerified = true
        for queuedItem in qp.items() {
            queuedItem.preferredForwardBufferDuration = 1.0
            queuedItem.canUseNetworkResourcesForLiveStreamingWhilePaused = false
            let res = VideoPlayerSlot.disableAudioTracksStatic(on: queuedItem)
            maxDisabled = max(maxDisabled, res.disabledCount)
            allVerified = allVerified && res.verified
        }
        singleEngineAudioTracksDisabledCount = maxDisabled
        singleEngineAudioDisabledVerified = allVerified
    }

    private func teardownSingleEngineLooper() {
        looperStatusObservation?.invalidate()
        looperStatusObservation = nil
        queueCurrentItemObservation?.invalidate()
        queueCurrentItemObservation = nil
        queueItemStatusObservation?.invalidate()
        queueItemStatusObservation = nil

        playerLooper?.disableLooping()
        playerLooper = nil
        queuePlayer?.pause()
        queuePlayer?.removeAllItems()
        queuePlayer = nil
        isSingleEngineLooperActive = false
        singleEngineMetadataReported = false
        singleEngineReadyToPlay = false
    }

    // MARK: - Effective Pause Reconciliation

    private func computeShouldPauseDecoder() -> Bool {
        if isGloballyPaused {
            return true
        }
        if outputs.isEmpty || outputs.values.allSatisfy(\.isOccluded) {
            return true
        }
        return false
    }

    private func updateEngineAppNapActivity(active: Bool) {
        if active {
            if engineAppNapActivity == nil {
                engineAppNapActivity = ProcessInfo.processInfo.beginActivity(
                    options: [.userInitiatedAllowingIdleSystemSleep],
                    reason: "LiteVideoWallpaper active playback"
                )
            }
        } else {
            if let token = engineAppNapActivity {
                ProcessInfo.processInfo.endActivity(token)
                engineAppNapActivity = nil
            }
        }
    }

    private func reconcileEffectivePauseState() {
        guard !isShutDown else { return }
        let shouldPause = computeShouldPauseDecoder()

        if isDirectRingBufferActive {
            effectivePausedState = shouldPause
            updateEngineAppNapActivity(active: false)
            directPlayer?.setPaused(shouldPause)
            return
        }

        updateEngineAppNapActivity(active: !shouldPause)

        if isSingleEngineLooperActive {
            if effectivePausedState == shouldPause {
                if !shouldPause, singleEngineReadyToPlay, let qp = queuePlayer, qp.rate <= 0.01 {
                    qp.isMuted = true
                    qp.volume = 0.0
                    qp.playImmediately(atRate: 1.0)
                }
                return
            }
            effectivePausedState = shouldPause
            if shouldPause {
                queuePlayer?.pause()
            } else {
                applyVisualStateToAllOutputs()
                if let qp = queuePlayer, singleEngineReadyToPlay || qp.currentItem?.status == .readyToPlay {
                    qp.isMuted = true
                    qp.volume = 0.0
                    qp.playImmediately(atRate: 1.0)
                }
            }
            return
        }

        if effectivePausedState == shouldPause {
            if !shouldPause && frontSlot.isReadyToPlay && !frontSlot.isCurrentlyPlaying {
                frontSlot.startImmediately()
                scheduleNextTick()
            }
            return
        }

        effectivePausedState = shouldPause
        if shouldPause {
            stopTimer()
            isFrontFallbackSeekPending = false
            abortTransitionForPause()
            frontSlot.pause()
            backSlot.pause()
        } else {
            applyVisualStateToAllOutputs()
            if frontSlot.isReadyToPlay {
                frontSlot.startImmediately()
                scheduleNextTick()
            }
        }
    }

    // MARK: - Dual-Slot Callbacks

    private func handleSlotReady(slot: VideoPlayerSlot, duration: Double, size: CGSize, generation: Int) {
        if slot === frontSlot {
            if duration > 0 {
                durationSeconds = duration
            }
            if size != .zero {
                videoSize = size
            }
            updateDualSlotEligibility()
            onMetadataReady?(durationSeconds, videoSize)
            if !effectivePausedState {
                updateEngineAppNapActivity(active: true)
                frontSlot.startImmediately()
                scheduleNextTick()
            }
        } else if slot === backSlot {
            if durationSeconds <= 0 && duration > 0 {
                durationSeconds = duration
            }
            if videoSize == .zero && size != .zero {
                videoSize = size
            }
            backSlot.armAtZero(generation: generation)
            updateDualSlotEligibility()
            if !effectivePausedState && frontSlot.isReadyToPlay {
                scheduleNextTick()
            }
        }
    }

    private func handleSlotEnded(slot: VideoPlayerSlot, generation: Int) {
        guard slot === frontSlot, !effectivePausedState, !isSingleEngineLooperActive else { return }
        switch swapState {
        case .crossfading, .prestarting:
            performAtomicSwap()
        case .prerolling:
            backSlot.startImmediately()
            performAtomicSwap()
        case .idle:
            if isDualSlotActive && backSlot.isReadyToPlay && backSlot.isArmedAtZero {
                unhideBackUnderFront()
                swapCycleStartMediaTime = CACurrentMediaTime()
                backSlot.startImmediately()
                performAtomicSwap()
            } else {
                fallbackSeekFrontToZero(generation: generation)
            }
        case .rearmPending:
            break
        }
    }

    private func handleSlotFailed(slot: VideoPlayerSlot, error: Error?) {
        errorCount += 1
        if slot === backSlot {
            // Degrade gracefully to single-slot looping without interrupting front playback.
            isDualSlotActive = false
            resetToIdleVisualState(rearmBack: false)
        } else {
            onError?(error)
        }
    }

    // MARK: - Layer Visual Helpers

    private func layer(for slot: VideoPlayerSlot, in surface: OutputSurfaces) -> AVPlayerLayer {
        slot === slotA ? surface.layerForA : surface.layerForB
    }

    private func applyVisualState(to surface: OutputSurfaces) {
        guard !surface.isOccluded else {
            surface.layerForA.isHidden = true
            surface.layerForB.isHidden = true
            surface.layerForA.player = nil
            surface.layerForB.player = nil
            return
        }

        if isDirectRingBufferActive {
            // Direct VideoToolbox renders via AVSampleBufferDisplayLayer; keep AVPlayerLayers unbound.
            surface.layerForA.isHidden = true
            surface.layerForB.isHidden = true
            surface.layerForA.player = nil
            surface.layerForB.player = nil
            return
        }

        if isSingleEngineLooperActive {
            if surface.layerForA.player !== queuePlayer {
                surface.layerForA.player = queuePlayer
            }
            surface.layerForA.zPosition = 1
            surface.layerForA.opacity = 1.0
            surface.layerForA.isHidden = false

            if surface.layerForB.player != nil {
                surface.layerForB.player = nil
            }
            surface.layerForB.zPosition = 0
            surface.layerForB.opacity = 1.0
            surface.layerForB.isHidden = true
            return
        }

        if surface.layerForA.player !== slotA.player {
            surface.layerForA.player = slotA.player
        }
        if surface.layerForB.player !== slotB.player {
            surface.layerForB.player = slotB.player
        }

        let frontLayer = layer(for: frontSlot, in: surface)
        let backLayer = layer(for: backSlot, in: surface)

        backLayer.zPosition = 0
        backLayer.opacity = 1.0
        backLayer.isHidden = !isBackLayerVisible

        frontLayer.zPosition = 1
        frontLayer.opacity = currentFrontOpacity
        frontLayer.isHidden = false
    }

    private func applyVisualStateToAllOutputs() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for surface in outputs.values where !surface.isOccluded {
            applyVisualState(to: surface)
        }
        CATransaction.commit()
    }

    // MARK: - Dual-Slot State Machine Execution

    private func updateDualSlotEligibility() {
        let dur = frontSlot.durationSeconds > 0 ? frontSlot.durationSeconds : durationSeconds
        isDualSlotActive = Self.canUseDualSlot(duration: dur, backSlotFailed: backSlot.loadFailed)
    }

    private func tick() {
        guard !isShutDown, !isSingleEngineLooperActive, !effectivePausedState, frontSlot.isReadyToPlay else {
            stopTimer()
            return
        }

        // Check 400ms seek-to-zero fallback on back slot.
        backSlot.checkSeekFallback(timeoutMs: Self.backSeekFallbackTimeoutMs)

        let dur = frontSlot.durationSeconds > 0 ? frontSlot.durationSeconds : durationSeconds
        guard dur.isFinite, dur > 0 else {
            scheduleTick(after: 0.25)
            return
        }

        let frontNow = frontSlot.currentTimeSeconds()
        let rem = max(0.0, dur - frontNow)
        let nowMedia = CACurrentMediaTime()

        // Timeout guard for single-slot fallback seek so a lost callback can never wedge looping.
        if isFrontFallbackSeekPending &&
            (nowMedia - frontFallbackSeekStartMediaTime) * 1000.0 >= Self.frontFallbackSeekTimeoutMs {
            isFrontFallbackSeekPending = false
        }

        let action = Self.evaluateStep(
            state: swapState,
            remainingSeconds: rem,
            durationSeconds: dur,
            requestedCrossfadeMs: loopCrossfadeMs,
            requestedPrerollLeadMs: prerollLeadMs,
            isDualSlotActive: isDualSlotActive,
            isBackReady: backSlot.isReadyToPlay && !backSlot.loadFailed,
            isBackArmedAtZero: backSlot.isArmedAtZero,
            backTimeSeconds: backSlot.currentTimeSeconds(),
            prestartElapsedMs: (nowMedia - prestartStartMediaTime) * 1000.0,
            activeCrossfadeMs: activeCrossfadeMs,
            crossfadeElapsedMs: (nowMedia - crossfadeStartMediaTime) * 1000.0,
            rearmElapsedMs: (nowMedia - rearmStartMediaTime) * 1000.0,
            isFrontFallbackSeekPending: isFrontFallbackSeekPending,
            bakedOverlapSeconds: bakedOverlapSeconds
        )

        switch action {
        case .none:
            break

        case .beginPreroll:
            beginPreroll()

        case .beginPrestart(let effectiveFade):
            beginPrestart(effectiveFadeSeconds: effectiveFade)

        case .beginCrossfade:
            beginCrossfade()

        case .updateCrossfade(_, let frontOpacity):
            currentFrontOpacity = frontOpacity
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            for surface in outputs.values where !surface.isOccluded {
                layer(for: frontSlot, in: surface).opacity = frontOpacity
            }
            CATransaction.commit()
            crossfadeStepsObserved += 1

        case .performAtomicSwap:
            performAtomicSwap()

        case .finishRearm:
            finishRearm()

        case .fallbackSeekFrontToZero:
            fallbackSeekFrontToZero(generation: loadGeneration)
        }

        scheduleNextTick()
    }

    private func unhideBackUnderFront() {
        isBackLayerVisible = true
        currentFrontOpacity = 1.0
        applyVisualStateToAllOutputs()
    }

    private func beginPreroll() {
        let gen = loadGeneration
        swapState = .prerolling
        unhideBackUnderFront()
        prerollAttemptCount += 1

        backSlot.prerollForPlayback(generation: gen) { [weak self] finished in
            guard let self, self.loadGeneration == gen, !self.isShutDown else { return }
            if finished {
                self.prerollReadyCount += 1
            }
        }
    }

    private func beginPrestart(effectiveFadeSeconds: Double) {
        unhideBackUnderFront()
        if bakedOverlapSeconds > Self.bakedOverlapActiveThresholdSeconds {
            // Phase-locked overlap: zero opacity mutation, pure zPosition atomic swap.
            activeCrossfadeMs = 0.0
        } else {
            activeCrossfadeMs = effectiveFadeSeconds > Self.crossfadeActiveThresholdSeconds
                ? effectiveFadeSeconds * 1000.0
                : 0.0
        }
        let nowMedia = CACurrentMediaTime()
        prestartStartMediaTime = nowMedia
        swapCycleStartMediaTime = nowMedia
        swapState = .prestarting
        backSlot.startImmediately()
    }

    private func beginCrossfade() {
        crossfadeStartMediaTime = CACurrentMediaTime()
        swapState = .crossfading
        currentFrontOpacity = 1.0
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for surface in outputs.values where !surface.isOccluded {
            layer(for: frontSlot, in: surface).opacity = 1.0
        }
        CATransaction.commit()
        crossfadeStepsObserved += 1
    }

    /// Single non-animated `CATransaction` atomic swap of z-order, visibility, and opacity across
    /// every non-occluded display output simultaneously for 0-frame-drift multi-screen swaps.
    private func performAtomicSwap() {
        let oldFront = frontSlot
        let newFront = backSlot

        frontSlot = newFront
        backSlot = oldFront
        isBackLayerVisible = false
        currentFrontOpacity = 1.0
        isFrontFallbackSeekPending = false

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for surface in outputs.values where !surface.isOccluded {
            let oldFrontLayer = layer(for: oldFront, in: surface)
            let newFrontLayer = layer(for: newFront, in: surface)

            oldFrontLayer.zPosition = 0
            oldFrontLayer.opacity = 1.0
            oldFrontLayer.isHidden = true

            newFrontLayer.zPosition = 1
            newFrontLayer.opacity = 1.0
            newFrontLayer.isHidden = false
        }
        CATransaction.commit()

        let nowMedia = CACurrentMediaTime()
        seamlessSwapCount += 1
        if swapCycleStartMediaTime > 0 {
            lastSwapDurationMs = max(0.0, (nowMedia - swapCycleStartMediaTime) * 1000.0)
        }
        rearmStartMediaTime = nowMedia
        swapState = .rearmPending

        onSwapCompleted?(telemetry)
    }

    private func finishRearm() {
        let gen = loadGeneration
        backSlot.pause()
        backSlot.armAtZero(generation: gen)
        swapState = .idle
    }

    private func fallbackSeekFrontToZero(generation: Int) {
        guard !isFrontFallbackSeekPending else { return }
        isFrontFallbackSeekPending = true
        frontFallbackSeekStartMediaTime = CACurrentMediaTime()
        frontSlot.seek(to: 0.0, generation: generation) { [weak self] _ in
            guard let self, self.loadGeneration == generation, !self.isShutDown else { return }
            self.isFrontFallbackSeekPending = false
            guard !self.effectivePausedState else { return }
            self.frontSlot.startImmediately()
        }
    }

    private func abortTransitionForPause() {
        switch swapState {
        case .idle:
            break
        case .rearmPending:
            finishRearm()
        case .prerolling, .prestarting, .crossfading:
            resetToIdleVisualState(rearmBack: true)
        }
    }

    private func resetToIdleVisualState(rearmBack: Bool) {
        isBackLayerVisible = false
        currentFrontOpacity = 1.0
        applyVisualStateToAllOutputs()

        swapState = .idle
        if rearmBack && backSlot.isReadyToPlay && !backSlot.loadFailed {
            backSlot.armAtZero(generation: loadGeneration)
        } else {
            backSlot.pause()
        }
    }

    // MARK: - Adaptive Timer

    private func scheduleNextTick() {
        guard !isShutDown, !isSingleEngineLooperActive, !effectivePausedState, frontSlot.isReadyToPlay else {
            stopTimer()
            return
        }

        let dur = frontSlot.durationSeconds > 0 ? frontSlot.durationSeconds : durationSeconds
        let rem = max(0.0, dur - frontSlot.currentTimeSeconds())
        let isPhaseLocked = bakedOverlapSeconds > Self.bakedOverlapActiveThresholdSeconds
        let effFade = isPhaseLocked
            ? 0.0
            : Self.effectiveCrossfadeSeconds(duration: dur, requestedCrossfadeMs: loopCrossfadeMs)
        let triggerLead = isPhaseLocked
            ? Self.phaseLockedTriggerLeadSeconds(duration: dur, bakedOverlapSeconds: bakedOverlapSeconds)
            : Self.triggerLeadSeconds(effectiveFadeSeconds: effFade)
        let prerollLead = Self.effectivePrerollLeadSeconds(
            duration: dur,
            effectiveFadeSeconds: effFade,
            requestedPrerollLeadMs: prerollLeadMs,
            bakedOverlapSeconds: bakedOverlapSeconds
        )

        let distToTrigger = rem - triggerLead
        let distToPreroll = rem - (triggerLead + prerollLead)

        let interval = Self.adaptiveTimerIntervalSeconds(
            swapState: swapState,
            distanceToPreroll: distToPreroll,
            distanceToTrigger: distToTrigger,
            isBackSeekPending: backSlot.isSeekPending
        )
        scheduleTick(after: interval)
    }

    private func scheduleTick(after interval: TimeInterval) {
        stopTimer()
        let clampedInterval = max(0.008, interval)
        let timer = Timer(timeInterval: clampedInterval, repeats: false) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.tick()
            }
        }
        timer.tolerance = clampedInterval >= 0.1 ? min(0.02, clampedInterval * 0.1) : 0.001
        RunLoop.main.add(timer, forMode: .common)
        tickTimer = timer
    }

    private func stopTimer() {
        tickTimer?.invalidate()
        tickTimer = nil
    }
}
