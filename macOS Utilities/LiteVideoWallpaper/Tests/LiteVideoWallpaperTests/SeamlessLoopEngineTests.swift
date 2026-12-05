import AppKit
import AVFoundation
import CoreMedia
import CoreVideo
import QuartzCore
import XCTest
@testable import LiteVideoWallpaperCore

final class SeamlessLoopEngineTests: XCTestCase {

    // MARK: - 1. Effective Crossfade Formula

    func testEffectiveCrossfadeDurationFormula() {
        // Normal long video: uses requested ms directly
        XCTAssertEqual(
            SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 10.0, requestedCrossfadeMs: 1500),
            1.5,
            accuracy: 1e-6
        )

        // Short video: capped at (duration - 0.6) * 0.35
        // (2.0 - 0.6) * 0.35 = 0.49
        XCTAssertEqual(
            SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 2.0, requestedCrossfadeMs: 1500),
            0.49,
            accuracy: 1e-6
        )

        // Short video with smaller requested crossfade than cap
        XCTAssertEqual(
            SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 2.0, requestedCrossfadeMs: 400),
            0.4,
            accuracy: 1e-6
        )

        // Boundary / disabled cases
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 0.6, requestedCrossfadeMs: 1500), 0.0)
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 0.3, requestedCrossfadeMs: 1500), 0.0)
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 10.0, requestedCrossfadeMs: 0), 0.0)
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 10.0, requestedCrossfadeMs: -500), 0.0)
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: .nan, requestedCrossfadeMs: 1500), 0.0)
        XCTAssertEqual(SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: .infinity, requestedCrossfadeMs: 1500), 0.0)

        // Requested crossfade above 5000ms clamps to 5.0s
        XCTAssertEqual(
            SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: 30.0, requestedCrossfadeMs: 9000),
            5.0,
            accuracy: 1e-6
        )
    }

    // MARK: - 2. Preroll Lead Window & Trigger Lead

    func testPrerollLeadAndTriggerLeadCalculation() {
        // Active crossfade (> 10ms) adds 50ms warmup
        XCTAssertEqual(SeamlessLoopEngine.triggerLeadSeconds(effectiveFadeSeconds: 1.5), 1.55, accuracy: 1e-6)
        // Direct cut (<= 10ms) uses 45ms lead
        XCTAssertEqual(SeamlessLoopEngine.triggerLeadSeconds(effectiveFadeSeconds: 0.0), 0.045, accuracy: 1e-6)
        XCTAssertEqual(SeamlessLoopEngine.triggerLeadSeconds(effectiveFadeSeconds: 0.005), 0.045, accuracy: 1e-6)

        // Long video: respects requested prerollLeadMs clamped to [200, 3000]
        XCTAssertEqual(
            SeamlessLoopEngine.effectivePrerollLeadSeconds(duration: 10.0, effectiveFadeSeconds: 1.5, requestedPrerollLeadMs: 1000),
            1.0,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.effectivePrerollLeadSeconds(duration: 10.0, effectiveFadeSeconds: 1.5, requestedPrerollLeadMs: 50),
            0.2,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.effectivePrerollLeadSeconds(duration: 20.0, effectiveFadeSeconds: 1.5, requestedPrerollLeadMs: 5000),
            3.0,
            accuracy: 1e-6
        )

        // Short video: preroll + triggerLead never invades the post-rearm safety margin
        let shortDur = 1.6
        let effFade = SeamlessLoopEngine.effectiveCrossfadeSeconds(duration: shortDur, requestedCrossfadeMs: 1500)
        let triggerLead = SeamlessLoopEngine.triggerLeadSeconds(effectiveFadeSeconds: effFade)
        let prerollLead = SeamlessLoopEngine.effectivePrerollLeadSeconds(
            duration: shortDur,
            effectiveFadeSeconds: effFade,
            requestedPrerollLeadMs: 2500
        )
        XCTAssertGreaterThanOrEqual(prerollLead, SeamlessLoopEngine.minimumPrerollLeadSeconds)
        XCTAssertLessThanOrEqual(
            triggerLead + prerollLead,
            shortDur - SeamlessLoopEngine.postRearmSafetyMarginSeconds + 1e-6
        )

        // Below dual-slot minimum duration (< 1.5s): preroll disabled
        XCTAssertFalse(SeamlessLoopEngine.canUseDualSlot(duration: 1.49, backSlotFailed: false))
        XCTAssertTrue(SeamlessLoopEngine.canUseDualSlot(duration: 1.50, backSlotFailed: false))
        XCTAssertFalse(SeamlessLoopEngine.canUseDualSlot(duration: 10.0, backSlotFailed: true))
        XCTAssertEqual(
            SeamlessLoopEngine.effectivePrerollLeadSeconds(duration: 1.2, effectiveFadeSeconds: 0.0, requestedPrerollLeadMs: 1000),
            0.0
        )
    }

    // MARK: - 3. Smoothstep Curve

    func testSmoothstepCurveProperties() {
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(-0.5), 0.0, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(0.0), 0.0, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(0.25), 0.15625, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(0.5), 0.5, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(0.75), 0.84375, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(1.0), 1.0, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(1.5), 1.0, accuracy: 1e-9)
        XCTAssertEqual(SeamlessLoopEngine.smoothstep(.nan), 0.0, accuracy: 1e-9)

        // Monotonicity and symmetry u(t) + u(1 - t) == 1
        var prev = -1.0
        for step in 0...100 {
            let t = Double(step) / 100.0
            let u = SeamlessLoopEngine.smoothstep(t)
            let complement = SeamlessLoopEngine.smoothstep(1.0 - t)
            XCTAssertGreaterThanOrEqual(u, prev)
            XCTAssertEqual(u + complement, 1.0, accuracy: 1e-9)
            prev = u
        }
    }

    // MARK: - 4. Five-State Loop State Machine Transitions

    func testLoopStateMachineCrossfadeTransitions() {
        let dur = 10.0
        let fadeMs = 1000
        let prerollMs = 1000
        // triggerLead = 1.05s, prerollTrigger = 2.05s

        // Far from end: stays idle
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 4.0,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: true,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .none
        )

        // Enters preroll window (rem = 1.8 <= 2.05)
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 1.8,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: true,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .beginPreroll
        )

        // While prerolling, waits until triggerLead (1.05s)
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prerolling,
                remainingSeconds: 1.3,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: true,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .none
        )

        // Reaches triggerLead -> prestart
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prerolling,
                remainingSeconds: 1.04,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: true,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .beginPrestart(effectiveFadeSeconds: 1.0)
        )

        // Prestarting warms up until back advances or 50ms elapses
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prestarting,
                remainingSeconds: 1.02,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.005,
                prestartElapsedMs: 12.0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .none
        )

        // Warmup complete -> begins crossfade
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prestarting,
                remainingSeconds: 1.0,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.03,
                prestartElapsedMs: 28.0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .beginCrossfade
        )

        // Mid-crossfade at 50% -> front opacity == 0.5
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .crossfading,
                remainingSeconds: 0.5,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.53,
                prestartElapsedMs: 530.0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 500.0,
                rearmElapsedMs: 0
            ),
            .updateCrossfade(progress: 0.5, frontOpacity: 0.5)
        )

        // Crossfade finishes -> atomic swap
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .crossfading,
                remainingSeconds: 0.03,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 1.03,
                prestartElapsedMs: 1030.0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 1000.0,
                rearmElapsedMs: 0
            ),
            .performAtomicSwap
        )

        // RearmPending waits 40ms before pausing & zeroing old slot
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .rearmPending,
                remainingSeconds: 8.95,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 9.98,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 20.0
            ),
            .none
        )

        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .rearmPending,
                remainingSeconds: 8.93,
                durationSeconds: dur,
                requestedCrossfadeMs: fadeMs,
                requestedPrerollLeadMs: prerollMs,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 9.99,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 1000.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 42.0
            ),
            .finishRearm
        )
    }

    func testLoopStateMachineDirectCutAndSingleSlotFallback() {
        // 0ms crossfade skips .crossfading and performs direct atomic swap after prestart warmup
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prestarting,
                remainingSeconds: 0.02,
                durationSeconds: 10.0,
                requestedCrossfadeMs: 0,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.03,
                prestartElapsedMs: 30.0,
                activeCrossfadeMs: 0.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .performAtomicSwap
        )

        // Single-slot fallback when dual slot is inactive
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 0.5,
                durationSeconds: 1.0,
                requestedCrossfadeMs: 500,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: false,
                isBackReady: false,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0
            ),
            .none
        )
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 0.01,
                durationSeconds: 1.0,
                requestedCrossfadeMs: 500,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: false,
                isBackReady: false,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0,
                isFrontFallbackSeekPending: false
            ),
            .fallbackSeekFrontToZero
        )
        // Re-entrancy guard: suppresses duplicate fallback seek while one is already in flight
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 0.01,
                durationSeconds: 1.0,
                requestedCrossfadeMs: 500,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: false,
                isBackReady: false,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0,
                isFrontFallbackSeekPending: true
            ),
            .none
        )
        // Re-entrancy guard in dual-slot mode when back is not ready near end
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 0.01,
                durationSeconds: 5.0,
                requestedCrossfadeMs: 500,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: true,
                isBackReady: false,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0,
                isFrontFallbackSeekPending: true
            ),
            .none
        )
    }

    // MARK: - 4b. Review Regression Tests (seekToken, duplicate stableKey, retain cycle)

    @MainActor
    func testVideoPlayerSlotSeekTokenInvalidation() {
        let slot = VideoPlayerSlot(slotName: "TEST")
        defer { slot.teardown() }

        let initialToken = slot.seekToken
        var armCallbackFired = false
        slot.armAtZero(generation: slot.loadGeneration) { _ in
            armCallbackFired = true
        }
        let afterArmToken = slot.seekToken
        XCTAssertEqual(afterArmToken, initialToken + 1)
        XCTAssertTrue(slot.isSeekPending)

        // Timeout fallback advances seekToken and marks slot armed at zero
        XCTAssertTrue(slot.checkSeekFallback(timeoutMs: 0.0))
        let afterFallbackToken = slot.seekToken
        XCTAssertEqual(afterFallbackToken, afterArmToken + 1)
        XCTAssertFalse(slot.isSeekPending)
        XCTAssertTrue(slot.isArmedAtZero)

        // Starting playback advances seekToken again so any late seek completion is ignored
        slot.startImmediately()
        XCTAssertEqual(slot.seekToken, afterFallbackToken + 1)
        XCTAssertFalse(slot.isArmedAtZero)

        // Pump briefly to ensure invalidated armAtZero callback does not fire or pause playback
        _ = pumpMainRunLoop(timeout: 0.1) { false }
        XCTAssertFalse(armCallbackFired)

        let beforeSeekToken = slot.seekToken
        slot.seek(to: 0.5, generation: slot.loadGeneration)
        XCTAssertEqual(slot.seekToken, beforeSeekToken + 1)

        let beforeTeardownToken = slot.seekToken
        slot.teardown()
        XCTAssertEqual(slot.seekToken, beforeTeardownToken + 1)
    }

    @MainActor
    func testRemountDesktopWindowsHandlesDuplicateStableKeys() {
        let dupA = DisplayInfo(
            displayID: 101,
            stableKey: "DUP-VIRTUAL-DISPLAY",
            displayNumber: 1,
            friendlyName: "Virtual A",
            positionTag: "左侧",
            isPrimary: true,
            cocoaFrame: CGRect(x: 0, y: 0, width: 1280, height: 720),
            cocoaVisibleFrame: CGRect(x: 0, y: 0, width: 1280, height: 720),
            quartzBounds: CGRect(x: 0, y: 0, width: 1280, height: 720),
            pixelWidth: 1280,
            pixelHeight: 720
        )
        let dupB = DisplayInfo(
            displayID: 102,
            stableKey: "DUP-VIRTUAL-DISPLAY",
            displayNumber: 2,
            friendlyName: "Virtual B",
            positionTag: "右侧",
            isPrimary: false,
            cocoaFrame: CGRect(x: 1280, y: 0, width: 1280, height: 720),
            cocoaVisibleFrame: CGRect(x: 1280, y: 0, width: 1280, height: 720),
            quartzBounds: CGRect(x: 1280, y: 0, width: 1280, height: 720),
            pixelWidth: 1280,
            pixelHeight: 720
        )

        let coordinator = WallpaperCoordinator(
            config: AppConfig(),
            displays: [dupA, dupB],
            createDesktopWindows: false
        )
        defer { coordinator.shutdown() }

        // Must not trap with "Duplicate values for key"
        coordinator.remountDesktopWindows()
        XCTAssertEqual(coordinator.displays.count, 2)
    }

    @MainActor
    func testEngineDeallocatesWithoutShutdownNoRetainCycle() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperRetainTest-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("retain_check.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 1.0, width: 160, height: 90, fps: 15)

        weak var weakEngine: SeamlessLoopEngine?
        weak var weakFront: VideoPlayerSlot?
        weak var weakBack: VideoPlayerSlot?

        autoreleasepool {
            let hostLayer = CALayer()
            hostLayer.frame = CGRect(x: 0, y: 0, width: 160, height: 90)
            let engine = SeamlessLoopEngine(hostLayer: hostLayer, loopCrossfadeMs: 0, prerollLeadMs: 400)
            weakEngine = engine
            weakFront = engine.frontSlot
            weakBack = engine.backSlot
            engine.load(url: videoURL)
            // Intentionally drop engine without calling shutdown() to verify zero retain cycle.
        }

        let deallocated = pumpMainRunLoop(timeout: 1.5) {
            weakEngine == nil && weakFront == nil && weakBack == nil
        }
        XCTAssertTrue(deallocated, "Expected SeamlessLoopEngine and both VideoPlayerSlots to deallocate without retain cycles")
    }

    // MARK: - 5. Circular Drift Calibration & Boundary Guard

    func testCircularDriftAndBoundaryGuard() {
        // Wrap-around across loop seam: 0.05s vs 9.95s on 10s loop -> 0.10s circular difference
        XCTAssertEqual(
            SeamlessLoopEngine.circularTimeDifference(t1: 0.05, t2: 9.95, duration: 10.0),
            0.10,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.circularTimeDifference(t1: 3.0, t2: 4.2, duration: 10.0),
            1.2,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.circularTimeDifference(t1: 2.0, t2: 7.0, duration: 10.0),
            5.0,
            accuracy: 1e-6
        )

        // Boundary guard = max(0.8, fadeSec + prerollSec + 0.4)
        XCTAssertEqual(
            SeamlessLoopEngine.syncBoundaryGuardSeconds(effectiveFadeSeconds: 0.0, effectivePrerollLeadSeconds: 0.2),
            0.8,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.syncBoundaryGuardSeconds(effectiveFadeSeconds: 1.5, effectivePrerollLeadSeconds: 1.0),
            2.9,
            accuracy: 1e-6
        )

        XCTAssertTrue(SeamlessLoopEngine.isNearLoopBoundary(time: 0.5, duration: 10.0, boundaryGuard: 2.0))
        XCTAssertTrue(SeamlessLoopEngine.isNearLoopBoundary(time: 8.5, duration: 10.0, boundaryGuard: 2.0))
        XCTAssertFalse(SeamlessLoopEngine.isNearLoopBoundary(time: 5.0, duration: 10.0, boundaryGuard: 2.0))
    }

    @MainActor
    func testSyncDriftCalibrationRulesAndPriority() {
        // Reference selection priority: primary playing > any playing > primary ready > any ready
        let s1 = SyncParticipantSnapshot(
            displayKey: "secondary",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 10.0,
            currentTimeSeconds: 5.0,
            swapState: .idle
        )
        let s2PausedPrimary = SyncParticipantSnapshot(
            displayKey: "primary",
            isPrimary: true,
            isReady: true,
            isPlaying: false,
            isPaused: true,
            durationSeconds: 10.0,
            currentTimeSeconds: 5.0,
            swapState: .idle
        )
        XCTAssertEqual(
            WallpaperCoordinator.selectReferenceDisplayKey(from: [s2PausedPrimary, s1]),
            "secondary"
        )

        // Drift >= 0.35s triggers correction in safe mid-clip region
        let ref = SyncParticipantSnapshot(
            displayKey: "primary",
            isPrimary: true,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 6.0,
            swapState: .idle
        )
        let drifted = SyncParticipantSnapshot(
            displayKey: "right",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 6.55,
            swapState: .idle,
            lastDriftSeekTime: 0
        )
        let inSync = SyncParticipantSnapshot(
            displayKey: "left",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 6.15,
            swapState: .idle,
            lastDriftSeekTime: 0
        )
        let cooledDown = SyncParticipantSnapshot(
            displayKey: "top",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 7.0,
            swapState: .idle,
            lastDriftSeekTime: 98.0
        )
        let swapping = SyncParticipantSnapshot(
            displayKey: "bottom",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 7.2,
            swapState: .prerolling,
            lastDriftSeekTime: 0
        )

        let corrections = WallpaperCoordinator.evaluateSyncDriftCorrections(
            participants: [ref, drifted, inSync, cooledDown, swapping],
            now: 100.0,
            requestedCrossfadeMs: 1000,
            requestedPrerollLeadMs: 1000
        )
        XCTAssertEqual(corrections.count, 1)
        XCTAssertEqual(corrections[0].displayKey, "right")
        XCTAssertEqual(corrections[0].targetTimeSeconds, 6.0, accuracy: 1e-6)
        XCTAssertEqual(corrections[0].observedDriftSeconds, 0.55, accuracy: 1e-6)

        // Near loop boundary: no drift corrections issued
        let refNearEnd = SyncParticipantSnapshot(
            displayKey: "primary",
            isPrimary: true,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 10.5,
            swapState: .idle
        )
        let followerNearEnd = SyncParticipantSnapshot(
            displayKey: "right",
            isPrimary: false,
            isReady: true,
            isPlaying: true,
            isPaused: false,
            durationSeconds: 12.0,
            currentTimeSeconds: 9.8,
            swapState: .idle
        )
        let boundaryCorrections = WallpaperCoordinator.evaluateSyncDriftCorrections(
            participants: [refNearEnd, followerNearEnd],
            now: 200.0,
            requestedCrossfadeMs: 1500,
            requestedPrerollLeadMs: 1000
        )
        XCTAssertTrue(boundaryCorrections.isEmpty)
    }

    // MARK: - 6. DesktopWallpaperWindow Configuration & Negative Coordinates

    @MainActor
    func testDesktopWallpaperWindowAttributesAndNegativeCoordinates() {
        let negativeFrame = CGRect(x: -1920, y: -120, width: 1920, height: 1080)
        let display = DisplayInfo(
            displayID: 42,
            stableKey: "TEST-LEFT-NEG",
            displayNumber: 1,
            friendlyName: "Left External",
            positionTag: "左侧",
            isPrimary: false,
            cocoaFrame: negativeFrame,
            cocoaVisibleFrame: negativeFrame,
            quartzBounds: negativeFrame,
            pixelWidth: 1920,
            pixelHeight: 1080,
            backingScaleFactor: 1.0
        )

        let window = DesktopWallpaperWindow(display: display, isDesktopLevel: true)
        defer { window.closeAndDetach() }

        XCTAssertEqual(window.level, DesktopWallpaperWindow.desktopWindowLevel)
        XCTAssertEqual(window.level.rawValue, Int(CGWindowLevelForKey(.desktopWindow)))
        XCTAssertTrue(window.ignoresMouseEvents)
        XCTAssertFalse(window.canBecomeKey)
        XCTAssertFalse(window.canBecomeMain)
        XCTAssertTrue(window.collectionBehavior.contains(.canJoinAllSpaces))
        XCTAssertTrue(window.collectionBehavior.contains(.stationary))
        XCTAssertTrue(window.collectionBehavior.contains(.ignoresCycle))
        XCTAssertTrue(window.collectionBehavior.contains(.fullScreenNone))
        XCTAssertEqual(window.constrainFrameRect(negativeFrame, to: nil), negativeFrame)
        XCTAssertEqual(window.frame.origin.x, negativeFrame.origin.x, accuracy: 1.0)
        XCTAssertEqual(window.frame.origin.y, negativeFrame.origin.y, accuracy: 1.0)
        XCTAssertEqual(window.frame.size.width, negativeFrame.size.width, accuracy: 1.0)
        XCTAssertEqual(window.frame.size.height, negativeFrame.size.height, accuracy: 1.0)
        XCTAssertTrue(window.containerLayer === window.hostLayer)

        var reportedBounds: CGRect?
        window.onBoundsChange = { bounds in
            reportedBounds = bounds
        }
        let resizedFrame = CGRect(x: -2560, y: 0, width: 2560, height: 1440)
        window.updateFrame(resizedFrame)
        XCTAssertEqual(reportedBounds, CGRect(x: 0, y: 0, width: 2560, height: 1440))
    }

    // MARK: - 7. Real AVAssetWriter H.264 Dual-Slot Preroll + Crossfade & Direct-Cut Tests

    @MainActor
    func testRealDualSlotPrerollCrossfadeAndDirectCutLoop() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperTests-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("synthetic_loop_test.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 2.0, width: 320, height: 180, fps: 30)
        XCTAssertTrue(FileManager.default.fileExists(atPath: videoURL.path))

        // Phase A: 400ms Smoothstep crossfade + 600ms preroll
        do {
            let hostLayer = CALayer()
            hostLayer.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
            let engine = SeamlessLoopEngine(hostLayer: hostLayer, loopCrossfadeMs: 400, prerollLeadMs: 600)
            defer { engine.shutdown() }

            engine.load(url: videoURL)
            engine.play()

            let reachedSwap = pumpMainRunLoop(timeout: 7.0) {
                let t = engine.telemetry
                return t.seamlessSwapCount >= 1 && t.swapState == .idle
            }
            let t = engine.telemetry

            XCTAssertTrue(reachedSwap, "Expected >=1 crossfade swap and return to .idle, got \(t)")
            XCTAssertEqual(t.errorCount, 0)
            XCTAssertTrue(t.isDualSlotActive)
            XCTAssertGreaterThanOrEqual(t.durationSeconds, 1.8)
            XCTAssertGreaterThanOrEqual(t.prerollAttemptCount, 1)
            XCTAssertGreaterThanOrEqual(t.prerollReadyCount, 1)
            XCTAssertGreaterThanOrEqual(t.seamlessSwapCount, 1)
            XCTAssertGreaterThanOrEqual(t.crossfadeStepsObserved, 5)

            // Verify zero-CoreAudio mute & disabled audio tracks on both slots
            XCTAssertTrue(engine.frontSlot.player.isMuted)
            XCTAssertEqual(engine.frontSlot.player.volume, 0.0)
            XCTAssertTrue(engine.frontSlot.isAudioDisabledVerified)
            XCTAssertGreaterThanOrEqual(engine.frontSlot.audioTracksDisabledCount, 1)
            XCTAssertTrue(engine.backSlot.player.isMuted)
            XCTAssertEqual(engine.backSlot.player.volume, 0.0)
            XCTAssertTrue(engine.backSlot.isAudioDisabledVerified)
            XCTAssertGreaterThanOrEqual(engine.backSlot.audioTracksDisabledCount, 1)

            // After swap + rearm: front visible on top (z=1), back hidden underneath (z=0)
            let frontLayer = engine.outputLayer(forSlot: engine.frontSlot)
            let backLayer = engine.outputLayer(forSlot: engine.backSlot)
            XCTAssertEqual(frontLayer?.zPosition, 1)
            XCTAssertEqual(frontLayer?.isHidden, false)
            XCTAssertEqual(backLayer?.zPosition, 0)
            XCTAssertEqual(backLayer?.isHidden, true)
        }

        // Phase B: 0ms prerolled direct cut (zero crossfade steps, preroll still warms frame 0)
        do {
            let hostLayer = CALayer()
            hostLayer.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
            let engine = SeamlessLoopEngine(hostLayer: hostLayer, loopCrossfadeMs: 0, prerollLeadMs: 600)
            defer { engine.shutdown() }

            engine.load(url: videoURL)
            engine.play()

            let reachedSwap = pumpMainRunLoop(timeout: 7.0) {
                let t = engine.telemetry
                return t.seamlessSwapCount >= 1 && t.swapState == .idle
            }
            let t = engine.telemetry

            XCTAssertTrue(reachedSwap, "Expected >=1 direct-cut swap and return to .idle, got \(t)")
            XCTAssertEqual(t.errorCount, 0)
            XCTAssertTrue(t.isDualSlotActive)
            XCTAssertGreaterThanOrEqual(t.prerollAttemptCount, 1)
            XCTAssertGreaterThanOrEqual(t.prerollReadyCount, 1)
            XCTAssertGreaterThanOrEqual(t.seamlessSwapCount, 1)
            XCTAssertEqual(t.crossfadeStepsObserved, 0)
        }

        // Phase C: WallpaperCoordinator multi-display orchestration (offscreen mode for CI/headless)
        do {
            let d1 = DisplayInfo(
                displayID: 1,
                stableKey: "DISP-MAIN",
                displayNumber: 1,
                friendlyName: "Main",
                positionTag: "主屏",
                isPrimary: true,
                cocoaFrame: CGRect(x: 0, y: 0, width: 640, height: 360),
                cocoaVisibleFrame: CGRect(x: 0, y: 0, width: 640, height: 360),
                quartzBounds: CGRect(x: 0, y: 0, width: 640, height: 360),
                pixelWidth: 640,
                pixelHeight: 360
            )
            let d2 = DisplayInfo(
                displayID: 2,
                stableKey: "DISP-LEFT",
                displayNumber: 2,
                friendlyName: "Left",
                positionTag: "左侧",
                isPrimary: false,
                cocoaFrame: CGRect(x: -640, y: 0, width: 640, height: 360),
                cocoaVisibleFrame: CGRect(x: -640, y: 0, width: 640, height: 360),
                quartzBounds: CGRect(x: -640, y: 0, width: 640, height: 360),
                pixelWidth: 640,
                pixelHeight: 360
            )

            var cfg = AppConfig()
            cfg.syncVideoPath = videoURL.path
            cfg.mode = .sync
            cfg.loopCrossfadeMs = 400
            cfg.prerollLeadMs = 600

            let coordinator = WallpaperCoordinator(
                config: cfg,
                displays: [d1, d2],
                createDesktopWindows: false
            )
            defer { coordinator.shutdown() }

            coordinator.rebuildPlayers()
            XCTAssertEqual(coordinator.activeDisplayKeys.count, 2)

            let bothReady = pumpMainRunLoop(timeout: 3.0) {
                let map = coordinator.telemetryByDisplayKey()
                return (map["DISP-MAIN"]?.durationSeconds ?? 0) > 1.5
                    && (map["DISP-LEFT"]?.durationSeconds ?? 0) > 1.5
            }
            XCTAssertTrue(bothReady)
            XCTAssertTrue(coordinator.statusSummary().contains("2/2"))

            coordinator.setAutoPauseState(reaperPaused: false, sessionLocked: false, occludedKeys: ["DISP-LEFT"])
            XCTAssertTrue(coordinator.telemetryByDisplayKey()["DISP-LEFT"]?.isPaused == true)
            XCTAssertTrue(coordinator.telemetryByDisplayKey()["DISP-MAIN"]?.isPaused == false)
            XCTAssertTrue(coordinator.statusSummary().contains("1/2"))

            coordinator.setUserPaused(true)
            XCTAssertTrue(coordinator.statusSummary().contains("手动暂停"))
            coordinator.setUserPaused(false)
            coordinator.setAutoPauseState(reaperPaused: false, sessionLocked: false, occludedKeys: [])
            coordinator.resyncAll()
            XCTAssertTrue(coordinator.telemetryByDisplayKey()["DISP-MAIN"]?.isPaused == false)
            XCTAssertTrue(coordinator.telemetryByDisplayKey()["DISP-LEFT"]?.isPaused == false)
        }
    }

    // MARK: - 8. Zero-Copy Shared Decode Fan-Out Tests

    @MainActor
    func testMultiDisplaySyncSharesSingleEngine() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperFanOutSync-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("shared_4screen.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 1.8, width: 160, height: 90, fps: 15)

        let displays = (1...4).map { idx in
            DisplayInfo(
                displayID: CGDirectDisplayID(idx),
                stableKey: "SYNC-DISP-\(idx)",
                displayNumber: idx,
                friendlyName: "Display \(idx)",
                positionTag: idx == 1 ? "主屏" : "扩展",
                isPrimary: idx == 1,
                cocoaFrame: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                cocoaVisibleFrame: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                quartzBounds: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                pixelWidth: 640,
                pixelHeight: 360
            )
        }

        var cfg = AppConfig()
        cfg.mode = .sync
        cfg.singleEngine = true
        cfg.syncVideoPath = videoURL.path

        let coordinator = WallpaperCoordinator(config: cfg, displays: displays, createDesktopWindows: false)
        defer { coordinator.shutdown() }

        coordinator.rebuildPlayers()

        XCTAssertEqual(coordinator.activeEngineCount, 1)
        XCTAssertEqual(coordinator.activeWindowCount, 4)
        XCTAssertEqual(coordinator.activeDisplayKeys.count, 4)

        let engine1 = coordinator.sharedEngine(forDisplayKey: "SYNC-DISP-1")
        XCTAssertNotNil(engine1)
        XCTAssertEqual(engine1?.outputCount, 4)
        XCTAssertEqual(engine1?.isDirectRingBufferActive, true)
        XCTAssertEqual(engine1?.isSingleEngineLooperActive, false)
        XCTAssertEqual(engine1?.hasActiveLoopTimer, false)
        XCTAssertEqual(engine1?.isEngineAppNapExemptActive, true)
        for idx in 2...4 {
            XCTAssertTrue(coordinator.sharedEngine(forDisplayKey: "SYNC-DISP-\(idx)") === engine1)
        }

        let singleSummary = coordinator.statusSummary()
        XCTAssertTrue(singleSummary.contains("4/4"), "Expected 4/4 in summary, got \(singleSummary)")
        XCTAssertTrue(singleSummary.contains("极限省电直通 · 1路硬解"), "Expected direct ring IOSurface label, got \(singleSummary)")

        // Toggling singleEngine -> false via applyConfig rebuilds into dual-slot shared fan-out automatically.
        cfg.singleEngine = false
        coordinator.applyConfig(cfg)
        coordinator.rebuildPlayers()
        let rebuiltEngine = coordinator.sharedEngine(forDisplayKey: "SYNC-DISP-1")
        XCTAssertNotNil(rebuiltEngine)
        XCTAssertFalse(rebuiltEngine === engine1)
        XCTAssertEqual(rebuiltEngine?.isDirectRingBufferActive, false)
        XCTAssertEqual(rebuiltEngine?.isSingleEngineLooperActive, false)
        XCTAssertEqual(coordinator.activeEngineCount, 1)
        XCTAssertEqual(coordinator.activeWindowCount, 4)
        let dualSummary = coordinator.statusSummary()
        XCTAssertTrue(dualSummary.contains("4/4"), "Expected 4/4 in summary, got \(dualSummary)")
        XCTAssertTrue(dualSummary.contains("1路共享硬解"), "Expected shared decode label in summary, got \(dualSummary)")
    }

    @MainActor
    func testIndependentModeGroupsEnginesByCanonicalVideoPath() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperFanOutIndep-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let subDir = tempDir.appendingPathComponent("sub", isDirectory: true)
        try FileManager.default.createDirectory(at: subDir, withIntermediateDirectories: true)

        let videoA = tempDir.appendingPathComponent("videoA.mp4")
        let videoB = tempDir.appendingPathComponent("videoB.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoA, durationSeconds: 1.6, width: 160, height: 90, fps: 15)
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoB, durationSeconds: 1.6, width: 160, height: 90, fps: 15)

        let displays = (1...4).map { idx in
            DisplayInfo(
                displayID: CGDirectDisplayID(10 + idx),
                stableKey: "IND-DISP-\(idx)",
                displayNumber: idx,
                friendlyName: "Screen \(idx)",
                positionTag: idx == 1 ? "主屏" : "副屏",
                isPrimary: idx == 1,
                cocoaFrame: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                cocoaVisibleFrame: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                quartzBounds: CGRect(x: CGFloat((idx - 1) * 640), y: 0, width: 640, height: 360),
                pixelWidth: 640,
                pixelHeight: 360
            )
        }

        // 3 displays share videoA (D1/D2 via default, D3 via non-canonical path sub/../videoA.mp4);
        // D4 uses distinct videoB -> must create exactly 2 shared engines across 4 windows.
        var cfg = AppConfig()
        cfg.mode = .independent
        cfg.syncVideoPath = videoA.path
        cfg.monitors["IND-DISP-1"] = MonitorConfigEntry(enabled: true, videoPath: "")
        cfg.monitors["IND-DISP-2"] = MonitorConfigEntry(enabled: true, videoPath: "")
        cfg.monitors["IND-DISP-3"] = MonitorConfigEntry(
            enabled: true,
            videoPath: subDir.path + "/../videoA.mp4"
        )
        cfg.monitors["IND-DISP-4"] = MonitorConfigEntry(enabled: true, videoPath: videoB.path)

        let coordinator = WallpaperCoordinator(config: cfg, displays: displays, createDesktopWindows: false)
        defer { coordinator.shutdown() }

        coordinator.rebuildPlayers()

        XCTAssertEqual(coordinator.activeEngineCount, 2)
        XCTAssertEqual(coordinator.activeWindowCount, 4)

        let eng1 = coordinator.sharedEngine(forDisplayKey: "IND-DISP-1")
        let eng2 = coordinator.sharedEngine(forDisplayKey: "IND-DISP-2")
        let eng3 = coordinator.sharedEngine(forDisplayKey: "IND-DISP-3")
        let eng4 = coordinator.sharedEngine(forDisplayKey: "IND-DISP-4")
        XCTAssertNotNil(eng1)
        XCTAssertNotNil(eng4)
        XCTAssertTrue(eng1 === eng2)
        XCTAssertTrue(eng1 === eng3)
        XCTAssertFalse(eng1 === eng4)
        XCTAssertEqual(eng1?.outputCount, 3)
        XCTAssertEqual(eng4?.outputCount, 1)

        // Switching D4 back to default tears down videoB's engine and fans all 4 displays onto videoA's engine.
        cfg.monitors["IND-DISP-4"] = MonitorConfigEntry(enabled: true, videoPath: "")
        coordinator.applyConfig(cfg)
        coordinator.rebuildPlayers()
        XCTAssertEqual(coordinator.activeEngineCount, 1)
        XCTAssertEqual(coordinator.activeWindowCount, 4)
        XCTAssertTrue(coordinator.sharedEngine(forDisplayKey: "IND-DISP-4") === eng1)
        XCTAssertEqual(eng1?.outputCount, 4)
    }

    @MainActor
    func testPerOutputOcclusionUnbindsAndAllOccludedPausesEngine() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperOcclusion-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("occlusion_clip.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 2.0, width: 160, height: 90, fps: 15)

        let layer1 = CALayer()
        layer1.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
        let layer2 = CALayer()
        layer2.frame = CGRect(x: 0, y: 0, width: 320, height: 180)

        let engine = SeamlessLoopEngine(hostLayer: nil, loopCrossfadeMs: 400, prerollLeadMs: 600)
        defer { engine.shutdown() }

        engine.attachOutput(id: "D1", to: layer1, occluded: false)
        engine.attachOutput(id: "D2", to: layer2, occluded: false)
        engine.load(url: videoURL)
        engine.play()

        let startedPlaying = pumpMainRunLoop(timeout: 3.0) {
            engine.telemetry.isPlaying && engine.telemetry.durationSeconds > 1.5
        }
        XCTAssertTrue(startedPlaying, "Shared engine should start playing when outputs are visible")

        // Occlude D1 only: D1 layers unbind (player == nil) & hide, D2 remains bound & engine keeps decoding.
        engine.setOutputOccluded(id: "D1", occluded: true)
        let out1 = engine.outputSurfaces(for: "D1")
        let out2 = engine.outputSurfaces(for: "D2")
        XCTAssertNil(out1?.layerForA.player)
        XCTAssertNil(out1?.layerForB.player)
        XCTAssertEqual(out1?.layerForA.isHidden, true)
        XCTAssertEqual(out1?.layerForB.isHidden, true)
        XCTAssertTrue(out2?.layerForA.player === engine.slotA.player)
        XCTAssertTrue(out2?.layerForB.player === engine.slotB.player)
        XCTAssertFalse(engine.isPaused)
        XCTAssertFalse(engine.areAllOutputsOccluded)
        XCTAssertEqual(engine.visibleOutputCount, 1)

        // Occlude D2 as well: all outputs occluded -> decoder automatically pauses (0% CPU).
        engine.setOutputOccluded(id: "D2", occluded: true)
        XCTAssertNil(out2?.layerForA.player)
        XCTAssertNil(out2?.layerForB.player)
        XCTAssertTrue(engine.areAllOutputsOccluded)
        XCTAssertTrue(engine.isPaused)
        XCTAssertEqual(engine.slotA.player.rate, 0.0)
        XCTAssertEqual(engine.slotB.player.rate, 0.0)
        XCTAssertEqual(engine.visibleOutputCount, 0)

        // Unocclude D1: immediately rebinds players, restores front visibility, and auto-resumes playback.
        engine.setOutputOccluded(id: "D1", occluded: false)
        XCTAssertFalse(engine.areAllOutputsOccluded)
        XCTAssertFalse(engine.isPaused)
        XCTAssertTrue(out1?.layerForA.player === engine.slotA.player)
        XCTAssertTrue(out1?.layerForB.player === engine.slotB.player)
        let d1FrontLayer = engine.outputLayer(forSlot: engine.frontSlot, outputID: "D1")
        XCTAssertEqual(d1FrontLayer?.zPosition, 1)
        XCTAssertEqual(d1FrontLayer?.isHidden, false)
        XCTAssertNil(out2?.layerForA.player)

        let resumed = pumpMainRunLoop(timeout: 2.0) { engine.telemetry.isPlaying }
        XCTAssertTrue(resumed, "Shared engine should auto-resume once any output becomes visible")
    }

    @MainActor
    func testMultiOutputSharedDualSlotPrerollCrossfadeAndDirectCutAtomicSync() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperMultiOutLoop-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("multi_output_loop.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 2.0, width: 320, height: 180, fps: 30)

        for (crossfadeMs, expectSteps) in [(400, true), (0, false)] {
            let containers = (1...3).map { _ -> CALayer in
                let layer = CALayer()
                layer.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
                return layer
            }

            let engine = SeamlessLoopEngine(hostLayer: nil, loopCrossfadeMs: crossfadeMs, prerollLeadMs: 600)
            defer { engine.shutdown() }

            for (idx, container) in containers.enumerated() {
                engine.attachOutput(id: "OUT-\(idx + 1)", to: container, occluded: false)
            }
            engine.load(url: videoURL)
            engine.play()

            // Verify zero-copy player sharing across all 3 output layer pairs.
            for idx in 1...3 {
                let surfaces = engine.outputSurfaces(for: "OUT-\(idx)")
                XCTAssertTrue(surfaces?.layerForA.player === engine.slotA.player)
                XCTAssertTrue(surfaces?.layerForB.player === engine.slotB.player)
                XCTAssertEqual(surfaces?.layerForA.videoGravity, .resizeAspectFill)
                XCTAssertEqual(surfaces?.layerForB.videoGravity, .resizeAspectFill)
            }

            let swapped = pumpMainRunLoop(timeout: 7.0) {
                let t = engine.telemetry
                return t.seamlessSwapCount >= 1 && t.swapState == .idle
            }
            let t = engine.telemetry
            XCTAssertTrue(swapped, "Expected shared multi-output swap for crossfadeMs=\(crossfadeMs), got \(t)")
            XCTAssertEqual(t.errorCount, 0)
            XCTAssertTrue(t.isDualSlotActive)
            XCTAssertGreaterThanOrEqual(t.prerollAttemptCount, 1)
            XCTAssertGreaterThanOrEqual(t.prerollReadyCount, 1)
            XCTAssertGreaterThanOrEqual(t.seamlessSwapCount, 1)
            if expectSteps {
                XCTAssertGreaterThanOrEqual(t.crossfadeStepsObserved, 5)
            } else {
                XCTAssertEqual(t.crossfadeStepsObserved, 0)
            }

            // Every output surface must be atomically aligned on the newly promoted front slot.
            for idx in 1...3 {
                let outID = "OUT-\(idx)"
                let frontLayer = engine.outputLayer(forSlot: engine.frontSlot, outputID: outID)
                let backLayer = engine.outputLayer(forSlot: engine.backSlot, outputID: outID)
                XCTAssertEqual(frontLayer?.zPosition, 1, "Output \(outID) front zPosition mismatch")
                XCTAssertEqual(frontLayer?.isHidden, false, "Output \(outID) front should be visible")
                XCTAssertEqual(frontLayer?.opacity, 1.0, "Output \(outID) front opacity mismatch")
                XCTAssertEqual(backLayer?.zPosition, 0, "Output \(outID) back zPosition mismatch")
                XCTAssertEqual(backLayer?.isHidden, true, "Output \(outID) back should be hidden")
            }
        }
    }

    // MARK: - 9. Single-Engine AVPlayerLooper & Phase-Locked Overlap Direct Cut Tests

    @MainActor
    func testSingleEngineAVPlayerLooperMultiDisplayZeroTimerAndOcclusion() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperSingleEngine-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("baked_seamless_clip.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 2.0, width: 160, height: 90, fps: 15)

        let containers = (1...3).map { _ -> CALayer in
            let l = CALayer()
            l.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
            return l
        }

        let engine = SeamlessLoopEngine(
            hostLayer: nil,
            loopCrossfadeMs: 3000,
            prerollLeadMs: 1000,
            singleEngineMode: true,
            preferDirectRingBuffer: false
        )
        defer { engine.shutdown() }

        for (idx, c) in containers.enumerated() {
            engine.attachOutput(id: "M\(idx + 1)", to: c, occluded: false)
        }
        engine.load(url: videoURL)
        engine.play()

        let readyAndPlaying = pumpMainRunLoop(timeout: 3.0) {
            let t = engine.telemetry
            return t.isPlaying && t.durationSeconds > 1.5
        }
        XCTAssertTrue(readyAndPlaying, "Single-engine AVPlayerLooper should start playing")

        let tel = engine.telemetry
        XCTAssertTrue(tel.isSingleEngineLooperActive)
        XCTAssertFalse(tel.isDualSlotActive)
        XCTAssertEqual(tel.errorCount, 0)
        XCTAssertFalse(engine.hasActiveLoopTimer, "AVPlayerLooper mode must have zero Swift loop timer")
        XCTAssertTrue(engine.isEngineAppNapExemptActive, "AVPlayerLooper active playback must hold App Nap exemption")
        XCTAssertNotNil(engine.queuePlayer)
        XCTAssertNotNil(engine.playerLooper)
        XCTAssertNil(engine.slotA.player.currentItem)
        XCTAssertNil(engine.slotB.player.currentItem)
        XCTAssertEqual(engine.queuePlayer?.isMuted, true)
        XCTAssertEqual(engine.queuePlayer?.volume, 0.0)
        XCTAssertTrue(engine.singleEngineAudioDisabledVerified)
        XCTAssertGreaterThanOrEqual(engine.singleEngineAudioTracksDisabledCount, 1)

        // All 3 displays share 1 AVQueuePlayer on layerForA; layerForB stays unbound & hidden.
        for idx in 1...3 {
            let s = engine.outputSurfaces(for: "M\(idx)")
            XCTAssertTrue(s?.layerForA.player === engine.queuePlayer)
            XCTAssertEqual(s?.layerForA.opacity, 1.0)
            XCTAssertEqual(s?.layerForA.isHidden, false)
            XCTAssertNil(s?.layerForB.player)
            XCTAssertEqual(s?.layerForB.isHidden, true)
        }

        // Single display occluded: unbinds only M1, keeps queuePlayer running for M2/M3.
        engine.setOutputOccluded(id: "M1", occluded: true)
        XCTAssertNil(engine.outputSurfaces(for: "M1")?.layerForA.player)
        XCTAssertEqual(engine.outputSurfaces(for: "M1")?.layerForA.isHidden, true)
        XCTAssertTrue(engine.outputSurfaces(for: "M2")?.layerForA.player === engine.queuePlayer)
        XCTAssertFalse(engine.isPaused)

        // All displays occluded: pauses queuePlayer (0% CPU) and releases App Nap exemption.
        engine.setOutputOccluded(id: "M2", occluded: true)
        engine.setOutputOccluded(id: "M3", occluded: true)
        XCTAssertTrue(engine.areAllOutputsOccluded)
        XCTAssertTrue(engine.isPaused)
        XCTAssertFalse(engine.isEngineAppNapExemptActive)
        XCTAssertEqual(engine.queuePlayer?.rate, 0.0)

        // Unocclude M2: immediately rebinds queuePlayer, restores App Nap exemption, and resumes playback.
        engine.setOutputOccluded(id: "M2", occluded: false)
        XCTAssertFalse(engine.isPaused)
        XCTAssertTrue(engine.isEngineAppNapExemptActive)
        XCTAssertTrue(engine.outputSurfaces(for: "M2")?.layerForA.player === engine.queuePlayer)
        XCTAssertEqual(engine.outputSurfaces(for: "M2")?.layerForA.isHidden, false)
        let resumed = pumpMainRunLoop(timeout: 2.0) { engine.telemetry.isPlaying }
        XCTAssertTrue(resumed, "AVQueuePlayer should resume once M2 becomes visible")
    }

    @MainActor
    func testPhaseLockedBakedOverlapDirectCutLogicAndPlayback() throws {
        // Pure math: trigger lead respects bakedOverlapSeconds capped by duration * 0.35
        XCTAssertEqual(
            SeamlessLoopEngine.phaseLockedTriggerLeadSeconds(duration: 10.0, bakedOverlapSeconds: 1.0),
            1.0,
            accuracy: 1e-6
        )
        XCTAssertEqual(
            SeamlessLoopEngine.phaseLockedTriggerLeadSeconds(duration: 2.0, bakedOverlapSeconds: 1.0),
            0.7,
            accuracy: 1e-6
        )

        // State machine: enters prestart at dur - overlap with effectiveFade == 0.0 and skips crossfading
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .idle,
                remainingSeconds: 0.95,
                durationSeconds: 10.0,
                requestedCrossfadeMs: 3000,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: true,
                backTimeSeconds: 0.0,
                prestartElapsedMs: 0,
                activeCrossfadeMs: 0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0,
                isFrontFallbackSeekPending: false,
                bakedOverlapSeconds: 1.0
            ),
            .beginPrestart(effectiveFadeSeconds: 0.0)
        )
        XCTAssertEqual(
            SeamlessLoopEngine.evaluateStep(
                state: .prestarting,
                remainingSeconds: 0.90,
                durationSeconds: 10.0,
                requestedCrossfadeMs: 3000,
                requestedPrerollLeadMs: 1000,
                isDualSlotActive: true,
                isBackReady: true,
                isBackArmedAtZero: false,
                backTimeSeconds: 0.04,
                prestartElapsedMs: 35.0,
                activeCrossfadeMs: 0.0,
                crossfadeElapsedMs: 0,
                rearmElapsedMs: 0,
                isFrontFallbackSeekPending: false,
                bakedOverlapSeconds: 1.0
            ),
            .performAtomicSwap
        )

        // Real playback with `_ol1000_` filename: uses phase-locked dual-slot atomic cut with 0 opacity steps
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperOverlap-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let overlapURL = tempDir.appendingPathComponent("demo_160x90_3s_ol1000_baked_deadbeef.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: overlapURL, durationSeconds: 2.0, width: 160, height: 90, fps: 30)

        let hostLayer = CALayer()
        hostLayer.frame = CGRect(x: 0, y: 0, width: 160, height: 90)
        let engine = SeamlessLoopEngine(
            hostLayer: hostLayer,
            loopCrossfadeMs: 3000,
            prerollLeadMs: 600,
            singleEngineMode: true,
            preferDirectRingBuffer: false
        )
        defer { engine.shutdown() }

        engine.load(url: overlapURL)
        engine.play()

        let swapped = pumpMainRunLoop(timeout: 7.0) {
            let t = engine.telemetry
            return t.seamlessSwapCount >= 1 && t.swapState == .idle
        }
        let tel = engine.telemetry
        XCTAssertTrue(swapped, "Expected phase-locked overlap swap, got \(tel)")
        XCTAssertFalse(tel.isSingleEngineLooperActive)
        XCTAssertEqual(engine.bakedOverlapSeconds, 1.0, accuracy: 1e-6)
        XCTAssertTrue(tel.isDualSlotActive)
        XCTAssertEqual(tel.crossfadeStepsObserved, 0, "Phase-locked overlap must never animate layer opacity")
        XCTAssertEqual(tel.errorCount, 0)
        XCTAssertGreaterThanOrEqual(tel.prerollAttemptCount, 1)
        XCTAssertEqual(engine.outputLayer(forSlot: engine.frontSlot)?.opacity, 1.0)
    }

    // MARK: - 10. Direct VideoToolbox 5-Slot Zero-Copy Ring Buffer Tests

    func testDirectVideoToolboxPlayerLoopEndFormula() {
        // Non-overlap returns nil (play to natural EOF)
        XCTAssertNil(DirectVideoToolboxPlayer.computeLoopEndSeconds(duration: 10.0, fps: 30.0, bakedOverlapSeconds: 0.0))
        XCTAssertNil(DirectVideoToolboxPlayer.computeLoopEndSeconds(duration: 1.2, fps: 30.0, bakedOverlapSeconds: 1.0))

        // _ol1000_ on 10.0s @ 30fps: (10.0 - 1.0) - (1/30)*0.5 = 8.983333...
        let loopEnd10 = DirectVideoToolboxPlayer.computeLoopEndSeconds(duration: 10.0, fps: 30.0, bakedOverlapSeconds: 1.0)
        XCTAssertNotNil(loopEnd10)
        XCTAssertEqual(loopEnd10 ?? 0, 9.0 - (1.0 / 60.0), accuracy: 1e-6)

        // _ol500_ on 4.0s @ 60fps: (4.0 - 0.5) - (1/60)*0.5 = 3.491666...
        let loopEnd4 = DirectVideoToolboxPlayer.computeLoopEndSeconds(duration: 4.0, fps: 60.0, bakedOverlapSeconds: 0.5)
        XCTAssertNotNil(loopEnd4)
        XCTAssertEqual(loopEnd4 ?? 0, 3.5 - (1.0 / 120.0), accuracy: 1e-6)
    }

    @MainActor
    func testDirectVideoToolboxPlayerMultiWrapZeroUnderrunPauseAndMultiOutput() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperDirectRing-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let videoURL = tempDir.appendingPathComponent("direct_ring_loop.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: videoURL, durationSeconds: 0.8, width: 160, height: 90, fps: 30)

        let containers = (1...3).map { _ -> CALayer in
            let layer = CALayer()
            layer.frame = CGRect(x: 0, y: 0, width: 320, height: 180)
            return layer
        }

        let engine = SeamlessLoopEngine(
            hostLayer: nil,
            loopCrossfadeMs: 3000,
            prerollLeadMs: 1000,
            singleEngineMode: true
        )
        defer { engine.shutdown() }

        for (idx, container) in containers.enumerated() {
            engine.attachOutput(id: "DR-\(idx + 1)", to: container, occluded: false)
        }
        engine.load(url: videoURL)
        engine.play()

        XCTAssertTrue(engine.isDirectRingBufferActive)
        XCTAssertFalse(engine.isSingleEngineLooperActive)
        XCTAssertFalse(engine.hasActiveLoopTimer)
        XCTAssertNil(engine.queuePlayer)
        XCTAssertNil(engine.slotA.player.currentItem)
        XCTAssertNil(engine.slotB.player.currentItem)

        // Every attached display gets a pure CALayer directly presenting zero-copy IOSurface contents.
        XCTAssertEqual(engine.directPlayer?.isAppNapExemptActive, true)
        for idx in 1...3 {
            let sl = engine.directPlayer?.surfaceLayer(for: "DR-\(idx)")
            XCTAssertNotNil(sl)
            XCTAssertFalse(sl is AVSampleBufferDisplayLayer, "Must bypass CAImageQueue using pure CALayer")
            XCTAssertEqual(sl?.contentsGravity, .resizeAspectFill)
            XCTAssertEqual(sl?.isOpaque, true)
            XCTAssertEqual(sl?.isHidden, false)
            XCTAssertNotNil(sl?.contents, "Output DR-\(idx) must immediately display frame 0 IOSurface")
        }

        // Measure steady-state FPS across >= 2 wraps on a 30fps 0.8s clip.
        let cadenceStartTime = CACurrentMediaTime()
        let cadenceStartFrames = engine.telemetry.directPresentedFrames
        let wrappedTwice = pumpMainRunLoop(timeout: 5.0) {
            engine.telemetry.directLoopWrapCount >= 2
        }
        let cadenceElapsed = max(0.001, CACurrentMediaTime() - cadenceStartTime)
        let tel = engine.telemetry
        let framesDelta = tel.directPresentedFrames - cadenceStartFrames
        let measuredFps = Double(framesDelta) / cadenceElapsed

        XCTAssertTrue(wrappedTwice, "Expected >= 2 loop wraps, got \(tel)")
        XCTAssertTrue(tel.isDirectRingBufferActive)
        XCTAssertGreaterThanOrEqual(tel.directLoopWrapCount, 2)
        XCTAssertEqual(tel.directRingUnderruns, 0)
        XCTAssertGreaterThanOrEqual(measuredFps, 22.0, "Effective FPS too slow: \(measuredFps) fps (frames=\(framesDelta), dt=\(cadenceElapsed)s)")
        XCTAssertLessThanOrEqual(measuredFps, 36.0, "Effective FPS runaway detected: \(measuredFps) fps (frames=\(framesDelta), dt=\(cadenceElapsed)s)")
        XCTAssertEqual(tel.errorCount, 0)

        // Manual seek resets initial-fill guard cleanly without recording spurious ring underruns.
        engine.seek(to: 0.2)
        _ = pumpMainRunLoop(timeout: 0.25) { false }
        XCTAssertEqual(engine.telemetry.directRingUnderruns, 0)

        // Single-display occlusion hides & clears DR-1 contents while DR-2/DR-3 continue advancing.
        engine.setOutputOccluded(id: "DR-1", occluded: true)
        XCTAssertEqual(engine.directPlayer?.surfaceLayer(for: "DR-1")?.isHidden, true)
        XCTAssertNil(engine.directPlayer?.surfaceLayer(for: "DR-1")?.contents)
        XCTAssertEqual(engine.directPlayer?.surfaceLayer(for: "DR-2")?.isHidden, false)
        XCTAssertNotNil(engine.directPlayer?.surfaceLayer(for: "DR-2")?.contents)
        XCTAssertFalse(engine.isPaused)
        XCTAssertEqual(engine.directPlayer?.isAppNapExemptActive, true)

        // All displays occluded -> parks strict timer, releases App Nap, 0 frame advancement.
        engine.setOutputOccluded(id: "DR-2", occluded: true)
        engine.setOutputOccluded(id: "DR-3", occluded: true)
        XCTAssertTrue(engine.isPaused)
        XCTAssertEqual(engine.directPlayer?.isAppNapExemptActive, false)
        _ = pumpMainRunLoop(timeout: 0.06) { false }
        let framesWhenOccluded = engine.telemetry.directPresentedFrames
        _ = pumpMainRunLoop(timeout: 0.25) { false }
        XCTAssertEqual(
            engine.telemetry.directPresentedFrames,
            framesWhenOccluded,
            "All-occluded DirectVideoToolboxPlayer must freeze frame advancement at 0% CPU"
        )

        // Unocclude DR-2 -> immediately restores IOSurface contents, App Nap exemption, and resumes frames.
        engine.setOutputOccluded(id: "DR-2", occluded: false)
        XCTAssertFalse(engine.isPaused)
        XCTAssertEqual(engine.directPlayer?.surfaceLayer(for: "DR-2")?.isHidden, false)
        XCTAssertNotNil(engine.directPlayer?.surfaceLayer(for: "DR-2")?.contents)
        XCTAssertEqual(engine.directPlayer?.isAppNapExemptActive, true)
        let resumed = pumpMainRunLoop(timeout: 1.0) {
            engine.telemetry.directPresentedFrames > framesWhenOccluded + 3
        }
        XCTAssertTrue(resumed, "DirectVideoToolboxPlayer should resume after unoccluding DR-2")

        // Explicit pause parks timer, releases App Nap, and freezes frame counter cleanly.
        engine.pause()
        XCTAssertEqual(engine.directPlayer?.isAppNapExemptActive, false)
        _ = pumpMainRunLoop(timeout: 0.06) { false }
        let framesWhenPaused = engine.telemetry.directPresentedFrames
        _ = pumpMainRunLoop(timeout: 0.25) { false }
        XCTAssertEqual(engine.telemetry.directPresentedFrames, framesWhenPaused)

        // Post-shutdown latch: late setPaused(false) after shutdown must NOT leak App Nap.
        let dpRef = engine.directPlayer
        engine.shutdown()
        dpRef?.setPaused(false)
        XCTAssertEqual(dpRef?.isAppNapExemptActive, false)
    }

    @MainActor
    func testDirectVideoToolboxPlayerBakedOverlapTruncation() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperDirectOverlap-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        // 1.8s clip with _ol1000_ -> loopEnd = 1.8 - 1.0 - 0.0167 = ~0.783s,
        // so 2 wraps complete in ~1.7s instead of ~3.6s.
        let overlapURL = tempDir.appendingPathComponent("clip_160x90_ol1000_baked_abcdef12.mp4")
        try Self.synthesizeTestH264VideoWithSilentAudio(to: overlapURL, durationSeconds: 1.8, width: 160, height: 90, fps: 30)

        let hostLayer = CALayer()
        hostLayer.frame = CGRect(x: 0, y: 0, width: 160, height: 90)
        let engine = SeamlessLoopEngine(
            hostLayer: hostLayer,
            loopCrossfadeMs: 3000,
            prerollLeadMs: 600,
            singleEngineMode: true
        )
        defer { engine.shutdown() }

        engine.load(url: overlapURL)
        engine.play()

        XCTAssertTrue(engine.isDirectRingBufferActive)
        XCTAssertEqual(engine.bakedOverlapSeconds, 1.0, accuracy: 1e-6)

        let start = CACurrentMediaTime()
        let wrappedTwice = pumpMainRunLoop(timeout: 3.5) {
            engine.telemetry.directLoopWrapCount >= 2
        }
        let elapsed = CACurrentMediaTime() - start
        let tel = engine.telemetry

        XCTAssertTrue(wrappedTwice, "Expected >= 2 truncated overlap wraps, got \(tel)")
        XCTAssertLessThan(elapsed, 2.8, "Expected _ol1000_ truncation to wrap ~0.78s/cycle, took \(elapsed)s")
        XCTAssertEqual(tel.directRingUnderruns, 0)
        XCTAssertLessThan(tel.currentTimeSeconds, 0.90)
        XCTAssertEqual(tel.errorCount, 0)
    }

    // MARK: - Helpers

    @MainActor
    private func pumpMainRunLoop(timeout: TimeInterval, until condition: () -> Bool) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            if condition() {
                return true
            }
            RunLoop.main.run(mode: .default, before: Date().addingTimeInterval(0.015))
        }
        return condition()
    }

    /// Synthesizes a valid local H.264 MP4 with a silent AAC audio track using `AVAssetWriter`
    /// so tests verify real VideoToolbox decoding, dual-slot preroll, crossfade/direct-cut, and
    /// explicit `.audio` track disabling without external fixture dependencies.
    private static func synthesizeTestH264VideoWithSilentAudio(
        to url: URL,
        durationSeconds: Double,
        width: Int,
        height: Int,
        fps: Int32
    ) throws {
        if FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }

        let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)

        let videoSettings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width,
            AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 600_000,
                AVVideoMaxKeyFrameIntervalKey: Int(fps)
            ]
        ]
        let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
        videoInput.expectsMediaDataInRealTime = false

        let pixelBufferAttrs: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height
        ]
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(
            assetWriterInput: videoInput,
            sourcePixelBufferAttributes: pixelBufferAttrs
        )
        writer.add(videoInput)

        let sampleRate: Double = 44_100
        let audioSettings: [String: Any] = [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVNumberOfChannelsKey: 1,
            AVSampleRateKey: sampleRate,
            AVEncoderBitRateKey: 64_000
        ]
        let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
        audioInput.expectsMediaDataInRealTime = false
        writer.add(audioInput)

        guard writer.startWriting() else {
            throw writer.error ?? NSError(domain: "SyntheticVideo", code: 1, userInfo: nil)
        }
        writer.startSession(atSourceTime: .zero)

        let totalFrames = Int(durationSeconds * Double(fps))
        guard let pool = adaptor.pixelBufferPool else {
            throw NSError(domain: "SyntheticVideo", code: 2, userInfo: nil)
        }

        // Prepare audio format description for silent PCM -> AAC encoding.
        var asbd = AudioStreamBasicDescription(
            mSampleRate: sampleRate,
            mFormatID: kAudioFormatLinearPCM,
            mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
            mBytesPerPacket: 2,
            mFramesPerPacket: 1,
            mBytesPerFrame: 2,
            mChannelsPerFrame: 1,
            mBitsPerChannel: 16,
            mReserved: 0
        )
        var formatDesc: CMAudioFormatDescription?
        let fmtStatus = CMAudioFormatDescriptionCreate(
            allocator: kCFAllocatorDefault,
            asbd: &asbd,
            layoutSize: 0,
            layout: nil,
            magicCookieSize: 0,
            magicCookie: nil,
            extensions: nil,
            formatDescriptionOut: &formatDesc
        )
        guard fmtStatus == noErr, let audioFormatDesc = formatDesc else {
            throw NSError(domain: "SyntheticVideo", code: 5, userInfo: nil)
        }

        // Feed video and audio concurrently via requestMediaDataWhenReady(on:) so AVAssetWriter
        // can interleave tracks without back-pressure deadlocks.
        let group = DispatchGroup()
        let errorLock = NSLock()
        var capturedError: Error?
        func recordError(_ error: Error) {
            errorLock.lock()
            if capturedError == nil { capturedError = error }
            errorLock.unlock()
        }

        group.enter()
        let videoQueue = DispatchQueue(label: "com.shawn.LiteVideoWallpaper.test.videoWriter")
        var frameIndex = 0
        var videoCompleted = false
        videoInput.requestMediaDataWhenReady(on: videoQueue) {
            while videoInput.isReadyForMoreMediaData && frameIndex < totalFrames {
                var maybeBuffer: CVPixelBuffer?
                let status = CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &maybeBuffer)
                guard status == kCVReturnSuccess, let pixelBuffer = maybeBuffer else {
                    recordError(NSError(domain: "SyntheticVideo", code: 3, userInfo: nil))
                    frameIndex = totalFrames
                    break
                }

                CVPixelBufferLockBaseAddress(pixelBuffer, [])
                if let base = CVPixelBufferGetBaseAddress(pixelBuffer) {
                    let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
                    let ptr = base.assumingMemoryBound(to: UInt8.self)
                    let phase = UInt8((frameIndex * 255) / max(1, totalFrames - 1))
                    for y in 0..<height {
                        let row = ptr + y * bytesPerRow
                        for x in 0..<width {
                            let px = row + x * 4
                            px[0] = phase                            // B
                            px[1] = UInt8((x * 255) / max(1, width)) // G
                            px[2] = UInt8((y * 255) / max(1, height)) // R
                            px[3] = 255                              // A
                        }
                    }
                }
                CVPixelBufferUnlockBaseAddress(pixelBuffer, [])

                let pts = CMTime(value: CMTimeValue(frameIndex), timescale: fps)
                if !adaptor.append(pixelBuffer, withPresentationTime: pts) {
                    recordError(writer.error ?? NSError(domain: "SyntheticVideo", code: 4, userInfo: nil))
                    frameIndex = totalFrames
                    break
                }
                frameIndex += 1
            }

            if frameIndex >= totalFrames && !videoCompleted {
                videoCompleted = true
                videoInput.markAsFinished()
                group.leave()
            }
        }

        group.enter()
        let audioQueue = DispatchQueue(label: "com.shawn.LiteVideoWallpaper.test.audioWriter")
        let framesPerChunk = 1024
        let totalAudioFrames = Int(durationSeconds * sampleRate)
        let zeroChunk = Data(count: framesPerChunk * 2)
        var audioCursor = 0
        var audioCompleted = false
        audioInput.requestMediaDataWhenReady(on: audioQueue) {
            while audioInput.isReadyForMoreMediaData && audioCursor < totalAudioFrames {
                let count = min(framesPerChunk, totalAudioFrames - audioCursor)
                let byteCount = count * 2

                var blockBuffer: CMBlockBuffer?
                let bbStatus = CMBlockBufferCreateWithMemoryBlock(
                    allocator: kCFAllocatorDefault,
                    memoryBlock: nil,
                    blockLength: byteCount,
                    blockAllocator: kCFAllocatorDefault,
                    customBlockSource: nil,
                    offsetToData: 0,
                    dataLength: byteCount,
                    flags: 0,
                    blockBufferOut: &blockBuffer
                )
                guard bbStatus == kCMBlockBufferNoErr, let bb = blockBuffer else {
                    recordError(NSError(domain: "SyntheticVideo", code: 6, userInfo: nil))
                    audioCursor = totalAudioFrames
                    break
                }
                zeroChunk.withUnsafeBytes { rawBuf in
                    if let ptr = rawBuf.baseAddress {
                        _ = CMBlockBufferReplaceDataBytes(
                            with: ptr,
                            blockBuffer: bb,
                            offsetIntoDestination: 0,
                            dataLength: byteCount
                        )
                    }
                }

                let pts = CMTime(value: CMTimeValue(audioCursor), timescale: Int32(sampleRate))
                var sampleBuffer: CMSampleBuffer?
                let sbStatus = CMAudioSampleBufferCreateReadyWithPacketDescriptions(
                    allocator: kCFAllocatorDefault,
                    dataBuffer: bb,
                    formatDescription: audioFormatDesc,
                    sampleCount: count,
                    presentationTimeStamp: pts,
                    packetDescriptions: nil,
                    sampleBufferOut: &sampleBuffer
                )
                guard sbStatus == noErr, let sb = sampleBuffer else {
                    recordError(NSError(domain: "SyntheticVideo", code: 7, userInfo: nil))
                    audioCursor = totalAudioFrames
                    break
                }
                if !audioInput.append(sb) {
                    recordError(writer.error ?? NSError(domain: "SyntheticVideo", code: 8, userInfo: nil))
                    audioCursor = totalAudioFrames
                    break
                }
                audioCursor += count
            }

            if audioCursor >= totalAudioFrames && !audioCompleted {
                audioCompleted = true
                audioInput.markAsFinished()
                group.leave()
            }
        }

        if group.wait(timeout: .now() + 10.0) == .timedOut {
            writer.cancelWriting()
            throw NSError(domain: "SyntheticVideo", code: 10, userInfo: [NSLocalizedDescriptionKey: "AVAssetWriter timed out"])
        }
        if let err = capturedError {
            writer.cancelWriting()
            throw err
        }

        let sem = DispatchSemaphore(value: 0)
        writer.finishWriting {
            sem.signal()
        }
        if sem.wait(timeout: .now() + 10.0) == .timedOut {
            writer.cancelWriting()
            throw NSError(domain: "SyntheticVideo", code: 11, userInfo: [NSLocalizedDescriptionKey: "finishWriting timed out"])
        }

        if writer.status != .completed {
            throw writer.error ?? NSError(domain: "SyntheticVideo", code: 9, userInfo: nil)
        }
    }
}
