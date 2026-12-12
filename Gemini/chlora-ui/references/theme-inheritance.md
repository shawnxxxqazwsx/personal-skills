# 主题继承：真实 Owner、四层色域、多调色板实态与中间帧

> 层级：L2 规则（冲突顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。离线正反例：[theme-owner](../assets/examples/theme-owner/index.html)、[material-composition](../assets/examples/material-composition/index.html)。

---

## 1. 真实 Owner 与四层场景色域分工

- **Host 主题过渡 Owner**：材料层过渡由 `host/web-shell/ui/host-surface.css`（`.theme-changing`、`--motion-theme-material`）拥有；前景渐变由 `host/web-shell/ui/host-theme.js` 的 `ChloraTheme.apply()` 拥有——先采样当前可见前景色，切主题属性并收齐目标色值，再构建固定终点的 Web Animations API 前景过渡（`320ms`；`.theme-changing` 材料维持 `380ms`；当 `isHeavyGraphScene()` 为真时自动降级跳过高开销过渡）。
  - *反例禁令*：仅复制 `color 320ms` 会导致嵌套元素继承色拖尾；仅复制 `--motion-*` token 不会让未声明 `transition` 的材料属性产生过渡。
- **触发分支**：
  - `Light ↔ Dark` 模式切换走完整 `320ms` 材料与前景动画。
  - 同一暗色模式内切换调色板（`Graphite` / `Slate` / `Carbon`）**不重跑**前景 WAAPI 动画（防重图闪跳）；`animate: false` 立即收尾。
- **四层场景色域与隔离表面**：
  1. **主界面 4 套调色板**：Paper (`data-theme="light"`) / Graphite / Slate / Carbon (`data-theme="dark" + data-dark-palette`)。
  2. **Analyzer 家族**（`Level Meter` / `Jelly` / `Spectrogram` / `LFE Spectrum`）：零色偏中性灰专用表面（Light `#e2dfd2`，Dark `#252525`），不受主题强调色染色。
  3. **DarkRoom 工作区**（`.fg-repair`, `.chlora-quick-sidebar.is-darkroom`）：锁定 `color-scheme: dark`，使用 **`#181a1d` Museum Deep Graphite**（L1 升层 `#202328`、主墨 `#d5d0c6`），与主 Canvas `#1a1a1a` 严格区隔。
  4. **独立 VST3 插件**（`CLR Router` / `CLR 3D Panner`）：`applyAppearance()` **`0ms` 瞬切**，无 320ms 材料淡变（详见 [cl-router.md](cl-router.md)）。
  5. **File Browser (`#chloraFileBrowser`) 4+2 独立色板**（`host-file-browser.css:21-166`）：`irLoader`、`audioSource`、`ir-import` 三类上下文拥有各自的暖/冷纸与暗色玫瑰粉（`#ee9fb5`）覆盖层。

![Light Paper 主题参考](../assets/samples/themes/theme-light.png)
![Dark Graphite 主题参考](../assets/samples/themes/theme-graphite.png)

---

## 2. Paper / Graphite / Slate / Carbon 继承实证与现行覆盖缺口

尽管设计契约定义了 4 套激活调色板（Paper + Graphite + Slate + Carbon）与 1 套已归档皮肤（Foundry），**现行源码存在以下经过实证的继承断层与锁死**：

1. **Slate 与 Carbon 运行时入口被锁死**（`host/web-shell/ui/host-theme.js:36-47`, `HostShell.h:2874-2880`, `host-surface.html:874`）：
   - `host-dark-themes.css:1360-1437` 完整声明了 `:root[data-theme="dark"][data-dark-palette="slate"]`（冷灰蓝 `#1f242b` 等 AoIP 令牌与 `.graph-router-matrix` `#a8c5de`）及 `carbon`（深碳灰 `#1c1d1f` 与 `#9ec9be`）；`host-ir-loader.css:358-378` 也为 `#chloraFileBrowser[data-view="ir-import"]` 声明了 `slate`/`carbon` 选择器。
   - 但前端 `ChloraTheme.validPalette()` 与后端 `HostShell::validatedDarkPalette()` 目前无条件返回 `"graphite"`，且 `#settingsDialog` 内仅有 `#settingThemeMode`（`light`/`dark`），缺失 `#settingDarkPalette` 下拉控件，导致用户在运行态无法切换至 Slate / Carbon。
2. **模块节点与分析器 CSS 缺失 Slate / Carbon 覆写**：
   - `draftroom/nodes/ui/host-lfo.css`、`host-stack.css`、`draftroom/strip/ui/host-channel.css`、`draftroom/analyzers/*/ui/*.css`、`draftroom/ir-loader/ui/host-ir-distance.css`、`darkroom/workspace/ui/host-file-graph.css`、`darkroom/playback-monitor/ui/host-file-monitor.css`、`audio-bridge/*/ui/*.css` 与 `draftroom/graph/ui/host-aoip-topology.css` 均只定义了 `:root`（Paper）与 `:root[data-theme="dark"]`（固定回落到 Graphite / 中性深灰）。开启 Slate / Carbon 时，这些节点卡片及浮动编辑器将无法随壳体调色板适配。
3. **Foundry 已归档禁用，但仍残留死选择器**：
   - `host/web-shell/ui/host-foundry-themes.css:1` 声明 `/* ARCHIVED: DISABLED in product builds */` 且未注入 `HostWebChrome.h` 与 `host-surface.html`；但 `host-file-browser.css:61-81, 141-151` 与 `host-ir-loader.css:353-377` 仍保留了 `foundry-dark` 死规则；`host-channel.css` 还残留早期 `[data-theme="oled"]`；`host-file-graph.css:14, 88` 混用 `html[data-theme="dark"]` 与 `:root[data-theme="dark"]`。
4. **同文件自覆盖与 Cascade 顺序陷阱**：
   - `host-dark-themes.css:855-867` 错误地为 `:root[data-theme="dark"] :is(#routing, .graph-stage .graph-router-matrix)` 写了浅纸张色值（`#e9dfd2` / `#453b35`），14 行后被 `869-878` 以完全同权重选择器覆盖为暗色（`#292622` / `#f0e4d7`）。修改暗色规则时不得误改前者死块。

![Dark Slate 调色板样式验证](../assets/samples/themes/theme-slate.png)
![Dark Carbon 调色板样式验证](../assets/samples/themes/theme-carbon.png)

---

## 3. 分段标记与最终 Cascade 组合规则

二段 `.filter-row::before` 同时绘制选中胶囊位置、背景填充与底边阴影；`host-surface.css` 中该伪元素的 `transition: transform 500ms …` 特异性高于 `:where(:root.theme-changing …)`，导致现有 Plugin Browser / Cheat Sheet 的 `::before` 主题材料在切换瞬间提前跳变（已记台账 `FILTER-THEME-OBS-01`）。

- 新建或翻新控件若用 `::before` / `::after` 绘制选中背景：必须在**最终有效规则**中显式合并位置位移动画与 `--motion-theme-material` 材料属性（`background-color, border-color, box-shadow, color`），并使用 `getComputedStyle(el, '::before')` 核验中间帧；严禁使用 `transition: all` 或把主题切换强行拉长到 `500ms`。

---

## 4. 验证要点

交付前必须依据实加载 CSS 与真实调用链执行以下 5 态实测，**同步观测底板、控件、伪元素边框/阴影与前景的中间帧**，不得仅凭终帧截图判断通过：
1. 稳定初态下 `Light ↔ Dark` 正常 mode 切换（320ms 材料+前景是否对齐）；
2. `Light ↔ Dark` 动画未结束前快速反向切换（无倒跳、无残色）；
3. 稳定态下 `Graphite ↔ Slate ↔ Carbon` palette-only 切换（不触发前景重播，AoIP / Router / IR Import 是否联动）；
4. Mode 动画中途插入 palette 切换（防止 `THEME-V2-OBS-01` 跳变）；
5. `@media (prefers-reduced-motion: reduce)` 下立即落定无拖尾。
