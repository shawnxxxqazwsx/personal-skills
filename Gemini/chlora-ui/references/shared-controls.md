# 公共控件：弹出窗、侧边栏、通道设置与快捷键入口

> 层级：L1 任务（冲突权威顺序见 [SKILL.md](../SKILL.md#1-文档四层结构与冲突裁决顺序)）。精确材料/动效常数查 [components.md](components.md)、[motion.md](motion.md)、[webview-guardrails.md](webview-guardrails.md)。未导出函数仅作源码 owner，勿虚构公开 API。

---

<a id="channel-settings"></a>
## 1. 通道设置与语义顺序

| 任务 | 具名实例与实际 Owner | 继承与禁忌 | 最小验证 |
|---|---|---|---|
| **改 Strip 通道数** | `host/web-shell/ui/host-surface.html`：`#insertChannels/#outputChannels`、`channelCountEntries`、`finishTypedChannelCount`、`syncInsOutChannelInputs` | 原生数字/Change 字段（`1..128` 整数），focus 捕获原值与 context；Multi-Mono Insert 受 Output 锁定；不走 `showForm` | 非法/空/未变/合法、Enter/blur 防重提、旧 context 退役、disabled |
| **改语义通道顺序** | 同文件 `createUnifiedChannelController`、`ChloraUnifiedChannels.sync/result/cancelDrag/handleKey`（支持 `#settingUnifiedOrder` 与 Monitor 设置弹窗 `.create(options)`） | tile 身份为 `role`（非标签文字或当前下标），保留 current/confirmed/inFlight 与 queued save；family picker 归 `host/web-shell/ui/host-typography.js` | 拖放 Escape 恢复、键盘 `ArrowLeft/Right/Home/End`、确认/拒绝、快速切换反向、reduced |
| **切换 RMS / Peak** | 同文件 `showMeterModeMenu`（`setMixerMeterMode`/`setMasterMeterMode`） | 仅 RMS/Peak，不加 Hold；区分 SVG 可点击 stroke 与不可点中心；meter 保留信号 ballistics | 右键命中、当前项、Escape 零命令、单次意图 |

Unified 原生角色来源：`draftroom/strip/HostUnifiedChannelSettings.h`、`shared/include/mc/ChannelLayoutRouting.hpp`。

---

<a id="reference-and-menu"></a>
## 2. 公共设置弹窗 (`#settingsDialog`)、Cheat Sheet 与菜单栏

![Settings 弹窗样本](../assets/samples/host-shell/settings-modal.png)

![Cheat Sheet 弹窗样本](../assets/samples/host-shell/cheat-sheet-modal.png)

| 公共组件 | Owner / 选择器与分组 | 关键交互与现行限制 |
|---|---|---|
| **Settings (`#settingsDialog`)** | `host-surface.html:869-957`，私有 `openReferenceDialog/closeReferenceDialog/fitReferenceDialog`（`.reference-dialog` `700px` 宽，brand 图标进入；Graph 下经 `.ctx-brand-menu` 进入） | 共 **9 个分组**：`Appearance`（`#settingThemeMode`、`#zoom` 75–175%、`#settingTitleFont` 12 项、`#settingBodyFont` 13 项，由 `ChloraTypography.mountPickers()` 包装为 `.font-picker`；注意 `Slate/Carbon` 当前入口锁死为 `graphite`）、`Window & Graph`（置顶、隐藏 Strip、通道宽 `48..112px`、Dead zone `0..64px`、Render scale `0.5×..3×`）、`Unified channels`、`Plug-in folders` (VST3/AU/CLAP)、`Blocked plug-ins`、`Graph presets`、`IR Banks`、`Integration` (MCP 开关与 UDS 复制)、`Storage` (`host-storage.js`)。 |
| **Cheat Sheet (`#cheatSheetDialog`)** | `host-surface.html:958-1055+`；`#cheatSheetFilter`、`#cheatSheetViewSwitch` (`OVERVIEW`/`DETAILS`)、`#cheatSheetOverview`、`#cheatSheetDetail`、`#cheatSheetEmpty` | 收录 **27 个模块**；搜索框 `Esc` 先清空词再关窗；旧 pane 立即设 `inert`/`aria-hidden`；不借共享页操作 DarkRoom 或反推 Analyzer 样式。 |
| **Built-in File Browser (`#chloraFileBrowser`)** | `host/app/HostFileBrowserBackend.h` + `host/web-shell/ui/host-file-browser.{js,css}`（`640×440..1600×1040`，可拖 `46px` 顶栏） | 覆盖 `irWav`/`irBank`/`irMatrix`/`audioSource`/`audioOutput`/`project`/`plugin`/`folder` 八大入口（含 `Show in Finder`、`Move to Trash`、`Quick Access`、`Import copies [1..128]`）；完整规范见 [native-file-pickers.md](native-file-pickers.md)。样本：![内置文件浏览器](../assets/samples/host-shell/file-browser-modal.png) |
| **原生 macOS 菜单栏 & 账号窗** | `HostShell::installNativeMenuBar` (`HostShell.h:966-1069`) / `ChloraAppKitBridge.mm`、`ChloraAccountWindow` (`440×304` pt) | 注意现行存在默认菜单规格与 `HostShell` 菜单项分叉缺陷（丢失 `Cmd+,`、`Cmd+W`、`Audio` 菜单，见 `HST-01`）。 |
| **公共上下文与分段控件** | `menuHtml/showMenu/hideCtx`；`.mode-group`/`.filter-row` + `::before` 滑块 | 普通菜单 `140ms` 纯 `opacity`（禁 `transform`），Brand 菜单 `220ms`；分段滑块需显式组合选择位移与 `--motion-theme-material`（`FILTER-THEME-OBS-01`）。 |

---

<a id="quick-sidebar"></a>
## 3. 右侧 Quick Sidebar (`.chlora-quick-sidebar`)

![Quick Sidebar 展开态样本](../assets/samples/host-shell/quick-sidebar-open.png)

- **Owner**：`host/web-shell/ui/host-quick-sidebar.{js,css}`，挂载于 `.body` 浮层（`z-index: 46`，DarkRoom 下 `.is-darkroom` 切 `z-index: 40`、`top: 42px; bottom: 26px; --qs-drawer-w: 280px`）。
- **脊柱与抽屉尺寸**：垂直书脊宽 `24px`，抽屉宽 `clamp(284px, 22vw, 320px)`，展开/收起 `500ms / 320ms`，监听 `chlora-drawer-motion` 与 `#nodeBrowser` 联动（**注意**：修复 `DRS-01` 打开态 `transition` 覆写才能确保 `bottom` 同步缓动）。
- **5 大垂直 Tab（快捷键 `N` 开关）**：
  1. `Settings`：App Audio Takeover（TCC Watchdog & `Copy Settings Path`）、Clock mode / Master clock / Sample rate / Buffer size / ASRC、Audio Bridge（Rate lock / Buffer range）、Theme（`Light/Dark`）与 `All Settings…`；
  2. `AVB`：`Clock`（Virtual Audio 配置 / Sync）、`Devices`（手风琴 `Identify`/`Web`/`Query`）、`Snapshots`（Export / Copy / Download / Restore）；
  3. `AES67`：`Clock`（PTP / Backup NICs）、`Streams`、`SDP`（RTSP 获取与手动导入）、`NMOS`（IS-08 通道映射）；
  4. `VBAN`：`Streams`、`Nodes`、`MIDI · TXT` 监控与发送；
  5. `WEBRTC`：`Sessions`（WHIP TX / WHEP RX）与 `Listen`（内嵌 `:8443` 监听开关）。

---

<a id="keyboard-shortcuts"></a>
## 4. 全局与工作区快捷键矩阵

| 快捷键 | 作用域 | 实际行为与 Owner |
|---|---|---|
| `P` / `N` | 全局 WebUI | 折叠/展开左侧 Plugin Line（`#toggleBrowser`） / 右侧 Quick Sidebar（`[data-qs-toggle-btn]`） |
| `Tab` | 全局（`MacHostSelectAllKey.mm`） | 工作区/房间焦点切换 |
| `A` / `D`；`W` / `S`；`Shift+Space` | DraftRoom Node Bar（`#nodeBrowser`） | 切换顶栏 Tab（Clock/Streams/Nodes/Preset） / 右侧分类轨 / 全局 Carbon 热键折叠与展开 |
| `S` / `M` / `F` / `R` / `A` / `Shift+S` / `C` | DraftRoom Graph | 快速插入或包裹 Snake / Merge / Fanout / Router / Align / Stack / Comment（`C` 亦触发内联文本编辑） |
| `Shift+G` / `Delete` / `Alt+Click` / `Shift+Click` | DraftRoom Graph | 选中成组 / 删除选区 / 删除 Cable Pin / 在连线插入 Cable Pin |
| `Cmd+Z` / `Shift+Cmd+Z`（`Cmd+Y`） | 全局与内联输入 | Undo / Redo（在 Align / Stack / IR Import 输入框中放行，见 `host-channel.js:805-812`） |
| `1/T` `2/F` `3` `4/W` `5/H` / `Space` / `Shift+Space` / `B` / `Cmd+X` | DarkRoom Repair | 选区模式（Time/Freq/T×F/Wand/Harmonics） / 走带播放 / 预览 / 干湿 Bypass / Cut 裁切 |
| `Cmd+[` / `Cmd+Shift+G` / `Cmd+R` / `Cmd+A` / `Shift+F10` | 内置文件浏览器 | 后退 / 聚焦路径框 / 刷新 / 多选全选 / 打开右键上下文菜单 |

---

<a id="names-and-status"></a>
## 5. 名称提示、空/等待/错误态与阴影继承规则

- **长名称 Hint**：`host-surface.html` 的 `.cl-meter-name[data-channel-name]` 由 `graphIoBindNameHints/Show/Validate/HideNameHint` 拥有，浮层 `.chlora-io-name-hint`（完整名称、当前卡片材料、screen-space 夹取、不截 pointer），区别于 socket 原生 `title` 与 Spatial meter。
- **空 / 等待 / 错误**：按各自数据 owner 选型（Cheat Sheet `#cheatSheetEmpty`、Unified `Saving`/reject、`host-storage.js` `#storageStatus`、Preset 保存链、Meris `.meris-cal-confirm-overlay` 与 Low-SNR 浮层），禁用通用全屏 spinner 与原生 `window.confirm()` / `prompt()`。
- **最终覆盖与伪元素**：普通命令沿 `host/web-shell/ui/host-dark-themes.css` 末段 `[data-ui-action="momentary"]` 最终 patch 继承，实测持续按住内凹阴影、无位移与单次执行（教学正反例：[material-composition](../assets/examples/material-composition/index.html)）。
