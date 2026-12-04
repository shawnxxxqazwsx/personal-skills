# LiteVideoWallpaper

极简、超低占用的 Windows 原生硬件解码动态视频壁纸播放器（编译后单文件仅 ~37 KB，零第三方依赖，直接调用 Windows 系统自带 `.NET Framework 4.x` `csc.exe` 即可编译）。

## 核心特性

- **原生硬件直解（D3D11 + Media Foundation DXVA）：** 直接使用 Windows 原生 `IMFMediaEngine` / `IMFMediaEngineEx` 与 Direct3D 11 硬件视频解码管线，静音零音频流唤醒（不触碰 WASAPI / `audiodg.exe`），进程优先级默认 `BelowNormal`。
- **适配 Windows 11 24H2 / 26H2 新版桌面架构：** 支持 Win11 24H2+ `RaisedDesktop`（`Progman` + `SHELLDLL_DefView` 分层挂载，桌面图标正常显示与点击），同时保留经典 Win10 / Win11 `WorkerW` 兼容回退。
- **零占比自动暂停：**
  - **REAPER 运行时自动暂停**（零内存分配的 `FindWindow("REAPERwnd")` 检测，专为 DAW / 多通道录音护航）；
  - **窗口最大化 / 全屏 / 锁屏时自动暂停**（暂停时自动回收工作集内存，实测暂停状态 `0.00%` CPU、工作集内存可低至 `~12–25 MB`）；
  - **仅主显示器播放（默认开启）：** 避免给副屏或虚拟显示器重复开启多路 4K 解码，可随时在托盘菜单切换多屏。
- **自适应无黑边铺满：** 按显示器分辨率居中裁剪铺满（Cover/Fill），无拉伸变形、无黑边，支持 Per-Monitor V2 高 DPI。

## 目录内容

- `Program.cs`：完整 C# 源码（Win32 桌面挂载 + D3D11/Media Foundation COM 互操作 + 托盘控制 + 自动暂停 + `--selftest` 自测模式）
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
   - 首次运行若未配置 `config.txt`，会自动弹出文件选择框让你挑选本地视频（支持 `.mp4` / `.mkv` / `.mov` / `.webm` / `.wmv`）；
   - 右键右下角托盘图标可随时切换视频、暂停/继续（或双击图标）、开关「仅主显示器播放」「REAPER 运行时自动暂停」「窗口最大化/全屏自动暂停」「开机自动启动」以及「重新挂载桌面壁纸」。

## 自测基准模式

```powershell
.\LiteVideoWallpaper.exe --selftest "C:\Path\To\Video.mp4"
```
会在同目录生成 `selftest_result.txt`，输出视频分辨率、时长、播放/暂停 CPU 耗时与内存占用数据。
