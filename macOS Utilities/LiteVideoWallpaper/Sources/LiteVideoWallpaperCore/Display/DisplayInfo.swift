import CoreGraphics
import Foundation

public struct DisplayInfo: Equatable, Hashable, Sendable {
    public let displayID: CGDirectDisplayID
    public let stableKey: String
    public var displayNumber: Int
    public let friendlyName: String
    public var positionTag: String
    public let isPrimary: Bool
    public let cocoaFrame: CGRect
    public let cocoaVisibleFrame: CGRect
    public let quartzBounds: CGRect
    public let pixelWidth: Int
    public let pixelHeight: Int
    public let backingScaleFactor: CGFloat

    public var resolutionText: String {
        "\(pixelWidth) × \(pixelHeight)"
    }

    public var displayLabel: String {
        "显示器 #\(displayNumber) (\(positionTag))"
    }

    public init(
        displayID: CGDirectDisplayID,
        stableKey: String,
        displayNumber: Int,
        friendlyName: String,
        positionTag: String = "",
        isPrimary: Bool,
        cocoaFrame: CGRect,
        cocoaVisibleFrame: CGRect,
        quartzBounds: CGRect,
        pixelWidth: Int,
        pixelHeight: Int,
        backingScaleFactor: CGFloat = 1.0
    ) {
        self.displayID = displayID
        self.stableKey = stableKey
        self.displayNumber = displayNumber
        self.friendlyName = friendlyName
        self.positionTag = positionTag
        self.isPrimary = isPrimary
        self.cocoaFrame = cocoaFrame
        self.cocoaVisibleFrame = cocoaVisibleFrame
        self.quartzBounds = quartzBounds
        self.pixelWidth = pixelWidth
        self.pixelHeight = pixelHeight
        self.backingScaleFactor = backingScaleFactor
    }

    public func hash(into hasher: inout Hasher) {
        hasher.combine(displayID)
        hasher.combine(stableKey)
        hasher.combine(displayNumber)
        hasher.combine(friendlyName)
        hasher.combine(positionTag)
        hasher.combine(isPrimary)
        hasher.combine(cocoaFrame.origin.x)
        hasher.combine(cocoaFrame.origin.y)
        hasher.combine(cocoaFrame.size.width)
        hasher.combine(cocoaFrame.size.height)
        hasher.combine(cocoaVisibleFrame.origin.x)
        hasher.combine(cocoaVisibleFrame.origin.y)
        hasher.combine(cocoaVisibleFrame.size.width)
        hasher.combine(cocoaVisibleFrame.size.height)
        hasher.combine(quartzBounds.origin.x)
        hasher.combine(quartzBounds.origin.y)
        hasher.combine(quartzBounds.size.width)
        hasher.combine(quartzBounds.size.height)
        hasher.combine(pixelWidth)
        hasher.combine(pixelHeight)
        hasher.combine(backingScaleFactor)
    }
}
