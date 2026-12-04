# LiteVideoWallpaper

极简、超低占用的 Windows 原生硬件解码多屏动态视频壁纸播放器（零第三方依赖，直接调用 Windows 系统自带 `.NET Framework 4.x` `csc.exe` 即可编译为单个可执行文件）。

## 核心特性

- **原生硬件直解（D3D11 + Media Foundation DXVA）：** 直接使用 Windows 原生 `IMFMediaEngine` / `IMFMediaEngineEx` 与 Direct3D 11 硬件视频解码管线，静音零音频流唤醒（不触碰 WASAPI / `audiodg.exe`），进程优先级默认 `BelowNormal`。
- **DirectComposition 硬件 GPU 首尾叠化无缝循环（单 HWND + 双 Visual）：** 每块屏幕仅挂载单个桌面窗口并共享单个 D3D11 设备，内部通过 DirectComposition 双 `IDCompositionVisual` + `IMFMediaEngineEx.EnableWindowlessSwapchainMode(true)` 渲染管线在 GPU 合成层完成平滑 smoothstep 透明度叠化与单次 `Commit()` 原子换序（循环期间永不触发 `SetWindowPos` / `SetLayeredWindowAttributes`，彻底消除换层闪烁与循环突兀感）；后台槽空闲时静止停靠在片头 `0.0s`（`0%` 额外消耗），支持通过托盘菜单「循环首尾叠化」或 `config.txt` 的 `loop_crossfade_ms` 自由调节叠化时长（默认 `1500ms`，可设为 `0ms` 无缝直切至 `5000ms`；短片或不支持环境自动优雅降级）。
- **完整多屏幕支持（同步模式 & 分屏独立模式）：**
  - 默认启用所有已连接显示器，自动通过 `QueryDisplayConfig` / `EnumDisplayDevices` 识别显示器型号与物理拓扑排列（支持负坐标副屏与混合高 DPI）；
  - **同步模式（Sync）：** 所有启用屏幕同步播放同一动态壁纸，在启动、切换视频、取消最大化遮挡恢复播放时自动对齐进度，并具备轻度漂移校准与一键「立即同步各屏进度」；
  - **分屏独立模式（Independent）：** 每块屏幕可独立开关、独立指定专属视频文件或跟随默认壁纸，关闭某块屏幕时自动还原系统静态壁纸；
  - **可视化多屏设置窗口：** 托盘菜单点击「多屏壁纸设置...」打开 Win11 深色风格配置界面，提供显示器物理拓扑预览画布与逐屏管理。
- **适配 Windows 11 24H2 / 26H2 新版桌面架构：** 支持 Win11 24H2+ `RaisedDesktop`（`Progman` + `SHELLDLL_DefView` 分层挂载，多屏均位于桌面图标下方且可正常点击），同时保留经典 Win10 / Win11 `WorkerW` 兼容回退。
- **零占比自动暂停：**
  - **REAPER 运行时自动暂停**（零内存分配的 `FindWindow("REAPERwnd")` 检测，专为 DAW / 多通道录音护航）；
  - **分屏独立最大化 / 全屏 / 锁屏自动暂停**（仅暂停被遮挡的屏幕，暂停时自动回收工作集内存，全部暂停时 `0.00%` CPU）；
  - **仅主显示器播放（可选省电开关）：** 如需极致省电或跳过虚拟显示器，可随时在托盘菜单或设置窗口勾选。
- **自适应无黑边铺满：** 按各显示器物理分辨率居中裁剪铺满（Cover/Fill），无拉伸变形、无黑边，支持 Per-Monitor V2 高 DPI。

## 目录内容

- `Program.cs`：核心引擎源码（多屏检测 + Win32 单 HWND 桌面挂载 + D3D11/DirectComposition/Media Foundation COM 互操作 + 硬件 GPU 首尾叠化无缝循环 + 同步校准 + 托盘控制 + 自动暂停 + `--selftest` / `--selftest-multi` / `--selftest-loop` 自测模式）
- `SettingsForm.cs`：多屏壁纸设置窗口源码（Win11 深色风格 + GDI+ 显示器拓扑预览画布 + 同步/分屏独立配置）
- `app.manifest`：Per-Monitor V2 DPI 感知清单
- `app.ico`：256×256 应用程序图标
- `build.ps1`：一键零依赖编译脚本（使用系统自带 `csc.exe` 生成 `LiteVideoWallpaper.exe`）
- `register_start_menu.ps1`：一键注册到 Windows 开始菜单、`Win+R` App Paths 与已安装应用列表
- `config.example.txt`：配置文件示例

## 快速编译与使用

1. 编译（无需安装 Visual Studio 或 .NET SDK）：
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
   ```
2. （可选）注册到 Windows 开始菜单：
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\register_start_menu.ps1
   ```
3. 双击运行 `LiteVideoWallpaper.exe`：
   - 首次运行若未配置 `config.txt`，会自动弹出文件选择框挑选本地视频（支持 `.mp4` / `.mkv` / `.mov` / `.webm` / `.wmv`）；
   - 右键右下角托盘图标可打开「多屏壁纸设置...」、切换「同步模式 / 分屏独立模式」、更换同步/默认壁纸、点击「立即同步各屏进度」、通过「各屏幕快捷设置」按屏开关或挑选独立视频、在「循环首尾叠化」子菜单中即时调节叠化时长（关闭直切 / 0.5s / 1.0s / 1.5s 推荐 / 2.0s / 3.0s），以及控制暂停/继续（或双击图标）、省电保护开关与开机自启。

## 自测基准模式

单屏性能自测：
```powershell
.\LiteVideoWallpaper.exe --selftest "C:\Path\To\Video.mp4"
```
会在同目录生成 `selftest_result.txt`，输出视频分辨率、时长、播放/暂停 CPU 耗时与内存占用数据。

多屏并发与同步自测：
```powershell
.\LiteVideoWallpaper.exe --selftest-multi "C:\Path\To\Video1.mp4" "C:\Path\To\Video2.mp4"
```
会在同目录生成 `selftest_multi_result.txt`，验证多屏枚举、双播放器并发硬件解码、同步时间对齐、独立视频切换及配置文件读写往返。

DirectComposition 硬件叠化无缝循环自测：
```powershell
.\LiteVideoWallpaper.exe --selftest-loop "C:\Path\To\Video.mp4"
```
会在同目录生成 `selftest_loop_result.txt`，以 `400ms` 叠化连续跑通 2 次完整 DirectComposition 硬件叠化循环，校验 `DCompMode`、叠化步数、切换耗时、播放进度连续性与无错误事件。
