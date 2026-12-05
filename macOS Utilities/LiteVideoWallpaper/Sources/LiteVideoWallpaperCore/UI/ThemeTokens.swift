import AppKit

// MARK: - NSColor sRGB Hex Helper

public extension NSColor {
    static func srgb(_ hex: UInt32, alpha: CGFloat = 1.0) -> NSColor {
        let r = CGFloat((hex >> 16) & 0xFF) / 255.0
        let g = CGFloat((hex >> 8) & 0xFF) / 255.0
        let b = CGFloat(hex & 0xFF) / 255.0
        return NSColor(srgbRed: r, green: g, blue: b, alpha: alpha)
    }
}

// MARK: - Design Tokens (@ui-carbon #16)

public enum ThemeTokens {
    // MARK: Surfaces
    public static let windowBg = NSColor.srgb(0x16181D)
    public static let surfaceBg = NSColor.srgb(0x1E2128)
    public static let surfaceElevatedBg = NSColor.srgb(0x252932)
    public static let surfaceHoverBg = NSColor.srgb(0x262B35)
    public static let selectedRowBg = NSColor.srgb(0x1E2A3B)
    public static let recessedBg = NSColor.srgb(0x111318)
    public static let footerBg = NSColor.srgb(0x14161B)

    // MARK: Borders & Accents
    public static let borderSubtle = NSColor.srgb(0x2B303B)
    public static let borderHover = NSColor.srgb(0x383F4D)
    public static let borderControl = NSColor.srgb(0x3B4252)
    public static let borderSelectedCard = NSColor.srgb(0x386FA4)
    public static let accentPrimary = NSColor.srgb(0x0A84FF)
    public static let accentCyan = NSColor.srgb(0x4CC2FF)
    public static let highlightGlow = NSColor.srgb(0x4CC2FF, alpha: 0.22)
    public static let focusRingOuter = NSColor.srgb(0x4CC2FF, alpha: 0.35)

    // MARK: Text
    public static let textPrimary = NSColor.srgb(0xF0F3F6)
    public static let textSecondary = NSColor.srgb(0x9CA3AF)
    public static let textMuted = NSColor.srgb(0x6B7280)
    public static let textDisabled = NSColor.srgb(0x525866)

    // MARK: Topology Tiles
    public static let tileSelectedBg = NSColor.srgb(0x1F3047)
    public static let tileSelectedDisabledBg = NSColor.srgb(0x192434)
    public static let tileSelectedBorder = NSColor.srgb(0x4CC2FF)
    public static let tileEnabledBg = NSColor.srgb(0x252A35)
    public static let tileEnabledBorder = NSColor.srgb(0x485162)
    public static let tileEnabledHoverBg = NSColor.srgb(0x2E3543)
    public static let tileEnabledHoverBorder = NSColor.srgb(0x6E7B91)
    public static let tileDisabledBg = NSColor.srgb(0x181A20)
    public static let tileDisabledBorder = NSColor.srgb(0x2E323C)
    public static let tileDisabledHoverBg = NSColor.srgb(0x1E2129)
    public static let tileDisabledHoverBorder = NSColor.srgb(0x434957)

    // MARK: Status Dots, Badges & Banner
    public static let statusActiveDot = NSColor.srgb(0x3FB950)
    public static let statusDisabledDot = NSColor.srgb(0x6E7681)

    public static let badgePrimaryBg = NSColor.srgb(0x0A66C2)
    public static let badgePrimaryFg = NSColor.white

    public static let badgeSyncBg = NSColor.srgb(0x16324F)
    public static let badgeSyncFg = NSColor.srgb(0x6CB6FF)

    public static let badgeIndependentBg = NSColor.srgb(0x2B2142)
    public static let badgeIndependentFg = NSColor.srgb(0xD2A8FF)

    public static let badgeFollowDefaultBg = NSColor.srgb(0x252932)
    public static let badgeFollowDefaultFg = NSColor.srgb(0x9CA3AF)

    public static let badgeDisabledBg = NSColor.srgb(0x22252C)
    public static let badgeDisabledFg = NSColor.srgb(0x6E7681)

    public static let badgePrerollBg = NSColor.srgb(0x14332B)
    public static let badgePrerollFg = NSColor.srgb(0x56D364)

    public static let warningBg = NSColor.srgb(0x332715)
    public static let warningBorder = NSColor.srgb(0x7A581B)
    public static let warningFg = NSColor.srgb(0xF2CC60)

    // MARK: Buttons 5-State Palette
    public static let primaryNormalBg = NSColor.srgb(0x0A84FF)
    public static let primaryHoverBg = NSColor.srgb(0x2492FF)
    public static let primaryPressedBg = NSColor.srgb(0x006CD6)
    public static let primaryDisabledBg = NSColor.srgb(0x1D2026)

    public static let secondaryNormalBg = NSColor.srgb(0x2A2E38)
    public static let secondaryNormalBorder = NSColor.srgb(0x3B4252)
    public static let secondaryHoverBg = NSColor.srgb(0x343946)
    public static let secondaryHoverBorder = NSColor.srgb(0x4E5768)
    public static let secondaryPressedBg = NSColor.srgb(0x1E2128)
    public static let secondaryPressedBorder = NSColor.srgb(0x323846)
    public static let secondaryDisabledBg = NSColor.srgb(0x1B1E24)
    public static let secondaryDisabledBorder = NSColor.srgb(0x262A33)

    public static let warningBtnNormalBg = NSColor.srgb(0x4A371C)
    public static let warningBtnHoverBg = NSColor.srgb(0x5C4523)
    public static let warningBtnPressedBg = NSColor.srgb(0x3A2B15)
    public static let warningBtnBorder = NSColor.srgb(0x8C6622)
    public static let warningBtnText = NSColor.srgb(0xF7D97E)

    public static let ghostHoverBg = NSColor.srgb(0x4CC2FF, alpha: 0.10)
    public static let ghostPressedBg = NSColor.srgb(0x4CC2FF, alpha: 0.18)
    public static let ghostHoverText = NSColor.srgb(0x79D0FF)
    public static let ghostPressedText = NSColor.srgb(0x2EA8E6)

    public static let segmentActiveBorder = NSColor.srgb(0x3E4656)
    public static let presetActiveBg = NSColor.srgb(0x1A3654)
    public static let presetActiveBorder = NSColor.srgb(0x386FA4)
    public static let presetActiveText = NSColor.srgb(0x79D0FF)

    public static let switchOffBg = NSColor.srgb(0x323744)
    public static let switchOffBorder = NSColor.srgb(0x454C5C)

    // MARK: Typography (SF Pro + PingFang SC via System Fonts)
    public static let fontCanvasIndex = NSFont.monospacedDigitSystemFont(ofSize: 18, weight: .bold)
    public static let fontSectionTitle = NSFont.systemFont(ofSize: 13, weight: .semibold)
    public static let fontCardTitle = NSFont.systemFont(ofSize: 13, weight: .medium)
    public static let fontCardIndex = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
    public static let fontBody = NSFont.systemFont(ofSize: 12, weight: .regular)
    public static let fontBodyMedium = NSFont.systemFont(ofSize: 12, weight: .medium)
    public static let fontCaption = NSFont.systemFont(ofSize: 11, weight: .regular)
    public static let fontBadge = NSFont.systemFont(ofSize: 10.5, weight: .semibold)
    public static let fontMetricMono = NSFont.monospacedDigitSystemFont(ofSize: 11, weight: .regular)

    // MARK: Layout & Corner Radius Metrics
    public static let windowWidth: CGFloat = 840
    public static let windowHeight: CGFloat = 720
    public static let minWindowWidth: CGFloat = 760
    public static let minWindowHeight: CGFloat = 640

    public static let paddingX: CGFloat = 18
    public static let paddingTop: CGFloat = 14
    public static let sectionGap: CGFloat = 10
    public static let footerHeight: CGFloat = 52

    public static let radiusLg: CGFloat = 10
    public static let radiusMd: CGFloat = 8
    public static let radiusTile: CGFloat = 7
    public static let radiusSm: CGFloat = 6
    public static let radiusSlider: CGFloat = 5
    public static let radiusXs: CGFloat = 4

    /// Draws the unified dual-layer cyan focus ring strictly inside view bounds so layer backing never clips it.
    public static func drawFocusRing(in rect: CGRect, cornerRadius: CGFloat) {
        let glowRect = rect.insetBy(dx: 1.5, dy: 1.5)
        let glowRadius = max(2, cornerRadius - 1.5)
        let glowPath = NSBezierPath(roundedRect: glowRect, xRadius: glowRadius, yRadius: glowRadius)
        focusRingOuter.setStroke()
        glowPath.lineWidth = 3.0
        glowPath.stroke()

        let innerRect = rect.insetBy(dx: 0.25, dy: 0.25)
        let innerPath = NSBezierPath(roundedRect: innerRect, xRadius: cornerRadius, yRadius: cornerRadius)
        accentCyan.setStroke()
        innerPath.lineWidth = 1.5
        innerPath.stroke()
    }
}

// MARK: - Badge Kind

public enum MonitorStatusBadgeKind {
    case sync
    case independent
    case followDefault
    case disabled
    case blockedByPrimaryOnly

    public var title: String {
        switch self {
        case .sync: return "同步"
        case .independent: return "独立"
        case .followDefault: return "跟随默认"
        case .disabled, .blockedByPrimaryOnly: return "已停用"
        }
    }

    public var backgroundColor: NSColor {
        switch self {
        case .sync: return ThemeTokens.badgeSyncBg
        case .independent: return ThemeTokens.badgeIndependentBg
        case .followDefault: return ThemeTokens.badgeFollowDefaultBg
        case .disabled, .blockedByPrimaryOnly: return ThemeTokens.badgeDisabledBg
        }
    }

    public var foregroundColor: NSColor {
        switch self {
        case .sync: return ThemeTokens.badgeSyncFg
        case .independent: return ThemeTokens.badgeIndependentFg
        case .followDefault: return ThemeTokens.badgeFollowDefaultFg
        case .disabled, .blockedByPrimaryOnly: return ThemeTokens.badgeDisabledFg
        }
    }
}

// MARK: - Custom Styled Button (5-State Matrix + Focus Ring)

public final class DarkButton: NSView {
    public enum Style {
        case primary
        case secondary
        case warning
        case ghost
    }

    public var title: String {
        didSet { needsDisplay = true }
    }
    public var symbolName: String? {
        didSet { needsDisplay = true }
    }
    public var style: Style {
        didSet { needsDisplay = true }
    }
    public var isEnabled: Bool = true {
        didSet { needsDisplay = true }
    }
    public var onClick: (() -> Void)?

    private var isHovered = false
    private var isPressed = false
    private var trackingAreaRef: NSTrackingArea?

    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { isEnabled }

    public init(title: String, style: Style = .secondary, symbolName: String? = nil, onClick: (() -> Void)? = nil) {
        self.title = title
        self.style = style
        self.symbolName = symbolName
        self.onClick = onClick
        super.init(frame: .zero)
        wantsLayer = true
        focusRingType = .none
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef { removeTrackingArea(existing) }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingAreaRef = area
    }

    public override func becomeFirstResponder() -> Bool {
        needsDisplay = true
        return isEnabled
    }

    public override func resignFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func mouseEntered(with event: NSEvent) {
        isHovered = true
        needsDisplay = true
    }

    public override func mouseExited(with event: NSEvent) {
        isHovered = false
        isPressed = false
        needsDisplay = true
    }

    public override func mouseDown(with event: NSEvent) {
        guard isEnabled else { return }
        isPressed = true
        needsDisplay = true
    }

    public override func mouseUp(with event: NSEvent) {
        guard isEnabled else { return }
        let wasPressed = isPressed
        isPressed = false
        needsDisplay = true
        let pt = convert(event.locationInWindow, from: nil)
        if wasPressed && bounds.contains(pt) {
            onClick?()
        }
    }

    public override func keyDown(with event: NSEvent) {
        guard isEnabled else {
            super.keyDown(with: event)
            return
        }
        if event.keyCode == 49 || event.keyCode == 36 || event.keyCode == 76 { // Space / Return / Enter
            onClick?()
        } else {
            super.keyDown(with: event)
        }
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let rect = bounds.insetBy(dx: 0.5, dy: 0.5)
        let radius = ThemeTokens.radiusSm
        let path = NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)

        let bg: NSColor
        let border: NSColor?
        let fg: NSColor

        switch style {
        case .primary:
            border = nil
            if !isEnabled {
                bg = ThemeTokens.primaryDisabledBg
                fg = ThemeTokens.textDisabled
            } else if isPressed {
                bg = ThemeTokens.primaryPressedBg
                fg = .white
            } else if isHovered {
                bg = ThemeTokens.primaryHoverBg
                fg = .white
            } else {
                bg = ThemeTokens.primaryNormalBg
                fg = .white
            }
        case .secondary:
            if !isEnabled {
                bg = ThemeTokens.secondaryDisabledBg
                border = ThemeTokens.secondaryDisabledBorder
                fg = ThemeTokens.textDisabled
            } else if isPressed {
                bg = ThemeTokens.secondaryPressedBg
                border = ThemeTokens.secondaryPressedBorder
                fg = ThemeTokens.textPrimary
            } else if isHovered {
                bg = ThemeTokens.secondaryHoverBg
                border = ThemeTokens.secondaryHoverBorder
                fg = ThemeTokens.textPrimary
            } else {
                bg = ThemeTokens.secondaryNormalBg
                border = ThemeTokens.secondaryNormalBorder
                fg = ThemeTokens.textPrimary
            }
        case .warning:
            if !isEnabled {
                bg = ThemeTokens.secondaryDisabledBg
                border = ThemeTokens.secondaryDisabledBorder
                fg = ThemeTokens.textDisabled
            } else if isPressed {
                bg = ThemeTokens.warningBtnPressedBg
                border = ThemeTokens.warningBtnBorder
                fg = ThemeTokens.warningBtnText
            } else if isHovered {
                bg = ThemeTokens.warningBtnHoverBg
                border = ThemeTokens.warningBtnBorder
                fg = ThemeTokens.warningBtnText
            } else {
                bg = ThemeTokens.warningBtnNormalBg
                border = ThemeTokens.warningBtnBorder
                fg = ThemeTokens.warningBtnText
            }
        case .ghost:
            border = nil
            if !isEnabled {
                bg = .clear
                fg = ThemeTokens.textDisabled
            } else if isPressed {
                bg = ThemeTokens.ghostPressedBg
                fg = ThemeTokens.ghostPressedText
            } else if isHovered {
                bg = ThemeTokens.ghostHoverBg
                fg = ThemeTokens.ghostHoverText
            } else {
                bg = .clear
                fg = ThemeTokens.accentCyan
            }
        }

        if bg != .clear {
            bg.setFill()
            path.fill()
        }
        if let border {
            border.setStroke()
            path.lineWidth = 1.0
            path.stroke()
        }

        let font = (style == .ghost) ? ThemeTokens.fontCaption : ThemeTokens.fontBodyMedium
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: fg
        ]
        let textSize = (title as NSString).size(withAttributes: attrs)

        var iconImage: NSImage?
        if let symbolName, let raw = NSImage(systemSymbolName: symbolName, accessibilityDescription: title) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 11.5, weight: .medium)
            iconImage = raw.withSymbolConfiguration(cfg) ?? raw
        }

        let iconW: CGFloat = iconImage != nil ? 13 : 0
        let gap: CGFloat = iconImage != nil ? 5 : 0
        let totalW = iconW + gap + textSize.width
        let startX = (bounds.width - totalW) / 2

        if let iconImage {
            let tinted = tintImage(iconImage, color: fg)
            let iconRect = CGRect(x: startX, y: (bounds.height - 13) / 2, width: 13, height: 13)
            tinted.draw(in: iconRect)
        }

        let textOrigin = NSPoint(x: startX + iconW + gap, y: (bounds.height - textSize.height) / 2)
        (title as NSString).draw(at: textOrigin, withAttributes: attrs)

        if window?.firstResponder === self && isEnabled {
            ThemeTokens.drawFocusRing(in: rect, cornerRadius: radius)
        }
    }

    private func tintImage(_ image: NSImage, color: NSColor) -> NSImage {
        let copy = image.copy() as? NSImage ?? image
        copy.lockFocus()
        color.set()
        NSRect(origin: .zero, size: copy.size).fill(using: .sourceAtop)
        copy.unlockFocus()
        copy.isTemplate = false
        return copy
    }
}

// MARK: - Dark Toggle Switch (36 x 20 pt)

public final class DarkToggleSwitch: NSView {
    public var isOn: Bool = true {
        didSet { needsDisplay = true }
    }
    public var onToggle: ((Bool) -> Void)?

    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { true }

    public override init(frame frameRect: NSRect) {
        super.init(frame: NSRect(x: frameRect.origin.x, y: frameRect.origin.y, width: 36, height: 20))
        wantsLayer = true
        focusRingType = .none
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public override func becomeFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func resignFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func mouseUp(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if bounds.contains(pt) {
            isOn.toggle()
            onToggle?(isOn)
        }
    }

    public override func keyDown(with event: NSEvent) {
        if event.keyCode == 49 || event.keyCode == 36 || event.keyCode == 76 {
            isOn.toggle()
            onToggle?(isOn)
        } else {
            super.keyDown(with: event)
        }
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let trackRect = CGRect(x: 0.5, y: 0.5, width: 35, height: 19)
        let radius = trackRect.height / 2
        let trackPath = NSBezierPath(roundedRect: trackRect, xRadius: radius, yRadius: radius)

        if isOn {
            ThemeTokens.accentPrimary.setFill()
            trackPath.fill()
        } else {
            ThemeTokens.switchOffBg.setFill()
            trackPath.fill()
            ThemeTokens.switchOffBorder.setStroke()
            trackPath.lineWidth = 1.0
            trackPath.stroke()
        }

        let knobSize: CGFloat = 16
        let knobX: CGFloat = isOn ? (bounds.width - knobSize - 2) : 2
        let knobRect = CGRect(x: knobX, y: (bounds.height - knobSize) / 2, width: knobSize, height: knobSize)
        NSColor.white.setFill()
        NSBezierPath(ovalIn: knobRect).fill()

        if window?.firstResponder === self {
            ThemeTokens.drawFocusRing(in: trackRect, cornerRadius: radius)
        }
    }
}

// MARK: - Dark CheckBox (16 x 16 pt box + label)

public final class DarkCheckBox: NSView {
    public var title: String {
        didSet { needsDisplay = true }
    }
    public var isChecked: Bool = false {
        didSet { needsDisplay = true }
    }
    public var onToggle: ((Bool) -> Void)?

    private var isHovered = false
    private var trackingAreaRef: NSTrackingArea?

    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { true }

    public init(title: String, onToggle: ((Bool) -> Void)? = nil) {
        self.title = title
        self.onToggle = onToggle
        super.init(frame: .zero)
        wantsLayer = true
        focusRingType = .none
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public override var intrinsicContentSize: NSSize {
        let textSize = (title as NSString).size(withAttributes: [.font: ThemeTokens.fontBody])
        return NSSize(width: 16 + 8 + ceil(textSize.width) + 4, height: 22)
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef { removeTrackingArea(existing) }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingAreaRef = area
    }

    public override func becomeFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func resignFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func mouseEntered(with event: NSEvent) {
        isHovered = true
        needsDisplay = true
    }

    public override func mouseExited(with event: NSEvent) {
        isHovered = false
        needsDisplay = true
    }

    public override func mouseUp(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        if bounds.contains(pt) {
            isChecked.toggle()
            onToggle?(isChecked)
        }
    }

    public override func keyDown(with event: NSEvent) {
        if event.keyCode == 49 || event.keyCode == 36 || event.keyCode == 76 {
            isChecked.toggle()
            onToggle?(isChecked)
        } else {
            super.keyDown(with: event)
        }
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let boxRect = CGRect(x: 1, y: (bounds.height - 16) / 2, width: 16, height: 16)
        let boxPath = NSBezierPath(roundedRect: boxRect, xRadius: ThemeTokens.radiusXs, yRadius: ThemeTokens.radiusXs)

        if isChecked {
            ThemeTokens.accentPrimary.setFill()
            boxPath.fill()

            let check = NSBezierPath()
            check.move(to: NSPoint(x: boxRect.minX + 3.8, y: boxRect.minY + 8.3))
            check.line(to: NSPoint(x: boxRect.minX + 6.8, y: boxRect.minY + 11.4))
            check.line(to: NSPoint(x: boxRect.minX + 12.4, y: boxRect.minY + 4.8))
            NSColor.white.setStroke()
            check.lineWidth = 1.8
            check.lineCapStyle = .round
            check.lineJoinStyle = .round
            check.stroke()
        } else {
            ThemeTokens.recessedBg.setFill()
            boxPath.fill()
            (isHovered ? ThemeTokens.borderHover : ThemeTokens.borderControl).setStroke()
            boxPath.lineWidth = 1.0
            boxPath.stroke()
        }

        let attrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontBody,
            .foregroundColor: ThemeTokens.textPrimary
        ]
        let textSize = (title as NSString).size(withAttributes: attrs)
        (title as NSString).draw(
            at: NSPoint(x: boxRect.maxX + 8, y: (bounds.height - textSize.height) / 2),
            withAttributes: attrs
        )

        if window?.firstResponder === self {
            ThemeTokens.drawFocusRing(in: boxRect, cornerRadius: ThemeTokens.radiusXs)
        }
    }
}

// MARK: - Dark Segmented Control (Mode Switch & Crossfade Presets)

public final class DarkSegmentedControl: NSView {
    public enum HighlightStyle {
        case standard
        case presetAccent
    }

    public var segments: [String] {
        didSet { needsDisplay = true }
    }
    public var selectedIndex: Int = 0 {
        didSet { needsDisplay = true }
    }
    public var highlightStyle: HighlightStyle
    public var onSelect: ((Int) -> Void)?

    private var hoveredIndex: Int?
    private var trackingAreaRef: NSTrackingArea?

    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { true }

    public init(segments: [String], highlightStyle: HighlightStyle = .standard, onSelect: ((Int) -> Void)? = nil) {
        self.segments = segments
        self.highlightStyle = highlightStyle
        self.onSelect = onSelect
        super.init(frame: .zero)
        wantsLayer = true
        focusRingType = .none
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef { removeTrackingArea(existing) }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingAreaRef = area
    }

    public override func becomeFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    public override func resignFirstResponder() -> Bool {
        needsDisplay = true
        return true
    }

    private func segmentIndex(at point: CGPoint) -> Int? {
        guard !segments.isEmpty, bounds.contains(point) else { return nil }
        let segW = bounds.width / CGFloat(segments.count)
        let idx = Int(point.x / segW)
        return max(0, min(segments.count - 1, idx))
    }

    public override func mouseMoved(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let idx = segmentIndex(at: pt)
        if idx != hoveredIndex {
            hoveredIndex = idx
            needsDisplay = true
        }
    }

    public override func mouseExited(with event: NSEvent) {
        hoveredIndex = nil
        needsDisplay = true
    }

    public override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let pt = convert(event.locationInWindow, from: nil)
        if let idx = segmentIndex(at: pt) {
            selectedIndex = idx
            onSelect?(idx)
        }
    }

    public override func keyDown(with event: NSEvent) {
        guard !segments.isEmpty else {
            super.keyDown(with: event)
            return
        }
        switch event.keyCode {
        case 123: // Left
            let next = max(0, (selectedIndex < 0 ? 0 : selectedIndex - 1))
            selectedIndex = next
            onSelect?(next)
        case 124: // Right
            let next = min(segments.count - 1, selectedIndex + 1)
            selectedIndex = next
            onSelect?(next)
        case 49, 36, 76: // Space / Return
            let next = (selectedIndex + 1) % segments.count
            selectedIndex = next
            onSelect?(next)
        default:
            super.keyDown(with: event)
        }
    }

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let outerRect = bounds.insetBy(dx: 0.5, dy: 0.5)
        let outerPath = NSBezierPath(roundedRect: outerRect, xRadius: ThemeTokens.radiusSm, yRadius: ThemeTokens.radiusSm)
        ThemeTokens.recessedBg.setFill()
        outerPath.fill()
        ThemeTokens.borderSubtle.setStroke()
        outerPath.lineWidth = 1.0
        outerPath.stroke()

        guard !segments.isEmpty else { return }
        let inset: CGFloat = 2.0
        let segW = (bounds.width - inset * 2) / CGFloat(segments.count)
        let segH = bounds.height - inset * 2

        for (index, title) in segments.enumerated() {
            let segRect = CGRect(x: inset + CGFloat(index) * segW, y: inset, width: segW, height: segH)
            let isSelected = (index == selectedIndex)
            let isHovered = (index == hoveredIndex)

            if isSelected {
                let pillPath = NSBezierPath(
                    roundedRect: segRect.insetBy(dx: 0.5, dy: 0.5),
                    xRadius: ThemeTokens.radiusSlider,
                    yRadius: ThemeTokens.radiusSlider
                )
                switch highlightStyle {
                case .standard:
                    ThemeTokens.surfaceElevatedBg.setFill()
                    pillPath.fill()
                    ThemeTokens.segmentActiveBorder.setStroke()
                    pillPath.lineWidth = 1.0
                    pillPath.stroke()
                case .presetAccent:
                    ThemeTokens.presetActiveBg.setFill()
                    pillPath.fill()
                    ThemeTokens.presetActiveBorder.setStroke()
                    pillPath.lineWidth = 1.0
                    pillPath.stroke()
                }
            }

            let fg: NSColor
            if isSelected {
                fg = (highlightStyle == .presetAccent) ? ThemeTokens.presetActiveText : ThemeTokens.textPrimary
            } else if isHovered {
                fg = ThemeTokens.textPrimary
            } else {
                fg = ThemeTokens.textSecondary
            }

            let font = (highlightStyle == .presetAccent)
                ? NSFont.monospacedDigitSystemFont(ofSize: 11, weight: isSelected ? .semibold : .regular)
                : (isSelected ? ThemeTokens.fontBodyMedium : ThemeTokens.fontBody)

            let attrs: [NSAttributedString.Key: Any] = [
                .font: font,
                .foregroundColor: fg
            ]
            let size = (title as NSString).size(withAttributes: attrs)
            (title as NSString).draw(
                at: NSPoint(x: segRect.midX - size.width / 2, y: segRect.midY - size.height / 2),
                withAttributes: attrs
            )
        }

        if window?.firstResponder === self {
            ThemeTokens.drawFocusRing(in: outerRect, cornerRadius: ThemeTokens.radiusSm)
        }
    }
}
