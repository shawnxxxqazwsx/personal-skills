import AppKit
import UniformTypeIdentifiers

/// Native macOS dark-mode settings window controller implementing @ui-carbon #16 specification.
@MainActor
public final class SettingsWindowController: NSWindowController, NSWindowDelegate {
    public struct Callbacks {
        public var onApply: (AppConfig) -> Void
        public var onResyncNow: () -> Void
        public var onRefreshDisplays: () -> [DisplayInfo]

        public init(
            onApply: @escaping (AppConfig) -> Void,
            onResyncNow: @escaping () -> Void,
            onRefreshDisplays: @escaping () -> [DisplayInfo]
        ) {
            self.onApply = onApply
            self.onResyncNow = onResyncNow
            self.onRefreshDisplays = onRefreshDisplays
        }
    }

    public static let crossfadePresets: [(ms: Int, label: String)] = [
        (0, "0ms 直切"),
        (500, "500ms"),
        (1000, "1.0s"),
        (1500, "1.5s"),
        (2000, "2.0s"),
        (3000, "3.0s")
    ]

    private let callbacks: Callbacks
    private var displays: [DisplayInfo] = []
    private var workingConfig: AppConfig
    private var selectedDisplayKey: String?
    private var isDirty = false
    private var resyncResetWorkItem: DispatchWorkItem?

    // Root view
    private let rootView = FlippedBackgroundView(color: ThemeTokens.windowBg)

    // Module 0: Conditional warning banner (36pt)
    private let warningBanner = RoundedSurfaceView(
        fill: ThemeTokens.warningBg,
        border: ThemeTokens.warningBorder,
        cornerRadius: ThemeTokens.radiusMd
    )
    private let warningIcon = NSImageView()
    private let warningLabel = NSTextField(labelWithString: "当前已开启「仅主显示器播放」限制，副屏壁纸暂不生效")
    private let warningLiftButton = DarkButton(title: "解除限制并启用多屏", style: .warning)

    // Module 1: Topology canvas (188pt)
    private let topologyView = MonitorTopologyView()

    // Module 2: Mode & global video card (86pt)
    private let modePanel = RoundedSurfaceView(
        fill: ThemeTokens.surfaceBg,
        border: ThemeTokens.borderSubtle,
        cornerRadius: ThemeTokens.radiusLg
    )
    private let modeTitleLabel = NSTextField(labelWithString: "壁纸模式")
    private let modeSegmented = DarkSegmentedControl(
        segments: ["多屏同步播放", "分屏独立配置"],
        highlightStyle: .standard
    )
    private let modeHintLabel = NSTextField(labelWithString: "")

    private let globalVideoTitleLabel = NSTextField(labelWithString: "同步视频")
    private let globalPathBox = RecessedPathView()
    private let globalChooseButton = DarkButton(title: "选择视频...", style: .secondary)
    private let globalSecondaryButton = DarkButton(
        title: "立即同步进度",
        style: .secondary,
        symbolName: "arrow.triangle.2.circlepath"
    )

    // Module 3: Loop crossfade & preroll status bar (48pt)
    private let loopPanel = RoundedSurfaceView(
        fill: ThemeTokens.surfaceBg,
        border: ThemeTokens.borderSubtle,
        cornerRadius: ThemeTokens.radiusLg
    )
    private let loopIcon = NSImageView()
    private let loopTitleLabel = NSTextField(labelWithString: "循环首尾叠化")
    private let loopSegmented = DarkSegmentedControl(
        segments: SettingsWindowController.crossfadePresets.map(\.label),
        highlightStyle: .presetAccent
    )
    private let customCrossfadeBadge = PillBadgeView()
    private let prerollBadge = PillBadgeView()
    private let loopHintLabel = NSTextField(labelWithString: "")

    // Module 4: Connected displays list
    private let listHeaderLabel = NSTextField(labelWithString: "已连接显示器 (0)")
    private let enableAllButton = DarkButton(title: "全部启用", style: .ghost)
    private let scrollView = NSScrollView()
    private let cardsDocumentView = FlippedBackgroundView(color: .clear)
    private var cardViews: [MonitorCardView] = []

    // Module 5: Fixed footer (52pt)
    private let footerView = FlippedBackgroundView(color: ThemeTokens.footerBg)
    private let footerSeparator = FlippedBackgroundView(color: ThemeTokens.borderSubtle)
    private let refreshButton = DarkButton(title: "刷新显示器", style: .secondary, symbolName: "arrow.clockwise")
    private let primaryOnlyCheckbox = DarkCheckBox(title: "仅主显示器播放（省电）")
    private let singleEngineCheckbox = DarkCheckBox(title: "极限省电（自动烘焙）")
    private let cancelButton = DarkButton(title: "取消", style: .secondary)
    private let applyButton = DarkButton(title: "应用", style: .secondary)
    private let okButton = DarkButton(title: "确定", style: .primary)

    public init(displays: [DisplayInfo], config: AppConfig, callbacks: Callbacks) {
        self.displays = displays
        self.workingConfig = config.cloned()
        self.callbacks = callbacks
        self.selectedDisplayKey = displays.first(where: { $0.isPrimary })?.stableKey ?? displays.first?.stableKey

        let windowRect = NSRect(
            x: 0,
            y: 0,
            width: ThemeTokens.windowWidth,
            height: ThemeTokens.windowHeight
        )
        let styleMask: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        let window = SettingsWindow(contentRect: windowRect, styleMask: styleMask, backing: .buffered, defer: false)
        window.title = "LiteVideoWallpaper — 多屏动态壁纸设置"
        window.contentMinSize = NSSize(width: ThemeTokens.minWindowWidth, height: ThemeTokens.minWindowHeight)
        window.appearance = NSAppearance(named: .darkAqua)
        window.titlebarAppearsTransparent = false
        window.backgroundColor = ThemeTokens.windowBg
        window.isReleasedWhenClosed = false
        window.center()

        super.init(window: window)
        window.delegate = self
        window.onCancelKey = { [weak self] in self?.cancelClicked() }
        window.onReturnKey = { [weak self] in self?.okClicked() }

        ensureMonitorEntries()
        setupUI()
        refreshAllViews()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public func reloadExternalState(displays: [DisplayInfo], config: AppConfig) {
        self.displays = displays
        let preserveUnsavedEdits = isDirty && (window?.isVisible == true)
        if !preserveUnsavedEdits {
            self.workingConfig = config.cloned()
            self.isDirty = false
        }
        ensureMonitorEntries()
        if selectedDisplayKey == nil || !displays.contains(where: { $0.stableKey == selectedDisplayKey }) {
            selectedDisplayKey = displays.first(where: { $0.isPrimary })?.stableKey ?? displays.first?.stableKey
        }
        refreshAllViews()
    }

    public func presentWindow() {
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        layoutRootSubviews()
    }

    // MARK: - NSWindowDelegate

    public func windowDidResize(_ notification: Notification) {
        layoutRootSubviews()
    }

    public func windowShouldClose(_ sender: NSWindow) -> Bool {
        sender.orderOut(nil)
        return false
    }

    // MARK: - UI Setup

    private func setupUI() {
        guard let window else { return }
        rootView.frame = window.contentView?.bounds ?? NSRect(x: 0, y: 0, width: ThemeTokens.windowWidth, height: ThemeTokens.windowHeight)
        rootView.autoresizingMask = [.width, .height]
        window.contentView = rootView

        // Module 0: Warning banner
        if let sym = NSImage(systemSymbolName: "exclamationmark.triangle.fill", accessibilityDescription: "警告") {
            warningIcon.image = sym
            warningIcon.contentTintColor = ThemeTokens.warningFg
        }
        warningLabel.font = ThemeTokens.fontBodyMedium
        warningLabel.textColor = ThemeTokens.warningFg
        warningLabel.lineBreakMode = .byTruncatingTail
        warningLiftButton.onClick = { [weak self] in self?.liftPrimaryOnlyClicked() }

        warningBanner.addSubview(warningIcon)
        warningBanner.addSubview(warningLabel)
        warningBanner.addSubview(warningLiftButton)
        rootView.addSubview(warningBanner)

        // Module 1: Topology canvas
        topologyView.onSelectDisplay = { [weak self] key in
            self?.selectDisplay(key, scrollCardIntoView: true)
        }
        topologyView.onToggleDisplayEnabled = { [weak self] key in
            self?.toggleDisplayEnabled(key: key)
        }
        rootView.addSubview(topologyView)

        // Module 2: Mode & global video panel
        for label in [modeTitleLabel, globalVideoTitleLabel] {
            label.font = ThemeTokens.fontBodyMedium
            label.textColor = ThemeTokens.textPrimary
            modePanel.addSubview(label)
        }

        modeSegmented.onSelect = { [weak self] idx in
            guard let self else { return }
            self.workingConfig.mode = (idx == 0) ? .sync : .independent
            self.workingConfig.primaryOnly = false
            self.markDirtyAndRefresh()
        }
        modePanel.addSubview(modeSegmented)

        modeHintLabel.font = ThemeTokens.fontCaption
        modeHintLabel.textColor = ThemeTokens.textSecondary
        modeHintLabel.lineBreakMode = .byTruncatingTail
        modePanel.addSubview(modeHintLabel)

        modePanel.addSubview(globalPathBox)

        globalChooseButton.onClick = { [weak self] in self?.chooseGlobalVideoClicked() }
        globalSecondaryButton.onClick = { [weak self] in self?.globalSecondaryActionClicked() }
        modePanel.addSubview(globalChooseButton)
        modePanel.addSubview(globalSecondaryButton)
        rootView.addSubview(modePanel)

        // Module 3: Loop crossfade & preroll status bar
        if let sym = NSImage(systemSymbolName: "repeat", accessibilityDescription: nil) {
            loopIcon.image = sym
            loopIcon.contentTintColor = ThemeTokens.accentCyan
        }
        loopPanel.addSubview(loopIcon)

        loopTitleLabel.font = ThemeTokens.fontSectionTitle
        loopTitleLabel.textColor = ThemeTokens.textPrimary
        loopPanel.addSubview(loopTitleLabel)

        loopSegmented.onSelect = { [weak self] idx in
            guard let self, Self.crossfadePresets.indices.contains(idx) else { return }
            self.workingConfig.loopCrossfadeMs = Self.crossfadePresets[idx].ms
            self.markDirtyAndRefresh()
        }
        loopPanel.addSubview(loopSegmented)

        customCrossfadeBadge.isHidden = true
        loopPanel.addSubview(customCrossfadeBadge)
        loopPanel.addSubview(prerollBadge)

        loopHintLabel.font = ThemeTokens.fontCaption
        loopHintLabel.textColor = ThemeTokens.textSecondary
        loopHintLabel.alignment = .right
        loopHintLabel.lineBreakMode = .byTruncatingTail
        loopPanel.addSubview(loopHintLabel)

        rootView.addSubview(loopPanel)

        // Module 4: Connected displays list
        listHeaderLabel.font = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
        listHeaderLabel.textColor = ThemeTokens.textPrimary
        rootView.addSubview(listHeaderLabel)

        enableAllButton.onClick = { [weak self] in self?.enableAllClicked() }
        rootView.addSubview(enableAllButton)

        scrollView.drawsBackground = false
        scrollView.hasVerticalScroller = true
        scrollView.hasHorizontalScroller = false
        scrollView.autohidesScrollers = true
        scrollView.borderType = .noBorder
        scrollView.documentView = cardsDocumentView
        rootView.addSubview(scrollView)

        // Module 5: Fixed footer
        rootView.addSubview(footerView)
        footerView.addSubview(footerSeparator)

        refreshButton.onClick = { [weak self] in self?.refreshDisplaysClicked() }
        footerView.addSubview(refreshButton)

        primaryOnlyCheckbox.onToggle = { [weak self] checked in
            guard let self else { return }
            self.workingConfig.primaryOnly = checked
            self.markDirtyAndRefresh()
        }
        footerView.addSubview(primaryOnlyCheckbox)

        singleEngineCheckbox.onToggle = { [weak self] checked in
            guard let self else { return }
            self.workingConfig.singleEngine = checked
            self.markDirtyAndRefresh()
        }
        footerView.addSubview(singleEngineCheckbox)

        cancelButton.onClick = { [weak self] in self?.cancelClicked() }
        applyButton.onClick = { [weak self] in self?.applyClicked() }
        okButton.onClick = { [weak self] in self?.okClicked() }
        footerView.addSubview(cancelButton)
        footerView.addSubview(applyButton)
        footerView.addSubview(okButton)

        layoutRootSubviews()
    }

    // MARK: - Layout

    private func layoutRootSubviews() {
        let bounds = rootView.bounds
        let padX = ThemeTokens.paddingX
        let contentW = max(200, bounds.width - padX * 2)
        let footerH = ThemeTokens.footerHeight
        var cursorY = ThemeTokens.paddingTop

        // Module 0: Warning banner (36pt)
        if workingConfig.primaryOnly {
            warningBanner.isHidden = false
            let bannerH: CGFloat = 36
            warningBanner.frame = CGRect(x: padX, y: cursorY, width: contentW, height: bannerH)
            warningIcon.frame = CGRect(x: 12, y: (bannerH - 14) / 2, width: 14, height: 14)
            let liftW: CGFloat = 148
            warningLiftButton.frame = CGRect(x: contentW - liftW - 12, y: (bannerH - 26) / 2, width: liftW, height: 26)
            warningLabel.frame = CGRect(x: 34, y: (bannerH - 16) / 2, width: max(80, contentW - liftW - 56), height: 16)
            cursorY += bannerH + ThemeTokens.sectionGap
        } else {
            warningBanner.isHidden = true
        }

        // Module 1: Topology canvas (188pt)
        let topologyH: CGFloat = 188
        topologyView.frame = CGRect(x: padX, y: cursorY, width: contentW, height: topologyH)
        cursorY += topologyH + ThemeTokens.sectionGap

        // Module 2: Mode & global video panel (86pt)
        let modePanelH: CGFloat = 86
        modePanel.frame = CGRect(x: padX, y: cursorY, width: contentW, height: modePanelH)
        layoutModePanel(width: contentW)
        cursorY += modePanelH + ThemeTokens.sectionGap

        // Module 3: Loop crossfade & preroll bar (48pt)
        let loopPanelH: CGFloat = 48
        loopPanel.frame = CGRect(x: padX, y: cursorY, width: contentW, height: loopPanelH)
        layoutLoopPanel(width: contentW, height: loopPanelH)
        cursorY += loopPanelH + ThemeTokens.sectionGap

        // Module 4: List header (22pt + 6pt gap)
        let listHeaderH: CGFloat = 22
        listHeaderLabel.frame = CGRect(x: padX, y: cursorY, width: 260, height: listHeaderH)
        enableAllButton.frame = CGRect(x: padX + contentW - 64, y: cursorY, width: 64, height: 22)
        cursorY += listHeaderH + 6

        // Module 5: Fixed footer (52pt)
        footerView.frame = CGRect(x: 0, y: bounds.height - footerH, width: bounds.width, height: footerH)
        footerSeparator.frame = CGRect(x: 0, y: 0, width: bounds.width, height: 1)
        let btnY = (footerH - 32) / 2
        refreshButton.frame = CGRect(x: padX, y: btnY, width: 108, height: 32)

        let cbSize = primaryOnlyCheckbox.intrinsicContentSize
        primaryOnlyCheckbox.frame = CGRect(
            x: refreshButton.frame.maxX + 12,
            y: (footerH - cbSize.height) / 2,
            width: cbSize.width,
            height: cbSize.height
        )

        let seSize = singleEngineCheckbox.intrinsicContentSize
        singleEngineCheckbox.frame = CGRect(
            x: primaryOnlyCheckbox.frame.maxX + 12,
            y: (footerH - seSize.height) / 2,
            width: seSize.width,
            height: seSize.height
        )

        var rightX = bounds.width - padX
        rightX -= 84
        okButton.frame = CGRect(x: rightX, y: btnY, width: 84, height: 32)
        rightX -= (8 + 78)
        applyButton.frame = CGRect(x: rightX, y: btnY, width: 78, height: 32)
        rightX -= (8 + 78)
        cancelButton.frame = CGRect(x: rightX, y: btnY, width: 78, height: 32)

        // Scroll view for display cards
        let scrollH = max(80, footerView.frame.minY - cursorY - 8)
        scrollView.frame = CGRect(x: padX, y: cursorY, width: contentW, height: scrollH)
        layoutCards()
    }

    private func layoutModePanel(width: CGFloat) {
        let padX: CGFloat = 14
        let labelW: CGFloat = 68

        // Row 1 (28pt)
        let row1Y: CGFloat = 12
        modeTitleLabel.frame = CGRect(x: padX, y: row1Y + 6, width: labelW, height: 16)
        let segW: CGFloat = 244
        modeSegmented.frame = CGRect(x: padX + labelW + 6, y: row1Y, width: segW, height: 28)
        let hintX = modeSegmented.frame.maxX + 12
        modeHintLabel.frame = CGRect(x: hintX, y: row1Y + 6, width: max(80, width - hintX - padX), height: 16)

        // Row 2 (30pt)
        let row2Y: CGFloat = 46
        globalVideoTitleLabel.frame = CGRect(x: padX, y: row2Y + 7, width: labelW, height: 16)
        let secW: CGFloat = 116
        let chooseW: CGFloat = 96
        globalSecondaryButton.frame = CGRect(x: width - padX - secW, y: row2Y, width: secW, height: 30)
        globalChooseButton.frame = CGRect(x: globalSecondaryButton.frame.minX - 8 - chooseW, y: row2Y, width: chooseW, height: 30)
        let boxX = padX + labelW + 6
        globalPathBox.frame = CGRect(x: boxX, y: row2Y, width: max(120, globalChooseButton.frame.minX - boxX - 8), height: 30)
    }

    private func layoutLoopPanel(width: CGFloat, height: CGFloat) {
        let padX: CGFloat = 14
        loopIcon.frame = CGRect(x: padX, y: (height - 13) / 2, width: 13, height: 13)
        loopTitleLabel.sizeToFit()
        loopTitleLabel.frame = CGRect(x: loopIcon.frame.maxX + 6, y: (height - 18) / 2, width: loopTitleLabel.frame.width, height: 18)

        let segX = loopTitleLabel.frame.maxX + 10
        let segW: CGFloat = 312
        loopSegmented.frame = CGRect(x: segX, y: (height - 26) / 2, width: segW, height: 26)

        var leftEdge = loopSegmented.frame.maxX + 8
        if !customCrossfadeBadge.isHidden {
            let sz = customCrossfadeBadge.intrinsicContentSize
            customCrossfadeBadge.frame = CGRect(x: leftEdge, y: (height - sz.height) / 2, width: sz.width, height: sz.height)
            leftEdge = customCrossfadeBadge.frame.maxX + 8
        }

        // Right-aligned preroll badge + dynamic caption
        let hintText = loopHintLabel.stringValue as NSString
        let hintSize = hintText.size(withAttributes: [.font: ThemeTokens.fontCaption])
        let hintW = ceil(hintSize.width) + 2
        let badgeSize = prerollBadge.intrinsicContentSize

        let rightAvail = width - padX - leftEdge
        if rightAvail >= badgeSize.width + 8 + hintW {
            loopHintLabel.isHidden = false
            loopHintLabel.frame = CGRect(x: width - padX - hintW, y: (height - 15) / 2, width: hintW, height: 15)
            prerollBadge.frame = CGRect(
                x: loopHintLabel.frame.minX - 8 - badgeSize.width,
                y: (height - badgeSize.height) / 2,
                width: badgeSize.width,
                height: badgeSize.height
            )
        } else {
            loopHintLabel.isHidden = true
            prerollBadge.frame = CGRect(
                x: max(leftEdge, width - padX - badgeSize.width),
                y: (height - badgeSize.height) / 2,
                width: badgeSize.width,
                height: badgeSize.height
            )
        }
    }

    private func layoutCards() {
        let cardH: CGFloat = 68
        let gap: CGFloat = 6
        let contentW = max(200, scrollView.contentSize.width)
        var y: CGFloat = 0
        for card in cardViews {
            card.frame = CGRect(x: 0, y: y, width: contentW, height: cardH)
            card.needsLayout = true
            y += cardH + gap
        }
        let totalH = max(scrollView.bounds.height, y)
        cardsDocumentView.frame = CGRect(x: 0, y: 0, width: contentW, height: totalH)
    }

    private func rebuildKeyViewLoop() {
        var loop: [NSView] = []
        if !warningBanner.isHidden {
            loop.append(warningLiftButton)
        }
        loop.append(contentsOf: [
            topologyView,
            modeSegmented,
            globalChooseButton,
            globalSecondaryButton,
            loopSegmented,
            enableAllButton
        ])
        for card in cardViews {
            loop.append(card.enableSwitch)
            if workingConfig.mode == .independent {
                loop.append(card.chooseButton)
                if card.followDefaultButton.isEnabled { loop.append(card.followDefaultButton) }
                if card.applyAllButton.isEnabled { loop.append(card.applyAllButton) }
            }
        }
        loop.append(contentsOf: [refreshButton, primaryOnlyCheckbox, singleEngineCheckbox, cancelButton])
        if applyButton.isEnabled { loop.append(applyButton) }
        loop.append(okButton)

        for i in 0..<loop.count {
            loop[i].nextKeyView = loop[(i + 1) % loop.count]
        }
        window?.initialFirstResponder = topologyView
    }

    // MARK: - Refresh UI from Working Config

    private func ensureMonitorEntries() {
        for display in displays {
            if workingConfig.monitors[display.stableKey] == nil {
                workingConfig.monitors[display.stableKey] = MonitorConfigEntry(enabled: true, videoPath: "")
            }
        }
    }

    private func refreshAllViews() {
        topologyView.update(displays: displays, config: workingConfig, selectedKey: selectedDisplayKey)

        // Mode row
        let isSync = (workingConfig.mode == .sync)
        modeSegmented.selectedIndex = isSync ? 0 : 1
        modeHintLabel.stringValue = isSync
            ? "所有启用屏幕同步播放同一壁纸，每 800ms 自动校准多屏进度漂移"
            : "每块屏幕可独立开关、指定专属视频，或留空自动跟随默认视频"

        // Global video row
        globalVideoTitleLabel.stringValue = isSync ? "同步视频" : "默认视频"
        globalChooseButton.title = isSync ? "选择视频..." : "更换默认..."
        if workingConfig.syncVideoPath.isEmpty {
            globalPathBox.setPath("", placeholder: "未指定视频", toolTip: "点击右侧按钮选择默认壁纸视频")
        } else {
            globalPathBox.setPath(workingConfig.syncVideoPath, placeholder: "未指定视频", toolTip: workingConfig.syncVideoPath)
        }

        if isSync {
            if resyncResetWorkItem == nil {
                globalSecondaryButton.title = "立即同步进度"
                globalSecondaryButton.symbolName = "arrow.triangle.2.circlepath"
            }
            globalSecondaryButton.isEnabled = true
        } else {
            resyncResetWorkItem?.cancel()
            resyncResetWorkItem = nil
            globalSecondaryButton.title = "全部恢复默认"
            globalSecondaryButton.symbolName = nil
            let hasAnyCustom = displays.contains { display in
                let p = workingConfig.monitors[display.stableKey]?.videoPath ?? ""
                return !p.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            }
            globalSecondaryButton.isEnabled = hasAnyCustom
        }

        // Loop crossfade & preroll status bar
        if let idx = Self.crossfadePresets.firstIndex(where: { $0.ms == workingConfig.loopCrossfadeMs }) {
            loopSegmented.selectedIndex = idx
            customCrossfadeBadge.isHidden = true
        } else {
            loopSegmented.selectedIndex = -1
            customCrossfadeBadge.isHidden = false
            customCrossfadeBadge.configure(
                text: "\(workingConfig.loopCrossfadeMs)ms",
                bg: ThemeTokens.presetActiveBg,
                fg: ThemeTokens.presetActiveText,
                mono: true
            )
        }

        if workingConfig.singleEngine {
            prerollBadge.configure(
                text: "极限省电直通 · IOSurface 零拷贝环",
                bg: ThemeTokens.badgePrerollBg,
                fg: ThemeTokens.badgePrerollFg,
                symbolName: "bolt.fill",
                mono: true
            )
            loopHintLabel.stringValue = (workingConfig.loopCrossfadeMs == 0)
                ? "0ms 直切 · 零拷贝直通硬解"
                : "自动烘焙 \(workingConfig.loopCrossfadeMs)ms 渐变 · 单路硬解"
        } else {
            prerollBadge.configure(
                text: "双槽预解码 · 提前 \(workingConfig.prerollLeadMs)ms",
                bg: ThemeTokens.badgePrerollBg,
                fg: ThemeTokens.badgePrerollFg,
                symbolName: "bolt.horizontal.fill",
                mono: true
            )
            loopHintLabel.stringValue = (workingConfig.loopCrossfadeMs == 0)
                ? "片头帧提前就绪，零黑帧直切"
                : "Smoothstep 叠化 · 零音频唤醒"
        }

        // Display list
        listHeaderLabel.stringValue = "已连接显示器 (\(displays.count))"
        rebuildCards()

        // Footer
        primaryOnlyCheckbox.isChecked = workingConfig.primaryOnly
        singleEngineCheckbox.isChecked = workingConfig.singleEngine
        applyButton.isEnabled = isDirty

        layoutRootSubviews()
        rebuildKeyViewLoop()
    }

    private func rebuildCards() {
        for card in cardViews {
            card.removeFromSuperview()
        }
        cardViews.removeAll(keepingCapacity: true)

        for display in displays {
            let key = display.stableKey
            let card = MonitorCardView(
                display: display,
                actions: .init(
                    onSelect: { [weak self] in
                        self?.selectDisplay(key, scrollCardIntoView: false)
                    },
                    onToggleEnabled: { [weak self] enabled in
                        self?.setDisplayEnabled(key: key, enabled: enabled)
                    },
                    onChooseVideo: { [weak self] in
                        self?.chooseVideoForDisplay(key: key)
                    },
                    onFollowDefault: { [weak self] in
                        self?.clearCustomVideoForDisplay(key: key)
                    },
                    onApplyToAll: { [weak self] in
                        self?.applyDisplayVideoToAll(key: key)
                    }
                )
            )
            card.configure(display: display, config: workingConfig, isSelected: key == selectedDisplayKey)
            cardsDocumentView.addSubview(card)
            cardViews.append(card)
        }
        layoutCards()
    }

    // MARK: - User Actions

    private func markDirtyAndRefresh() {
        isDirty = true
        refreshAllViews()
    }

    private func selectDisplay(_ key: String, scrollCardIntoView: Bool) {
        selectedDisplayKey = key
        topologyView.update(displays: displays, config: workingConfig, selectedKey: selectedDisplayKey)
        for (idx, display) in displays.enumerated() where idx < cardViews.count {
            cardViews[idx].configure(display: display, config: workingConfig, isSelected: display.stableKey == selectedDisplayKey)
            if scrollCardIntoView && display.stableKey == key {
                cardsDocumentView.scrollToVisible(cardViews[idx].frame.insetBy(dx: 0, dy: -6))
            }
        }
    }

    private func toggleDisplayEnabled(key: String) {
        guard let display = displays.first(where: { $0.stableKey == key }) else { return }
        setDisplayEnabled(key: key, enabled: !workingConfig.isMonitorEffectivelyEnabled(display))
    }

    private func setDisplayEnabled(key: String, enabled: Bool) {
        guard let display = displays.first(where: { $0.stableKey == key }) else { return }
        if enabled && !display.isPrimary && workingConfig.primaryOnly {
            workingConfig.primaryOnly = false
        }
        var entry = workingConfig.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.enabled = enabled
        workingConfig.monitors[key] = entry
        markDirtyAndRefresh()
    }

    private func chooseVideoForDisplay(key: String) {
        let initial = workingConfig.effectiveVideoPath(for: key)
        guard let chosen = Self.runVideoOpenPanel(initialPath: initial, window: window) else { return }
        var entry = workingConfig.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.videoPath = chosen
        workingConfig.monitors[key] = entry
        markDirtyAndRefresh()
    }

    private func clearCustomVideoForDisplay(key: String) {
        var entry = workingConfig.monitors[key] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        entry.videoPath = ""
        workingConfig.monitors[key] = entry
        markDirtyAndRefresh()
    }

    private func applyDisplayVideoToAll(key: String) {
        let effective = workingConfig.effectiveVideoPath(for: key)
        guard !effective.isEmpty else { return }
        workingConfig.syncVideoPath = effective
        for display in displays {
            var entry = workingConfig.monitors[display.stableKey] ?? MonitorConfigEntry(enabled: true, videoPath: "")
            entry.videoPath = effective
            workingConfig.monitors[display.stableKey] = entry
        }
        markDirtyAndRefresh()
    }

    private func liftPrimaryOnlyClicked() {
        workingConfig.primaryOnly = false
        markDirtyAndRefresh()
    }

    private func chooseGlobalVideoClicked() {
        guard let chosen = Self.runVideoOpenPanel(initialPath: workingConfig.syncVideoPath, window: window) else { return }
        workingConfig.syncVideoPath = chosen
        markDirtyAndRefresh()
    }

    private func globalSecondaryActionClicked() {
        if workingConfig.mode == .sync {
            if isDirty {
                isDirty = false
                callbacks.onApply(workingConfig.cloned())
                applyButton.isEnabled = false
            }
            callbacks.onResyncNow()
            globalSecondaryButton.title = "已同步"
            globalSecondaryButton.symbolName = "checkmark"
            resyncResetWorkItem?.cancel()
            let work = DispatchWorkItem { [weak self] in
                guard let self else { return }
                self.resyncResetWorkItem = nil
                if self.workingConfig.mode == .sync {
                    self.globalSecondaryButton.title = "立即同步进度"
                    self.globalSecondaryButton.symbolName = "arrow.triangle.2.circlepath"
                }
            }
            resyncResetWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.2, execute: work)
        } else {
            for display in displays {
                var entry = workingConfig.monitors[display.stableKey] ?? MonitorConfigEntry(enabled: true, videoPath: "")
                entry.videoPath = ""
                workingConfig.monitors[display.stableKey] = entry
            }
            markDirtyAndRefresh()
        }
    }

    private func enableAllClicked() {
        workingConfig.primaryOnly = false
        for display in displays {
            var entry = workingConfig.monitors[display.stableKey] ?? MonitorConfigEntry(enabled: true, videoPath: "")
            entry.enabled = true
            workingConfig.monitors[display.stableKey] = entry
        }
        markDirtyAndRefresh()
    }

    private func refreshDisplaysClicked() {
        displays = callbacks.onRefreshDisplays()
        ensureMonitorEntries()
        if selectedDisplayKey == nil || !displays.contains(where: { $0.stableKey == selectedDisplayKey }) {
            selectedDisplayKey = displays.first(where: { $0.isPrimary })?.stableKey ?? displays.first?.stableKey
        }
        refreshAllViews()
    }

    private func applyClicked() {
        isDirty = false
        callbacks.onApply(workingConfig.cloned())
        applyButton.isEnabled = false
        rebuildKeyViewLoop()
    }

    private func okClicked() {
        isDirty = false
        callbacks.onApply(workingConfig.cloned())
        window?.orderOut(nil)
    }

    private func cancelClicked() {
        window?.orderOut(nil)
    }

    // MARK: - Video Open Panel Helper

    public static func runVideoOpenPanel(initialPath: String?, window: NSWindow? = nil) -> String? {
        let panel = NSOpenPanel()
        panel.title = "选择动态壁纸视频"
        panel.prompt = "选择"
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        panel.canChooseFiles = true

        var contentTypes: [UTType] = [.mpeg4Movie, .quickTimeMovie, .movie, .video]
        for ext in AppConfig.supportedVideoExtensions {
            if let ut = UTType(filenameExtension: ext) {
                contentTypes.append(ut)
            }
        }
        panel.allowedContentTypes = contentTypes

        if let initialPath, !initialPath.isEmpty {
            let dirURL = URL(fileURLWithPath: initialPath).deletingLastPathComponent()
            if FileManager.default.fileExists(atPath: dirURL.path) {
                panel.directoryURL = dirURL
            }
        }

        if let window {
            window.makeKeyAndOrderFront(nil)
        }
        NSApp.activate(ignoringOtherApps: true)
        return panel.runModal() == .OK ? panel.url?.path : nil
    }
}

// MARK: - Custom Window for Esc / Cmd+W / Return Shortcuts

private final class SettingsWindow: NSWindow {
    var onCancelKey: (() -> Void)?
    var onReturnKey: (() -> Void)?

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { // Escape
            onCancelKey?()
            return
        }
        if event.modifierFlags.contains(.command), event.charactersIgnoringModifiers?.lowercased() == "w" {
            onCancelKey?()
            return
        }
        if (event.keyCode == 36 || event.keyCode == 76) && !(firstResponder is DarkButton) {
            onReturnKey?()
            return
        }
        super.keyDown(with: event)
    }
}

// MARK: - Helper Views

private final class FlippedBackgroundView: NSView {
    private let bgColor: NSColor
    override var isFlipped: Bool { true }

    init(color: NSColor) {
        self.bgColor = color
        super.init(frame: .zero)
        wantsLayer = true
        clipsToBounds = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        if bgColor != .clear {
            bgColor.setFill()
            bounds.fill()
        }
    }
}

private final class RoundedSurfaceView: NSView {
    private let fillColor: NSColor
    private let borderColor: NSColor
    private let cornerRadius: CGFloat

    override var isFlipped: Bool { true }

    init(fill: NSColor, border: NSColor, cornerRadius: CGFloat) {
        self.fillColor = fill
        self.borderColor = border
        self.cornerRadius = cornerRadius
        super.init(frame: .zero)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let path = NSBezierPath(
            roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5),
            xRadius: cornerRadius,
            yRadius: cornerRadius
        )
        fillColor.setFill()
        path.fill()
        borderColor.setStroke()
        path.lineWidth = 1.0
        path.stroke()
    }
}

private final class RecessedPathView: NSView {
    private let iconView = NSImageView()
    private let textField = NSTextField(labelWithString: "")

    override var isFlipped: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        if let sym = NSImage(systemSymbolName: "film", accessibilityDescription: nil) {
            iconView.image = sym
            iconView.contentTintColor = ThemeTokens.textMuted
        }
        addSubview(iconView)

        textField.font = ThemeTokens.fontBody
        textField.lineBreakMode = .byTruncatingMiddle
        addSubview(textField)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func setPath(_ path: String, placeholder: String, toolTip: String?) {
        if path.isEmpty {
            textField.stringValue = placeholder
            textField.textColor = ThemeTokens.textMuted
        } else {
            textField.stringValue = path
            textField.textColor = ThemeTokens.textSecondary
        }
        self.toolTip = toolTip
        textField.toolTip = toolTip
    }

    override func layout() {
        super.layout()
        iconView.frame = CGRect(x: 8, y: (bounds.height - 13) / 2, width: 13, height: 13)
        textField.frame = CGRect(x: 26, y: (bounds.height - 16) / 2, width: max(20, bounds.width - 34), height: 16)
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let path = NSBezierPath(
            roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5),
            xRadius: ThemeTokens.radiusSm,
            yRadius: ThemeTokens.radiusSm
        )
        ThemeTokens.recessedBg.setFill()
        path.fill()
        ThemeTokens.borderControl.setStroke()
        path.lineWidth = 1.0
        path.stroke()
    }
}
