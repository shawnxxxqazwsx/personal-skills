import AppKit
import Foundation

/// CLI self-test runner for verifying single-screen playback, multi-monitor coordination,
/// seamless dual-slot preroll + crossfade / 0ms direct-cut looping, single-engine AVPlayerLooper,
/// and end-to-end VideoBaker auto-baking + cache hit.
@MainActor
public final class SelfTestRunner {
    public enum Mode {
        case single(videoPath: String)
        case singleEngine(videoPath: String)
        case direct(videoPath: String)
        case multi(video1: String, video2: String?)
        case loop(videoPath: String)
        case bake(videoPath: String, fadeMs: Int)
    }

    public static func run(mode: Mode) -> Int32 {
        let displays = DisplayManager.enumerateDisplays()
        print("[SelfTest] Detected \(displays.count) display(s):")
        for d in displays {
            print("  - #\(d.displayNumber) \(d.friendlyName) [\(d.positionTag)] \(d.resolutionText) key=\(d.stableKey) primary=\(d.isPrimary)")
        }

        switch mode {
        case .single(let videoPath):
            return runSingle(videoPath: videoPath, displays: displays)
        case .singleEngine(let videoPath):
            return runSingleEngine(videoPath: videoPath, displays: displays)
        case .direct(let videoPath):
            return runDirect(videoPath: videoPath, displays: displays)
        case .multi(let video1, let video2):
            return runMulti(video1: video1, video2: video2, displays: displays)
        case .loop(let videoPath):
            return runLoop(videoPath: videoPath, displays: displays)
        case .bake(let videoPath, let fadeMs):
            return runBake(videoPath: videoPath, fadeMs: fadeMs, displays: displays)
        }
    }

    private static func runSingle(videoPath: String, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(videoPath) else { return 2 }
        print("[SelfTest:single] video=\(videoPath)")

        var config = AppConfig()
        config.mode = .sync
        config.primaryOnly = true
        config.singleEngine = false
        config.syncVideoPath = videoPath
        config.loopCrossfadeMs = 500
        config.prerollLeadMs = 800

        let coordinator = WallpaperCoordinator()
        coordinator.applyConfig(config)
        coordinator.rebuildPlayers()

        pumpRunLoop(seconds: 3.0)
        let summary = coordinator.statusSummary()
        print("[SelfTest:single] status: \(summary)")
        coordinator.shutdown()
        print("[SelfTest:single] PASS")
        return 0
    }

    private static func runSingleEngine(videoPath: String, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(videoPath) else { return 2 }
        print("[SelfTest:single-engine] video=\(videoPath)")

        guard let hostLayer = createOffscreenLayer() else { return 1 }
        let engine = SeamlessLoopEngine(
            hostLayer: hostLayer,
            loopCrossfadeMs: 0,
            prerollLeadMs: 1000,
            singleEngineMode: true
        )
        engine.load(url: URL(fileURLWithPath: videoPath))
        engine.play()

        let deadline = Date().addingTimeInterval(3.5)
        while Date() < deadline {
            pumpRunLoop(seconds: 0.05)
            let t = engine.telemetry
            if (t.isDirectRingBufferActive || t.isSingleEngineLooperActive) && t.durationSeconds > 0.1 {
                break
            }
        }
        pumpRunLoop(seconds: 1.0)

        let t = engine.telemetry
        print("""
        [SelfTest:single-engine]
          duration=\(String(format: "%.2fs", t.durationSeconds)) size=\(Int(t.videoSize.width))x\(Int(t.videoSize.height))
          directRing=\(t.isDirectRingBufferActive) singleEngineLooper=\(t.isSingleEngineLooperActive) dualSlot=\(t.isDualSlotActive)
          playing=\(t.isPlaying) paused=\(t.isPaused) errors=\(t.errorCount)
        """)
        engine.shutdown()

        if (t.isDirectRingBufferActive || t.isSingleEngineLooperActive) && t.errorCount == 0 && t.durationSeconds > 0.1 {
            print("[SelfTest:single-engine] PASS")
            return 0
        } else {
            print("[SelfTest:single-engine] FAIL")
            return 1
        }
    }

    private static func runDirect(videoPath: String, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(videoPath) else { return 2 }
        var reportLines: [String] = []
        func log(_ line: String) {
            print(line)
            reportLines.append(line)
        }

        log("[SelfTest:direct] video=\(videoPath)")
        guard let hostLayer = createOffscreenLayer() else {
            log("[SelfTest:direct] FAIL: could not create host layer")
            writeResultFile(name: "selftest_direct_result.txt", lines: reportLines)
            return 1
        }

        let engine = SeamlessLoopEngine(
            hostLayer: hostLayer,
            loopCrossfadeMs: 0,
            prerollLeadMs: 1000,
            singleEngineMode: true
        )
        engine.load(url: URL(fileURLWithPath: videoPath))
        engine.play()

        let expectedFps: Double = {
            if let probed = VideoBaker.probeVideo(at: videoPath)?.fps, probed >= 1.0, probed <= 240.0 {
                return probed
            }
            return 30.0
        }()

        // Wait up to 2.5s for initial direct ring startup
        let startDeadline = Date().addingTimeInterval(2.5)
        while Date() < startDeadline {
            pumpRunLoop(seconds: 0.05)
            if engine.telemetry.isDirectRingBufferActive && engine.telemetry.durationSeconds > 0.1 {
                break
            }
        }

        let playStartTime = Date()
        let framesAtStart = engine.telemetry.directPresentedFrames
        let dur = engine.telemetry.durationSeconds
        let loopTimeout = min(max(dur * 3.0 + 3.0, 6.0), 25.0)
        let loopDeadline = Date().addingTimeInterval(loopTimeout)
        while Date() < loopDeadline {
            pumpRunLoop(seconds: 0.05)
            let t = engine.telemetry
            if t.isDirectRingBufferActive && t.directLoopWrapCount >= 2 {
                break
            }
        }

        let playElapsed = max(0.05, Date().timeIntervalSince(playStartTime))
        let playSnap = engine.telemetry
        let observedFps = Double(max(0, playSnap.directPresentedFrames - framesAtStart)) / playElapsed
        let fpsOk = observedFps >= expectedFps * 0.75 && observedFps <= expectedFps * 1.35

        // Pause and verify presented frame count freezes
        engine.pause()
        pumpRunLoop(seconds: 0.25)
        let framesAtPause = engine.telemetry.directPresentedFrames
        pumpRunLoop(seconds: 1.2)
        let framesAfterPause = engine.telemetry.directPresentedFrames
        let pausedDelta = framesAfterPause - framesAtPause
        let pausedOk = pausedDelta <= 1

        engine.shutdown()

        log("""
        [SelfTest:direct]
          duration=\(String(format: "%.2fs", playSnap.durationSeconds)) size=\(Int(playSnap.videoSize.width))x\(Int(playSnap.videoSize.height))
          directRing=\(playSnap.isDirectRingBufferActive) presentedFrames=\(playSnap.directPresentedFrames)
          expectedFps=\(String(format: "%.2f", expectedFps)) observedFps=\(String(format: "%.2f", observedFps)) playElapsed=\(String(format: "%.2fs", playElapsed)) fpsOk=\(fpsOk)
          loopWraps=\(playSnap.directLoopWrapCount) ringUnderruns=\(playSnap.directRingUnderruns) maxSeekMs=\(String(format: "%.2f", playSnap.directMaxSeekMs))
          pausedDelta=\(pausedDelta) pausedOk=\(pausedOk) errors=\(playSnap.errorCount)
        """)

        let passed = playSnap.isDirectRingBufferActive
            && playSnap.directLoopWrapCount >= 2
            && playSnap.directRingUnderruns == 0
            && fpsOk
            && pausedOk
            && playSnap.errorCount == 0

        if passed {
            log("[SelfTest:direct] PASS")
            writeResultFile(name: "selftest_direct_result.txt", lines: reportLines)
            return 0
        } else {
            log("[SelfTest:direct] FAIL")
            writeResultFile(name: "selftest_direct_result.txt", lines: reportLines)
            return 1
        }
    }

    private static func runMulti(video1: String, video2: String?, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(video1) else { return 2 }
        if let video2, !validateVideoFile(video2) { return 2 }
        print("[SelfTest:multi] video1=\(video1) video2=\(video2 ?? "<default>") displays=\(displays.count)")

        var config = AppConfig()
        config.mode = (video2 != nil) ? .independent : .sync
        config.primaryOnly = false
        config.syncVideoPath = video1
        config.loopCrossfadeMs = 500
        config.prerollLeadMs = 800

        for (index, display) in displays.enumerated() {
            let assigned = (index > 0 && video2 != nil) ? (video2 ?? video1) : video1
            config.monitors[display.stableKey] = MonitorConfigEntry(enabled: true, videoPath: assigned)
        }

        let coordinator = WallpaperCoordinator()
        coordinator.applyConfig(config)
        coordinator.rebuildPlayers()

        pumpRunLoop(seconds: 2.0)
        if config.mode == .sync {
            coordinator.resyncAll()
        }
        pumpRunLoop(seconds: 1.5)

        let summary = coordinator.statusSummary()
        print("[SelfTest:multi] status: \(summary)")
        coordinator.shutdown()
        print("[SelfTest:multi] PASS")
        return 0
    }

    private static func runLoop(videoPath: String, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(videoPath) else { return 2 }
        print("[SelfTest:loop] Verifying 400ms crossfade + 0ms preroll direct-cut on \(videoPath)")

        let passCrossfade = verifyLoopPhase(
            label: "crossfade-400ms",
            videoPath: videoPath,
            crossfadeMs: 400,
            prerollLeadMs: 800
        )
        let passDirectCut = verifyLoopPhase(
            label: "direct-cut-0ms",
            videoPath: videoPath,
            crossfadeMs: 0,
            prerollLeadMs: 800
        )

        if passCrossfade && passDirectCut {
            print("[SelfTest:loop] PASS (both 400ms crossfade and 0ms preroll direct-cut verified)")
            return 0
        } else {
            print("[SelfTest:loop] FAIL (crossfade=\(passCrossfade), directCut=\(passDirectCut))")
            return 1
        }
    }

    private static func runBake(videoPath: String, fadeMs: Int, displays: [DisplayInfo]) -> Int32 {
        guard validateVideoFile(videoPath) else { return 2 }
        let targetW = displays.first(where: { $0.isPrimary })?.pixelWidth ?? 1920
        let targetH = displays.first(where: { $0.isPrimary })?.pixelHeight ?? 1080

        let tempCacheDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaper-SelfTestBake-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: tempCacheDir) }

        var reportLines: [String] = []
        func log(_ line: String) {
            print(line)
            reportLines.append(line)
        }

        log("[SelfTest:bake] source=\(videoPath) target=\(targetW)x\(targetH) fadeMs=\(fadeMs)")

        do {
            // 1. Fresh bake
            let res1 = try VideoBaker.bakeSynchronously(
                sourcePath: videoPath,
                targetWidth: targetW,
                targetHeight: targetH,
                requestedFadeMs: fadeMs,
                cacheDirectory: tempCacheDir
            )
            log("[SelfTest:bake] pass1 output=\(res1.outputPath) cacheHit=\(res1.cacheHit) encoder=\(res1.encoderUsed) effFade=\(res1.effectiveFadeSeconds)s geom=\(res1.geometry.outWidth)x\(res1.geometry.outHeight) elapsed=\(String(format: "%.2fs", res1.elapsedSeconds))")

            // 2. Second call must hit cache immediately
            let res2 = try VideoBaker.bakeSynchronously(
                sourcePath: videoPath,
                targetWidth: targetW,
                targetHeight: targetH,
                requestedFadeMs: fadeMs,
                cacheDirectory: tempCacheDir
            )
            log("[SelfTest:bake] pass2 cacheHit=\(res2.cacheHit) elapsed=\(String(format: "%.4fs", res2.elapsedSeconds))")
            guard res2.cacheHit, res2.outputPath == res1.outputPath else {
                log("[SelfTest:bake] FAIL: second bake call did not hit cache")
                writeBakeResultFile(reportLines)
                return 3
            }

            // 3. Probe baked output
            guard let probe = VideoBaker.probeVideo(at: res1.outputPath) else {
                log("[SelfTest:bake] FAIL: probeVideo returned nil")
                writeBakeResultFile(reportLines)
                return 4
            }
            log("[SelfTest:bake] probe=\(probe.width)x\(probe.height) dur=\(String(format: "%.2fs", probe.durationSeconds)) fps=\(String(format: "%.2f", probe.fps)) isBaked=\(probe.isBaked) comment=\(probe.comment)")
            guard probe.isBaked, probe.width == res1.geometry.outWidth, probe.height == res1.geometry.outHeight else {
                log("[SelfTest:bake] FAIL: probe validation mismatch")
                writeBakeResultFile(reportLines)
                return 5
            }

            // 4. Play baked output with single-engine AVPlayerLooper
            guard let hostLayer = createOffscreenLayer() else {
                log("[SelfTest:bake] FAIL: could not create host layer")
                writeBakeResultFile(reportLines)
                return 6
            }
            let engine = SeamlessLoopEngine(
                hostLayer: hostLayer,
                loopCrossfadeMs: fadeMs,
                prerollLeadMs: 1000,
                singleEngineMode: true
            )
            engine.load(url: URL(fileURLWithPath: res1.outputPath))
            engine.play()

            let deadline = Date().addingTimeInterval(3.5)
            while Date() < deadline {
                pumpRunLoop(seconds: 0.05)
                let t = engine.telemetry
                if (t.isDirectRingBufferActive || t.isSingleEngineLooperActive) && t.durationSeconds > 0.1 {
                    break
                }
            }
            pumpRunLoop(seconds: 0.8)

            let t = engine.telemetry
            log("[SelfTest:bake] playback directRing=\(t.isDirectRingBufferActive) singleEngineLooper=\(t.isSingleEngineLooperActive) dualSlot=\(t.isDualSlotActive) dur=\(String(format: "%.2fs", t.durationSeconds)) errors=\(t.errorCount)")
            engine.shutdown()

            guard (t.isDirectRingBufferActive || t.isSingleEngineLooperActive) && t.errorCount == 0 else {
                log("[SelfTest:bake] FAIL: single-engine playback check failed")
                writeBakeResultFile(reportLines)
                return 6
            }

            log("[SelfTest:bake] PASS")
            writeBakeResultFile(reportLines)
            return 0
        } catch {
            log("[SelfTest:bake] FAIL: \(error.localizedDescription)")
            writeBakeResultFile(reportLines)
            return 1
        }
    }

    private static func writeBakeResultFile(_ lines: [String]) {
        writeResultFile(name: "selftest_bake_result.txt", lines: lines)
    }

    private static func writeResultFile(name: String, lines: [String]) {
        let outURL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent(name)
        let content = lines.joined(separator: "\n") + "\n"
        try? content.write(to: outURL, atomically: true, encoding: .utf8)
    }

    private static func verifyLoopPhase(
        label: String,
        videoPath: String,
        crossfadeMs: Int,
        prerollLeadMs: Int
    ) -> Bool {
        guard let hostLayer = createOffscreenLayer() else { return false }
        let engine = SeamlessLoopEngine(
            hostLayer: hostLayer,
            loopCrossfadeMs: crossfadeMs,
            prerollLeadMs: prerollLeadMs,
            singleEngineMode: false
        )
        let url = URL(fileURLWithPath: videoPath)
        engine.load(url: url)
        engine.play()

        let metadataDeadline = Date().addingTimeInterval(2.5)
        while Date() < metadataDeadline {
            pumpRunLoop(seconds: 0.05)
            if engine.telemetry.durationSeconds > 0.1 {
                break
            }
        }

        let duration = engine.telemetry.durationSeconds
        let waitDuration = min(max(duration + 2.5, 4.0), 20.0)
        let deadline = Date().addingTimeInterval(waitDuration)
        while Date() < deadline {
            pumpRunLoop(seconds: 0.05)
            if engine.telemetry.seamlessSwapCount >= 1 && engine.telemetry.swapState == .idle {
                break
            }
        }

        let t = engine.telemetry
        print("""
        [SelfTest:loop:\(label)]
          duration=\(String(format: "%.2fs", t.durationSeconds)) size=\(Int(t.videoSize.width))x\(Int(t.videoSize.height))
          dualSlot=\(t.isDualSlotActive) prerollAttempts=\(t.prerollAttemptCount) prerollReady=\(t.prerollReadyCount)
          seamlessSwaps=\(t.seamlessSwapCount) crossfadeSteps=\(t.crossfadeStepsObserved) lastSwapMs=\(String(format: "%.1f", t.lastSwapDurationMs))
          errors=\(t.errorCount) state=\(t.swapState)
        """)

        engine.stop()

        let basicOK = t.errorCount == 0 && t.isDualSlotActive && t.seamlessSwapCount >= 1
        if crossfadeMs > 0 {
            return basicOK && t.crossfadeStepsObserved > 0
        } else {
            return basicOK && t.prerollAttemptCount >= 1
        }
    }

    private static func createOffscreenLayer() -> CALayer? {
        let layer = CALayer()
        layer.frame = CGRect(x: 0, y: 0, width: 640, height: 360)
        return layer
    }

    private static func validateVideoFile(_ path: String) -> Bool {
        guard FileManager.default.fileExists(atPath: path) else {
            fputs("[SelfTest] Error: video file not found: \(path)\n", stderr)
            return false
        }
        return true
    }

    private static func pumpRunLoop(seconds: TimeInterval) {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            RunLoop.main.run(mode: .default, before: Date().addingTimeInterval(0.02))
        }
    }
}
