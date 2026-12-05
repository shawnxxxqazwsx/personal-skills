import AppKit

/// Native DarkAqua progress window for background video auto-baking.
/// Strictly follows @ui-carbon #16 design tokens with zero Emoji.
@MainActor
public final class BakeProgressWindowController: NSWindowController, NSWindowDelegate {
    public var onCancel: (() -> Void)?

    private let rootView = BakeBackgroundView(color: ThemeTokens.windowBg)
    private let cardView = BakeCardView()
    private let iconView = NSImageView()
    private let titleLabel = NSTextField(labelWithString: "正在优化壁纸（极限省电烘焙）")
    private let subtitleLabel = NSTextField(labelWithString: "准备编码器...")
    private let progressTrack = BakeProgressBarView()
    private let percentLabel = NSTextField(labelWithString: "0%")
    private let elapsedLabel = NSTextField(labelWithString: "已用时 0.0s")
    private let cancelButton = DarkButton(title: "取消", style: .secondary)

    private var startTime: Date = Date()
    private var elapsedTimer: Timer?

    public init() {
        let rect = NSRect(x: 0, y: 0, width: 440, height: 174)
        let styleMask: NSWindow.StyleMask = [.titled, .closable]
        let window = BakeProgressWindow(contentRect: rect, styleMask: styleMask, backing: .buffered, defer: false)
        window.title = "LiteVideoWallpaper — 自动烘焙"
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = ThemeTokens.windowBg
        window.isReleasedWhenClosed = false
        window.level = .floating
        window.center()

        super.init(window: window)
        window.delegate = self
        window.onEscapeKey = { [weak self] in
            self?.handleCancel()
        }
        setupUI()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private func setupUI() {
        guard let window else { return }
        rootView.frame = window.contentView?.bounds ?? NSRect(x: 0, y: 0, width: 440, height: 174)
        rootView.autoresizingMask = [.width, .height]
        window.contentView = rootView

        cardView.frame = CGRect(x: 16, y: 14, width: 408, height: 102)
        rootView.addSubview(cardView)

        if let sym = NSImage(systemSymbolName: "bolt.fill", accessibilityDescription: nil) {
            iconView.image = sym
            iconView.contentTintColor = ThemeTokens.accentCyan
        }
        iconView.frame = CGRect(x: 14, y: 14, width: 15, height: 15)
        cardView.addSubview(iconView)

        titleLabel.font = ThemeTokens.fontSectionTitle
        titleLabel.textColor = ThemeTokens.textPrimary
        titleLabel.frame = CGRect(x: 35, y: 12, width: 358, height: 18)
        cardView.addSubview(titleLabel)

        subtitleLabel.font = ThemeTokens.fontCaption
        subtitleLabel.textColor = ThemeTokens.textSecondary
        subtitleLabel.lineBreakMode = .byTruncatingTail
        subtitleLabel.frame = CGRect(x: 14, y: 36, width: 380, height: 16)
        cardView.addSubview(subtitleLabel)

        progressTrack.frame = CGRect(x: 14, y: 60, width: 380, height: 8)
        cardView.addSubview(progressTrack)

        percentLabel.font = ThemeTokens.fontMetricMono
        percentLabel.textColor = ThemeTokens.textPrimary
        percentLabel.frame = CGRect(x: 14, y: 76, width: 140, height: 16)
        cardView.addSubview(percentLabel)

        elapsedLabel.font = ThemeTokens.fontMetricMono
        elapsedLabel.textColor = ThemeTokens.textMuted
        elapsedLabel.alignment = .right
        elapsedLabel.frame = CGRect(x: 244, y: 76, width: 150, height: 16)
        cardView.addSubview(elapsedLabel)

        cancelButton.frame = CGRect(x: 440 - 16 - 80, y: 128, width: 80, height: 30)
        cancelButton.onClick = { [weak self] in
            self?.handleCancel()
        }
        rootView.addSubview(cancelButton)
    }

    public func present(title: String = "正在优化壁纸（极限省电烘焙）", status: String = "准备编码器...") {
        startTime = Date()
        titleLabel.stringValue = title
        subtitleLabel.stringValue = status
        progressTrack.progress = 0
        percentLabel.stringValue = "0%"
        elapsedLabel.stringValue = "已用时 0.0s"
        cancelButton.isEnabled = true

        elapsedTimer?.invalidate()
        elapsedTimer = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                let secs = Date().timeIntervalSince(self.startTime)
                self.elapsedLabel.stringValue = String(format: "已用时 %.1fs", secs)
            }
        }

        window?.center()
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.makeFirstResponder(cancelButton)
    }

    public func update(progress: Double, statusText: String) {
        let clamped = max(0.0, min(1.0, progress))
        progressTrack.progress = clamped
        percentLabel.stringValue = "\(Int((clamped * 100.0).rounded()))%"
        if !statusText.isEmpty {
            subtitleLabel.stringValue = statusText
        }
        let secs = Date().timeIntervalSince(startTime)
        elapsedLabel.stringValue = String(format: "已用时 %.1fs", secs)
    }

    public func dismiss() {
        elapsedTimer?.invalidate()
        elapsedTimer = nil
        window?.orderOut(nil)
    }

    public func windowShouldClose(_ sender: NSWindow) -> Bool {
        handleCancel()
        return false
    }

    private func handleCancel() {
        cancelButton.isEnabled = false
        subtitleLabel.stringValue = "正在取消烘焙..."
        onCancel?()
    }
}

private final class BakeProgressWindow: NSWindow {
    var onEscapeKey: (() -> Void)?

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { // Escape
            onEscapeKey?()
            return
        }
        super.keyDown(with: event)
    }
}

private final class BakeBackgroundView: NSView {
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
        bgColor.setFill()
        bounds.fill()
    }
}

private final class BakeCardView: NSView {
    override var isFlipped: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let path = NSBezierPath(
            roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5),
            xRadius: ThemeTokens.radiusLg,
            yRadius: ThemeTokens.radiusLg
        )
        ThemeTokens.surfaceBg.setFill()
        path.fill()
        ThemeTokens.borderSubtle.setStroke()
        path.lineWidth = 1.0
        path.stroke()
    }
}

private final class BakeProgressBarView: NSView {
    var progress: Double = 0 {
        didSet { needsDisplay = true }
    }

    override var isFlipped: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        let radius = bounds.height / 2
        let trackPath = NSBezierPath(roundedRect: bounds, xRadius: radius, yRadius: radius)
        ThemeTokens.recessedBg.setFill()
        trackPath.fill()

        let fillW = bounds.width * CGFloat(max(0.0, min(1.0, progress)))
        if fillW > 1 {
            let fillRect = CGRect(x: 0, y: 0, width: max(bounds.height, fillW), height: bounds.height)
            let fillPath = NSBezierPath(roundedRect: fillRect, xRadius: radius, yRadius: radius)
            ThemeTokens.accentPrimary.setFill()
            fillPath.fill()
        }
    }
}
