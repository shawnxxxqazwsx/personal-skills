# Chlora 前后端模块架构与通信协议

> 层级：L1 架构基准（冲突顺序见 [SKILL.md](../SKILL.md)）。本文基于仓库现行 `main`（macOS）源码整理，所有路径、符号、通道参数与协议行为均溯源至真实文件。

---

## 1. 宏观运行态壳体拓扑

Chlora 桌面宿主 `Chlora.app`（`McHost`）采用 **AppKit 原生顶层窗口 + 单一全表面 `WKWebView` + 局部 Metal/Visage 原生叠加视口** 架构，并辅以独立 Unix Domain Socket 控制面（`control/`）。仓库中另有一套实验性 SolidJS 分栏壳体（`ui-app`）及已退役的历史双 WebView 混合页面残余：

| 壳体层次 | 核心 Owner | 运行状态 | 架构职责 |
| :--- | :--- | :--- | :--- |
| **现役主宿主壳体** | `MainComponent` (`host/app/MainComponent.h`) + `HostShell` (`host/web-shell/HostShell.h`) + `HostWebChrome` (`host/web-shell/HostWebChrome.h`) + `HostWebView` (`host/web-shell/ChloraHostWebViewMac.h/.mm`) | **生产启用** | 全表面加载 `host/web-shell/ui/host-surface.html`（映射为 `chlora://chlora.backend/` 根路径），统一承载 Strip、DraftRoom、DarkRoom、Device I/O、Quick Sidebar、Built-in File Browser 与 Meris 弹窗。 |
| **原生窗口与 GPU 子表面** | `ChloraAccountWindow` (`host/licensing/ChloraAccountWindow.h`, `ChloraAccountWindowMac.mm`)、`ChloraGpuWindowVisage.mm` (`host/gpu-viewport/src/`)、`ChloraAppKitBridge` (`host/app/ChloraAppKitBridge.h/.mm`) | **生产启用** | 账户登录窗为独立 AppKit `NSWindow`（`440×304`）；Inline Metal Plots / 分析器独立窗 / DarkRoom GPU 窗口由 Metal/Visage 绘制或叠加于 WebView 槽位之上；系统文件面板走异步 `NSOpenPanel`/`NSSavePanel`。 |
| **次代零 JUCE 分栏壳 (`ui-app`)** | `ChloraWebViewHostMac.h` + `host/web-shell/ui-app/src/App.tsx` + `cmake/ChloraUiApp.cmake` (`CMakeLists.txt:2166`) | **实验未接主窗** | 受 `CHLORA_BUILD_UI_APP`（默认 `OFF`）控制，仅编译 `chlora_native_shell_verify`，采用 `NSSplitViewController` + SolidJS 1.9 + Vite 6 + TypeScript 5。 |
| **早期双 WebView 混合壳体** | `host/web-shell/HOST_LAYOUT.md`、`host-shell.{html,css}`、`host-browser.{html,css}` | **历史遗留** | `HostWebChrome.h:1717-1720` 仍注册了 `host-shell.html/.css`（但主宿主不再导航加载）；`host-browser.html/.css` 仅保留在 `CMakeLists.txt:805-806`，未进 `HostWebChrome.h`。 |

---

## 2. 模块目录组织与构建映射 (`CMakeLists.txt` / `cmake/ChloraModulePaths.cmake`)

按照 `AGENTS.md` 模块层级契约，所有 UI 与前后端代码严格归属各自领域目录，并在 `cmake/ChloraModulePaths.cmake` 集中登记：

- **`CHLORA_HOST_INCLUDE_DIRS`** (`cmake/ChloraModulePaths.cmake:5-51`)：汇总 `host/{app,licensing,stub,engine,sandbox,web-shell,gpu-viewport/include}`、`core/{foundation,dsp,io,graph}/include`、`draftroom/{graph,gpu-canvas/include,strip,nodes,ir-loader,analyzers/...}`、`darkroom/{workspace,sources,playback-monitor,adm,repair,recovery,gpu-views/include}`、`audio-bridge/{chloe-host,route-service,app-takeover,device-io}`、`network-audio/{avb,aes67-host,common,nmos-core,vban-core,webrtc-core}`、`meris/measurement` 与 `control/{catalog,host-service}` 的头文件根。
- **`CHLORA_HOST_UI_DIRS`** (`cmake/ChloraModulePaths.cmake:53-70`，共 **16 个** UI 目录) + `network-audio/webrtc-core/ui`（独立 WebRTC 监听页 `webrtc-listener.html`）：
  1. `host/web-shell/ui`（核心壳体、主题、排版、Storage、Quick Sidebar、File Browser、Inline Plots 等 16 文件）
  2. `draftroom/graph/ui`（6 文件：GPU 线缆、AoIP 拓扑、Preset 预览、Stacked Canvas）
  3. `draftroom/strip/ui`（3 文件：Align / Channel、Strip 增量补丁）
  4. `draftroom/nodes/ui`（4 文件：LFO、Stack v2）
  5. `draftroom/ir-loader/ui`（4 文件：IR Loader、IR Distance）
  6. `draftroom/analyzers/common/ui`（1 文件：`chlora-analyzer-gpu-hub.js`）
  7. `draftroom/analyzers/level-meter/ui`（2 文件：`host-level-meter.{js,css}`）
  8. `draftroom/analyzers/nebula/ui`（2 文件：`host-nebula.{js,css}`，Jelly）
  9. `draftroom/analyzers/spectrogram/ui`（2 文件：`host-spectrogram.{js,css}`）
  10. `darkroom/workspace/ui`（2 文件：`host-file-graph.{js,css}`）
  11. `darkroom/sources/ui`（1 文件：`host-file-analysis-packet.js`）
  12. `darkroom/playback-monitor/ui`（4 文件：`host-file-monitor.*`、`host-file-playback.*`）
  13. `darkroom/repair/ui`（6 文件：`host-file-repair.*`、`host-file-repair-fade.*`、`host-file-repair-denoise.*`）
  14. `audio-bridge/chloe-host/ui`（2 文件：`host-chloe-input.{js,css}`）
  15. `audio-bridge/device-io/ui`（2 文件：`host-device-io.{js,css}`）
  16. `meris/ui`（3 文件：`host-meris.{js,css}`、`meris-plot-engine.js`）
  17. 补充独立页：`network-audio/webrtc-core/ui/webrtc-listener.html`

> 在开发构建中，`HostWebChrome.h` 支持对上述 16 个 `CHLORA_HOST_UI_DIRS` 执行带边界校验的磁盘热重载；生产发布包则从编译内嵌 `BinaryData` 读取（带 `surfaceAssetToken` 缓存键）。

---

## 3. 核心前端 ↔ 后端通信协议矩阵

### 3.1 `chlora://chlora.backend/` 自定义协议与静态/数据路由 (`HostWebChrome.h`)
- **底层机制**：`ChloraHostWebViewMac` 注册自定义 `WKURLSchemeHandler` 并通过私有 SPI `_registerURLSchemeAsSecure:` 将 `chlora://` 标记为安全源；开启 `WebGPUEnabled = YES` 且设置 `PreferPageRenderingUpdatesNear60FPSEnabled = NO` 以配合 120Hz ProMotion。
- **启动引导注入**：`HostWebChrome::injectBootZoom` 等在首帧加载前注入：
  - `window.__MC_HOST_BOOT_ZOOM__`（`zoomPct / 100`，控制 `document.body.style.zoom`）
  - `window.__MC_HOST_BOOT_FONTS__`（标题/正文字体偏好）
  - `window.__MC_HOST_BOOT_THEME__`（主题与调色板）
  - `window.__MC_HOST_SERVED_SURFACE__`（含每页唯一 `loadNonce` 作为 `epoch`）
- **高频数据 GET 路由** (`HostWebChrome::getResource`)：
  - `/` → `host-surface.html`（及 16 目录静态资源 `<asset>`）
  - `/source-wave/`、`/repair-data/`、`/repair-mask/`（DarkRoom 波形与修复掩模二进制切片）
  - `/analyzer-batch/`、`/node-meters/`、`/node-meters-batch/`（DraftRoom 多节点批处理电平和频谱数据）
  - `/nebula-frame/`、`/spectrogram-frame/`（分析器独立帧数据）

### 3.2 `mcHostChrome` JS → Native 事件桥 (`ChloraHostWebViewMac` ↔ `HostShell.h`)
- **前端发射**：WebUI 统一通过 `window.__JUCE__.backend.emitEvent("mcHostChrome", payload)`（底层经 `window.webkit.messageHandlers.chloraHostBridge` 投递至 C++）。
- **后端总控分发 (`HostShell::wireSurfaceEventHandler`, `HostShell.h:1305+`)**：
  - `fileBrowser*`（21 个动作，如 `fileBrowserSync/Navigate/Select/Submit/FallbackSystem`）→ `content_.handleFileBrowserWebAction`（`HostFileBrowserBackend.h:349-554`）。
  - `nativeInlinePlots` → `updateWebPlotSurfaces(event)`；`updateNativeRepairInlineOverlay` → `handleUpdateNativeRepairInlineOverlay(event)`。
  - 独立原生窗口生命周期：`openNativeAnalyzerWindow` / `closeNativeAnalyzerWindow`、`openNativeDarkRoomPlayback` / `closeNativeDarkRoomPlayback`、`openNativeDarkRoomRepair` / `closeNativeDarkRoomWindow`。
  - 壳体偏好：`setThemeMode` / `setDarkPalette`、`setRenderScale`（`HostShell.h:1524-1540`）、`setMcpEnabled`、`setZoom`、`setTitleFont` / `setBodyFont`、`setAlwaysOnTop`、`setSkipStripGraphOnly`。
  - 领域指令：`measurement*` / `merisSetCenterMic` 转 `ChloraMeasurementController`；`fileGraph*`、`patchbay*`、`routeAttach`、`loadPlugin` 等转 `MainComponent`。

### 3.3 `CRWS` 实时二进制 WebSocket 通道 (`ChloraRealtimeWebSocket.h`)
- **端点**：本地回环 RFC 6455 服务 `ws://127.0.0.1:<port>/rt?token=<hex>`。
- **帧格式**：自定义 12 字节 `CRWS` 二进制头，操作码 `ops 1–4`，状态码 `200/201/202/204/400/404/409/410/429/503`，承担高频低延迟连续流传输。

### 3.4 `ChloraInlinePlots` 原生 Metal 槽位接管协议 (`host-inline-plots.js:1-907`)
- **协作方式**：WebUI 对 `.graph-node`、`.spectrogram-editor`、`.fgp-editor`、`.fgp-source-editor`、`.fg-repair` 内的波形/频谱/电平槽位使用 `ResizeObserver` + `IntersectionObserver` 计算精确客户端坐标后，通过 `action: "nativeInlinePlots"`（带 `epoch` 与自增 `generation`）交由原生 Metal 覆盖绘制，原生完成挂载后回调 `ChloraInlinePlots.acknowledge(replyEpoch, replyGeneration, views)` 移交绘制权并隐藏 Web 底图。
- **反闪烁与手势保护**：
  - 平移、缩放、框选或拖拽期间（`blocked()` 返回真或 `isMotionBlocked()` 命中）立即调用 `suspend()` 将列表清空退还给 Web 底图，松手后经历 `MOTION_REATTACH_DELAY_MS = 650ms` 冷却再重新接管。
  - 从原生释放回 Web 绘制时，等待 `releaseFrames = 3` 个 `requestAnimationFrame` 确保 WebKit 合成器完成重绘后再撤下 Metal 覆盖层（`host-inline-plots.js:38-54`）。

### 3.5 `CFGANLY1` v2 / schema2 DarkRoom 分析包协议 (`FileGraphAnalysisPacket` ↔ `host-file-analysis-packet.js`)
- Base64 编码二进制瓦片流（单包上限 `76460` B Base64 / `57344` B 原始字节，JSON 信封上限 `196608` B），魔数 `CFGANLY1` v2：
  - `kind=1` Waveform min/max 分桶；`kind=2` STFT 生产瓦片（`CFGSTFT1`）；`kind=4` Mel 投影 STFT 栅格；Terminal 结束包。
  - 绑定 13 元组 `identity` 与 5 项 SHA-256 校验摘要；前端 `ChloraFileAnalysisPacket.sharedLedger` 执行内存配额背压（`decoded: 4 MiB`, `raster: 8 MiB`, `inflight: 2 MiB`, `control: 2 MiB`）。

### 3.6 `control/` 212 条标准控制目录与 MCP IPC (`control/catalog/commands.v1.json`)
- **格式与规模**：`chlora-control-registry/1`（`schemaVersion: 1`），共 **212** 条命令：
  - 按 `mcpFamily`：`graph` **141** / `session` **49** / `strip` **16** / `catalog` **6**。
  - 按 `executionKind`：`nativeLegacy` **211** + `graphSummaryProjection` **1**。
- **执行闭环 (`HostShell.h:2451-2478`)**：启用 `mcpServer_` 后通过本地 Unix Domain Socket (`chlora.control/1`) 接收请求，调用 `content_.handleControlRequest(reqVal)`；若 `dispatched.refreshSurface == true`，则触发 `syncWebChromeState()`、`reconcileNativeAnalyzerWindows()` 与 `webChrome_.pushSurfaceState(...)` 刷新前端。
- **零 JUCE 注册表与客户端**：C++ 侧通过 `mc::control::NativeRegistry` / `Registry`（`ChloraControlRegistry.h:1-141`）、`ChloraControlService.h`、`ChloraMcpEndpoint.h`、`ChloraMcpServer.h` 与 `control/cli/`（`ChloraControlNativeCore.h`）统一解析执行。

---

## 4. 自适应渲染调度与看门狗机制

1. **Shell 与电平表分级自适应定时器 (`HostShell.h:2495-2530`)**：
   - **主状态推送 (`shellTimer_`)**：窗口可见且操作活跃时 **`16 ms`（~60 Hz）**；动态参数调节目标下 **`33 ms`（~30 Hz）**；无活动超过 `500 ms` 降频至 **`100 ms`（10 Hz）**；静音且无 UI 活动超过 `2000 ms` 或窗口遮挡/最小化时退至 **`250 ms`（4 Hz）**。
   - **电平表遥测 (`meterTimer_`)**：在 ProMotion（≥100 Hz）显示下 **`8 ms`（120 Hz**，最小帧距 `7.5 ms`），标准屏 **`16 ms`（60 Hz**，最小帧距 `15 ms`）；活跃但无信号回落至 **`50 ms`（20 Hz）**，空闲降为 **`100 ms`**，深度空闲降为 **`250 ms`**。任意 UI 交互触发 `wakeTimersForActivity()` 立即恢复高频。
2. **WebKit GPU 进程看门狗与安全揭幕 (`HostWebChrome.h`)**：
   - `250 ms` 看门狗监控 `WKWebView` GPU 进程存活状态，若发生多次重启或不可用超过 `6 s`，自动回退至安全进程内（in-process）渲染以防黑屏；首帧 `paperRevealTimer_`（`2500 ms` 超时兜底）确保纸张背景必然显现。
3. **跨进程与键盘保护**：
   - 第三方 VST3/AU/CLAP 在 `host/sandbox/`（`PluginSandbox.h` / `NativePluginWorkerMain.mm`）独立进程池中运行，通过 `workerToken`/`workerRevision` 与主工程绑定。
   - 全局快捷键经 `MacHostSelectAllKey.mm` 拦截本地事件（`Cmd+A/0/+/-/=`、`Cmd+X` repairCut、`Tab` 房间切换）及 Carbon 全局热键 `Shift+Space`（`'McNL'`），同时保护文本输入与 IME composition。

---

## 5. 原生 GPU / AppKit 桥接与 `ui-app/` 实验壳架构

### 5.1 AppKit 与 GPU 视口桥接
- **`ChloraAppKitBridge` (`host/app/ChloraAppKitBridge.h/.mm`)**：无 JUCE 依赖封装 `NativeWindow`、`setMainMenuBar`（动态 `updateMenuItemState`/`Title`）、`showOpenDialogAsync`/`showSaveDialogAsync`（支持 security-scoped bookmark 捕获）及 `showAlertAsync`。
- **`host/gpu-viewport/`**：基于 Metal 与 CoreText 图集（`CoreTextAtlasMac.mm` + `GpuFrameClockMac.mm` + `ChloraGpuWindowVisage.mm`）渲染独立高帧率 GPU 窗口与 DarkRoom / Analyzer 叠加表面，脱离 WebView 主线程阻塞。
- **历史死桥提示**：`host/web-shell/ChloraNativeWebViewBridge.h/.mm` (`chlora::web::NativeWebViewBridge`) 仍在 `CMakeLists.txt:1112` 中编译，但 `HostShell` 与 `HostWebChrome` 已不使用该类。

### 5.2 `host/web-shell/ui-app/` SolidJS 1.9 实验壳架构
- **技术栈与构建**：SolidJS `^1.9.5` + Vite `^6.2.2` + TypeScript `^5.8.2` + Vitest `^5.1.2`（`package.json:12-20`），编译输出 `ui-app-dist` 供 `ChloraWebViewHostMac.{h,mm}`（`NSSplitViewController` 双栏容器 + `CrossPaneDragEvent` 跨窗拖放坐标翻译）在 `chlora_native_shell_verify` 中运行。
- **通信契约 (`ui-app/src/bridge/schema.ts` & `hostBridge.ts`)**：完全脱离 `__JUCE__`，前端调用 `window.webkit.messageHandlers.chlora.postMessage` 发送 60+ `HostCommand` 强类型命令，经 `window.__CHLORA_HOST_EVENT__` 接收 18 个 `HostEvent`；内置确定性零轮询 Mock 引擎支持浏览器独立启动。
- **组件划分 (`App.tsx` + 11 组件 + 2 样式文件)**：由 `App.tsx` 统一 `createStore` 驱动 `TopChromeBar`、`CatalogDrawer`、`QuickSidebar`、`StripInspector`、`NodeInspectorDrawer`、`NodeEditorsPanel`、`DarkRoomPanel`、`PatchbayPanel`、`MerisPanel`、`SettingsModal` 及统一数值事务组件 `NumericField`；`styles/tokens.css` 与 `styles/controls.css` 定义四轨 `:focus-visible`（Track 1 标准控件 / Track 2 `.chlora-num-field` / Track 3 原生输入 / Track 4 DarkRoom）。
