import Foundation

public final class ConfigStore: Sendable {
    public static var defaultConfigURL: URL {
        let appSupport = FileManager.default.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        ).first ?? URL(fileURLWithPath: NSHomeDirectory())
            .appendingPathComponent("Library/Application Support", isDirectory: true)
        return appSupport
            .appendingPathComponent("LiteVideoWallpaper", isDirectory: true)
            .appendingPathComponent("config.txt", isDirectory: false)
    }

    public static let shared = ConfigStore()

    public let fileURL: URL

    public init(fileURL: URL = ConfigStore.defaultConfigURL) {
        self.fileURL = fileURL
    }

    public convenience init(filePath: String) {
        self.init(fileURL: URL(fileURLWithPath: filePath))
    }

    public func load() -> AppConfig {
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            let defaults = AppConfig()
            try? save(defaults)
            return defaults
        }

        guard let content = try? String(contentsOf: fileURL, encoding: .utf8) else {
            return AppConfig()
        }

        return Self.parse(content)
    }

    public func save(_ config: AppConfig) throws {
        var sanitized = config
        sanitized.clampValues()

        let parentDir = fileURL.deletingLastPathComponent()
        try FileManager.default.createDirectory(
            at: parentDir,
            withIntermediateDirectories: true,
            attributes: nil
        )

        let text = Self.serialize(sanitized)
        try text.write(to: fileURL, atomically: true, encoding: .utf8)
    }

    public static func parse(_ content: String) -> AppConfig {
        var config = AppConfig()

        for rawLine in content.components(separatedBy: .newlines) {
            let trimmedLine = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmedLine.isEmpty || trimmedLine.hasPrefix("#") {
                continue
            }

            guard let eqIndex = trimmedLine.firstIndex(of: "=") else {
                continue
            }

            let rawKey = trimmedLine[..<eqIndex].trimmingCharacters(in: .whitespaces)
            let rawValue = trimmedLine[trimmedLine.index(after: eqIndex)...]
                .trimmingCharacters(in: .whitespaces)

            guard !rawKey.isEmpty else { continue }

            let lowerKey = rawKey.lowercased()
            switch lowerKey {
            case "video":
                config.syncVideoPath = rawValue
            case "source_video":
                config.sourceVideoPath = rawValue
            case "mode":
                config.mode = rawValue.lowercased() == WallpaperMode.independent.rawValue
                    ? .independent
                    : .sync
            case "primary_only":
                config.primaryOnly = parseBool(rawValue)
            case "pause_on_reaper":
                config.pauseOnReaper = parseBool(rawValue)
            case "pause_on_maximized":
                config.pauseOnMaximized = parseBool(rawValue)
            case "single_engine":
                config.singleEngine = parseBool(rawValue)
            case "loop_crossfade_ms":
                if let ms = Int(rawValue) {
                    config.loopCrossfadeMs = AppConfig.clampCrossfadeMs(ms)
                }
            case "preroll_lead_ms":
                if let ms = Int(rawValue) {
                    config.prerollLeadMs = AppConfig.clampPrerollLeadMs(ms)
                }
            default:
                if let (displayKey, field) = parseMonitorKey(rawKey) {
                    var entry = config.monitors[displayKey] ?? MonitorConfigEntry()
                    switch field {
                    case .enabled:
                        entry.enabled = parseBool(rawValue)
                    case .video:
                        entry.videoPath = rawValue
                    case .sourceVideo:
                        entry.sourceVideoPath = rawValue
                    }
                    config.monitors[displayKey] = entry
                }
            }
        }

        config.clampValues()
        return config
    }

    public static func serialize(_ config: AppConfig) -> String {
        var sanitized = config
        sanitized.clampValues()

        var lines: [String] = [
            "# LiteVideoWallpaper Configuration",
            "video=\(sanitized.syncVideoPath)"
        ]
        let trimmedSourceVideo = sanitized.sourceVideoPath.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedSourceVideo.isEmpty {
            lines.append("source_video=\(trimmedSourceVideo)")
        }
        lines.append(contentsOf: [
            "mode=\(sanitized.mode.rawValue)",
            "primary_only=\(sanitized.primaryOnly ? "1" : "0")",
            "pause_on_reaper=\(sanitized.pauseOnReaper ? "1" : "0")",
            "pause_on_maximized=\(sanitized.pauseOnMaximized ? "1" : "0")",
            "single_engine=\(sanitized.singleEngine ? "1" : "0")",
            "loop_crossfade_ms=\(sanitized.loopCrossfadeMs)",
            "preroll_lead_ms=\(sanitized.prerollLeadMs)"
        ])

        for key in sanitized.monitors.keys.sorted() {
            guard let entry = sanitized.monitors[key] else { continue }
            lines.append("monitor.\(key).enabled=\(entry.enabled ? "1" : "0")")
            let trimmedVideo = entry.videoPath.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmedVideo.isEmpty {
                lines.append("monitor.\(key).video=\(trimmedVideo)")
            }
            let trimmedMonSource = entry.sourceVideoPath.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmedMonSource.isEmpty {
                lines.append("monitor.\(key).source_video=\(trimmedMonSource)")
            }
        }

        return lines.joined(separator: "\n") + "\n"
    }

    private enum MonitorField {
        case enabled
        case video
        case sourceVideo
    }

    private static func parseMonitorKey(_ rawKey: String) -> (String, MonitorField)? {
        let prefix = "monitor."
        let lower = rawKey.lowercased()
        guard lower.hasPrefix(prefix) else { return nil }

        let suffixEnabled = ".enabled"
        let suffixSourceVideo = ".source_video"
        let suffixVideo = ".video"

        let startIdx = rawKey.index(rawKey.startIndex, offsetBy: prefix.count)
        if lower.hasSuffix(suffixEnabled) {
            let endIdx = rawKey.index(rawKey.endIndex, offsetBy: -suffixEnabled.count)
            guard startIdx < endIdx else { return nil }
            let displayKey = String(rawKey[startIdx..<endIdx])
            return (displayKey, .enabled)
        } else if lower.hasSuffix(suffixSourceVideo) {
            let endIdx = rawKey.index(rawKey.endIndex, offsetBy: -suffixSourceVideo.count)
            guard startIdx < endIdx else { return nil }
            let displayKey = String(rawKey[startIdx..<endIdx])
            return (displayKey, .sourceVideo)
        } else if lower.hasSuffix(suffixVideo) {
            let endIdx = rawKey.index(rawKey.endIndex, offsetBy: -suffixVideo.count)
            guard startIdx < endIdx else { return nil }
            let displayKey = String(rawKey[startIdx..<endIdx])
            return (displayKey, .video)
        }
        return nil
    }

    private static func parseBool(_ raw: String) -> Bool {
        let lower = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if lower == "0" || lower == "false" || lower == "no" {
            return false
        }
        if lower == "1" || lower == "true" || lower == "yes" {
            return true
        }
        return lower != "0"
    }
}
