# 动效、物理模型与反馈规范（Motion & Physics）

> 层级：L2 规则（冲突顺序见 [SKILL.md](../SKILL.md)）。按最近语义继承；持续信号与解析弹簧保留其数学模型，**严禁统一全局时长或使用 `transition: all`**。全仓经静态扫描共含 **35 个 `@keyframes`、232 条 `cubic-bezier(...)`、68 条 `@media (prefers-reduced-motion)`**。

---

## 1. 全局 Motion Tokens 与材料反馈基线

- **核心 Tokens**（`host/web-shell/ui/host-surface.css:319-326`）：
  - `--motion-feedback: 100ms`（字色/微交互）
  - `--motion-reveal: 140ms`（普通菜单/浮层显现）
  - `--motion-material: 180ms` / `--motion-material-easing: ease`（背景、边框、内缘阴影双向材质过渡）
  - `--motion-theme-material: 0ms`（平时 0ms，切换主题挂 `:root.theme-changing` 提速至 `320ms cubic-bezier(.4, 0, .2, 1)`）
  - `--motion-settle: 180ms` / `--motion-out: cubic-bezier(.16, 1, .3, 1)`（指数快出定型曲线）
- **局部材料与命令规则**：
  - **材料反馈**：写在 idle/base selector（hover/focus 仅写目标值），中途反转从当前值继续；保留各 owner 原有非材料时序（如 Node tabs 500ms、IR row lift 140ms、Playback transform 90ms）。
  - **普通瞬时命令与 DarkRoom**：`data-ui-action="momentary"` 采用 Browser 式稳定内凹（`inset 0 2px 3px`、本地 ink 12%，`180ms ease`），按下**无位移/缩放**（禁 Y+1 / scale .94 / scale .96）。DarkRoom 按钮/divider/Display summary 与 Instance 列表行 hover 均走 `180ms ease`。
  - **成熟文字 S/M 与 Ø**：Strip、Align、File Source、Merge、Router/Matrix、IR Solo 的背景与字色双向 `180ms ease`；`.on`/`aria-pressed` 与参数命令即时提交，不等待动画。
  - **直接拖调数字**：Align/Graph/LFO/IR/IR Distance/Remote 统一 `180ms ease` 背景与框阴影（详见 [numeric-fields.md](numeric-fields.md)）。
  - **启动防抖**：首帧绘制前 `body:not(.surface-ready) *` 强制 `transition: none !important; animation: none !important`（`host-surface.css:311-315`）。

---

## 2. 核心抽屉 / 轨 / 栏展开收缩物理详表

### 2.1 Plugin Line（`#libraryRail` / `#pluginBrowser`）张开与收缩动画详解

Plugin Line 在 **Graph 模式**与 **Strip 模式**下采用两套刻意分离的驱动引擎（**禁止互换**）：

1. **Graph 模式 — WAAPI 合成器独占三轨同步（`host-surface.html:9695-9785`）**：
   - **曲线与时长**：`500ms` · **`cubic-bezier(0.4, 0, 0.2, 1)`**（Standard Material 缓动：前 20% 迅速加速至峰值速率，后 60% 漫长丝滑减速落位），安全兜底定时器 `560ms`。
   - **三轨同 `startTime` 阶段**：
     1. **Phase 0（布局冻结）**：挂载 `body.sidebar-layout-motion` 与 `#libraryRail.library-motion-active`，一次性将 `#libraryRail` 锁为 `expandedWidth`、`.workspace` 锁为 `closedWorkspaceWidth`（`will-change: transform`），避免每帧触发布局重排与线缆重算。
     2. **Phase 1（500ms 合成器推进）**：
        - `.workspace`：`translate3d(currentWidth - expandedWidth, 0, 0) → translate3d(targetWidth - expandedWidth, 0, 0)`（完整画布含节点与连线整体平移）；
        - `#libraryRail`：`clipPath: inset(0, expandedWidth - currentWidth, 0, 0) → inset(0, expandedWidth - targetWidth, 0, 0)`（右侧裁切门帘同步收放）；
        - `#pluginBrowser`：`opacity: cur → 0`（收缩）或 `0 → 1`（展开）。
     3. **Phase 2（单任务 Commit + 窄轨显现）**：取消 WAAPI 效果、清理临时内联样式、写入 `.collapsed` / `.all-collapsed`、重建 `scheduleGraphWorldTransform(false)`；若是收缩态，紧接启动 **`revealCollapsedBrowserChrome`**（`host-surface.html:9642-9656`），以 **`500ms ease-out`** 将 40px 竖轨（竖排标签 + 折叠按钮 + 边线）整体 `opacity: 0 → 1` 淡入。
   - **中断行为与已知瑕疵**：半途点击通过 `effect.getComputedTiming().progress` 无缝续接位置，但目前 `duration` 硬编码 `500ms` 未按剩余行程比例缩短；且跨表面调用 `setBrowserCollapsed` 取消时未先置 `replaced=true`（见 [current-audit.md](current-audit.md)）。

2. **Strip 模式 — 单时钟 RAF 真实宽度驱动（`host-surface.html:9787-9874`）**：
   - **曲线与时长**：`500ms` · **三次 Smoothstep `eased = t²(3 - 2t)`**（两端导数为 0，对称 S 速率）。
   - **逐帧行为**：为保证 Routing 曲线推子与 S 型插孔屏幕坐标零漂移，不使用 FLIP，而是每帧写 `rail.style.width`（`currentWidth → 40px / expandedWidth`）与 `browser.style.opacity`，并同步调用 `rebuildRouteDiamond()` + `layoutRoutePorts()`；期间 `.sidebar-layout-motion` 隐藏 `#routeWires / #routeDragPreview`，结束后 `120ms ease-out` 淡回（`host-surface.css:6238-6240`）。

3. **Plugin Line 内部列表与 All Graphs 切换**：
   - 插件组手风琴 chevron/grid `500ms`（展开分摊 delay，折叠归零）；列表重排快照淡出/新列表淡入 `240ms cubic-bezier(.4, 0, .2, 1)` + 项横滑 `160ms cubic-bezier(0.16, 1, 0.3, 1)`（`host-surface.html:103-134`）。
   - All Graphs 左侧 `GRAPHS` 导览项：`220ms cubic-bezier(.22, 1, .36, 1)`，左激活竖条 `opacity 200ms / transform scaleY(0.35→1) 240ms cubic-bezier(.22, 1, .36, 1)`（`host-stacked-canvas.css:422-457`）。

### 2.2 Node Bar（`#nodeBrowser`）与 Quick Sidebar 协同动画

| 动效对象 | 驱动与曲线 | 时长 (ms) | 属性与阶段 | 中断与协同 | 源码位置 |
|---|---|---|---|---|---|
| **Node Bar 三态展开/收缩**（27px ↔ 218px ↔ 60% AoIP） | WAAPI 叠滑（`position: absolute; bottom: 0` 挂 `.node-drawer-motion`，不触发 `#graphStage` 逐帧 ResizeObserver）· **`cubic-bezier(.4, 0, .2, 1)`** | 基准 **`500`**；中断按剩余高度比例缩放 **`clamp(160, 500, round(500 × |ΔH| / fullSpan))`** | `#nodeBrowser` 锁 `--node-drawer-motion-height: maxH`，`translate3d(0, fromY→toY, 0)`；`.browser-body` `opacity: fromOp→0/1` | `getComputedStyle().transform` 采样 `matrix/matrix3d` Y 偏移无缝接力；派发 `chlora-drawer-motion` 驱动 Quick Sidebar 同步 `--qs-bottom-inset` / `--qs-bottom-motion-ms` | `host-surface.html:9418-9579`, `host-surface.css:6092-6120` |
| **Node Bar Tab 指示条 / 壳体 / 页面切换** | 指示条 `cubic-bezier(.4, 0, .2, 1)`；常规 Tab 壳与分类壳展开 `cubic-bezier(.16, 1, .3, 1)` / 收缩 `cubic-bezier(.4, 0, .2, 1)`；页面 WAAPI 进 `.4, 0, .2, 1` / 出 `ease-out` | 指示条 `320`（opacity `140`）；壳展开 `260` / 收缩 `240`；页面进 `320` / 出 `180` | `translate3d + scaleX`、`grid-template-columns: 1fr↔0fr`、`opacity` | `document.hidden` 挂 `.node-drawer-clock-suspended` 禁过渡；页面中断采样实时 `opacity` | `host-surface.css:1009-1020, 1111-1182`, `host-surface.html:29515-29575` |
| **Quick Sidebar 整体滑出/收回** | CSS Transition · **`cubic-bezier(.4, 0, .2, 1)`**（与 Plugin Line / Node Bar 1:1 同步） | 滑轨 `500`；脊箭头旋转 `500`；浮窗显 `500` / 隐 `320`；分段滑块 `500`；DarkRoom 淡出 `160ms ease` | `.qs-shell`: `translate3d(calc(var(--qs-drawer-w) + 9px), 0, 0) ↔ 0` + `bottom`；`.qs-drawer`: `opacity 0↔1`；箭头 `rotate(0↔180deg)` | **现行缺陷（P1）**：`host-quick-sidebar.css:177` 打开态覆写 `transition` 丢弃了 `bottom`，导致展开态下底部同步失效（见 [current-audit.md](current-audit.md)） | `host-quick-sidebar.css:74-85, 160-372, 527-571`, `host-quick-sidebar.js:10205-10254` |

---

## 3. 表面转场、All Graphs、AoIP、Strip 弹簧与 Graph 对象物理

| 域 / 场景 | 精确曲线 / 物理方程 | 时长 / 参数 | 源码 Owner |
|---|---|---|---|
| **DraftRoom ↔ DarkRoom 转场** | `cubic-bezier(.22, 1, .36, 1)`（Topbar 分段滑块 `500ms cubic-bezier(.4, 0, .2, 1)`） | 进入遮罩 `260ms`（按 `1 - startAlpha` 缩至 `≥110ms`）、工作区 `260ms`、舞台揭幕 `220ms`（300ms 清理）、退出遮罩 `240ms`（`≥120ms`）、Topbar 桥接 `260/240ms`、内嵌画布 `200ms` | `darkroom/repair/ui/host-file-repair.{js,css}`, `host-surface.css:298-309` |
| **All Graphs 堆叠带生命周期** | 入 `cubic-bezier(0.16, 1, 0.3, 1)`；退 `cubic-bezier(0.4, 0, 1, 1)`；折 `cubic-bezier(0.4, 0, 0.2, 1)`；AoIP 相机 `cubic-bezier(0.22, 1, 0.36, 1)`；重排 **指数衰减** `1 - exp(-dt / 65ms)`（`< 0.35px` 吸附）；Pan/Fit-All **三次缓出** `1 - (1-t)³` | Band 入 `240ms`（AoIP `220ms`, `dy=-8px`）；分割线入 `220ms`（`scaleX 0.96→1`）；Band 退 `160ms`（`dy=-6px`）+ 折叠 `260ms`；AoIP 切换总 `360ms`（退 `220` + 延 `40` + 入 `320`, `dy=10px`）；启动淡入 `220ms`；Pan `180ms`；Fit-All `300ms` | `draftroom/graph/ui/host-stacked-canvas.{js,css}` |
| **AoIP Topology FLIP 与 Sweep** | RAF 贝塞尔求解器（6 次牛顿 + 12 次二分）：FLIP `cubic-bezier(0.22, 1, 0.36, 1)`；入 `cubic-bezier(0.16, 1, 0.3, 1)`；退 `cubic-bezier(0.4, 0, 1, 1)` | FLIP `260ms`；节点入 `240ms`（`dy=6px, scale 0.975→1`）；连线入 `220ms`；退 `160ms`（`dy=-4px, scale→0.985`）；**阶梯 Stagger `18ms` 步进 / 上限 `90ms`**；流光周期 Clock `2400ms` / Streams `1800ms`（上限 24 条线） | `draftroom/graph/ui/host-aoip-topology.{js,css}` |
| **Nebula Speaker Angles 弹窗** | 毛玻璃遮罩 `rgba(52,42,37,.22)`/`blur(2px)`（暗色 `rgba(0,0,0,.58)`）；入 `cubic-bezier(.16, 1, .3, 1)`、出 `cubic-bezier(.4, 0, .2, 1)` | 进场 `260ms` / 离场 `200ms`（`animationend` + `240ms` 兜底）；`prefers-reduced-motion` 下退化为零动画 | `draftroom/analyzers/nebula/ui/host-nebula.{css,js}` |
| **Strip 选区 / Instance / 文件列表解析弹簧** | 精确时间积分解析弹簧 `exp(-ζω·dt)`（反转保留初速度 `v`，帧率无关） | 位置/尺寸/透明度：**临界阻尼 `ω = 30 rad/s, ζ = 1.0`**；入退缩放：**欠阻尼弹性 `ω = 32 rad/s, ζ = 0.72`**（初 `scale .94 / Y+2 / α0`） | `host-surface.html:10982-11002` |
| **Strip Insert 槽位与 Patch 孔** | 槽位入 `220ms` / 重排 `180ms` / 拖放提示 `180ms` `cubic-bezier(.16, 1, .3, 1)`；退 `180ms cubic-bezier(.4, 0, 1, 1)`；Patch 孔 `box-shadow 180ms / scale 100ms ease-out`（hover `1.05`, active `0.95`） | 见左 | `host-surface.{html,css}`, `draftroom/strip/ui/host-strip-patch.css:34, 50-51` |
| **Graph 节点 / 连线 / 阴影层** | 节点入 `230ms`（Comment `180ms`）`cubic-bezier(.16, 1, .3, 1)`（`scale .95→1`）；退 `150ms cubic-bezier(0.42, 0, 1, 1)`（`scale→.92`，无缝接管乐观删除）；Elevation 进 `140` / 出 `480ms`（Group `360/600ms`）`cubic-bezier(.2, .7, .2, 1)`；线缆重排指数 `τ = 75ms`（限速 `0.75 px/ms`, 惯性 `τ = 95ms`） | 见左；Router↔Matrix `240ms` smoothstep；Merge 分支 `300ms cubic-bezier(.42, 0, .58, 1)`；Align/Stack 高度 `τ = 60ms`；Align 浮窗开 `320` / 关 `280ms cubic-bezier(.22, .61, .36, 1)`（JS 清理 `300ms`） | `host-surface.html:38320-38490`, `host-dark-themes.css`, `host-channel.{css,js}` |
| **公共 Chrome / 菜单 / 墨幕** | Context/Submenu `140ms` / Brand & LFO `220ms` / Instance 开 `320` 关 `220ms` `cubic-bezier(.16, 1, .3, 1)`；Settings 开关 `500ms ease`；`.mode-group/.filter-row` 滑块 `500ms cubic-bezier(.4, 0, .2, 1)`；墨幕 `750ms .4, 0, .2, 1`；幕帘 `220/180/240ms .22, 1, .36, 1`；预设卡 `350ms .2, .7, .2, 1` | 见左 | `host-surface.{css,html}`, `host-theme.js` |
| **Matrix 开关方格 & Checkbox** | 真实时钟 `250ms` smoothstep `(now-start)/250`（无 4% kick / 无 20ms 钳制）；白内方块 `64%` 高（`scale .92→1`）；底板 opacity `130ms`（off `.13/.20/.28`, on `.48/.54/.62`）；hover marker `95ms .2,.7,.2,1` | 无活动动画停 rAF；`ChloraCheckboxUI.sync()` 仅同步绘制不发 change | `host-surface.{html,css}` |
| **Modifier / IR / Playback / Meris / 原生** | LFO 波形 `280ms` smoothstep；IR 窗 `320/280ms .22,.61,.36,1`；IR Distance 面板 `180/140ms .2,.7,.3,1`；Playback `280/160ms .16,1,.3,1`；Meris 弹窗入 `220ms .16,1,.3,1` / 关 `120ms ease`；原生 IR Browser `320/220ms` smoothstep + `ω30/32` 弹簧 | 推子直跟 rAF（无 CSS easing，native preview ≤24ms）；Meter 为测量 ballistics（`attack τ=12ms`, `release τ=280ms` EMA, Align LED `peak 80ms / clip 400ms / release τ=280ms`） | `host-lfo.{js,css}`, `host-ir-loader.css`, `host-ir-distance.css`, `host-file-playback.{js,css}`, `host-meris.css`, `HostIrBrowserMotion.h` |

---

## 4. 全仓 35 个 `@keyframes` 清单与特殊表面规范

- **Host Shell（15 个）**：`surface-menu-enter`, `brand-menu-enter`, `insert-drop-reveal`, `insert-chip-reveal`, `reference-in/out`, `reference-backdrop-in/out`, `setting-menu-in`, `graph-preset-load-sweep`, `graph-preset-node-ready`, `graph-notice-enter`（`host-surface.css`）；`browser-ctx-enter`（`host-browser.css`）；`cfbSubmenuReveal`（`host-file-browser.css`）；`qs-picker-menu-in`（`host-quick-sidebar.css`）。
- **DraftRoom（8 个）**：`stackedCanvasReveal`（`host-stacked-canvas.css`）；`stackCapsulePulse`（`host-stack.css`）；`ir-distance-scrim-in/out`, `ir-distance-panel-in/out`（`host-ir-distance.css`）；`nebula-view-enter/exit`（`host-nebula.css`）。
- **DarkRoom（4 个）**：`fg-export-scan`（`host-file-graph.css`）；`fgp-auto-reveal`（`host-file-playback.css`）；`fg-repair-preview-pulse`, `fg-repair-replace-confirm-in`（`host-file-repair.css`）。
- **Meris（7 个）**：`mic-refresh-spin`, `meris-backdrop-enter`, `meris-modal-enter`, `meris-step-enter`, `meris-popover-enter`, `meris-guide-card-enter`, `meris-guide-halo`（`meris/ui/host-meris.css`）。
- **`0ms` 瞬切表面**：实验性 SolidJS 壳 `host/web-shell/ui-app/`（`.theme-instant`）及宿主内嵌 VST3/独立工具瞬切表面采用 `0ms` 主题切变；常规宿主桌面端仍遵守 `320ms cubic-bezier(.4, 0, .2, 1)` 主题材料规范。

---

## 5. `prefers-reduced-motion`（68 处规则）与动效验收要点

1. **降级底线**：`host-surface.css:370-376` 提供全局 `* { animation: none !important; transition: none !important; scroll-behavior: auto !important; }`，各独立模块另设 67 处局部 `@media (prefers-reduced-motion: reduce)`；所有 JS WAAPI/RAF（`setGraphNodeDrawerMotion`, `animateGraphBrowser`, `setBrowserCollapsed`, `host-stacked-canvas.js`, `host-aoip-topology.js`, `host-file-repair.js`, `host-channel.js`）均显式检测 `matchMedia("(prefers-reduced-motion: reduce)")` 并走即时 settle 分支。**信号 ballistics（电平表、频谱平滑、波形走带）不受 reduced-motion 关闭。**
2. **中断与无障碍**：反向/快速重复从当前可见位置继续；退出 ghost 必须 `inert`、`pointer-events: none`、`aria-hidden="true"`；密集表头禁动态 `blur`；`will-change` 仅在动画期按需挂卸。
3. **事务与回归**：覆盖 press/drag/release/pending/ACK/settle 及延迟/拒绝/超时/context cancel；定位函数不得引入“归零→强测→恢复”同步布局瞬态；回归入口 `tests/host_material_feedback_motion_webkit_verify.mjs`、`draftroom/graph/tests/host_ui_motion_and_sidebar_verify.mjs`、`host_stacked_canvas_lifecycle_motion_verify.mjs`。
