# Preset、快照与校准记录工作流

> 层级：L1 任务（冲突权威顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。Preset 节点投影为只读内容，父编辑器管理布局；预览内控件不得连向实时音频节点。

---

## 1. DraftRoom Graph Presets（`#graphPresetsPanel`）

![Preset 库弹窗样本](../assets/samples/host-shell/preset-library-modal.png)

除显式公开 API 外，逻辑均位于 `host/web-shell/ui/host-surface.html` 私有作用域，须沿现有 UI 绑定进入：

| 任务 | 具名 Owner / Selector | 状态与事务 |
|---|---|---|
| 库与 Tab | `requestGraphPresets`、`renderGraphPresets`、`setGraphLibraryTab`；`#graphPresetsPanel`（网格 `136px` 列宽、`70px` 预览）、`.graph-preset-card` | empty/list 与 inactive/inert 分离；静态缩略图不代表实时分析。 |
| 请求扩大预览 | `showGraphPresetHover`、`receiveGraphPresetPreview`、`hideGraphPresetHover`（`.graph-preset-magnified` 最大 `min(1200px, vw-24px)`, `z-index: 12000`） | 仅从右键菜单 `Enlarge preview` 进入；校验 `requestId` 匹配/过期及 card 在 DOM 树。 |
| 布局编辑窗口 | `openGraphPresetEditor`、`graphPresetEditorFit`、`graphPresetEditorPointerDown/Move/Up`；`.graph-preset-editor`/`.graph-preset-editor-canvas` | 新开完整 fit，父窗管 selection/pan/zoom/拖放，保留当次手动 camera（避开 `PRESET-WINDOW-OBS-01` 缩窗后 Done 出视口问题）。 |
| 只读节点投影 | `draftroom/graph/ui/host-preset-preview.js` 公开 `ChloraPresetPreview.create(model, helpers)` | 返回 `element/render/bounds/nodeRects/groupNodeKeys/setSelection/layout`；sanitize 去 `id`、禁内部控件/tab/pointer。 |
| 保存新 Preset | `saveGraphPresetAt` → `showForm` → `captureGraphPreset` | 仅 Name（trim 非空），冻结 selection/instance/binding/topology/lifetime；context 变化拒绝保存旧选择。 |
| 保存编辑布局 | `closeGraphPresetEditor`、`finishGraphPresetEditCapture` | unchanged 直接关；dirty 发 capture 防重；匹配 `captureId` 成功关，失败留草稿并提供 `Discard changes`。 |
| 删除 Preset | `deleteGraphPresetMenu` (`Enlarge preview` / `Rename preset` / `Delete preset`) → `receiveGraphPresetPreview` → `deleteGraphPreset` | 保存中阻止；取当前 editor 或请求 metadata 的 `revisionToken`；无第二层确认表单。 |

### Escape 语义与身份守门
- **Escape 语义**：手势中取消手势；空闲窗调 `closeGraphPresetEditor` 保存 dirty 布局（同 Done）；Name 表单 Cancel 不 capture。勿套用数值编辑取消语义丢弃布局。
- **身份与版本守门**：`requestId`、`captureId`、`revisionToken` 各司其职。`finishGraphPresetEditCapture` 匹配后发 `cancelGraphPresetCapture`；`host/web-shell/HostShell.h` 清同 ID pending 与像素回调核验；`host/app/MainComponent.h` 交 `draftroom/graph/GraphPresetStore.h::update` 在解析与覆盖前双检版本。UI 忽略旧回包不等于后台未发生陈旧写入。
- **验证**：按需选 `tests/host_graph_presets_ui_verify.mjs`、`tests/host_preset_saved_projection_verify.mjs`，覆盖真实入口、无操作对照、A 超时/退役 → B 成功 → A 迟到顺序、四主题、reduced 与 resize/zoom。

---

## 2. Quick Sidebar AoIP 预设与快照工作流

- **AVB 快照（`host-quick-sidebar.js` `#qsPaneAvb` `Snapshots` 子分页）**：提供 `Export`（导出后端快照）、`Copy`（复制 JSON）、`Download`（原生文件保存）、`Force` 强覆盖开关 + `Restore` 还原，以及折叠 `Raw JSON` 查看/编辑区。所有快照应用均走异步回执而不阻塞 UI。
- **AES67 配置预设（`#qsPaneAes67`）**：顶栏提供 `Preset` 下拉（`Custom`、`AES67 Standard`、`RAVENNA`、`ST 2110-30`、`Dante AES67`），切换预设即时联动 `Profile`、`Packet` 周期、`Encoding` 与默认值，同时通过 `NMOS IS-08 Map` 支持 `Prev`/`Next`/`1:1`/`Apply` 映射事务。

---

## 3. Meris 本地与云端校准方案工作流（Step 5 & Advanced）

![Meris Step 5 部署与校准管理样本](../assets/samples/meris/meris-step5-deploy.png)

Meris 在 Step 5（`#step5CalibrationsBtn` Popover）及 `Advanced ▾` 中提供跨本地与云端的双分区校准管理（`meris/ui/host-meris.js:4077-4155`, `meris/measurement/ChloraMeasurementController.h:1867-2055`）：
- **Local Calibrations**：支持 `Import .zip`（`measurementImportResultZip` / `DeployExistingResult`）、单条 `Load`（`measurementLoadLocalCalibration`）、`Preview` 悬浮窗（`measurementPreviewCalibration` → `.meris-cal-preview-popover`）、内联重命名（`measurementRenameLocalCalibration`）、批量选择删除（`measurementDeleteLocalCalibration`；受保护出厂/当前项禁止勾选删除）。
- **Cloud Calibrations**（已授权且 LF Control 可见）：支持 `Refresh`（`measurementListCloudJobs`）、`Load`（`measurementLoadCloudJob`）、`Rename`（`measurementRenameCloudJob`）、批量选择删除（`measurementDeleteCloudJob`）。
- **确认与焦点约束**：删除操作统一在弹窗内呈现 `.meris-cal-confirm-overlay` 内联二次确认（禁用原生 `confirm()`）；实现时必须遵守 `MRS-03`（checked 复选框焦点环可见）、`MRS-04`（删除键保留 `:focus-visible` 轮廓）与 `UIA-01`（若在 `ui-app` `MerisPanel.tsx` 实现，切换目标绝不能误直接触发部署）。
