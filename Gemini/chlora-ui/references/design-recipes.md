# 从任务到实施的八类配方

> 层级：L1 任务（冲突权威顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。精确常数与样式链接至 L2/L3，不重复抄写。跨家族改动按下方继承表留存依据：

| 任务 / 角色 | CU 规则与具名实例 | 实际 owner / API / selector | 状态、颜色与 motion | 最小验证与未测层 |
|---|---|---|---|---|
| 受影响项 | 选 `CU-*` 与成熟实例 | 源码路径及函数/selector（复用或扩展） | 仅列适用项；N/A 写原因 | 专项与真实事件；分层报告 |

---

<a id="recipe-node"></a>
## 1. 新节点卡或节点内新功能
- **选身份与规则**：优先扩展已有身份；新身份须列功能差异、库分类、批准色（Approved B / OKLCH 映射）与功能抽象预览。读 [CU-NODE](design-navigation.md#cu-node)、[CU-COLOR](design-navigation.md#cu-color)、[CU-ICON](design-navigation.md#cu-icon)。按内容选几何（`Align` 270×96 / `Router` 190px+ / `Stack v2` 228px / `File Source` / `Chloe Input` 16px 窄轨），不套 Device I/O 或 Analyzer 专用受限样式。
- **实施与验证**：列 renderer（`host-surface.html` 或模块 JS）、CSS、后置主题覆盖（需补全 `Paper`/`Graphite`/`Slate`/`Carbon` 避免 `DRN-06` 漏色）与 `ChloraChannelUI`/`ChloraStackUI` 生命周期。非插件节点必须显式豁免右键 `"Open editor"` 与背景双击 `openEditor`（防 `DRN-01`/`DRN-02`）。核对多通道、长名、Snake 附着、min/default 窗、zoom 与持久化拓扑。**反例**：用营销卡片替代拓扑、加大外壳掩盖裁切、Dark 模式用边框色覆盖节点标题色（如 `MRS-01`）。

<a id="recipe-boolean"></a>
## 2. 普通按钮、Boolean 或 Checkbox
- **按语义分支**：一次性命令走 [CU-ACTION](design-navigation.md#cu-action)（正向标记 `data-ui-action="momentary"`，`180ms` 内凹无位移）；真实 Checkbox 走 [CU-SWITCH](design-navigation.md#cu-switch)（native input/label + `ChloraCheckboxUI.sync()`，250ms 墙钟 smoothstep）；S/M/Ø、radio、模式开关、Play/Pause、Matrix 选通各保原角色。
- **状态与验证**：区分 idle/hover/pressed/focus/on-off/disabled/pending；分清“选项选择态”与“立即触发命令态”（防 `UIA-01` Step 5 目标按钮误直接部署）。验证真实 pointer/Space/Enter/label 点击、键盘焦点环可见性（选中底色不得吞没内阴影，防 `MRS-03`/`MRS-04`）、programmatic readback、disabled、反向与 reduced motion。

<a id="recipe-number"></a>
## 3. 数字拖调、推子或只点击输入
- **分能力**：拖调数字继承 Align/Graph 材料（7%/12%/16% + 居中，或实验 `ui-app` `NumericField.tsx` 事务组件）；只点击输入不新增 scrub（Strip 锁死 `STRIP-EDIT-EXCEPTION-01`）；推子保原 taper 与直跟手，键盘 `Arrow`/`End`/`aria-valuemin` 与鼠标范围严格一致（防 `DRN-03` `-60` vs `-100 dB` 截断）。读 [CU-NUMBER](design-navigation.md#cu-number)、[numeric-fields.md](numeric-fields.md)、[numeric-validation.md](numeric-validation.md)。
- **事务与回读**：入口捕获完整原值（非显示文本）；非法 Enter/change/blur 恢复原值并清 preview；Escape 与迟到 ACK 沿 owner。若同 context 回读结束旧事务但保留 focus，下次编辑须从当前完整参数建新 entry，旧 blur/ACK 禁写新身份。拖调光标不得被全局 `:root * { cursor: default !important }` 盲目压制（见 `UIA-02`）。
- **验证**：原值 0/非零、非法串、typed 越界拒绝 vs drag clamp、Shift 精细步长、双击复位、Escape/失焦、长值 `scrollLeft`、静态框真负号 `U+2212`。

<a id="recipe-preview"></a>
## 4. 抽象功能 Preview 或操作图标
- **先写功能句**：描述汇聚/分发/选通/对齐/时变关系，再按 [CU-ICON](design-navigation.md#cu-icon) 与 [components.md](components.md) preview07 三层语法绘制（不从 Device/Analyzer 反推）。
- **落点与验证**：节点库 SVG 设为 decorative（不截 pointer/Tab）；accent 与 node fill 分别查冻结基准 `tests/fixtures/host_node_preview_v7.json`（注意 Dark 模式区分，防 `MRS-02` 硬编码浅蓝 `#a1d9ff`）。所有操作按钮/关闭/transport/粉噪开关统一使用矢量 SVG（禁 Unicode 字符 `"■"`/`"▶"`/`"×"`，防 `MRS-07` 与 `LIBANA-SRC-01`）。

<a id="recipe-window"></a>
## 5. 小型专用参数窗、大波形窗与文件选择器
读 [CU-WINDOW](design-navigation.md#cu-window)，按内容与坐标空间选型：

| 内容 / 位置 | 合适 Owner | 避免的误用 |
|---|---|---|
| 节点内少量参数 | 本节点 layout/envelope（Align 优先内联） | 仅因“expanded”套 IR 大窗 |
| Graph 路由浮窗 | Router Stage portal（`#graphRouterWindows`） | 挂缩放节点下再用 inverse scale |
| 小型专用参数窗 | Screen-fixed 浮层（如 `ChloraIrDistanceUI` `840px`、`ChloraNebulaUI` `540px`、`ChloraAlign` `420px`） | 混用 `role="region"` 替代 `role="dialog"` |
| 多行 IR / Playback 大窗 | `ChloraIrLoaderUI.openEditor` / `ChloraSourcePlaybackUI.open`（`1800×1240` 默认，`z-index` 不被同级工作区遮挡） | 误选 legacy `ChloraFilePlaybackUI` 或忽视 `z-index` 层级（`DKR-04`） |
| Chlora 自有文件浏览器 | [native-file-pickers.md](native-file-pickers.md)（`HostFileBrowserBackend.h` + `#chloraFileBrowser` `<dialog>`） | 引用已删 JUCE 类（`HostIrFileChooser*`）或调用 `confirm()` |

- **实施与验证**：列父级、坐标空间、viewport clamp、close/dispose、`inert` 隔离与焦点归还（close 按钮 `.mw-close` 必须有 `:focus-visible`，防 `MRS-05`）。新开默认完整范围，回读/resize 保留手动缩放。

<a id="recipe-router"></a>
## 6. Graph Router/Matrix 与独立 CLR Router
- **Chlora Graph Router/Matrix**：读 [components.md](components.md)、[motion.md](motion.md)、[CU-ACTION](design-navigation.md#cu-action)、[CU-SWITCH](design-navigation.md#cu-switch)、[CU-WINDOW](design-navigation.md#cu-window)。Owner：`host/web-shell/ui/host-surface.html` 的 `graphRouterMountWindow`、`graphRouterPanel`/`Owner`、`graphRouterDisposeWindow`、`graphRouterCrosspointPaint`。主 Graph 走 Stage portal，IR adapter 保自身 inline/bounds（禁 `closest('.graph-node')`）。route ACK 改 topology token、flags ACK 不改；注意消除同文件暗色重复覆盖（`HST-03`）与补充 `ui-app` `onRouterToggleChannelFlag` 乐观更新（`UIA-04`）。
- **独立 CLR Router**：`cl-utilities` 插件，原生窗由 `McRouterEditor` 拥有，完整契约见 [cl-router.md](cl-router.md)（五层 CSS、`0ms` 外观瞬切、不同推子律、S/M 刷选）。不与 Graph Matrix 混作同一 owner。

<a id="recipe-module-panel"></a>
## 7. 新增模块或独立工作区面板
当新增独立产品域、侧边栏抽屉或大型向导弹窗（参照 Quick Sidebar、DarkRoom、Meris、AoIP Topology 或 `ui-app` 面板）时按此步骤落地：
1. **目录与构建注册**：遵循仓库模块化层级，在自有域下建 `<sub-feature>/ui/`（禁重建平铺 `apps/`），将目录注册进 `cmake/ChloraModulePaths.cmake`（`CHLORA_HOST_UI_DIRS`）与 `host/web-shell/HostWebChrome.h` 资源表及 `host-surface.html` 加载列表，详查 [backend-frontend-architecture.md](backend-frontend-architecture.md) 与 [source-map.md](source-map.md)。
2. **宏观比例与壳体定位**：查 [workspace-layouts.md](workspace-layouts.md) 确定占用层（Topbar 下工作区、右侧悬浮书脊抽屉、`#nodeBrowser` 底部抽屉或独立 `backdrop` 模态窗），严守缩放事件监听（`chlora-render-scale-change`）与窄屏防碰撞（规避 `DKR-01` Quick Sidebar 与折行 Chrome 重叠）。
3. **色域决策与双语规范**：决定归属常规 4 主题还是独立隔离色域（如 DarkRoom `#181a1d`、Meris OKLCH `165°`）；若含中文 UI 必须复用三层中文字体栈并强制禁假斜体（`font-synthesis: style; font-style: normal`）。
4. **前后端 IPC 与同步**：遵循事件驱动零轮询与单次消费事务；若需在 `ui-app/`（SolidJS）同步支持，按 `bridge/schema.ts` 扩展强类型 `HostCommand` / `HostEvent` 并同步更新 `hostBridge.ts` 离线 mock。
5. **Motion 与降级**：定义显式属性过渡（禁 `transition: all`），并将全部动画与过渡选择器纳入 `@media (prefers-reduced-motion: reduce)`（规避 `MRS-08`）。

<a id="recipe-button-menu"></a>
## 8. 新增按钮与次级菜单 / 弹层
当为现有表面增加工具栏按钮、节点操作键、右键上下文菜单或二级 Popover 时，须同时满足交互语义、WebView 护栏与双渲染后端一致：
1. **按钮外观与交互**：
   - 命令按钮加 `data-ui-action="momentary"`，图标优先矢量 SVG + `pointer-events: none`；禁止使用 `cursor: pointer`（桌面 WebView 保持全局 `cursor: default`，规避 `MRS-06`）。
   - 为每个可聚焦元素（含自定义 `tabindex="0"` 行内编辑标签，如 `MRS-05`）配置所属域的 `:focus-visible` 轨道（成熟内缘 / 数值 12% 底色 / Analyzer `1.5px` / DarkRoom `1.5px outline`），严禁整面板内混用轨道（规避 `UIA-03`）。
2. **上下文右键菜单（`ctx-menu` / `ctx-submenu`）与品牌/功能 Popover**：
   - **定位与动画红线**：普通 `.ctx-menu` / `.ctx-submenu` 仅使用 **`140ms cubic-bezier(.16,1,.3,1)` 纯 `opacity` 淡入**，**严禁对菜单容器附加 `transform`**（否则 `position: fixed` 子菜单坐标基准会偏移！）；Brand 菜单独立使用 `220ms` `Y−4→0`；视口夹紧统一使用带安全兜底的 `var(--chlora-ui-vw, 100vw)` / `var(--chlora-ui-vh, 100vh)`（规避 `host-device-io.css` 无回退漏洞）。
   - **键盘与焦点闭合**：支持 `Shift+F10`/`ContextMenu` 唤起、`ArrowUp/Down/Right/Left`、`Esc` 关闭并立即归还焦点至触发元素（同时支持点击外部与 `window.blur` 自动关闭）。
3. **WebUI ↔ Native GPU Canvas 对等核查**：
   - 若菜单挂载于 DraftRoom 节点、连线、Group、Comment 或画布空白，必须同步检查 `host/web-shell/ui/host-surface.html` 构建器与 `draftroom/gpu-canvas/src/NativeGraphCanvasInteraction.cpp` / `NativeGraphContextMenu.mm`（避免继续扩大 `DRS-05` 能力断层）。
4. **验证样本对照**：完成后以离线样本比对视觉与交互态（如 `../assets/samples/draftroom-graph/canvas-context-menu.png`、`node-context-menu.png`、`wire-context-menu.png`、`../assets/samples/meris/meris-advanced-popover.png`）。
