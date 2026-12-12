# Audio Bridge、Network Audio（5协议 AoIP）、Meris 与独立插件 UI 图录

> 层级：L3（模块组件/按钮/次级菜单图录；与现网源码一一对应）。涵盖 `audio-bridge/`、`network-audio/`、`draftroom/graph/ui/host-aoip-topology.*`、`meris/ui/` 与独立插件 `~/Projects/cl-utilities`（CLR Router / CLR 3D Panner）。

---

## 1. Audio Bridge：Chloe Input 与 Device I/O

### 1.1 Chloe Input（成熟基准）

- **源码**：`audio-bridge/chloe-host/ui/host-chloe-input.{css,js}` + `host/web-shell/ui/host-surface.css:7309-7353`
- **视觉与几何契约**：
  - 复用 `.graph-node.graph-io-node.is-in` 与 16px 窄轨竖向通道条（`host-chloe-input.js:213-232` `meterLayout`：`pitch: 16`、柱体 `14px`、`columns <= 32 ? count : count <= 64 ? 32 : 64`、`banks = count > 32 ? 2 : 1`、`nameHeight = glyphs * 14`、`trackHeight: 232`）。
  - 最小尺寸（`host-chloe-input.js:234-258` `minimum`）：`width = Math.max(spatialCapable ? 500 : 166, 116 + layout.columns * 16)`；`height = Math.max(spatialCapable ? 440 : 400, 50 + 14 * effectivePinRows, 97 + layout.banks * bankBody + (layout.banks - 1) * 8)`。
  - Spatial 模式（`channels >= 3` + 完整 `speakerLayout` + `meterStyle === "spatial"`）：`.graph-node-body` padding `4px 48px 28px 8px`，`.graph-spatial-meter` 上限 `360×360px`（`host-chloe-input.css:129-143`）。

![Chloe Input 卡片与实例/通道菜单](../assets/samples/audio-bridge/chloe-input-card-and-menu.png)
![Chloe Input/Output Spatial 圆形声场表形态](../assets/samples/audio-bridge/chloe-input-spatial-meters.png)
![Chloe Output 卡片与路由右键菜单](../assets/samples/audio-bridge/chloe-output-card-and-menu.png)

| 控件 | Selector | 交互与次级菜单 | 后端事件 |
|---|---|---|---|
| 实例选择器 | `.chloe-input-instance-btn` / `[data-chloe-input-instance]` | `height: 24px`，底线 `inset 0 -2px 0 var(--graph-node-accent-deep)`；状态类 `.live` / `.is-offline`；`openInstancePopup()`（`host-chloe-input.js:529-579`）列出 `None` 与已发现实例（1..64） | `fileGraphChloeRefresh`；选择后发 `fileGraphChloeSetNode`（`adoptChannels`） |
| 通道映射按钮 | `[data-chloe-input-map]`（`.cl-meter-name`） | `openChloeMapping()`（`host-chloe-input.js:709-739`）；`>16` 通道按每 16 路折叠为 `Channels 1–16` 子菜单；自动禁用本节点/跨节点已占用通道（`In use by ...`） | `fileGraphChloeSetNode`（`mapping`） |
| 电平轨与 S/M | `.chlora-io-channel.cl-input-meter`, `[data-chloe-input-solo]`, `[data-chloe-input-mute]` | `ChloraIoChannelUI`（缺省回退 `fallbackIoUI()` `581-655`）+ `smAdapter`（`941-972`），支持 S/M 刷选 | `fileGraphChloeSetNode`（`solos` / `mutes`） |

### 1.2 Device I/O（专用受限表面）

- **源码**：`audio-bridge/device-io/ui/host-device-io.{css,js}`
- **受限表面几何约束**（`host-device-io.css:196-214`, `host-device-io.js:6159-6174`）：
  - **横向通道行**：`.chlora-io-channel.cl-input-meter` 为 `grid-template-columns: 42px minmax(140px, 1fr) 96px`、`height: 20px`、`gap: 6px`；左 `[S][M]`（`42px`）、中 `12px` 高直角水平电平轨（`scaleX(--meter-level)`）、右 `96px` 通道映射选择器。
  - **最小尺寸**：标准模式 `width: 396`，`height: Math.max(118 + avbExtra + Math.min(channels, 24) * 22, 50 + ports * 18)`（`>24` 路启用纵向滚动）；Spatial 模式 `width: 420`、`height >= 460 + avbExtra`；Direct AVB 紧凑网格（`isDirectBypass`）2 列 `width: 336`（`<=8ch`）或 4 列 `width: 416`（`>8ch`），隐藏电平轨、S/M 与状态栏。
  - **单向 Snake**：Device Input 仅右侧输出 Snake（`right: -24px`），Device Output 仅左侧输入 Snake（`left: -24px`），禁止通用插件并行 Snake 添加。

![Device I/O 卡片与子菜单](../assets/samples/audio-bridge/device-io-card-and-submenu.png)
![Device I/O 硬件选择与缩放右键菜单](../assets/samples/audio-bridge/device-io-zoom-and-hw-menu.png)

| 控件 | Selector | 交互与次级菜单 | 后端事件 |
|---|---|---|---|
| 设备选择按钮 | `[data-device-io-device]` | 列出同协议设备并标 `· In use`；按协议追加 `appendAes67MenuRows`（`398-444`：Enable/Refresh/Import SDP/Open Settings）、`appendVbanMenuRows`（`595-638`：UDP 端口/Enable/Refresh/Stop/Open Settings）、`appendWebRtcMenuRows`（`639-694`：Session/Listener 状态/Enable/Stop Listener/Refresh/Open Settings） | `fileGraphDeviceConfigure`、`fileGraphDeviceAes67*`、`fileGraphDeviceVban*`、`fileGraphDeviceWebRtc*`、`ChloraQuickSidebar.open(...)` |
| 刷新按钮 | `[data-device-io-refresh]` | `26×26px`，清空错误与 AVB 流缓存并刷新（`2616-2622`） | `fileGraphDeviceRefresh` |
| AVB 链路行 | `[data-device-io-avb-link-row]`, `[data-device-io-avb-left]`, `[data-device-io-avb-right]` | 仅 Milan AVB 节点显示（`2503-2535, 3493-3553`）；Device Stream 选远端流与 Mac Stream，Mac Stream 在 Direct AVB 下显示 `Direct · <peer>` 并禁用 | `fileGraphDeviceAvbStreams`、`fileGraphDeviceAvbConnectStream`、`fileGraphDeviceAvbDisconnectStream` |
| 通道映射按钮 | `[data-device-io-map]` | 普通设备列出 `Off` + 物理通道（`>16` 路按 16 路分组子菜单）；Milan AVB 调 `buildAvbStreamMenuRows`（`3186-3265`）含 `Mac Stream` 三级子菜单与 `Disconnect S{n}` | `fileGraphDeviceSetNode`（`mapping`） |
| 行多选与右键菜单 | `.device-io-route` | 拖拽/Shift/Cmd 多选，右键或 `Shift+F10` 打开 `openSequentialChoice()`（`1713-1756`）：`"Map inputs/outputs sequentially"` | `fileGraphDeviceSetNode`（批量 `mapping`） |
| 通道数编辑器 | `[data-device-io-channel-display]`, `[data-device-io-channels]` | 单击/双击输入（`1..128`）、垂直拖拽（`Shift` 精细 `18px/step` vs `8px/step` × `uiScale()`）、`ArrowUp/Down`（`Shift` ±8）、**右键预设菜单** `[1,2,4,6,8,10,12,14,16,24,32,64,128]`（`2623-2860`） | `fileGraphDeviceSetNode`（`channels`） |
| 标签模式按钮 | `[data-device-io-label-mode]` | 切换 `Hardware (Device)`、`Auto`、`Numeric (1..N)` 及 `io.availableFormats` 制式（`2536-2570`） | `fileGraphDeviceSetNode`（`channelLabelMode`, `formatPreference`） |

---

## 2. Network Audio：5协议 AoIP 节点、拓扑与 WebRTC Listener

### 2.1 AoIP 节点卡片与拓扑抽屉

- **源码**：`draftroom/graph/ui/host-aoip-topology.{js,css}`、`host/web-shell/ui/host-surface.html:850-851`（`#graphClockPanel`, `#graphStreamsPanel`）、`host/web-shell/ui/host-quick-sidebar.{js,css}`。
- **实体与色域**：`.aoip-topo-root, .aoip-slice-popover` 独立作用域承载 4 主题 Token，区分 **HW / Bridge / AVB / AES67 / VBAN / WebRTC** 6 类实体与 Wire 状态（`neutral` / `asrc` / `sync` / `unlocked`）。
- **几何常量**（`host-aoip-topology.js:5-31`）：Clock Hero `256×68`、Clock Node `236×62`（最多 4 列，正交避障路由）；Streams Hero `248×64`、Streams Node `224×54`（轨道环绕 `ORBIT_RX1 = 416`）。
- **快捷侧边栏**：`ChloraQuickSidebar` 承载 AES67 / VBAN / WebRTC 详细网络配置与一键恢复按钮（`fileGraphDeviceAoipRecover`）。

![AoIP 节点卡片组](../assets/samples/network-audio/aoip-node-cards.png)
![AVB/Milan 与 AES67 收发节点细节](../assets/samples/network-audio/aoip-avb-aes67-detail.png)
![VBAN 与 WebRTC 收发节点细节](../assets/samples/network-audio/aoip-vban-webrtc-detail.png)
![AoIP 拓扑抽屉](../assets/samples/draftroom-graph/aoip-topology-drawer.png)

### 2.2 WebRTC Listener HTML

- **源码**：`network-audio/webrtc-core/ui/webrtc-listener.html`（1004 行，独立静态页，支持 Dark/Light 主题）。
- **布局与控件**：
  - 居中卡片 `main.cl-listener`（`width: min(420px, calc(100vw - 24px))`）。
  - 顶栏 `.cl-topbar`：`CHLORA MONITOR` + 4 个状态胶囊（`#pillState` IDLE/CONNECTING/LIVE、`#pillRtt`、`#pillLoss`、`#pillFormat`）。
  - 电平区 `.cl-meters`：L/R 两行 `12px` 水平峰值条（WebAudio `AnalyserNode`, `fftSize = 512`, `requestAnimationFrame` 驱动）。
  - 控制栏 `.cl-controls`：`#btnListen`（Listen/Stop）、`#btnMute`（M）、`#gainSlider`（`0..100`）、`#btnTheme`（主题切换）及 `#authBox`（HTTP 401 Bearer Token 表单）。
  - WHEP 信令：`OPTIONS /whep` → `POST /whep`（`application/sdp`）→ `PATCH` Trickle ICE（`If-Match: ETag`）→ `DELETE`（停止/`pagehide`）。

![WebRTC Listener 监听页面](../assets/samples/network-audio/webrtc-listener.png)

---

## 3. Meris 声学测量与校准系统

- **源码**：`meris/ui/host-meris.css`（7,715 行）、`meris/ui/host-meris.js`（20,375 行）、`meris/ui/meris-plot-engine.js`（6,740 行）、`meris/measurement/ChloraMeasurementController.h`（55+ JS Action）。
- **全局宏观尺寸与比例**（与 `meris-mac-porting-and-ui-spec.md` 实测对齐）：
  - 主弹窗 `.meris-modal`：`width: min(1464px, 100%)`、`height: min(848px, 100%)`、`border-radius: 10px`、`z-index: 12010`；入场 `220ms cubic-bezier(.16, 1, .3, 1)`，关闭 `120ms ease`。
  - 持久化顶栏 `.mw-header`：`height: 50px`（`padding: 0 16px 0 22px`），承载品牌 `"Meris"`、Step 1–5 导航（Pure-FR 跳过 Step 3）、`中 / EN` 双语胶囊（`[data-meris-lang-btn]`）、24 步交互向导按钮（`[data-meris-guide-btn]`）、云端徽章 `.meris-cloud-badge`、**Advanced ▾**（`.meris-advanced-popover`，`width: 452px`）、账号与关闭按钮 `.mw-close`。
  - 紧凑视口 `.meris-modal.is-compact-vh` 收紧工具条与 CTA（`min-width: 208px; height: 46px`；常规 CTA `min-width: 248px; height: 76px; font-size: 23px`）。
  - **Step 1**：`.meris-step1-body` `grid-template-columns: 280px minmax(0, 1fr)`；左栏 `System`（制式 2.0–9.1.6、Subwoofers 步进器、`LF Control`/`Pure FR`）、`Mic Array`（1..16 麦电平与 `.cal`）、`Capture & Target`（扫频电平 `-42..0 dBFS`、点位/倒计时步进器、目标导入）；右区自由跳线矩阵 + `meris-router-pink-btn` 粉噪试听 + `REF` 时序基准。
  - **Step 2 / 3 / 5**：`.meris-stage-split` `grid-template-columns: 228px minmax(0, 1fr)`；Step 2 含 Drawer 麦克风/点位切换、声道多选 Pill、合并测量主按钮 `#step2RemeasureSelectedBtn`、`<canvas id="liveSweepCanvas">` 及低信噪比弹层 `[data-lowsnr-overlay]`；Step 3 含 `#merisRegionalModeToggle`（Auto Mode）、分组 `[data-step3-group]` 与可拖拽 SUB/Main 边界 `<canvas id="step3FullSplCanvas">`。
  - **Step 4**：`.is-wide-rail` 扩宽至 `256px minmax(0, 1fr)`，含目标曲线与 Custom 点重置、Voicing（Bass Shelf/HF Tilt/Max Boost）、Global Low-Cut（HPF/Cutoff/Slope/LFE Gain）、Solver Mode（Phase Correction / Low Latency）与 5-Hop 云端求解进度浮层 `[data-step4-solver-overlay]`。
  - **Step 5**：`#step5CalibrationsBtn` 打开 Local/Cloud 校准管理器 Popover（批量选择/重命名/删除/预览/导入 `.zip`）、`Audition`（Calibrated/Bypass）+ `#step5TrimInput`、声道过滤芯片 `[data-step5-ch]`、`<canvas>` 结果图与 `Back`/`Done`。
  - **DraftRoom 双卡**：`Mic Input`（`324×248` 至 `356×456`，1..16 路）与 `Meris`（`minimum()` `{ width: 424, height: 318 }`，含迷你频响画布、`Calibrated/Bypass`、可编辑 `Trim`、侧链 `Mic` 引脚）。
- **`meris-plot-engine.js` 绘图引擎**：`setupCanvas` 强制 **4096 px** 物理背板硬上限；两级离屏图层缓存 `ensurePlotLayerCache`；`computeTagChipBox` 防重叠夹紧；Spectrogram 禁用 `shadowBlur` 并用 LUT 光栅缓存；导出 8 个绘图入口（`drawNodeActivePlot`, `drawLiveSweepPlot`, `drawSpl`, `drawImpulse`, `drawSpectrogram`, `drawStep3Chart`, `drawStep4TargetScopeChart`, `drawStep5DeployedChart`）。

![Meris 认证门禁 (Auth Gate)](../assets/samples/meris/meris-auth-gate.png)
![Meris Step 1 设置](../assets/samples/meris/meris-step1-setup.png)
![Meris Step 2 测量](../assets/samples/meris/meris-step2-measure.png)
![Meris Step 3 求解](../assets/samples/meris/meris-step3-solve.png)
![Meris Step 4 验证](../assets/samples/meris/meris-step4-verify.png)
![Meris Step 5 部署](../assets/samples/meris/meris-step5-deploy.png)
![Meris Advanced 浮层](../assets/samples/meris/meris-advanced-popover.png)
![Meris 24 步交互向导浮层](../assets/samples/meris/meris-guide-overlay.png)

---

## 4. 独立插件 UI：CLR Router 与 CLR 3D Panner（`~/Projects/cl-utilities`）

### 4.1 CLR Router

- **源码**：`~/Projects/cl-utilities/plugins/utilities/gain/`（`McRouterEditor.{h,cpp}`, `ui/cl-router.{html,js,css}`, `cl-router-sm.css`, `cl-strip-patch.css`, `cl-router-shared.js`）。
- **5 层 CSS Cascade**：`host-surface.css` → `cl-router.css` → `host-dark-themes.css` → `cl-router-sm.css` → `cl-strip-patch.css`；`applyAppearance` 锁定 VST3 **`0ms` 主题瞬切**。
- **布局比例**（`cl-router.css:16-36`）：4 行 Grid `38px / 28fr / 30fr / 42fr`（`min-height: 760px`）：
  1. 顶栏 `.cl-head`：`CL Router` 品牌、`#channelOrder`（Unified/Native Channel Order 菜单）、`#ioCounts`。
  2. INPUT 区 `.cl-input-section`：`#inputMeters`（56px 通道条）+ `#inputSpatial`（20% / `minmax(160px, 20%)`）。
  3. ROUTING 区 `.cl-routing`：SVG 菱形背景、左侧线性 Input 推子（`−30..+30 dB`，`#inputGainFader`/`#inputGainValue`）、双排端口 `#routeInput`/`#routeOutput` 与渐变路由线、右侧非线性 Master 推子（`−100..+12 dB`，`#masterFader`/`#masterValue`）。
  4. MIXER 区 `.cl-mixer`：`#mixerGrid` + `#outputSpatial`。
- **菜单与剪贴板**（`cl-router.js:2176-2358`）：右键数字框触发 `openNumberMenu`（Cut/Copy/Paste/Select All，经 `clRouter` 原生剪贴板 IPC）；右键工作区触发 `menuItems()`（Routing: Reset 1:1 / Disconnect All；Speaker format；Settings: UI size `75%..175%`、Reset window size、Channel width `48..112px`、Title/Body font 含 `"Follow Chlora"`）。

### 4.2 CLR 3D Panner

- **源码**：`~/Projects/cl-utilities/plugins/utilities/panner/`（`ClPannerEditor.{h,cpp}`, `ui/cl-panner.{html,js,css}`, `cl-panner-object.{css,js}` 等）。
- **布局比例**（`cl-panner.css:5-11`）：`#pannerApp`（`min-width: 1100px; min-height: 700px`），`44px` 顶栏 + 主工作区（左 Channel/Object 列 + 右 `--spatial-width` 上下 Input/Output Spatial 列）+ `24px` 底栏 `#layoutInfo`。
- **顶栏与模式**：`#panelMode`（Channel / Object）、`#format`、`#channelOrder`、`#uiScale`（含 Reset window size 及 `"Follow Chlora"` Title/Body font 子菜单）、`#ioCounts`、`#sendLink`（`#linkPanel`）、`#identity`（1:1）、`#clear`。
- **工作区控件**：Channel 模式含 `#routing` 端口线缆区与 `#inputControls`（Stereo `Width 0..200%` / `Pan −100..+100%`）；Object 模式含 `#objectPanel`（Preset、Space/Top/Front 视图、`#objectLayout` 扬声器坐标弹窗、SVG 轨迹画布 `#objectScene`、`#objectNebulaCanvas` 3D 频谱与 Fast/Medium/Slow 响应、关键帧/速度工具栏 `#objectPathTools` 与双标尺 `#objectFrameRuler`/`#objectDawRuler`）；右侧 `#inputSpatial` 含 `#quickPlace` 快速落点与 `#placementLayers` 层切换。
