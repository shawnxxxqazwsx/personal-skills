# LiteVideoWallpaper

极简、超低占用的 Windows 原生硬件解码多屏动态视频壁纸播放器（零第三方运行库依赖，调用 Windows 系统自带 `.NET Framework 4.x` `csc.exe` 即可编译为单个约 190 KB 的原生可执行文件）。

在 Intel Lunar Lake (`Arc 140V`, `2880×1800 @ 120Hz`) 实测：
- **极限省电直通引擎（`DirectDxvaPlayer.cs`）稳态：** CPU 仅 **`~6%` 单核（整机总 CPU `< 0.8%`）**、物理工作集内存 **`~34 MB`**、句柄与线程减半，**单槽 DXVA 硬解 + 5 帧 NV12 显存环形缓冲**彻底消除 `IMFMediaEngine` 黑盒缓冲与双引擎冗余；
- **循环衔接：** **0ms 瞬时环回、0 丢帧、0 重复帧、0 视觉图层切换**（后台提前 167ms 静默寻道归零，前台稳态 30.00fps 零中断）；
- **暂停 / 窗口最大化 / REAPER 录音护航：** 真正 **`0.00%` CPU & `0%` GPU**（暂停后物理内存低至 `~23 MB`），且全程强制静音不触碰音频子系统（WASAPI / `audiodg.exe` 零唤醒）。

---

## 一、全部功能逐项详解

### 1. 原生硬件解码管线（Direct DXVA 零拷贝直通引擎 + Media Foundation 回退）
- **极限省电直通模式（`DirectDxvaPlayer.cs`，`single_engine=1` 默认启用）：**
  - 绕过 `IMFMediaEngine` 黑盒缓冲，直接使用 **硬件 DXVA `IMFSourceReader`（仅视频流 NV12） + 5 槽 NV12 GPU 显存环形缓冲（`CopySubresourceRegion` 零 CPU 拷贝） + `ID3D11VideoProcessor`（BT.709/BT.601 精确色域、Studio 16–235→Full 0–255、禁用驱动自动增强） + 单个 `IDXGISwapChain1`（`CreateSwapChainForComposition` + `FLIP_DISCARD`，仅绑定一次 DComp Visual 永不换层）**；
  - 呈现线程采用 Win10/11 原生高分辨率等待定时器 **`CREATE_WAITABLE_TIMER_HIGH_RESOLUTION`**（不调用 `timeBeginPeriod(1)`，零全局系统时钟污染），在片尾前 167ms 由解码线程在后台静默完成 `SetCurrentPosition(0)` 寻道（实测 `5–31ms`），实现物理极限的 **0 丢帧、0 闪跳、0 换层无缝循环**；
  - 若遇到不支持硬件 DXVA 的特殊编码格式，自动无感回退至 `IMFMediaEngineEx` 管线。
- **双槽实时叠化 / 回退管线（`IMFMediaEngineEx` + DirectComposition）：**
  - 通过 COM 互操作直接调用 Windows 原生 `IMFMediaEngine` / `IMFMediaEngineEx` 与 Direct3D 11 (`D3D11_CREATE_DEVICE_VIDEO_SUPPORT`) 硬件视频解码器（DXVA），支持 H.264 / HEVC 等硬件直解；
  - 渲染统一走 **`EnableWindowlessSwapchainMode(true)` + DirectComposition (`IDCompositionDevice` / `IDCompositionVisual`)** 无窗口交换链直出，相比传统 `MF_MEDIA_ENGINE_PLAYBACK_HWND` (EVR) 减少约 20–40% 用户态 CPU 与 10 条工作线程；
  - 默认进程优先级设为 `BelowNormal`，禁用高频 `EnableTimeUpdateTimer(false)` 回调，强制 `SetMuted(true)` / `SetVolume(0.0)` 保证与专业 DAW / 多通道声卡零干扰。

### 2. 极限省电模式 + 自动烘焙引擎（`VideoBaker.cs`）
这是同时实现 **“超低占用”** 与 **“肉眼完全无痕 3 秒循环”** 的核心机制：
- **触发时机（全场景自动覆盖）：**
  1. 当当前选中了未烘焙的普通视频，点击托盘 **「极限省电模式 (单引擎 · 自动烘焙当前渐变)」** 时自动触发；
  2. 在极限省电模式开启状态下，通过托盘或「多屏壁纸设置」选中任何新的未烘焙视频时自动触发；
  3. 在极限省电模式下切换 **「循环首尾叠化」** 时长（`0s / 0.5s / 1.0s / 1.5s / 2.0s / 3.0s`）时，利用 `config.txt` 记录的 `source_video` 提示按新渐变秒数从原片重新烘焙。
- **自动烘焙流水线做了什么（不改动原视频）：**
  1. **点对点居中裁切缩放：** 按目标显示器物理分辨率（Cover/Fill 居中裁切 + Lanczos 缩放）输出，**绝不反向放大**（如 4K→2.8K 消除 60% 无用像素与实时 GPU 缩放，1080p 保持原高度裁切）；
  2. **帧精确首尾溶解烘焙：** 用 FFmpeg `xfade=transition=fade` 将片尾 `fade` 秒与片头 `fade` 秒平滑溶解为循环主体；
  3. **1.000 秒像素同帧重叠尾（关键创新）：** 在溶解主体末尾额外续接 **1.000 秒（如 30 帧）与片头 `0.000s..1.000s` 逐像素完全一致的重叠尾帧**，写入元数据标记 `comment=LiteVideoWallpaper_Baked_Overlap1000`；
  4. **超低显存 / 超低 CPU 编码参数：** `libx264`、`CRF 19`、**5 秒长 GOP（`keyint = 5×fps`）**、**`ref=2`、`bframes=0`**（最小化 DXVA DPB 参考帧显存池，消除 B 帧重排延迟）、`-movflags +faststart -an`（无音轨）；
  5. **SHA-256 本地缓存（`BakedCache\`）：** 按原文件签名 + 目标分辨率 + 渐变秒数缓存，重复切换秒命中；
  6. **深色实时进度窗（`BakeProgressForm`）：** 解析 `ffmpeg -progress pipe:1` 实时显示进度与耗时，以 `BelowNormal` 后台编码、支持随时取消；若目标机器未安装 `ffmpeg.exe`，会自动弹窗提供一键下载便携版到软件目录下的 `tools\ffmpeg.exe`（不改动系统 `PATH`）。

### 3. 亚帧级相位锁定零闪烁接力（解决原生 `SetLoop(true)` 必卡难题）
- **为什么不用 Media Foundation 原生 `SetLoop(true)`？**
  实测发现 `IMFMediaEngine.SetLoop(true)` 在无音轨 MP4 距片尾约 **`0.29–0.38s`** 时就会提前排空播放队列并执行 `SEEKING → SEEKED` 硬跳转，**必然丢弃最后 ~9 帧并产生肉眼可见的跳卡**。
- **如何彻底消灭跳卡与跳闪：**
  - 播放带 `1.000s` 同帧重叠尾的烘焙视频时，后台槽在 **99% 的时间里保持完全暂停（0% CPU / 0% GPU）**；
  - 前景播放到 `dur - 1.000s`（重叠尾起点，画面与片头 `0.000s` 逐像素一致）时精确唤醒后台槽从 `0.000s` 同速起跑；
  - 等待后台槽 DComp 表面已绑定且推进 `>= 150ms`（4–5 帧真实画面）后，此时前景位于 `dur - 1.000 + Δt`、后台位于 `0.000 + Δt`（实测相位差 **`0–6 ms`，不到 0.2 帧**，距片尾仍有 **`~0.82s`** 余量永不触发 EOF）；
  - 通过单次 DirectComposition `Commit()` 执行 **纯 `0ms` 原子图层置顶**，全程**不挂载 `IDCompositionEffectGroup`**（避免触发 Intel 核显「硬件直出层 ↔ 3D 着色器层」管线切换造成的亮度跳闪）；
  - 换槽完成后延迟 `350ms` 错峰将旧槽静默归零至 `0.0s`，并在前两轮换槽后温和回收工作集内存。

### 4. 双槽实时 GPU 叠化模式（用于未烘焙视频即时播放）
- 关闭「极限省电模式」时，软件自动启用双槽 DirectComposition 硬件实时叠化：
  - 提前 `fade + 350ms 预热 + 150ms 片尾安全余量` 唤醒后台槽解码，等待后台槽真正出帧推进（`>= 90ms`）后才开始淡出前景；
  - `IDCompositionEffectGroup` **仅在叠化窗口内按需挂载**，换槽 `Commit()` 瞬间立刻 `SetEffect(null)` 卸载，避免平时 DWM 离屏合成开销；
  - `LayoutApplied` 严格在 `BoundSurface != null` 后置位，杜绝每轮循环重复重建交换链句柄导致的显存尖峰；
  - 支持托盘实时调节 `0ms（无缝直切）/ 0.5s / 1.0s / 1.5s / 2.0s / 3.0s` 叠化时长。

### 5. 完整多屏幕支持与 Win11 深色设置界面（`SettingsForm.cs`）
- 通过 `QueryDisplayConfig` / `EnumDisplayDevices` 识别所有已连接显示器型号、物理分辨率与拓扑坐标（支持负坐标副屏与 Per-Monitor V2 混合高 DPI）；
- **同步模式（Sync）：** 所有启用屏同步播放同一壁纸，支持取消遮挡恢复时自动对齐进度、轻度漂移校准与一键「立即同步各屏进度」；
- **分屏独立模式（Independent）：** 每块屏独立开关、独立指定壁纸或跟随默认壁纸，关闭某屏时自动刷新还原系统静态壁纸；
- **可视化设置窗口：** 托盘点击「多屏壁纸设置...」打开 Win11 深色界面，提供 GDI+ 显示器物理拓扑预览画布与逐屏管理；
- **仅主显示器播放开关：** 可一键省电或跳过虚拟显示器。

### 6. Windows 11 24H2 / 26H2 新版桌面挂载
- 针对 Win11 24H2 / 26H2 `RaisedDesktop` 架构，向 `Progman` 发送 `0x052C` 后将单个 `WS_CHILD | WS_EX_LAYERED` 窗口挂为 `Progman` 子窗口并置于 `SHELLDLL_DefView` 正下方（桌面图标正常显示且可点击），同时保留经典 Win10 / Win11 兄弟 `WorkerW` 回退；
- 退出时仅调用 `InvalidateRect(progman, ...)` 重绘桌面，绝不篡改用户原有的静态壁纸设置。

### 7. 智能 0% 自动暂停护航（面向 DAW / 笔记本静音）
- **REAPER 录音保护（默认开启）：** 使用零内存分配的 `FindWindow("REAPERwnd", null)` 极速检测，只要 REAPER 启动，壁纸立即暂停进入 **0% CPU / 0% GPU**；
- **分屏独立遮挡检测（默认开启）：** 复用 `StringBuilder` 零 GC 分配、`1200ms` 低频节拍检测各屏最大化或全屏窗口（自动忽略工具窗、透明叠层与 UWP 隐藏窗），仅暂停被遮挡的屏幕；
- **锁屏 / 休眠自动暂停：** 注册 `WTSRegisterSessionNotification` 监听 `WTS_SESSION_LOCK / UNLOCK`，锁屏瞬间归零占用；
- **暂停内存回收：** 进入暂停时调用 `SetProcessWorkingSetSize(-1, -1)` 释放物理工作集内存。

### 8. 系统集成与自测套件
- 单实例 `Mutex` 保护，重复打开不产生多进程；
- 托盘右键支持「开机自动启动」（写入 `HKCU\...\Run`）、双击托盘图标快速暂停/继续；
- 提供 `register_start_menu.ps1` 一键注册到开始菜单、`Win+R` `App Paths` 与已安装应用列表；
- 内置 6 组自动化命令行基准测试（`--selftest`、`--selftest-single`、`--selftest-dxva`、`--selftest-multi`、`--selftest-loop`、`--selftest-bake`）。

---

## 二、macOS 移植参考指南（Windows → macOS 模块对照）

若要将本工具完整移植到 macOS（推荐 **Swift + AppKit + AVFoundation + QuartzCore/Metal**），可按以下一一对应关系直接迁移架构，所有核心优化思想与避坑经验完全通用：

| 功能模块 | Windows 实现（本仓库） | macOS 推荐等价实现 | 移植关键注意事项 |
| :--- | :--- | :--- | :--- |
| **桌面底层窗口挂载** | `Progman` + `0x052C` + `SHELLDLL_DefView` Z 序插层 (`WS_EX_LAYERED \| WS_EX_TRANSPARENT`) | 每块 `NSScreen` 创建一个无边框 `NSWindow`：<br>`level = NSWindow.Level(Int(CGWindowLevelForKey(.desktopWindow)))`<br>`collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenNone]`<br>`ignoresMouseEvents = true` | 监听 `NSApplication.didChangeScreenParametersNotification` 自动重建多屏窗口；注意 macOS 坐标系原点在左下角。 |
| **硬件解码与零拷贝合成** | **直通引擎：** `DirectDxvaPlayer`（DXVA `IMFSourceReader` + 5 槽 NV12 GPU 环 + `ID3D11VideoProcessor` + `IDXGISwapChain1` + `CREATE_WAITABLE_TIMER_HIGH_RESOLUTION`）<br>**双槽叠化/回退：** `IMFMediaEngineEx` + DirectComposition | **极致省电直通对标：** `AVAssetReader`（VideoToolbox 硬解输出 `kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange`）+ 4–5 帧 `CVPixelBuffer` 环形缓冲 + `CVMetalTextureCache` 零拷贝上屏 `CAMetalLayer`（由 `CADisplayLink` 精确节拍驱动，后台提前寻道实现 0ms 无缝环回）。<br>**快速实现：** `AVPlayer` + `AVPlayerLayer`（`videoGravity = .resizeAspectFill`）。 | 务必设 `player.isMuted = true`、`player.volume = 0` 且视频无音轨（`-an`），防止唤醒 `coreaudiod` 影响 CoreAudio 录音！使用 `AVAssetReader` + `CVMetalTextureCache` 时解码后立即释放 `CMSampleBuffer` 避免 VideoToolbox 帧池枯竭。 |
| **无缝循环 & 3 秒首尾叠化** | **方案 A（推荐）：** `VideoBaker` 烘焙 1.0s 重叠尾 + 双 Visual 相位锁定 `0ms` 原子切换<br>**方案 B：** 双 Visual 实时 `Opacity` 叠化 | **好消息：** macOS 的 `AVQueuePlayer` + **`AVPlayerLooper`** 原生支持硬件级无缝队列循环（比 Windows `IMFMediaEngine.SetLoop(true)` 干净得多！）。<br>只需直接复用 **`VideoBaker` 的 FFmpeg 3 秒溶解烘焙管线**（无需 1.0s 重叠尾，直接 `21.0s` 无缝片），交给单个 `AVPlayerLooper` 即可 0 闪跳、极低占用播放！ | macOS 上烘焙还可直接把 `-c:v libx264` 换成 **`-c:v h264_videotoolbox -q:v 65`**（或 `hevc_videotoolbox`），Apple Silicon 硬编 24 秒 4K 视频只需 **~2–3 秒**！若不用烘焙而要实时 3 秒叠化，可用两个叠放的 `AVPlayerLayer` 动画 `opacity`（同样遵循“提前 300ms 预滚、仅叠化期改透明度”原则）。 |
| **省电编码参数** | `crop + lanczos` 匹配屏幕物理分辨率 + `CRF 19` + `keyint=5×fps` + `ref=2` + `bframes=0` + `-an` | 完全复用！分辨率匹配 Retina 物理像素（或 1x/1.5x 平衡点），`bframes=0` + 无音轨在 macOS VideoToolbox 同样显著降低显存与循环首帧延迟 | Apple Silicon 上 **HEVC (`hevc_videotoolbox`, `-tag:v hvc1`)** 原生免授权且解码能效比 H.264 更高，可优先选用。 |
| **REAPER / DAW 自动暂停** | `FindWindow("REAPERwnd", null)` | `NSWorkspace.shared.runningApplications.contains { $0.bundleIdentifier == "com.cockos.reaper" }`（并可监听 `didLaunchApplicationNotification` / `didTerminateApplicationNotification` **事件驱动，0 轮询！**） | macOS 用通知中心监听应用启停，连 1.2s 定时器轮询都省掉了！ |
| **窗口最大化 / 全屏自动暂停** | `EnumWindows` + `GetWindowPlacement` / `GetWindowRect` | 监听 `NSWorkspace.activeSpaceDidChangeNotification` + `CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)` 判断当前各 `NSScreen` 是否被全屏/覆盖 | 注意过滤 `kCGWindowLayer != 0`（菜单栏、Dock、悬浮通知窗），只检查普通应用层（`layer == 0`）窗口覆盖面积。 |
| **锁屏 / 休眠暂停** | `WTSRegisterSessionNotification` | 监听 `NSWorkspace.screensDidSleepNotification` / `screensDidWakeNotification` 以及分布式通知 `com.apple.screenIsLocked` / `com.apple.screenIsUnlocked` | 锁屏/息屏立刻 `player.pause()`，解锁后 `player.play()`。 |
| **多屏同步 & 独立配置** | `MultiScreenConfigSnapshot` + `config.txt` + `SettingsForm.cs` | `Codable` JSON 配置 + SwiftUI 菜单栏 `MenuBarExtra` / `NSStatusItem` + 独立设置窗口 | 多屏 Sync 模式可用 `AVPlayer.setRate(1.0, time: hostTime, atHostTime: ...)` 做时钟级帧同步，比 Windows 手动 `SeekTo` 漂移校准更精准。 |
| **开机自启** | `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` | `SMAppService.mainApp.register()`（macOS 13+ 原生 ServiceManagement API） | 打包为 `.app` 后单行代码即可注册登录项。 |

---

## 三、目录结构

- `Program.cs`：核心宿主与多屏框架（多屏枚举、Win11 24H2/26H2 桌面挂载、D3D11 / DirectComposition、`DirectDxvaPlayer` 调度与 `IMFMediaEngineEx` 回退、双槽按需 Effect 实时叠化、多屏同步、托盘菜单、自动暂停、6 种自测模式）
- `DirectDxvaPlayer.cs`：极限省电 Direct DXVA 零拷贝循环引擎（硬件 `IMFSourceReader` NV12 + 5 槽 GPU 显存环 + `ID3D11VideoProcessor` + 单 `IDXGISwapChain1` + 高分辨率等待定时器 `CREATE_WAITABLE_TIMER_HIGH_RESOLUTION`）
- `VideoBaker.cs`：自动烘焙引擎与深色进度窗（FFmpeg 探测、智能不放大居中裁切、精确 `xfade` 溶解 + 1.0s 同帧重叠尾、5s 长 GOP `ref=2/bframes=0` 编码、SHA-256 磁盘缓存、便携版 FFmpeg 按需下载）
- `SettingsForm.cs`：Win11 深色多屏可视化设置窗口（GDI+ 物理拓扑画布、同步/分屏独立管理）
- `app.manifest`：Per-Monitor V2 高 DPI 感知清单
- `app.ico`：256×256 应用图标
- `build.ps1`：一键零依赖编译脚本（系统自带 `csc.exe`）
- `register_start_menu.ps1`：一键注册开始菜单与 `Win+R` `App Paths`
- `config.example.txt`：配置文件示例

---

## 四、快速编译与使用（Windows）

1. 编译（无需安装 Visual Studio 或 .NET SDK；产物与 SHA-256 校验文件输出到 `dist\` 目录，不污染源码根目录）：
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
   ```
2. （可选）注册到 Windows 开始菜单（快捷方式与注册表均指向 `dist\LiteVideoWallpaper.exe`）：
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\register_start_menu.ps1
   ```
3. 启动 `dist\LiteVideoWallpaper.exe`：
   - 首次运行若未配置 `config.txt`，自动弹出视频文件选择框；
   - 首次启用自动烘焙且本机未安装 `ffmpeg.exe` 时，会下载固定版本便携版 FFmpeg 并校验 SHA-256 摘要，校验或解压失败会直接中止而不写入 `tools\ffmpeg.exe`；
   - 右键托盘图标可打开 **「多屏壁纸设置...」**、切换 **「同步模式 / 分屏独立模式」**、调节 **「循环首尾叠化」** 秒数、一键开关 **「极限省电模式 (单引擎 · 自动烘焙当前渐变)」**、REAPER 保护、最大化暂停与开机自启。

### 发布包校验与自动发布

从 GitHub Release 下载 `litevideowallpaper-windows-x64.zip` 与 `SHA256SUMS.txt` 后，可在 PowerShell 中验证校验和与构建溯源：

```powershell
(Get-FileHash .\litevideowallpaper-windows-x64.zip -Algorithm SHA256).Hash.ToLowerInvariant()
Select-String -Path .\SHA256SUMS.txt -Pattern 'litevideowallpaper-windows-x64.zip'
gh attestation verify .\litevideowallpaper-windows-x64.zip --repo shawnxxxqazwsx/personal-skills
```

维护者推送 `litevideowallpaper-v*` 语义化标签（如 `git tag litevideowallpaper-v1.0.1 && git push origin litevideowallpaper-v1.0.1`）即可自动构建并发布 macOS/Windows 安装包、`SHA256SUMS.txt` 与 GitHub 构建溯源证明。

## 五、内置命令行自测基准

```powershell
# 单屏稳态硬解与暂停自测
.\dist\LiteVideoWallpaper.exe --selftest "C:\Path\To\Video.mp4"

# 全分辨率单引擎硬解自测
.\dist\LiteVideoWallpaper.exe --selftest-single "C:\Path\To\Video.mp4"

# 双槽 DirectComposition 实时叠化循环自测
.\dist\LiteVideoWallpaper.exe --selftest-loop "C:\Path\To\Video.mp4"

# 多屏并发、同步与独立切换自测
.\dist\LiteVideoWallpaper.exe --selftest-multi "C:\Path\To\Video1.mp4" "C:\Path\To\Video2.mp4"

# 自动烘焙 + 缓存命中 + 播放端到端自测（支持自定义渐变毫秒数）
.\dist\LiteVideoWallpaper.exe --selftest-bake "C:\Path\To\Video.mp4" 3000
```
