# 节点家族总规范、公共控件语义与组件边界

> 层级：L2 规则（冲突顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。相似功能允许存在有结构理由的场景变体（如 Strip/Graph 插件栏模型、不同体量窗口时长、不同 gain taper、不同 selection 形态），仅同角色同状态差异进入一致性审查。全量逐控件细则见 L3 图录 [catalog-draftroom-nodes.md](catalog-draftroom-nodes.md)。

---

## 1. 内置与宿主节点家族规范

| 对象 | 结构、精确选择器与最小几何 (`minSize`) | JS / CSS Owner 与边界约束 |
|---|---|---|
| **Snake** (`.is-bundle`) | `76×68`（title 28 + body 40），`1 in / 1 out` aggregate jack；`[data-graph-bundle-mode]` / `[data-graph-bundle-lanes]` | `host-surface.html:19692, 41217` (`AdvancedBundleProcessor.h`)；只表达打包/解包，不随通道数拉高 |
| **附着 Snake** (`routerAttached`) | 展开侧挂宽 `132`（`.graph-router-sidecar-channels`）；`compact` 最小 `16×16`，每 lane `+8px` | `host-surface.html:19475, 41131`；完整覆盖时只绘单 external socket，不画折叠 scalar comb |
| **Merge** (`.is-sum`) | `minW: 340`、`minH: 36 + 44 * sumInputs + 8`；`[data-graph-sum-expand]`、`[data-graph-sum-gain]`、`S/M/Ø`（`.graph-sum-branch-controls`） | `host-surface.html:19600, 41249` (`AdvancedSumProcessor.h`)；occupied banks + 1 spare；分支序忠实于拓扑而非记录序 |
| **Fanout / Split** (`.is-fanout`) | 独立 `76×68`；Group/Stack 边界 `groupFanout` 为 **`18×18`**（`.graph-group-fanout-interface` 18×10 socket + 10px drag rim） | `host-surface.html:19579, 41129, 41255`；由多条出线表达分发，不堆叠多个同向端口；Stack 边界继承 Stack 身份色 |
| **Router / Matrix** (`.is-router`) | Router 态宽 `≥190`、高随可见端口或 compact（`[data-router-ch-role="in\|out"]`）；Matrix 态用 `[data-router-crosspoint]` canvas（pitch 22/14/10/7）；浮窗 `.graph-router-matrix` min `620×280`（Matrix `380×280`） | `host-surface.html:19555, 40249, 41259` (`AdvancedRouterProcessor.h`)；左入/下出；`[data-graph-router-expand]` 挂载到 `#graphRouterWindows` |
| **Align** (`.is-channel`) | 卡片固定 **`270px` 宽**：Full Snake 态 `96px`（header `36` + overall `60`），Scalar 态 `max(96, 36 + 16*rows + 16)`；浮窗 `.align-editor-window` 默认 `420px` 宽（min `356×180`, 行高 `36`） | `window.ChloraChannelUI` (`draftroom/strip/ui/host-channel.js`, `.css`, `AdvancedChannelProcessor.h`)；整体 `[data-channel-overall]` 与逐通道 `setGraphChannelControl` 分离，表头 `[data-align-format-trigger]` 菜单 |
| **Stack v2** (`.is-stack`) | 固定宽 **`228px`**（`[data-stack-ch-input]` `1..128`、`[data-graph-snake-wrap]`、`[data-stack-expand]`、`[data-stack-mounted-list]`）；浮窗 `.stack-editor`（Inserts 网格 + Mixer 推子/GR/Armada 编组） | `window.ChloraStackUI` (`draftroom/nodes/ui/host-stack.js`, `.css`, `AdvancedStackProcessor.h`)；**成熟参考基准**；浮窗可虚拟化（`>512 cells`） |
| **Chloe Input** (`.is-chloe-input`) | 最小宽 `max(166, 116 + cols*16)`、高 `>=400`（单/双 bank 最高 128 ch）；`.chloe-input-instance-btn` + 垂直 meters + GAIN | `window.ChloraChloeInputUI` (`audio-bridge/chloe-host/ui/host-chloe-input.js`)；**成熟参考基准**；与普通插件卡参数区隔离 |
| **Jelly / Nebula** (`.is-nebula`) | `min 400×280`（1..16 ch）；顶栏 `[data-nebula-links]`、`[data-nebula-phase-mode]`、`[data-nebula-expand]`（内联 5 切片 `Detail` 视图）；底栏 `[data-nebula-bp-track]`（20Hz–22.05kHz）+ `440px` Angles & `480px` Ramp 弹窗 | `window.ChloraNebulaUI` (`draftroom/analyzers/nebula/ui/host-nebula.js`)；**专用受限 Analyzer 表面**；`1.5px` 焦点框；无 `.nebula-editor` 主浮窗 |
| **Level Meter** (`.is-level-meter`) | `minW: max(480, 268+min(16,ch)*28)`, `minH: 111+ceil(ch/16)*260`；`[data-level-mode]`、`[data-level-target-level-*]`、`.level-meter-tolerance-line`、`[data-level-target]`/`[data-level-format]`、`.level-meter-bandpass-badge` | `window.ChloraLevelMeterUI` (`draftroom/analyzers/level-meter/ui/host-level-meter.js`)；**专用受限 Analyzer 表面**；`>16ch` 禁用 Canvas2D `shadowBlur`；另导出 `createEmbeddedMeter` |
| **Spectrogram / LFE Spectrum** | `min 280×240`；单画布 `[data-spectrogram-canvas]`；`[data-spectrogram-threshold*]`/`[data-spectrogram-tolerance*]`/`LF`/`LPF`/`Pink-White`；展开 `.spectrogram-editor` 默认 `960×408`（min `320×240`） | `window.ChloraSpectrogramUI` (`draftroom/analyzers/spectrogram/ui/host-spectrogram.js`)；**专用受限 Analyzer 表面**；`Unavailable` 统计读数用 `--spectrogram-dim` 半透明态 |
| **Pin** (`.graph-cable-pin`) | `g.graph-wire` 上的 SVG `r=5` 锚点（坐标 `/3`） | `host-surface.html:35580, 39455`；rest cream + wine 边；非普通 node 存储；`Shift+Click`/`dblclick` 线添点，`Alt+Click` 删 |
| **LFO** (`.is-lfo`) | 固定 **`480×306`**，零音频端口；四边 `[data-lfo-output]`；SVG/Canvas 波形 + 最多 32 自定义控制点；`[data-lfo-wave]`、`[data-lfo-tempo="sync\|free"]`（21 分频）、`rateHz`/`phase`/`smoothMs` | `window.ChloraLfoUI` (`draftroom/nodes/ui/host-lfo.js`, `AdvancedLfoProcessor.h`)；disabled 态用语义删除线，不复用通用静音模板 |
| **IR Loader** (`.is-ir-loader`) | 卡片 `min 400×280`（`[data-ir-load]`/`[data-ir-load-group]`/5 参 `[data-ir-field]`/`[data-ir-routing-open]`/`[data-ir-distance-open]`/`[data-ir-expand]`）；波形窗 `.ir-editor` 默认 `1800×1240`（`640×440..2200×1440`）；Import `#chloraFileBrowser[data-view="ir-import"]` 默认 `960×600`；Distance 固定 `840px` 宽（SVG 300px） | `window.ChloraIrLoaderUI` & `ChloraIrDistanceUI` (`draftroom/ir-loader/ui/*`)；内部路由复用同一 `ChloraRouterAdvancedView`；Distance 仅 Bank 模式开放 |
| **File Source / Monitor / Playback / Mic / Meris** | File Source `minW: sourcePlan.minWidth`；Monitor Bus `min 500×562`；Playback `440×260/286`（详情窗 `960×400`）；Mic `324×248`；Meris `424×318`（DeNoise/Fade 暂不纳入参考基线） | 各由 `ChloraFileGraphUI`、`ChloraFileMonitorUI`、`ChloraMicInputUI`、`ChloraMerisUI` 拥有；Group/Comment/Exposed Params/附着端口不得被框选误组 |
| **Nebula Speaker Angles** (`.nebula-angles-overlay`) | `540px` 宽 `16px` 圆角暖纸/暗色卡片（`20px 22px` 内边距），毛玻璃遮罩 `rgba(52,42,37,.22)`/`blur(2px)`（暗色 `rgba(0,0,0,.58)`），`16px var(--font-title)` 酒红标题，`76×28px` 无边框 hover 阴影数值框（`Reset layout` + `Cancel` + `Apply angles`） | `ChloraNebulaUI` (`host-nebula.css/.js`)，对齐 `CL 3D Panner` `#objectLayoutDialog`；保留 `speakerAngles` 协议、`Escape`/遮罩关闭与 `reduced-motion` |

> **关键防错契约（`showGraphNodeMenu` 与 `bindGraphNodeActions`）**：内置非插件节点（包括 Analyzer 家族与 Node Playback）没有原生独立插件编辑器。在 `host-surface.html:21221` 构造右键菜单与 `host-surface.html:47601` 处理 `dblclick` 时，**必须显式屏蔽 `emit("openEditor")`**，防止向 `ChloraGraphCommands.h:3104` 派发必然报错的无效调用（当前遗漏见 [current-audit.md](current-audit.md)）。

![Plug-in 包装卡片](../assets/samples/draftroom-nodes/node-plugin-wrapper.png)

---

## 2. Router / Matrix 落点、选中、标签与 Stage Portal

- **落点与选中**：Node 栏拖入时节点左上角对齐鼠标 world 坐标（参与 camera pan、Graph zoom、UI zoom），保留有限带符号坐标。折叠背景与 Matrix 预览空白继承普通节点选中/拖动及 `Shift`/`Meta` 增减选中；模式/展开按钮与有效单元格点击仅选中所属卡片而不拖动节点，连续操作不反向取消选中。预览 canvas 仅放行左键空白路径，截住中键防平移卡死。Owner：`graphAddDropEngineXY`、`selectGraphRouterControlOwner`、`bindGraphRouterCrosspoints`、`bindGraphNodeActions`、`PluginHostEngine.h::addRouterNodeLocked`。
- **标签与按住刷选**：Graph 端口与附着 Snake 范围仅用数字（`1-2`、`1-16`），展开 Router 行用 `Channel 1/2`。Matrix 左侧输入 S/M、下方输出 S/M/Ø 支持按住刷选（首格定态、跨行补齐、重入不反转、`Ø` 仅单路）；底部状态行固定 37px 单行 `ellipsis`。
- **Stage Portal**：主浮动窗挂在 `#graphStage` 内、`#graphWorld` 外的 `#graphRouterWindows`（`z-index: 90`，不受相机变换，仍受 UI zoom 夹紧），通过 `graphRouterPanel` / `graphRouterPanelOwner` 解析归属（禁 `closest('.graph-node')`）；关闭即 `inert` + 隐藏并复用；节点销毁或 lifetime 变化走 `graphRouterDisposeWindow`。

---

## 3. 功能预览图标 (`preview07`)

统一 **`148×88`** 逻辑卡（title 28 + body 60，drawer scale `.7`），为抽象功能图解而非面板缩略图。普通 SVG `48×48`（绘 46×46），LFO/IR `72×48`（绘 68×46）。三层语法：结构线 `currentColor` stroke 1.8 round；次级结构 opacity `.42`、wash fill `.12`、少量 solid 信号点；活动路径单部位独立 accent stroke 3.1（IR 3.6）+ 同底色 clearance stroke 6.1（IR 6.6）。SVG 为 decorative、不截 pointer、不加 tab stop。

| 类型 | 功能语义 | Light accent | Dark accent |
|---|---|---|---|
| File Source / Chloe Input | 发出点与传播弧 | `#a1d9ff` | 同 |
| Snake | 束内独立弯曲 lanes | `#aea3ff` | `#aca3ff` |
| Merge | 左到右汇聚 + 单路输出 | `#9de663` | `#c0de3e` |
| Fanout | 左到右分发至三端点 | `#ff939c` | `#ff8dbe` |
| Monitor Bus | 汇入中心 | `#ffbf81` | 同 |
| Router | 3×3 crosspoint 三选通格 | `#4fbcff` | `#65b8ff` |
| Align | 两对应瞬态峰对齐 | `#f3abee` | `#f6aae9` |
| Stack | 叠层模块前沿 | `#fc9400` | 同 |
| Pin | 曲线固定锚点环 | `#70c1bf` | 同 |
| LFO | 双相位正弦与周期强调 | `#2a8f00` | `#62c24c` |
| IR | 首脉冲峰与衰减轮廓 | `#008a8b` | `#4cbbbb` |

来源：`host/web-shell/ui/host-surface.{html,css}`、冻结基准 `tests/fixtures/host_node_preview_v7.json`。preview accent 与 node fill 分别冻结，不互推。

---

## 4. Ports 与线缆几何

Scalar pin `12×12` 圆、Bundle `18×10` (`r=3`)、Sidechain 方角 (`r=2`)；输出透明 hit disk `55.4256px`。色阶（源自 `--graph-node-accent`）：deep `82%`、mid `58%`、soft `24%`、pale `14%`、halo `34%`。Scalar wire under/top `4.5/2.25`（selected `5.5/2.6` opacity `.95`）；Bundle `10/6`（selected `12/7`）；preview dashed `5/4`。线从 jack 中心连续到 jack 中心，fan-in/out 在离开一 jack 半径内可分辨；curve/straight/orthogonal 保留完整端点与 Pin 语义。

---

## 5. 按钮、开关、参数与关闭/Transport 契约

- **瞬时命令与 S/M**：普通瞬时命令标记 `data-ui-action="momentary"`，采用双向 `180ms` bg/box-shadow 内凹，禁止 `scale(.96)`。必须排除带状态语义控件（`aria-pressed/checked/selected`、radio/switch/tab/slider、S/M/Ø、拖调数字、波形/loop handles、resize、Play/Pause toggle）。Snake 切换统一用 `.graph-snake-wrap-icon` SVG mask（`16×16`、`aria-pressed="false"` 旋 `180° 180ms`；HTML `≋` 仅作隐藏 fallback）。
- **Matrix 开关方格（`ChloraCheckboxUI`）**：Host 全部真实 `input[type=checkbox]`（含 `role=switch`）共用 Matrix 背景 cell + 白色内方块，按真实经过时间 `250ms smoothstep` 动画（见 [motion.md](motion.md)）；`checked` 为唯一值源，程序赋 `.checked` 后须调 `ChloraCheckboxUI.sync()`。
- **直接拖调数字与校验**：统一采用 Align/Graph 材料（hover 7% + `0 2px 7px` 16% 阴影，focus 12% 3px 圆角，`180ms ease`）；非法键入恢复完整原值且不 commit（详见 [numeric-fields.md](numeric-fields.md)、[numeric-validation.md](numeric-validation.md)）。

| 参数 / 手势 | 现行契约（勿强行合并场景差异） |
|---|---|
| Strip 输出 / Stack gain | `-100…+12 dB`（`<= -99.5` 显示 `−∞`）；unity `.716`、`-60` 在 `.08`、`-18` 在 `.5`（Stack 须同步修复键盘/ARIA `-60` 截断） |
| Strip input trim | `-30…+30 dB` 线性 |
| Mixer fader | 相对拖拽（3px 阈值）、rAF 显示、native preview `<=24ms`、释放 flush 后 commit、双击 unity；连续拖拽 `Escape` 取消回滚 |
| Inline editor | 点击进入透明 input，下帧 `focus+select`；`Enter`/blur 仅合法且变更时 commit，`Escape`/非法还原 |
| Merge gain | 垂直 `.25 dB/px`（Shift `.05`），计 UI/Graph zoom；preview `<=24ms`；双击 0；方向键 `.5/.1`、`Page ±3`；拖拽 `Escape` 回滚 |
| Align | gain `-100…12 dB` / delay `0…500 ms`；垂直 `clientY` `.1 dB/px` 或 `.1 ms/px`（Shift `.01`，3px 阈值）；方向键 `.5/.1 dB` / `.1/.01 ms` |
| File Source gain | `-100…12 dB`，pointer 绝对位置 preview，up commit / cancel 回滚，方向键 `1/.1`，loading 禁用 |

- **关闭符号与默认完整视图**：编辑窗关闭统一 SVG（`20×20`、`viewBox="0 0 24 24"`、`M5 5l14 14M19 5L5 19"`、`currentColor`、stroke 1.8 round、类 `.chlora-window-close`），不套用于 clear-loop / 删除 slot。编辑器（IR / Source Playback / Full Playback / DarkRoom fresh-open / Preset）新开默认完整视图且无 Fit 按钮，同窗回读/resize 保留手动 zoom。
- **顶栏项目入口与 Transport**：`#instanceToggle` 恒定 `inset 0 -2px 0 var(--wine)`。File Source Playback / Full Playback / DarkRoom 回到起点统一 `14×14` SVG（`viewBox="0 0 16 16"`、`M4 3v10m8-9L6 8l6 4z"`）；播放/暂停统一 SVG 图标。
