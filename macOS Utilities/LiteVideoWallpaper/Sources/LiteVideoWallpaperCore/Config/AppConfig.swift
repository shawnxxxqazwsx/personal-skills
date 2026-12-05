import Foundation

public enum WallpaperMode: String, Codable, Equatable, Sendable {
    case sync
    case independent
}

public struct MonitorConfigEntry: Equatable, Sendable {
    public var enabled: Bool
    public var videoPath: String
    public var sourceVideoPath: String

    public init(enabled: Bool = true, videoPath: String = "", sourceVideoPath: String = "") {
        self.enabled = enabled
        self.videoPath = videoPath
        self.sourceVideoPath = sourceVideoPath
    }
}

public struct AppConfig: Equatable, Sendable {
    public static let minCrossfadeMs = 0
    public static let maxCrossfadeMs = 5000
    public static let defaultCrossfadeMs = 3000

    public static let minPrerollLeadMs = 200
    public static let maxPrerollLeadMs = 3000
    public static let defaultPrerollLeadMs = 1000

    public static let supportedVideoExtensions: [String] = [
        "mp4", "mov", "m4v", "mkv", "webm"
    ]

    public var syncVideoPath: String
    public var mode: WallpaperMode
    public var primaryOnly: Bool
    public var pauseOnReaper: Bool
    public var pauseOnMaximized: Bool
    public var loopCrossfadeMs: Int
    public var prerollLeadMs: Int
    public var monitors: [String: MonitorConfigEntry]
    public var singleEngine: Bool
    public var sourceVideoPath: String

    public init(
        syncVideoPath: String = "",
        mode: WallpaperMode = .sync,
        primaryOnly: Bool = false,
        pauseOnReaper: Bool = true,
        pauseOnMaximized: Bool = true,
        loopCrossfadeMs: Int = AppConfig.defaultCrossfadeMs,
        prerollLeadMs: Int = AppConfig.defaultPrerollLeadMs,
        monitors: [String: MonitorConfigEntry] = [:],
        singleEngine: Bool = true,
        sourceVideoPath: String = ""
    ) {
        self.syncVideoPath = syncVideoPath
        self.mode = mode
        self.primaryOnly = primaryOnly
        self.pauseOnReaper = pauseOnReaper
        self.pauseOnMaximized = pauseOnMaximized
        self.loopCrossfadeMs = Self.clampCrossfadeMs(loopCrossfadeMs)
        self.prerollLeadMs = Self.clampPrerollLeadMs(prerollLeadMs)
        self.monitors = monitors
        self.singleEngine = singleEngine
        self.sourceVideoPath = sourceVideoPath
    }

    public static func clampCrossfadeMs(_ value: Int) -> Int {
        min(max(value, minCrossfadeMs), maxCrossfadeMs)
    }

    public static func clampPrerollLeadMs(_ value: Int) -> Int {
        min(max(value, minPrerollLeadMs), maxPrerollLeadMs)
    }

    public mutating func clampValues() {
        loopCrossfadeMs = Self.clampCrossfadeMs(loopCrossfadeMs)
        prerollLeadMs = Self.clampPrerollLeadMs(prerollLeadMs)
    }

    public func effectiveVideoPath(for displayKey: String) -> String {
        switch mode {
        case .sync:
            return syncVideoPath
        case .independent:
            if let entry = monitors[displayKey] {
                let trimmed = entry.videoPath.trimmingCharacters(in: .whitespacesAndNewlines)
                if !trimmed.isEmpty {
                    return trimmed
                }
            }
            return syncVideoPath
        }
    }

    public func isMonitorEffectivelyEnabled(_ display: DisplayInfo) -> Bool {
        if primaryOnly && !display.isPrimary {
            return false
        }
        return monitors[display.stableKey]?.enabled ?? true
    }

    public func monitorEntry(for displayKey: String) -> MonitorConfigEntry {
        monitors[displayKey] ?? MonitorConfigEntry(enabled: true, videoPath: "")
    }

    public func cloned() -> AppConfig {
        self
    }

    public static func isSupportedVideoFile(_ path: String) -> Bool {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        let ext = (trimmed as NSString).pathExtension.lowercased()
        return supportedVideoExtensions.contains(ext)
    }
}
