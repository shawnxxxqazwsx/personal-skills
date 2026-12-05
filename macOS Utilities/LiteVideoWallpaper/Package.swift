// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LiteVideoWallpaper",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .library(
            name: "LiteVideoWallpaperCore",
            targets: ["LiteVideoWallpaperCore"]
        ),
        .executable(
            name: "LiteVideoWallpaper",
            targets: ["LiteVideoWallpaper"]
        )
    ],
    targets: [
        .target(
            name: "LiteVideoWallpaperCore",
            path: "Sources/LiteVideoWallpaperCore"
        ),
        .executableTarget(
            name: "LiteVideoWallpaper",
            dependencies: ["LiteVideoWallpaperCore"],
            path: "Sources/LiteVideoWallpaper"
        ),
        .testTarget(
            name: "LiteVideoWallpaperTests",
            dependencies: ["LiteVideoWallpaperCore"],
            path: "Tests/LiteVideoWallpaperTests"
        )
    ]
)
