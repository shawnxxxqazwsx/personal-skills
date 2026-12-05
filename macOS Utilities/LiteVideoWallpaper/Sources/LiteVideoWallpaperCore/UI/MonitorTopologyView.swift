import AppKit

/// Interactive multi-monitor physical topology preview canvas implementing @ui-carbon #16 spec.
/// Total height: 188pt (26pt header + 6pt gap + 156pt recessed viewport).
public final class MonitorTopologyView: NSView {
    public struct DisplayPresentation {
        public let display: DisplayInfo
        public let isEffectivelyEnabled: Bool
        public let badgeKind: MonitorStatusBadgeKind
        public let effectiveVideoPath: String
        public let effectiveVideoName: String
    }

    public var onSelectDisplay: ((String) -> Void)?
    public var onToggleDisplayEnabled: ((String) -> Void)?

    private var presentations: [DisplayPresentation] = []
    private var selectedKey: String?
    private var hoveredKey: String?
    private var tileRects: [String: CGRect] = [:]
    private var trackingAreaRef: NSTrackingArea?

    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { true }

    public override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        focusRingType = .none
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public func update(displays: [DisplayInfo], config: AppConfig, selectedKey: String?) {
        self.selectedKey = selectedKey
        self.presentations = displays.map { display in
            let effectivelyEnabled = config.isMonitorEffectivelyEnabled(display)
            let entry = config.monitors[display.stableKey]
            let badgeKind: MonitorStatusBadgeKind
            if !effectivelyEnabled {
                badgeKind = (config.primaryOnly && !display.isPrimary) ? .blockedByPrimaryOnly : .disabled
            } else if config.mode == .sync {
                badgeKind = .sync
            } else if let custom = entry?.videoPath, !custom.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                badgeKind = .independent
            } else {
                badgeKind = .followDefault
            }

            let effectivePath = config.effectiveVideoPath(for: display.stableKey)
            let fileName = effectivePath.isEmpty
                ? "未指定视频"
                : URL(fileURLWithPath: effectivePath).lastPathComponent

            return DisplayPresentation(
                display: display,
                isEffectivelyEnabled: effectivelyEnabled,
                badgeKind: badgeKind,
                effectiveVideoPath: effectivePath,
                effectiveVideoName: fileName
            )
        }
        needsDisplay = true
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef {
            removeTrackingArea(existing)
        }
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

    // MARK: - Mouse & Keyboard Interaction

    public override func mouseMoved(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        let hit = hitTestDisplayKey(at: point)
        if hit != hoveredKey {
            hoveredKey = hit
            if let hit, let item = presentations.first(where: { $0.display.stableKey == hit }) {
                let pathDesc = item.effectiveVideoPath.isEmpty ? "未指定视频" : item.effectiveVideoPath
                toolTip = "#\(item.display.displayNumber) \(item.display.friendlyName) (\(item.display.resolutionText))\n\(pathDesc)"
            } else {
                toolTip = nil
            }
            needsDisplay = true
        }
    }

    public override func mouseExited(with event: NSEvent) {
        if hoveredKey != nil {
            hoveredKey = nil
            toolTip = nil
            needsDisplay = true
        }
    }

    public override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let point = convert(event.locationInWindow, from: nil)
        if let key = hitTestDisplayKey(at: point) {
            selectedKey = key
            needsDisplay = true
            onSelectDisplay?(key)
        }
    }

    public override func keyDown(with event: NSEvent) {
        guard !presentations.isEmpty else {
            super.keyDown(with: event)
            return
        }

        let currentIndex = presentations.firstIndex { $0.display.stableKey == selectedKey } ?? 0
        switch event.keyCode {
        case 123, 126: // Left / Up
            selectIndex((currentIndex - 1 + presentations.count) % presentations.count)
        case 124, 125: // Right / Down
            selectIndex((currentIndex + 1) % presentations.count)
        case 115: // Home
            selectIndex(0)
        case 119: // End
            selectIndex(presentations.count - 1)
        case 49: // Space
            onToggleDisplayEnabled?(presentations[currentIndex].display.stableKey)
        default:
            super.keyDown(with: event)
        }
    }

    private func selectIndex(_ index: Int) {
        guard presentations.indices.contains(index) else { return }
        let key = presentations[index].display.stableKey
        selectedKey = key
        needsDisplay = true
        onSelectDisplay?(key)
    }

    private func hitTestDisplayKey(at point: CGPoint) -> String? {
        for (key, rect) in tileRects where rect.contains(point) {
            return key
        }
        return nil
    }

    // MARK: - Drawing

    public override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        tileRects.removeAll(keepingCapacity: true)

        // Header bar (26pt)
        let headerHeight: CGFloat = 26
        let titleAttrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontSectionTitle,
            .foregroundColor: ThemeTokens.textPrimary
        ]
        let subtitleAttrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontCaption,
            .foregroundColor: ThemeTokens.textMuted
        ]
        let legendAttrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontCaption,
            .foregroundColor: ThemeTokens.textSecondary
        ]

        let title = "显示器拓扑预览" as NSString
        let titleSize = title.size(withAttributes: titleAttrs)
        title.draw(at: NSPoint(x: 0, y: (headerHeight - titleSize.height) / 2), withAttributes: titleAttrs)

        let subtitle = "按真实物理坐标比例缩放 · 点击选择屏幕" as NSString
        let subtitleSize = subtitle.size(withAttributes: subtitleAttrs)
        subtitle.draw(at: NSPoint(x: titleSize.width + 10, y: (headerHeight - subtitleSize.height) / 2),
                      withAttributes: subtitleAttrs)

        // Right-aligned legend: 6x6pt active dot + "启用", 12pt gap, 6x6pt disabled dot + "停用"
        let disabledLabel = "停用" as NSString
        let enabledLabel = "启用" as NSString
        let disabledSize = disabledLabel.size(withAttributes: legendAttrs)
        let enabledSize = enabledLabel.size(withAttributes: legendAttrs)
        let dotDiameter: CGFloat = 6
        var rightCursor = bounds.width

        rightCursor -= disabledSize.width
        disabledLabel.draw(at: NSPoint(x: rightCursor, y: (headerHeight - disabledSize.height) / 2),
                           withAttributes: legendAttrs)
        rightCursor -= (dotDiameter + 5)
        drawDot(at: NSPoint(x: rightCursor, y: (headerHeight - dotDiameter) / 2),
                diameter: dotDiameter,
                color: ThemeTokens.statusDisabledDot)

        rightCursor -= 12
        rightCursor -= enabledSize.width
        enabledLabel.draw(at: NSPoint(x: rightCursor, y: (headerHeight - enabledSize.height) / 2),
                          withAttributes: legendAttrs)
        rightCursor -= (dotDiameter + 5)
        drawDot(at: NSPoint(x: rightCursor, y: (headerHeight - dotDiameter) / 2),
                diameter: dotDiameter,
                color: ThemeTokens.statusActiveDot)

        // Recessed viewport (156pt below 6pt gap)
        let viewportRect = CGRect(
            x: 0.5,
            y: headerHeight + 6.5,
            width: max(0, bounds.width - 1),
            height: max(0, bounds.height - headerHeight - 7)
        )
        let viewportPath = NSBezierPath(
            roundedRect: viewportRect,
            xRadius: ThemeTokens.radiusLg,
            yRadius: ThemeTokens.radiusLg
        )
        ThemeTokens.recessedBg.setFill()
        viewportPath.fill()
        ThemeTokens.borderSubtle.setStroke()
        viewportPath.lineWidth = 1.0
        viewportPath.stroke()

        if window?.firstResponder === self {
            ThemeTokens.drawFocusRing(in: viewportRect, cornerRadius: ThemeTokens.radiusLg)
        }

        guard !presentations.isEmpty else {
            drawEmptyState(in: viewportRect)
            return
        }

        // Union of quartzBounds
        var unionRect = presentations[0].display.quartzBounds
        for item in presentations.dropFirst() {
            unionRect = unionRect.union(item.display.quartzBounds)
        }
        guard unionRect.width > 0, unionRect.height > 0 else { return }

        let innerPadding: CGFloat = 14
        let availW = max(1, viewportRect.width - innerPadding * 2)
        let availH = max(1, viewportRect.height - innerPadding * 2)
        let scale = min(availW / unionRect.width, availH / unionRect.height)

        let scaledW = unionRect.width * scale
        let scaledH = unionRect.height * scale
        let offsetX = viewportRect.minX + (viewportRect.width - scaledW) / 2
        let offsetY = viewportRect.minY + (viewportRect.height - scaledH) / 2
        let seamInset: CGFloat = 2.5

        for item in presentations {
            let q = item.display.quartzBounds
            let minW: CGFloat = presentations.count <= 4 ? 48 : 16
            let minH: CGFloat = presentations.count <= 4 ? 36 : 16
            let rawRect = CGRect(
                x: offsetX + (q.minX - unionRect.minX) * scale,
                y: offsetY + (q.minY - unionRect.minY) * scale,
                width: max(minW, q.width * scale),
                height: max(minH, q.height * scale)
            )
            let tileRect = rawRect.insetBy(dx: seamInset, dy: seamInset)
            tileRects[item.display.stableKey] = tileRect
            drawTile(item, in: tileRect)
        }
    }

    private func drawEmptyState(in viewportRect: CGRect) {
        let emptyText = "未检测到可用显示器，请点击底部「刷新显示器」" as NSString
        let emptyAttrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontBody,
            .foregroundColor: ThemeTokens.textMuted
        ]
        let textSize = emptyText.size(withAttributes: emptyAttrs)
        let iconSize: CGFloat = 16
        let totalW = iconSize + 8 + textSize.width
        let startX = viewportRect.midX - totalW / 2

        if let sym = NSImage(systemSymbolName: "display.trianglebadge.exclamationmark", accessibilityDescription: nil) {
            let copy = sym.copy() as? NSImage ?? sym
            copy.lockFocus()
            ThemeTokens.textMuted.set()
            NSRect(origin: .zero, size: copy.size).fill(using: .sourceAtop)
            copy.unlockFocus()
            copy.isTemplate = false
            copy.draw(in: CGRect(x: startX, y: viewportRect.midY - iconSize / 2, width: iconSize, height: iconSize))
        }

        emptyText.draw(
            at: NSPoint(x: startX + iconSize + 8, y: viewportRect.midY - textSize.height / 2),
            withAttributes: emptyAttrs
        )
    }

    private func drawDot(at origin: NSPoint, diameter: CGFloat, color: NSColor) {
        let dotRect = CGRect(x: origin.x, y: origin.y, width: diameter, height: diameter)
        color.setFill()
        NSBezierPath(ovalIn: dotRect).fill()
    }

    private func drawTile(_ item: DisplayPresentation, in rect: CGRect) {
        let isSelected = (item.display.stableKey == selectedKey)
        let isHovered = (item.display.stableKey == hoveredKey)

        let fillColor: NSColor
        let borderColor: NSColor
        let borderWidth: CGFloat

        if isSelected {
            fillColor = item.isEffectivelyEnabled ? ThemeTokens.tileSelectedBg : ThemeTokens.tileSelectedDisabledBg
            borderColor = ThemeTokens.tileSelectedBorder
            borderWidth = 2.0
        } else if item.isEffectivelyEnabled {
            fillColor = isHovered ? ThemeTokens.tileEnabledHoverBg : ThemeTokens.tileEnabledBg
            borderColor = isHovered ? ThemeTokens.tileEnabledHoverBorder : ThemeTokens.tileEnabledBorder
            borderWidth = isHovered ? 1.25 : 1.0
        } else {
            fillColor = isHovered ? ThemeTokens.tileDisabledHoverBg : ThemeTokens.tileDisabledBg
            borderColor = isHovered ? ThemeTokens.tileDisabledHoverBorder : ThemeTokens.tileDisabledBorder
            borderWidth = 1.0
        }

        let tilePath = NSBezierPath(
            roundedRect: rect,
            xRadius: ThemeTokens.radiusTile,
            yRadius: ThemeTokens.radiusTile
        )

        if isSelected {
            NSGraphicsContext.saveGraphicsState()
            let glowShadow = NSShadow()
            glowShadow.shadowColor = ThemeTokens.highlightGlow
            glowShadow.shadowBlurRadius = 6
            glowShadow.shadowOffset = .zero
            glowShadow.set()
            fillColor.setFill()
            tilePath.fill()
            NSGraphicsContext.restoreGraphicsState()

            // Inner 1pt translucent highlight frame
            let innerPath = NSBezierPath(
                roundedRect: rect.insetBy(dx: 1.5, dy: 1.5),
                xRadius: max(2, ThemeTokens.radiusTile - 1.5),
                yRadius: max(2, ThemeTokens.radiusTile - 1.5)
            )
            NSColor.srgb(0x4CC2FF, alpha: 0.18).setStroke()
            innerPath.lineWidth = 1.0
            innerPath.stroke()
        } else {
            fillColor.setFill()
            tilePath.fill()
        }

        borderColor.setStroke()
        tilePath.lineWidth = borderWidth
        tilePath.stroke()

        // 1. Top-left: display number & dynamic collision-guarded badges
        let pad: CGFloat = 8
        let numString = "\(item.display.displayNumber)" as NSString
        let numAttrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontCanvasIndex,
            .foregroundColor: item.isEffectivelyEnabled ? ThemeTokens.textPrimary : ThemeTokens.textMuted
        ]
        let numSize = numString.size(withAttributes: numAttrs)
        numString.draw(at: NSPoint(x: rect.minX + pad, y: rect.minY + pad - 2), withAttributes: numAttrs)

        let numRight = rect.minX + pad + numSize.width
        let statusSize = measureBadge(item.badgeKind.title)
        let statusOriginX = rect.maxX - pad - statusSize.width

        // 2. Top-right: status badge if it does not collide with display number, else 7x7pt status dot
        let rightElementMinX: CGFloat
        if statusOriginX >= numRight + 6 {
            drawBadge(
                text: item.badgeKind.title,
                bg: item.badgeKind.backgroundColor,
                fg: item.badgeKind.foregroundColor,
                at: NSPoint(x: statusOriginX, y: rect.minY + pad + 1)
            )
            rightElementMinX = statusOriginX
        } else {
            let dotX = rect.maxX - pad - 7
            drawDot(
                at: NSPoint(x: dotX, y: rect.minY + pad + 4),
                diameter: 7,
                color: item.isEffectivelyEnabled ? ThemeTokens.statusActiveDot : ThemeTokens.statusDisabledDot
            )
            rightElementMinX = dotX
        }

        // Primary badge only if it fits cleanly between display number and top-right element
        if item.display.isPrimary {
            let primarySize = measureBadge("主屏")
            if numRight + 6 + primarySize.width + 6 <= rightElementMinX {
                drawBadge(
                    text: "主屏",
                    bg: ThemeTokens.badgePrimaryBg,
                    fg: ThemeTokens.badgePrimaryFg,
                    at: NSPoint(x: numRight + 6, y: rect.minY + pad + 1)
                )
            }
        }

        // 3. Middle: resolution (tileHeight >= 68)
        if rect.height >= 68 {
            let resText = item.display.resolutionText as NSString
            let resAttrs: [NSAttributedString.Key: Any] = [
                .font: ThemeTokens.fontMetricMono,
                .foregroundColor: item.isEffectivelyEnabled ? ThemeTokens.textSecondary : ThemeTokens.textMuted
            ]
            let resSize = resText.size(withAttributes: resAttrs)
            resText.draw(
                in: CGRect(
                    x: rect.minX + pad,
                    y: rect.midY - resSize.height / 2,
                    width: max(0, rect.width - pad * 2),
                    height: resSize.height
                ),
                withAttributes: resAttrs
            )
        }

        // 4. Bottom: effective video filename (tileHeight >= 54)
        if rect.height >= 54 {
            let paragraph = NSMutableParagraphStyle()
            paragraph.lineBreakMode = .byTruncatingMiddle
            let fileColor: NSColor
            if item.effectiveVideoPath.isEmpty || !item.isEffectivelyEnabled {
                fileColor = ThemeTokens.textMuted
            } else {
                fileColor = ThemeTokens.textPrimary.withAlphaComponent(0.88)
            }
            let fileAttrs: [NSAttributedString.Key: Any] = [
                .font: ThemeTokens.fontCaption,
                .foregroundColor: fileColor,
                .paragraphStyle: paragraph
            ]
            let fileText = item.effectiveVideoName as NSString
            let fileHeight: CGFloat = 15
            fileText.draw(
                in: CGRect(
                    x: rect.minX + pad,
                    y: rect.maxY - pad - fileHeight,
                    width: max(0, rect.width - pad * 2),
                    height: fileHeight
                ),
                withAttributes: fileAttrs
            )
        }
    }

    private func measureBadge(_ text: String) -> CGSize {
        let attrs: [NSAttributedString.Key: Any] = [.font: ThemeTokens.fontBadge]
        let textSize = (text as NSString).size(withAttributes: attrs)
        return CGSize(width: ceil(textSize.width) + 12, height: 18)
    }

    private func drawBadge(text: String, bg: NSColor, fg: NSColor, at origin: NSPoint) {
        let size = measureBadge(text)
        let badgeRect = CGRect(origin: origin, size: size)
        let path = NSBezierPath(
            roundedRect: badgeRect,
            xRadius: ThemeTokens.radiusXs,
            yRadius: ThemeTokens.radiusXs
        )
        bg.setFill()
        path.fill()

        let attrs: [NSAttributedString.Key: Any] = [
            .font: ThemeTokens.fontBadge,
            .foregroundColor: fg
        ]
        let textSize = (text as NSString).size(withAttributes: attrs)
        (text as NSString).draw(
            at: NSPoint(x: badgeRect.midX - textSize.width / 2, y: badgeRect.midY - textSize.height / 2),
            withAttributes: attrs
        )
    }
}
