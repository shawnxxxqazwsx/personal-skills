import Foundation

public enum LoginItemError: Error, LocalizedError, Equatable, Sendable {
    case emptyPath
    case executableNotFound(String)

    public var errorDescription: String? {
        switch self {
        case .emptyPath:
            return "应用路径为空，无法创建开机自启项。"
        case .executableNotFound(let path):
            return "未找到可执行文件：\(path)"
        }
    }
}

public final class LoginItemManager: Sendable {
    public static let label = "com.shawn.LiteVideoWallpaper"

    public static var defaultPlistURL: URL {
        URL(fileURLWithPath: NSHomeDirectory())
            .appendingPathComponent("Library/LaunchAgents", isDirectory: true)
            .appendingPathComponent("\(label).plist", isDirectory: false)
    }

    public static let shared = LoginItemManager()

    public let plistURL: URL

    public init(plistURL: URL = LoginItemManager.defaultPlistURL) {
        self.plistURL = plistURL
    }

    public var isEnabled: Bool {
        FileManager.default.fileExists(atPath: plistURL.path)
    }

    public func setEnabled(_ enabled: Bool, appPath: String) throws {
        if enabled {
            let normalized = Self.normalizePath(appPath)
            guard !normalized.isEmpty else {
                throw LoginItemError.emptyPath
            }
            let executablePath = Self.resolvedExecutablePath(from: normalized)
            if !normalized.hasSuffix(".app") && !FileManager.default.fileExists(atPath: executablePath) {
                throw LoginItemError.executableNotFound(executablePath)
            }

            let parentDir = plistURL.deletingLastPathComponent()
            try FileManager.default.createDirectory(
                at: parentDir,
                withIntermediateDirectories: true,
                attributes: nil
            )
            let data = try buildPlistData(appPath: normalized)
            try data.write(to: plistURL, options: .atomic)
        } else {
            if FileManager.default.fileExists(atPath: plistURL.path) {
                try FileManager.default.removeItem(at: plistURL)
            }
        }
    }

    public func buildPlistDictionary(appPath: String) -> [String: Any] {
        let executablePath = Self.resolvedExecutablePath(from: appPath)
        return [
            "Label": Self.label,
            "ProgramArguments": [executablePath],
            "RunAtLoad": true,
            "KeepAlive": false,
            "ProcessType": "Interactive",
            "LimitLoadToSessionType": "Aqua"
        ]
    }

    public func buildPlistData(appPath: String) throws -> Data {
        let dict = buildPlistDictionary(appPath: appPath)
        return try PropertyListSerialization.data(
            fromPropertyList: dict,
            format: .xml,
            options: 0
        )
    }

    public static func normalizePath(_ appPath: String) -> String {
        var normalized = appPath.trimmingCharacters(in: .whitespacesAndNewlines)
        while normalized.count > 1 && normalized.hasSuffix("/") {
            normalized.removeLast()
        }
        return normalized
    }

    public static func resolvedExecutablePath(from appPath: String) -> String {
        let normalized = normalizePath(appPath)
        if normalized.hasSuffix(".app") {
            return (normalized as NSString).appendingPathComponent("Contents/MacOS/LiteVideoWallpaper")
        }
        return normalized
    }

    public static var isEnabled: Bool {
        shared.isEnabled
    }

    public static func setEnabled(_ enabled: Bool, appPath: String) throws {
        try shared.setEnabled(enabled, appPath: appPath)
    }
}
