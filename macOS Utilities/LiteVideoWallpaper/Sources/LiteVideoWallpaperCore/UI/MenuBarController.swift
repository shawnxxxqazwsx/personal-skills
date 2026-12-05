import AppKit

/// Manages the macOS menu bar status item (`NSStatusItem`) with custom 18x18pt vector template icon,
/// Option-click quick pause/resume, and full native menu per @ui-carbon #16 specification.
@MainActor
public final class MenuBarController: NSObject, NSMenuDelegate {
    public struct StateProvider {
        public var currentConfig: () -> AppConfig
        public var currentDisplays: () -> [DisplayInfo]
        public var isUserPaused: () -> Bool
        public var isLoginItemEnabled: () -> Bool
        public var statusSummary: () -> String
    }

    public struct Actions {
        public var onOpenSettings: () -> Void
        public var onChooseDefaultVideo: () -> Void
        public var onSelectMode: (WallpaperMode) -> Void
        public var onResyncNow: () -> Void
        public var onRefreshDisplays: () -> Void
        public var onToggleDisplayEnabled: (String) -> Void
        public var onChooseVideoForDisplay: (String) -> Void
        public var onResetDisplayToDefault: (String) -> Void
        public var onSetCrossfadeMs: (Int) -> Void
        public var onToggleUserPaused: () -> Void
        public var onRemountDesktopWindows: () -> Void
        public var onTogglePauseOnReaper: () -> Void
        public var onTogglePauseOnMaximized: () -> Void
        public var onTogglePrimaryOnly: () -> Void
        public var onToggleSingleEngine: () -> Void
        public var onToggleLoginItem: () -> Void
        public var onOpenConfigFolder: () -> Void
        public var onQuit: () -> Void
    }

    public static let crossfadeMenuOptions: [(ms: Int, title: String)] = [
        (0, "关闭（0 ms · 预解码直切）"),
        (500, "500 ms"),
        (1000, "1000 ms"),
        (1500, "1500 ms"),
        (2000, "2000 ms"),
        (3000, "3000 ms（默认）")
    ]

    private let statusItem: NSStatusItem
    private let menu = NSMenu()
    private let stateProvider: StateProvider
    private let actions: Actions

    public init(stateProvider: StateProvider, actions: Actions) {
        self.stateProvider = stateProvider
        self.actions = actions
        self.statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        super.init()

        menu.delegate = self
        configureStatusButton(paused: false)
    }

    public func updateIconState(isPaused: Bool) {
        configureStatusButton(paused: isPaused)
    }

    private func configureStatusButton(paused: Bool) {
        guard let button = statusItem.button else { return }
        button.image = Self.makeVectorStatusIcon(paused: paused)
        button.imagePosition = .imageOnly
        button.toolTip = paused
            ? "LiteVideoWallpaper（已暂停 · Option+点击继续）"
            : "LiteVideoWallpaper 动态壁纸（Option+点击暂停）"
        button.target = self
        button.action = #selector(statusButtonClicked(_:))
        button.sendAction(on: [.leftMouseUp, .rightMouseUp])
    }

    /// 18x18pt vector template icon per @ui-carbon #16 spec (zero bitmap jaggedness, zero emoji).
    public static func makeVectorStatusIcon(paused: Bool) -> NSImage {
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { _ in
            let strokeColor = NSColor.black.withAlphaComponent(paused ? 0.72 : 1.0)
            strokeColor.setStroke()
            strokeColor.setFill()

            // Outer monitor frame: (1.5, 3.8, 15.0, 10.4), radius 2.2pt, lineWidth 1.5pt
            let frameRect = CGRect(x: 1.5, y: 3.8, width: 15.0, height: 10.4)
            let framePath = NSBezierPath(roundedRect: frameRect, xRadius: 2.2, yRadius: 2.2)
            framePath.lineWidth = 1.5
            framePath.stroke()

            // Stand base: (6.0, 1.8) -> (12.0, 1.8), lineWidth 1.4pt, round cap
            let standPath = NSBezierPath()
            standPath.move(to: NSPoint(x: 6.0, y: 1.8))
            standPath.line(to: NSPoint(x: 12.0, y: 1.8))
            standPath.lineWidth = 1.4
            standPath.lineCapStyle = .round
            standPath.stroke()

            if paused {
                let leftBar = NSBezierPath(
                    roundedRect: CGRect(x: 7.1, y: 6.6, width: 1.4, height: 4.8),
                    xRadius: 0.6,
                    yRadius: 0.6
                )
                let rightBar = NSBezierPath(
                    roundedRect: CGRect(x: 9.7, y: 6.6, width: 1.4, height: 4.8),
                    xRadius: 0.6,
                    yRadius: 0.6
                )
                leftBar.fill()
                rightBar.fill()
            } else {
                let playPath = NSBezierPath()
                playPath.move(to: NSPoint(x: 7.5, y: 6.4))
                playPath.line(to: NSPoint(x: 7.5, y: 11.6))
                playPath.line(to: NSPoint(x: 11.8, y: 9.0))
                playPath.close()
                playPath.fill()
            }
            return true
        }
        image.isTemplate = true
        return image
    }

    @objc private func statusButtonClicked(_ sender: NSStatusBarButton) {
        if let event = NSApp.currentEvent, event.modifierFlags.contains(.option) {
            actions.onToggleUserPaused()
            return
        }
        rebuildMenu()
        statusItem.menu = menu
        statusItem.button?.performClick(nil)
        statusItem.menu = nil
    }

    // MARK: - NSMenuDelegate

    public func menuNeedsUpdate(_ menu: NSMenu) {
        rebuildMenu()
    }

    private func rebuildMenu() {
        menu.removeAllItems()

        let config = stateProvider.currentConfig()
        let displays = stateProvider.currentDisplays()
        let paused = stateProvider.isUserPaused()
        let loginEnabled = stateProvider.isLoginItemEnabled()
        let summary = stateProvider.statusSummary()

        // 1. Read-only status line
        let statusHeader = NSMenuItem(
            title: summary.isEmpty ? "状态：LiteVideoWallpaper" : summary,
            action: nil,
            keyEquivalent: ""
        )
        statusHeader.isEnabled = false
        menu.addItem(statusHeader)

        // 2. Separator
        menu.addItem(.separator())

        // 3. Settings window (Cmd+,)
        menu.addItem(makeItem(title: "多屏壁纸设置...", action: #selector(openSettingsClicked), keyEquivalent: ","))

        // 4. Separator
        menu.addItem(.separator())

        // 5. Mode toggles (mutually exclusive)
        let syncModeItem = makeItem(title: "同步模式", action: #selector(selectSyncModeClicked))
        syncModeItem.state = (config.mode == .sync) ? .on : .off
        menu.addItem(syncModeItem)

        let indepModeItem = makeItem(title: "分屏独立模式", action: #selector(selectIndependentModeClicked))
        indepModeItem.state = (config.mode == .independent) ? .on : .off
        menu.addItem(indepModeItem)

        // 6. Change sync/default video
        menu.addItem(makeItem(
            title: config.mode == .sync ? "更换同步壁纸..." : "更换默认壁纸...",
            action: #selector(chooseDefaultVideoClicked)
        ))

        // 7. Immediate resync (only enabled in .sync mode)
        let resyncItem = makeItem(title: "立即同步各屏进度", action: #selector(resyncNowClicked))
        resyncItem.isEnabled = (config.mode == .sync)
        menu.addItem(resyncItem)

        // 8. Per-screen quick settings submenu
        let multiItem = NSMenuItem(title: "各屏幕快捷设置", action: nil, keyEquivalent: "")
        let multiSubmenu = NSMenu()
        if displays.isEmpty {
            let empty = NSMenuItem(title: "未检测到显示器", action: nil, keyEquivalent: "")
            empty.isEnabled = false
            multiSubmenu.addItem(empty)
        } else {
            for display in displays {
                let isEnabled = config.isMonitorEffectivelyEnabled(display)
                let title = "#\(display.displayNumber) \(display.friendlyName) (\(display.resolutionText))"
                let displayMenuItem = NSMenuItem(title: title, action: nil, keyEquivalent: "")
                displayMenuItem.state = isEnabled ? .on : .off

                let sub = NSMenu()
                let toggleItem = makeItem(
                    title: "启用动态壁纸",
                    action: #selector(toggleDisplayEnabledClicked(_:)),
                    representedObject: display.stableKey
                )
                toggleItem.state = isEnabled ? .on : .off
                sub.addItem(toggleItem)

                sub.addItem(makeItem(
                    title: "选择独立视频...",
                    action: #selector(chooseVideoForDisplayClicked(_:)),
                    representedObject: display.stableKey
                ))

                let hasCustom = !(config.monitors[display.stableKey]?.videoPath.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
                let resetItem = makeItem(
                    title: "跟随默认视频",
                    action: #selector(resetDisplayToDefaultClicked(_:)),
                    representedObject: display.stableKey
                )
                resetItem.isEnabled = hasCustom
                sub.addItem(resetItem)

                displayMenuItem.submenu = sub
                multiSubmenu.addItem(displayMenuItem)
            }
        }
        multiSubmenu.addItem(.separator())
        multiSubmenu.addItem(makeItem(title: "刷新显示器列表", action: #selector(refreshDisplaysClicked)))
        multiItem.submenu = multiSubmenu
        menu.addItem(multiItem)

        // 9. Seamless loop crossfade submenu
        let crossfadeItem = NSMenuItem(title: "循环首尾叠化", action: nil, keyEquivalent: "")
        let crossfadeSubmenu = NSMenu()
        for option in Self.crossfadeMenuOptions {
            let item = makeItem(
                title: option.title,
                action: #selector(selectCrossfadeClicked(_:)),
                tag: option.ms
            )
            item.state = (config.loopCrossfadeMs == option.ms) ? .on : .off
            crossfadeSubmenu.addItem(item)
        }
        crossfadeItem.submenu = crossfadeSubmenu
        menu.addItem(crossfadeItem)

        // 10. Separator
        menu.addItem(.separator())

        // 11. Pause / Resume
        menu.addItem(makeItem(title: paused ? "继续播放" : "暂停播放", action: #selector(togglePauseClicked)))

        // 12. Remount desktop windows
        menu.addItem(makeItem(title: "重新挂载桌面壁纸", action: #selector(remountClicked)))

        // 13. Separator
        menu.addItem(.separator())

        // 14. Power & automation toggles
        let singleEngineItem = makeItem(
            title: "极限省电模式（单引擎 · 自动烘焙渐变）",
            action: #selector(toggleSingleEngineClicked)
        )
        singleEngineItem.state = config.singleEngine ? .on : .off
        menu.addItem(singleEngineItem)

        let primaryOnlyItem = makeItem(title: "仅主显示器播放（省电）", action: #selector(togglePrimaryOnlyClicked))
        primaryOnlyItem.state = config.primaryOnly ? .on : .off
        menu.addItem(primaryOnlyItem)

        let reaperItem = makeItem(title: "REAPER 运行时自动暂停", action: #selector(toggleReaperClicked))
        reaperItem.state = config.pauseOnReaper ? .on : .off
        menu.addItem(reaperItem)

        let occludedItem = makeItem(title: "窗口最大化/全屏时自动暂停", action: #selector(toggleMaximizedClicked))
        occludedItem.state = config.pauseOnMaximized ? .on : .off
        menu.addItem(occludedItem)

        let loginItem = makeItem(title: "开机自动启动", action: #selector(toggleLoginItemClicked))
        loginItem.state = loginEnabled ? .on : .off
        menu.addItem(loginItem)

        // 15. Separator
        menu.addItem(.separator())

        // 16. Open config folder & Quit (Cmd+Q)
        menu.addItem(makeItem(title: "打开配置文件夹", action: #selector(openConfigFolderClicked)))
        menu.addItem(makeItem(title: "退出 LiteVideoWallpaper", action: #selector(quitClicked), keyEquivalent: "q"))
    }

    private func makeItem(
        title: String,
        action: Selector,
        keyEquivalent: String = "",
        tag: Int = 0,
        representedObject: Any? = nil
    ) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: keyEquivalent)
        item.target = self
        item.tag = tag
        item.representedObject = representedObject
        return item
    }

    // MARK: - Actions

    @objc private func openSettingsClicked() { actions.onOpenSettings() }
    @objc private func chooseDefaultVideoClicked() { actions.onChooseDefaultVideo() }
    @objc private func selectSyncModeClicked() { actions.onSelectMode(.sync) }
    @objc private func selectIndependentModeClicked() { actions.onSelectMode(.independent) }
    @objc private func resyncNowClicked() { actions.onResyncNow() }
    @objc private func refreshDisplaysClicked() { actions.onRefreshDisplays() }

    @objc private func toggleDisplayEnabledClicked(_ sender: NSMenuItem) {
        if let key = sender.representedObject as? String {
            actions.onToggleDisplayEnabled(key)
        }
    }

    @objc private func chooseVideoForDisplayClicked(_ sender: NSMenuItem) {
        if let key = sender.representedObject as? String {
            actions.onChooseVideoForDisplay(key)
        }
    }

    @objc private func resetDisplayToDefaultClicked(_ sender: NSMenuItem) {
        if let key = sender.representedObject as? String {
            actions.onResetDisplayToDefault(key)
        }
    }

    @objc private func selectCrossfadeClicked(_ sender: NSMenuItem) {
        actions.onSetCrossfadeMs(sender.tag)
    }

    @objc private func togglePauseClicked() { actions.onToggleUserPaused() }
    @objc private func remountClicked() { actions.onRemountDesktopWindows() }
    @objc private func toggleReaperClicked() { actions.onTogglePauseOnReaper() }
    @objc private func toggleMaximizedClicked() { actions.onTogglePauseOnMaximized() }
    @objc private func togglePrimaryOnlyClicked() { actions.onTogglePrimaryOnly() }
    @objc private func toggleSingleEngineClicked() { actions.onToggleSingleEngine() }
    @objc private func toggleLoginItemClicked() { actions.onToggleLoginItem() }
    @objc private func openConfigFolderClicked() { actions.onOpenConfigFolder() }
    @objc private func quitClicked() { actions.onQuit() }
}
