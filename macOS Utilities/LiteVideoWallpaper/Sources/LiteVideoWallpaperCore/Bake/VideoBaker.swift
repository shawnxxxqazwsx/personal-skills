import AVFoundation
import CoreGraphics
import CryptoKit
import Darwin
import Foundation

// MARK: - Public Models

public struct VideoProbeInfo: Equatable, Sendable {
    public let width: Int
    public let height: Int
    public let durationSeconds: Double
    public let fps: Double
    public let comment: String
    public let isBaked: Bool

    public init(
        width: Int,
        height: Int,
        durationSeconds: Double,
        fps: Double,
        comment: String,
        isBaked: Bool
    ) {
        self.width = width
        self.height = height
        self.durationSeconds = durationSeconds
        self.fps = fps
        self.comment = comment
        self.isBaked = isBaked
    }
}

public struct BakeTargetGeometry: Equatable, Sendable {
    public let cropX: Int
    public let cropY: Int
    public let cropWidth: Int
    public let cropHeight: Int
    public let outWidth: Int
    public let outHeight: Int
    public let needsCrop: Bool
    public let needsScale: Bool

    public init(
        cropX: Int,
        cropY: Int,
        cropWidth: Int,
        cropHeight: Int,
        outWidth: Int,
        outHeight: Int,
        needsCrop: Bool,
        needsScale: Bool
    ) {
        self.cropX = cropX
        self.cropY = cropY
        self.cropWidth = cropWidth
        self.cropHeight = cropHeight
        self.outWidth = outWidth
        self.outHeight = outHeight
        self.needsCrop = needsCrop
        self.needsScale = needsScale
    }
}

public struct BakeResult: Equatable, Sendable {
    public let outputPath: String
    public let cacheHit: Bool
    public let effectiveFadeSeconds: Double
    public let geometry: BakeTargetGeometry
    public let encoderUsed: String
    public let elapsedSeconds: Double

    public init(
        outputPath: String,
        cacheHit: Bool,
        effectiveFadeSeconds: Double,
        geometry: BakeTargetGeometry,
        encoderUsed: String,
        elapsedSeconds: Double
    ) {
        self.outputPath = outputPath
        self.cacheHit = cacheHit
        self.effectiveFadeSeconds = effectiveFadeSeconds
        self.geometry = geometry
        self.encoderUsed = encoderUsed
        self.elapsedSeconds = elapsedSeconds
    }
}

public enum VideoBakerError: Error, LocalizedError, Equatable, Sendable {
    case sourceNotFound(String)
    case ffmpegNotFound
    case probeFailed(String)
    case cancelled
    case encodeFailed(exitCode: Int32, message: String)

    public var errorDescription: String? {
        switch self {
        case .sourceNotFound(let path):
            return "源视频文件不存在: \(path)"
        case .ffmpegNotFound:
            return "未找到 ffmpeg 可执行文件（请安装 Homebrew ffmpeg 或内置至应用 Resources）"
        case .probeFailed(let detail):
            return "读取视频元数据失败: \(detail)"
        case .cancelled:
            return "已取消视频烘焙"
        case .encodeFailed(let exitCode, let message):
            if message.isEmpty {
                return "FFmpeg 编码失败 (退出码 \(exitCode))"
            }
            return "FFmpeg 编码失败 (退出码 \(exitCode)): \(message)"
        }
    }
}

public final class VideoBakeTask: @unchecked Sendable {
    private let lock = NSLock()
    private var cancelled = false
    private weak var activeProcess: Process?

    internal init() {}

    public var isCancelled: Bool {
        lock.lock()
        defer { lock.unlock() }
        return cancelled
    }

    public func cancel() {
        let processToStop: Process?
        lock.lock()
        cancelled = true
        processToStop = activeProcess
        lock.unlock()

        if let proc = processToStop, proc.isRunning {
            proc.terminate()
        }
    }

    internal func attach(process: Process?) {
        let shouldTerminate: Bool
        lock.lock()
        activeProcess = process
        shouldTerminate = cancelled
        lock.unlock()

        if shouldTerminate, let proc = process, proc.isRunning {
            proc.terminate()
        }
    }
}

// MARK: - VideoBaker

public enum VideoBaker {
    public static let bakedCommentTag = "LiteVideoWallpaper_Baked_Seamless"

    public static var defaultCacheDirectoryURL: URL {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support", isDirectory: true)
        return appSupport
            .appendingPathComponent("LiteVideoWallpaper", isDirectory: true)
            .appendingPathComponent("BakedCache", isDirectory: true)
    }

    // MARK: - Discovery & Path Classification

    /// Builds the deduplicated list of candidate `ffmpeg` executable paths in priority order.
    public static func ffmpegCandidatePaths(
        extraSearchPaths: [String] = [],
        homeDirectoryURL: URL = FileManager.default.homeDirectoryForCurrentUser,
        pathEnvironment: String? = ProcessInfo.processInfo.environment["PATH"],
        bundleResourceURL: URL? = Bundle.main.resourceURL,
        bundleURL: URL = Bundle.main.bundleURL
    ) -> [String] {
        let fm = FileManager.default
        var candidates: [String] = []

        for raw in extraSearchPaths {
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { continue }
            var isDir: ObjCBool = false
            if fm.fileExists(atPath: trimmed, isDirectory: &isDir), isDir.boolValue {
                candidates.append(URL(fileURLWithPath: trimmed).appendingPathComponent("ffmpeg").path)
            } else {
                candidates.append(trimmed)
            }
        }

        if let bundleResourceURL {
            candidates.append(bundleResourceURL.appendingPathComponent("ffmpeg").path)
        }
        candidates.append(bundleURL.appendingPathComponent("Contents/Resources/ffmpeg").path)

        // Common system and user-local install paths (Finder/LaunchServices inherits minimal PATH).
        candidates.append("/opt/homebrew/bin/ffmpeg")
        candidates.append("/usr/local/bin/ffmpeg")
        candidates.append(homeDirectoryURL.appendingPathComponent(".local/bin/ffmpeg").path)
        candidates.append(homeDirectoryURL.appendingPathComponent("bin/ffmpeg").path)
        candidates.append("/opt/local/bin/ffmpeg")

        if let pathEnvironment {
            for entry in pathEnvironment.split(separator: ":") {
                let dir = String(entry).trimmingCharacters(in: .whitespacesAndNewlines)
                guard !dir.isEmpty else { continue }
                candidates.append(URL(fileURLWithPath: dir).appendingPathComponent("ffmpeg").path)
            }
        }

        var seen = Set<String>()
        var unique: [String] = []
        for candidate in candidates {
            let standardized = URL(fileURLWithPath: candidate).standardizedFileURL.path
            if seen.insert(standardized).inserted {
                unique.append(standardized)
            }
        }
        return unique
    }

    public static func findFFmpegPath(extraSearchPaths: [String] = []) -> String? {
        let fm = FileManager.default
        for candidate in ffmpegCandidatePaths(extraSearchPaths: extraSearchPaths) {
            if fm.isExecutableFile(atPath: candidate) {
                return candidate
            }
        }
        return nil
    }

    public static func isLikelyBakedPath(_ path: String) -> Bool {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }

        let standardized = URL(fileURLWithPath: trimmed).standardizedFileURL.path
        let lowerPath = standardized.lowercased()
        let cachePrefix = defaultCacheDirectoryURL.standardizedFileURL.path.lowercased()
        if lowerPath.hasPrefix(cachePrefix) || lowerPath.contains("/bakedcache/") || lowerPath.contains("\\bakedcache\\") {
            return true
        }

        let name = URL(fileURLWithPath: standardized).deletingPathExtension().lastPathComponent
        let lowerName = name.lowercased()
        if lowerName.contains("_baked_")
            || name.localizedCaseInsensitiveContains("无缝循环")
            || lowerName.contains("_ol1000_")
            || lowerName.contains("_ol500_") {
            return true
        }
        return false
    }

    public static func detectBakedOverlapSeconds(path: String) -> Double {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return 0.0 }

        let name = URL(fileURLWithPath: trimmed).lastPathComponent
        let lower = name.lowercased()
        if lower.contains("_ol1000_") || name.localizedCaseInsensitiveContains("无缝循环") {
            return 1.0
        }
        if lower.contains("_ol500_") {
            return 0.5
        }
        return 0.0
    }

    // MARK: - Pure Math & Cache Naming

    public static func computeEffectiveFadeSeconds(durationSeconds: Double, requestedMs: Int) -> Double {
        guard requestedMs > 0, durationSeconds.isFinite, durationSeconds > 1.2 else {
            return 0.0
        }
        let req = Double(requestedMs) / 1000.0
        let maxSafe = max(0.0, (durationSeconds - 0.6) * 0.35)
        let eff = min(req, maxSafe)
        return eff >= 0.1 ? (eff * 1000.0).rounded() / 1000.0 : 0.0
    }

    public static func computeTargetGeometry(
        sourceWidth: Int,
        sourceHeight: Int,
        targetWidth: Int,
        targetHeight: Int
    ) -> BakeTargetGeometry {
        let srcW = max(2, sourceWidth)
        let srcH = max(2, sourceHeight)
        let monW = (targetWidth > 0 && targetHeight > 0) ? targetWidth : srcW
        let monH = (targetWidth > 0 && targetHeight > 0) ? targetHeight : srcH

        let monAspect = Double(monW) / Double(monH)
        let srcAspect = Double(srcW) / Double(srcH)

        var cropW: Int
        var cropH: Int
        if srcAspect > monAspect + 0.001 {
            cropH = srcH
            cropW = Int((Double(srcH) * monAspect).rounded())
        } else if srcAspect < monAspect - 0.001 {
            cropW = srcW
            cropH = Int((Double(srcW) / monAspect).rounded())
        } else {
            cropW = srcW
            cropH = srcH
        }

        cropW = makeEven(max(2, min(srcW, cropW)))
        cropH = makeEven(max(2, min(srcH, cropH)))
        let cropX = makeEven(max(0, (srcW - cropW) / 2))
        let cropY = makeEven(max(0, (srcH - cropH) / 2))

        let outW: Int
        let outH: Int
        // Never upscale beyond cropped source resolution.
        if cropW > monW || cropH > monH {
            outW = makeEven(max(2, monW))
            outH = makeEven(max(2, monH))
        } else {
            outW = cropW
            outH = cropH
        }

        let needsCrop = (cropX != 0 || cropY != 0 || cropW != srcW || cropH != srcH)
        let needsScale = (outW != cropW || outH != cropH)

        return BakeTargetGeometry(
            cropX: cropX,
            cropY: cropY,
            cropWidth: cropW,
            cropHeight: cropH,
            outWidth: outW,
            outHeight: outH,
            needsCrop: needsCrop,
            needsScale: needsScale
        )
    }

    public static func computeCacheOutputPath(
        sourcePath: String,
        outWidth: Int,
        outHeight: Int,
        effectiveFadeMs: Int,
        cacheDirectory: URL = defaultCacheDirectoryURL
    ) -> String {
        let standardized = URL(fileURLWithPath: sourcePath).standardizedFileURL
        let attrs = try? FileManager.default.attributesOfItem(atPath: standardized.path)
        let fileSize = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
        let mtimeMicros: Int64
        if let modDate = attrs?[.modificationDate] as? Date {
            mtimeMicros = Int64((modDate.timeIntervalSince1970 * 1_000_000.0).rounded())
        } else {
            mtimeMicros = 0
        }

        let signature = "\(standardized.path.lowercased())|\(fileSize)|\(mtimeMicros)|\(outWidth)x\(outHeight)|\(effectiveFadeMs)|macos_seamless_v1"
        let digest = SHA256.hash(data: Data(signature.utf8))
        let hash8 = digest.prefix(4).map { String(format: "%02x", $0) }.joined()

        let rawName = standardized.deletingPathExtension().lastPathComponent
        let safeName = sanitizeFileStem(rawName)
        let fadeTag = formatFadeTag(effectiveFadeMs: effectiveFadeMs)
        let fileName = "\(safeName)_\(outWidth)x\(outHeight)_\(fadeTag)_baked_\(hash8).mp4"

        return cacheDirectory.appendingPathComponent(fileName, isDirectory: false).path
    }

    // MARK: - Probing (AVURLAsset)

    public static func probeVideo(at path: String) -> VideoProbeInfo? {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, FileManager.default.fileExists(atPath: trimmed) else {
            return nil
        }

        let url = URL(fileURLWithPath: trimmed)
        let box = ProbeResultBox()
        let semaphore = DispatchSemaphore(value: 0)

        Task.detached(priority: .userInitiated) {
            let result = await probeVideoAsync(url: url, rawPath: trimmed)
            box.set(result)
            semaphore.signal()
        }

        let waitResult = semaphore.wait(timeout: .now() + 8.0)
        guard waitResult == .success else {
            return nil
        }
        return box.get()
    }

    private static func probeVideoAsync(url: URL, rawPath: String) async -> VideoProbeInfo? {
        let asset = AVURLAsset(
            url: url,
            options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
        )

        do {
            let videoTracks = try await asset.loadTracks(withMediaType: .video)
            guard let videoTrack = videoTracks.first else {
                return nil
            }

            let durationCM = try await asset.load(.duration)
            let durationSeconds = durationCM.seconds
            guard durationSeconds.isFinite, durationSeconds > 0.1 else {
                return nil
            }

            let naturalSize = try await videoTrack.load(.naturalSize)
            let preferredTransform = try await videoTrack.load(.preferredTransform)
            let transformedRect = CGRect(origin: .zero, size: naturalSize).applying(preferredTransform)
            let width = Int(abs(transformedRect.width).rounded())
            let height = Int(abs(transformedRect.height).rounded())
            guard width > 0, height > 0 else {
                return nil
            }

            let rawFps = Double(try await videoTrack.load(.nominalFrameRate))
            let fps = (rawFps.isFinite && rawFps > 1.0 && rawFps <= 240.0) ? rawFps : 30.0

            let comment = await extractCommentMetadata(from: asset)
            let isBaked = comment.localizedCaseInsensitiveContains(bakedCommentTag)
                || comment.localizedCaseInsensitiveContains("LiteVideoWallpaper_Baked_")
                || isLikelyBakedPath(rawPath)

            return VideoProbeInfo(
                width: width,
                height: height,
                durationSeconds: durationSeconds,
                fps: fps,
                comment: comment,
                isBaked: isBaked
            )
        } catch {
            return nil
        }
    }

    private static func extractCommentMetadata(from asset: AVURLAsset) async -> String {
        var allItems: [AVMetadataItem] = []
        if let metadata = try? await asset.load(.metadata) {
            allItems.append(contentsOf: metadata)
        }
        if let common = try? await asset.load(.commonMetadata) {
            allItems.append(contentsOf: common)
        }

        // Prefer explicit comment metadata items first.
        for item in allItems {
            let isCommentIdentifier = item.identifier == .iTunesMetadataUserComment
                || item.identifier == .quickTimeMetadataComment
                || item.identifier == .quickTimeUserDataComment
                || item.identifier == .commonIdentifierDescription
            let isCommentCommonKey = item.commonKey == .commonKeyDescription
            let rawId = item.identifier?.rawValue.lowercased() ?? ""
            let rawKey = (item.key as? String)?.lowercased() ?? ""
            let matchesTag = isCommentIdentifier || isCommentCommonKey
                || rawId.contains("cmt") || rawId.contains("comment")
                || rawKey.contains("cmt") || rawKey.contains("comment")

            if matchesTag,
               let value = try? await item.load(.stringValue),
               !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return value
            }
        }

        // Fallback: scan any string metadata carrying our baked tag.
        for item in allItems {
            if let value = try? await item.load(.stringValue),
               value.localizedCaseInsensitiveContains("LiteVideoWallpaper_Baked_") {
                return value
            }
        }
        return ""
    }

    // MARK: - Baking Entry Points

    @discardableResult
    public static func bake(
        sourcePath: String,
        targetWidth: Int,
        targetHeight: Int,
        requestedFadeMs: Int,
        cacheDirectory: URL = defaultCacheDirectoryURL,
        onProgress: (@Sendable (Double, String) -> Void)? = nil,
        onCompletion: @escaping @Sendable (Result<BakeResult, Error>) -> Void
    ) -> VideoBakeTask {
        let task = VideoBakeTask()
        DispatchQueue.global(qos: .utility).async {
            do {
                let result = try performBake(
                    sourcePath: sourcePath,
                    targetWidth: targetWidth,
                    targetHeight: targetHeight,
                    requestedFadeMs: requestedFadeMs,
                    cacheDirectory: cacheDirectory,
                    task: task,
                    onProgress: onProgress
                )
                onCompletion(.success(result))
            } catch {
                onCompletion(.failure(error))
            }
        }
        return task
    }

    public static func bakeSynchronously(
        sourcePath: String,
        targetWidth: Int,
        targetHeight: Int,
        requestedFadeMs: Int,
        cacheDirectory: URL = defaultCacheDirectoryURL
    ) throws -> BakeResult {
        try performBake(
            sourcePath: sourcePath,
            targetWidth: targetWidth,
            targetHeight: targetHeight,
            requestedFadeMs: requestedFadeMs,
            cacheDirectory: cacheDirectory,
            task: nil,
            onProgress: nil
        )
    }

    // MARK: - Core Baking Pipeline

    private enum EncoderProfile: CaseIterable {
        case hevcVideoToolbox
        case h264VideoToolbox
        case libx264

        var name: String {
            switch self {
            case .hevcVideoToolbox: return "hevc_videotoolbox"
            case .h264VideoToolbox: return "h264_videotoolbox"
            case .libx264: return "libx264"
            }
        }

        func encoderArguments(gop: Int) -> [String] {
            switch self {
            case .hevcVideoToolbox:
                return [
                    "-c:v", "hevc_videotoolbox",
                    "-tag:v", "hvc1",
                    "-q:v", "65",
                    "-bf", "0",
                    "-g", "\(gop)",
                    "-pix_fmt", "yuv420p"
                ]
            case .h264VideoToolbox:
                return [
                    "-c:v", "h264_videotoolbox",
                    "-q:v", "65",
                    "-bf", "0",
                    "-g", "\(gop)",
                    "-profile:v", "high",
                    "-pix_fmt", "yuv420p"
                ]
            case .libx264:
                return [
                    "-c:v", "libx264",
                    "-preset", "medium",
                    "-crf", "19",
                    "-pix_fmt", "yuv420p",
                    "-profile:v", "high",
                    "-x264-params", "ref=2:bframes=0:keyint=\(gop):min-keyint=\(gop):scenecut=0"
                ]
            }
        }
    }

    private static func performBake(
        sourcePath: String,
        targetWidth: Int,
        targetHeight: Int,
        requestedFadeMs: Int,
        cacheDirectory: URL,
        task: VideoBakeTask?,
        onProgress: (@Sendable (Double, String) -> Void)?
    ) throws -> BakeResult {
        let startTime = CFAbsoluteTimeGetCurrent()
        let fm = FileManager.default

        let trimmedSource = sourcePath.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedSource.isEmpty, fm.fileExists(atPath: trimmedSource) else {
            throw VideoBakerError.sourceNotFound(trimmedSource)
        }

        if task?.isCancelled == true {
            throw VideoBakerError.cancelled
        }

        guard let probe = probeVideo(at: trimmedSource) else {
            throw VideoBakerError.probeFailed(trimmedSource)
        }

        let geometry = computeTargetGeometry(
            sourceWidth: probe.width,
            sourceHeight: probe.height,
            targetWidth: targetWidth,
            targetHeight: targetHeight
        )
        let effectiveFadeSec = computeEffectiveFadeSeconds(
            durationSeconds: probe.durationSeconds,
            requestedMs: requestedFadeMs
        )
        let effectiveFadeMs = Int((effectiveFadeSec * 1000.0).rounded())

        try fm.createDirectory(at: cacheDirectory, withIntermediateDirectories: true)
        let dstPath = computeCacheOutputPath(
            sourcePath: trimmedSource,
            outWidth: geometry.outWidth,
            outHeight: geometry.outHeight,
            effectiveFadeMs: effectiveFadeMs,
            cacheDirectory: cacheDirectory
        )

        if let existingSize = fileSizeBytes(atPath: dstPath), existingSize > 4096 {
            onProgress?(1.0, "已命中本地烘焙缓存")
            return BakeResult(
                outputPath: dstPath,
                cacheHit: true,
                effectiveFadeSeconds: effectiveFadeSec,
                geometry: geometry,
                encoderUsed: "cache",
                elapsedSeconds: max(0.0, CFAbsoluteTimeGetCurrent() - startTime)
            )
        }

        guard let ffmpegPath = findFFmpegPath() else {
            throw VideoBakerError.ffmpegNotFound
        }

        let gop = max(60, min(300, Int((probe.fps * 5.0).rounded())))
        let expectedOutDuration = effectiveFadeSec > 0.05
            ? max(0.5, probe.durationSeconds - effectiveFadeSec)
            : probe.durationSeconds
        let filterComplex = buildFilterComplex(
            geometry: geometry,
            durationSeconds: probe.durationSeconds,
            fps: probe.fps,
            effectiveFadeSeconds: effectiveFadeSec
        )

        let tmpPath = "\(dstPath).\(UUID().uuidString).tmp.mp4"
        var lastError: VideoBakerError = .encodeFailed(exitCode: -1, message: "无可用编码器")

        for encoder in EncoderProfile.allCases {
            if task?.isCancelled == true {
                try? fm.removeItem(atPath: tmpPath)
                throw VideoBakerError.cancelled
            }

            try? fm.removeItem(atPath: tmpPath)

            var args: [String] = [
                "-y",
                "-v", "error",
                "-progress", "pipe:1",
                "-nostats",
                "-i", trimmedSource,
                "-filter_complex", filterComplex,
                "-map", "[v]"
            ]
            args.append(contentsOf: encoder.encoderArguments(gop: gop))
            args.append(contentsOf: [
                "-movflags", "+faststart",
                "-an",
                "-metadata", "comment=\(bakedCommentTag)",
                tmpPath
            ])

            do {
                try runFFmpegProcess(
                    ffmpegPath: ffmpegPath,
                    arguments: args,
                    tmpPath: tmpPath,
                    geometry: geometry,
                    effectiveFadeSeconds: effectiveFadeSec,
                    expectedOutDuration: expectedOutDuration,
                    encoderName: encoder.name,
                    task: task,
                    onProgress: onProgress
                )

                // Single POSIX atomic rename into final cache path (same directory/filesystem, zero TOCTOU).
                if Darwin.rename(tmpPath, dstPath) != 0 {
                    let code = errno
                    let errMessage = String(cString: strerror(code))
                    throw VideoBakerError.encodeFailed(exitCode: code, message: "原子落盘失败: \(errMessage)")
                }

                onProgress?(1.0, "烘焙完成")
                return BakeResult(
                    outputPath: dstPath,
                    cacheHit: false,
                    effectiveFadeSeconds: effectiveFadeSec,
                    geometry: geometry,
                    encoderUsed: encoder.name,
                    elapsedSeconds: max(0.0, CFAbsoluteTimeGetCurrent() - startTime)
                )
            } catch let bakerError as VideoBakerError {
                try? fm.removeItem(atPath: tmpPath)
                if bakerError == .cancelled {
                    throw VideoBakerError.cancelled
                }
                lastError = bakerError
            } catch {
                try? fm.removeItem(atPath: tmpPath)
                lastError = .encodeFailed(exitCode: -1, message: error.localizedDescription)
            }
        }

        throw lastError
    }

    private static func buildFilterComplex(
        geometry: BakeTargetGeometry,
        durationSeconds: Double,
        fps: Double,
        effectiveFadeSeconds: Double
    ) -> String {
        var preSteps: [String] = []
        if geometry.needsCrop {
            preSteps.append("crop=\(geometry.cropWidth):\(geometry.cropHeight):\(geometry.cropX):\(geometry.cropY)")
        }
        if geometry.needsScale {
            preSteps.append("scale=\(geometry.outWidth):\(geometry.outHeight):flags=lanczos")
        }
        let basePrefix = preSteps.isEmpty ? "" : (preSteps.joined(separator: ",") + ",")

        if effectiveFadeSeconds > 0.05 {
            let offset = max(0.1, durationSeconds - 2.0 * effectiveFadeSeconds)
            let fpsStr = formatDecimal(fps)
            let fadeStr = formatDecimal(effectiveFadeSeconds)
            let durStr = formatDecimal(durationSeconds)
            let offsetStr = formatDecimal(offset)
            return "[0:v]\(basePrefix)fps=\(fpsStr),split[main][head];"
                + "[main]trim=start=\(fadeStr):end=\(durStr),setpts=PTS-STARTPTS[m];"
                + "[head]trim=start=0:end=\(fadeStr),setpts=PTS-STARTPTS[h];"
                + "[m][h]xfade=transition=fade:duration=\(fadeStr):offset=\(offsetStr),format=yuv420p[v]"
        } else {
            return "[0:v]\(basePrefix)format=yuv420p[v]"
        }
    }

    private static func runFFmpegProcess(
        ffmpegPath: String,
        arguments: [String],
        tmpPath: String,
        geometry: BakeTargetGeometry,
        effectiveFadeSeconds: Double,
        expectedOutDuration: Double,
        encoderName: String,
        task: VideoBakeTask?,
        onProgress: (@Sendable (Double, String) -> Void)?
    ) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: ffmpegPath)
        process.arguments = arguments
        process.qualityOfService = .utility

        let stdoutPipe = Pipe()
        let stderrPipe = Pipe()
        process.standardOutput = stdoutPipe
        process.standardError = stderrPipe
        process.standardInput = FileHandle.nullDevice

        let fadeLabel = formatFadeTag(effectiveFadeMs: Int((effectiveFadeSeconds * 1000.0).rounded()))
        let ioGroup = DispatchGroup()
        let stderrCollector = StderrCollector()
        let stdoutParser = ProgressLineParser(
            encoderName: encoderName,
            geometry: geometry,
            fadeLabel: fadeLabel,
            expectedOutDuration: expectedOutDuration,
            onProgress: onProgress
        )

        let stdoutReadHandle = stdoutPipe.fileHandleForReading
        let stderrReadHandle = stderrPipe.fileHandleForReading
        let stdoutDone = AtomicFlag()
        let stderrDone = AtomicFlag()

        ioGroup.enter()
        stdoutReadHandle.readabilityHandler = { handle in
            let chunk = (try? handle.read(upToCount: 4096)) ?? Data()
            if chunk.isEmpty {
                handle.readabilityHandler = nil
                if stdoutDone.setOnce() {
                    ioGroup.leave()
                }
            } else {
                stdoutParser.append(chunk)
            }
        }

        ioGroup.enter()
        stderrReadHandle.readabilityHandler = { handle in
            let chunk = (try? handle.read(upToCount: 4096)) ?? Data()
            if chunk.isEmpty {
                handle.readabilityHandler = nil
                if stderrDone.setOnce() {
                    ioGroup.leave()
                }
            } else {
                stderrCollector.append(chunk)
            }
        }

        do {
            try process.run()
        } catch {
            stdoutReadHandle.readabilityHandler = nil
            stderrReadHandle.readabilityHandler = nil
            if stdoutDone.setOnce() { ioGroup.leave() }
            if stderrDone.setOnce() { ioGroup.leave() }
            try? stdoutReadHandle.close()
            try? stderrReadHandle.close()
            try? stdoutPipe.fileHandleForWriting.close()
            try? stderrPipe.fileHandleForWriting.close()
            throw VideoBakerError.encodeFailed(exitCode: -1, message: error.localizedDescription)
        }

        // Close parent's write ends immediately after spawn so read ends receive EOF on child exit.
        try? stdoutPipe.fileHandleForWriting.close()
        try? stderrPipe.fileHandleForWriting.close()

        var pipesDrainedCleanly = false
        task?.attach(process: process)
        defer {
            task?.attach(process: nil)
            stdoutReadHandle.readabilityHandler = nil
            stderrReadHandle.readabilityHandler = nil
            if stdoutDone.setOnce() { ioGroup.leave() }
            if stderrDone.setOnce() { ioGroup.leave() }
            if pipesDrainedCleanly {
                try? stdoutReadHandle.close()
                try? stderrReadHandle.close()
            }
        }

        process.waitUntilExit()
        pipesDrainedCleanly = (ioGroup.wait(timeout: .now() + 2.0) == .success)
        stdoutReadHandle.readabilityHandler = nil
        stderrReadHandle.readabilityHandler = nil

        if task?.isCancelled == true {
            throw VideoBakerError.cancelled
        }

        let outputSize = fileSizeBytes(atPath: tmpPath) ?? 0
        if process.terminationStatus != 0 || outputSize <= 4096 {
            let errText = stderrCollector.stringValue()
            throw VideoBakerError.encodeFailed(
                exitCode: process.terminationStatus,
                message: errText.isEmpty ? "输出文件无效或过小 (\(outputSize) bytes)" : errText
            )
        }
    }

    // MARK: - Internal Helpers

    private static func makeEven(_ value: Int) -> Int {
        value & ~1
    }

    private static func fileSizeBytes(atPath path: String) -> Int64? {
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: path),
              let number = attrs[.size] as? NSNumber else {
            return nil
        }
        return number.int64Value
    }

    private static func sanitizeFileStem(_ raw: String) -> String {
        let forbidden = CharacterSet(charactersIn: "/\\:*?\"<>|").union(.controlCharacters)
        let cleaned = raw.unicodeScalars
            .filter { !forbidden.contains($0) }
            .map(Character.init)
        var result = String(cleaned).trimmingCharacters(in: .whitespacesAndNewlines)
        if result.count > 40 {
            result = String(result.prefix(40))
        }
        return result.isEmpty ? "wallpaper" : result
    }

    private static func formatFadeTag(effectiveFadeMs: Int) -> String {
        guard effectiveFadeMs > 0 else { return "0s" }
        let seconds = Double(effectiveFadeMs) / 1000.0
        let formatted = String(format: "%.1f", seconds)
        if formatted.hasSuffix(".0") {
            return String(formatted.dropLast(2)) + "s"
        }
        return formatted + "s"
    }

    private static func formatDecimal(_ value: Double) -> String {
        let formatted = String(format: "%.3f", value)
        var trimmed = formatted
        while trimmed.contains(".") && trimmed.hasSuffix("0") {
            trimmed.removeLast()
        }
        if trimmed.hasSuffix(".") {
            trimmed.removeLast()
        }
        return trimmed
    }
}

// MARK: - Thread-Safe Internal Helpers

private final class ProbeResultBox: @unchecked Sendable {
    private let lock = NSLock()
    private var value: VideoProbeInfo?

    func set(_ newValue: VideoProbeInfo?) {
        lock.lock()
        value = newValue
        lock.unlock()
    }

    func get() -> VideoProbeInfo? {
        lock.lock()
        defer { lock.unlock() }
        return value
    }
}

private final class AtomicFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var triggered = false

    func setOnce() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if triggered {
            return false
        }
        triggered = true
        return true
    }
}

private final class ProgressLineParser: @unchecked Sendable {
    private let lock = NSLock()
    private var pendingBuffer = Data()
    private let encoderName: String
    private let geometry: BakeTargetGeometry
    private let fadeLabel: String
    private let expectedOutDuration: Double
    private let onProgress: (@Sendable (Double, String) -> Void)?

    init(
        encoderName: String,
        geometry: BakeTargetGeometry,
        fadeLabel: String,
        expectedOutDuration: Double,
        onProgress: (@Sendable (Double, String) -> Void)?
    ) {
        self.encoderName = encoderName
        self.geometry = geometry
        self.fadeLabel = fadeLabel
        self.expectedOutDuration = expectedOutDuration
        self.onProgress = onProgress
    }

    func append(_ chunk: Data) {
        var updates: [(Double, String)] = []
        lock.lock()
        pendingBuffer.append(chunk)
        while let newlineIndex = pendingBuffer.firstIndex(of: 0x0A) {
            let lineData = pendingBuffer.prefix(upTo: newlineIndex)
            pendingBuffer.removeSubrange(...newlineIndex)
            guard var line = String(data: lineData, encoding: .utf8) else { continue }
            if line.hasSuffix("\r") {
                line.removeLast()
            }
            if line.hasPrefix("out_time_us="),
               let us = Int64(line.dropFirst("out_time_us=".count)),
               us >= 0 {
                let sec = Double(us) / 1_000_000.0
                let pct = min(0.99, max(0.0, sec / max(0.1, expectedOutDuration)))
                let msg = String(
                    format: "正在使用 %@ 编码 %dx%d · %@ 无缝循环 (%.1fs / %.1fs)",
                    encoderName,
                    geometry.outWidth,
                    geometry.outHeight,
                    fadeLabel,
                    min(sec, expectedOutDuration),
                    expectedOutDuration
                )
                updates.append((pct, msg))
            }
        }
        lock.unlock()

        for (pct, msg) in updates {
            onProgress?(pct, msg)
        }
    }
}

private final class StderrCollector: @unchecked Sendable {
    private let lock = NSLock()
    private var data = Data()
    private let maxBytes = 4096

    func append(_ chunk: Data) {
        lock.lock()
        defer { lock.unlock() }
        guard data.count < maxBytes else { return }
        let remaining = maxBytes - data.count
        data.append(chunk.prefix(remaining))
    }

    func stringValue() -> String {
        lock.lock()
        defer { lock.unlock() }
        return String(data: data, encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    }
}
