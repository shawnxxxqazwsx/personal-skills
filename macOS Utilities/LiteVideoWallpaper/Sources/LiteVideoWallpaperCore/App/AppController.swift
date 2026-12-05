import AppKit
import Foundation

/// Public entry point invoked by `Sources/LiteVideoWallpaper/main.swift`.
public enum LiteVideoWallpaperEntry {
    public static func run() {
        let args = Array(CommandLine.arguments.dropFirst())

        // Self-test modes bypass single-instance checks and exit with test status code.
        if let selfTestMode = parseSelfTestMode(args: args) {
            let app = NSApplication.shared
            app.setActivationPolicy(.accessory)
            let exitCode = MainActor.assumeIsolated {
                SelfTestRunner.run(mode: selfTestMode)
            }
            Foundation.exit(exitCode)
        }

        let openSettingsOnLaunch = args.contains("--open-settings")

        // Single-instance check: if another instance with same bundle identifier is running,
        // notify it to open its settings window and terminate this secondary instance.
        if AppController.activateExistingInstanceIfRunning() {
            Foundation.exit(0)
        }

        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)

        let controller = MainActor.assumeIsolated {
            AppController(openSettingsOnLaunch: openSettingsOnLaunch)
        }
        app.delegate = controller
        app.run()
    }

    private static func parseSelfTestMode(args: [String]) -> SelfTestRunner.Mode? {
        guard let first = args.first else { return nil }
        switch first {
        case "--selftest":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest <video>\n", stderr)
                Foundation.exit(2)
            }
            return .single(videoPath: args[1])
        case "--selftest-single":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest-single <video>\n", stderr)
                Foundation.exit(2)
            }
            return .singleEngine(videoPath: args[1])
        case "--selftest-direct":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest-direct <video>\n", stderr)
                Foundation.exit(2)
            }
            return .direct(videoPath: args[1])
        case "--selftest-multi":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest-multi <video1> [video2]\n", stderr)
                Foundation.exit(2)
            }
            let second = args.count >= 3 ? args[2] : nil
            return .multi(video1: args[1], video2: second)
        case "--selftest-loop":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest-loop <video>\n", stderr)
                Foundation.exit(2)
            }
            return .loop(videoPath: args[1])
        case "--selftest-bake":
            guard args.count >= 2 else {
                fputs("Usage: LiteVideoWallpaper --selftest-bake <video> [fadeMs]\n", stderr)
                Foundation.exit(2)
            }
            let fadeMs = (args.count >= 3 ? Int(args[2]) : nil) ?? AppConfig.defaultCrossfadeMs
            return .bake(videoPath: args[1], fadeMs: fadeMs)
        default:
            return nil
        }
    }
}

/// Main application controller orchestrating config persistence, displays, playback engine,
/// event-driven REAPER/Space/occlusion auto-pause, background auto-baking, menu bar UI,
/// settings window, and single-instance wakeups.
@MainActor
public final class AppController: NSObject, NSApplicationDelegate {
    nonisolated public static let bundleIdentifier = "com.shawn.LiteVideoWallpaper"
    nonisolated public static let activateSettingsNotification = Notification.Name("com.shawn.LiteVideoWallpaper.activateSettings")

    private struct BakeJob: Equatable {
        let displayKey: String? // nil = global syncVideoPath
        let sourcePath: String
        let targetWidth: Int
        let targetHeight: Int
        let requestedFadeMs: Int
        let label: String
    }

    private let openSettingsOnLaunch: Bool
    private let configStore: ConfigStore
    private let displayManager = DisplayManager()
    private let coordinator = WallpaperCoordinator()
    private let loginItemManager = LoginItemManager()

    private var config: AppConfig
    private var displays: [DisplayInfo] = []
    private var menuBarController: MenuBarController?
    private var settingsWindowController: SettingsWindowController?
    private var bakeProgressController: BakeProgressWindowController?

    private var activeBakeTask: VideoBakeTask?
    private var activeBakeJobs: [BakeJob] = []
    private var activeBakeJobIndex: Int = 0
    private var bakeGeneration: UInt64 = 0
    private var bakeStatusSummary: String?
    private var pendingProgressPresentWorkItem: DispatchWorkItem?
    private var showProgressForActiveBake = false
    private var isProgressWindowPresented = false
    private var latestBakeProgress: Double?
    private var latestBakeStatusText: String?

    private var userPaused = false
    private var isReaperRunningState = false
    private var isScreenLocked = false
    private var isDisplayAsleep = false
    private var isSessionInactive = false
    private var monitorTimer: Timer?
    private var distributedObservers: [NSObjectProtocol] = []
    private var workspaceObservers: [NSObjectProtocol] = []

    public init(openSettingsOnLaunch: Bool = false, configStore: ConfigStore = ConfigStore()) {
        self.openSettingsOnLaunch = openSettingsOnLaunch
        self.configStore = configStore
        self.config = configStore.load()
        super.init()
    }

    // MARK: - Single Instance Check

    nonisolated public static func activateExistingInstanceIfRunning() -> Bool {
        let currentPID = ProcessInfo.processInfo.processIdentifier
        let targetBundleID = Bundle.main.bundleIdentifier ?? bundleIdentifier
        let running = NSRunningApplication.runningApplications(withBundleIdentifier: targetBundleID)
            .filter { $0.processIdentifier != currentPID && !$0.isTerminated }

        guard !running.isEmpty else { return false }

        DistributedNotificationCenter.default().postNotificationName(
            activateSettingsNotification,
            object: nil,
            userInfo: nil,
            deliverImmediately: true
        )
        return true
    }

    // MARK: - NSApplicationDelegate

    public func applicationDidFinishLaunching(_ notification: Notification) {
        displays = DisplayManager.enumerateDisplays()
        ensureMonitorConfigEntries()
        isReaperRunningState = OcclusionMonitor.isReaperRunning()

        setupMenuBar()
        setupObservers()

        coordinator.applyConfig(config)
        coordinator.rebuildPlayers()

        startOcclusionMonitorTimer()
        pollAutoPauseConditions()

        if openSettingsOnLaunch || config.syncVideoPath.isEmpty {
            openSettingsWindow()
        }

        // Silent auto-bake on launch if singleEngine is enabled and current video isn't baked yet
        if config.singleEngine {
            let jobs = collectPendingBakeJobs(for: config, forceRebakeFromSource: false)
            if !jobs.isEmpty {
                startBakePipeline(jobs: jobs, showProgressWindow: false)
            } else {
                refreshIdleBakeStatusSummary(for: config)
            }
        }
    }

    public func applicationWillTerminate(_ notification: Notification) {
        cancelActiveBake(clearStatus: true)

        monitorTimer?.invalidate()
        monitorTimer = nil
        displayManager.stopObserving()
        for token in distributedObservers {
            DistributedNotificationCenter.default().removeObserver(token)
        }
        distributedObservers.removeAll()
        for token in workspaceObservers {
            NSWorkspace.shared.notificationCenter.removeObserver(token)
        }
        workspaceObservers.removeAll()
        coordinator.shutdown()
    }

    public func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    // MARK: - Setup

    private func setupMenuBar() {
        let stateProvider = MenuBarController.StateProvider(
            currentConfig: { [weak self] in self?.config ?? AppConfig() },
            currentDisplays: { [weak self] in self?.displays ?? [] },
            isUserPaused: { [weak self] in self?.userPaused ?? false },
            isLoginItemEnabled: { [weak self] in self?.loginItemManager.isEnabled ?? false },
            statusSummary: { [weak self] in self?.buildMenuStatusSummary() ?? "LiteVideoWallpaper" }
        )

        let actions = MenuBarController.Actions(
            onOpenSettings: { [weak self] in self?.openSettingsWindow() },
            onChooseDefaultVideo: { [weak self] in self?.chooseDefaultVideoFromMenu() },
            onSelectMode: { [weak self] mode in
                guard let self else { return }
                var next = self.config.cloned()
                next.mode = mode
                next.primaryOnly = false
                self.applyUpdatedConfig(next, showBakeProgress: next.singleEngine, forceRebake: false)
            },
            onResyncNow: { [weak self] in self?.coordinator.resyncAll() },
            onRefreshDisplays: { [weak self] in _ = self?.refreshDisplays() },
            onToggleDisplayEnabled: { [weak self] key in self?.toggleDisplayEnabledFromMenu(key: key) },
            onChooseVideoForDisplay: { [weak self] key in self?.chooseVideoForDisplayFromMenu(key: key) },
            onResetDisplayToDefault: { [weak self] key in self?.resetDisplayToDefaultFromMenu(key: key) },
            onSetCrossfadeMs: { [weak self] ms in
                guard let self else { return }
                var next = self.config.cloned()
                next.loopCrossfadeMs = ms
                self.applyUpdatedConfig(next, showBakeProgress: next.singleEngine, forceRebake: next.singleEngine)
            },
            onToggleUserPaused: { [weak self] in self?.toggleUserPaused() },
            onRemountDesktopWindows: { [weak self] in self?.coordinator.remountDesktopWindows() },
            onTogglePauseOnReaper: { [weak self] in
                guard let self else { return }
                var next = self.config.cloned()
                next.pauseOnReaper.toggle()
                self.applyUpdatedConfig(next, showBakeProgress: false, forceRebake: false)
            },
            onTogglePauseOnMaximized: { [weak self] in
                guard let self else { return }
                var next = self.config.cloned()
                next.pauseOnMaximized.toggle()
                self.applyUpdatedConfig(next, showBakeProgress: false, forceRebake: false)
            },
            onTogglePrimaryOnly: { [weak self] in
                guard let self else { return }
                var next = self.config.cloned()
                next.primaryOnly.toggle()
                self.applyUpdatedConfig(next, showBakeProgress: false, forceRebake: false)
            },
            onToggleSingleEngine: { [weak self] in
                guard let self else { return }
                var next = self.config.cloned()
                next.singleEngine.toggle()
                self.applyUpdatedConfig(next, showBakeProgress: next.singleEngine, forceRebake: next.singleEngine)
            },
            onToggleLoginItem: { [weak self] in self?.toggleLoginItem() },
            onOpenConfigFolder: { [weak self] in self?.openConfigFolder() },
            onQuit: { NSApp.terminate(nil) }
        )

        menuBarController = MenuBarController(stateProvider: stateProvider, actions: actions)
    }

    private func setupObservers() {
        displayManager.startObserving { [weak self] in
            self?.handleDisplaysChanged()
        }

        let distCenter = DistributedNotificationCenter.default()
        let activateToken = distCenter.addObserver(
            forName: Self.activateSettingsNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.openSettingsWindow()
            }
        }
        distributedObservers.append(activateToken)

        let lockToken = distCenter.addObserver(
            forName: Notification.Name("com.apple.screenIsLocked"),
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isScreenLocked = true
                self?.pollAutoPauseConditions()
            }
        }
        distributedObservers.append(lockToken)

        let unlockToken = distCenter.addObserver(
            forName: Notification.Name("com.apple.screenIsUnlocked"),
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isScreenLocked = false
                self?.coordinator.remountDesktopWindows()
                self?.pollAutoPauseConditions()
            }
        }
        distributedObservers.append(unlockToken)

        let wsCenter = NSWorkspace.shared.notificationCenter

        // Event-driven REAPER lifecycle monitoring (no periodic polling for REAPER)
        let appLaunchToken = wsCenter.addObserver(
            forName: NSWorkspace.didLaunchApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.refreshReaperStateAndPoll()
            }
        }
        workspaceObservers.append(appLaunchToken)

        let appTermToken = wsCenter.addObserver(
            forName: NSWorkspace.didTerminateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.refreshReaperStateAndPoll()
            }
        }
        workspaceObservers.append(appTermToken)

        // Event-driven Space & foreground app activation triggers for immediate occlusion update
        let spaceToken = wsCenter.addObserver(
            forName: NSWorkspace.activeSpaceDidChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(spaceToken)

        let activateAppToken = wsCenter.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(activateAppToken)

        let sleepToken = wsCenter.addObserver(
            forName: NSWorkspace.screensDidSleepNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isDisplayAsleep = true
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(sleepToken)

        let wakeToken = wsCenter.addObserver(
            forName: NSWorkspace.screensDidWakeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isDisplayAsleep = false
                if self?.isScreenLocked == false && self?.isSessionInactive == false {
                    self?.coordinator.remountDesktopWindows()
                }
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(wakeToken)

        let resignToken = wsCenter.addObserver(
            forName: NSWorkspace.sessionDidResignActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isSessionInactive = true
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(resignToken)

        let activeToken = wsCenter.addObserver(
            forName: NSWorkspace.sessionDidBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isSessionInactive = false
                if self?.isScreenLocked == false && self?.isDisplayAsleep == false {
                    self?.coordinator.remountDesktopWindows()
                }
                self?.pollAutoPauseConditions()
            }
        }
        workspaceObservers.append(activeToken)
    }

    // MARK: - Event-Driven + Gentle 2.0s Occlusion Monitoring

    private func startOcclusionMonitorTimer() {
        monitorTimer?.invalidate()
        monitorTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.pollAutoPauseConditions()
            }
        }
    }

    private func refreshReaperStateAndPoll() {
        isReaperRunningState = OcclusionMonitor.isReaperRunning()
        pollAutoPauseConditions()
    }

    private func pollAutoPauseConditions() {
        let reaperPaused = config.pauseOnReaper && isReaperRunningState
        let effectiveSessionLocked = isScreenLocked || isDisplayAsleep || isSessionInactive
        let globallyPaused = userPaused || reaperPaused || effectiveSessionLocked

        let occludedKeys: Set<String>
        if !globallyPaused && config.pauseOnMaximized && coordinator.activeWindowCount > 0 {
            occludedKeys = OcclusionMonitor.occludedDisplayKeys(
                for: displays,
                ownPID: ProcessInfo.processInfo.processIdentifier
            )
        } else {
            occludedKeys = []
        }

        coordinator.setAutoPauseState(
            reaperPaused: reaperPaused,
            sessionLocked: effectiveSessionLocked,
            occludedKeys: occludedKeys
        )
        menuBarController?.updateIconState(isPaused: coordinator.isGloballyPaused)
    }

    // MARK: - Config, Auto-Baking & Display Operations

    private func ensureMonitorConfigEntries() {
        for display in displays {
            if config.monitors[display.stableKey] == nil {
                config.monitors[display.stableKey] = MonitorConfigEntry(enabled: true, videoPath: "")
            }
        }
    }

    private func monitorVideoPathsChanged(prev: AppConfig, next: AppConfig) -> Bool {
        let allKeys = Set(prev.monitors.keys).union(next.monitors.keys)
        for key in allKeys {
            let p = prev.monitors[key]
            let n = next.monitors[key]
            if (p?.videoPath ?? "") != (n?.videoPath ?? "")
                || (p?.sourceVideoPath ?? "") != (n?.sourceVideoPath ?? "")
                || (p?.enabled ?? true) != (n?.enabled ?? true) {
                return true
            }
        }
        return false
    }

    private func applyUpdatedConfig(
        _ newConfig: AppConfig,
        showBakeProgress: Bool,
        forceRebake: Bool
    ) {
        let prev = config
        var next = newConfig.cloned()

        // If user turned OFF singleEngine, restore original unbaked sourceVideoPath when available
        if prev.singleEngine && !next.singleEngine {
            if !next.sourceVideoPath.isEmpty,
               FileManager.default.fileExists(atPath: next.sourceVideoPath),
               (next.syncVideoPath.isEmpty || VideoBaker.isLikelyBakedPath(next.syncVideoPath)) {
                next.syncVideoPath = next.sourceVideoPath
            }
            for (key, var entry) in next.monitors {
                if !entry.sourceVideoPath.isEmpty,
                   FileManager.default.fileExists(atPath: entry.sourceVideoPath),
                   (entry.videoPath.isEmpty || VideoBaker.isLikelyBakedPath(entry.videoPath)) {
                    entry.videoPath = entry.sourceVideoPath
                    next.monitors[key] = entry
                }
            }
        }

        // Persist & apply immediately so playback never stalls while background baking runs
        commitAndRebuild(next)

        guard next.singleEngine else {
            cancelActiveBake(clearStatus: true)
            return
        }

        let bakeRelevantChanged = prev.singleEngine != next.singleEngine
            || prev.mode != next.mode
            || prev.loopCrossfadeMs != next.loopCrossfadeMs
            || prev.syncVideoPath != next.syncVideoPath
            || prev.sourceVideoPath != next.sourceVideoPath
            || monitorVideoPathsChanged(prev: prev, next: next)

        // Unrelated toggles (pauseOnReaper, pauseOnMaximized, primaryOnly) must NOT interrupt an active bake
        guard bakeRelevantChanged || forceRebake else { return }

        let crossfadeChanged = (prev.loopCrossfadeMs != next.loopCrossfadeMs)
        let turnedOnSingleEngine = (!prev.singleEngine && next.singleEngine)
        let effectiveForce = forceRebake || crossfadeChanged || turnedOnSingleEngine
        let jobs = collectPendingBakeJobs(for: next, forceRebakeFromSource: effectiveForce)
        if jobs.isEmpty {
            // Video changed to an already-baked or empty path: cancel any stale in-flight bake
            cancelActiveBake()
            refreshIdleBakeStatusSummary(for: next)
        } else {
            startBakePipeline(jobs: jobs, showProgressWindow: showBakeProgress)
        }
    }

    private func commitAndRebuild(_ updated: AppConfig) {
        config = updated.cloned()
        ensureMonitorConfigEntries()
        try? configStore.save(config)
        coordinator.applyConfig(config)
        coordinator.rebuildPlayers()
        pollAutoPauseConditions()
        settingsWindowController?.reloadExternalState(displays: displays, config: config)
    }

    private func collectPendingBakeJobs(for cfg: AppConfig, forceRebakeFromSource: Bool) -> [BakeJob] {
        let primaryDisplay = displays.first(where: { $0.isPrimary }) ?? displays.first
        let primaryW = primaryDisplay?.pixelWidth ?? 2560
        let primaryH = primaryDisplay?.pixelHeight ?? 1440

        var jobs: [BakeJob] = []

        func resolveSource(currentPath: String, storedSource: String) -> String? {
            if !storedSource.isEmpty, FileManager.default.fileExists(atPath: storedSource),
               !VideoBaker.isLikelyBakedPath(storedSource) {
                return storedSource
            }
            if !currentPath.isEmpty, FileManager.default.fileExists(atPath: currentPath) {
                if !VideoBaker.isLikelyBakedPath(currentPath) {
                    return currentPath
                }
            }
            return nil
        }

        // Global sync/default video
        if let src = resolveSource(currentPath: cfg.syncVideoPath, storedSource: cfg.sourceVideoPath) {
            let needsBake = forceRebakeFromSource || !VideoBaker.isLikelyBakedPath(cfg.syncVideoPath)
            if needsBake {
                jobs.append(BakeJob(
                    displayKey: nil,
                    sourcePath: src,
                    targetWidth: primaryW,
                    targetHeight: primaryH,
                    requestedFadeMs: cfg.loopCrossfadeMs,
                    label: URL(fileURLWithPath: src).lastPathComponent
                ))
            }
        }

        // Per-display custom videos in independent mode
        if cfg.mode == .independent {
            for display in displays where cfg.isMonitorEffectivelyEnabled(display) {
                guard let entry = cfg.monitors[display.stableKey] else { continue }
                let trimmedVideo = entry.videoPath.trimmingCharacters(in: .whitespacesAndNewlines)
                let trimmedSource = entry.sourceVideoPath.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !trimmedVideo.isEmpty || !trimmedSource.isEmpty else { continue }
                if let src = resolveSource(currentPath: trimmedVideo, storedSource: trimmedSource) {
                    let needsBake = forceRebakeFromSource || !VideoBaker.isLikelyBakedPath(trimmedVideo)
                    if needsBake {
                        jobs.append(BakeJob(
                            displayKey: display.stableKey,
                            sourcePath: src,
                            targetWidth: display.pixelWidth,
                            targetHeight: display.pixelHeight,
                            requestedFadeMs: cfg.loopCrossfadeMs,
                            label: "#\(display.displayNumber) \(URL(fileURLWithPath: src).lastPathComponent)"
                        ))
                    }
                }
            }
        }

        return jobs
    }

    private func cancelActiveBake(clearStatus: Bool = false) {
        bakeGeneration &+= 1
        let hadActive = (activeBakeTask != nil)
        pendingProgressPresentWorkItem?.cancel()
        pendingProgressPresentWorkItem = nil
        activeBakeTask?.cancel()
        activeBakeTask = nil
        activeBakeJobs = []
        activeBakeJobIndex = 0
        showProgressForActiveBake = false
        latestBakeProgress = nil
        latestBakeStatusText = nil
        if isProgressWindowPresented {
            bakeProgressController?.dismiss()
            isProgressWindowPresented = false
        }
        if clearStatus {
            bakeStatusSummary = nil
        } else if hadActive {
            bakeStatusSummary = "已取消自动烘焙"
        }
    }

    private func scheduleProgressWindowPresentation(initialStatus: String, generation: UInt64) {
        pendingProgressPresentWorkItem?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.bakeGeneration == generation, self.activeBakeTask != nil else { return }
            self.pendingProgressPresentWorkItem = nil
            self.presentProgressWindowNow(initialStatus: initialStatus)
        }
        pendingProgressPresentWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15, execute: work)
    }

    private func presentProgressWindowNow(initialStatus: String) {
        let progressCtrl = bakeProgressController ?? BakeProgressWindowController()
        bakeProgressController = progressCtrl
        progressCtrl.onCancel = { [weak self] in
            self?.cancelActiveBake()
        }
        progressCtrl.present(
            title: "正在优化壁纸（极限省电烘焙）",
            status: latestBakeStatusText ?? initialStatus
        )
        if let latest = latestBakeProgress {
            progressCtrl.update(progress: latest, statusText: latestBakeStatusText ?? "")
        }
        isProgressWindowPresented = true
    }

    private func dismissProgressWindowIfNeeded() {
        pendingProgressPresentWorkItem?.cancel()
        pendingProgressPresentWorkItem = nil
        if isProgressWindowPresented {
            bakeProgressController?.dismiss()
            isProgressWindowPresented = false
        }
    }

    private func buildMenuStatusSummary() -> String {
        let base = coordinator.statusSummary()
        guard config.singleEngine, let bakeStatusSummary, !bakeStatusSummary.isEmpty else {
            return base
        }
        return "\(base) · \(bakeStatusSummary)"
    }

    private func refreshIdleBakeStatusSummary(for cfg: AppConfig) {
        guard cfg.singleEngine else {
            bakeStatusSummary = nil
            return
        }
        let hasBakedSync = !cfg.syncVideoPath.isEmpty && VideoBaker.isLikelyBakedPath(cfg.syncVideoPath)
        let hasBakedIndependent = cfg.mode == .independent && cfg.monitors.values.contains {
            !$0.videoPath.isEmpty && VideoBaker.isLikelyBakedPath($0.videoPath)
        }
        if hasBakedSync || hasBakedIndependent {
            bakeStatusSummary = "已启用烘焙缓存"
        } else {
            bakeStatusSummary = nil
        }
    }

    private static func compactBakeError(_ error: Error) -> String {
        if case VideoBakerError.ffmpegNotFound = error {
            return "未找到 ffmpeg（已跳过自动烘焙）"
        }
        let raw = error.localizedDescription.trimmingCharacters(in: .whitespacesAndNewlines)
        let firstLine = raw.components(separatedBy: .newlines).first ?? raw
        if firstLine.count > 48 {
            return String(firstLine.prefix(48)) + "..."
        }
        return firstLine.isEmpty ? "编码异常" : firstLine
    }

    private func presentBakeFailureAlert(_ error: Error) {
        let alert = NSAlert()
        alert.alertStyle = .warning
        if case VideoBakerError.ffmpegNotFound = error {
            alert.messageText = "未找到 ffmpeg，无法自动烘焙"
            alert.informativeText = "已保留原视频播放。请安装 ffmpeg 至 /opt/homebrew/bin/ffmpeg 或 ~/.local/bin/ffmpeg 后重试。"
        } else {
            alert.messageText = "自动烘焙失败（已保留原视频播放）"
            alert.informativeText = error.localizedDescription
        }
        NSApp.activate(ignoringOtherApps: true)
        alert.runModal()
    }

    private func startBakePipeline(jobs: [BakeJob], showProgressWindow: Bool) {
        guard !jobs.isEmpty else { return }

        // Do not kill and restart an already-running bake with identical jobs.
        if activeBakeTask != nil && activeBakeJobs == jobs {
            if showProgressWindow {
                showProgressForActiveBake = true
                if !isProgressWindowPresented && pendingProgressPresentWorkItem == nil {
                    presentProgressWindowNow(initialStatus: "准备处理 \(jobs[0].label)...")
                }
            }
            return
        }

        cancelActiveBake(clearStatus: true)
        let generation = bakeGeneration
        activeBakeJobs = jobs
        activeBakeJobIndex = 0
        showProgressForActiveBake = showProgressWindow
        latestBakeProgress = 0.0
        latestBakeStatusText = "准备处理 \(jobs[0].label)..."
        bakeStatusSummary = "自动烘焙中..."

        if showProgressWindow {
            // Defer presentation ~150ms so instant cache hits do not flash the window.
            scheduleProgressWindowPresentation(
                initialStatus: "准备处理 \(jobs[0].label)...",
                generation: generation
            )
        }

        runNextBakeJob(
            jobs: jobs,
            index: 0,
            completedOutputs: [],
            anyCacheHit: false,
            allCacheHits: true,
            generation: generation
        )
    }

    private func runNextBakeJob(
        jobs: [BakeJob],
        index: Int,
        completedOutputs: [(BakeJob, String)],
        anyCacheHit: Bool,
        allCacheHits: Bool,
        generation: UInt64
    ) {
        guard generation == bakeGeneration else { return }

        guard index < jobs.count else {
            // Advance generation to invalidate any late in-flight onProgress tasks from completing jobs.
            bakeGeneration &+= 1
            activeBakeTask = nil
            activeBakeJobs = []
            activeBakeJobIndex = 0
            showProgressForActiveBake = false
            latestBakeProgress = nil
            latestBakeStatusText = nil
            dismissProgressWindowIfNeeded()

            if allCacheHits && anyCacheHit {
                bakeStatusSummary = "已命中烘焙缓存"
            } else {
                bakeStatusSummary = "已启用烘焙缓存"
            }

            // Patch ONLY matching slots on live `self.config` instead of overwriting with a stale snapshot.
            guard config.singleEngine else { return }
            var live = config.cloned()
            var anyPatched = false

            for (job, bakedOutputPath) in completedOutputs {
                guard live.loopCrossfadeMs == job.requestedFadeMs else { continue }
                if let key = job.displayKey {
                    guard var entry = live.monitors[key] else { continue }
                    let matchesLive = (entry.videoPath == job.sourcePath || entry.sourceVideoPath == job.sourcePath)
                    if matchesLive && (entry.videoPath != bakedOutputPath || entry.sourceVideoPath != job.sourcePath) {
                        entry.sourceVideoPath = job.sourcePath
                        entry.videoPath = bakedOutputPath
                        live.monitors[key] = entry
                        anyPatched = true
                    }
                } else {
                    let matchesLive = (live.syncVideoPath == job.sourcePath || live.sourceVideoPath == job.sourcePath)
                    if matchesLive && (live.syncVideoPath != bakedOutputPath || live.sourceVideoPath != job.sourcePath) {
                        live.sourceVideoPath = job.sourcePath
                        live.syncVideoPath = bakedOutputPath
                        anyPatched = true
                    }
                }
            }

            if anyPatched {
                commitAndRebuild(live)
            }
            return
        }

        activeBakeJobIndex = index
        let job = jobs[index]
        let total = jobs.count
        let prefix = total > 1 ? "(\(index + 1)/\(total)) " : ""

        activeBakeTask = VideoBaker.bake(
            sourcePath: job.sourcePath,
            targetWidth: job.targetWidth,
            targetHeight: job.targetHeight,
            requestedFadeMs: job.requestedFadeMs,
            onProgress: { [weak self] progress, status in
                Task { @MainActor in
                    guard let self,
                          self.bakeGeneration == generation,
                          self.activeBakeTask != nil,
                          self.activeBakeJobIndex == index else { return }
                    let overall = (Double(index) + progress) / Double(total)
                    let pct = Int((max(0.0, min(1.0, overall)) * 100.0).rounded())
                    let text = "\(prefix)\(job.label) · \(status)"
                    self.latestBakeProgress = overall
                    self.latestBakeStatusText = text
                    self.bakeStatusSummary = "自动烘焙中 \(pct)%"
                    if self.showProgressForActiveBake && self.isProgressWindowPresented {
                        self.bakeProgressController?.update(
                            progress: overall,
                            statusText: text
                        )
                    }
                }
            },
            onCompletion: { [weak self] result in
                Task { @MainActor in
                    guard let self, self.bakeGeneration == generation else { return }
                    switch result {
                    case .success(let bakeResult):
                        var nextOutputs = completedOutputs
                        nextOutputs.append((job, bakeResult.outputPath))
                        self.runNextBakeJob(
                            jobs: jobs,
                            index: index + 1,
                            completedOutputs: nextOutputs,
                            anyCacheHit: anyCacheHit || bakeResult.cacheHit,
                            allCacheHits: allCacheHits && bakeResult.cacheHit,
                            generation: generation
                        )
                    case .failure(let error):
                        // Graceful fallback: keep original video playing while surfacing failure reason
                        let shouldPresentAlert = self.showProgressForActiveBake
                        self.bakeGeneration &+= 1
                        self.activeBakeTask = nil
                        self.activeBakeJobs = []
                        self.activeBakeJobIndex = 0
                        self.showProgressForActiveBake = false
                        self.latestBakeProgress = nil
                        self.latestBakeStatusText = nil
                        self.dismissProgressWindowIfNeeded()

                        if (error as? VideoBakerError) == .cancelled {
                            self.bakeStatusSummary = "已取消自动烘焙"
                        } else if case VideoBakerError.ffmpegNotFound = error {
                            self.bakeStatusSummary = "未找到 ffmpeg（已跳过自动烘焙）"
                            if shouldPresentAlert {
                                self.presentBakeFailureAlert(error)
                            }
                        } else {
                            self.bakeStatusSummary = "烘焙失败：\(Self.compactBakeError(error))"
                            if shouldPresentAlert {
                                self.presentBakeFailureAlert(error)
                            }
                        }
                    }
                }
            }
        )
    }

    @discardableResult
    private func refreshDisplays() -> [DisplayInfo] {
        displays = DisplayManager.enumerateDisplays()
        ensureMonitorConfigEntries()
        coordinator.applyConfig(config)
        coordinator.rebuildPlayers()
        pollAutoPauseConditions()
        return displays
    }

    private static func displayGeometriesChanged(prev: [DisplayInfo], next: [DisplayInfo]) -> Bool {
        let prevSig = prev.map { ($0.stableKey, $0.pixelWidth, $0.pixelHeight, $0.isPrimary) }
        let nextSig = next.map { ($0.stableKey, $0.pixelWidth, $0.pixelHeight, $0.isPrimary) }
        guard prevSig.count == nextSig.count else { return true }
        for (a, b) in zip(prevSig, nextSig) where a != b {
            return true
        }
        return false
    }

    private func handleDisplaysChanged() {
        let prevDisplays = displays
        _ = refreshDisplays()
        settingsWindowController?.reloadExternalState(displays: displays, config: config)
        if config.singleEngine && Self.displayGeometriesChanged(prev: prevDisplays, next: displays) {
            let jobs = collectPendingBakeJobs(for: config, forceRebakeFromSource: true)
            if !jobs.isEmpty {
                startBakePipeline(jobs: jobs, showProgressWindow: false)
            }
        }
    }

    // MARK: - UI Actions

    public func openSettingsWindow() {
        if let existing = settingsWindowController {
            existing.reloadExternalState(displays: displays, config: config)
            existing.presentWindow()
            return
        }

        let controller = SettingsWindowController(
            displays: displays,
            config: config,
            callbacks: .init(
                onApply: { [weak self] updated in
                    guard let self else { return }
                    var next = updated.cloned()
                    if next.syncVideoPath != self.config.syncVideoPath {
                        if next.syncVideoPath.isEmpty || VideoBaker.isLikelyBakedPath(next.syncVideoPath) {
                            next.sourceVideoPath = ""
                        } else {
                            next.sourceVideoPath = next.syncVideoPath
                        }
                    }
                    for (key, var entry) in next.monitors {
                        let prevVideo = self.config.monitors[key]?.videoPath ?? ""
                        if entry.videoPath != prevVideo {
                            if entry.videoPath.isEmpty || VideoBaker.isLikelyBakedPath(entry.videoPath) {
                                entry.sourceVideoPath = ""
                            } else {
                                entry.sourceVideoPath = entry.videoPath
                            }
                            next.monitors[key] = entry
                        }
                    }
                    self.applyUpdatedConfig(next, showBakeProgress: next.singleEngine, forceRebake: false)
                },
                onResyncNow: { [weak self] in
                    self?.coordinator.resyncAll()
                },
                onRefreshDisplays: { [weak self] in
                    self?.refreshDisplays() ?? []
                }
            )
        )
        settingsWindowController = controller
        controller.presentWindow()
    }

    private func chooseDefaultVideoFromMenu() {
        let initial = config.sourceVideoPath.isEmpty ? config.syncVideoPath : config.sourceVideoPath
        guard let path = SettingsWindowController.runVideoOpenPanel(initialPath: initial) else { return }
        var next = config.cloned()
        next.syncVideoPath = path
        let isBaked = VideoBaker.isLikelyBakedPath(path)
        next.sourceVideoPath = isBaked ? "" : path
        applyUpdatedConfig(next, showBakeProgress: next.singleEngine && !isBaked, forceRebake: next.singleEngine && !isBaked)
    }

    private func toggleDisplayEnabledFromMenu(key: String) {
        guard let display = displays.first(where: { $0.stableKey == key }) else { return }
        var next = config.cloned()
        let currentlyEnabled = next.isMonitorEffectivelyEnabled(display)
        if !currentlyEnabled && !display.isPrimary && next.primaryOnly {
            next.primaryOnly = false
        }
        var entry = next.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.enabled = !currentlyEnabled
        next.monitors[key] = entry
        applyUpdatedConfig(next, showBakeProgress: false, forceRebake: false)
    }

    private func chooseVideoForDisplayFromMenu(key: String) {
        let initial = config.effectiveVideoPath(for: key)
        guard let path = SettingsWindowController.runVideoOpenPanel(initialPath: initial) else { return }
        var next = config.cloned()
        next.mode = .independent
        next.primaryOnly = false
        var entry = next.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.videoPath = path
        let isBaked = VideoBaker.isLikelyBakedPath(path)
        entry.sourceVideoPath = isBaked ? "" : path
        next.monitors[key] = entry
        applyUpdatedConfig(next, showBakeProgress: next.singleEngine && !isBaked, forceRebake: next.singleEngine && !isBaked)
    }

    private func resetDisplayToDefaultFromMenu(key: String) {
        var next = config.cloned()
        var entry = next.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.videoPath = ""
        entry.sourceVideoPath = ""
        next.monitors[key] = entry
        applyUpdatedConfig(next, showBakeProgress: false, forceRebake: false)
    }

    private func toggleUserPaused() {
        userPaused.toggle()
        coordinator.setUserPaused(userPaused)
        menuBarController?.updateIconState(isPaused: coordinator.isGloballyPaused)
    }

    private func toggleLoginItem() {
        let targetState = !loginItemManager.isEnabled
        let bundlePath = Bundle.main.bundlePath
        let appPath: String
        if bundlePath.hasSuffix(".app") {
            appPath = bundlePath
        } else {
            appPath = Bundle.main.executablePath ?? CommandLine.arguments[0]
        }
        do {
            try loginItemManager.setEnabled(targetState, appPath: appPath)
        } catch {
            let alert = NSAlert()
            alert.alertStyle = .warning
            alert.messageText = "无法更新开机自启设置"
            alert.informativeText = error.localizedDescription
            alert.runModal()
        }
    }

    private func openConfigFolder() {
        let dirURL = configStore.fileURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: dirURL, withIntermediateDirectories: true)
        NSWorkspace.shared.open(dirURL)
    }
}
