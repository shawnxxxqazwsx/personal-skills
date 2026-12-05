import AppKit
import CoreGraphics
import Foundation

public struct WindowSnapshot: Equatable, Sendable {
    public let ownerPID: pid_t
    public let ownerName: String
    public let windowName: String
    public let layer: Int
    public let bounds: CGRect
    public let isOnScreen: Bool
    public let alpha: Double

    public init(
        ownerPID: pid_t,
        ownerName: String = "",
        windowName: String = "",
        layer: Int = 0,
        bounds: CGRect,
        isOnScreen: Bool = true,
        alpha: Double = 1.0
    ) {
        self.ownerPID = ownerPID
        self.ownerName = ownerName
        self.windowName = windowName
        self.layer = layer
        self.bounds = bounds
        self.isOnScreen = isOnScreen
        self.alpha = alpha
    }
}

public enum OcclusionMonitor {
    public static let minWindowDimension: CGFloat = 200.0
    public static let defaultHorizontalTolerance: CGFloat = 8.0
    public static let defaultMenuBarTolerance: CGFloat = 48.0
    public static let defaultDockTolerance: CGFloat = 84.0

    private static let ignoredSystemOwners: Set<String> = [
        "window server",
        "dock",
        "control center",
        "systemuiserver",
        "wallpaper",
        "notification center",
        "spotlight",
        "loginwindow",
        "universalcontrol"
    ]

    public static func isReaperRunning() -> Bool {
        for app in NSWorkspace.shared.runningApplications {
            if isReaperApplication(
                bundleIdentifier: app.bundleIdentifier,
                localizedName: app.localizedName
            ) {
                return true
            }
        }
        return false
    }

    public static func isReaperApplication(
        bundleIdentifier: String?,
        localizedName: String?
    ) -> Bool {
        if let bundleID = bundleIdentifier?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
           bundleID == "com.cockos.reaper" {
            return true
        }
        if let name = localizedName?.trimmingCharacters(in: .whitespacesAndNewlines),
           name.caseInsensitiveCompare("REAPER") == .orderedSame {
            return true
        }
        return false
    }

    public static func occludedDisplayKeys(
        for displays: [DisplayInfo],
        ownPID: pid_t = ProcessInfo.processInfo.processIdentifier
    ) -> Set<String> {
        guard !displays.isEmpty else { return [] }

        let options: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
        guard let rawList = CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]] else {
            return []
        }

        var snapshots: [WindowSnapshot] = []
        snapshots.reserveCapacity(rawList.count)

        for dict in rawList {
            let ownerPID = (dict[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value ?? 0
            let ownerName = (dict[kCGWindowOwnerName as String] as? String) ?? ""
            let windowName = (dict[kCGWindowName as String] as? String) ?? ""
            let layer = (dict[kCGWindowLayer as String] as? NSNumber)?.intValue ?? 0
            let isOnScreen = (dict[kCGWindowIsOnscreen as String] as? NSNumber)?.boolValue ?? true
            let alpha = (dict[kCGWindowAlpha as String] as? NSNumber)?.doubleValue ?? 1.0

            var bounds = CGRect.zero
            if let boundsDict = dict[kCGWindowBounds as String] as? NSDictionary {
                CGRectMakeWithDictionaryRepresentation(boundsDict, &bounds)
            }

            snapshots.append(
                WindowSnapshot(
                    ownerPID: ownerPID,
                    ownerName: ownerName,
                    windowName: windowName,
                    layer: layer,
                    bounds: bounds,
                    isOnScreen: isOnScreen,
                    alpha: alpha
                )
            )
        }

        return computeOccludedDisplayKeys(
            displays: displays,
            windows: snapshots,
            ownPID: ownPID
        )
    }

    public static func computeOccludedDisplayKeys(
        displays: [DisplayInfo],
        windows: [WindowSnapshot]
    ) -> Set<String> {
        computeOccludedDisplayKeys(displays: displays, windows: windows, ownPID: 0)
    }

    public static func computeOccludedDisplayKeys(
        displays: [DisplayInfo],
        windows: [WindowSnapshot],
        ownPID: pid_t
    ) -> Set<String> {
        guard !displays.isEmpty, !windows.isEmpty else { return [] }

        var occluded: Set<String> = []

        for window in windows {
            guard window.isOnScreen, window.alpha > 0.01 else { continue }
            guard window.layer == 0 else { continue }
            if ownPID != 0 && window.ownerPID == ownPID { continue }
            guard window.bounds.width >= minWindowDimension,
                  window.bounds.height >= minWindowDimension else {
                continue
            }

            let ownerLower = window.ownerName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if ignoredSystemOwners.contains(ownerLower) {
                continue
            }
            if ownerLower == "finder" && window.windowName.caseInsensitiveCompare("Desktop") == .orderedSame {
                continue
            }

            for display in displays {
                if occluded.contains(display.stableKey) {
                    continue
                }
                if isWindowOccludingDisplay(windowBounds: window.bounds, display: display) {
                    occluded.insert(display.stableKey)
                }
            }

            if occluded.count == displays.count {
                break
            }
        }

        return occluded
    }

    private static func isWindowOccludingDisplay(
        windowBounds: CGRect,
        display: DisplayInfo
    ) -> Bool {
        let dRect = display.quartzBounds
        guard dRect.width > 0, dRect.height > 0 else { return false }

        let intersection = dRect.intersection(windowBounds)
        guard !intersection.isNull, !intersection.isEmpty else { return false }

        let insets = edgeTolerances(for: display)
        let coversLeft = intersection.minX <= dRect.minX + insets.left
        let coversRight = intersection.maxX >= dRect.maxX - insets.right
        let coversTop = intersection.minY <= dRect.minY + insets.top
        let coversBottom = intersection.maxY >= dRect.maxY - insets.bottom

        return coversLeft && coversRight && coversTop && coversBottom
    }

    private static func edgeTolerances(
        for display: DisplayInfo
    ) -> (left: CGFloat, right: CGFloat, top: CGFloat, bottom: CGFloat) {
        var left = defaultHorizontalTolerance
        var right = defaultHorizontalTolerance
        var top = defaultMenuBarTolerance
        var bottom = defaultDockTolerance

        let full = display.cocoaFrame
        let vis = display.cocoaVisibleFrame
        if full.width > 0, full.height > 0, vis.width > 0, vis.height > 0 {
            let visLeftInset = max(0, vis.minX - full.minX)
            let visRightInset = max(0, full.maxX - vis.maxX)
            // In Cocoa coordinates, Y grows upward: top inset is full.maxY - vis.maxY, bottom inset is vis.minY - full.minY
            let visTopInset = max(0, full.maxY - vis.maxY)
            let visBottomInset = max(0, vis.minY - full.minY)

            left = max(left, visLeftInset + defaultHorizontalTolerance)
            right = max(right, visRightInset + defaultHorizontalTolerance)
            top = max(top, visTopInset + defaultHorizontalTolerance)
            bottom = max(bottom, visBottomInset + defaultHorizontalTolerance)
        }

        return (left, right, top, bottom)
    }
}
