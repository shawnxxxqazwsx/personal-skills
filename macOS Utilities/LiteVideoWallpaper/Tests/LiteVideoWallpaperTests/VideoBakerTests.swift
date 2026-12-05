import AVFoundation
import Foundation
import XCTest
@testable import LiteVideoWallpaperCore

final class VideoBakerTests: XCTestCase {
    private var tempDir: URL!

    override func setUpWithError() throws {
        try super.setUpWithError()
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("VideoBakerTests-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        if let tempDir, FileManager.default.fileExists(atPath: tempDir.path) {
            try? FileManager.default.removeItem(at: tempDir)
        }
        try super.tearDownWithError()
    }

    // MARK: - Geometry Tests

    func testComputeTargetGeometryNeverUpscalesAndCenterCrops() {
        // 1080p source on 1440p monitor: same aspect, never upscale.
        let noUpscale = VideoBaker.computeTargetGeometry(
            sourceWidth: 1920,
            sourceHeight: 1080,
            targetWidth: 2560,
            targetHeight: 1440
        )
        XCTAssertEqual(noUpscale.cropX, 0)
        XCTAssertEqual(noUpscale.cropY, 0)
        XCTAssertEqual(noUpscale.cropWidth, 1920)
        XCTAssertEqual(noUpscale.cropHeight, 1080)
        XCTAssertEqual(noUpscale.outWidth, 1920)
        XCTAssertEqual(noUpscale.outHeight, 1080)
        XCTAssertFalse(noUpscale.needsCrop)
        XCTAssertFalse(noUpscale.needsScale)

        // 4K source on 1080p monitor: same aspect, downscale only.
        let downscaleOnly = VideoBaker.computeTargetGeometry(
            sourceWidth: 3840,
            sourceHeight: 2160,
            targetWidth: 1920,
            targetHeight: 1080
        )
        XCTAssertEqual(downscaleOnly.cropWidth, 3840)
        XCTAssertEqual(downscaleOnly.cropHeight, 2160)
        XCTAssertEqual(downscaleOnly.outWidth, 1920)
        XCTAssertEqual(downscaleOnly.outHeight, 1080)
        XCTAssertFalse(downscaleOnly.needsCrop)
        XCTAssertTrue(downscaleOnly.needsScale)

        // Landscape 1920x1080 source on portrait 1080x1920 monitor: center crop, no upscale.
        let portraitCrop = VideoBaker.computeTargetGeometry(
            sourceWidth: 1920,
            sourceHeight: 1080,
            targetWidth: 1080,
            targetHeight: 1920
        )
        XCTAssertEqual(portraitCrop.cropWidth, 608)
        XCTAssertEqual(portraitCrop.cropHeight, 1080)
        XCTAssertEqual(portraitCrop.cropX, 656)
        XCTAssertEqual(portraitCrop.cropY, 0)
        XCTAssertEqual(portraitCrop.outWidth, 608)
        XCTAssertEqual(portraitCrop.outHeight, 1080)
        XCTAssertTrue(portraitCrop.needsCrop)
        XCTAssertFalse(portraitCrop.needsScale)
        XCTAssertEqual(portraitCrop.outWidth % 2, 0)
        XCTAssertEqual(portraitCrop.outHeight % 2, 0)

        // 4K 16:9 source on 2560x1080 ultrawide monitor: center crop vertically + downscale.
        let ultrawide = VideoBaker.computeTargetGeometry(
            sourceWidth: 3840,
            sourceHeight: 2160,
            targetWidth: 2560,
            targetHeight: 1080
        )
        XCTAssertEqual(ultrawide.cropX, 0)
        XCTAssertEqual(ultrawide.cropY, 270)
        XCTAssertEqual(ultrawide.cropWidth, 3840)
        XCTAssertEqual(ultrawide.cropHeight, 1620)
        XCTAssertEqual(ultrawide.outWidth, 2560)
        XCTAssertEqual(ultrawide.outHeight, 1080)
        XCTAssertTrue(ultrawide.needsCrop)
        XCTAssertTrue(ultrawide.needsScale)

        // Zero target falls back to source dimensions (even-aligned).
        let fallback = VideoBaker.computeTargetGeometry(
            sourceWidth: 1281,
            sourceHeight: 721,
            targetWidth: 0,
            targetHeight: 0
        )
        XCTAssertEqual(fallback.outWidth, 1280)
        XCTAssertEqual(fallback.outHeight, 720)
    }

    // MARK: - Effective Fade Formula Tests

    func testComputeEffectiveFadeSecondsMatchesWindowsFormula() {
        XCTAssertEqual(VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 10.0, requestedMs: 0), 0.0)
        XCTAssertEqual(VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 10.0, requestedMs: -500), 0.0)
        XCTAssertEqual(VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 1.2, requestedMs: 1500), 0.0)
        XCTAssertEqual(VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 0.8, requestedMs: 500), 0.0)

        // 4.0s clip with 3000ms requested -> clamped to (4.0 - 0.6) * 0.35 = 1.19s
        XCTAssertEqual(
            VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 4.0, requestedMs: 3000),
            1.19,
            accuracy: 0.0005
        )
        // 4.0s clip with 1000ms requested -> 1.0s
        XCTAssertEqual(
            VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 4.0, requestedMs: 1000),
            1.0,
            accuracy: 0.0005
        )
        // 15.0s clip with 3000ms requested -> 3.0s
        XCTAssertEqual(
            VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 15.0, requestedMs: 3000),
            3.0,
            accuracy: 0.0005
        )
        // Too small effective fade (< 0.1s) collapses to 0.0
        XCTAssertEqual(VideoBaker.computeEffectiveFadeSeconds(durationSeconds: 5.0, requestedMs: 50), 0.0)
    }

    // MARK: - Cache Path & Baked Path Recognition Tests

    func testComputeCacheOutputPathDeterminismAndFormat() throws {
        let sampleURL = tempDir.appendingPathComponent("Cyber:Night*Scene.mp4")
        try Data(repeating: 0xAB, count: 2048).write(to: sampleURL)
        let cacheDir = tempDir.appendingPathComponent("BakedCache", isDirectory: true)

        let path1 = VideoBaker.computeCacheOutputPath(
            sourcePath: sampleURL.path,
            outWidth: 1920,
            outHeight: 1080,
            effectiveFadeMs: 1500,
            cacheDirectory: cacheDir
        )
        let path2 = VideoBaker.computeCacheOutputPath(
            sourcePath: sampleURL.path,
            outWidth: 1920,
            outHeight: 1080,
            effectiveFadeMs: 1500,
            cacheDirectory: cacheDir
        )
        XCTAssertEqual(path1, path2)

        let fileName = URL(fileURLWithPath: path1).lastPathComponent
        XCTAssertTrue(fileName.hasPrefix("CyberNightScene_1920x1080_1.5s_baked_"), "Unexpected filename: \(fileName)")
        XCTAssertTrue(fileName.hasSuffix(".mp4"))
        // Extract 8-char lowercase hex hash before .mp4
        let stem = URL(fileURLWithPath: path1).deletingPathExtension().lastPathComponent
        let hashPart = stem.split(separator: "_").last.map(String.init) ?? ""
        XCTAssertEqual(hashPart.count, 8)
        XCTAssertTrue(hashPart.allSatisfy { ("0"..."9").contains($0) || ("a"..."f").contains($0) })

        // Different fade or dimensions produce a different hash and filename.
        let pathDifferentFade = VideoBaker.computeCacheOutputPath(
            sourcePath: sampleURL.path,
            outWidth: 1920,
            outHeight: 1080,
            effectiveFadeMs: 3000,
            cacheDirectory: cacheDir
        )
        XCTAssertNotEqual(path1, pathDifferentFade)
        XCTAssertTrue(URL(fileURLWithPath: pathDifferentFade).lastPathComponent.contains("_3s_baked_"))

        let pathZeroFade = VideoBaker.computeCacheOutputPath(
            sourcePath: sampleURL.path,
            outWidth: 1920,
            outHeight: 1080,
            effectiveFadeMs: 0,
            cacheDirectory: cacheDir
        )
        XCTAssertTrue(URL(fileURLWithPath: pathZeroFade).lastPathComponent.contains("_0s_baked_"))

        // Modifying source file size changes the cache hash.
        try Data(repeating: 0xCD, count: 4096).write(to: sampleURL)
        let pathAfterEdit = VideoBaker.computeCacheOutputPath(
            sourcePath: sampleURL.path,
            outWidth: 1920,
            outHeight: 1080,
            effectiveFadeMs: 1500,
            cacheDirectory: cacheDir
        )
        XCTAssertNotEqual(path1, pathAfterEdit)
    }

    func testIsLikelyBakedPathAndOverlapDetection() {
        XCTAssertFalse(VideoBaker.isLikelyBakedPath(""))
        XCTAssertFalse(VideoBaker.isLikelyBakedPath("/Users/test/Movies/ocean.mp4"))

        XCTAssertTrue(VideoBaker.isLikelyBakedPath("/Users/test/Library/Application Support/LiteVideoWallpaper/BakedCache/clip.mp4"))
        XCTAssertTrue(VideoBaker.isLikelyBakedPath("/tmp/forest_1920x1080_3s_baked_a1b2c3d4.mp4"))
        XCTAssertTrue(VideoBaker.isLikelyBakedPath("/tmp/demo_1920x1080_3s_ol1000_baked_deadbeef.mp4"))
        XCTAssertTrue(VideoBaker.isLikelyBakedPath("/tmp/星空无缝循环.mp4"))

        XCTAssertEqual(VideoBaker.detectBakedOverlapSeconds(path: "/tmp/demo_ol1000_baked_12345678.mp4"), 1.0)
        XCTAssertEqual(VideoBaker.detectBakedOverlapSeconds(path: "/tmp/星空无缝循环.mp4"), 1.0)
        XCTAssertEqual(VideoBaker.detectBakedOverlapSeconds(path: "/tmp/demo_ol500_baked_12345678.mp4"), 0.5)
        XCTAssertEqual(VideoBaker.detectBakedOverlapSeconds(path: "/tmp/forest_1920x1080_3s_baked_a1b2c3d4.mp4"), 0.0)
        XCTAssertEqual(VideoBaker.detectBakedOverlapSeconds(path: "/tmp/raw_video.mp4"), 0.0)
    }

    func testSourceNotFoundThrowsExpectedError() {
        let missing = tempDir.appendingPathComponent("missing.mp4").path
        XCTAssertThrowsError(
            try VideoBaker.bakeSynchronously(
                sourcePath: missing,
                targetWidth: 1920,
                targetHeight: 1080,
                requestedFadeMs: 1500,
                cacheDirectory: tempDir
            )
        ) { error in
            XCTAssertEqual(error as? VideoBakerError, .sourceNotFound(missing))
        }
    }

    func testFFmpegCandidatePathsIncludeUserLocalAndDeduplicate() throws {
        let fakeHome = tempDir.appendingPathComponent("fakehome", isDirectory: true)
        let bundleURL = tempDir.appendingPathComponent("FakeApp.app", isDirectory: true)
        let candidates = VideoBaker.ffmpegCandidatePaths(
            extraSearchPaths: [tempDir.path],
            homeDirectoryURL: fakeHome,
            pathEnvironment: "/usr/bin:/bin:/opt/homebrew/bin",
            bundleResourceURL: bundleURL.appendingPathComponent("Contents/Resources", isDirectory: true),
            bundleURL: bundleURL
        )

        let expectedUserLocal = fakeHome.appendingPathComponent(".local/bin/ffmpeg").standardizedFileURL.path
        let expectedUserBin = fakeHome.appendingPathComponent("bin/ffmpeg").standardizedFileURL.path
        XCTAssertTrue(candidates.contains(expectedUserLocal))
        XCTAssertTrue(candidates.contains(expectedUserBin))
        XCTAssertTrue(candidates.contains("/opt/homebrew/bin/ffmpeg"))
        XCTAssertTrue(candidates.contains("/usr/local/bin/ffmpeg"))
        XCTAssertTrue(candidates.contains("/opt/local/bin/ffmpeg"))
        XCTAssertEqual(candidates.count, Set(candidates).count, "Candidate paths must be deduplicated")

        // Verify extraSearchPaths executable discovery works independently of system PATH.
        let fakeExec = tempDir.appendingPathComponent("ffmpeg")
        try "#!/bin/sh\nexit 0\n".write(to: fakeExec, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: fakeExec.path)
        XCTAssertEqual(
            VideoBaker.findFFmpegPath(extraSearchPaths: [tempDir.path]),
            fakeExec.standardizedFileURL.path
        )
    }

    // MARK: - End-to-End FFmpeg VideoToolbox Bake & Cache Hit Test

    func testEndToEndBakeWithVideoToolboxAndCacheHit() async throws {
        guard let ffmpegPath = VideoBaker.findFFmpegPath() else {
            throw XCTSkip("ffmpeg not installed in test environment")
        }

        // Synthesize a 4.0s H.264 + AAC test clip (640x360 @ 30fps).
        let sourceURL = tempDir.appendingPathComponent("synthetic_source.mp4")
        try synthesizeTestVideo(ffmpegPath: ffmpegPath, outputURL: sourceURL)

        let sourceProbe = try XCTUnwrap(VideoBaker.probeVideo(at: sourceURL.path))
        XCTAssertEqual(sourceProbe.width, 640)
        XCTAssertEqual(sourceProbe.height, 360)
        XCTAssertEqual(sourceProbe.durationSeconds, 4.0, accuracy: 0.2)
        XCTAssertEqual(sourceProbe.fps, 30.0, accuracy: 1.0)
        XCTAssertFalse(sourceProbe.isBaked)

        let cacheDir = tempDir.appendingPathComponent("BakedCache", isDirectory: true)

        // First bake: real FFmpeg encode (target 320x240 exercises center crop + downscale + xfade).
        let firstResult = try VideoBaker.bakeSynchronously(
            sourcePath: sourceURL.path,
            targetWidth: 320,
            targetHeight: 240,
            requestedFadeMs: 1500,
            cacheDirectory: cacheDir
        )

        XCTAssertFalse(firstResult.cacheHit)
        XCTAssertEqual(firstResult.geometry.outWidth, 320)
        XCTAssertEqual(firstResult.geometry.outHeight, 240)
        XCTAssertTrue(firstResult.geometry.needsCrop)
        XCTAssertTrue(firstResult.geometry.needsScale)
        XCTAssertEqual(firstResult.effectiveFadeSeconds, 1.19, accuracy: 0.001)
        XCTAssertEqual(firstResult.encoderUsed, "hevc_videotoolbox")
        XCTAssertTrue(FileManager.default.fileExists(atPath: firstResult.outputPath))
        XCTAssertFalse(FileManager.default.fileExists(atPath: firstResult.outputPath + ".tmp.mp4"))

        // Verify baked output: zero audio tracks, exact resolution, baked metadata comment, expected duration.
        let bakedAsset = AVURLAsset(url: URL(fileURLWithPath: firstResult.outputPath))
        let audioTracks = try await bakedAsset.loadTracks(withMediaType: .audio)
        XCTAssertTrue(audioTracks.isEmpty, "Baked wallpaper must strip all audio tracks")

        let bakedProbe = try XCTUnwrap(VideoBaker.probeVideo(at: firstResult.outputPath))
        XCTAssertEqual(bakedProbe.width, 320)
        XCTAssertEqual(bakedProbe.height, 240)
        XCTAssertEqual(bakedProbe.comment, VideoBaker.bakedCommentTag)
        XCTAssertTrue(bakedProbe.isBaked)
        // Output duration should be ~ (4.0 - 1.19) = 2.81s
        XCTAssertEqual(bakedProbe.durationSeconds, 2.81, accuracy: 0.35)

        // Second bake: instant cache hit.
        let secondResult = try VideoBaker.bakeSynchronously(
            sourcePath: sourceURL.path,
            targetWidth: 320,
            targetHeight: 240,
            requestedFadeMs: 1500,
            cacheDirectory: cacheDir
        )
        XCTAssertTrue(secondResult.cacheHit)
        XCTAssertEqual(secondResult.outputPath, firstResult.outputPath)
        XCTAssertLessThan(secondResult.elapsedSeconds, 1.0)

        // Async API cache hit verification.
        let exp = expectation(description: "Async bake cache hit")
        let progressBox = ProgressRecorder()
        VideoBaker.bake(
            sourcePath: sourceURL.path,
            targetWidth: 320,
            targetHeight: 240,
            requestedFadeMs: 1500,
            cacheDirectory: cacheDir,
            onProgress: { pct, _ in
                progressBox.record(pct)
            },
            onCompletion: { result in
                switch result {
                case .success(let res):
                    XCTAssertTrue(res.cacheHit)
                    XCTAssertEqual(res.outputPath, firstResult.outputPath)
                case .failure(let err):
                    XCTFail("Unexpected failure: \(err)")
                }
                exp.fulfill()
            }
        )
        await fulfillment(of: [exp], timeout: 5.0)
        XCTAssertEqual(progressBox.lastProgress, 1.0)
    }

    func testConcurrentCancelAndRebakeUsesUniqueTempFilesAndAtomicPublish() async throws {
        guard let ffmpegPath = VideoBaker.findFFmpegPath() else {
            throw XCTSkip("ffmpeg not installed in test environment")
        }

        let sourceURL = tempDir.appendingPathComponent("concurrent_source.mp4")
        try synthesizeTestVideo(ffmpegPath: ffmpegPath, outputURL: sourceURL)
        let cacheDir = tempDir.appendingPathComponent("ConcurrentCache", isDirectory: true)

        let firstDone = expectation(description: "First bake completes or cancels")
        let secondDone = expectation(description: "Second bake succeeds cleanly")
        let secondOutputBox = PathBox()

        let task1 = VideoBaker.bake(
            sourcePath: sourceURL.path,
            targetWidth: 320,
            targetHeight: 240,
            requestedFadeMs: 1200,
            cacheDirectory: cacheDir,
            onProgress: nil,
            onCompletion: { _ in
                firstDone.fulfill()
            }
        )

        // Immediately cancel task1 and launch task2 for the exact same output cache target.
        task1.cancel()

        VideoBaker.bake(
            sourcePath: sourceURL.path,
            targetWidth: 320,
            targetHeight: 240,
            requestedFadeMs: 1200,
            cacheDirectory: cacheDir,
            onProgress: nil,
            onCompletion: { result in
                switch result {
                case .success(let res):
                    secondOutputBox.set(res.outputPath)
                case .failure(let err):
                    XCTFail("Second concurrent bake should succeed cleanly without temp-file collision: \(err)")
                }
                secondDone.fulfill()
            }
        )

        await fulfillment(of: [firstDone, secondDone], timeout: 30.0)

        let finalPath = try XCTUnwrap(secondOutputBox.get())
        XCTAssertTrue(FileManager.default.fileExists(atPath: finalPath))
        let probe = try XCTUnwrap(VideoBaker.probeVideo(at: finalPath))
        XCTAssertEqual(probe.width, 320)
        XCTAssertEqual(probe.height, 240)
        XCTAssertTrue(probe.isBaked)

        // Ensure zero stale *.tmp.mp4 files remain in the cache directory.
        let entries = try FileManager.default.contentsOfDirectory(atPath: cacheDir.path)
        XCTAssertTrue(entries.filter { $0.hasSuffix(".tmp.mp4") }.isEmpty, "Found stale temp files: \(entries)")
    }

    // MARK: - Helpers

    private func synthesizeTestVideo(ffmpegPath: String, outputURL: URL) throws {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: ffmpegPath)
        proc.arguments = [
            "-y",
            "-v", "error",
            "-f", "lavfi", "-i", "testsrc=duration=4.0:size=640x360:rate=30",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=4.0",
            "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "64k",
            "-shortest",
            outputURL.path
        ]
        let stderrPipe = Pipe()
        proc.standardError = stderrPipe
        proc.standardOutput = FileHandle.nullDevice
        proc.standardInput = FileHandle.nullDevice

        let errBox = TestStderrBox()
        let ioGroup = DispatchGroup()
        ioGroup.enter()
        stderrPipe.fileHandleForReading.readabilityHandler = { handle in
            let chunk = (try? handle.read(upToCount: 4096)) ?? Data()
            if chunk.isEmpty {
                handle.readabilityHandler = nil
                if errBox.markDoneOnce() {
                    ioGroup.leave()
                }
            } else {
                errBox.append(chunk)
            }
        }

        try proc.run()
        try? stderrPipe.fileHandleForWriting.close()
        proc.waitUntilExit()
        _ = ioGroup.wait(timeout: .now() + 2.0)
        stderrPipe.fileHandleForReading.readabilityHandler = nil
        if errBox.markDoneOnce() {
            ioGroup.leave()
        }
        try? stderrPipe.fileHandleForReading.close()

        if proc.terminationStatus != 0 {
            XCTFail("Failed to synthesize test video (exit \(proc.terminationStatus)): \(errBox.stringValue())")
        }
    }
}

private final class ProgressRecorder: @unchecked Sendable {
    private let lock = NSLock()
    private var last: Double = 0

    var lastProgress: Double {
        lock.lock()
        defer { lock.unlock() }
        return last
    }

    func record(_ value: Double) {
        lock.lock()
        last = value
        lock.unlock()
    }
}

private final class TestStderrBox: @unchecked Sendable {
    private let lock = NSLock()
    private var data = Data()
    private var done = false

    func append(_ chunk: Data) {
        lock.lock()
        defer { lock.unlock() }
        guard data.count < 4096 else { return }
        data.append(chunk.prefix(4096 - data.count))
    }

    func markDoneOnce() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if done { return false }
        done = true
        return true
    }

    func stringValue() -> String {
        lock.lock()
        defer { lock.unlock() }
        return String(data: data, encoding: .utf8) ?? ""
    }
}

private final class PathBox: @unchecked Sendable {
    private let lock = NSLock()
    private var path: String?

    func set(_ newPath: String) {
        lock.lock()
        path = newPath
        lock.unlock()
    }

    func get() -> String? {
        lock.lock()
        defer { lock.unlock() }
        return path
    }
}
