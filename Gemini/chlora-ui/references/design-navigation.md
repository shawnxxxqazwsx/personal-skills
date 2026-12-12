# 按语义找到规则与生产 Owner（`CU-*` 导航索引）

> 层级：L2 索引（冲突权威顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。`CU-*` 仅作定位标签，精确常数与行为以所链接的 L1/L2/L3 规范为单一来源。

---

## 表面成熟度与参考资格矩阵

| 表面 / 模块 | 参考资格 | 核心入口 | 约束说明 |
|---|---|---|---|
| **Host Chrome / Strip / DraftRoom Graph / `Stack v2` / `Chloe Input` / Group / Comment / Pin / File Source / Monitor Bus / Source Playback** | **成熟参考基准** | [catalog-host-shell.md](catalog-host-shell.md)、[catalog-draftroom-nodes.md](catalog-draftroom-nodes.md)、[workspace-layouts.md](workspace-layouts.md) | 组合节点与完整交互事务不得简化为单卡；复用完整 owner 与生命周期。 |
| **Device I/O / Analyzer 家族（`Jelly`、Spectrogram、LFE Spectrum、Level Meter）** | **专用受限表面** | [catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md)、[catalog-draftroom-nodes.md](catalog-draftroom-nodes.md) | 仅可复用公共 chrome 与 `1.5px` 焦点边框；专用暗面材料、16px 窄轨、仪器画布与功能预览不反向推广至常规节点。 |
| **DarkRoom / Repair（`#181a1d` 工作区、DeNoise、Fade）** | **独立隔离工作区** | [catalog-darkroom.md](catalog-darkroom.md) | 现行背景实测 `#181a1d`（Museum Deep Graphite，非历史注释所述纯黑），独占 `z-index: 9600` 空间与 `260ms/240ms/220ms` 遮罩转场，不作为 DraftRoom 默认样式。 |
| **Meris 5 步校准 & Mic Input 多麦卡** | **独立多步骤扩展系统** | [catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md) | OKLCH `165°` 强调体系 + 三层中英文排版（无斜体），需规避 [current-audit.md](current-audit.md#16-meris-多麦声学测量与校准系统) 所列 Dark 模式头部覆写与焦点缺陷。 |
| **独立 CLR Router / CLR 3D Panner** | **独立 VST3 插件产品** | [cl-router.md](cl-router.md) | 原生五层 CSS cascade、`0ms` 外观瞬切、不同推子律与 `"Follow Chlora"` 字体覆写，不混入 Graph Router。 |
| **Zero-JUCE `HostFileBrowserBackend` + `host-file-browser`** | **现行生产文件选择器** | [native-file-pickers.md](native-file-pickers.md) | 已全面替换已删除的 JUCE `HostIrFileChooser*` / `HostIrBrowserMotion.h`，保留 320/220ms smoothstep 与 `ω=30/32` 解析弹簧。 |
| **`host/web-shell/ui-app/`（SolidJS 1.9）** | **实验性下一代壳体** | [backend-frontend-architecture.md](backend-frontend-architecture.md)、[catalog-host-shell.md](catalog-host-shell.md) | 默认关闭（`CHLORA_BUILD_UI_APP=OFF`），仅作未来多栏壳体演进参考与 SolidJS 契约对照。 |
| **第三方插件 UI / 遗留 Clone I/O & `host-shell.html` / `host-foundry-themes.css`** | **排除 / 归档不可用** | [current-audit.md](current-audit.md) | 第三方插件内部皮肤不受约束（仅管宿主壳框与旁通开关）；遗留禁用文件严禁作为新设计模板。 |

---

## CU-LAYOUT
宏观视口骨架、分栏比例、响应式断点、DPI/UI 缩放与 Z-Index 分层栈。
- **规则与入口**：[workspace-layouts.md](workspace-layouts.md)、[backend-frontend-architecture.md](backend-frontend-architecture.md)、[foundations.md](foundations.md)。
- **关键实证**：生产 Topbar 实测 `.app` 首行 `44px`（`HostLayout.h` 仍记 `42px`）、Strip 三段纵向 `28% / 1fr / 35%`、Graph `#libraryRail` `40px ↔ clamp(170px,18vw,280px)`、`#nodeBrowser` `27px / 218px / 60%`、Quick Sidebar `24px + clamp(284px,22vw,320px)`、Z-Index `2`（画布层）→ `100000`（表面墨幕）。

## CU-NODE
新节点卡、布局分区、端口、Group/Stack、All Graphs 带或选中反馈。默认扩展已有身份，确需新身份须记录差异与颜色批准。
- **规则与入口**：[components.md](components.md)、[foundations.md](foundations.md)、[catalog-draftroom-nodes.md](catalog-draftroom-nodes.md)、[design-recipes.md](design-recipes.md#recipe-node)；源码定位查 [source-map.md](source-map.md)。
- **状态与验证**：核对 empty/ready/hover/focus/selected/bypass/disabled/pending/error、多通道、附着 Snake、Graph/UI zoom 与持久化拓扑/几何；注意 `Host` 中 `Level Meter` / `Spectrogram` 等非插件节点不得触发 `"Open editor"`（`DRN-01`/`DRN-02`）。

## CU-COLOR
四色域分工、Approved B 色板、节点身份色、语义状态色与字体角色。
- **规则与入口**：[foundations.md](foundations.md)、[theme-inheritance.md](theme-inheritance.md)、[strip-roles.md](strip-roles.md)、[brand-logo-palettes.md](brand-logo-palettes.md) 与商标色卡图鉴（`assets/atlas/brand-logo-swatches.html`，仅本地图鉴快照提供）。
- **关键约束**：四层色域隔离（Warm Paper/三暗色 + Analyzer 零色偏灰 + DarkRoom `#181a1d` + VST3 `0ms` 瞬切）；保留 Approved B、`clara-node-current-design-20261007-v1` 与 `COLOR-USER-API-01`（不暴露 WebUI 右键调色盘）。核实 `Slate` 与 `Carbon` 当前运行时入口锁死现状（`HST-02`）及 DarkRoom 混用 hex 现状（`DKR-05`）。

## CU-ACTION
普通瞬时命令与持续状态控件（Browser Scan 为命令参考；成熟 S/M 为状态参考）。
- **规则与入口**：[components.md](components.md)、[motion.md](motion.md)、[design-recipes.md](design-recipes.md#recipe-boolean)。正向标记 `data-ui-action="momentary"`，排除 `aria-pressed/checked/selected`、S/M/Ø、Play/Pause 与 slider/handles。
- **验证**：命令按压 `180ms` 内凹无位移；S/M 亮灭 `180ms`；规避 `UIA-01`（分段目标按钮误直触部署）与 `MRS-07`（文本符号替代 SVG）。

## CU-SWITCH
Host 真实 Checkbox（含 `role="switch"`）、分段滑块或 Matrix 选通格。
- **规则与入口**：[components.md](components.md)、[motion.md](motion.md)、六状态四主题图鉴（`assets/atlas/checkbox-refine.html`，仅本地图鉴快照提供）；源码 `host-surface.html` 的 `switchPaintValue`、`ChloraCheckboxUI.sync()`、`graphRouterCrosspointPaint`。
- **关键约束**：native `checked` 为唯一值源（250ms 墙钟 smoothstep）；校验 Checkbox 焦点环不得与选中底色相同（防 `MRS-03` 隐身）。

## CU-NUMBER
直接拖调数字、推子、只点击输入与数值表单（禁止因视觉统一强加 scrub）。
- **规则与入口**：[numeric-fields.md](numeric-fields.md)、[numeric-validation.md](numeric-validation.md)、[design-recipes.md](design-recipes.md#recipe-number)、[shared-controls.md](shared-controls.md#channel-settings)。
- **状态与验证**：Align/Graph `7%/12%/16%` 材料、`STRIP-EDIT-EXCEPTION-01`、连续拖拽 `Escape` 回滚、非法恢复原值、静态负号 `U+2212`；注意 `host-stack.js` `-100 dB` 键盘/ARIA 截断教训（`DRN-03`）与 `ui-app` `:root *` 覆盖 `ns-resize` 光标教训（`UIA-02`）。

## CU-ICON
`preview07` 抽象功能图解与操作图标（互不混用）。
- **规则与入口**：[components.md](components.md)、[design-recipes.md](design-recipes.md#recipe-preview)；冻结基准 `tests/fixtures/host_node_preview_v7.json`。
- **判定**：先写功能关系句再按三层语法绘制；SVG decorative 禁截指针/Tab；关闭按钮统一用 Reference SVG（不用文本 `×`，`LIBANA-SRC-01`）；transport/粉噪键用矢量 SVG 禁 Unicode 字符（`MRS-07`）。

## CU-WINDOW
内联展开、Graph 路由浮窗、小参数窗、大波形窗、原生文件浏览器与公共弹窗。
- **规则与入口**：[design-recipes.md](design-recipes.md#recipe-window)、[native-file-pickers.md](native-file-pickers.md)、[preset-workflows.md](preset-workflows.md)、[motion.md](motion.md)。
- **关键约束**：区分 Stage portal（`#graphRouterWindows`）、Screen-fixed（Distance `840px` / Fade `360px` / DeNoise `920×680`）、大波形浮窗（IR / Source Playback `1800×1240`）与 `#chloraFileBrowser`（`640×440..1600×1040` / Import IR `960×600`）；新开保完整范围、resize 保手动缩放、关闭执行 `inert` 与焦点归还。

## CU-MOTION
全仓抽屉、节点、弹簧、线缆、流光与电平物理时序模型。
- **规则与入口**：[motion.md](motion.md)（完整覆盖 Plugin Line Graph WAAPI vs Strip RAF 500ms、Node Bar 160–500ms 比例缩时、Quick Sidebar 500/320ms、DarkRoom 260/240/220ms 遮罩、All Graphs 240/160/260ms + `τ=65ms`、AoIP FLIP 260ms + 18/90ms stagger、Strip 选区解析弹簧 `ω=30/32`）。
- **关键约束**：命令与参数即时，装饰动效不延迟操作；全部过渡必须纳入 `@media (prefers-reduced-motion: reduce)`；禁用 `transition: all`。

## CU-WEB
WebView 护栏、四轨 `:focus-visible`、键盘导航、右键菜单阻止与双 WebUI 桥接约束。
- **规则与入口**：[webview-guardrails.md](webview-guardrails.md)、[shared-controls.md](shared-controls.md)、[backend-frontend-architecture.md](backend-frontend-architecture.md)。
- **关键约束**：全局禁用浏览器原生 outline、选区、右键菜单与 `cursor: pointer` 闪烁（清理 `MRS-06` 32 处违规）；严守四轨 `:focus-visible` 不混用（避免 `UIA-03` DarkRoom 焦点撕裂、`MRS-04/05` 吞焦点/缺焦点）。

## CU-MENU
上下文右键菜单、品牌菜单、原生 macOS 菜单栏与 Popover 菜单树。
- **规则与入口**：[design-recipes.md](design-recipes.md#recipe-button-menu)、[catalog-host-shell.md](catalog-host-shell.md)、[catalog-draftroom-nodes.md](catalog-draftroom-nodes.md)、[catalog-darkroom.md](catalog-darkroom.md)、[catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md)。
- **关键约束**：普通 `.ctx-menu`/`.ctx-submenu` `140ms` 纯 `opacity`（禁止加 `transform` 以免破坏 `fixed` 子菜单定位）；Brand 菜单 `220ms` Y−4；对齐 WebUI 与 `NativeGraphContextMenu` 能力差距（`DRS-05`），避免节点菜单漏项（`DRN-05`）与无效 `"Open editor"`（`DRN-01`）。

## CU-PLOT
频谱图、波形、曲线、瀑布图、时间轴、可拖 Handle 与原生 Metal/WebGPU 叠加。
- **规则与入口**：[components.md](components.md)、[surface-patterns.md](surface-patterns.md#cu-plot-patterns)、`meris/ui/meris-plot-engine.js`、`host/web-shell/ui/host-inline-plots.js`、`draftroom/analyzers/common/ui/chlora-analyzer-gpu-hub.js`（详见 [source-map.md](source-map.md)）。
- **要点**：WebKit Canvas2D 背板宽/高硬上限 `4096 px`；Spectrogram 禁 `shadowBlur` 并用两级离屏缓存；原生 Metal `ChloraInlinePlots` 手势期 `suspend()`、释放延迟 `3` 帧、手势后冷却 `650ms`。

## CU-DARKROOM
DarkRoom 工作区（`#181a1d`）、FileGraph 2:1 下半区、Sources/Playback/Monitor 与频谱修复工作区（DeNoise/Fade 暂不纳入参考基线）。
- **规则与入口**：[catalog-darkroom.md](catalog-darkroom.md)、[workspace-layouts.md](workspace-layouts.md)、[motion.md](motion.md)。
- **采样参考**：`../assets/samples/darkroom/darkroom-overview.png`、`darkroom-filegraph-workspace.png`、`darkroom-display-sidebar.png`、`darkroom-playback-monitor.png`、`darkroom-monitor-settings-modal.png`、`darkroom-repair-history-and-export.png`、`darkroom-node-menu.png`。

## CU-MERIS
Meris 5 步校准弹窗（`min(1464,100%)×min(848,100%)`）、24 步双语向导、Advanced Popover 与 `Mic Input` 多麦节点卡。
- **规则与入口**：[catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md)、[workspace-layouts.md](workspace-layouts.md)、[foundations.md](foundations.md) 中文三层字体栈（禁止假斜体）。
- **采样参考**：`../assets/samples/meris/meris-step1-setup.png` 至 `meris-step5-deploy.png`、`meris-advanced-popover.png`。

## CU-AOIP
5 协议 AoIP（HW/AVB/AES67/NMOS/VBAN/WebRTC）节点、Clock/Streams 拓扑与 WebRTC Listener。
- **规则与入口**：[catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md)、[catalog-host-shell.md](catalog-host-shell.md)（Quick Sidebar 5 Tab）、[graph-routing-objects.md](graph-routing-objects.md)。
- **采样参考**：`../assets/samples/draftroom-graph/aoip-topology-drawer.png`、`../assets/samples/network-audio/aoip-node-cards.png`、`webrtc-listener.png`、`../assets/samples/audio-bridge/device-io-card-and-submenu.png`。

## CU-CHROME
浮层、跨区拖放、全局快捷键、框选/缩放、滚动条、空/错/破坏性确认与小表单。
- **规则与入口**：[foundations.md](foundations.md)、[webview-guardrails.md](webview-guardrails.md)、[shared-controls.md](shared-controls.md)、[surface-patterns.md](surface-patterns.md#cu-chrome-patterns)。
- **判定**：破坏性操作采用内联确认（如 `.meris-cal-confirm-overlay`、`#storageConfirmation`、DarkRoom Replace 覆盖确认），禁止调用 `window.confirm()` / `prompt()`。
