# 宏观工作区布局与比例规范（Workspace Layouts）

> 层级：L1 架构与宏观排布（冲突顺序见 [SKILL.md](../SKILL.md)）。锚点：`CU-LAYOUT`。本文记录 Chlora 全产品线（Global Shell、DraftRoom Graph / All Graphs / GPU Canvas、DraftRoom Strip、DarkRoom、Meris、Audio Bridge / AoIP）经源码实证的宏观比例、像素/百分比、响应断点与 Z-Index 分层。

---

## 1. 宿主全局壳体（Global Shell）

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ .topbar  (58px DarkRoom 激活态 / 44px 常规态 · Topbar Chrome + Mode Switch) │
├──────────────┬───────────────────────────────────────────────┬─────────────┤
│ #libraryRail │ .workspace (minmax(0, 1fr))                   │ .io-master  │
│ Plugin Line  │                                               │ (Strip Only)│
│ 展开: clamp  │  • Strip: Routing 28% / Inserts 1fr / Mix 35% │ clamp(168px,│
│ (170,18vw,   │  • Graph: #graphStage (1fr) + #nodeBrowser    │ 11vw, 224px)│
│  280px)      │    (27px 缩 / 218px 展开 / 60% AoIP)          │             │
│ 收缩: 40px   │                     ┌──────────────────────┐  │ Graph 下    │
│              │                     │ .chlora-quick-sidebar│  │ display:none│
│              │                     │ 24px脊 + 284..320px  │  │             │
└──────────────┴─────────────────────┴──────────────────────┴──┴─────────────┘
```

![Host 顶栏与全局壳体](../assets/samples/host-shell/topbar-and-shell.png)

| 容器 | 布局模型 | 精确比例与边界 | 源码位置 |
|---|---|---|---|
| `.body`（Strip 模式） | `display: grid; overflow: clip; z-index: 1` | `grid-template-columns: auto minmax(0, 1fr) clamp(168px, 11vw, 224px)` | `host/web-shell/ui/host-surface.css:922-933` |
| `body.surface-graph .body` | `display: grid` | `grid-template-columns: auto minmax(0, 1fr)`；`.io-master` `display: none !important` | `host/web-shell/ui/host-surface.css:934-939` |
| `#libraryRail`（Plugin Line） | `display: flex; flex-direction: column` | 展开 `--library-expanded-width: clamp(170px, 18vw, 280px)`；收缩 `--library-collapsed-width: 40px`（竖排 `writing-mode: vertical-rl; rotate(180deg)`） | `host/web-shell/ui/host-surface.css:940-968, 1021-1054` |
| `.chlora-quick-sidebar` | `position: absolute; inset: 0; z-index: 46`（DarkRoom `40`） | `.qs-shell` 浮于右上：`top: 10px; right: 10px; bottom: calc(10px + var(--qs-bottom-inset, 0px))`；竖脊 `--qs-rail-w: 24px`；浮窗 `--qs-drawer-w: clamp(284px, 22vw, 320px)`、`height: auto; max-height: 100%; border-radius: 10px`；标题栏 `.qs-header` `40px` | `host/web-shell/ui/host-quick-sidebar.css:11-13, 92-105, 160-190, 346-398` |

![Quick Sidebar 展开态](../assets/samples/host-shell/quick-sidebar-open.png)

---

## 2. DraftRoom Graph、All Graphs 与 Native GPU Canvas

### 2.1 单画布与三态底部 Node Bar（`#graphView` + `#nodeBrowser`）

![DraftRoom Graph 总览](../assets/samples/draftroom-graph/draftroom-graph-overview.png)
![Plugin Line 收缩态](../assets/samples/draftroom-graph/plugin-line-collapsed.png)
![Plugin Line 动效中间帧](../assets/samples/draftroom-graph/plugin-line-animating.png)
![Plugin Line 展开态](../assets/samples/draftroom-graph/plugin-line-expanded.png)
![Node Bar 收缩态](../assets/samples/draftroom-graph/node-bar-collapsed.png)
![Node Bar 展开态](../assets/samples/draftroom-graph/node-bar-expanded.png)
![Node Bar Analyzer 与 Sound Design 分类](../assets/samples/draftroom-graph/node-bar-analyzers-category.png)

| 区域 | 布局规则 | 精确尺寸 / 比例 | 源码位置 |
|---|---|---|---|
| `.workspace.graph-mode` > `#graphView` | `grid-template-rows: minmax(0, 1fr)`；`#graphView` 垂直 Flex，`overflow: clip` | 隐藏 `.routing / .insert-bay / .mixer`，画布与底部抽屉共享全高 | `host/web-shell/ui/host-surface.css:3080-3107, 6091` |
| `#graphStage` | `flex: 1; min-height: 0; overflow: clip; contain: paint` | 独占变换世界裁剪边界；`#graphWorld` (`z-index: 1`) 内含 `#graphGrid (0)`、`#graphCanvas (1)`、`#stackedCanvasLayer (2)` | `host/web-shell/ui/host-surface.css:3234-3292` |
| `#nodeBrowser`（Node Bar） | 3 态底部抽屉，运动期 `position: absolute; bottom: 0; z-index: 10` 叠滑 | **收缩态 `27px`** · **常规展开 `218px`** · **AoIP Topology 展开 `60%`**（`min-height: 260px; max-height: calc(100% - 28px)`）；内部 `.browser-body` 2 列 Grid：`minmax(0, 1fr) max-content` | `host/web-shell/ui/host-surface.css:1058-1108, 6092-6110`, `host-surface.html:9437-9448` |
| `.graph-presets-library` | `grid-template-columns: repeat(auto-fill, 136px); gap: 18px` | 预设卡 `136px` 宽、预览高 `70px`；悬停放大 `.graph-preset-magnified` 最大宽 `min(1200px, calc(var(--chlora-ui-vw, 100vw) - 24px))` | `host/web-shell/ui/host-surface.css:1223-1261` |

![AoIP Topology 底部展开态](../assets/samples/draftroom-graph/aoip-topology-drawer.png)
![Clock 拓扑抽屉](../assets/samples/draftroom-graph/clock-bar-drawer.png)
![Preset 放大预览](../assets/samples/draftroom-graph/preset-expanded-preview.png)

### 2.2 All Graphs 堆叠多画布（`host-stacked-canvas.js/.css`）

![All Graphs 堆叠画布总览](../assets/samples/draftroom-graph/all-graphs-overview.png)

- **垂直排布顺序**：AoIP Infra（Clock `360px` / Streams `380px`，`AOIP_SKYLINE_GAP = 44px`）→ Calibration (Patchbay) → Standalone Projects → Chloe Instances。
- **几何常量**（`draftroom/graph/ui/host-stacked-canvas.js:11-76`, `host-stacked-canvas.css:110-316`）：
  - `HEADER_H = 36px`（标题条高 `26px`，画布区 `top: 36px`）、`DIVIDER_GAP = 32px`、`TOP_PAD = 24px`、`BOTTOM_PAD = 36px`、`BAND_BOUNDARY_SAFE_GAP = 24px`。
  - 带高范围：`MIN_BAND_H = 180px`、`MAX_BAND_H = 14000px`；分割线视觉 `1px`（悬停/拖拽 `scaleY(2)`），透明命中区 `14px`，横向跨度 `left: -1200` 至 `MAX_DIVIDER_WIDTH = 7600`。
  - 视口虚拟化：`MAX_LIVE_DOM_BANDS = 32`、`MAX_POOLED_SHELLS = 16`、过扫 `0.45×` 视口（上限 `900px`）。
  - 左侧 `#pluginBrowser` 自动切为双 Tab：`GRAPHS`（`#stackedNavPanel`）与 `PLUGINS`（`host-stacked-canvas.css:344-381`）。

### 2.3 Native GPU Canvas LOD 与 WebGPU 连线层

- **相机与 LOD**（`draftroom/gpu-canvas/include/chlora_graph_canvas/GraphSceneModel.h:683-702`, `NativeGraphCanvasRenderer.cpp:1223-1225`）：
  - 缩放区间 `kMinZoom = 0.04f` 至 `kMaxZoom = 4.0f`。
  - 三档 LOD：`z < 0.70` → `Overview`（10 段贝塞尔）、`0.70 ≤ z < 1.35` → `Standard`（14 段）、`z ≥ 1.35` → `Detail`（18 段）。
- **节点头快捷按钮与徽章**（`NativeGraphCanvasInteraction.cpp:279-331, 3476-3530`）：
  - `sw ≥ 96px && headerH ≥ 14px` 绘制右起 `Expand / Solo / Mute / Bypass`（边长 `clamp(headerH - 8, 12, 20)`，间距 `3px`）。
  - `sw ≥ 72px && headerH ≥ 15px` 绘制 `MISS (26–44px)` / `OFF (22–38px)`；`sw ≥ 122px && headerH ≥ 16px` 绘制通道徽章 `CH (26/34px)`。
- **WebGPU 2D 连线层**（`draftroom/graph/ui/chlora-gpu-wires.js:16-90`）：`GRID_CELL = 128px` 空间哈希命中网格，32B Camera Uniform 零重剖分平移缩放，线缆 AA 边缘 `1.05px`、虚线周期 `12px`。

---

## 3. DraftRoom Strip 控制台三段式布局

```text
┌────────────────────────────────────────────────────────┬──────────────────┐
│ Row 1: .routing         minmax(140px, 28%)             │ .io-master       │
│   [INPUT S-Fader 9%]  [INPUT / PROCESS / OUTPUT Rails] │ clamp(168,11vw,  │
│                       [MASTER S-Fader + Meters 9%]     │       224px)     │
├────────────────────────────────────────────────────────┤                  │
│ Row 2: .insert-bay      minmax(0, 1fr)  (~37%)         │ INPUT Meters     │
│   [INSERTS | MULTI CHANNEL / MULTI MONO | INS 1..128]  │ (1fr)            │
│   .insert-lanes  (列宽 --strip-col-w: 48..112px)       │                  │
├────────────────────────────────────────────────────────┤                  │
│ Row 3: .mixer           minmax(130px, 35%)             │                  │
│   [MIXER | OUT 1..128]                                 │                  │
│   .channel (18px 标题 / 1fr 推子+表 / 64px 底控)        │                  │
└────────────────────────────────────────────────────────┴──────────────────┘
```

![Strip Multi-Channel 视图](../assets/samples/draftroom-strip/strip-multichannel.png)
![Strip Multi-Mono 视图](../assets/samples/draftroom-strip/strip-multimono.png)

- **行轨比例**：`.workspace` 为 `grid-template-rows: minmax(140px, 28%) minmax(0, 1fr) minmax(130px, 35%)`（`host-surface.css:1693-1731`）。
- **列宽同步**：`.insert-lanes` 与 `.mixer-grid` 共用 `--strip-col-w`（可选 `48 / 56 / 64 / 80 / 96 / 112 px`，`host-surface.html:891`），无横向 gap，左右 `.h-scroll` 共享 `padding: 0 5px 4px`（`host-surface.css:2547-2571, 2758-2788`）。
- **Routing 几何**：`--route-label-w: 88px`、`--route-pocket-w: max(58px, 9%)`、`--route-side-fader-w: 28px`、`--fs-route-gain: 26px`（`host-surface.css:1759-1775`）。

---

## 4. DarkRoom 频谱修复工作区布局

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ .topbar  (58px · DarkRoom 激活态背景 #181a1d)                               │
├────────────────────────────────────────────────────────────────────────────┤
│ .fg-repair-chrome (36px · Source 选择 | 选区模式 | Smart Tools | Zoom)      │
├──────────────────────────────────────────────────────────────┬─────────────┤
│ .fg-repair-scroll (flex: 1, ~65–72% 高 · 1或2列 · 轨高220px)  │ Quick       │
│ .fg-repair-timeline (18px) + .fg-repair-transport (34px)     │ Sidebar     │
├─────────────────────── .fg-repair-divider (5px) ─────────────┤ (is-darkroom│
│ .fg-repair-canvas (flex: 2 1 66.67%) │ .fg-repair-history    │  280px 浮层)│
│  FileGraph iframe (默认总高 22vh)     │ (flex: 1 1 33.33%)    │             │
├──────────────────────────────────────┴───────────────────────┴─────────────┤
│ .fg-repair-statusbar (20px · 状态 + 光标时间/频率/电平读数)                  │
└────────────────────────────────────────────────────────────────────────────┘
```

![DarkRoom 工作区总览](../assets/samples/darkroom/darkroom-overview.png)

- **色域现行源码事实**：DarkRoom 主背景统一为 **`#181a1d`**（Museum Deep Graphite，非历史注释所述 `#000000`），L1 `#202328`、L2 `#282c33`、弹层 `#22252b`。
- **容器尺寸**：`.fg-repair` 为 `position: fixed; inset: 58px 0 0; z-index: 9600`（`darkroom/repair/ui/host-file-repair.css:24`）；单通道轨高默认 `220px`（可拖 `160–600px`）；下半区默认 `22vh`（`min-height: 132px`, `max 85vh`，持久化 `canvasRatio 0.08–0.85`），左 FileGraph 与右 History 呈 **2:1**（`66.67% : 33.33%`）；Quick Sidebar 宽 `280px`（`z-index: 40`）。
- **关联浮窗**：Playback 展开编辑器 `.fgp-editor` 默认 `1800×1240px`（`min 640×440`, `max 2200×1440`）；Monitor Settings `min(860px, 100vw - 32px)`。

---

## 5. Meris 5 步声学校准弹窗与双卡布局

![Meris Step 1 系统配置与跳线矩阵](../assets/samples/meris/meris-step1-setup.png)
![Meris Step 4 目标塑形与 256px 宽轨](../assets/samples/meris/meris-step4-verify.png)

| 元素 | 现行源码精确尺寸 | 备注 / 与历史 Spec 差异 | 源码位置 |
|---|---|---|---|
| 主弹窗 `.meris-modal` | `width: min(1464px, 100%); height: min(848px, 100%); border-radius: 10px; z-index: 12010` | 顶栏 `.mw-header` 固定 `50px` 持久挂载不重建 | `meris/ui/host-meris.css:1121-1173` |
| Step 1 两栏 `.meris-step1-body` | `grid-template-columns: 280px minmax(0, 1fr)` | 历史 Spec 写 `272px`，现网实测 `280px` | `meris/ui/host-meris.css:2017-2025` |
| Step 2 / 3 / 5 分栏 `.meris-stage-split` | `grid-template-columns: 228px minmax(0, 1fr)`（`column-gap: 10px`） | Step 4 扩宽为 `.is-wide-rail`: **`256px minmax(0, 1fr)`** | `meris/ui/host-meris.css:6628-6649` |
| 紧凑视口 `.is-compact-vh` | 主 CTA 从 `min-width: 248px; height: 76px`（`23px` 字）收紧为 `208×46px`（`18.5px` / 中文 `17.5px`） | 历史 Spec 写 `240×76 / 19.5px` | `meris/ui/host-meris.css:4109-4124, 6079-6172, 6299-6311` |
| DraftRoom 节点卡 | **Mic Input** `324×248`（单麦）至 `356×456`（多麦）；**Meris** 最小 `424×318`（注释误写 `436×330`）；**Advanced Popover** 宽 `452px` | `meris-plot-engine.js` 对物理背板施加 `4096px` 硬上限 | `meris/ui/host-meris.js:8445-8447`, `host-meris.css:5875` |

---

## 6. Audio Bridge 与 AoIP 节点布局边界

![Chloe Input 成熟参考基准](../assets/samples/audio-bridge/chloe-input-card-and-menu.png)
![Device I/O 受限窄轨表面](../assets/samples/audio-bridge/device-io-card-and-submenu.png)
![AoIP 五协议节点卡](../assets/samples/network-audio/aoip-node-cards.png)

- **Chloe Input**（成熟参考基准）：与宿主 Graph 节点共用标准标题栏与表头节奏。
- **Device I/O**（受限表面，禁作常规新建控件范本）：采用 `--device-meter-h: 112px` 与 `16px` 窄轨通道条，专用于高密度硬件/AoIP（HW / AVB / AES67 / VBAN / WebRTC）通道映射。
- **Align 节点与浮窗**（`draftroom/strip/ui/host-channel.css:22-79, 279-580`）：折叠卡片 `270×96px`（`36px` 头 + `60px` 总体区）；浮窗默认 `420px` 宽（最小 `356×180px`），5 列 Grid `16px minmax(84px,1fr) 72px 82px 80px`，`@container (max-width: 404px)` 自动切窄列。

---

## 7. 全局 Z-Index 分层总表

| 层级 | Z-Index | 代表元素 | 源码位置 |
|---|---:|---|---|
| 全屏转场墨幕 | `100000` | `.surface-ink-reveal` | `host-surface.css:280` |
| 右键菜单 / 对话框 | `20001` / `20000` | `.ctx-submenu` / `.ctx-menu, .ctx-dialog` | `host-surface.css:390, 431` |
| 弹窗模态与悬停大图 | `12010` / `12000` | `.meris-modal` / `.graph-preset-magnified` | `host-meris.css:1126`, `host-surface.css:1259` |
| 拖拽幽灵 / AoIP 弹层 | `10001` / `9999` / `9998` | `.drag-ghost` / `.aoip-fallback-menu` / `.aoip-slice-popover` | `host-surface.css:460`, `host-aoip-topology.css:2170, 2234` |
| DarkRoom 与修复工作区 | `9650!` / `9600` | `.graph-add-palette.is-stack-mode` / `.fg-repair` | `host-file-repair.css:24`, `host-surface.css:4763` |
| Quick Sidebar 下拉 | `1060` | `.qs-picker-list` | `host-quick-sidebar.css:956` |
| 表面幕帘 / Sidebar / Topbar | `200` / `46` (DR `40`) / `40` / `10` | `.surface-workspace-veil` / `.chlora-quick-sidebar` / `.instance-switcher` / `.topbar` | `host-surface.css:291, 526, 558`, `host-quick-sidebar.css:98, 1792` |
| `#graphStage` 局部层（`contain: paint`） | `90` / `80` / `12` / `10` / `5` / `4` / `2` | `.graph-router-matrix` / `.router-matrix-expanded` / `.graph-insert-hint` / `#nodeBrowser.node-drawer-motion` / `.stacked-band-divider` / `.stacked-band-header` / `.stacked-canvas-layer` | `host-surface.css:3246, 5261-5268, 6096`, `host-stacked-canvas.css:45, 133, 277` |
