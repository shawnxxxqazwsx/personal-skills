# Chlora UI 精选参考源码包 (`assets/reference-ui/`)

> **定位声明**：本目录为 **只读设计参考快照**（共 24 份现网核心 CSS/JS 文件，真源以 Chlora 仓库对应模块为准；已按所有者当前指示严格排除 `host-file-repair-denoise.*` 与 `host-file-repair-fade.*`）。新增或修改 Chlora UI 时可直接对照以下源码中的 CSS 变量、选择器、动效曲线与交互模式。

## 模块源码清单

### 1. `host/`（宿主壳体、四主题、Quick Sidebar 与文件浏览器）
| 文件 | 仓库真源 | 核心 Token / Selector / 交互模式 | 对应规范文档 |
|---|---|---|---|
| `host-surface.css` | `host/web-shell/ui/host-surface.css` | Light Paper 色域 (`--plate: #f2e5d1`, `--plate-hi: #fff7e9`, `--ink: #342a25`, `--wine: #7a2e3a`)、Topbar/Strip/Graph 基础排版、Z-Index 分层、Approved B 节点身份色 | [foundations.md](../../references/foundations.md)、[catalog-host-shell.md](../../references/catalog-host-shell.md) |
| `host-dark-themes.css` | `host/web-shell/ui/host-dark-themes.css` | `:root[data-theme="dark"]` Graphite (`#1a1a1a`)、Slate (`#1f242b`)、Carbon (`#1c1d1f`) 变量覆写；文末 7 类直接拖调数值框共享规则 (`180ms ease`) | [theme-inheritance.md](../../references/theme-inheritance.md)、[numeric-fields.md](../../references/numeric-fields.md) |
| `host-quick-sidebar.css` | `host/web-shell/ui/host-quick-sidebar.css` | 右侧 `24px` 竖脊 + `320px` 抽屉（`--qs-drawer-w`）、`500ms` 开合动效、DarkRoom `#181a1d` 隔离变量 | [workspace-layouts.md](../../references/workspace-layouts.md)、[motion.md](../../references/motion.md) |
| `host-file-browser.css` | `host/web-shell/ui/host-file-browser.css` | `#chloraFileBrowser` 三栏布局、`browser`/`ir-import` 双视图、4+2 隔离色板、`.cfb-copy-badge` 与 `.cfb-ctx-submenu` | [native-file-pickers.md](../../references/native-file-pickers.md)、[catalog-host-shell.md](../../references/catalog-host-shell.md) |
| `host-theme.js` | `host/web-shell/ui/host-theme.js` | `ChloraTheme`、`nodeColor(hue)` Approved B 节点色映射与主题校验 | [theme-inheritance.md](../../references/theme-inheritance.md) |
| `host-typography.js` | `host/web-shell/ui/host-typography.js` | 12 套 OFL 字体族（Manrope / Space Grotesk / Lora / Fraunces / Barlow Condensed 等）注册与运行时切换 | [foundations.md](../../references/foundations.md) |

### 2. `draftroom/`（DraftRoom 画布、Strip、内置节点、IR 与分析器）
| 文件 | 仓库真源 | 核心 Token / Selector / 交互模式 | 对应规范文档 |
|---|---|---|---|
| `host-stacked-canvas.css` | `draftroom/graph/ui/host-stacked-canvas.css` | All Graphs 多带堆叠画布、`.stacked-band-header`（`36px`）、`.stacked-band-divider`（`14px` 命中） | [workspace-layouts.md](../../references/workspace-layouts.md)、[motion.md](../../references/motion.md) |
| `host-aoip-topology.css` | `draftroom/graph/ui/host-aoip-topology.css` | 60% Streams 拓扑抽屉、4 协议（Hardware / AES67 / VBAN / WebRTC）着色、`--aoip-*-accent` 与 FLIP 动效 | [catalog-bridge-aoip-meris.md](../../references/catalog-bridge-aoip-meris.md)、[motion.md](../../references/motion.md) |
| `host-channel.css` | `draftroom/strip/ui/host-channel.css` | Align 节点 `270×96` 折叠卡与 `420px` 5 列浮窗、`@container (max-width: 404px)` 响应式窄列 | [strip-roles.md](../../references/strip-roles.md)、[catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md) |
| `host-strip-patch.css` | `draftroom/strip/ui/host-strip-patch.css` | Strip 路由菱形、端口样式与 Multi-Channel / Multi-Mono 补丁规则 | [strip-roles.md](../../references/strip-roles.md) |
| `host-stack.css` | `draftroom/nodes/ui/host-stack.css` | **成熟参考基准**：Stack v2 `228px` 折叠卡、`.stack-editor` 浮动通道条与 Inserts/Mixer 面板 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[components.md](../../references/components.md) |
| `host-lfo.css` | `draftroom/nodes/ui/host-lfo.css` | LFO `480×306` 调制卡、4 向调制端口、21 同步分频与 Custom Bézier 曲线编辑器 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md) |
| `host-ir-loader.css` | `draftroom/ir-loader/ui/host-ir-loader.css` | IR Loader `400×280` 卡片、`.ir-editor`（`1800×1240`）波形与裁切包络、Track 2 数值框聚焦 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[numeric-fields.md](../../references/numeric-fields.md) |
| `host-ir-distance.css` | `draftroom/ir-loader/ui/host-ir-distance.css` | IR Distance `840px` 弹窗、9.1.6 距离衰减曲线与 `120ms` 交互反馈 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md) |
| `host-level-meter.css` | `draftroom/analyzers/level-meter/ui/host-level-meter.css` | *受限表面*：多声道电平表柱、Target Band / Tolerance 线（`140ms`/`70ms`）与 `1.5px` 焦点环 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[webview-guardrails.md](../../references/webview-guardrails.md) |
| `host-nebula.css` | `draftroom/analyzers/nebula/ui/host-nebula.css` | *受限表面*：Jelly/Nebula `400×280` 卡片、5-slice 展开视图与**新同步 `540px` 16px 圆角 `.nebula-angles-overlay` / `.nebula-angles-editor`**（毛玻璃 + `260ms/200ms` 动效 + `76×28px` 无边框数值框） | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[motion.md](../../references/motion.md) |
| `host-nebula.js` | `draftroom/analyzers/nebula/ui/host-nebula.js` | Nebula `Detail` 展开、Phase Ramp 编辑器与**同步 `cl-panner-object.js` 的 `Speaker angles` 交互**（`freshFocus` 全选覆写、键盘 `Arrow`、`Shift` 0.1 步进、拖拽微调、遮罩点击关闭） | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[numeric-fields.md](../../references/numeric-fields.md) |
| `host-spectrogram.css` | `draftroom/analyzers/spectrogram/ui/host-spectrogram.css` | *受限表面*：Spectrogram / LFE Spectrum `280×240` 卡片、`960×408` 浮窗与 `1.5px` 焦点环 | [catalog-draftroom-nodes.md](../../references/catalog-draftroom-nodes.md)、[webview-guardrails.md](../../references/webview-guardrails.md) |

### 3. `darkroom/`（DarkRoom 独立工作区、Playback 与 Monitor）
| 文件 | 仓库真源 | 核心 Token / Selector / 交互模式 | 对应规范文档 |
|---|---|---|---|
| `host-file-graph.css` | `darkroom/workspace/ui/host-file-graph.css` | DarkRoom FileGraph 独立画布样式与节点容器 | [catalog-darkroom.md](../../references/catalog-darkroom.md) |
| `host-file-playback.css` | `darkroom/playback-monitor/ui/host-file-playback.css` | `.fg-playback-node` 紧凑卡、`.fgp-editor`（`1800×1240`）多通道波形与 Mel 频谱 | [catalog-darkroom.md](../../references/catalog-darkroom.md) |
| `host-file-monitor.css` | `darkroom/playback-monitor/ui/host-file-monitor.css` | `.fg-monitor-node`（`#2e587a` 蓝头）与 `#fileMonitorSettings` 弹窗 | [catalog-darkroom.md](../../references/catalog-darkroom.md) |

### 4. `audio-bridge/`（Chloe Input 成熟基准与 Device I/O 受限表面）
| 文件 | 仓库真源 | 核心 Token / Selector / 交互模式 | 对应规范文档 |
|---|---|---|---|
| `host-chloe-input.css` | `audio-bridge/chloe-host/ui/host-chloe-input.css` | **成熟参考基准**：Chloe Input 卡片、实例绑定与通道条样式 | [catalog-bridge-aoip-meris.md](../../references/catalog-bridge-aoip-meris.md) |
| `host-device-io.css` | `audio-bridge/device-io/ui/host-device-io.css` | *受限表面*：`16px` 窄轨通道条、`--device-meter-h: 112px` 与多协议硬件映射 | [catalog-bridge-aoip-meris.md](../../references/catalog-bridge-aoip-meris.md) |

### 5. `meris/`（Meris 5 步声学测量独立模态）
| 文件 | 仓库真源 | 核心 Token / Selector / 交互模式 | 对应规范文档 |
|---|---|---|---|
| `host-meris.css` | `meris/ui/host-meris.css` | `.meris-modal`（`min(1464,100%)×min(848,100%)`）、OKLCH `165°`、5 步轨宽（`280/228/256px`）、`.is-compact-vh` 响应与中英双语栈 | [catalog-bridge-aoip-meris.md](../../references/catalog-bridge-aoip-meris.md)、[workspace-layouts.md](../../references/workspace-layouts.md) |
