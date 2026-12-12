# 布局、材料、文字、令牌与层级地基

> 层级：L2 规则（冲突顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。所有尺寸均为逻辑 px；新增功能按本规范扩展，不得随意重画已有控件或削弱已批准色板。

---

## 1. 工作面宏观组织

主界面为 `host/web-shell/ui/host-surface.html`，由 `host/web-shell/HostShell.h` 启用、`host/web-shell/HostWebChrome.h` 解析 16 个活跃模块 `ui/` 目录；独立 `host-shell.*`、`host-browser.*` 为历史遗留文件，不与主路径混用；`host/web-shell/ui-app/`（`CHLORA_BUILD_UI_APP=OFF`）为尚未接入主窗口的 SolidJS 实验壳（宏观排布细则见 [workspace-layouts.md](workspace-layouts.md)）。

| 结构 | 现行源码基准 | 备注 / 漂移实证 |
|---|---|---|
| 顶栏 (`.topbar`) | 高 `44px`（`.app` 网格 `44px minmax(0,1fr)`），3 列布局，连续底板无阴影 | `HostLayout.h::kHeaderChromeH=42` 较 WebUI 小 2px |
| 左侧插件/节点栏 (`#libraryRail`) | 展开 `clamp(170px,18vw,280px)`，折叠 `40px` | `HostLayout.h::kBrowserCollapsedW=18` 与 WebUI 40px 存在漂移；进 Graph 初始折叠 |
| Strip 三栏 (`.body`) | `Routing` `minmax(140px,28%)` · `Inserts` `minmax(0,1fr)` · `Mixer` `minmax(130px,35%)` + 右侧 I/O Master `clamp(168px,11vw,224px)` | Graph 模式 (`body.surface-graph`) 改为两栏并隐藏 `.io-master` |
| 通道列距 (`--console-col-w`) | 默认 `56px`（设置可选 `48/56/64/80/96/112`） | Inserts/Mixer 同轴；余白不触发 `flex-grow` |
| 通用控件尺寸 | `--ctl-h: 24px` / `--ctl-h-sm: 20px` / `--ctl-h-xs: 18px`；横 pad `9px`；圆角 `6px` | 连续 plate 不叠卡片阴影 |
| 节点库 (`#nodeBrowser`) & Quick Sidebar | `#nodeBrowser` 27px Tab + 218px/60% AoIP；右侧 `.chlora-quick-sidebar` `24px` 脊柱 + `clamp(284px,22vw,320px)` 抽屉 | `Shift+Space` 呼出 Node Lens；`P` 开关左栏、`N` 开关 Quick Sidebar |
| Graph 世界与 Portal | `#graphWorld` 承载节点（源码坐标通常 `/3` 进 CSS）与相机变换；浮动编辑器挂载于 `#graphRouterWindows`（viewport 夹紧） | 不得用布局换算覆盖已保存 geometry/topology |

---

## 2. CSS 令牌体系（785 个唯一变量分组）

全仓 18 个 UI 目录 / 63 个活跃文件（29 CSS / 30 JS / 4 HTML）共声明 `3,240` 条自定义属性赋值，归并出 **`785` 个唯一 `--*` CSS 变量名**（按前缀域统计）：

| 变量前缀域 | 唯一变量数 | 主要 Owner 与用途 |
|---|---:|---|
| `--graph-*` | 116 | `host-surface.css`, `host-dark-themes.css`, `host-stacked-canvas.css`：节点底板、Approved B 身份色、Wire/Pin 线缆、Band/Divider 几何 |
| `--aoip-*` | 114 | `host-surface.css`, `host-dark-themes.css`, `host-aoip-topology.css`：HW/AVB/AES67/VBAN/WebRTC 五协议表面、边框与字符色阶 |
| `--meris-*` | 46 | `meris/ui/host-meris.css`：5 步声学校准向导表面、曲线画布与步骤导轨 |
| `--dark-*` | 38 | `host/web-shell/ui/host-dark-themes.css`：Graphite 暗色基础基底（`--dark-bg`/`--dark-panel`/`--dark-raised`/`--dark-well`/`--dark-text` 等） |
| `--spectrogram-*` / `--nebula-*` / `--level-*` / `--analyzer-*` | 80 | `draftroom/analyzers/*/ui/*.css`：专用受限分析器画布、阈值线、Band-Pass 滑轨、Neutral 表面 |
| `--qs-*` | 26 | `host/web-shell/ui/host-quick-sidebar.css`：右侧 Quick Sidebar 脊柱/抽屉/DarkRoom 覆盖色 |
| `--repair-*` / `--dn-*` / `--fade-*` / `--fgp-*` / `--fs-*` / `--playback-*` | 73 | `darkroom/*/ui/*.css`：DarkRoom 纯黑深灰工作区、DeNoise/Fade OKLCH 节点卡片与 Playback 曲线 |
| `--stack-*` / `--ir-*` / `--iri-*` / `--router-*` / `--align-*` | 87 | `draftroom/nodes/ui/*`, `ir-loader/ui/*`, `strip/ui/*`：Stack v2、IR Loader/Import、Router Matrix、Align 编辑器与控件 |
| `--cfb-*` / `--cl-*` / `--ctl-*` / `--motion-*` / `--route-*` / `--meter-*` | 70+ | 公共控件高度、文件浏览器、独立 CLR Router/Panner、动效时长曲线、Strip Meter Taupe/Dark 渐变 |

---

## 3. 四层场景色域、4+2 主题与 Approved B 保护

正式锁定**四层场景色域分工**：**主界面 4 套调色板（Paper Light / Graphite / Slate / Carbon）+ Analyzer 零色偏中性灰 + DarkRoom 深黑灰 + VST3（`CLR Router` / `CLR 3D Panner`）`0ms` 瞬切**。

| Token / 角色 | Paper (Light) | Graphite (Dark) | Slate (Dark, CSS 已定义) | Carbon (Dark, CSS 已定义) |
|---|---|---|---|---|
| `plate` / `bg` | `#fff7e9` (`--plate-hi`) / `#f2e5d1` (`--plate`) | `#1a1a1a` (`--dark-bg`) | 同基底 + 冷灰蓝 AoIP/Matrix (`#1f242b` HW) | 同基底 + 深碳灰 AoIP/Matrix (`#1c1d1f` HW) |
| `raised` / `well` | `#f3e8d6` / taupe 透明凹槽 | `#3d3d3d` / `#1d1d1d` | `#3d3d3d` / `#1d1d1d` | `#3d3d3d` / `#1d1d1d` |
| `ink` / `dim` / `mute` | `#342a25` / `#79665a` / `#a18d80` | `#c5bfb5` / `#98938b` / `#7f7a73` | `#c0ccd4` / `#98a1a8` / `#73808a` | `#bbc9c3` / `#909b96` / `#6e7d76` |
| `accent` / `quiet` | `#7a2e3a` (`--wine`) / `#8e4f5c` | `#c5bfb5` / `#938e84` | `#6b89a4` / `#50667c` | `#658c82` / `#425f57` |
| `Solo` / `Mute` | `#ffd078` / `#b34c3f` | `#d4ae74` / `#d48985` | `#d6b47b` / `#df918d` | `#d2b37e` / `#d58b87` |
| **现行源码运行态事实** | **启用（默认）** | **唯一启用暗色** | ⚠️ **运行时入口锁死**（见 [theme-inheritance.md](theme-inheritance.md)） | ⚠️ **运行时入口锁死**（见 [theme-inheritance.md](theme-inheritance.md)） |

- **Node 身份色权威基线（`clara-node-current-design-20261007-v1` & Approved B）**：
  - Light 统一 OKLCH `L=46%, C=0.055`；Dark 统一 `oklch(39% 0.055 hue)`。
  - **Snake** `#5b5b36` / `#484723` · **Merge (`isSum`)** `#634f6e` / `#493e5e` · **Fanout** `#2e6262` / `#204f43` · **Router** `#6f5139` / `#593f24` · **Stack** `#3c5c75` / `#294860` · **Align (`isChannel`)** `#426147` / `#2d4e37`。退役旧色（Snake `#6A6A3E` / Merge `#5A3E6A` / Fanout `#4A8080`）禁止回归。保留用户手动指定单节点色。
- **Modifier 与独立隔离色域**：
  - **LFO / IR Loader**：低色度 OKLCH 材料（LFO `hue=320`、IR `hue=15`；Light `.91 .024` / `.31 .012`，Dark `.355 .002` / `.87 .024`）。
  - **Analyzer 家族（受限中性表面）**：Light `#e2dfd2` (`oklch(86% 0 0)`), Dark `#252525` (`:root #484848`)，零色偏不随主题酒红/冷蓝染色。
  - **DarkRoom 独立深色域（现行实证）**：`.fg-repair` 与 `.chlora-quick-sidebar.is-darkroom` 强锁 `color-scheme: dark`，使用 **`#181a1d` Museum Deep Graphite**（`--repair-shell` / `--qs-surface: #181a1d`、`--repair-surface-l1: #202328`、主墨 `#d5d0c6`），并非纯 `#000000`。
  - **File Browser (`#chloraFileBrowser`) 4+2 独立色板**：`irLoader` (`#fff7e9`/`#8e344d` vs `#242322`/`#ee9fb5`)、`audioSource` (`#eef0dc`/`#81522b` vs `#3d3d3d`/`#c5bfb5`)、`ir-import` (`#f1dbdc`/`#8e344d` vs `#3d3b3b`/`#ee9fb5`)。
  - **Foundry（已归档）**：`host/web-shell/ui/host-foundry-themes.css` 明确标记 `ARCHIVED: DISABLED in product builds`，不纳入生产渲染。

![Light Paper 主题样本](../assets/samples/themes/theme-light.png)
![Dark Graphite 主题样本](../assets/samples/themes/theme-graphite.png)
![Dark Slate 主题令牌样本](../assets/samples/themes/theme-slate.png)
![Dark Carbon 主题令牌样本](../assets/samples/themes/theme-carbon.png)

---

## 4. 电平表分工、12 套字体排版与四轨 `:focus-visible`

- **电平与增益视觉分工**：Light Console Meter 用不透明 taupe 渐变 `#7e6b59 → #9a7d63 → #af9176 → #c3a789`；Dark Strip 由 `host-dark-themes.css` 覆盖为单色 `--dark-control`（轨道 `--dark-raised`）；Graph 专用表保持各自语义映射；S/M 用文字+位置+完整状态块表达，与信号量、pending 状态严格分离。
- **12 套离线 OFL 字体族（`host-typography.js`）**：默认 Title 为 `Charm`（仅 400/700），Body 为 `original`（正文 Charm，detail 系统无衬线；可选 `Caveat`, `Kalam`, `Courgette`, `Merienda`, `Fraunces`, `Lora`, `Manrope`, `Space Grotesk`, `Barlow Condensed` [真实 600], `System UI`, `System Mono`）。字号阶梯：`micro 12 / caption 13 / ui 14 / body 15 / title 16 / brand 20`；数值启用 `font-variant-numeric: tabular-nums` 并保留单位。
- **四轨 `:focus-visible` 分治体系（[webview-guardrails.md](webview-guardrails.md)）**：
  1. **宿主成熟命令 / 列表 / S/M**：局部材料填色或 `2px` 内缘（`currentColor 55%`）+ `180ms ease`（禁用焦点下划线）。
  2. **直接拖调数字字段**：本地 ink `12%` 填色 + `3px` 圆角（hover 不覆写）。
  3. **Analyzer 家族**：统一 `1.5px` 外框线宽（不外溢至宿主组件）。
  4. **DarkRoom / 独立表单 / 特殊 SVG**：保留各自语义焦点环（推子 cap 提亮、LFO 曲线、Router 网格）。

---

## 5. 全栈 `z-index` 层级总表（实测 285 处声明归纳）

| 层级 (`z-index`) | 代表容器 / 选择器 | 所属域与源码 Owner |
|---|---|---|
| `100000` | `.surface-ink-reveal` | 启动揭幕蒙版 (`host-surface.css:279`) |
| `20000` / `20001` / `20020` | `.ctx-menu, .ctx-dialog` / `.ctx-submenu` / `.meris-popover` | 全局上下文与二级菜单 (`host-surface.css:389,430`, `host-meris.css:4300`) |
| `13000–13200` | `.meris-solver-card` (`13000`), `.meris-ctx-menu` (`13100`), `.meris-step2-sublayer` (`13150`), `.meris-cal-preview-popover` (`13200`) | Meris 模态内子层 (`host-meris.css`) |
| `12000–12100` | `.graph-preset-editor` / `.graph-preset-magnified` / `.nebula-editor-overlay` / `.spectrogram-editor-overlay` / `.meris-backdrop` (`12000`); `.meris-modal` / `.ir-editor-overlay` (`12010`); `.ir-distance-overlay` / `.iri-fallback-dialog` (`12020`); `.iri-menu-surface`/`ctx`/`drag` (`12060–12080`); `.nebula-layout-overlay` (`12100`) | 全屏或模态编辑器覆盖层 (`host-surface.css`, `host-ir-loader.css`, `host-ir-distance.css`, `host-nebula.css`, `host-spectrogram.css`, `host-meris.css`) |
| `10000–10020` | `.drag-ghost` (`10001`), `.chlora-io-name-hint` (`10020`), `.stack-fallback-menu` / `submenu` (`10000`/`10001`), `.aoip-fallback-menu` (`9999`), `.aoip-slice-popover` (`9998`) | 拖拽残影与组件内置浮层菜单 |
| `9500–9740` | `.stack-editor` (`9500`, 聚焦 `9501`), `.fgp-editor` (`9500`), `.fg-repair` (`9600`, veil `9590–9610`), `.graph-add-palette.is-stack-mode` (`9650`), `#repairStorageMenu`/`Spectrum` (`9720–9730`), `.repair-denoise-inspector` / `.repair-fade-popover` (`9740`) | 工作室级浮动编辑器与 DarkRoom 全工作区 |
| `1060` / `1000` | `.qs-picker-list` (`1060`), `.ctx-menu` legacy (`1000`), `.graph-lfo-wire-hint` (`1000`) | 下拉列表与映射提示 |
| `100` / `90` / `80` / `48` / `46` / `40` | `#storageMenu` (`100`), `.graph-router-matrix` & `.graph-router-window-layer` (`90`), `.graph-add-palette` / `.router-matrix-expanded` / `.ir-routing-expanded` (`80`), `.graph-control-notice` (`48`), `.chlora-quick-sidebar` (`46`, DarkRoom `40`), `.instance-switcher` (`40`), `.topbar` (`10`) | 壳体常驻浮动门户与工具条 |
| `0 – 20` (`-1` 背景) | `.graph-marquee` (`20`), `.graph-insert-hint` (`12`), `.graph-node.is-selected` (`4`), `.graph-node` (`2`), `.graph-world`/`.graph-canvas`/`.graph-wires` (`1`), `.graph-grid`/`.graph-group-frame` (`0`) | 画布世界内部图元栈 |
