# 源码映射、图鉴与验证入口

> 层级：L3 证据（冲突顺序见 [SKILL.md](../SKILL.md)）。路径以仓库 `~/Projects/mc-patcher/` 为根；所有前端资源均以 `cmake/ChloraModulePaths.cmake`（16 个 `CHLORA_HOST_UI_DIRS`）+ `network-audio/webrtc-core/ui` + `host/web-shell/ui-app` 为准，查实现以 selector/function 为准。

---

## 1. 现行全仓 UI 与前后端文件映射表（61 传统 UI + 27 `ui-app` 文件）

| 领域 / 模块 | 前端 UI 文件 (`CHLORA_HOST_UI_DIRS` 及独立页) | 对应 C++ / ObjC++ 后端 Owner |
| :--- | :--- | :--- |
| **主壳控制、WebView 桥与事件分发** | `host/web-shell/ui/host-surface.html` (入口 `/`)、`host-surface.css` | `host/web-shell/HostShell.h`、`HostWebChrome.h`、`ChloraHostWebViewMac.{h,mm}`、`ChloraRealtimeWebSocket.h`、`HostWebAssetVersion.h`、`HostWebParameterState.h`、`WebBootQuietGate.h`、`WebPluginDragBridge.h` |
| **主题、字体排版、存储与内联 Metal 槽位** | `host/web-shell/ui/host-dark-themes.css`、`host-theme.js`、`host-typography.js`、`host-storage.js`、`host-inline-plots.js`、`host-quick-sidebar.{js,css}` | `HostShell.h`（主题/字体/MCP 持久化与定时器）、`host/engine/HostStorageController.h`、`darkroom/gpu-views/` + `host/gpu-viewport/` |
| **内置非模态文件浏览器** | `host/web-shell/ui/host-file-browser.{js,css}`（承载 `browser` 与 `ir-import` 双视图） | `host/app/HostFileBrowserBackend.h`、`HostQuickAccessStore.h`、`MainComponent.h`（`launchBuiltInFilePicker` / `launchSystemNativeFilePicker`）、`ChloraAppKitBridge.{h,mm}` |
| **已归档 / 历史 / 冗余 WebShell 文件** | `host/web-shell/ui/host-shell.{html,css}`（仅注册未导航）、`host-browser.{html,css}`（未进 `HostWebChrome.h`）、`host-foundry-themes.css`（注释禁用归档） | 历史双 WebView 残余；`ChloraNativeWebViewBridge.{h,mm}` 已编入工程但主壳未调用 |
| **DraftRoom Graph、Preset、All Graphs 与 AoIP 拓扑** | `draftroom/graph/ui/chlora-gpu-wires.js`、`host-aoip-topology.{js,css}`、`host-preset-preview.js`、`host-stacked-canvas.{js,css}` | `draftroom/graph/`（`GraphPresetStore.h`、`ChloraGraphCommands.h`、`ChloraGraphProjection.h`、`ChloraGraphTelemetry.h`、`ChloraStackedCanvasLayout.h` 等）、`draftroom/gpu-canvas/` |
| **DraftRoom Strip 与 Align** | `draftroom/strip/ui/host-channel.{js,css}`、`host-strip-patch.css` | `draftroom/strip/`（`HostUnifiedChannelSettings.h`、`ChannelLayoutRouting.hpp`）、`host/engine/PluginHostEngine.h` |
| **DraftRoom 内置节点 (LFO / Stack v2)** | `draftroom/nodes/ui/host-lfo.{js,css}`、`host-stack.{js,css}` | `draftroom/nodes/`、`host/engine/PluginHostEngineSnakeRouting.inc`、`ChloraMcpLfoSettings.h` |
| **IR Loader、IR Distance 与 Matrix 拾取** | `draftroom/ir-loader/ui/host-ir-loader.{js,css}`、`host-ir-distance.{js,css}` | `draftroom/ir-loader/`（`AdvancedIrLoaderProcessor.{h,cpp}`、`IrDistanceCurve.h`、`IrImportOptions.h`、`IrRouterMatrix.h`、`IrRouterMatrixEngine.inc`、`IrRouterMatrixMain.inc`、`StaticIrMatrixConvolver.h`）、`control/host-service/ChloraMcpIrImport.h` |
| **Analyzer 家族（专用受限表面）与 GPU Hub** | `draftroom/analyzers/common/ui/chlora-analyzer-gpu-hub.js`、`level-meter/ui/host-level-meter.{js,css}`、`nebula/ui/host-nebula.{js,css}`、`spectrogram/ui/host-spectrogram.{js,css}` | `draftroom/analyzers/{common,level-meter,nebula,spectrogram,gpu}/`、`host/gpu-viewport/`、`AnalyzerPushProducer.h` |
| **DarkRoom（FileGraph / Sources / Playback / Monitor / Repair）** | `darkroom/workspace/ui/host-file-graph.{js,css}`、`sources/ui/host-file-analysis-packet.js`、`playback-monitor/ui/host-file-monitor.{js,css}`、`host-file-playback.{js,css}`、`repair/ui/host-file-repair.{js,css}`（DeNoise/Fade 暂不纳入参考基线） | `darkroom/{workspace,adm,sources,playback-monitor,repair,recovery,gpu-views}/`、`host/engine/FileGraph*Processor.h` |
| **Audio Bridge（Chloe Input & Device I/O）** | `audio-bridge/chloe-host/ui/host-chloe-input.{js,css}`、`audio-bridge/device-io/ui/host-device-io.{js,css}` | `audio-bridge/{chloe-host,route-service,app-takeover,device-io}/`、`ChloraRouteClient.h`、`ChloraPatchbayEndpoints*.h` |
| **Network Audio & WebRTC Listener** | `network-audio/webrtc-core/ui/webrtc-listener.html`（独立监听页面；5 协议控制面在 `host-quick-sidebar.{js,css}` 与 `host-aoip-topology.*`） | `network-audio/{avb,aes67-host,common,nmos-core,vban-core,webrtc-core}/` |
| **Meris 校准与绘图引擎** | `meris/ui/host-meris.{js,css}`、`meris-plot-engine.js` | `meris/measurement/ChloraMeasurementController.h`、`ChloraPureFrSolver.h`、`host/engine/PluginHostEngineMeris*.inc`、`host/licensing/ChloraAccountWindow*` |
| **次代零 JUCE SolidJS 实验壳 (`ui-app`)** | `host/web-shell/ui-app/src/`（`App.tsx`、`main.tsx`、`bridge/{schema.ts,hostBridge.ts}`、`styles/{tokens,controls}.css`、`components/*.tsx` 共 11 组件 + 9 测试） | `host/web-shell/ChloraWebViewHostMac.{h,mm}`、`cmake/ChloraUiApp.cmake`、`host/web-shell/tests/ChloraNativeShellVerify.mm` |
| **原生宿主入口、键盘与账户鉴权** | 独立 AppKit 窗体（非 Web） | `host/app/Main.cpp`、`MainComponent.h`、`HostLayout.h`、`ChloraAppKitBridge.{h,mm}`、`MacHostSelectAllKey.{h,mm}`、`MacFolderPermissions.{h,mm}`、`PluginBrowserComponent.h`、`host/licensing/ChloraAccountWindow*` |
| **控制目录、UDS 服务与 CLI/MCP** | `control/catalog/commands.v1.json`（212 命令） | `control/catalog/ChloraControlRegistry.h`、`ChloraMcpProtocol.h`、`control/host-service/{ChloraControlService,ChloraMcpEndpoint,ChloraMcpServer,ChloraMcpPresets}.h`、`control/cli/` |
| **独立 CLR Router / CLR 3D Panner** | 独立仓库 `~/Projects/cl-utilities/` | 详见 [cl-router.md](cl-router.md) |

---

## 2. 易混淆工作流与原生边界

| 任务 | 实际 Owner | 边界提醒 |
| :--- | :--- | :--- |
| **IR 源文件通道映射 & Import 弹窗** | `draftroom/ir-loader/ui/host-ir-loader.js`：`ChloraIrLoaderUI.openChannelMapping` → `editGraphIRChannelMapping`（复用 `ChloraFileBrowserWindow.showIrImport` 挂载于 `#chloraFileBrowser[data-view="ir-import"]`） | 非 IR 内部 Input/Output Router；保留既有 mapping 顺序/数量/锁定与 `expectedRevision` 校验 |
| **IR Bank / Matrix 拾取** | `draftroom/ir-loader/IrRouterMatrixMain.inc:337,431`（`openIrMatrixPicker` / `openIrBankMenu`）→ `MainComponent::launchBuiltInFilePicker` → `HostFileBrowserBackend` | 共享同一非模态内置浏览器窗口，不再创建独立 JUCE `PickerWindow`；关闭后不留残余弹窗 |
| **Monitor 路径、导出与进度** | `darkroom/workspace/ui/host-file-graph.js`：`output-workflow-v1`、`fileGraphSetOutputPath`/`fileGraphExport`、`targetSourceBindings`/`targetExportReady`/`workflowActionStamp` | 独立于 Monitor gain/Device/Reference；记录 bridge 不执行真实文件导出 |
| **打开宿主插件编辑器** | `host/app/MainComponent.h::openEditor` → `host/engine/PluginHostEngine.h::showEditorOnChannel`/`openOrFocusEditorWindow`（`prepareParameterHistoryEditorAdmission` 可拒入） | 区分 in-process 与 sandbox 窗口；仅审宿主 chrome，第三方内部皮肤排除 |

---

## 3. 离线样本采样与常用仓库验证入口

- **离线 WebKit 渲染样本体系 & 精选参考源码**：
  - 精选参考源码快照：`assets/reference-ui/`（见 [reference-ui/README.md](../assets/reference-ui/README.md)）
  - 交互式离线服务器：`node .agents/skills/chlora-ui/scripts/serve_offline_chlora.mjs --port 17870`
  - 采样脚本：`.agents/skills/chlora-ui/scripts/capture_ui_samples.mjs`
  - 冻结样本目录：`.agents/skills/chlora-ui/assets/samples/`（`themes/`, `host-shell/`, `draftroom-graph/`, `draftroom-strip/`, `draftroom-nodes/`, `draftroom-ir-loader/`, `draftroom-analyzers/`, `darkroom/`, `audio-bridge/`, `network-audio/`, `meris/`）及清单 `assets/samples/manifest.json`
  - 历史图鉴工具（旧 `apps/host/ui` 副本已降级归档）：`scripts/serve_atlas.py`、`scripts/check_atlas.mjs`
- **常用仓库回归（按受影响模块选跑）**：
  - **Host / 聚焦 / 动效 / 主题**：`tests/host_keyboard_focus_no_underline_webkit_verify.mjs`、`tests/host_material_feedback_motion_webkit_verify.mjs`、`tests/host_checkbox_theme_webkit_verify.mjs`、`tests/host_node_library_preview_webkit_verify.mjs`（配 `tests/fixtures/host_node_preview_v7.json`）、`host/web-shell/tests/ChloraNativeShellVerify.mm`（`ui-app` 验证目标 `chlora_native_shell_verify`）
  - **File Browser / IR Picker**：`tests/host_ir_file_browser_verify.cpp`、`tests/host_ir_file_browser_copies_verify.mjs`、`tests/host_ir_picker_lifecycle_verify.cpp`、`tests/host_ir_import_composed_browser_verify.mjs`、`tests/host_ir_import_mode_visibility_browser_verify.mjs`、`tests/host_ir_distance_interaction_webkit_verify.mjs`
  - **DraftRoom / Strip / Router / Presets**：`tests/host_channel_button_history_webkit_verify.mjs`、`tests/host_source_monitor_fader_style_verify.mjs`、`tests/host_router_card_selection_webkit_verify.mjs`、`tests/host_router_controls_paint_webkit_verify.mjs`、`tests/host_router_flags_ack_webkit_verify.mjs`、`tests/host_router_window_motion_webkit_verify.mjs`、`tests/host_router_window_portal_webkit_verify.mjs`、`tests/host_graph_presets_ui_verify.mjs`、`tests/host_preset_saved_projection_verify.mjs`、`tests/host_aoip_topology_webkit_verify.mjs`
