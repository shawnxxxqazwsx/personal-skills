# DarkRoom 完整规范与交互图录（`darkroom/`）

> 层级：L3 模块图录（现行源码事实，不覆盖 L1/L2 已批准通用规则）。**按所有者当前指示，DeNoise 与 Fade In / Fade Out 界面暂不纳入当前 Chlora UI 参考基线。** 所有尺寸、色值、时序、selector 与菜单项均溯源现行 `darkroom/` 及 `host/web-shell/` 源码。

![DarkRoom 工作区宏观总览](../assets/samples/darkroom/darkroom-overview.png)

---

## 1. 后端子模块映射与通信协议

### 1.1 七大后端子模块职责

| 子模块 | 核心头文件/源码 | 职责边界 |
| :--- | :--- | :--- |
| **`darkroom/workspace/`** | `FileGraphProjects.h`, `FileGraphWorkspace.h`, `FileGraphStorage.h`, `FileGraphDocumentValidation.h`, `FileGraphEngineAccess.h`, `FileGraphParameterHistoryAdapter.inc` | 独立项目库（`Projects.xml`，schema 版本迁移）、工作区状态机、XML 校验、宿主引擎桥接与参数 Undo/Redo 历史。 |
| **`darkroom/adm/`** | `BoundAdmMetadata.h/.cpp`, `FileGraphAdmMetadata.h/.cpp`, `FileGraphAdmExtent.h`, `FileGraphAdmDiffuse.h`, `FileGraphAdmMonitorPreparation.h/.cpp`, `FileGraphAdmMonitorTimeline.h/.cpp`, `FileGraphAdmRippleCut.h/.cpp`, `FileGraphAdmStaticScene.h/.cpp` | ADM 声道/床（Bed）/对象元数据绑定、笛卡尔空间范围、漫射渲染、静态场景分类与 Ripple Cut 编辑。 |
| **`darkroom/sources/`** | `FileGraphSourceCore.h`, `FileGraphSourceRegistry.h/.cpp`, `FileGraphAnalysisService.h/.cpp`, `FileGraphAnalysisPacket.h/.cpp`, `FileGraphAnalysisBridge.h`, `FileGraphStftKernel.h/.cpp`, `FileGraphStftTiles.h/.cpp`, `FileGraphMcp.h` | 多源文件注册、并发源卡组、STFT 核与瓦片计算、异步分析服务与 **CFGANLY1/schema2** 二进制包生成。 |
| **`darkroom/playback-monitor/`** | `FileGraphPlayer.h/.cpp`, `FileGraphRender.h/.cpp`, `FileGraphPlaybackCore.h`, `FileGraphMonitorCore.h`, `FileGraphOutputCore.h`, `FileGraphPlaybackAutomation.h`, `FileGraphExportTask.h/.cpp`, `FileGraphReplaceTask.h/.cpp`, `FileGraphNativePlaybackWave.h` | 离线/实时文件回放、音量自动化包络、监听布局路由、异步导出/替换本地文件与原生波形数据桥接。 |
| **`darkroom/repair/`** | `RepairDenoiseCore.h`, `RepairFadeCore.h`, `FileGraphRepairAnalysis.h`, `FileGraphRepairMask.h`, `FileGraphRepairSmartSelect.h`, `FileGraphRepairPreviewRoute.h`, `FileGraphRepairCropTask.h`, `FileGraphNativeRepairViewport.inc`, `models/darkroom_harmonic_v3.bin`, `models/darkroom_wand_v3.bin` | 频谱修复引擎：AI 智能选区（Magic Wand / Harmonics）、DeNoise（多频段+ADM 重映射）、Fade、实时预览路由、Ripple Cut 裁切与分层压缩缓存。 |
| **`darkroom/recovery/`** | `FileGraphRecoveryBackend.h/.cpp`, `src/recovery_journal.h/.cpp`, `src/recovery_writer.cpp` | 零 JUCE 崩溃恢复日志写入器（`ManagedRecovery`，最大 256 MiB 快照，SHA-256 校验与原子提交）。 |
| **`darkroom/gpu-views/`** | `NativeDarkRoomWindowManager.cpp`, `NativePlaybackRenderer.cpp`, `NativeRepairRenderer.cpp`, `NativeSourcePlaybackPlot.cpp` | macOS 原生 Metal 独立窗口（`ChloraGpuSurface`）与内联频谱/波形绘图（`NativeRepairInlinePlot`）。 |

### 1.2 前后端通信协议

- **WebUI ↔ C++ Host IPC（`host/web-shell/HostShell.h`）**：
  - 项目与工作区：`fileGraphNew`, `fileGraphOpen`, `fileGraphLoad`, `fileGraphClose`, `fileGraphSelectProject`, `fileGraphDevices`
  - Source / Playback：`fileGraphDarkroomListSources`, `fileGraphSourcePlaybackToggle/Play/Stop/Seek`, `fileGraphSetSourceControl`, `fileGraphSetPlaybackAutomation`, `fileGraphSourcePlaybackAutomation`, `fileGraphClearPlaybackAutomationPreview`, `fileGraphPlaybackAnalysisAck`, `fileGraphPlaybackAnalysisCancel`
  - Monitor / Output：`fileGraphSetOutputControl`（带 `monitorControlRequestId`）, `fileGraphAuditionChannels`, `fileGraphSetOutputPath`
  - Repair：`fileGraphRepairGraph`, `fileGraphRepairAnalysis`, `fileGraphRepairSelection`, `fileGraphRepairSmartSelect`, `fileGraphRepairMaskAdjust`, `fileGraphRepairClearMask`, `fileGraphRepairPlaybackSeek/Loop/ClearLoop/Stop`, `fileGraphRepairPreviewToggle/Stop/Bypass`, `setGraphRepairDenoiseParams`
  - 原生 GPU 窗口：`openNativeDarkRoomPlayback`, `closeNativeDarkRoomPlayback`, `openNativeDarkRoomRepair`, `closeNativeDarkRoomWindow`, `updateNativeRepairInlineOverlay`
  - 实时状态推送：`meter["fileGraphRealtime"]`（含 `repairPlayback` 播放头与预览缓冲进度）。
- **CFGANLY1 / schema2 分析包协议（`darkroom/sources/ui/host-file-analysis-packet.js`）**：
  - 魔数 `CFGANLY1` v2，Base64 单包上限 `76460` B（原始 `57344` B），JSON 信封上限 `196608` B。
  - 4 种包类型：`kind=1`（波形 min/max 分桶）、`kind=2`（STFT 生产瓦片 `CFGSTFT1`）、`kind=4`（Mel 投影 STFT 栅格）、Terminal 结束包。
  - 绑定 13 元组 `identity` 与 5 项 SHA-256 摘要，前端 `sharedLedger` 实施背压配额：`decoded: 4 MiB`, `raster: 8 MiB`, `inflight: 2 MiB`, `control: 2 MiB`。
- **父页面 ↔ 内嵌画布 iframe**：通过 `<iframe class="fg-repair-canvas" src="/host-repair-canvas.html?repair-canvas=1">`（`HostWebChrome.h` L1595 映射为 `host-surface.html`）加载，`postMessage` 传递 `chloraRepairGraphAdd`（`Shift+A`）与 `chloraRepairClosePopovers`。

---

## 2. 色域规范与宏观界面排布

### 2.1 色域与字体（现行源码事实）
> **现行源码事实 vs 历史注释差异**：`host-file-repair.css` L213/L2678/L3309 与 `host-surface.css` L3363 注释仍称 DarkRoom 为 `#000000` 纯黑壳体，但现行源码实际统一采用 **Museum Deep Graphite `#181a1d`**（`--repair-shell: #181a1d`, `--repair-well: #181a1d`, `REPAIR_SILENT_BG = '#181a1d'`, `REPAIR_SILENT_RGB = [24, 26, 29]`, `NativeRepairRenderer.cpp:1722` `paper = 0xff181a1d`）。

| Token / 用途 | 现行色值 | 来源 |
| :--- | :--- | :--- |
| `--repair-shell` / `--repair-well` | `#181a1d` | `host-file-repair.css` L3, L8 |
| `--repair-surface-l1` / `--repair-surface-l2` / `--repair-popover` | `#202328` / `#282c33` / `#22252b` | `host-file-repair.css` L9–10, L18 |
| `--repair-ink` / `--repair-dim` / `--repair-border` | `#d5d0c6` / `#96928a` / `#545454` | `host-file-repair.css` L4–7 |
| `--repair-accent` / `--repair-accent-bright` | `#e8e4da` / `#f7f3ea`（Topbar 覆写为 `#e2dfd2`） | `host-file-repair.css` L11–12, L247–248 |
| `--repair-preview-amber` / `--repair-learned-sage` / `--repair-danger` | `#d4ae74` / `#9db49e` / `#d48985` | `host-file-repair.css` L19–21 |
| `--repair-seam` / `--repair-hairline` | `rgba(247, 243, 234, .07)` / `rgba(247, 243, 234, .10)` | `host-file-repair.css` L14–15 |

- 字体：`400 12px/1.35 var(--font-detail, Inter), -apple-system, BlinkMacSystemFont, sans-serif`；时间与光标读数使用 `var(--font-mono, ui-monospace, monospace)` + `font-variant-numeric: tabular-nums`。

### 2.2 宏观区域尺寸与比例（`.fg-repair`, `inset: 58px 0 0; z-index: 9600`）

1. **宿主 Topbar（`58px`）**：DarkRoom 激活时背景切为 `#181a1d`，包含 `#instanceToggle`（项目与缓存管理锚点）与 `.mode-group`（DraftRoom ↔ DarkRoom 切换）。
2. **DarkRoom Chrome 工具栏（`.fg-repair-chrome`，`height: 36px`；`<700px` 折行 `height: auto`）**：左侧 File Source 选择器（`max-width: min(42vw, 380px)`）+ 规格标签；右侧 `.fg-repair-tools`。
3. **核心频谱/波形视口（`.fg-repair-scroll`，`flex: 1; min-height: 100px`，占工作区约 65%–72%）**：`.fg-repair-tracks` 按 `--repair-columns`（1 或 2 列）网格排列；每通道默认高 `--repair-track-height: 220px`（可调 `160px–600px`）。
4. **时间轴标尺（`.fg-repair-timeline`，`min-height: 18px`）**：同步 `--repair-columns` 分栏显示单调时间刻度。
5. **走带控制条（`.fg-repair-transport`，`min-height: 34px`）**：`minmax(0,1fr) auto minmax(0,1fr)` 三段对称网格。
6. **可拖拽分割条（`.fg-repair-divider`，`height: 5px`）**：键盘 `ArrowUp`/`ArrowDown` 每次步进 `20px`，拖拽缩放下半区高度。
7. **下半区 2:1 工作区（`.fg-repair-graph-panel`，默认 `22vh`，`min-height: 132px`，`max-height: 85vh`，`canvasRatio` `0.08–0.85`）**：
   - **左侧 FileGraph 画布（`.fg-repair-canvas`）**：`flex: 2 1 66.6667%`（**2/3 宽**），内嵌 `/host-repair-canvas.html?repair-canvas=1`。
   - **右侧渲染历史树（`.fg-repair-history`）**：`flex: 1 1 33.3333%`（**1/3 宽**；`<700px` 为 `flex: 1 1 48%`），内含水平分支节点（`148px × 38px`）。
8. **底部状态栏（`.fg-repair-statusbar`，`min-height: 20px`）**：状态文本、光标频谱读数（`.fg-repair-cursor`）与通道摘要。
9. **右侧悬浮 Quick Sidebar（`.chlora-quick-sidebar.is-darkroom`，`z-index: 40`，`top: 42px; bottom: 26px`）**：抽屉宽 `280px`，收起态仅露 `24px` 竖脊（`N` 键切换）。

---

## 3. DraftRoom ↔ DarkRoom 转场动画曲线与速率

| 元素 / 状态 | 时长 | 缓动曲线 | 机制说明 |
| :--- | :--- | :--- | :--- |
| **进入遮罩 `.fg-repair-entry-veil`** | 基准 **260ms**（`max(110, round(260 * (1 - startAlpha)))`） | `cubic-bezier(.22, 1, .36, 1)` | 淡入至 `opacity: 1`（`#181a1d`），暂停内联 Metal 绘图（`suspendInlinePlotsNow()`），`4500ms` 超时保护。 |
| **工作区 `.fg-repair` 淡入** | 基准 **260ms**（`max(110, round(260 * (1 - alpha)))`） | `cubic-bezier(.22, 1, .36, 1)` | 若 `startAlpha >= 0.995` 跳过盒体淡入，改用 `.fg-repair-stage-veil` 揭幕。 |
| **舞台揭幕 `.fg-repair-stage-veil`** | **220ms**（清理 `300ms`） | `cubic-bezier(.22, 1, .36, 1)` | `#141414` 遮罩从 `0.92` 淡出至 `0`（切换项目/源时使用）。 |
| **退出遮罩 `.fg-repair-exit-veil`** | 基准 **240ms**（`max(120, round(240 * startAlpha))`） | `cubic-bezier(.22, 1, .36, 1)` | 返回 DraftRoom 时从当前透明度淡出至 `0`，结束后恢复内联绘图（`invalidateInlinePlotsNow()`）。 |
| **Topbar Chrome 桥接** | **260ms**（进）/ **240ms**（出）/ **320ms**（常规） | `cubic-bezier(.22, 1, .36, 1)` | `.darkroom-chrome-transitioning` 仅插值 `background-color, border-color, color, box-shadow`；`.mode-group::before` 滑块 **500ms `cubic-bezier(.4, 0, .2, 1)`**。 |
| **内嵌画布 / Quick Sidebar** | 画布 **200ms**；Sidebar **500ms** | `cubic-bezier(.22, 1, .36, 1)` / `cubic-bezier(.4, 0, .2, 1)` | `prefers-reduced-motion: reduce` 下全部动效与遮罩归零（仅保留频谱切换 120ms `ease-out`）。 |

---

## 4. 全量节点、面板、控件与次级菜单清单

### 4.1 DarkRoom 主工作区控件（`host-file-repair.js`）
- **Chrome 栏**：
  - File Source 选择按钮（`.fg-repair-choice[data-repair-choice="source"]`）+ 源规格（`CH · kHz · 时长`）
  - 选区模式选择按钮（`Time (1/T)`, `Frequency (2/F)`, `Time × frequency (3)`, `Magic Wand (4/W)`, `Harmonics (5/H)`）
  - Smart Tools 胶囊（`.fg-repair-smart-tools`）：`Wand`（W/4）、`Harmonics`（H/5）
  - 按需参数条（`.fg-repair-smart-params`）：F0 读数（`.fg-repair-smart-f0`）、`Sens`（0–100%）、`Partials` 步进器（`−` / `16H` / `+`，1–24 阶）、`Width`（50–300%）、`Feather`（0–50 ms）
  - 通道与缩放：`All`（全选通道）、`−`（1.5× 缩小）、`+`（1.5× 放大）、`Selection`（缩放到选区）
- **多通道频谱画布（`.fg-repair-channel`）**：主频谱 `<canvas>` + 遮罩 `<canvas class="fg-repair-mask-canvas">` + 左上角通道微标签（`.fg-repair-channel-label`，点击单选/多选）+ 8 向选区手柄（`n, s, w, e, nw, ne, sw, se`）+ 尺寸角标（`.fg-repair-sel-badge`）+ 播放头（`.fg-repair-head`）+ 轨道高度拖拽条（`.fg-repair-track-resize`）。
- **走带区（`.fg-repair-transport`）**：回首（`|◀`）、播放/暂停（`Space`）、停止、循环选区、**Preview**（`Shift+Space` / `P`）、**Bypass**（`B` 干湿 A/B）、**Preview HUD**（Scope + 进度条 + `%`）、时间/总时长、选区起止秒输入框、选区起止 Hz 输入框、`Cancel`（取消渲染）。
- **历史树（`.fg-repair-history`）**：Undo（`⌘Z`）、Redo（`⇧⌘Z`）、目标项目徽标、**Replace**（内联二次确认 `Cancel` / `Overwrite`）、**Import to DraftRoom**、可拖拽 SVG 连线分支树（支持方向键、`Home`/`End`、`Delete`/`Backspace`）。

### 4.2 弹出菜单与子面板
- **缓存管理弹窗（`#repairStorageMenu`）**：锚定于 `#instanceToggle`，4 列布局（名称 / 内存 / 磁盘 / 操作），按工程与存储桶（`masks` 受保护带锁图标）分组折叠，含刷新按钮、单条目删除、桶清空（Purge）及底部全局 `Purge All`。
- **频谱右键菜单（`#repairSpectrumMenu`）**：头部显示当前选区时间/频率范围；菜单项：`Cut (⌘X)`、`Select Harmonics (⇧⌘H)`、`Attenuate Selection`、`Attenuate Selection (PGHI Phase)`、`Spectral Inpaint (PGHI)`、`Render Selected Chain (R)`、`Zoom to Selection`、`Loop Selection`（checkbox）、`Clear Selection`。

![DarkRoom 右键菜单与节点状态](../assets/samples/darkroom/darkroom-node-menu.png)

### 4.3 Graph 节点与子编辑器
1. **Audio File Source 节点（`host-file-graph.js`）**：金色标题栏、文件行与加载按钮（文件夹图标）、元数据行、试听播放按钮、横向多通道电平表（含 `S`/`M` 按钮）+ 右侧主 `GAIN` 推子。
2. **Playback 节点与浮窗（`host-file-playback.js`）**：
   - 紧凑卡（`.fg-playback-node`）：Source 行 + Follow 状态 + 概览波形 SVG + 走带（Play/Stop/Home/Automation/`MONITOR · <layout>` 徽标/时间）+ 展开按钮。
   - 独立浮窗（`.fgp-editor`，默认 `1800×1240`，`min 640×440`, `max 2200×1440`）与伴随 Source 编辑器（`.fgp-source-editor`）：支持 `Native Waveform` GPU 切换、多通道波形 + **Mel 标尺频谱图（`.fgp-spec-canvas`）**、音量自动化曲线点/框选/斜坡菱形手柄编辑。
3. **Monitoring Output 节点与设置弹窗（`host-file-monitor.js`）**：
   - 节点卡（`.fg-monitor-node`）：蓝色标题栏 `#2e587a`，空间/柱状电平表（点击切换）、输出主推子、监听布局选择（`.fg-monitor-choice`）、通道摘要与设置按钮。
   - 设置弹窗（`#fileMonitorSettings`，宽 `min(860px, 100vw - 32px)`）：输入布局、监听布局、输出设备、缓冲区大小、统一通道顺序横向滚动条。

![Playback 与 Monitor 节点面板](../assets/samples/darkroom/darkroom-playback-monitor.png)
![DarkRoom 独立 FileGraph 画布](../assets/samples/darkroom/darkroom-filegraph-workspace.png)
![DarkRoom DISPLAY 右侧栏展开态](../assets/samples/darkroom/darkroom-display-sidebar.png)
![DarkRoom Monitor Bus 设置弹窗](../assets/samples/darkroom/darkroom-monitor-settings-modal.png)
![DarkRoom 渲染历史分支树与导出栏](../assets/samples/darkroom/darkroom-repair-history-and-export.png)

---

## 5. 已实证的 UI 错误、样式问题与交互缺陷

1. **窄屏下 Quick Sidebar 与折行 Chrome 工具栏重叠（P2）**：
   - **位置**：`darkroom/repair/ui/host-file-repair.css:1501` 与 `:3562-3574`。
   - **根因**：`@media (max-width: 700px)` 将 `.fg-repair-chrome` 改为 `flex-wrap: wrap; height: auto;`（折行后约 64–72px），但 `.chlora-quick-sidebar.is-darkroom` 仍硬编码 `top: 42px;`，导致 Quick Sidebar 顶部书脊遮挡折行后的 `.fg-repair-tools`。
2. **DarkRoom 主容器 `top: 58px` 与动态 Topbar 测量脱节（P2）**：
   - **位置**：`darkroom/repair/ui/host-file-repair.css:24` vs `darkroom/repair/ui/host-file-repair.js:230-236`。
   - **根因**：`.fg-repair` 硬编码 `inset: 58px 0 0;`，而转场遮罩调用 `measureTopbarBottomPx()` 动态测量 `.topbar` 底部坐标，缩放或顶栏高度变化时转场结束瞬间出现顶边跳变。
3. **色域与强调色 Token 漂移（P3）**：
   - **位置**：`darkroom/playback-monitor/ui/host-file-playback.css:35`；`darkroom/repair/ui/host-file-repair.css:11-12, 64, 70, 247-248`。
   - **根因**：`.fgp-spec-canvas` 硬编码 `#000`；`.fg-repair-stage-veil` 与 `.fg-repair-switch-hold` 使用 `#141414`（与 `#181a1d` 切换时闪烁）；`--repair-accent` 在 `.fg-repair`（`#e8e4da`）与 `.topbar`（`#e2dfd2`）之间不一致，另有 `#f7f3ea` 混用。
4. **窄屏 History 分栏比例冲突（P2）**：
   - **位置**：`darkroom/repair/ui/host-file-repair.css:2723-2736, 3575-3577`。
   - **根因**：`@media (max-width: 700px)` 仅将 `.fg-repair-history` 改为 `flex: 1 1 48%`，未同步调整 `.fg-repair-canvas`（仍为 `flex: 2 1 66.6667%`），总和超过 `100%` 触发非预期压缩。
5. **Playback 浮窗默认尺寸与 z-index 层级风险（P3）**：
   - **位置**：`darkroom/playback-monitor/ui/host-file-playback.css:2`。
   - **根因**：`.fgp-editor` 默认 `width: 1800px; height: 1240px;` 依赖 `max-width/height` 截断且 `z-index: 9500` 低于 `.fg-repair`（`9600`），若在 DarkRoom 激活态触发会被主工作区完全遮挡。
