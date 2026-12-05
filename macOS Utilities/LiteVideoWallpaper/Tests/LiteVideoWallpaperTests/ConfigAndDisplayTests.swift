import CoreGraphics
import Foundation
import XCTest
@testable import LiteVideoWallpaperCore

final class ConfigAndDisplayTests: XCTestCase {
    private var tempDir: URL!

    override func setUpWithError() throws {
        try super.setUpWithError()
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("LiteVideoWallpaperTests-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        if let tempDir, FileManager.default.fileExists(atPath: tempDir.path) {
            try? FileManager.default.removeItem(at: tempDir)
        }
        try super.tearDownWithError()
    }

    // MARK: - AppConfig & ConfigStore Tests

    func testAppConfigDefaultsAndClamping() {
        let defaults = AppConfig()
        XCTAssertEqual(defaults.syncVideoPath, "")
        XCTAssertEqual(defaults.sourceVideoPath, "")
        XCTAssertEqual(defaults.mode, .sync)
        XCTAssertFalse(defaults.primaryOnly)
        XCTAssertTrue(defaults.pauseOnReaper)
        XCTAssertTrue(defaults.pauseOnMaximized)
        XCTAssertTrue(defaults.singleEngine)
        XCTAssertEqual(defaults.loopCrossfadeMs, 3000)
        XCTAssertEqual(defaults.prerollLeadMs, 1000)
        XCTAssertTrue(defaults.monitors.isEmpty)

        let clampedLow = AppConfig(loopCrossfadeMs: -500, prerollLeadMs: 10)
        XCTAssertEqual(clampedLow.loopCrossfadeMs, 0)
        XCTAssertEqual(clampedLow.prerollLeadMs, 200)

        let clampedHigh = AppConfig(loopCrossfadeMs: 99999, prerollLeadMs: 99999)
        XCTAssertEqual(clampedHigh.loopCrossfadeMs, 5000)
        XCTAssertEqual(clampedHigh.prerollLeadMs, 3000)

        XCTAssertTrue(AppConfig.isSupportedVideoFile("/tmp/demo.MP4"))
        XCTAssertTrue(AppConfig.isSupportedVideoFile("/tmp/demo.mov"))
        XCTAssertTrue(AppConfig.isSupportedVideoFile("/tmp/demo.m4v"))
        XCTAssertTrue(AppConfig.isSupportedVideoFile("/tmp/demo.mkv"))
        XCTAssertTrue(AppConfig.isSupportedVideoFile("/tmp/demo.webm"))
        XCTAssertFalse(AppConfig.isSupportedVideoFile("/tmp/demo.jpg"))
        XCTAssertFalse(AppConfig.isSupportedVideoFile(""))
    }

    func testEffectiveVideoPathAndMonitorEnablement() {
        let primary = makeDisplay(id: 1, key: "DISP-PRIMARY", isPrimary: true, quartz: CGRect(x: 0, y: 0, width: 1920, height: 1080))
        let secondary = makeDisplay(id: 2, key: "DISP-LEFT", isPrimary: false, quartz: CGRect(x: -1920, y: 0, width: 1920, height: 1080))

        var cfg = AppConfig(
            syncVideoPath: "/videos/sync.mp4",
            mode: .sync,
            primaryOnly: false,
            monitors: [
                "DISP-PRIMARY": MonitorConfigEntry(enabled: true, videoPath: "/videos/primary.mov"),
                "DISP-LEFT": MonitorConfigEntry(enabled: false, videoPath: "/videos/left.mkv")
            ]
        )

        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-PRIMARY"), "/videos/sync.mp4")
        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-LEFT"), "/videos/sync.mp4")
        XCTAssertTrue(cfg.isMonitorEffectivelyEnabled(primary))
        XCTAssertFalse(cfg.isMonitorEffectivelyEnabled(secondary))

        cfg.mode = .independent
        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-PRIMARY"), "/videos/primary.mov")
        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-LEFT"), "/videos/left.mkv")
        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-UNKNOWN"), "/videos/sync.mp4")

        cfg.monitors["DISP-LEFT"] = MonitorConfigEntry(enabled: true, videoPath: "   ")
        XCTAssertEqual(cfg.effectiveVideoPath(for: "DISP-LEFT"), "/videos/sync.mp4")
        XCTAssertTrue(cfg.isMonitorEffectivelyEnabled(secondary))

        cfg.primaryOnly = true
        XCTAssertTrue(cfg.isMonitorEffectivelyEnabled(primary))
        XCTAssertFalse(cfg.isMonitorEffectivelyEnabled(secondary))

        let cloned = cfg.cloned()
        XCTAssertEqual(cloned, cfg)
    }

    func testConfigStoreRoundTripAndMultiMonitorKeys() throws {
        let configURL = tempDir.appendingPathComponent("nested/config.txt")
        let store = ConfigStore(fileURL: configURL)

        // Loading a non-existent file auto-creates default config
        let initial = store.load()
        XCTAssertEqual(initial, AppConfig())
        XCTAssertTrue(FileManager.default.fileExists(atPath: configURL.path))

        let expected = AppConfig(
            syncVideoPath: "/Users/test/Movies/ambient=loop.mp4",
            mode: .independent,
            primaryOnly: true,
            pauseOnReaper: false,
            pauseOnMaximized: true,
            loopCrossfadeMs: 2200,
            prerollLeadMs: 1200,
            monitors: [
                "UUID-1234-ABCD": MonitorConfigEntry(
                    enabled: true,
                    videoPath: "/Users/test/Movies/left_baked.mp4",
                    sourceVideoPath: "/Users/test/Movies/left_raw.mov"
                ),
                "vendor-1552-model-4096-serial-0": MonitorConfigEntry(enabled: false, videoPath: "", sourceVideoPath: "")
            ],
            singleEngine: false,
            sourceVideoPath: "/Users/test/Movies/ambient_raw.mp4"
        )

        try store.save(expected)
        let loaded = store.load()
        XCTAssertEqual(loaded, expected)

        let rawText = try String(contentsOf: configURL, encoding: .utf8)
        XCTAssertTrue(rawText.contains("source_video=/Users/test/Movies/ambient_raw.mp4"))
        XCTAssertTrue(rawText.contains("single_engine=0"))
        XCTAssertTrue(rawText.contains("monitor.UUID-1234-ABCD.enabled=1"))
        XCTAssertTrue(rawText.contains("monitor.UUID-1234-ABCD.video=/Users/test/Movies/left_baked.mp4"))
        XCTAssertTrue(rawText.contains("monitor.UUID-1234-ABCD.source_video=/Users/test/Movies/left_raw.mov"))
        XCTAssertTrue(rawText.contains("monitor.vendor-1552-model-4096-serial-0.enabled=0"))
        XCTAssertFalse(rawText.contains("monitor.vendor-1552-model-4096-serial-0.video="))
        XCTAssertFalse(rawText.contains("monitor.vendor-1552-model-4096-serial-0.source_video="))

        // Verify empty source_video is omitted on serialize
        let defaultSerialized = ConfigStore.serialize(AppConfig())
        XCTAssertTrue(defaultSerialized.contains("single_engine=1"))
        XCTAssertTrue(defaultSerialized.contains("loop_crossfade_ms=3000"))
        XCTAssertFalse(defaultSerialized.contains("source_video="))
    }

    func testConfigStoreParseEdgeCasesAndClamping() {
        let raw = """
        # Comment line
          # Indented comment

        VIDEO = /tmp/a=b=c.mp4
        MODE = INDEPENDENT
        primary_only = 1
        pause_on_reaper = 0
        pause_on_maximized = false
        loop_crossfade_ms = 9999
        preroll_lead_ms = 50
        MONITOR.Display-A.ENABLED = 0
        monitor.Display-A.video = /tmp/only-a.mkv
        malformed_line_without_equals
        """

        let parsed = ConfigStore.parse(raw)
        XCTAssertEqual(parsed.syncVideoPath, "/tmp/a=b=c.mp4")
        XCTAssertEqual(parsed.sourceVideoPath, "")
        XCTAssertEqual(parsed.mode, .independent)
        XCTAssertTrue(parsed.primaryOnly)
        XCTAssertFalse(parsed.pauseOnReaper)
        XCTAssertFalse(parsed.pauseOnMaximized)
        // Legacy config without single_engine upgrades to singleEngine = true by default
        XCTAssertTrue(parsed.singleEngine)
        XCTAssertEqual(parsed.loopCrossfadeMs, 5000)
        XCTAssertEqual(parsed.prerollLeadMs, 200)
        XCTAssertEqual(parsed.monitors["Display-A"], MonitorConfigEntry(enabled: false, videoPath: "/tmp/only-a.mkv", sourceVideoPath: ""))

        let withNewKeys = ConfigStore.parse("""
        single_engine = 0
        SOURCE_VIDEO = /tmp/raw=src.mp4
        MONITOR.Display-A.SOURCE_VIDEO = /tmp/raw-a.mov
        """)
        XCTAssertFalse(withNewKeys.singleEngine)
        XCTAssertEqual(withNewKeys.sourceVideoPath, "/tmp/raw=src.mp4")
        XCTAssertEqual(withNewKeys.monitors["Display-A"]?.sourceVideoPath, "/tmp/raw-a.mov")
        XCTAssertEqual(withNewKeys.loopCrossfadeMs, 3000)
    }

    // MARK: - DisplayInfo & DisplayManager Tests

    @MainActor
    func testDisplayFallbackStableKeySortingAndPositionTags() {
        XCTAssertEqual(
            DisplayManager.fallbackStableKey(displayID: 42, vendor: 1552, model: 4096, serial: 99),
            "vendor-1552-model-4096-serial-99"
        )
        XCTAssertEqual(
            DisplayManager.fallbackStableKey(displayID: 42, vendor: 0, model: 0, serial: 0),
            "id-42"
        )

        let rightFar = makeDisplay(id: 3, key: "R2", friendlyName: "", isPrimary: false, quartz: CGRect(x: 3840, y: 0, width: 1920, height: 1080))
        let rightNear = makeDisplay(id: 2, key: "R1", friendlyName: "Studio Display", isPrimary: false, quartz: CGRect(x: 1920, y: 0, width: 1920, height: 1080))
        let primary = makeDisplay(id: 1, key: "MAIN", friendlyName: "Built-in Retina", isPrimary: true, quartz: CGRect(x: 0, y: 0, width: 1920, height: 1080))
        let left = makeDisplay(id: 4, key: "L1", friendlyName: "Left Monitor", isPrimary: false, quartz: CGRect(x: -1920, y: 0, width: 1920, height: 1080))
        let top = makeDisplay(id: 5, key: "TOP", friendlyName: "Top Monitor", isPrimary: false, quartz: CGRect(x: 0, y: -1080, width: 1920, height: 1080))

        let sorted = DisplayManager.sortAndTagDisplays([rightFar, rightNear, primary, left, top])
        XCTAssertEqual(sorted.map(\.stableKey), ["L1", "TOP", "MAIN", "R1", "R2"])
        XCTAssertEqual(sorted.map(\.displayNumber), [1, 2, 3, 4, 5])
        XCTAssertEqual(sorted[0].positionTag, "左侧")
        XCTAssertEqual(sorted[1].positionTag, "上方")
        XCTAssertEqual(sorted[2].positionTag, "主屏")
        XCTAssertEqual(sorted[3].positionTag, "右侧")
        XCTAssertEqual(sorted[4].positionTag, "最右")
        XCTAssertEqual(sorted[4].friendlyName, "显示器 #5")
        XCTAssertEqual(sorted[2].resolutionText, "1920 × 1080")
        XCTAssertEqual(sorted[2].displayLabel, "显示器 #3 (主屏)")
    }

    @MainActor
    func testSingleDisplayPositionTag() {
        let only = makeDisplay(id: 1, key: "SOLO", isPrimary: true, quartz: CGRect(x: 0, y: 0, width: 2560, height: 1440))
        let sorted = DisplayManager.sortAndTagDisplays([only])
        XCTAssertEqual(sorted.count, 1)
        XCTAssertEqual(sorted[0].positionTag, "主屏")
        XCTAssertEqual(sorted[0].resolutionText, "2560 × 1440")
    }

    @MainActor
    func testDisplayStableKeyDeduplication() {
        let dupKey = "vendor-1552-model-4096-serial-0"
        let first = makeDisplay(id: 101, key: dupKey, isPrimary: true, quartz: CGRect(x: 0, y: 0, width: 1920, height: 1080))
        let second = makeDisplay(id: 202, key: dupKey, isPrimary: false, quartz: CGRect(x: 1920, y: 0, width: 1920, height: 1080))
        let third = makeDisplay(id: 303, key: dupKey, isPrimary: false, quartz: CGRect(x: 3840, y: 0, width: 1920, height: 1080))

        let sorted = DisplayManager.sortAndTagDisplays([third, second, first])
        XCTAssertEqual(sorted.map(\.stableKey), [
            "vendor-1552-model-4096-serial-0",
            "vendor-1552-model-4096-serial-0#202",
            "vendor-1552-model-4096-serial-0#303"
        ])
        XCTAssertEqual(Set(sorted.map(\.stableKey)).count, 3)
    }

    // MARK: - OcclusionMonitor & REAPER Detection Tests

    func testReaperDetectionLogic() {
        XCTAssertTrue(OcclusionMonitor.isReaperApplication(bundleIdentifier: "com.cockos.reaper", localizedName: "Anything"))
        XCTAssertTrue(OcclusionMonitor.isReaperApplication(bundleIdentifier: "COM.COCKOS.REAPER", localizedName: nil))
        XCTAssertTrue(OcclusionMonitor.isReaperApplication(bundleIdentifier: nil, localizedName: "REAPER"))
        XCTAssertTrue(OcclusionMonitor.isReaperApplication(bundleIdentifier: "com.other.app", localizedName: "reaper"))
        XCTAssertFalse(OcclusionMonitor.isReaperApplication(bundleIdentifier: "com.apple.Safari", localizedName: "Safari"))
        XCTAssertFalse(OcclusionMonitor.isReaperApplication(bundleIdentifier: nil, localizedName: nil))
    }

    func testOcclusionWithNegativeCoordinatesMenuBarDockAndFilters() {
        let leftDisplay = makeDisplay(
            id: 2,
            key: "LEFT-NEG",
            isPrimary: false,
            quartz: CGRect(x: -1920, y: 0, width: 1920, height: 1080),
            cocoaFrame: CGRect(x: -1920, y: 0, width: 1920, height: 1080),
            cocoaVisibleFrame: CGRect(x: -1920, y: 60, width: 1920, height: 990)
        )
        let mainDisplay = makeDisplay(
            id: 1,
            key: "MAIN",
            isPrimary: true,
            quartz: CGRect(x: 0, y: 0, width: 1920, height: 1080),
            cocoaFrame: CGRect(x: 0, y: 0, width: 1920, height: 1080),
            cocoaVisibleFrame: CGRect(x: 72, y: 0, width: 1848, height: 1052) // Dock on left + menu bar on top
        )
        let displays = [leftDisplay, mainDisplay]
        let ownPID: pid_t = 7777

        let windows: [WindowSnapshot] = [
            // Ignored: own process covering main display
            WindowSnapshot(ownerPID: ownPID, ownerName: "LiteVideoWallpaper", layer: 0, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080)),
            // Ignored: non-layer-0 overlay
            WindowSnapshot(ownerPID: 100, ownerName: "OverlayApp", layer: 3, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080)),
            // Ignored: system owner
            WindowSnapshot(ownerPID: 101, ownerName: "Window Server", layer: 0, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080)),
            // Ignored: Finder desktop
            WindowSnapshot(ownerPID: 102, ownerName: "Finder", windowName: "Desktop", layer: 0, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080)),
            // Ignored: small floating window
            WindowSnapshot(ownerPID: 103, ownerName: "Calculator", layer: 0, bounds: CGRect(x: 100, y: 100, width: 180, height: 180)),
            // Ignored: half-screen window on main display
            WindowSnapshot(ownerPID: 104, ownerName: "Safari", layer: 0, bounds: CGRect(x: 72, y: 28, width: 900, height: 1052)),
            // Occludes LEFT-NEG (negative X, leaving 30pt menu bar + 60pt Dock)
            WindowSnapshot(ownerPID: 105, ownerName: "Xcode", layer: 0, bounds: CGRect(x: -1920, y: 30, width: 1920, height: 990))
        ]

        let occluded = OcclusionMonitor.computeOccludedDisplayKeys(
            displays: displays,
            windows: windows,
            ownPID: ownPID
        )
        XCTAssertEqual(occluded, Set(["LEFT-NEG"]))

        // Now add a maximized window on MAIN respecting left-side Dock (72pt) and menu bar (28pt)
        let mainMaximized = WindowSnapshot(
            ownerPID: 106,
            ownerName: "Finder",
            windowName: "Documents",
            layer: 0,
            bounds: CGRect(x: 72, y: 28, width: 1848, height: 1052)
        )
        let occludedBoth = OcclusionMonitor.computeOccludedDisplayKeys(
            displays: displays,
            windows: windows + [mainMaximized],
            ownPID: ownPID
        )
        XCTAssertEqual(occludedBoth, Set(["LEFT-NEG", "MAIN"]))
    }

    // MARK: - LoginItemManager Tests

    func testLoginItemManagerPlistGenerationAndToggle() throws {
        let plistURL = tempDir.appendingPathComponent("LaunchAgents/com.shawn.LiteVideoWallpaper.plist")
        let manager = LoginItemManager(plistURL: plistURL)

        XCTAssertFalse(manager.isEnabled)

        try manager.setEnabled(true, appPath: "/Applications/LiteVideoWallpaper.app")
        XCTAssertTrue(manager.isEnabled)
        XCTAssertTrue(FileManager.default.fileExists(atPath: plistURL.path))

        let data = try Data(contentsOf: plistURL)
        let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any]
        XCTAssertNotNil(plist)
        XCTAssertEqual(plist?["Label"] as? String, "com.shawn.LiteVideoWallpaper")
        XCTAssertEqual(
            plist?["ProgramArguments"] as? [String],
            ["/Applications/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper"]
        )
        XCTAssertEqual(plist?["RunAtLoad"] as? Bool, true)
        XCTAssertEqual(plist?["KeepAlive"] as? Bool, false)
        XCTAssertEqual(plist?["LimitLoadToSessionType"] as? String, "Aqua")

        // Direct binary path should not append Contents/MacOS/...
        let directDict = manager.buildPlistDictionary(appPath: "/usr/local/bin/LiteVideoWallpaper")
        XCTAssertEqual(directDict["ProgramArguments"] as? [String], ["/usr/local/bin/LiteVideoWallpaper"])

        try manager.setEnabled(false, appPath: "/Applications/LiteVideoWallpaper.app")
        XCTAssertFalse(manager.isEnabled)
        XCTAssertFalse(FileManager.default.fileExists(atPath: plistURL.path))
    }

    func testLoginItemManagerPathResolutionAndValidation() throws {
        XCTAssertEqual(
            LoginItemManager.resolvedExecutablePath(from: "/Applications/LiteVideoWallpaper.app/"),
            "/Applications/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper"
        )
        XCTAssertEqual(
            LoginItemManager.resolvedExecutablePath(from: "  /Applications/LiteVideoWallpaper.app///  "),
            "/Applications/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper"
        )
        XCTAssertEqual(
            LoginItemManager.resolvedExecutablePath(from: "/usr/local/bin/LiteVideoWallpaper/"),
            "/usr/local/bin/LiteVideoWallpaper"
        )

        let plistURL = tempDir.appendingPathComponent("LaunchAgents/com.shawn.LiteVideoWallpaper.plist")
        let manager = LoginItemManager(plistURL: plistURL)

        XCTAssertThrowsError(try manager.setEnabled(true, appPath: "   ")) { error in
            XCTAssertEqual(error as? LoginItemError, .emptyPath)
        }

        let missingBinary = tempDir.appendingPathComponent("does-not-exist").path
        XCTAssertThrowsError(try manager.setEnabled(true, appPath: missingBinary)) { error in
            XCTAssertEqual(error as? LoginItemError, .executableNotFound(missingBinary))
        }

        let existingBinaryURL = tempDir.appendingPathComponent("LiteVideoWallpaper")
        try Data("#!/bin/sh\n".utf8).write(to: existingBinaryURL)
        try manager.setEnabled(true, appPath: existingBinaryURL.path + "/")
        XCTAssertTrue(manager.isEnabled)

        let data = try Data(contentsOf: plistURL)
        let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any]
        XCTAssertEqual(plist?["ProgramArguments"] as? [String], [existingBinaryURL.path])
    }

    // MARK: - Helpers

    private func makeDisplay(
        id: CGDirectDisplayID,
        key: String,
        friendlyName: String = "Test Display",
        isPrimary: Bool,
        quartz: CGRect,
        cocoaFrame: CGRect? = nil,
        cocoaVisibleFrame: CGRect? = nil
    ) -> DisplayInfo {
        DisplayInfo(
            displayID: id,
            stableKey: key,
            displayNumber: 1,
            friendlyName: friendlyName,
            positionTag: "",
            isPrimary: isPrimary,
            cocoaFrame: cocoaFrame ?? quartz,
            cocoaVisibleFrame: cocoaVisibleFrame ?? quartz,
            quartzBounds: quartz,
            pixelWidth: Int(quartz.width),
            pixelHeight: Int(quartz.height),
            backingScaleFactor: 1.0
        )
    }
}
