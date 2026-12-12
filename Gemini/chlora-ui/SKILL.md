---
name: chlora-ui
description: 设计、实现或审查 Chlora 宿主界面（Host Shell、Strip、DraftRoom、DarkRoom、Audio Bridge / AoIP、Meris、内置文件浏览器、公共弹层）、实验性 ui-app SolidJS 壳体及独立 CLR Router / CLR 3D Panner UI 的视觉语言、宏观排布、组件基线、色域、焦点、动效、次级菜单与数值交互规范。Stack v2 与 Chloe Input 为成熟参考基准；Device I/O 与 Analyzer 家族为专用受限表面；DarkRoom 与 Meris 为独立隔离工作区。不负责 C++/CMake 构建部署或音频引擎 DSP 实现，不约束第三方插件自身皮肤。
---

# Chlora UI

> **参考基线声明**：按所有者当前指示，DeNoise 与 Fade In / Fade Out 界面暂不纳入当前 Chlora UI 参考基线；精选可复用 Web UI 参考源码快照见 [assets/reference-ui/README.md](assets/reference-ui/README.md)。

让新增或修改的界面严格继承现行 Chlora 产品的架构分层、宏观比例、材料色域、控件语义、功能图形、动效物理与次级菜单交互。

## 1. 文档四层结构与冲突裁决顺序

按层级从上往下查找，读到能回答当前问题的层级即停：

| 层级 | 职责 | 文件清单 | 规范效力 |
|---|---|---|---|
| **L0 入口** | 双维路由、决策阶梯与不可逾越硬边界 | 本文件 | 只做路由与硬边界，不堆砌局部常数 |
| **L1 架构与任务** | 前后端映射、宏观比例、选型配方、工作流与独立产品边界 | [backend-frontend-architecture](references/backend-frontend-architecture.md)、[workspace-layouts](references/workspace-layouts.md)、[design-recipes](references/design-recipes.md)（八类配方）、[shared-controls](references/shared-controls.md)、[preset-workflows](references/preset-workflows.md)、[native-file-pickers](references/native-file-pickers.md)、[graph-routing-objects](references/graph-routing-objects.md)、[strip-roles](references/strip-roles.md)、[cl-router](references/cl-router.md) | 架构骨架、比例与选型；具体参数溯源 L2 |
| **L2 规则圣经** | 精确色域、字体、动效曲线、控件规范、数值事务与 WebView 护栏 | 索引 [design-navigation](references/design-navigation.md)（`CU-*` 卡）→ [foundations](references/foundations.md)、[theme-inheritance](references/theme-inheritance.md)、[motion](references/motion.md)、[components](references/components.md)、[numeric-fields](references/numeric-fields.md)、[numeric-validation](references/numeric-validation.md)、[webview-guardrails](references/webview-guardrails.md)；补充 [surface-patterns](references/surface-patterns.md) | 已批准规则为单一来源；`surface-patterns` 仅作现行实现参考 |
| **L3 图录与台账** | 全模块按钮/菜单图录、实证缺陷总台账、源码映射、商标色卡与 **91 张 100% 视觉审计通过样本** | [catalog-host-shell](references/catalog-host-shell.md)、[catalog-draftroom-nodes](references/catalog-draftroom-nodes.md)、[catalog-darkroom](references/catalog-darkroom.md)、[catalog-bridge-aoip-meris](references/catalog-bridge-aoip-meris.md)、[current-audit](references/current-audit.md)、[source-map](references/source-map.md)、[audit-workflow](references/audit-workflow.md)、[brand-logo-palettes](references/brand-logo-palettes.md)、`assets/samples/`（`node .agents/skills/chlora-ui/scripts/serve_offline_chlora.mjs --port 17870` 本地交互预览） | 图录、证据与缺陷边界；不覆盖高层 L2 规则 |

**冲突权威顺序**：用户当前指示 → 仓库 `AGENTS.md` 工程合同 → L2 已批准规则 → L1 架构与配方 → 具名成熟实例现行源码 → L2 `surface-patterns` 现行实现参考 → L3 图录与台账。低层与高层冲突时按高层执行并在交付中显式记录实证偏差。

---

## 2. 快速双维查找矩阵

### 2A. 按 Chlora 仓库模块查找（宏观布局 · 组件/次级菜单图录 · 真实离线样本）

| 仓库模块 / 域 | 宏观排布与通信 | 按钮/组件/次级菜单图录 | 离线样本根目录（`assets/samples/`） | 现行特别注意 |
|---|---|---|---|---|
| **`host/` & `control/`**（主壳体、Quick Sidebar、Settings、File Browser） | [backend-frontend-architecture](references/backend-frontend-architecture.md)、[workspace-layouts](references/workspace-layouts.md) | [catalog-host-shell](references/catalog-host-shell.md)、[shared-controls](references/shared-controls.md)、[native-file-pickers](references/native-file-pickers.md) | `themes/*.png`、`host-shell/*.png` | 生产 `.app` 顶栏 `44px`；`Slate/Carbon` 当前入口锁死为 `graphite`（`HST-02`）；File Browser 走 Zero-JUCE `HostFileBrowserBackend` |
| **`host/web-shell/ui-app/`**（SolidJS 1.9 新一代壳体） | [backend-frontend-architecture](references/backend-frontend-architecture.md) | [catalog-host-shell](references/catalog-host-shell.md)、[current-audit](references/current-audit.md#17-hostweb-shellui-app实验性-solidjs-19-新壳体) | —（`CHLORA_BUILD_UI_APP=OFF`，未进 `host-surface`） | 与 `host-surface.html` 双轨并存；注意 `MerisPanel`、`controls.css` 光标覆盖与 DarkRoom Track4/Track1 混用缺陷 |
| **`draftroom/graph/` & `gpu-canvas/`**（Graph、Plugin Line、Node Bar、All Graphs） | [workspace-layouts](references/workspace-layouts.md)、[motion](references/motion.md) | [graph-routing-objects](references/graph-routing-objects.md)、[catalog-draftroom-nodes](references/catalog-draftroom-nodes.md) | `draftroom-graph/*.png` | Plugin Line（Graph WAAPI vs Strip RAF 500ms）与 Node Bar（160–500ms）完整时序见 `motion.md`；留意 Quick Sidebar `bottom` bug（`DRS-01`）与 Native/WebUI 右键菜单差异（`DRS-05`） |
| **`draftroom/strip/`**（Strip 三段控制台与 Align） | [workspace-layouts](references/workspace-layouts.md)、[strip-roles](references/strip-roles.md) | [catalog-draftroom-nodes](references/catalog-draftroom-nodes.md)、[shared-controls](references/shared-controls.md) | `draftroom-strip/*.png`、`draftroom-nodes/node-align-card-and-editor.png` | `STRIP-EDIT-EXCEPTION-01`（透明 caret/无行内 dB）；选区弹簧 `ω=30/32` |
| **`draftroom/nodes/` & `ir-loader/` & `analyzers/`** | [workspace-layouts](references/workspace-layouts.md)、[motion](references/motion.md) | [catalog-draftroom-nodes](references/catalog-draftroom-nodes.md) | `draftroom-nodes/*.png`、`draftroom-ir-loader/*.png`、`draftroom-analyzers/*.png` | Stack v2 为成熟基准；Analyzer（Meter/Jelly/Spectrogram/LFE）为受限表面；规避无意义的 `"Open editor"` 与背景双击 `openEditor`（`DRN-01`/`02`） |
| **`darkroom/`**（FileGraph、Playback/Monitor、Repair 频谱修复） | [workspace-layouts](references/workspace-layouts.md)、[motion](references/motion.md) | [catalog-darkroom](references/catalog-darkroom.md)、[surface-patterns](references/surface-patterns.md) | `darkroom/*.png` | **现行实测背景 `#181a1d` Museum Deep Graphite**（非历史 `#000000`）；遮罩转场 `260/240/220ms`；规避窄屏重叠 `DKR-01`（DeNoise/Fade 暂不纳入参考基线） |
| **`audio-bridge/` & `network-audio/`**（Chloe Input、Device I/O、5 协议 AoIP、WebRTC） | [backend-frontend-architecture](references/backend-frontend-architecture.md)、[workspace-layouts](references/workspace-layouts.md) | [catalog-bridge-aoip-meris](references/catalog-bridge-aoip-meris.md)、[cl-router](references/cl-router.md) | `audio-bridge/*.png`、`network-audio/*.png`、`draftroom-graph/aoip-topology-drawer.png` | Chloe Input 为成熟基准；Device I/O 为 16px/横向窄轨受限表面；CLR Router/3D Panner 遵循独立 VST3 五层 CSS 与 `0ms` |
| **`meris/`**（5 步声学测量、绘图引擎与双卡） | [workspace-layouts](references/workspace-layouts.md)、[foundations](references/foundations.md) | [catalog-bridge-aoip-meris](references/catalog-bridge-aoip-meris.md)、[preset-workflows](references/preset-workflows.md) | `meris/*.png` | OKLCH `165°` + 中英双语三层字体栈（禁假斜体）+ Canvas `4096 px` 硬上限；规避 Dark Mic Input 头色与焦点环缺陷（`MRS-01/03/04`） |

### 2B. 按 UI 开发任务查找（配方 · 规则卡 · 验证入口）

| 当前任务 | L1 配方入口 | 核心 L2 规则卡 | 必须核对的已知风险 |
|---|---|---|---|
| **新增模块 / 独立工作区面板** | [新增模块配方](references/design-recipes.md#recipe-module-panel) | [CU-LAYOUT](references/design-navigation.md#cu-layout)、[CU-COLOR](references/design-navigation.md#cu-color)、[CU-MOTION](references/design-navigation.md#cu-motion) | CMake `CHLORA_HOST_UI_DIRS` + `HostWebChrome.h` 注册；双语栈；`reduced-motion` |
| **新增按钮、开关、Checkbox 或次级菜单** | [按钮与菜单配方](references/design-recipes.md#recipe-button-menu)、[布尔配方](references/design-recipes.md#recipe-boolean) | [CU-ACTION](references/design-navigation.md#cu-action)、[CU-SWITCH](references/design-navigation.md#cu-switch)、[CU-MENU](references/design-navigation.md#cu-menu)、[CU-WEB](references/design-navigation.md#cu-web) | SVG 禁 Unicode 符号；普通菜单禁 `transform`；全局 `cursor: default`；四轨 `:focus-visible` |
| **新增 DraftRoom 节点或扩展节点功能** | [新节点配方](references/design-recipes.md#recipe-node) | [CU-NODE](references/design-navigation.md#cu-node)、[CU-ICON](references/design-navigation.md#cu-icon) | 非插件节点豁免 `openEditor`；补齐 4 主题；持久化拓扑与几何合同 |
| **数字拖调、推子或校验反馈** | [数值配方](references/design-recipes.md#recipe-number) | [CU-NUMBER](references/design-navigation.md#cu-number)、[numeric-fields](references/numeric-fields.md)、[numeric-validation](references/numeric-validation.md) | 捕获完整原值；`Escape` 回滚；ARIA/键盘与拖拽范围一致（`DRN-03`） |
| **功能预览图 / 曲线与波形绘图** | [功能图形配方](references/design-recipes.md#recipe-preview) | [CU-ICON](references/design-navigation.md#cu-icon)、[CU-PLOT](references/design-navigation.md#cu-plot) | `preview07` 三层语法；Canvas `4096 px` 上限；`ChloraInlinePlots` 650ms 冷却 |
| **参数小窗、大波形窗、Preset 与文件选择器** | [窗口配方](references/design-recipes.md#recipe-window)、[Preset 工作流](references/preset-workflows.md) | [CU-WINDOW](references/design-navigation.md#cu-window)、[CU-DARKROOM](references/design-navigation.md#cu-darkroom)、[CU-MERIS](references/design-navigation.md#cu-meris) | Zero-JUCE `HostFileBrowserBackend`；禁用 `confirm()`/`prompt()`；`inert` 与焦点归还 |
| **核对历史例外与全仓已有 UI Bug** | [当前证据与例外总台账](references/current-audit.md) | [audit-workflow](references/audit-workflow.md) | 先查实证缺陷，不复制既知缺口 |

---

## 3. 五步实施工作流与五步决策阶梯

### 五步工作流
1. **定位**：用 §2A（模块）+ §2B（任务）双维表定位 owner 与样本参照。
2. **查规则**：读对应 L1 配方、L2 `CU-*` 卡与精确常数，以及 L3 `catalog-*` 菜单/控件结构。
3. **排雷**：核对 [current-audit.md](references/current-audit.md) 避开同域已知缺陷（如 `MRS-*`、`DRS-*`、`DRN-*`、`DKR-*`、`UIA-*`）。
4. **留继承依据**：在变更说明中按 `任务 → CU规则 → 成熟实例 → owner/API/selector → 状态/颜色/motion → 最小验证入口` 建表留据。
5. **分层验证**：覆盖最小/默认窗口、长名、多通道、四主题、键盘 Tab/Esc/`focus-visible` 与 `prefers-reduced-motion`；严格分层报告（离线 WebKit 样本图 / 组件测试 / 嵌入 `WKWebView` / 原生宿主 / DAW / 真实音频，**低层永不证明高层**）。

### 找不到明确规则时的五步决策阶梯
依次停在首个可回答台阶并写明依据：
1) **已批准 L2 规则** → 直接执行；
2) **同语义具名成熟实例** → 继承完整 owner、事务与运动；
3) **[surface-patterns](references/surface-patterns.md)** → 可复用并标注“现行实现，未单独批准”；
4) **最近成熟家族有依据扩展** → 写清差异与所选 token；
5) **涉及新身份、新颜色、新全局常数或改 L2 规则** → **停下交由用户决定**。

---

## 4. 必须永久遵守的设计与工程硬边界

- **四层隔离色域与色板保护**：保留 Warm Paper / Graphite / Slate / Carbon（注意当前源码入口状态）+ Analyzer 零色偏灰 + DarkRoom `#181a1d` + VST3 `0ms` 瞬切。保护 Approved B 色板、`clara-node-current-design-20261007-v1` 与 `COLOR-USER-API-01`（不暴露 WebUI 右键调色盘），不恢复已退役历史色值，不从候选渲染结果反推期待值。
- **表面隔离边界**：Device I/O、Analyzer 家族（`Jelly`、Spectrogram、LFE Spectrum、Level Meter）、DarkRoom 与 Meris 的专用视觉材料、窄轨或独立色域**不得反向污染** Strip 与 DraftRoom 常规成熟节点。第三方插件内部皮肤不受约束。
- **WebView 与交互安全边界**：禁用浏览器默认 focus outline、无意文本选中、网页右键刷新/检查菜单与 `cursor: pointer` 闪烁（保持桌面 `cursor: default !important`，特定数字拖调按 `numeric-fields` 规则处理）；保留合法语义装饰与四轨 `:focus-visible`；命令/参数即时生效，禁止 `transition: all`；新开大窗保留完整内容范围且 resize 不抢占手动缩放。
- **工程与脚本约束**：本 Skill 不授权擅改产品源码、部署二进制或重启运行会话。离线截图采样脚本位于 [capture_ui_samples.mjs](scripts/capture_ui_samples.mjs)（`assets/samples/`），仅作设计参照与回归样本，不可代替嵌入宿主或音频线程真实验收；旧路径引用与失效图鉴历史背景见 [current-audit.md](references/current-audit.md)。
