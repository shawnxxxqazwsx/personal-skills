# DraftRoom 内置节点、IR Loader、分析器与宿主节点全量图录

> 层级：L3 完整组件与交互图录（规范冲突时服从 L0/L1/L2；本页记录的现行源码与交互细节均来自仓库源码实证）。

---

## 1. 画布容器、公共节点契约与创建入口

- **DOM 根节点**：`<div class="graph-node ..." data-node="<idx>">`，由 `graphNodeInnerMarkup(node)`（`host/web-shell/ui/host-surface.html:41127-41297`）生成，几何约束由 `graphNodeMinSize(n)` / `graphNodeMetrics(n)`（`19475-19755`）计算，状态增量同步在 `updateGraphNodeElement(...)`（`48240-48995`），交互动作与双击/右键绑定在 `bindGraphNodeActions(...)`（`47580-47664`）。
- **节点端口与拖放规则**（见 [components.md](components.md)）：Scalar Jack `12×12` 圆、Bundle/Snake `18×10` (`r=3`)、Sidechain 方角 (`r=2`)；Group/Stack Fanout `18×18`。节点拖拽与端口连线在 `#graphWorld` 坐标系；浮动编辑窗（Align / Router / Merge / Stack / IR / Spectrogram）挂在 `#graphStage` 内的 `#graphRouterWindows`（`z-index: 90`），不随相机平移缩放，但受 UI Zoom 视口夹紧。
- **Node Drawer（`#nodeBrowser`）创建目录**（`host-surface.html:33640-33780`, `28835-28945`）：
  - `Device` Tab：`Device Input/Output`、`AVB`、`AES67`、`VBAN`、`WebRTC Receive/Send`
  - `Routing` Tab：`File Source`、`Chloe Input`、`App Input`、`Mic Input`、`Snake` (`addGraphBundle`)、`Merge` (`addGraphSum`)、`Fanout` (`addGraphFanout`)、`Monitor Bus`、`Monitor`、`Router` / `Matrix` (`addGraphRouter`)、`Align` (`addGraphChannel`)、`Stack` (`addGraphStack`)、`Cable Pin` (`addGraphCablePin`)
  - `Sound Design` Tab：`LFO` (`addGraphLfo`)、`IR Loader` (`addGraphIR`)、`Meris`
  - `Analyzer` Tab：`Level Meter` (`addGraphLevelMeter`)、`Jelly` (`addGraphNebula`)、`Spectrogram` (`addGraphSpectrogram`)、`LFE Spectrum` (`addGraphLfeSpectrum`)
- **全局画布快捷键**：`Shift+G` 创建 `Group`（`handleGraphGroupShortcut`）；`C` 新建或编辑选中 `Comment`（`handleGraphCommentShortcut`）；`Shift+Click` 或 `dblclick` 线缆添加 `Cable Pin`，`Alt+Click` 删除 `Cable Pin`（`removeGraphCablePins`）；`Cmd/Ctrl+Z` 与 `Cmd/Ctrl+Shift+Z` / `Cmd/Ctrl+Y` 全局 Undo/Redo；`Delete`/`Backspace` 删除选中对象。

---

## 2. 内置处理与路由节点（`draftroom/nodes/`, `draftroom/strip/`, `host-surface.html`）

### 2.1 `Stack`（Stack v2 — 逐通道插件机架与混音器）
- **源码 Owner**：`draftroom/nodes/ui/host-stack.js` (`window.ChloraStackUI`)、`host-stack.css`、`draftroom/nodes/AdvancedStackProcessor.h`（`kMinimumGainDb = -100.0f`，`kMuteFloorGainDb = -99.5f`，支持 `1–128 ch`）。
- **折叠卡片几何与 DOM**（`host-stack.js:562-668`, `host-surface.html:19530-19554`）：
  - **尺寸**：固定 `minW: 228px`；`compactH = 36 + 16 + visibleRows * 24 + (hasStatus ? 20 : 0)`（`visibleRows = clamp(summaryLen, 1, 6) + (summaryLen > 6 ? 1 : 0)`）。Snake 包裹态 `h = max(compactH, 68)`（`nIn:1, nOut:1, spacing:24, padTop:24, padBot:20`）；Discrete Scalar 态 `h = max(compactH, 44 + max(1, rawIn, rawOut) * 18)`（`spacing:18, padTop:40, padBot:12`）。无 `.graph-resize` 角柄。
  - **Header (`.graph-node-label`)**：`<strong data-graph-node-title>Stack</strong>`；通道数域 `.graph-stack-ch-field[data-stack-ch-field]` 内含 `input.stack-ch-input[data-stack-ch-input]`（`1..128`，支持 click-to-type 与拖调 -> `setGraphStackChannels`）+ `CH`；Snake 包裹切换 `button[data-graph-snake-wrap]`；展开按钮 `button.graph-router-expand-button[data-stack-expand]`（卡片双击同样调用 `ChloraStackUI.openEditor`，`host-surface.html:47619-47622`）。
  - **Body (`.graph-stack-card-body`)**：`.graph-stack-mounted-list[data-stack-mounted-list]`（最多显示 6 条已挂载链行摘要 + 溢出计数行）与状态条 `.graph-stack-card-status[data-stack-card-status]`。
- **展开浮动编辑器（`.stack-editor`, `z-index: 9500`, 聚焦 `9501`）**（`host-stack.js:4695-4790, 5170-5195, 6443-6539`）：
  - 居中挂载并夹紧于 DraftRoom 视口，支持 `.stack-editor-header` 拖拽移动与 `.stack-editor-resize` 调窗。
  - **顶栏 (`.stack-editor-header`)**：`.stack-editor-title-block`（`Stack`）、通道名模式切换 `button.stack-btn[data-stack-name-mode]`（`Names` / `1–N`）、关闭钮 `.chlora-window-close`。下方错栏 `.stack-editor-error[data-stack-editor-error][role="alert"]`。
  - **Inserts 区 (`.stack-inserts-container` > `.stack-inserts-track`)**：按列 `[data-channel="<ch>"]` 与行 `[data-stack-slot-index="<idx>"]` 网格排布（超过 `512` 单元格或 `28` 通道自动开启虚拟列表）。胶囊 `.stack-slot-capsule`：左键 `openGraphStackSlotEditor`，`Alt+Click` `setGraphStackSlotBypass`，空位加号唤起 `triggerPluginPicker` 插入插件。
  - **Mixer 区 (`.stack-strip-col[data-stack-strip-channel][data-ch]`)**：
    - 推子槽 `.channel-well[data-stack-fader-well][role="slider"]`（鼠标拖调可达 `-100 dB` `−∞`，`dblclick` 复位 `0.0 dB`；**现行缺陷**：`aria-valuemin="-60"` 且键盘 `End`/`ArrowDown` 下限误截断于 `-60 dB`）；多压缩行 `.channel-gr-track`（最多 3 条并行压缩 GR 表）；输出电平表；`S`/`M`/`Ø`/Bypass 钮（`setGraphStackChannelToggle`, `setGraphStackChannelGains`）；Armada 通道编组控制（`createGraphStackGroup`, `setGraphStackGroupToggle`）。
  - **次级右键菜单**：
    - 列右键（`host-stack.js:4195-4284`）：`Deactivate/Activate Channel (Pass-through)`（或批量选中通道 `setGraphStackChannelToggle`）、`Load Plug-in…`、`Reset Gain to 0.0 dB`、`Meter Mode` 子菜单（`Peak`/`RMS`）。
    - 插槽胶囊右键（`4286+`）：`Open Plug-in Editor`、`Bypass`/`Unbypass`、`Remove`/`Replace` 与跨通道复制粘贴。
    - 卡片右键：由 `showGraphNodeMenu` 提供 `Open Stack Editor`、Snake 切换、Duplicate、Delete。
- **主题与缺陷**：Light 主身份色 `--graph-node-builtin-stack: #3c5c75`，Dark `#294860`；`host-stack.css` 缺 Slate/Carbon 覆盖；存在 Fader 键盘/ARIA `-60` 截断与 Armada hex 组色冲突检查失效两项 bug（见 [current-audit.md](current-audit.md)）。

![Stack v2 卡片与通道条编辑窗](../assets/samples/draftroom-nodes/node-stack-card-and-editor.png)
![Stack v2 通道条与分组控制菜单](../assets/samples/draftroom-nodes/node-stack-group-menu.png)
![Stack v2 折叠空态与多载 Solo/Bypass 态对比](../assets/samples/draftroom-nodes/node-stack-states-and-bypass.png)

### 2.2 `Align`（逐通道增益、延迟与反相处理器）
- **源码 Owner**：`draftroom/strip/ui/host-channel.js` (`window.ChloraChannelUI`)、`host-channel.css`、`draftroom/nodes/AdvancedChannelProcessor.h` (`isChannel === true`)。
- **折叠卡片几何与 DOM**（`host-channel.js:4-10, 286-332`, `host-surface.html:19495-19509`）：
  - **尺寸**：固定 `CARD_WIDTH: 270px`；Full Snake 态 `96px`（`36px` header + `60px` overall）；Scalar 态 `max(96, 36 + 16 * visibleScalarRows + 16)`。无 `.graph-resize` 手柄。
  - **Header (`.graph-node-label`)**：`<strong data-graph-node-title>Align</strong>`、`span.graph-sum-channel-count[data-channel-count]`、`button.graph-router-expand-button.graph-align-expand-button[data-graph-align-expand]`（开关 `.align-editor-window`）。
  - **Body (`.graph-channel-overall[data-graph-channel-overall]`)**：整体 `MASTER` 三联控件——Gain 拖调/键入域 `input[data-channel-overall="gain"]`（`-100..+12 dB`，`<= -100` 显示 `−∞`）、Delay `input[data-channel-overall="delay"]`（`0..500 ms`）、Polarity 反相钮 `button[data-channel-overall="polarity"][data-sum-toggle]`（`Ø`），实时发 `setGraphChannelMasterControl`（拖动期带 `previewOwner`, `commit: false`）。双击/双触由 `bindReset`（`454-494`）复位零值。
- **展开浮动窗口（`.align-editor-window[role="dialog"][data-align-window]`）**（`host-channel.js:11-19, 1885-1975`）：
  - 挂载于 `#graphRouterWindows`，默认 `420px` 宽（`min 356×180px`），关闭过渡 `300ms`。
  - **顶栏 (`.align-editor-header`, `44px`)**：标题 `Align` + `.align-editor-count[data-align-window-count]`、镜像总体条 `.align-editor-overall`（同步 `gain`/`delay`/`polarity`）、关闭钮 `.align-editor-close.chlora-window-close[data-align-window-close]`。
  - **粘性表头 (`.align-editor-head`, `26px`) 与通道行 (`36px`)**：列为 `In`（LED 信号灯：`-60 dB` 静默阈值、`0.01 dB` 削波灯、`80ms` Peak Hold / `400ms` Clip Hold / `280ms` τ 释放）、`button.align-editor-col-format[data-align-format-trigger]`（左/右键唤起 `openAlignFormatMenu`：`Auto · <inferred>` (`0`)、`Numeric (1..N)` (`1`) 及环绕声制式 -> `setGraphChannelFormat`）、`Gain (dB)`、`S / M / Ø`（`[data-sum-toggle][data-channel-field]`）、`Delay (ms)` -> `setGraphChannelControl`。
- **现行缺陷**：在卡片 `.graph-node-label` 或空白边距处 `dblclick` 会漏出至 `emit("openEditor")` 并被后端拒绝；`host-channel.css` 残留废弃 `[data-theme="oled"]` 选择器。

![Align 卡片与展开逐通道调节窗](../assets/samples/draftroom-nodes/node-align-card-and-editor.png)
![Align 卡片右键与 Format 子菜单](../assets/samples/draftroom-nodes/node-align-format-submenu.png)
![Align 7.1.4 多声道卡片形态](../assets/samples/draftroom-nodes/node-align-714-multichannel.png)

### 2.3 `LFO`（调制波形发生器与参数映射器）
- **源码 Owner**：`draftroom/nodes/ui/host-lfo.js` (`window.ChloraLfoUI`)、`host-lfo.css`、`draftroom/nodes/AdvancedLfoProcessor.h`（7 波形、`kCurvePoints = 128`）。
- **固定卡片几何与 DOM**（`host-surface.html:19752-19753, 41302`, `host-lfo.js:4-7, 148-166`）：
  - **尺寸**：固定 **`480 × 306 px`**，`nIn: 0, nOut: 0`（`graphNodePinItems` 返回空数组），无音频端口、无 resize 手柄、无独立展开浮窗。
  - **调制端口**：四向边缘按钮 `button.graph-lfo-output.graph-lfo-output-{top,bottom,left,right}[data-lfo-output][data-lfo-side]`（支持拖拽至暴露参数旋钮或点击进入映射目标选择）。
  - **波形视口 (`.graph-lfo-curve-wrap`)**：`<svg class="graph-lfo-curve" data-lfo-curve viewBox="0 0 288 72" role="slider">`（网格、`path[data-lfo-path]` 原始线、`path[data-lfo-processed]` 平滑后曲线）、`<canvas data-lfo-wave-fade>`、`<canvas data-lfo-sweep>`（实时扫频光束）、叠加交互层 `<svg class="graph-lfo-curve-overlay">`（`[data-lfo-points]` 最多 32 个自定义直线/三次贝塞尔拐点、`<ellipse data-lfo-point>` 游标、`path[data-lfo-scan]`）及预览浮标 `[data-lfo-preview-label]`。
  - **底部控制条 (`.graph-lfo-controls`)**：
    - `Wave` 下拉菜单钮 `[data-lfo-wave]`（`Sine`, `Triangle`, `Ramp Up`, `Ramp Down`, `Square`, `Random`, `Custom`）。
    - `Tempo` 分段单选 `.graph-lfo-tempo-options[role="radiogroup"]`：`[data-lfo-tempo="sync"]`（`1/32`–`8/1` 共 21 档节奏分频 `0.125..32 beats`）与 `[data-lfo-tempo="free"]`（`0.01..10 Hz`）。
    - 数值拖调域：`[data-lfo-field="rateHz"]`（单位 `<small data-lfo-rate-unit>` 动态切换 `Hz` / 拍号）、`[data-lfo-field="phase"]`（`0..360°`）、`[data-lfo-field="smoothMs"]`（`0..1000 ms` 按百分比渲染）；全部修改经 preview/commit 发送 `setGraphLfo`（模型另带 `depth 0..1`、`offset -1..1`）。
- **主题与缺陷**：OKLCH `hue=320` 调色；`.graph-node-label` 处 `dblclick` 漏派无效 `openEditor`；`host-lfo.css:150-162` 对 `.graph-lfo-wire-hint` 无条件写 `transition: none;`，使随后的 `prefers-reduced-motion` 规则失效。

![LFO 卡片与波形控制面板](../assets/samples/draftroom-nodes/node-lfo-card.png)
![LFO Custom Bezier 曲线编辑态](../assets/samples/draftroom-nodes/node-lfo-custom-bezier.png)
![LFO 多波形与 Free Hz 纵向对比](../assets/samples/draftroom-nodes/node-lfo-waveforms-and-free-mode.png)

### 2.4 `Router` / `Matrix`（任意 N×M 通道路由与交叉矩阵）
- **源码 Owner**：`host/web-shell/ui/host-surface.html:19555-19577, 40249-40305, 41259-41278`、`host-dark-themes.css:1396-1437`、`draftroom/nodes/AdvancedRouterProcessor.h`。
- **折叠卡片 DOM & 尺寸**：
  - **Router 态**：`minW: 190px`，`minH = GRAPH_ROUTER_HEADER_H + GRAPH_ROUTER_BOTTOM_PAD + visibleRows * GRAPH_ROUTER_PIN_PITCH`（完整 Snake 包裹时 `spacing: 0`）。Header 含 `.graph-router-mode-switch`（`[data-graph-router-mode-choice="router"]` / `["matrix"]`）与 `[data-graph-router-expand]`；Body `.graph-router-ch-pair` 含入/出声道输入框 `input.router-ch-input[data-router-ch-role="in"|"out"]`（`1..128`，连线锁定时 `data-router-ch-locked="1"`）。
  - **Matrix 态** (`node.routerMatrix === true`)：由 `graphRouterCrosspointLayout(n, false)` 算得 `minW: matrixLayout.width`, `minH: matrixLayout.height + 30`。隐藏 ch-pair，呈现内联 `<canvas class="graph-router-crosspoint-preview" data-router-crosspoint role="grid">`（方向键选格、`Space` 切换交叉点）。
- **展开浮动面板（`.graph-router-matrix`, `z-index: 90`）**：
  - 最小尺寸 `620×280px`（Router/Merge/IR 模式）或 `380×280px`（Matrix 模式），可拖标题栏、角柄调窗。
  - 控件：`[data-graph-router-advanced-mode]`（Router ↔ Matrix）、`[data-graph-router-reset]`（`1:1` 复位）、左右 `INPUT` / `OUTPUT` 通道路 `S`/`M`/`Ø`（`graphRouterChannelControlMarkup`，支持刷选）、交互交叉点网格/连线画布。
- **4 主题支持**：Paper `--graph-node-builtin-router: #6f5139`；Graphite/Slate/Carbon 均已在 `host-dark-themes.css:1396-1437` 声明 `.graph-router-matrix` 强调色。缺陷：`dblclick` Router 标题空白触发无效 `openEditor`。

![Router 与 Matrix 展开编辑器](../assets/samples/draftroom-nodes/node-router-matrix-editor.png)
![Router Matrix 高级交叉点 Gain/Polarity 模式](../assets/samples/draftroom-nodes/node-router-advanced-mode.png)
![Router 紧凑单卡与 Matrix 缩略卡对比](../assets/samples/draftroom-nodes/node-router-compact-card.png)

### 2.5 `Merge` (`isSum`), `Snake` (`isBundle` / 侧挂), `Fanout` (`isFanout`), `Group`, `Comment`, `Cable Pin`
- **`Merge` (`isSum`, `AdvancedSumProcessor.h`)**：`minW: 340px`，`minH: 36 + 44 * sumInputs + 8`。控件含 `.graph-sum-channel-count`、展开 `[data-graph-sum-expand]`（共用 `ChloraRouterAdvancedView`）、分支与总输出 `[data-graph-sum-gain]`（`-100..+24 dB`）及 `.graph-sum-branch-controls` `S`/`M`/`Ø`（`Shift` 范围/`Cmd` 多选/单击独占 Solo -> `setGraphSumBranchStates`, `setGraphSumBranchPolarity`）。Paper `#634f6e`。
- **`Snake` (`isBundle` & 附着 Sidecar, `AdvancedBundleProcessor.h`)**：独立卡片 `76×68 px`（`1 in, 1 out`），显示 `[data-graph-bundle-mode]` 与 `[data-graph-bundle-lanes]`；附着侧边栏 `.graph-snake-stack` 带 `[data-graph-snake-add]`（`+` 并行分支）及子卡片 `.graph-router-sidecar-channels`（`minW: 132`, `[data-graph-snake-remove]`）。Paper `#5b5b36`。
- **`Fanout` / `Split` (`isFanout`)**：独立 `76×68 px`（`nIn:1, nOut:1`，Paper `#2e6262`）；Group 边界 Fanout 为 `18×18 px`（`.graph-group-fanout-interface`）同位双向穿透 Socket。
- **`Group` (`.graph-group-frame`)**（`host-surface.html:24115-24620`）：圆角 `14px` 框线、`12px` 边框命中带、`20px` 逆缩放 `.graph-group-resize` 手柄、顶部 `.graph-group-comment` 内联 `<textarea class="graph-inline-comment-editor">`；边框右键菜单含 `Save as Preset…`、`Delete Group & Contents`、`Ungroup`、`Remove from chain`、`Add input Fanout`、`Add output Fanout`。
- **`Comment` (`.graph-comment-frame`)**（`25020-25480`）：`minW: 132, minH: 88`，空画布默认生成 `352×154 px`；按 `C` 键入 `.graph-inline-comment-editor`。**缺右键菜单**。
- **`Cable Pin` (`.graph-cable-pin`)**（`35580-35660, 39455-39600`）：`g.graph-wire` 上的 SVG 锚点圆；`Shift+Click`/`dblclick` 线缆创建，拖拽移位，`Alt+Click` 删除。**缺右键菜单**。

![Merge, Snake 与 Fanout 节点家族](../assets/samples/draftroom-nodes/node-merge-snake-fanout.png)
![Merge 三分支并行汇合细节](../assets/samples/draftroom-nodes/node-merge-card-detail.png)
![Snake 总线与 Fanout 分支细节](../assets/samples/draftroom-nodes/node-snake-and-fanout-detail.png)
![Group 框、Comment 便签与 Cable Pin](../assets/samples/draftroom-nodes/node-group-comment-pin.png)

### 2.6 通用插件包装卡（VST3 / AU / CLAP Node）
- **尺寸公式**（`host-surface.html:19705-19749`）：`minW = max(110, 84 + min(max(mainRows, sidechainIn), 8) * 2)`，`minH = max(64, 50 + (mainRows + sidechainIn + (sidechainIn>0?0.75:0)) * spacing)`（`spacing`: `<=16` pins 用 `32`，`17..32` 用 `24`，`>32` 用 `18`）。带四角 `.graph-resize`。
- **控件**：Header 含 `<strong data-graph-node-title>`、暴露参数配置钮 `button.graph-parameter-config[data-graph-config]`（`configureGraphParameters`）、Snake 包裹钮 `[data-graph-snake-wrap]`；Body 含 `<small data-graph-node-summary>`、旋转旋钮网格 `.graph-parameter-knobs` > `.graph-parameter-knob`（`setGraphExposedParameter` / `openGraphCanopyMenu`）、侧链标记 `.graph-sidechain-label`（`SC IN`）与隔离 worker 恢复钮 `[data-worker-retry]`（`retryPluginWorker`）。双击打开原生插件界面（`emit("openEditor")`）。

![通用 VST3/AU/CLAP 插件包装卡片](../assets/samples/draftroom-nodes/node-plugin-wrapper.png)
![插件包装卡折叠/Bypass 灰化与展开对比](../assets/samples/draftroom-nodes/node-plugin-wrapper-collapsed-and-bypassed.png)

---

## 3. IR Loader（`draftroom/ir-loader/`）

- **源码 Owner**：`host-ir-loader.js` / `.css`、`host-ir-distance.js` / `.css`、`AdvancedIrLoaderProcessor.h`、`IrDistanceCurve.h`、`IrRouterMatrix.h`。
- **折叠卡片（`.graph-node.is-ir-loader`）**（`host-ir-loader.css:23, 48-49`, `host-ir-loader.js:5-9, 29, 34-36, 1878`）：
  - **尺寸**：`min-width: 400px; min-height: 280px;`（无 `.graph-resize`）。内部 4 行网格（`inset: 47px 18px 10px; grid-template-rows: minmax(88px,1fr) 27px 57px auto; gap: 5px`）。
  - **Header**：标题 `[data-graph-node-title]`、Snake 切换 `[data-graph-snake-wrap]`、`button.ir-routing-open[data-ir-routing-open]`（展开 `ChloraRouterAdvancedView` 并排 Input/Output Router，支持 `2×2` 至 `15×15 / 9.1.6`）、`button.ir-distance-open[data-ir-distance-open]`（仅 Bank 模式启用 Distance 弹窗）、展开钮 `button.graph-router-expand-button[data-ir-expand]`。
  - **Body**：波形缩略图、状态与载入条（`[data-ir-load]` `Load WAV` -> `loadGraphIR`、`[data-ir-load-group]` `Load Bank…` -> `requestGraphIRGroupImport`、`[data-ir-retry]` -> `retryGraphIR`）、5 参数控制区（`[data-ir-field="wet|gainDb|preDelayMs|decaySeconds|sizePercent"]` -> `setGraphIRControls`）。

![IR Loader 折叠卡片](../assets/samples/draftroom-ir-loader/ir-loader-card.png)
![IR Loader 单文件 4ch WAV 模式](../assets/samples/draftroom-ir-loader/ir-loader-single-file-mode.png)
![IR Loader 通道映射与内部路由菜单](../assets/samples/draftroom-ir-loader/ir-loader-channel-mapping-menu.png)

- **全屏/大尺寸波形编辑器（`.ir-editor-overlay > .ir-editor`, `z-index: 12010`）**（`host-ir-loader.js:2366-2370, 2842-2843, 3101-3113`）：
  - **尺寸**：默认 **`1800 × 1240 px`**（持久化键 `mcHost.irEditor.v1`），允许范围 `640×440 .. 2200×1440 px`（视口夹紧）。含 `.ir-editor-resize` 与 `.ir-editor-close.chlora-window-close`。
  - **控件**：振幅缩放 `[data-ir-preview-scale]`（`0.25x..16x`）、时间轴缩放 `.ir-time-zoom` 与滚动条 `.ir-time-scroll`；行列表 `.ir-editor-row` 包含 `master` 行（`-1`）及按 16 路 / 2×8 视觉分组分页的通道行。每行提供：`[data-ir-solo]`（按下实时试听 `beginGraphIRAudition`/`endGraphIRAudition` + `setGraphIRSolo`）、起止与淡入淡出拖拽手 `[data-ir-handle="start|end|fadeIn|fadeOut"]`、时间数字域 `[data-ir-time-value]`、剪辑增益推子 `.ir-clip-gain[data-ir-gain-fader]`（`-60..+12 dB`）与数字框 `.ir-clip-gain-value` -> `previewGraphIRGains` / `setGraphIRGains` / `setGraphIREdits`。

![IR Loader 波形与裁切编辑窗](../assets/samples/draftroom-ir-loader/ir-loader-waveform-editor.png)

- **子弹窗 1 — Bank 导入对话框（`#chloraFileBrowser.cfb-dialog[data-view="ir-import"]`, `z-index: 12020`）**（`host-ir-loader.css:340-385`）：
  - 尺寸 `min 600×400`，默认 `960×600`，`max 1480×960`，圆角 `18px`。含声道制式选择、输出声道数拖调框（`1..128`）、文件拖拽槽位配对、复制副本徽章（支持 `Shift/Alt` 与右键子菜单）、Undo/Redo（`Cmd/Ctrl+Z/Y`）-> `submitGraphIRImport`。**全仓唯一显式写了 Light / Graphite / Slate / Carbon 四套选择器的弹窗**（目前暗色三档共用 `#3d3b3b` 底与 `#ee9fb5` 玫瑰粉强调）。

![IR Bank 批量映射导入弹窗](../assets/samples/draftroom-ir-loader/ir-loader-import-modal.png)

- **子弹窗 2 — Distance 距离衰减曲线（`.ir-distance-overlay > .ir-distance-dialog`, `z-index: 12020`）**（`host-ir-distance.js/.css`）：
  - 固定宽度 **`840px`**，内置 `300px` 高 SVG 衰减曲线图。控件：`[data-ir-distance-enabled]` 旁通开关、`1–5m` 距离、深度 `0..48 dB`、`linear` / `logarithmic` / `inverse` 预设切换、双三次贝塞尔控制柄与关闭 `[data-ir-distance-close]` -> `previewGraphIRDistance` / `clearGraphIRDistancePreview` / `setGraphIRDistance`。

![IR Distance 距离衰减曲线弹窗](../assets/samples/draftroom-ir-loader/ir-loader-distance-modal.png)

---

## 4. 分析器家族（`draftroom/analyzers/` — 专用受限表面）

> 遵守 `chlora-ui` 边界约束：Analyzer 家族（`Level Meter` / `Jelly` / `Spectrogram` / `LFE Spectrum`）为**零色偏中性灰专用表面**（Light `#e2dfd2` / `oklch(86% 0 0)`，Dark `#252525`），统一 `1.5px` `:focus-visible` 外框，**不作为宿主成熟参考基线推广**。

- **公共 GPU 与通信层（`common/`）**：`chlora-analyzer-gpu-hub.js`（`window.ChloraAnalyzerHub`）管理单例 WebGPU 设备与 WebGL2 回退、`IntersectionObserver` 视口裁剪、主 `rAF` 渲染调度及可选 `ViewportCompositor`（默认关闭，`__CHLORA_VIEWPORT_COMPOSITOR_ENABLED__` 为真时启用）；后端 `AnalyzerPushHub.h` / `AnalyzerViewLeases.h` 通过 CRWS op 1/2 推流，受 `NativeAnalyzerWindowManager` 原生窗口租约门控。

### 4.1 `Level Meter`（`host-level-meter.js` / `.css`, `AdvancedLevelMeterProcessor.h`）
- **几何与 DOM**（`host-level-meter.js:162-166`）：`minW = max(480, 268 + min(16, ch) * 28)`，`minH = 111 + ceil(ch / 16) * 260`（最高 `128 ch`，超过 `16 ch` 禁用 Canvas2D `shadowBlur`）。可角落 `.graph-resize` 缩放，**无独立展开浮窗**。
- **控件与联动**：Peak/RMS 切换 `[data-level-mode="peak|rms"]`（存 `localStorage`）；目标电平开关/输入框 `[data-level-target-level-toggle]` / `[data-level-target-level-input]` 与公差 `[data-level-target-tolerance-input]`（及画布可拖 `.level-meter-target-line` / `.level-meter-tolerance-line`）-> `setGraphLevelMeterTargetLevel`；Reset 钮 `.level-meter-reset[data-level-reset]` -> `resetGraphLevelMeter`；下拉菜单 `[data-level-target]`（`5.1` [6] / `Stereo` [2] -> `setGraphLevelMeterTarget`）与 `[data-level-format]` -> `setGraphLevelMeterFormat`；联动只读徽章 `.level-meter-bandpass-badge`（同步 Jelly BP 频率）。另导出 `createEmbeddedMeter` 供 LFE Spectrum 复用。主强调色 `--level-meter-color`（Dark `oklch(77% 0.105 232)` / Light `oklch(50% 0.118 236)`）。
- **现行缺陷**：卡片右键含无效 `"Open editor"` 项；卡片无 `[data-graph-parameter-control]` 包裹，**任意位置双击均会派发无效 `openEditor`**。

![Level Meter 多声道电平分析器卡片](../assets/samples/draftroom-analyzers/analyzer-level-meter.png)
![Level Meter 紧凑纯表柱态 vs Loudness 态](../assets/samples/draftroom-analyzers/analyzer-level-meter-compact.png)
![Level Meter 右键设置与标准菜单](../assets/samples/draftroom-analyzers/analyzer-level-meter-settings.png)

### 4.2 `Jelly`（原 Nebula — 三维声像果冻场分析器，`host-nebula.js` / `.css`, `AdvancedNebulaProcessor.h`）
- **几何与内联 `Detail` 展开**（`host-nebula.css:38`, `host-surface.html:21350`）：`minW: 400`, `minH: 280`（最大 `16 ch`），带 `.graph-resize`。无独立主浮窗——卡片顶栏 `[data-nebula-expand]` (`Detail`) 与卡片 `dblclick`（`host-surface.html:47626`）在卡片内原地展开 5 切片视图 `.nebula-details`（`Ground`, `Height`, `Front`, `Mid`, `Rear`，每片可点 `[data-nebula-solo="0..4"]` -> `fileGraphSetNebulaSolo`）；常规态显示 `Top` / `Front` 双视图。
- **卡片全量控件**：顶栏 `[data-nebula-links]`（`Lite`/`All` `role="radiogroup"`）、`[data-nebula-phase-mode]`（`Phase` 复选）、`[data-nebula-expand]`；底栏 `[data-nebula-format]` 制式菜单、`[data-nebula-angles]`（打开扬声器角度弹窗）、`[data-nebula-outline]`、`[data-nebula-smooth]`（`Fast 0.35`, `Medium 0.65`, `Slow 1`）、`[data-nebula-phase]` 相位相关条、`[data-nebula-bp-toggle]`（`BP`/`Full`）+ 交互色谱滑轨 `[data-nebula-bp-track]`（`20 Hz..22.05 kHz` 24 dB/oct，手柄可拖可双击复位，支持方向键/`[]`/`Shift`）-> `setGraphNebulaSettings` / `setGraphNebulaViewing`。
- **两个专用子模态框**：
  1. `openLayoutEditor`（`.nebula-angles-overlay` / `.nebula-angles-editor`，`z-index: 12100`，**同步自 `CL 3D Panner` `#objectLayoutDialog`**：`540px` 宽 `16px` 圆角暖纸/暗色卡片，毛玻璃遮罩 `rgba(52,42,37,.22)` + `backdrop-filter: blur(2px)` / 暗色 `rgba(0,0,0,.58)`，`260ms cubic-bezier(.16,1,.3,1)` 进场 / `200ms cubic-bezier(.4,0,.2,1)` 离场，`16px var(--font-title)` 酒红标题，`76×28px` 无边框 hover 阴影 Chlora 数值框支持 `freshFocus` 全选覆写、`Arrow` + `Shift` 0.1 步进与纵向拖拽微调，底部 `Reset layout` + `Cancel` + `Apply angles`）。
  2. `openRampEditor`（`.nebula-editor-overlay` > `.nebula-ramp-editor`, `z-index: 12000`, 宽 `480px`，由 `ChloraNebulaUI.openRampEditor` 唤起）：`-1..+1` 相位色标停靠点编辑器（RGB 滑块/Hex、`Add`/`Remove`/`Reset`，默认 `#E5484D/#8A8A8A/#3E8BFF` 5-stop）-> `setGraphNebulaSettings({ phaseColorStopsText })`。
- **现行缺陷**：卡片右键菜单误注入 `"Open editor"`。

![Jelly (Nebula) 三维声像与相位色谱控制](../assets/samples/draftroom-analyzers/analyzer-nebula-jelly.png)
![Jelly (Nebula) 5-Slice 展开细节](../assets/samples/draftroom-analyzers/analyzer-nebula-expanded-5slice.png)
![Jelly (Nebula) 扬声器角度弹窗](../assets/samples/draftroom-analyzers/analyzer-nebula-angles-modal.png)

### 4.3 `Spectrogram` 与 `LFE Spectrum`（`host-spectrogram.js` / `.css`, `AdvancedSpectrogramProcessor.h`）
- **折叠卡片与浮动窗**：卡片 `min-width: 280px; min-height: 240px;`（`host-spectrogram.css:108`，可 `.graph-resize`）。点击 `[data-spectrogram-expand]` 弹出 `.spectrogram-editor`（`.spectrogram-editor-overlay`, `z-index: 12000`），默认 **`960 × 408 px`**（`min 320×240 px`, `js:5221-5222, 5298`），同源绘制单一 `[data-spectrogram-canvas]`。
- **控件矩阵**：可拖 `[data-spectrogram-threshold-line]` / `[data-spectrogram-tolerance-line]` 与输入框 `[data-spectrogram-threshold]` (`Target`) / `[data-spectrogram-tolerance]` (`Tol`) -> `setGraphSpectrogramThreshold`；噪声参考 `[data-spectrogram-noise]`（`Pink`/`White`）；
  - *Spectrogram 模式*：`[data-spectrogram-lowpass]`（`LPF 20..20000 Hz`）+ `[data-spectrogram-lfe]`（`LF` 复选框 -> `setGraphSpectrogramLfe`, `addGraphLfeSpectrumBeside`）。
  - *LFE Spectrum 模式*：`[data-spectrogram-channel]`（`Ch 1..128`）+ 嵌入式 `.spectrogram-lfe-meter`（`createEmbeddedMeter`）-> `setGraphSpectrogramMeterTarget`。
- **现行缺陷**：右键含无效 `"Open editor"`；标题/边距 `dblclick` 误派发 `openEditor`。

![Spectrogram 与 LFE Spectrum 卡片及浮窗](../assets/samples/draftroom-analyzers/analyzer-spectrogram-lfe.png)
![Spectrogram 高分辨率展开浮窗 (960×408)](../assets/samples/draftroom-analyzers/analyzer-spectrogram-expanded-editor.png)

---

## 5. 宿主总线与伴生模块节点速查（跨域参照）

- **Graph IN / OUT**（`host-surface.html:19711-19735, 41161-41200`）：Input meters + GAIN `-30..+30 dB` (`[data-graph-input-gain]`)；Output meters + MASTER `-100..+12 dB` (`[data-graph-master-gain]`)；受 `graphIoAlignedMinHeight` 对齐。
- **File Source (`graphNodeIsFileSource`) / Monitor Bus (`graphNodeIsFileMonitor`) / Node Playback (`fg-playback-node`)**：详见 [catalog-darkroom.md](catalog-darkroom.md)（其中 `Node Playback` 默认 `440×260 / 440×286` 并存在右键/双击误发 `openEditor` 的问题）。
- **Chloe Input (`isChloeInput`) / Device Input & Output (`HW` / `App` / `AVB` / `AES67` / `VBAN` / `WebRTC`) / Mic Input / Meris / AoIP 拓扑**：详见 [catalog-bridge-aoip-meris.md](catalog-bridge-aoip-meris.md)（均已在 `showGraphNodeMenu` 与 `bindGraphNodeActions` 中正确屏蔽了通用 `openEditor`）。

![File Source 节点卡片](../assets/samples/draftroom-nodes/node-file-source-card.png)
![Monitor Bus 7.1.4 节点卡片](../assets/samples/draftroom-nodes/node-monitor-bus-card.png)
![Mic Input 校准麦克风卡片](../assets/samples/draftroom-nodes/node-mic-input-card.png)
![Meris Graph 声学节点卡片](../assets/samples/draftroom-nodes/node-meris-card-in-graph.png)
