# Strip 角色、作用域、插槽菜单与弹簧规范

> 层级：L1 任务（冲突顺序见 [SKILL.md](../SKILL.md)）。材料、端口身份、选择与信号分别定位；CSS custom property 按实际元素及祖先逐层解析，后加载 `:root` 不覆盖子树局部声明。

![Strip Multi-Channel 模式](../assets/samples/draftroom-strip/strip-multichannel.png)
![Strip Multi-Mono 模式](../assets/samples/draftroom-strip/strip-multimono.png)

---

## 1. 宏观三段式比例与列宽对齐

- **纵分网格**（`host/web-shell/ui/host-surface.css:1693-1731`）：`.workspace` 为 `grid-template-rows: minmax(140px, 28%) minmax(0, 1fr) minmax(130px, 35%)`（Row 1 Routing ≈28% \| Row 2 Insert Bay ≈37% \| Row 3 Mixer ≈35%），右侧 `.io-master` 占 `.body` 第 3 列 `clamp(168px, 11vw, 224px)`（`host-surface.css:927, 1734-1756`）。
- **单轴列宽同步**：`.insert-lanes`（`host-surface.css:2547-2571`）与 `.mixer-grid`（`2764-2788`）严格共用 `--strip-col-w`（Settings `#settingConsoleWidth` 可选 `48 / 56 / 64 / 80 / 96 / 112 px`，`host-surface.html:891`），无横向 gap，左右 `.h-scroll` 共享 `padding: 0 5px 4px` 保证每通道垂直中轴对齐。
- **Routing S 曲线几何**（`host-surface.css:1759-1783`）：`--route-label-w: 88px`、`--route-pocket-w: max(58px, 9%)`、`--route-side-fader-w: 28px`、`--fs-route-gain: 26px`；插孔 `.port` 命中 28px，标签 `.cl-port-label` 以 `font-size: 20px; transform: translate(-50%,-50%) scale(.5)` 避免 WebKit 75% 缩放小字号膨胀（`draftroom/strip/ui/host-strip-patch.css:36-43`）。

---

## 2. 最终 Owner 与作用域边界

| 层级 | 实际 Owner | 复用边界 |
|---|---|---|
| **共享默认材料与端口角色** | `draftroom/strip/ui/host-strip-patch.css`（`:root` tokens 与 `#routing .port` 规则） | 共享蓝（Input `#465966`）/黄（Process `#ffd078`）/红（Output `#7a2e3a`）适用于无局部覆盖的消费者 |
| **Chlora 墨绿主题端口** | `host/web-shell/ui/host-surface.css` 的 `.app #routing` | 闲置墨绿；Input 青绿、Process 鼠尾草绿、Output 暖陶褐，三 rail 内 active ink 各有局部声明（保留冻结值） |
| **点按与选择反馈** | `host-strip-patch.css:34, 50-63`（端口 hover `scale 1.05` / active `scale .95` 与 Mixer 细轮廓）；`host-surface.html:10982-11060`（`stripSelectionGroups`、`stepStripSelectionSpring`） | 端口按压缩放 ≠ 普通命令内凹；Mixer 仅 `1.5px` 细轮廓无整列填色；Inserts 不复制 Mixer 线宽 |
| **独立 CLR Router** | `cl-utilities/plugins/utilities/gain/ui/cl-router.html`（`main#routerApp.cl-router`） | 无 `.app` 祖先，沿用共享根色与独立状态 owner，见 [cl-router.md](cl-router.md) |
| **Align 节点与浮窗** | `draftroom/strip/ui/host-channel.css` & `host-channel.js` | 折叠卡片 `270×96px`（36px 头 + 60px 总体 Gain/Delay/S/M/Ø）；独立浮窗默认 `420px` 宽（`min 356×180`），`320/280ms cubic-bezier(.22,.61,.36,1)` 显隐，OKLCH `8×8px` 信号灯（peak `80ms` / clip `400ms` / release `τ=280ms`） |

---

## 3. Insert Bay 控件、插槽右键菜单与解析弹簧

![Strip Insert 插槽右键菜单](../assets/samples/draftroom-strip/strip-slot-menu.png)
![Strip Mixer Solo/Mute/极性状态](../assets/samples/draftroom-strip/strip-mixer-solo-mute-polarity.png)

- **工具栏控件**（`host-surface.html:559-595`）：
  - Insert 模式分段开关 `.strip-mode-group`（`--segment-width: 8.75rem`，`500ms cubic-bezier(.4, 0, .2, 1)`）：`MULTI CHANNEL` ｜ `MULTI MONO`
  - 通道数输入：`#insertChannels` (`INS`, 1–128) ｜ `#outputChannels` (`OUT`, 1–128)
- **Insert 插槽右键菜单** `openChipMenu`（`host-surface.html:18109-18220`，支持鼠标右键及键盘 `ContextMenu` / `Shift+F10`）：
  - `Retry worker`（`workerRetryable === "1"` 时置顶）
  - `Open editor` · `Bypass` (✓) · `Remove`
  - `—` · `Move earlier` · `Move later`（键盘 `Alt+↑/↓` 同步支持）
  - `—` · `Sync State From Visible` · `Auto Sync State` (✓, Q-Link)
  - `—` · `Edit span…`（仅 Multi Channel 模式，弹出 `showForm` 编辑 1-based `Start` 与 `Width` 并实时范围校验）
- **Mixer 与表头菜单**：表头右键 `showMeterModeMenu`（`RMS` / `PEAK`，`host-surface.html:9307`）；通道布局右键 `showChannelLayoutMenu`（`host-surface.html:12224`）。
- **Strip 选区解析弹簧** `stepStripSelectionSpring`（`host-surface.html:10982-11002`）：
  - 位置/尺寸/透明度：**临界阻尼弹簧 `ω = 30 rad/s, ζ = 1.0`**；
  - 入退缩放：**欠阻尼弹性弹簧 `ω = 32 rad/s, ζ = 0.72`**；
  - 精确时间积分 `exp(-ζω·dt)` 帧率无关，反向保留瞬时速度 `v`，`prefers-reduced-motion` 下瞬移落位。

---

## 4. 行为与验证要点

- **端口连线**：沿 `host-surface.html` 的 `routePorts`、`updateRouteDragPreview`、`finishRouteDrag` 与 `#routing .port` 绑定；分测 held preview、Escape 清理与有效 drop 命令。
- **Plugin Line 协同**：Strip 模式下 `#libraryRail` 展开/收缩走 `500ms` RAF smoothstep `t²(3-2t)` 并逐帧调用 `rebuildRouteDiamond()` / `layoutRoutePorts()`，运动期间 `.sidebar-layout-motion` 隐藏 `#routeWires` 并在落位后 `120ms ease-out` 淡回（`host-surface.html:9840-9874`, `host-surface.css:6238-6240`）。
- **Insert 槽与 Mixer 选择**：Insert 菜单走 `bindInsertChipActions(root, channel)`，保持 worker 身份独立于显示 index，拖放提交与菜单 Move later 分开验证；Mixer 选择保留 exclusive / modifier toggle / range 及弹簧进退与 reduced。
- **正反例**：Chlora 新 routing 端口从 `.app #routing` 继承身份色同时复用共享 patch 材料；禁以“最后加载”刷回蓝/黄/红，或将 Chlora 局部墨绿外溢到 CLR Router。
