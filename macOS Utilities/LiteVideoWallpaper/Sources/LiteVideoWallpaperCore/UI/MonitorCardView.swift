import AppKit

/// Individual connected display card implementing @ui-carbon #16 specification.
/// Height: 68pt, radiusMd 8pt, horizontal padding 14pt.
public final class MonitorCardView: NSView {
    public struct Actions {
        public var onSelect: () -> Void
        public var onToggleEnabled: (Bool) -> Void
        public var onChooseVideo: () -> Void
        public var onFollowDefault: () -> Void
        public var onApplyToAll: () -> Void
    }

    public let displayKey: String
    private let actions: Actions
    private var isSelectedCard = false
    private var isHovered = false
    private var trackingAreaRef: NSTrackingArea?

    public let enableSwitch = DarkToggleSwitch()
    private let indexLabel = NSTextField(labelWithString: "")
    private let nameLabel = NSTextField(labelWithString: "")
    private let primaryBadge = PillBadgeView()
    private let positionBadge = PillBadgeView()
    private let resolutionLabel = NSTextField(labelWithString: "")

    private let statusBadge = PillBadgeView()
    private let blockedIcon = NSImageView()
    private let pathLabel = NSTextField(labelWithString: "")

    private let syncHintLabel = NSTextField(labelWithString: "统一同步控制")
    public let chooseButton = DarkButton(title: "选择视频...", style: .secondary)
    public let followDefaultButton = DarkButton(title: "跟随默认", style: .secondary)
    public let applyAllButton = DarkButton(title: "应用到全部", style: .secondary)

    public override var isFlipped: Bool { true }

    public init(display: DisplayInfo, actions: Actions) {
        self.displayKey = display.stableKey
        self.actions = actions
        super.init(frame: NSRect(x: 0, y: 0, width: 760, height: 68))
        wantsLayer = true
        setupSubviews()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private func setupSubviews() {
        enableSwitch.onToggle = { [weak self] isOn in
            self?.actions.onToggleEnabled(isOn)
        }
        addSubview(enableSwitch)

        indexLabel.font = ThemeTokens.fontCardIndex
        indexLabel.textColor = ThemeTokens.textPrimary
        addSubview(indexLabel)

        nameLabel.font = ThemeTokens.fontCardTitle
        nameLabel.textColor = ThemeTokens.textPrimary
        nameLabel.lineBreakMode = .byTruncatingTail
        addSubview(nameLabel)

        primaryBadge.configure(text: "主屏", bg: ThemeTokens.badgePrimaryBg, fg: ThemeTokens.badgePrimaryFg)
        addSubview(primaryBadge)
        addSubview(positionBadge)

        resolutionLabel.font = ThemeTokens.fontMetricMono
        resolutionLabel.textColor = ThemeTokens.textSecondary
        addSubview(resolutionLabel)

        addSubview(statusBadge)

        if let sym = NSImage(systemSymbolName: "exclamationmark.circle", accessibilityDescription: nil) {
            blockedIcon.image = sym
            blockedIcon.contentTintColor = ThemeTokens.warningFg
        }
        blockedIcon.isHidden = true
        addSubview(blockedIcon)

        pathLabel.font = ThemeTokens.fontCaption
        pathLabel.textColor = ThemeTokens.textSecondary
        pathLabel.lineBreakMode = .byTruncatingMiddle
        addSubview(pathLabel)

        syncHintLabel.font = ThemeTokens.fontCaption
        syncHintLabel.textColor = ThemeTokens.textMuted
        syncHintLabel.alignment = .right
        addSubview(syncHintLabel)

        chooseButton.onClick = { [weak self] in self?.actions.onChooseVideo() }
        followDefaultButton.onClick = { [weak self] in self?.actions.onFollowDefault() }
        applyAllButton.onClick = { [weak self] in self?.actions.onApplyToAll() }
        addSubview(chooseButton)
        addSubview(followDefaultButton)
        addSubview(applyAllButton)
    }

    public func configure(display: DisplayInfo, config: AppConfig, isSelected: Bool) {
        self.isSelectedCard = isSelected

        let entry = config.monitors[display.stableKey] ?? MonitorConfigEntry(enabled: true, videoPath: "")
        let isEffectivelyEnabled = config.isMonitorEffectivelyEnabled(display)
        let blockedByPrimary = config.primaryOnly && !display.isPrimary

        enableSwitch.isOn = isEffectivelyEnabled

        indexLabel.stringValue = "#\(display.displayNumber)"
        indexLabel.textColor = isSelected ? ThemeTokens.accentCyan : ThemeTokens.textPrimary

        nameLabel.stringValue = display.friendlyName
        primaryBadge.isHidden = !display.isPrimary

        let showPositionBadge = !display.positionTag.isEmpty && (!display.isPrimary || display.positionTag != "主屏")
        positionBadge.isHidden = !showPositionBadge
        if showPositionBadge {
            positionBadge.configure(
                text: display.positionTag,
                bg: ThemeTokens.badgeFollowDefaultBg,
                fg: ThemeTokens.badgeFollowDefaultFg
            )
        }

        resolutionLabel.stringValue = display.resolutionText

        let effectivePath = config.effectiveVideoPath(for: display.stableKey)
        let hasCustomVideo = !entry.videoPath.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty

        if blockedByPrimary {
            statusBadge.isHidden = true
            blockedIcon.isHidden = false
            pathLabel.stringValue = "受「仅主显示器播放」限制，副屏壁纸暂不生效"
            pathLabel.textColor = ThemeTokens.warningFg
            pathLabel.toolTip = pathLabel.stringValue
        } else if !isEffectivelyEnabled {
            statusBadge.isHidden = true
            blockedIcon.isHidden = true
            pathLabel.stringValue = "动态壁纸已关闭（还原系统静态壁纸）"
            pathLabel.textColor = ThemeTokens.textMuted
            pathLabel.toolTip = nil
        } else {
            statusBadge.isHidden = false
            blockedIcon.isHidden = true
            if config.mode == .sync {
                statusBadge.configure(kind: .sync)
            } else if hasCustomVideo {
                statusBadge.configure(kind: .independent)
            } else {
                statusBadge.configure(kind: .followDefault)
            }

            if effectivePath.isEmpty {
                pathLabel.stringValue = "未指定视频"
                pathLabel.textColor = ThemeTokens.textMuted
                pathLabel.toolTip = nil
            } else {
                pathLabel.stringValue = effectivePath
                pathLabel.textColor = ThemeTokens.textSecondary
                pathLabel.toolTip = effectivePath
            }
        }

        let isIndependent = (config.mode == .independent)
        syncHintLabel.isHidden = isIndependent
        chooseButton.isHidden = !isIndependent
        followDefaultButton.isHidden = !isIndependent
        applyAllButton.isHidden = !isIndependent

        if isIndependent {
            followDefaultButton.isEnabled = hasCustomVideo
            applyAllButton.isEnabled = !effectivePath.isEmpty
        }

        needsLayout = true
        needsDisplay = true
    }

    public override func layout() {
        super.layout()
        let w = bounds.width
        let h = bounds.height

        enableSwitch.frame = CGRect(x: 14, y: (h - 20) / 2, width: 36, height: 20)

        let rightControlsWidth: CGFloat = syncHintLabel.isHidden ? (84 + 6 + 74 + 6 + 86) : 108
        let contentX = enableSwitch.frame.maxX + 12
        let contentMaxX = max(contentX + 120, w - 14 - rightControlsWidth - 12)

        // Row 1: #N + name + [主屏] + [position] + resolution
        var x = contentX
        let row1Y: CGFloat = 12
        indexLabel.sizeToFit()
        indexLabel.frame = CGRect(x: x, y: row1Y, width: indexLabel.frame.width, height: 18)
        x = indexLabel.frame.maxX + 6

        resolutionLabel.sizeToFit()
        let resW = resolutionLabel.frame.width
        let primaryW: CGFloat = primaryBadge.isHidden ? 0 : (primaryBadge.intrinsicContentSize.width + 6)
        let posW: CGFloat = positionBadge.isHidden ? 0 : (positionBadge.intrinsicContentSize.width + 6)
        let trailingW = primaryW + posW + resW + 8

        nameLabel.sizeToFit()
        let maxNameW = max(50, contentMaxX - x - trailingW)
        let actualNameW = min(nameLabel.frame.width, maxNameW)
        nameLabel.frame = CGRect(x: x, y: row1Y, width: actualNameW, height: 18)
        x = nameLabel.frame.maxX + 6

        if !primaryBadge.isHidden {
            let sz = primaryBadge.intrinsicContentSize
            primaryBadge.frame = CGRect(x: x, y: row1Y, width: sz.width, height: sz.height)
            x = primaryBadge.frame.maxX + 6
        }
        if !positionBadge.isHidden {
            let sz = positionBadge.intrinsicContentSize
            positionBadge.frame = CGRect(x: x, y: row1Y, width: sz.width, height: sz.height)
            x = positionBadge.frame.maxX + 6
        }
        resolutionLabel.frame = CGRect(x: x + 2, y: row1Y + 2, width: resW, height: 15)

        // Row 2: badge or blocked icon + path
        var row2X = contentX
        let row2Y: CGFloat = 38
        if !statusBadge.isHidden {
            let sz = statusBadge.intrinsicContentSize
            statusBadge.frame = CGRect(x: row2X, y: row2Y, width: sz.width, height: sz.height)
            row2X = statusBadge.frame.maxX + 6
        } else if !blockedIcon.isHidden {
            blockedIcon.frame = CGRect(x: row2X, y: row2Y + 1, width: 14, height: 14)
            row2X = blockedIcon.frame.maxX + 5
        }
        pathLabel.frame = CGRect(x: row2X, y: row2Y + 1, width: max(60, contentMaxX - row2X), height: 16)

        // Right controls
        if !syncHintLabel.isHidden {
            syncHintLabel.frame = CGRect(x: w - 14 - 108, y: (h - 16) / 2, width: 108, height: 16)
        } else {
            let btnY = (h - 28) / 2
            var cursor = w - 14
            cursor -= 86
            applyAllButton.frame = CGRect(x: cursor, y: btnY, width: 86, height: 28)
            cursor -= (6 + 74)
            followDefaultButton.frame = CGRect(x: cursor, y: btnY, width: 74, height: 28)
            cursor -= (6 + 84)
            chooseButton.frame = CGRect(x: cursor, y: btnY, width: 84, height: 28)
        }
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef {
            removeTrackingArea(existing)
        }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingAreaRef = area
    }

    public override func mouseEntered(with event: NSEvent) {
        isHovered = true
        needsDisplay = true
    }

    public override func mouseExited(with event: NSEvent) {
        isHovered = false
        needsDisplay = true
    }

    public override func mouseDown(with event: NSEvent) {
        actions.onSelect()
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
        let path = NSBezierPath(
            roundedRect: rect,
            xRadius: ThemeTokens.radiusMd,
            yRadius: ThemeTokens.radiusMd
        )

        let bg: NSColor
        let border: NSColor
        if isSelectedCard {
            bg = ThemeTokens.selectedRowBg
            border = ThemeTokens.borderSelectedCard
        } else if isHovered {
            bg = ThemeTokens.surfaceHoverBg
            border = ThemeTokens.borderHover
        } else {
            bg = ThemeTokens.surfaceBg
            border = ThemeTokens.borderSubtle
        }

        bg.setFill()
        path.fill()
        border.setStroke()
        path.lineWidth = 1.0
        path.stroke()

        // Selected left 3pt x 52pt rounded cyan bar
        if isSelectedCard {
            let barH: CGFloat = min(52, max(0, bounds.height - 16))
            let accentRect = CGRect(x: 1, y: (bounds.height - barH) / 2, width: 3, height: barH)
            let accentPath = NSBezierPath(roundedRect: accentRect, xRadius: 1.5, yRadius: 1.5)
            ThemeTokens.accentCyan.setFill()
            accentPath.fill()
        }
    }
}

// MARK: - PillBadgeView

public final class PillBadgeView: NSView {
    private var text: String = ""
    private var symbolName: String?
    private var bgColor: NSColor = ThemeTokens.badgeFollowDefaultBg
    private var fgColor: NSColor = ThemeTokens.badgeFollowDefaultFg
    private var useMonoFont: Bool = false

    public override var isFlipped: Bool { true }

    public func configure(kind: MonitorStatusBadgeKind) {
        configure(text: kind.title, bg: kind.backgroundColor, fg: kind.foregroundColor, symbolName: nil, mono: false)
    }

    public func configure(
        text: String,
        bg: NSColor,
        fg: NSColor,
        symbolName: String? = nil,
        mono: Bool = false
    ) {
        self.text = text
        self.bgColor = bg
        self.fgColor = fg
        self.symbolName = symbolName
        self.useMonoFont = mono
        invalidateIntrinsicContentSize()
        needsDisplay = true
    }

    private var badgeFont: NSFont {
        useMonoFont
            ? NSFont.monospacedDigitSystemFont(ofSize: 10.5, weight: .semibold)
            : ThemeTokens.fontBadge
    }

    public override var intrinsicContentSize: NSSize {
        let size = (text as NSString).size(withAttributes: [.font: badgeFont])
        let iconExtra: CGFloat = symbolName != nil ? 14 : 0
        return NSSize(width: ceil(size.width) + 12 + iconExtra, height: 18)
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let path = NSBezierPath(
            roundedRect: bounds,
            xRadius: ThemeTokens.radiusXs,
            yRadius: ThemeTokens.radiusXs
        )
        bgColor.setFill()
        path.fill()

        let attrs: [NSAttributedString.Key: Any] = [
            .font: badgeFont,
            .foregroundColor: fgColor
        ]
        let textSize = (text as NSString).size(withAttributes: attrs)

        var x: CGFloat = 6
        if let symbolName, let sym = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 9.5, weight: .semibold)
            let configured = sym.withSymbolConfiguration(cfg) ?? sym
            let copy = configured.copy() as? NSImage ?? configured
            copy.lockFocus()
            fgColor.set()
            NSRect(origin: .zero, size: copy.size).fill(using: .sourceAtop)
            copy.unlockFocus()
            copy.isTemplate = false
            copy.draw(in: CGRect(x: x, y: (bounds.height - 10) / 2, width: 10, height: 10))
            x += 14
        } else {
            x = (bounds.width - textSize.width) / 2
        }

        (text as NSString).draw(
            at: NSPoint(x: x, y: (bounds.height - textSize.height) / 2),
            withAttributes: attrs
        )
    }
}
