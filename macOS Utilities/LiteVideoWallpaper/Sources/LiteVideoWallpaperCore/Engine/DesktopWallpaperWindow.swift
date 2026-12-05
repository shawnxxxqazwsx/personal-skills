import AppKit
import CoreGraphics
import Foundation
import QuartzCore

/// Borderless desktop-level wallpaper window anchored above the system static wallpaper
/// and strictly below desktop icons (`CGWindowLevelForKey(.desktopWindow)`).
///
/// Supports multi-display negative AppKit coordinates without frame clamping, spans all Spaces,
/// stays stationary in Mission Control, never appears in Cmd+Tab, and ignores all pointer events.
@MainActor
public final class DesktopWallpaperWindow: NSWindow {
    private final class WallpaperContainerView: NSView {
        var onBoundsChanged: ((CGRect) -> Void)?

        override func setFrameSize(_ newSize: NSSize) {
            super.setFrameSize(newSize)
            notifyBounds()
        }

        override func layout() {
            super.layout()
            notifyBounds()
        }

        private func notifyBounds() {
            let currentBounds = CGRect(origin: .zero, size: frame.size)
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            layer?.frame = currentBounds
            CATransaction.commit()
            onBoundsChanged?(currentBounds)
        }
    }

    public static var desktopWindowLevel: NSWindow.Level {
        NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)))
    }

    public static var desktopCollectionBehavior: NSWindow.CollectionBehavior {
        [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenNone]
    }

    public private(set) var displayKey: String
    public let isDesktopLevel: Bool
    public let hostLayer: CALayer

    /// Primary container layer onto which `SeamlessLoopEngine` attaches zero-copy `AVPlayerLayer` outputs.
    public var containerLayer: CALayer { hostLayer }

    /// Invoked whenever the window's content bounds change so attached `AVPlayerLayer`s stay full-bleed.
    public var onBoundsChange: (@MainActor (CGRect) -> Void)?

    private var targetFrame: CGRect
    private var lastReportedBounds: CGRect

    public convenience init(display: DisplayInfo, isDesktopLevel: Bool = true) {
        self.init(
            frame: display.cocoaFrame,
            displayKey: display.stableKey,
            isDesktopLevel: isDesktopLevel
        )
    }

    public init(frame: CGRect, displayKey: String = "custom", isDesktopLevel: Bool = true) {
        self.displayKey = displayKey
        self.isDesktopLevel = isDesktopLevel
        self.targetFrame = frame
        self.lastReportedBounds = CGRect(origin: .zero, size: frame.size)

        let rootLayer = CALayer()
        rootLayer.backgroundColor = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
        rootLayer.masksToBounds = true
        rootLayer.frame = CGRect(origin: .zero, size: frame.size)
        rootLayer.actions = [
            "bounds": NSNull(),
            "position": NSNull(),
            "opacity": NSNull()
        ]
        self.hostLayer = rootLayer

        super.init(
            contentRect: frame,
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )

        let rootView = WallpaperContainerView(frame: CGRect(origin: .zero, size: frame.size))
        rootView.layer = rootLayer
        rootView.wantsLayer = true
        rootView.autoresizingMask = [.width, .height]
        rootView.onBoundsChanged = { [weak self] bounds in
            guard let self else { return }
            self.notifyBoundsIfChanged(bounds)
        }
        self.contentView = rootView

        applyDesktopAttributes()
        // Explicitly set frame after init so AppKit preserves negative multi-display coordinates.
        setFrame(frame, display: true)
    }

    public override var canBecomeKey: Bool { false }
    public override var canBecomeMain: Bool { false }

    /// Prevent macOS from clamping or shifting windows placed on displays with negative coordinates.
    public override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
        frameRect
    }

    public func applyDesktopAttributes() {
        isOpaque = true
        backgroundColor = .black
        hasShadow = false
        isReleasedWhenClosed = false
        hidesOnDeactivate = false
        canHide = false
        isMovable = false
        ignoresMouseEvents = true

        if isDesktopLevel {
            level = Self.desktopWindowLevel
            collectionBehavior = Self.desktopCollectionBehavior
        } else {
            level = .normal
            collectionBehavior = [.fullScreenNone]
        }
    }

    public func showOnDesktop() {
        applyDesktopAttributes()
        setFrame(targetFrame, display: true)
        syncHostLayerBounds()
        // At .desktopWindow level, orderFrontRegardless places this window above the static
        // desktop picture while remaining strictly below desktop icons and never activating the app.
        orderFrontRegardless()
    }

    public func updateFrame(_ frame: CGRect) {
        targetFrame = frame
        setFrame(frame, display: true)
        syncHostLayerBounds()
    }

    public func updateFrame(for display: DisplayInfo) {
        displayKey = display.stableKey
        updateFrame(display.cocoaFrame)
    }

    public func remount(to display: DisplayInfo) {
        displayKey = display.stableKey
        targetFrame = display.cocoaFrame
        showOnDesktop()
    }

    public func closeAndDetach() {
        onBoundsChange = nil
        orderOut(nil)
        close()
    }

    private func syncHostLayerBounds() {
        let bounds = CGRect(origin: .zero, size: targetFrame.size)
        contentView?.frame = bounds
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        hostLayer.frame = bounds
        CATransaction.commit()
        notifyBoundsIfChanged(bounds)
    }

    private func notifyBoundsIfChanged(_ bounds: CGRect) {
        guard bounds != lastReportedBounds else { return }
        lastReportedBounds = bounds
        onBoundsChange?(bounds)
    }
}
