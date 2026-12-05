import AppKit
import ColorSync
import CoreGraphics
import Foundation

@MainActor
public final class DisplayManager {
    private final class CallbackContext: @unchecked Sendable {
        weak var owner: DisplayManager?
        init(owner: DisplayManager) {
            self.owner = owner
        }
    }

    private var onChangeCallback: (@MainActor () -> Void)?
    private var screenParamsObserver: NSObjectProtocol?
    private var callbackContext: CallbackContext?
    private var debounceWorkItem: DispatchWorkItem?
    private var isRegisteredForCGCallback = false

    public init() {}

    deinit {
        if let observer = screenParamsObserver {
            NotificationCenter.default.removeObserver(observer)
        }
        if isRegisteredForCGCallback, let context = callbackContext {
            let ptr = Unmanaged.passUnretained(context).toOpaque()
            CGDisplayRemoveReconfigurationCallback(Self.cgReconfigurationCallback, ptr)
        }
        debounceWorkItem?.cancel()
    }

    public static func stableKey(for displayID: CGDirectDisplayID) -> String {
        if let uuid = CGDisplayCreateUUIDFromDisplayID(displayID)?.takeRetainedValue(),
           let uuidString = CFUUIDCreateString(nil, uuid) as String?,
           !uuidString.isEmpty {
            return uuidString
        }
        return fallbackStableKey(
            displayID: displayID,
            vendor: CGDisplayVendorNumber(displayID),
            model: CGDisplayModelNumber(displayID),
            serial: CGDisplaySerialNumber(displayID)
        )
    }

    public static func fallbackStableKey(
        displayID: CGDirectDisplayID,
        vendor: UInt32,
        model: UInt32,
        serial: UInt32
    ) -> String {
        if vendor != 0 || model != 0 || serial != 0 {
            return "vendor-\(vendor)-model-\(model)-serial-\(serial)"
        }
        return "id-\(displayID)"
    }

    public static func enumerateDisplays() -> [DisplayInfo] {
        let mainID = CGMainDisplayID()
        let screens = NSScreen.screens
        var rawItems: [DisplayInfo] = []
        rawItems.reserveCapacity(screens.count)

        for screen in screens {
            guard let screenNumber = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else {
                continue
            }
            let displayID = CGDirectDisplayID(screenNumber.uint32Value)
            let quartzBounds = CGDisplayBounds(displayID)
            let cocoaFrame = screen.frame
            let cocoaVisibleFrame = screen.visibleFrame
            let scale = max(1.0, screen.backingScaleFactor)

            let mode = CGDisplayCopyDisplayMode(displayID)
            let pixelWidth = mode?.pixelWidth ?? Int(round(cocoaFrame.width * scale))
            let pixelHeight = mode?.pixelHeight ?? Int(round(cocoaFrame.height * scale))

            let rawName = screen.localizedName.trimmingCharacters(in: .whitespacesAndNewlines)
            let info = DisplayInfo(
                displayID: displayID,
                stableKey: stableKey(for: displayID),
                displayNumber: 0,
                friendlyName: rawName,
                positionTag: "",
                isPrimary: displayID == mainID,
                cocoaFrame: cocoaFrame,
                cocoaVisibleFrame: cocoaVisibleFrame,
                quartzBounds: quartzBounds,
                pixelWidth: pixelWidth > 0 ? pixelWidth : Int(CGDisplayPixelsWide(displayID)),
                pixelHeight: pixelHeight > 0 ? pixelHeight : Int(CGDisplayPixelsHigh(displayID)),
                backingScaleFactor: scale
            )
            rawItems.append(info)
        }

        return sortAndTagDisplays(rawItems)
    }

    public static func sortAndTagDisplays(_ items: [DisplayInfo]) -> [DisplayInfo] {
        var sorted = items.sorted { lhs, rhs in
            if lhs.quartzBounds.origin.x != rhs.quartzBounds.origin.x {
                return lhs.quartzBounds.origin.x < rhs.quartzBounds.origin.x
            }
            if lhs.quartzBounds.origin.y != rhs.quartzBounds.origin.y {
                return lhs.quartzBounds.origin.y < rhs.quartzBounds.origin.y
            }
            return lhs.displayID < rhs.displayID
        }

        var seenKeys: Set<String> = []
        seenKeys.reserveCapacity(sorted.count)

        for index in sorted.indices {
            let number = index + 1
            let item = sorted[index]
            let rawName = item.friendlyName.trimmingCharacters(in: .whitespacesAndNewlines)
            let resolvedName = rawName.isEmpty ? "显示器 #\(number)" : rawName

            var uniqueKey = item.stableKey
            if seenKeys.contains(uniqueKey) {
                var candidate = "\(item.stableKey)#\(item.displayID)"
                var suffix = 2
                while seenKeys.contains(candidate) {
                    candidate = "\(item.stableKey)#\(item.displayID)-\(suffix)"
                    suffix += 1
                }
                uniqueKey = candidate
            }
            seenKeys.insert(uniqueKey)

            sorted[index] = DisplayInfo(
                displayID: item.displayID,
                stableKey: uniqueKey,
                displayNumber: number,
                friendlyName: resolvedName,
                positionTag: item.positionTag,
                isPrimary: item.isPrimary,
                cocoaFrame: item.cocoaFrame,
                cocoaVisibleFrame: item.cocoaVisibleFrame,
                quartzBounds: item.quartzBounds,
                pixelWidth: item.pixelWidth,
                pixelHeight: item.pixelHeight,
                backingScaleFactor: item.backingScaleFactor
            )
        }

        computePositionTags(&sorted)
        return sorted
    }

    public static func computePositionTags(_ items: inout [DisplayInfo]) {
        guard !items.isEmpty else { return }

        if items.count == 1 {
            items[0].positionTag = items[0].isPrimary ? "主屏" : "独立屏"
            return
        }

        let primary = items.first(where: { $0.isPrimary }) ?? items[0]
        let pCenterX = primary.quartzBounds.midX
        let pCenterY = primary.quartzBounds.midY
        let pWidth = max(1, primary.quartzBounds.width)
        let pHeight = max(1, primary.quartzBounds.height)

        var leftIndices: [Int] = []
        var rightIndices: [Int] = []

        for idx in items.indices {
            if items[idx].isPrimary {
                items[idx].positionTag = "主屏"
                continue
            }

            let bounds = items[idx].quartzBounds
            let dx = bounds.midX - pCenterX
            let dy = bounds.midY - pCenterY

            let isVerticallyAligned = abs(dx) < pWidth * 0.6
            if isVerticallyAligned && dy < -pHeight * 0.5 {
                items[idx].positionTag = "上方"
            } else if isVerticallyAligned && dy > pHeight * 0.5 {
                items[idx].positionTag = "下方"
            } else if dx < -1.0 {
                leftIndices.append(idx)
            } else if dx > 1.0 {
                rightIndices.append(idx)
            } else {
                items[idx].positionTag = "居中"
            }
        }

        if leftIndices.count == 1 {
            items[leftIndices[0]].positionTag = "左侧"
        } else if leftIndices.count > 1 {
            let leftmostIdx = leftIndices.min {
                items[$0].quartzBounds.midX < items[$1].quartzBounds.midX
            }
            for idx in leftIndices {
                items[idx].positionTag = (idx == leftmostIdx) ? "最左" : "左侧"
            }
        }

        if rightIndices.count == 1 {
            items[rightIndices[0]].positionTag = "右侧"
        } else if rightIndices.count > 1 {
            let rightmostIdx = rightIndices.max {
                items[$0].quartzBounds.midX < items[$1].quartzBounds.midX
            }
            for idx in rightIndices {
                items[idx].positionTag = (idx == rightmostIdx) ? "最右" : "右侧"
            }
        }
    }

    public func startObserving(onChange: @escaping @MainActor () -> Void) {
        stopObserving()
        onChangeCallback = onChange

        screenParamsObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.scheduleDebouncedNotify()
            }
        }

        let context = CallbackContext(owner: self)
        callbackContext = context
        let ptr = Unmanaged.passUnretained(context).toOpaque()
        let status = CGDisplayRegisterReconfigurationCallback(Self.cgReconfigurationCallback, ptr)
        isRegisteredForCGCallback = (status == .success)
    }

    public func stopObserving() {
        debounceWorkItem?.cancel()
        debounceWorkItem = nil

        if let observer = screenParamsObserver {
            NotificationCenter.default.removeObserver(observer)
            screenParamsObserver = nil
        }

        if isRegisteredForCGCallback, let context = callbackContext {
            let ptr = Unmanaged.passUnretained(context).toOpaque()
            CGDisplayRemoveReconfigurationCallback(Self.cgReconfigurationCallback, ptr)
            isRegisteredForCGCallback = false
        }
        callbackContext = nil
        onChangeCallback = nil
    }

    private func scheduleDebouncedNotify() {
        debounceWorkItem?.cancel()
        let workItem = DispatchWorkItem { [weak self] in
            Task { @MainActor in
                self?.onChangeCallback?()
            }
        }
        debounceWorkItem = workItem
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: workItem)
    }

    private nonisolated static let cgReconfigurationCallback: CGDisplayReconfigurationCallBack = { _, flags, userInfo in
        guard !flags.contains(.beginConfigurationFlag), let userInfo else {
            return
        }
        let context = Unmanaged<CallbackContext>.fromOpaque(userInfo).takeUnretainedValue()
        DispatchQueue.main.async {
            Task { @MainActor in
                context.owner?.scheduleDebouncedNotify()
            }
        }
    }
}
