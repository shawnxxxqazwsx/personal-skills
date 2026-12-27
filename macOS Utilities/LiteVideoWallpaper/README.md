# LiteVideoWallpaper (macOS)

极简、超低占用的 macOS 原生硬件解码多屏动态视频壁纸播放器（Swift + AppKit + AVFoundation / VideoToolbox，零第三方依赖）。

## 核心特性

- **极限省电直通引擎（Direct VideoToolbox 5 帧零拷贝环形缓冲）**：
  - 开启 `single_engine=1`（默认开启）时，后台 Producer 线程通过 `AVAssetReader` 仅解码首条 `.video` 轨至 `NV12` `IOSurface` 5 槽环形缓冲，Presenter 线程按无漂移单调时钟直接将零拷贝 `CMSampleBuffer` 扇出至所有屏幕的 `AVSampleBufferDisplayLayer`；
  - 环回触达循环点或 EOF 时后台无缝重建 `AVAssetReader`，同时消费环中剩余 4–5 帧，实现 **0ms 环回、0 丢帧、0 换层、0 CoreAudio 唤醒**；
  - 若环境不支持 Direct 环引擎，自动静默回退至单解码器 `AVQueuePlayer` + `AVPlayerLooper`。
- **Apple Silicon 自动烘焙缓存（`VideoBaker`）**：
  - 极限省电模式下自动调用 `ffmpeg`（优先 `hevc_videotoolbox`，自动回退 `h264_videotoolbox` / `libx264`）将原视频离屏居中裁剪（绝不反向放大）并烘焙渐变首尾融通（默认 `3000ms`）、5s GOP（`bframes=0`）与零音轨缓存至 `~/Library/Application Support/LiteVideoWallpaper/BakedCache/`，二次启用秒级命中 SHA-256 缓存。
- **多屏零拷贝共享扇出（同步模式 & 分屏独立模式）**：
  - 自动识别显示器稳定 UUID（`CGDisplayCreateUUIDFromDisplayID`）与物理拓扑坐标（支持负坐标副屏与混合 Retina DPI）；
  - **相同视频路径自动合并为单路共享硬解引擎**（如 4 屏同步仅需 1 路硬解扇出）；
  - 关闭极限省电模式时，支持双槽 `VideoPlayerSlot` 提前预解码 + GPU Smoothstep 实时叠化或 `0ms` 原子直切；
  - 内置深色 AppKit 设置窗口（物理多屏拓扑预览画布、逐屏开关与独立视频、实时叠化/模式切换）。
- **事件驱动零占比自动暂停**：
  - **事件驱动 REAPER 保护**：通过 `NSWorkspace` 应用启停通知实时感知 REAPER（零定时轮询开销）；
  - **全屏 / 最大化遮挡 & 锁屏自动暂停**：结合空间切换/前台应用通知与 2.0s 温和遮挡检查按屏独立释放合成开销，全部遮挡或锁屏时线程 `NSCondition` 挂起（`0.00%` CPU）；
  - **仅主显示器播放**省电开关与开机自启（LaunchAgent）。

## 目录结构

- `Package.swift`：SwiftPM 清单（macOS 13+，`LiteVideoWallpaperCore`、`LiteVideoWallpaper`、`LiteVideoWallpaperTests`）
- `Sources/LiteVideoWallpaperCore/`：核心库（`Config`、`Display`、`Bake`、`Engine`、`UI`、`App`）
- `Sources/LiteVideoWallpaper/main.swift`：可执行入口
- `Tests/LiteVideoWallpaperTests/`：单元测试
- `Resources/Info.plist` & `Resources/AppIcon.icns`：应用元数据与图标
- `scripts/make_icns.py`：从 `../../Windows Utilities/LiteVideoWallpaper/app.ico` 提取 PNG 并生成 `.icns`
- `build.sh`：编译 release 并打包签名 `dist/LiteVideoWallpaper.app`
- `install.sh`：构建并安装到 `/Applications/LiteVideoWallpaper.app`
- `config.example.txt`：配置文件示例（默认读取 `~/Library/Application Support/LiteVideoWallpaper/config.txt`）

## 编译与安装

```bash
# 生成图标（build.sh 也会按需自动执行）
python3 scripts/make_icns.py

# 编译并打包 dist/LiteVideoWallpaper.app（使用独立临时编译目录，退出后自动清理；默认 ad-hoc 签名）
./build.sh

# 使用 Apple Developer ID 签名与 Hardened Runtime（可选）
CODESIGN_IDENTITY="Developer ID Application: Your Name (TEAMID)" ./build.sh

# 编译并安装到 /Applications/LiteVideoWallpaper.app
./install.sh
```

运行单元测试（使用独立临时目录，避免污染源码树）：

```bash
TEST_BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "$TEST_BUILD_DIR"' EXIT
swift test --build-path "$TEST_BUILD_DIR"
```

## 校验与发布

从 GitHub Release 下载 `litevideowallpaper-macos-arm64.zip` 与 `SHA256SUMS.txt` 后，可执行哈希与构建溯源校验：

```bash
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
gh attestation verify litevideowallpaper-macos-arm64.zip --repo shawnxxxqazwsx/personal-skills
```

维护者推送 `litevideowallpaper-v*` 语义化标签即可自动触发 `.github/workflows/release-litevideowallpaper.yml` 发布双平台安装包与校验清单：

```bash
git tag litevideowallpaper-v1.0.1
git push origin litevideowallpaper-v1.0.1
```

## 自测模式

```bash
# 1. 单屏基础自测
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest "/path/to/video.mp4"

# 2. 多屏并发与共享扇出自测
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest-multi "/path/to/video1.mp4" "/path/to/video2.mp4"

# 3. 双槽预解码 + 400ms 叠化 / 0ms 直切无缝循环自测
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest-loop "/path/to/video.mp4"

# 4. 单引擎极限省电模式自测
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest-single "/path/to/video.mp4"

# 5. VideoBaker 自动烘焙 + 二次缓存命中 + 单引擎播放自测（可选指定 fadeMs，默认 3000）
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest-bake "/path/to/video.mp4" 1000

# 6. Direct VideoToolbox 5 帧零拷贝环形缓冲自测
./dist/LiteVideoWallpaper.app/Contents/MacOS/LiteVideoWallpaper --selftest-direct "/path/to/video.mp4"
```
