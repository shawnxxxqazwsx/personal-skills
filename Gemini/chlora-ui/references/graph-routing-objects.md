# Graph 路由对象、线缆渲染与右键菜单规范

> 层级：L1 任务（冲突顺序见 [SKILL.md](../SKILL.md)）。用于连线、端口、Cable Pin、Snake/Merge/Fanout、Group/Comment 与 Router 附属对象；Router/Matrix 控件见 [design-recipes.md](design-recipes.md#recipe-router)，独立插件见 [cl-router.md](cl-router.md)。

![Merge / Snake / Fanout 路由对象](../assets/samples/draftroom-nodes/node-merge-snake-fanout.png)
![Group / Comment / Cable Pin 路由对象](../assets/samples/draftroom-nodes/node-group-comment-pin.png)

---

## 1. 三种位置契约与源码 Owner

**语义端点**（连谁）、**绘制锚点**（画到哪）、**DOM 命中区**（从哪操作）须分别沿真实 owner 维护，不得用可见圆心或 DOM 序号代替完整语义 tuple。下列核心函数位于 `host/web-shell/ui/host-surface.html` 私有作用域：

| 对象 / 任务 | 具名源码入口 / Selector | 必须保留的身份与状态 |
|---|---|---|
| **端口与连接捕获** | `graphNodePinItems`、`updateGraphPinElement`、`bindGraphPinActions`、`finishGraphPinDrag`、`hitGraphInputPin` (`host-surface.html:39592`)；`button.graph-pin[data-pin-kind/role/ch]` | 起终 node、role、channel、bundle、branch；held preview、合法/无效目标、取消与提交；吸合半径 `16 × √3` 世界像素 |
| **线绘制与选择** | `normalizeGraphWire`、`graphPortXY`、`graphLiveWirePath`、`graphWireRoutePointsWithPins`、`graphWireLifecycle`；`.graph-wire` / `.wire-under` / `.wire-over` | 核心线、背景线、hover hit 与选择分离；按完整语义 tuple 定位；双击 `.wire-over` 新增 Cable Pin (`host-surface.html:39579-39589`) |
| **Cable Pin 与拖动** | `createGraphCablePinIndex`、`graphCablePinsForWire`、`addGraphCablePinAtClient`、`selectGraphCablePin`；`begin/apply/cancel/finishGraphCablePinDrag`；`svg .graph-cable-pin` | `pinId`、所属 wire 完整 tuple、`order` 与 parent；Pin 即时跟手，线缆走自身收敛模型 |
| **Snake / Fanout / Merge** | `graphNodePinItems`、`graphNodeMetrics`、`graphSumVisibleBranches`；`.is-bundle` / `.is-fanout` / `.is-sum` | aggregate 端口非单通道；空态与已接线区分；Merge 显示 lane 与真实 bank 身份分离（如稀疏 `[0,2,1]` 中 spare 不重编号已占 bank） |
| **Group 附属 Fanout** | `graphGroupFanoutLayout`、`graphGroupFanoutForNode`、`graphGroupFanoutWorldCenter`、`refreshGraphGroupAttachedFanouts`；`.is-group-fanout` | group/member/附属 node 身份与边；`graphPortXY` 共中心逻辑锚，端口 hit 盒在两端为中间 grip 留空间（勿强行统一圆心） |
| **Router 附属 Snake** | `graphRouterAttachmentMarkup`、`refreshGraphRouterSidecars`、`graphPortSnakeOwner`；`.graph-router-sidecar-channels`、`[data-graph-snake-sidecars]` | 遵守 sidecar 与 hidden topology 合同；全通道 sidecar 右键路由至所属 Router/Align (`host-surface.html:20931-20936`) |

---

## 2. WebGPU 2D 线缆层与 Native GPU Canvas 渲染

- **WebGPU 2D Wire & Group Renderer**（`draftroom/graph/ui/chlora-gpu-wires.js:1-90`）：
  - 主后端共享 `ChloraAnalyzerHub` 单 `GPUDevice`（`order 10` = Group 圆角矩形实例 9 float；`order 20` = 世界空间增量 VBO 线缆/LFO/预览 11 float）；平移缩放仅更新 32B `CameraUniform`，零 CPU 重剖分与 VBO 上传。
  - 降级链：WebGPU → 视口锁定 WebGL2（9 float 顶点）→ Phase 0 SVG；同时维护 **`GRID_CELL = 128px`** 的 O(1) 均匀空间哈希网格 `hitTestWire()` 加速拖拽插线。
  - 线缆抗锯齿边缘 `aaFringePx = 1.05`，虚线周期 `12.0` 世界像素。
- **Native GPU Canvas**（`draftroom/gpu-canvas/include/chlora_graph_canvas/GraphSceneModel.h:683-702`, `NativeGraphCanvasRenderer.cpp:1223-1252`）：
  - 缩放区间 `[0.04, 4.0]`；贝塞尔细分随 LOD 自适应（Overview `<0.70`: 10 段；Standard `0.70–1.35`: 14 段；Detail `≥1.35`: 18 段）。

---

## 3. 路由对象右键菜单树（WebUI 与 Native GPU 现行对照）

![画布右键菜单](../assets/samples/draftroom-graph/canvas-context-menu.png)
![节点右键菜单](../assets/samples/draftroom-graph/node-context-menu.png)
![连线右键菜单](../assets/samples/draftroom-graph/wire-context-menu.png)
![Group 边框右键菜单](../assets/samples/draftroom-graph/group-context-menu.png)
![Router 紧凑单卡与 Matrix 缩略卡对比](../assets/samples/draftroom-nodes/node-router-compact-card.png)

| 对象 | WebUI 现行菜单（`host-surface.html`） | Native GPU `NSMenu`（`NativeGraphContextMenu.mm` / `NativeGraphCanvasInteraction.cpp:4049-4231`） |
|---|---|---|
| **Canvas 空白** | 预设/快捷创建流（Add Palette / Node Bar） | `Add Node ▸`（19 种分 5 组：Routing / Modifiers & Meris / Analyzers / I/O & Sources / Comment）· `Paste (⌘V)` · `Select All (⌘A)` · `Fit View (0)` · `Undo (⌘Z)` · `Redo (⇧⌘Z)` |
| **Node 单节点** | `showGraphNodeMenu`（`20926-21479`）：按节点类型分化（Merge `Infer Branch/Output`、Router `Show Snake ports` + `Infer In/Out`、Align `Channels` + `All in/out as Snake` + `Bypass`、IR Loader `Load WAV/Bank` + `Edit Mapping/IR`、Stack `Open/Load/Unload`、Device I/O `Channels/Meter/Labels`、插件 `Open editor/Channels`）+ `Save as Preset…` + `graphNodeActionItems`（`Duplicate` / `Remove from chain` / `Remove from group` / `Remove node`） | `Open Editor` · `Rename Node…` · `Color ▸`（`Reset Default` + 10 Approved B 色块）· `Bypass` · `Mute` · `Solo` · `Expand / Collapse` · `Reverse Router (⇧R)` · `Wrap in Snake (S)` · `Group Selection (⇧G)` · `Remove from Group` · `Duplicate (⌘D)` · `Copy (⌘C)` · `Save as Preset…` · `Delete Node (⌫)` |
| **Wire 连线** | `39541-39578`：`Curved routing` · `Straight routing` · `Drag dead zone: <N> px… ▸`（`Off / 16 / 32 / 64 px`）；双击加 Cable Pin | `Add Cable Pin Here` · `Route Style ▸`（`Auto / Curved / Straight`）· `Insert Merge (M)` · `Insert Router (R)` · `Insert Align (A)` · `Disconnect Wire (⌫)` |
| **Cable Pin** | 仅选区/拖拽/退格删除（无独立右键菜单） | `Remove Cable Pin (⌫)` · `Disconnect Wire` |
| **Group 边框** | `24172-24338`：`Save as Preset…` · `Delete Group & Contents` · `Ungroup` · `Remove from chain` · `Add input Fanout` · `Add output Fanout`（DarkRoom 仅 `Render Group`） | `Rename Group…` · `Collapse/Expand Group` · `Add Input/Output Border Fanout` · `Detach from Chain` · `Ungroup` · `Duplicate` · `Copy` · `Save Group as Preset…` · `Delete Group (⌫)` |
| **Comment** | 双击内联编辑，无独立右键菜单 | `Edit Comment…` · `Duplicate (⌘D)` · `Copy (⌘C)` · `Delete Comment (⌫)` |

> **现行源码差异提示**：WebUI 与 Native GPU 菜单存在明显能力不对等（如 WebUI 连线菜单缺 `Auto`/加 Pin/插节点/断线，Native GPU 缺节点专属操作），详录于 [current-audit.md](current-audit.md)。

---

## 4. 运动、事务与持久化验证

- 线缆选中、Pin 跟随、路径趋近（`τ = 75ms`，限速 `0.75 px/ms`）与节点出入场沿 [motion.md](motion.md) 各自继承，不改 `180ms` 材料动画；取消须撤回手势并清理捕获/preview。
- 用真实指针事件核对命中与坐标，禁 forced click 或扩 hitbox 凑绿；保存/恢复须满足 Chlora Graph 持久化合同（含逆序/乱序记录恢复与完整端点/branch/Pin 比对，以及真实退出重启验证）。
