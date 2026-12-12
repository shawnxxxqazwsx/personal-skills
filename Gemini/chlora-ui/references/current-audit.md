# 全模块 UI 错误、样式冲突、死代码与已知例外总台账

> 层级：L3 证据（冲突权威顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。
> 本台账汇聚 Wave 1 全仓静态与源码级审查实证结果（全部带精确 `file:line` 或 selector/API 溯源），并完整保留既定已批准例外边界。若某个既有参考存在已知缺陷，新设计必须遵守 L2 规则而不复制缺口；若属刻意保留的作用域/语义差异，则保持边界不误删。

---

## 1. 全仓实证 UI 缺陷总账（按仓库模块分组）

### 1.1 `host/` 宿主壳体与公共组件

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `HST-01` | `host/app/ChloraAppKitBridge.mm:1548-1660` (`makeDefaultChloraMenuBarSpec`) vs `host/web-shell/HostShell.h:966-1069` (`installNativeMenuBar`) | **原生菜单栏分裂与快捷键丢失**：`HostShell::installNativeMenuBar()` 整体覆写默认 AppKit 菜单规格，导致丢失 `Settings… (Cmd+,)`、`File -> Close Project (Cmd+W)` 及整个 `Audio` 菜单（Devices / Find Bridges / Bypass），且 Action ID 不一致（`file.new` vs `file.newProject`、`view.scale.100` vs `view.scale100`、`view.mcpToggle` vs `view.mcpControl`）。**修复**：统一以单一菜单规格源合并两套项与快捷键。 |
| **P1** | `HST-02` | `host/web-shell/ui/host-theme.js:36-47` (`validPalette`); `host/web-shell/HostShell.h:2874-2880` (`validatedDarkPalette`); `host/web-shell/ui/host-dark-themes.css:1360-1437`; `host/web-shell/ui/host-surface.html:874` | **`Slate` 与 `Carbon` 四主题入口被锁死不可达**：`host-dark-themes.css:1360-1437` 已定义 `[data-dark-palette="slate"]` 与 `carbon` 暗色 token，但前后端校验函数 `validPalette()` 与 `validatedDarkPalette()` 恒定强制返回 `"graphite"`，且 `#settingsDialog` 仅有 `#settingThemeMode` (`light`/`dark`) 而无 `#settingDarkPalette` 选择器。**修复**：放开四主题白名单并在 Settings Appearance 暴露 palette 控件（或显式标注归档边界）。 |
| **P2** | `HST-03` | `host/web-shell/ui/host-dark-themes.css:855-867` vs `:869-878` | **Router Matrix 暗色规则同文件自覆盖**：`:855-861` 将 `:root[data-theme="dark"] :is(#routing, .graph-stage .graph-router-matrix)` 错设为浅色纸张值（`--router-panel: #e9dfd2`、`--router-ink: #453b35`），紧接着 `:869-878` 以同权重选择器覆盖回暗色值（`#292622` / `#f0e4d7`）。**修复**：删除 `:855-867` 冗余死规则。 |
| **P2** | `HST-04` | `host/app/HostLayout.h:33,42-45`; `host/web-shell/HostWebChrome.h` (`preferredHeight()`); `host/web-shell/ui/host-surface.css:508,941-942,962,1022` | **C++ 布局常量与 WebUI 像素漂移**：`kHeaderChromeH = 42` vs `.app` `grid-template-rows: 44px`（差 2px）；`kBrowserCollapsedW = 18` vs `#libraryRail` `--library-collapsed-width: 40px`（差 22px）。**修复**：以现行 WebUI 实测高度/宽度同步 `HostLayout.h` 常量。 |
| **P3** | `HST-05` | `host/web-shell/ui/host-surface.html:430,7480,8128,9256-9259`; `host/web-shell/ui/host-surface.css:6563` | **死 DOM 绑定与僵尸按钮**：`#closeEditors`、`#graphZoomLabel`、`#graphZoomReset` 在 HTML 中已移除但 JS/CSS 仍绑定监听或样式；`#toggleNativeGpuGraph` (`:430`) 硬编码 `hidden style="display:none" tabindex="-1"`。 |
| **P3** | `HST-06` | `host/app/HostFileBrowserBackend.h:90` | **内置文件选择器标题语言不一致**：`PickerOptions::irMatrix` 硬编码中文标题 `"配套矩阵路由"`，而同文件其余 7 个工厂方法与 Host 主壳体均使用英文。 |
| **P3** | `HST-07` | `host/web-shell/ui/host-surface.html:393,8848,8927-8937` | **DraftRoom `#openSettings` 初始 ARIA 失真**：静态 HTML 声明 `aria-haspopup="dialog"`，但在 Graph 模式下点击实际弹出 `role="menu"` 的 `.ctx-brand-menu`，依赖后续 `syncSettingsControls` 补修。 |
| **P3** | `HST-08` | `host/web-shell/ui/host-shell.html:117`; `CMakeLists.txt:805-806,1112`; `HostWebChrome.h:1717-1720`; `host-foundry-themes.css:1`; `host-file-browser.css:61-81,141-151`; `host-quick-sidebar.css:88-90` | **遗留不可达代码与死主题选择器**：`host-shell.html:117` 对不存在的 `#bypassBtn` 绑事件；`host-browser.{html,css}` 未进 `HostWebChrome.h`；`ChloraNativeWebViewBridge` 编译未接入；`host-foundry-themes.css` 归档文件仍留存 `ui/`；`host-file-browser.css` 含无效 `foundry-dark` 与 `slate`/`carbon` 选择器；`.chlora-avb-matrix-overlay` 被强制 `display: none !important`。 |

### 1.2 `draftroom/graph/`、`draftroom/strip/` 与 Quick Sidebar

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `DRS-01` | `host/web-shell/ui/host-quick-sidebar.css:171-178` vs `host/web-shell/ui/host-quick-sidebar.js:10212-10213` | **Quick Sidebar 打开态 `bottom` 同步缓动失效**：`.qs-shell`（`:171`）定义了 `transform` 与 `bottom var(--qs-bottom-motion-ms, 500ms)` 双属性过渡，但紧随其后的 `.chlora-quick-sidebar[data-open="true"] .qs-shell`（`:177`）覆写为单一 `transition: transform 500ms cubic-bezier(.4, 0, .2, 1);`，丢弃了 `bottom` 过渡。打开 Quick Sidebar 时展开/收缩 `#nodeBrowser` 会导致浮窗底部 0ms 跳变。**修复**：删除 `:177` 冗余声明或补齐 `bottom` 过渡属性。 |
| **P1** | `DRS-07` | `host/web-shell/ui/host-surface.html:21947-21952` (`graphFileSourceScope`) | **非 All Graphs 场景运行期 `ReferenceError`**：`graphFileSourceScope()` 在 `currentGraphScope.bandId` 为空时直接读取未声明的自由变量 `canvas`（`canvas._liveBandId` / `canvas.dataset.stackedWorldBand`），在离线 WebKit（#18）及普通单画布下触发 `ReferenceError: Can't find variable: canvas`。**修复**：通过 `activeCanvas` / `getGraphCanvas()` 安全获取或判 `typeof canvas !== "undefined"`。 |
| **P2** | `DRS-02` | `host/web-shell/ui/host-surface.html:9708-9710,9766` vs `:9865` vs `:9463,9500-9502` | **Plugin Line 跨表面动画曲线不一致 & 中断时长未缩放**：Graph 模式走 WAAPI `cubic-bezier(0.4, 0, 0.2, 1)` 且中途折返硬编码 `500ms`（未按剩余行程比例缩短），Strip 模式则走 RAF `smoothstep`；`setGraphNodeDrawerMotion`（`:9463`）采样回退亦误用 `smoothstep`。 |
| **P2** | `DRS-03` | `host/web-shell/ui/host-surface.css:1106` vs `:6106` | **`#nodeBrowser` 动效态 `gap: 3px` 水平抖动**：静止态 `.browser-body` 为 `gap: 0`，动效类 `.node-drawer-motion` 覆盖为 `gap: 3px`，导致抽屉启停瞬间右侧分类轨 `.graph-node-family-shell` 出现 3px 横向微抖。 |
| **P2** | `DRS-04` | `host/web-shell/ui/host-surface.html:9798-9807` vs `:9742-9783` | **`setBrowserCollapsed` 中断 WAAPI 竞态**：直接调用 `a.cancel()` 而未置 `running.replaced = true` 与清除 `running.safety`，在切模式或快速连按时可能延迟误触发旧 `finish()` 清理类或重复执行 `revealCollapsedBrowserChrome`。应改用 `cancelGraphBrowserMotion()`。 |
| **P2** | `DRS-05` | `draftroom/gpu-canvas/src/NativeGraphCanvasInteraction.cpp:4049-4231` vs `host/web-shell/ui/host-surface.html:20926-21479,39541-39578` | **Native GPU Canvas 与 WebUI 右键菜单能力不对等**：Native GPU 有连线 `Auto` 路由、插节点、加 Pin、断线以及节点 `Color`（10 色块）/ `Rename Node…`，缺 WebUI 的 IR/Stack/Device/Infer/Snake 专属项且 `Add Node` 缺 AVB/AES67/VBAN/WebRTC/App Input/LFE Spectrum；WebUI 连线则缺加 Pin/插节点/断线菜单项。 |
| **P3** | `DRS-06` | `host/web-shell/ui/host-surface.css:3131-3233,3235,6124,6226`; `host-dark-themes.css:258-266`; `host/web-shell/ui/host-surface.html:9615` | **死 CSS 与死分支残留**：`.graph-toolbar` 103 行密集 `!important` 已无任何挂载点；`#nodeBrowser.library-motion-active` 为永不命中死选择器（已分流至 `.node-drawer-motion`）；`.graph-stage` 硬编码初始 `--graph-view-inverse-scale: 1.428571`。 |

### 1.3 `draftroom/nodes/`、`draftroom/ir-loader/` 与 `draftroom/analyzers/`

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `DRN-01` | `host/web-shell/ui/host-surface.html:21221-21225` (`showGraphNodeMenu`); `draftroom/graph/ChloraGraphCommands.h:3104-3114` | **Analyzer 与 Playback 节点右键弹出无效 `"Open editor"`**：`showGraphNodeMenu` 未豁免 `isNebula`（Jelly）、`isLevelMeter`、`isSpectrogram`（Spectrogram/LFE）与 `fg-playback-node`，点击触发 `emit("openEditor")` 遭 C++ 拒绝报错。 |
| **P1** | `DRN-02` | `host/web-shell/ui/host-surface.html:47601-47655` (`bindGraphNodeActions`) | **非插件内置节点背景/标题栏双击误发无效 `openEditor`**：双击 `Level Meter` 任意处，或双击 `IR Loader` / `Spectrogram` / `LFO` / `Align` / `Router` / `Merge` / `Fanout` / `Snake` / `File Source` / `Monitor Bus` / `Node Playback` 的标题栏与空白边距均透传至 `:47653` 发送 `emit("openEditor")` 并失败（`isNebula` 双击则切换内联 Detail）。 |
| **P2** | `DRN-03` | `draftroom/nodes/ui/host-stack.js:14,5183,6045-6047`; `draftroom/nodes/AdvancedStackProcessor.h:45-47` | **Stack 推子键盘与 ARIA 下限截断在 `-60 dB`**：鼠标拖调与后端底噪均支持 `-100 dB` (`−∞`)，但 `aria-valuemin` 与 `End`/`ArrowDown` 键盘夹紧错设为 `-60`，使键盘用户无法到达静音底线。 |
| **P2** | `DRN-04` | `draftroom/nodes/ui/host-stack.js:5668-5684` | **Stack Armada 组色冲突检测失效**：`createGraphStackGroup` 输出 `#rrggbb` hex 色值，但去重检测却过滤 `color.indexOf("hue:") === 0`，导致已有组色永远不被识别。 |
| **P2** | `DRN-05` | `host/web-shell/ui/host-surface.html:5358-5361,25021-25190,39541-39578` | **`Comment` 框与 `Cable Pin` 缺少右键上下文菜单**：全局禁用了浏览器原生右键菜单，但两者未接入 DraftRoom 右键构建器（Comment 仅靠 `C`/`Delete`，Pin 仅靠 `Alt+Click`）。 |
| **P3** | `DRN-06` | `host-lfo.css`, `host-channel.css`, `host-stack.css`, `host-level-meter.css`, `host-nebula.css`, `host-spectrogram.css`, `host-file-monitor.css`, `host-file-graph.css`, `host-device-io.css`, `host-chloe-input.css`, `host-aoip-topology.css`, `host-ir-distance.css` | **节点与分析器 CSS 缺少 `Slate` / `Carbon` 暗色覆盖**（仅 `host-dark-themes.css` 的 `--aoip-*`/`.graph-router-matrix` 与 `host-ir-loader.css` 的 `#chloraFileBrowser[data-view="ir-import"]` 完整支持四主题），且 `host-channel.css` 混留退役 `[data-theme="oled"]`、`host-file-graph.css:14,88` 混用 `html[data-theme="dark"]`。 |
| **P3** | `DRN-07` | `host/web-shell/ui/host-surface.css:7982-7987`; `draftroom/nodes/ui/host-lfo.css:150-162` | `.chlora-close-icon` 尺寸强依赖全局 `host-surface.css` 而在 Stack/Align 独立 CSS 中缺少局部兜底；`.graph-lfo-wire-hint` 无条件写死 `transition: none;` 使 `prefers-reduced-motion` 失效为冗余代码。 |

### 1.4 `darkroom/` 工作区、Playback/Monitor 与 Repair

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `DKR-01` | `darkroom/repair/ui/host-file-repair.css:1501` vs `:3562-3574` | **窄屏（`< 700px`）下 Quick Sidebar 与折行 Chrome 工具栏重叠**：`.fg-repair-chrome` 折行增高至 ~64–72px，但 `.fg-repair .chlora-quick-sidebar.is-darkroom` 仍写死 `top: 42px;`，导致 Quick Sidebar 顶部与工具栏按钮碰撞遮挡。 |
| **P2** | `DKR-02` | `darkroom/repair/ui/host-file-repair.css:24` vs `darkroom/repair/ui/host-file-repair.js:230-236` | **`.fg-repair` 固定 `top: 58px` 与动态 Topbar 测量脱节**：转场遮罩动态读取 `measureTopbarBottomPx()`，若 UI 缩放或 Topbar 实高偏离 `58px`，转场揭幕结束瞬间会出现顶边像素跳变（且生产 `.topbar` 实际为 `44px`）。 |
| **P2** | `DKR-03` | `darkroom/repair/` | *(暂不纳入当前 UI 参考基线)* 按所有者当前指示，DeNoise 与 Fade In / Fade Out UI 暂不纳入当前参考基线。 |
| **P2** | `DKR-04` | `darkroom/playback-monitor/ui/host-file-playback.css:2` | **Playback 浮窗默认 `1800×1240` 与层级风险**：超出常规桌面视口依赖 `max-*` 强截，且 `z-index: 9500` 低于 `.fg-repair` (`9600`)，若共存时会被完全遮挡。 |
| **P3** | `DKR-05` | `darkroom/playback-monitor/ui/host-file-playback.css:35`; `darkroom/repair/ui/host-file-repair.css:11-12,64,70,247-248` | **色域 Token 漂移**：`.fgp-spec-canvas` 硬编码 `#000`，`.fg-repair-stage-veil` 用 `#141414`，与 `#181a1d`（Museum Deep Graphite）主背景产生轻微亮度跳闪；羊皮纸强调色混用 `#e8e4da` / `#e2dfd2` / `#f7f3ea` 三套 hex。 |
| **P3** | `DKR-06` | `darkroom/repair/ui/host-file-repair.css:1843-1845,2723-2736,3575-3577` | **窄屏下画布与历史树 Flex 比例超限**：`@media (max-width: 700px)` 仅改 `.fg-repair-history` 为 `flex: 1 1 48%` 而未下调 `.fg-repair-canvas`（`66.67%`），总和 >100% 触发非预期挤压；多栏奇偶边框依赖 `:nth-child(even)`。 |

### 1.5 `audio-bridge/`、`network-audio/` 与独立插件

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `ABG-01` | `host/web-shell/ui/host-surface.html:49071-49073` vs `audio-bridge/device-io/ui/host-device-io.js:767-774,3598-3601` | **VBAN / WebRTC 节点标题被覆盖为 `"Device Input"` / `"Device Output"`**：`ChloraDeviceIoUI` 设好 `"VBAN Input"`/`"WebRTC Receive"` 等并缓存 `_rowKindLabel` 后，`host-surface.html:49071-49073` 标题兜底逻辑漏判 `isVbanNode` 与 `isWebRtcNode` 直接覆写 DOM 标题，且缓存命中不再重刷。 |
| **P2** | `ABG-02` | `audio-bridge/chloe-host/ui/host-chloe-input.js:839` vs `:581-584`; `audio-bridge/device-io/ui/host-device-io.js:2861,3574` vs `:3268-3276` | **`ChloraIoChannelUI` 缺省调用未判空**：`syncMeterColumns` / `createView` / `paint` 直接调用 `window.ChloraIoChannelUI.*` 而未走已编写的降级分支，在脱离 `host-surface.html` 的单测环境抛出 `TypeError`。 |
| **P2** | `ABG-03` | `audio-bridge/device-io/ui/host-device-io.js:2477-2478,2499-2501,3907-3913` | **Device I/O 面板残留无事件死按钮**：`[data-device-io-run]` 与 `[data-device-io-stop]` 无任何监听绑定，运行时硬编码隐藏禁用。 |
| **P3** | `ABG-04` | `host/web-shell/ui/host-surface.css:7369-7371` vs `audio-bridge/device-io/ui/host-device-io.css:200-205` | **旧竖轨 CSS 与新横轨 CSS 隐式顺序覆盖冲突**：`host-surface.css:7369-7371` 仍留旧版 48px 竖轨规则，依赖 `host-device-io.css` 在 HTML 中顺序靠后才勉强覆盖。 |

### 1.6 `meris/` 多麦声学测量与校准系统

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `MRS-01` | `meris/ui/host-meris.css:274-283` vs `host/web-shell/ui/host-dark-themes.css:133` | **Dark 模式 `Mic Input` 节点失去 Input 族蓝绿标题色**：`host-meris.css:274-275` 将 `.graph-node.is-mic-input` 的 `--graph-node-label-color` 与边框全部覆写为中性灰 `--dark-border`（`#545454`），覆盖了 `host-dark-themes.css:133` 的 `--dark-node-in`（`#284960`）。 |
| **P1** | `MRS-03` | `meris/ui/host-meris.css:4796-4807` | **已勾选校准复选框 `:focus-visible` 隐身**：`.meris-cal-checkbox.is-checked` 填充 `--meris-nav-accent`，而 `:focus-visible` 使用同色内阴影 `inset 0 0 0 1.5px var(--meris-nav-accent)`，键盘焦点完全不可见。 |
| **P1** | `MRS-04` | `meris/ui/host-meris.css:5264-5283` | **校准删除触发器吞掉键盘焦点**：`.meris-cal-delete-trigger:focus-visible`（含 Dark 模式）显式设置 `border: 0; border-color: transparent; box-shadow: none;`，导致键盘聚焦无可读轮廓。 |
| **P2** | `MRS-05` | `meris/ui/host-meris.js:8312`; `meris/ui/host-meris.css:1002-1011,:1311-1344` | **可聚焦控件缺失 `:focus-visible`**：`<b data-meris-trim-edit tabindex="0">` 与关闭按钮 `.mw-close` 仅定义 `:hover`，无任何 `:focus-visible` 规则。 |
| **P2** | `MRS-06` | `meris/ui/host-meris.css:361,427,514,613,682,732,756,865,1007,1213,1248,1320,1373,1420,1468,1490,1965,3343,4340,4521,4634,4685,4782,4849,5018,5381,5437,5702,6915,7217,7368,7489` | **32 处违规 `cursor: pointer`**：违反桌面 WebView 全局 `cursor: default !important` 护栏（同文件 Router 区已改为 `default`）。 |
| **P2** | `MRS-07` | `meris/ui/host-meris.js:13521` | **粉噪按钮使用 Unicode 符号**：`.meris-router-pink-btn` 拼装 `"■"` / `"▶"`，违反矢量 SVG 规范，易受字体回退影响错位。 |
| **P3** | `MRS-02` | `meris/ui/host-meris.css:208` vs `host/web-shell/ui/host-surface.css:7280` | Dark 模式下 `Mic Input` 预览卡未覆盖 `--node-preview-accent`，仍用 Light 色 `#a1d9ff`（生产规范为 `#89c8f0`）。 |
| **P3** | `MRS-08` | `meris/ui/host-meris.css:1008,4687,4793,5019` vs `:3504,:5817,:7693` | `.meris-node-trim b`、`.meris-cal-name-btn`、`.meris-cal-checkbox > i`、`.meris-cal-preview-close` 的 `transition` 遗漏在 `prefers-reduced-motion: reduce` 列表外。 |
| **P3** | `MRS-09` | `meris/ui/host-meris.css:4717-4728` vs `:5312-5327`, `:2330..7508`, `:243`, `:2019`, `:4109`; `host-meris.js:8445` | 重复 `.meris-cal-cached-badge` 定义；27 处死 `foundry-dark` 选择器；源码与 `meris-mac-porting-and-ui-spec.md` 存在 `280px` vs `272px`、`min-width:248×76` vs `240×76`、`424×318` vs 注释 `436×330` 漂移。 |

### 1.7 `host/web-shell/ui-app/`（实验性 SolidJS 1.9 新壳体）

| 优先级 | ID | 精确位置 (`file:line`) | 现象、根因与修复方向 |
|---|---|---|---|
| **P1** | `UIA-01` | `host/web-shell/ui-app/src/components/MerisPanel.tsx:435-450`; `bridge/schema.ts:660-671` | **Meris Step 5 部署目标按钮误立即执行部署**：点击 `'DraftRoom Meris Node'` 或 `'Export IR Bank'` 分段按钮直接调用 `onDeploy(...)`，绕过下方主确认按钮 `'Deploy Calibration Package'`（`:470`），且 schema 缺 `meris.setDeployTarget` 命令。 |
| **P1** | `UIA-02` | `host/web-shell/ui-app/src/styles/controls.css:14-16` vs `:53,:123,:151` | **`:root * { cursor: default !important }` 压制数字字段拖拽光标**：使 `.chlora-num-field` 的 `cursor: ns-resize`（`:123`）和编辑态 `cursor: text`（`:151`）全部失效。 |
| **P2** | `UIA-03` | `host/web-shell/ui-app/src/styles/controls.css:2318-2325` vs `:88,:1846`; `DarkRoomPanel.tsx:120,130` | **DarkRoom 内部焦点轨道撕裂**：面板按钮使用 Track 4（`1.5px outline`），而同面板的 `.darkroom-source-select`（`:1846`）与 `.strip-sm-btn`（`:88`）继承 Track 1（`inset box-shadow`）。 |
| **P2** | `UIA-04` | `host/web-shell/ui-app/src/App.tsx:1135-1143` vs `:1113-1134` | **Router flag 切换缺乐观 Store 更新**：`onRouterToggleChannelFlag` 未像 `onAlignToggle`/`onRouterToggleCell` 那样先更新本地 `nodeEditors.router`，异步宿主回包前存在交互迟滞。 |
| **P3** | `UIA-05` | `ui-app/src/App.tsx:74-84`; `tokens.css:160`; `controls.css:456,1378,2235,2247`; `QuickSidebar.tsx:246` | `.theme-instant` 强制 `0ms` 主题切变（偏离宿主 `320ms` 规范）；4 处 `#fff8f0` 硬编码；`QuickSidebar.tsx:246` 显示文本写死 `~/.../Chlora`。 |

### 1.8 全仓静态 CSS 变量扫描与结构审计摘要

针对 16 个 `CHLORA_HOST_UI_DIRS` + `ui-app/styles/` + `network-audio/webrtc-core/ui/`（63 个源码文件：29 CSS / 30 JS / 4 HTML）的自动化扫描结果如下：
- **已完全清零的违规项**：`transition: all` / `transition-property: all` = **`0` 处**；`clara`/`Clara` 拼写残留 = **`0` 处**；HTML 重复 DOM `id` = **`0` 处**；`TODO`/`FIXME` = **`0` 处**。
- **未定义 CSS `var(--...)` 分析（原静态扫描报告 `309` 条 / `43` 个唯一变量）**：
  1. **安全回退的动态注入或跨宿主变量（298 条有兜底）**：其中 `--chlora-ui-vw`（45 处）、`--chlora-ui-vh`（34 处）等由运行时缩放脚本注入；而 `--fw-medium`（58 处）、`--font-mono`（42 处）、`--fw-semibold`（22 处）等来自未迁移的排版别名（均带系统字体/字重回退）。
  2. **跨文件助记漏报 vs 真正缺回退项（11 条无 fallback）**：`--comment-h`（`host-surface.css:3612`）、`--router-win-h`（`:5299`）、`--node-drawer-regular-body-h`（`:6114-6115`）、`--graph-io-pin-hit-h`（`:7352`）及 `--stack-scale`（27 处，带回退）实际通过 `host-surface.html` 内联 `<script>` 或 `host-stack.js:3468` (`setEditorCssVar`) 注入；但 **`audio-bridge/device-io/ui/host-device-io.css:132-134, 137-138, 141`** 直接裸写 `calc(var(--device-menu-vw) - 12px)` 与 `var(--device-menu-vh)` 而未包裹 `var(--chlora-ui-vw, 100vw)` 回退（对比 `host-surface.css:433-434, 6954` 已正确兜底），在独立测试环境易坍缩为 `initial`。

---

## 2. 既有已记录产品例外（旧台账继承边界）

复用下列具名参考时须先核对已记录缺口——**不得复制缺口**；但对锁定例外与作用域差异须**继续保留**。

### 2.1 复用时应避开的现存缺口

| 角色 / 参考 | 现存缺口 | 新设计约束 / ID |
|---|---|---|
| 通用 `showForm` Cancel | 相比 IR Import Cancel 缺按压内凹与键盘 focus 材料 | 命令内凹与 focus 须按 L2 规则补全；`PRODUCT-001` |
| Monitor Bus `Device…` | 持续按住仍缩放并留外投影 | 普通命令须走 `momentary` 内凹；`MONITOR-MOMENTARY-OBS-01` |
| Monitor Export `aria-label` | enabled 且 title 清空后 DOM `aria-label` 仍留旧禁用文案 | 可见文案、可用态与辅助名称同步更新；`MONITOR-WORKFLOW-OBS-01` |
| Host 主题切换中途切 palette | mode 动画中切 palette 时旧前景终点先完成再跳新色 | 验收核对交错中间帧；`THEME-V2-OBS-01` |
| Plugin Browser / Cheat Sheet 分段 `::before` | `transform 500ms` 压过低特异性主题过渡致材料提前跳变 | 伪元素须显式组合选择位移与 `--motion-theme-material`；`FILTER-THEME-OBS-01` |
| Strip 插件栏快捷键 `P` 反向 | 收起中途约 325ms 再按 `P` 仍发收起 | 快速反向依据逻辑目标而非未稳定 DOM class；`BROWSER-DRAWER-OBS-01` |
| IR Distance 入场途中关闭 | 入场中途关闭出现透明度不连续 | 退场从当前实时透明度起算；`IR-DISTANCE-OBS-01` |
| Align context 回读后首次输入 | 回读取消旧编辑却保留 focus 后首次新输入可能丢失 | 结束旧事务后新编辑必建新 entry；`ALIGN-READBACK-01` |
| LFE 内联 Ch 取消 | Escape 后 Tab 仍可提交（扩大窗正常） | 内联与扩大窗分测，Analyzer 不作基准；`LIBANA-SRC-02` |
| CLR Router 通道缩减时拖调 | output 6→2 后已退役 `ch6` 拖调仍发值 | 捕获身份退役即停发旧命令；`CLR-SRC-02` |
| Graph Router 按钮失焦释放 | window blur 后原按钮释放可能发反向命令 | canceled gesture 与 pointerup 分离；`GRAPH-ROUTER-FLAG-BLUR-001` |
| LFO 自定义曲线拖点 Escape | capture 将焦点移至 stage 致局部 Escape 未收到 | SVG 子控件焦点与全局快捷键协同；`LFO-CURRENT-01` |
| Group / Comment 文本编辑 | 已存文字画在透明草稿下、两行受定高裁切 | 同步验草稿、静态 copy 与多行高度；`GRAPH-ANNOTATION-EDIT-OBS-01` |
| Source Playback 缩放后 resize | 缩窗后逻辑范围保留但 canvas 右侧留白 | resize 同步核对实际绘制映射；`SOURCE-PLAYBACK-OBS-01` |
| Preset 扩大窗缩窗 | 1600→1280px 后外框未重夹取、Done 出视口 | 外框可达性与内容 camera 分离校验；`PRESET-WINDOW-OBS-01` |
| Analyzer 关闭符号 | 仍用文本 `×` 而非 Reference SVG | 公共关闭语法按 L2 规则，不抄受限现状；`LIBANA-SRC-01` |

### 2.2 已锁定结论与非缺陷边界

- **`COLOR-USER-API-01`（持续保护）**：现行 Approved B 色板（含基线 `clara-node-current-design-20261007-v1`）、四主题与用户节点色保护有效。`COLOR-USER-API-01` **仅作底层 / MCP / Native GPU 节点色保护，不在 WebUI 暴露节点右键调色盘**（注意：`NativeGraphContextMenu` 已提供 10 色块右键子菜单，二者边界以现网载体区分）；`ChloraTheme.nodeColor(hue)`、`node.labelColor/nodeColor/color` 与 `Jelly` 5-stop 相位色（`#E5484D/#8A8A8A/#3E8BFF`）分别承担映射、底层保护与功能色阶职责。
- **`STRIP-EDIT-EXCEPTION-01`（锁定）**：Strip 数字编辑透明 caret、无行内 `dB` 单位标签、禁数字 scrub 保持锁定；`#mixerGrid .channel-well` 已具 `role="slider"` 方向键控制，连续拖拽按 `Escape` 回滚。
- **刻意保留的作用域差异**：`IR-NATIVE-FONT-01`（内置文件浏览器已继承用户 Title/Body 字体）；`CLR-SRC-01`/`03`（VST3 `0ms` 外观瞬切 + `"Follow Chlora"` 字体覆写）；`GUIDE-STRIP-COLOR-SCOPE-01`（共享蓝/黄/红 vs Chlora `.app #routing` 墨绿体系）；`GRO-ANCHOR-SCOPE-01`（附属 Fanout 逻辑锚共中心而端口 hit 盒在两端）。

### 2.3 91 样本全量视觉审计新增实证缺陷（产品侧 CSS/JS）

| ID | 优先级 | 源码位置 (`file:line`) | 实证现象与根因 |
|---|---|---|---|
| `QS-WIDTH-01` | P2 | `host/web-shell/ui/host-quick-sidebar.css:13` | `--qs-drawer-w: 320px` 写死窄抽屉宽度，导致 AVB/AES67 标签页中原生硬编码英文行（如 `Discipline`、`Clocking`、`48 kHz`）发生行宽截断。 |
| `AOIP-SPINE-01` | P2 | `draftroom/graph/ui/host-aoip-topology.css:621` | AoIP 拓扑抽屉工具栏右端缺少对 `24px` Quick Sidebar 右竖脊的留白，导致 `Refresh` 按钮右边线被轻擦遮挡。 |
| `AOIP-PILL-01` | P3 | `draftroom/graph/ui/host-aoip-topology.js:7947` | `gPTP` / `ASRC` 状态胶囊在局部排布下轻压 `CLOCK BUS` / `LOCAL DOMAINS` 分层标题。 |
| `STK-LFO-01` | P2 | `draftroom/nodes/ui/host-stack.js:5590`；`draftroom/nodes/ui/host-lfo.js:115-117,417-427` | `.stack-group-row` 缺少 `contextmenu` 监听；`host-lfo.js` 在 SVG 初始尺寸为 `0×0` 时，Custom Bézier 曲线算出异常大椭圆半径。 |
