import AppKit
import CoreGraphics
import XCTest
@testable import LiteVideoWallpaperCore

@MainActor
final class UIRenderingRegressionTests: XCTestCase {
    private func sampleUniqueRGBColors(
        in cgImage: CGImage,
        yStartFraction: Double,
        yEndFraction: Double,
        stride step: Int = 4
    ) -> (counts: [UInt32: Int], totalSamples: Int) {
        let width = cgImage.width
        let height = cgImage.height
        guard width > 0, height > 0,
              let data = cgImage.dataProvider?.data,
              let ptr = CFDataGetBytePtr(data) else {
            return ([:], 0)
        }
        let bpp = cgImage.bitsPerPixel / 8
        let bpr = cgImage.bytesPerRow
        guard bpp >= 3 else { return ([:], 0) }

        let y0 = max(0, Int(Double(height) * yStartFraction))
        let y1 = min(height, Int(Double(height) * yEndFraction))
        let x0 = min(width, 16)
        let x1 = max(x0, width - 16)

        var counts: [UInt32: Int] = [:]
        var total = 0
        for y in Swift.stride(from: y0, to: y1, by: step) {
            for x in Swift.stride(from: x0, to: x1, by: step) {
                let off = y * bpr + x * bpp
                let c0 = UInt32(ptr[off])
                let c1 = UInt32(ptr[off + 1])
                let c2 = UInt32(ptr[off + 2])
                let packed = (c0 << 16) | (c1 << 8) | c2
                counts[packed, default: 0] += 1
                total += 1
            }
        }
        return (counts, total)
    }

    func testSettingsWindowBodyNotOverpaintedByFooterSeparator() throws {
        _ = NSApplication.shared

        let primary = DisplayInfo(
            displayID: 1,
            stableKey: "test-display-1",
            displayNumber: 1,
            friendlyName: "Built-in Retina Display",
            positionTag: "主屏",
            isPrimary: true,
            cocoaFrame: CGRect(x: 0, y: 0, width: 1728, height: 1117),
            cocoaVisibleFrame: CGRect(x: 0, y: 0, width: 1728, height: 1080),
            quartzBounds: CGRect(x: 0, y: 0, width: 1728, height: 1117),
            pixelWidth: 3456,
            pixelHeight: 2234,
            backingScaleFactor: 2.0
        )
        let secondary = DisplayInfo(
            displayID: 2,
            stableKey: "test-display-2",
            displayNumber: 2,
            friendlyName: "External 4K Display",
            positionTag: "右侧",
            isPrimary: false,
            cocoaFrame: CGRect(x: 1728, y: 0, width: 1920, height: 1080),
            cocoaVisibleFrame: CGRect(x: 1728, y: 0, width: 1920, height: 1055),
            quartzBounds: CGRect(x: 1728, y: 0, width: 1920, height: 1080),
            pixelWidth: 3840,
            pixelHeight: 2160,
            backingScaleFactor: 2.0
        )
        let config = AppConfig(
            syncVideoPath: "/tmp/sample-wallpaper.mp4",
            mode: .sync,
            primaryOnly: false,
            loopCrossfadeMs: 1500,
            singleEngine: true
        )

        let controller = SettingsWindowController(
            displays: [primary, secondary],
            config: config,
            callbacks: .init(
                onApply: { _ in },
                onResyncNow: {},
                onRefreshDisplays: { [primary, secondary] }
            )
        )
        defer { controller.window?.orderOut(nil) }

        let window = try XCTUnwrap(controller.window)
        let contentView = try XCTUnwrap(window.contentView)
        XCTAssertTrue(contentView.clipsToBounds, "Settings root FlippedBackgroundView must clip to bounds")

        // Verify footer and footerSeparator clip to bounds so dirtyRect cannot overpaint siblings
        if let footerView = contentView.subviews.last {
            XCTAssertTrue(footerView.clipsToBounds, "Footer FlippedBackgroundView must clip to bounds")
            if let separator = footerView.subviews.first {
                XCTAssertEqual(separator.frame.height, 1.0, accuracy: 0.5)
                XCTAssertTrue(separator.clipsToBounds, "Footer separator must clip to bounds")
            }
        }

        contentView.layoutSubtreeIfNeeded()
        let rep = try XCTUnwrap(contentView.bitmapImageRepForCachingDisplay(in: contentView.bounds))
        contentView.cacheDisplay(in: contentView.bounds, to: rep)
        let cgImage = try XCTUnwrap(rep.cgImage)

        let bodyStats = sampleUniqueRGBColors(in: cgImage, yStartFraction: 0.08, yEndFraction: 0.88, stride: 4)
        XCTAssertGreaterThan(bodyStats.totalSamples, 1000)
        XCTAssertGreaterThanOrEqual(
            bodyStats.counts.count,
            25,
            "Settings window body should render topology/mode/loop/card UI with rich colors rather than solid borderSubtle overpaint"
        )
        let maxSingleColorCount = bodyStats.counts.values.max() ?? 0
        let dominantRatio = Double(maxSingleColorCount) / Double(max(1, bodyStats.totalSamples))
        XCTAssertLessThan(
            dominantRatio,
            0.85,
            "A single solid color must not swallow >85% of the settings body (ratio=\(dominantRatio))"
        )
    }

    func testBakeProgressWindowOffscreenRendering() throws {
        _ = NSApplication.shared

        let controller = BakeProgressWindowController()
        defer { controller.dismiss() }

        controller.update(progress: 0.5, statusText: "正在编码测试进度...")
        let window = try XCTUnwrap(controller.window)
        let contentView = try XCTUnwrap(window.contentView)
        XCTAssertTrue(contentView.clipsToBounds, "BakeBackgroundView must clip to bounds")

        contentView.layoutSubtreeIfNeeded()
        let rep = try XCTUnwrap(contentView.bitmapImageRepForCachingDisplay(in: contentView.bounds))
        contentView.cacheDisplay(in: contentView.bounds, to: rep)
        let cgImage = try XCTUnwrap(rep.cgImage)

        let stats = sampleUniqueRGBColors(in: cgImage, yStartFraction: 0.1, yEndFraction: 0.9, stride: 4)
        XCTAssertGreaterThan(stats.totalSamples, 500)
        XCTAssertGreaterThanOrEqual(
            stats.counts.count,
            15,
            "BakeProgressWindowController should render card, labels, progress bar, and button"
        )
    }
}
