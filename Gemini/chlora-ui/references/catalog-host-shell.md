# Host Shell 组件、按钮与次级菜单全量图录

> 层级：L3 全量图录（冲突顺序见 [SKILL.md](../SKILL.md)）。涵盖现役主宿主 `host/web-shell/ui/` 全部壳体区域（Topbar、左侧插件浏览器、右侧 Quick Sidebar 5 Tab、Settings 弹窗、Cheat Sheet 弹窗、Built-in File Browser）、原生 AppKit 菜单栏、Account 登录窗，以及次代实验壳 `ui-app` 的控件对照。

---

## 1. 宏观壳体与四主题外观基准

![顶栏与宏观壳体](../assets/samples/host-shell/topbar-and-shell.png)
![Brand 下拉菜单](../assets/samples/host-shell/brand-menu-open.png)
![Session / Instance 切换下拉菜单](../assets/samples/host-shell/session-switcher-menu.png)

| 主题 / 色域 | 适用表面 | 核心 CSS Token 与实测事实 |
| :--- | :--- | :--- |
| **Light（暖纸默认）** | 主工作区、Strip、Graph | `--plate: #f2e5d1`、`--plate-hi: #fff7e9`、`--bg: var(--plate-hi)`、`--ink: #342a25`、`--dim: #79665a`、`--wine: #7a2e3a`、`--sage: #75956c`、`--forest: #3f5548`（`host-surface.css:35-145`）。 |
| **Dark Graphite（现役唯一可选暗色）** | 主工作区、Strip、Graph | `:root[data-theme="dark"]`：`--dark-bg: #1a1a1a`、`--dark-panel: #1a1a1a`、`--dark-raised: #3d3d3d`、`--dark-well: #1d1d1d`、`--dark-border: #545454`、`--dark-text: #c5bfb5`、`--dark-in: #3c759b`、`--dark-out: #985968`（`host-dark-themes.css:8-48`）。 |
| **Dark Slate & Dark Carbon** | 已定义 CSS，**当前入口锁死** | `host-dark-themes.css:1360-1437` 完整声明了 `[data-dark-palette="slate"]`（冷灰蓝 `#1f242b`）与 `carbon`（深碳 `#1c1d1f`）；但 `ChloraTheme.validPalette()`（`host-theme.js:36-47`）与 `HostShell::validatedDarkPalette()`（`HostShell.h:2874-2880`）均忽略参数返回 `"graphite"`，且 `#settingsDialog` 无 `#settingDarkPalette` 控件。 |
| **Archived Foundry** | 已废弃归档 | `host-foundry-themes.css:1-752` 标注 `DISABLED in product builds`，未在 `HostWebChrome.h` 与 `host-surface.html` 加载。 |
| **DarkRoom Deep Graphite & File Browser** | 隔离表面 | DarkRoom Quick Sidebar 强锁 `--qs-surface: #181a1d`、`--qs-surface-alt: #202328`（`host-quick-sidebar.css:1787-1820`）；File Browser 拥有 `irLoader`/`audioSource` Light+Dark 4 套独立色板 + `ir-import` Light (`#f1dbdc`)/Dark (`#3d3b3b`)（`host-file-browser.css:21-166`）。 |

![Light 主题](../assets/samples/themes/theme-light.png)
![Dark Graphite 主题](../assets/samples/themes/theme-graphite.png)
![Dark Slate 主题](../assets/samples/themes/theme-slate.png)
![Dark Carbon 主题](../assets/samples/themes/theme-carbon.png)

---

## 2. 顶部栏 (`.topbar`, `host-surface.html:391-438`, `host-surface.css:524-620`)

`.topbar` 位于 `.app` 顶部行（CSS `44px` 高，对比 `HostLayout::kHeaderChromeH = 42`），采用 3 列 Grid `minmax(0, 1fr) auto minmax(0, 1fr)`，`padding: 5px 10px`。

| 区域 | 控件 / Selector | 交互与次级菜单 | 触发动作 / 后端事件 |
| :--- | :--- | :--- | :--- |
| **Left Brand** | `#openSettings` (`button.brand.settings-brand`, `L393`) | **Strip / 非 Graph 模式**：左键直开 `#settingsDialog`。<br>**DraftRoom (`graph`) 模式**：左键弹出 `.ctx-brand-menu`（`L8927-8937`），含 **2 项**：`Settings`、`Cheat Sheet`。 | `openSettingsDialog()` / `openCheatSheetDialog()` |
| **Center Switcher** | `#instanceToggle` (`button.instance-toggle`, `L396`) | **正常态**：左键显隐 `#instanceMenu`（带 `320ms/220ms` 缩放动画及弹簧悬停气泡 `#instanceHoverBubble`）；**右键**：Patchbay 弹 `showPatchbayProjectMenu`，Standalone 弹 `showInstanceProjectMenu`。<br>**DarkRoom 锁定时** (`isDarkRoomInstanceSwitcherLocked()`, `L9239-9247`)：拦截点击并切换 `ChloraRepair.toggleCacheMenu()`。 | `setInstanceMenuOpen()` / `ChloraRepair.toggleCacheMenu()` |
| **Instance Menu 3 列列表** | `#instanceList` (`L402`, `L51863-51980`) | 三栏横向排列：`Chloe instances`（点击选中，All Graphs 下平移聚焦 Band）、`Calibration`（点击切换；**右键 / `Shift+F10` / `ContextMenu`**：`Rename…`、`Close graph`、`Delete graph`、`New calibration graph…`）、`Standalone projects`（点击切换；**右键 / `Shift+F10` / `ContextMenu`**：`Rename…`、`Close project`）。 | `selectSession` / `patchbaySelectProject` / `routeAttach` / `patchbay{Rename,Close,Delete}Project` / `fileGraph{Select,Rename,Close}Project` |
| **Instance Menu 底栏与内联表单** | `#toggleStackedCanvas` (`L404`), `#newPatchbayProject` (`L409`), `#newInstanceProject` (`L410`), `#openInstanceProject` (`L411`), `#instanceProjectForm` (`L413-420`) | `#toggleStackedCanvas` 开关 All Graphs 复合画布；`＋ New calibration…` / `＋ New project…` 展开 `#instanceProjectForm`（`#instanceProjectName` 最大 120 字符 + `#cancelInstanceProject` + `#commitInstanceProject`）；`Open project…` 唤起工程选择器。 | `editPatchbayProject` / `editInstanceProject` / `patchbayNewProject` / `fileGraphNew` / `fileGraphOpen` |
| **Right Mode Group** | `.mode-group` (`L425-429`): `[data-value="strip"]`, `[data-value="graph"]`, `#audioRepairMode` (`data-value="repair"`) | 滑动胶囊切工作区；Patchbay 非 All Graphs 且非 DarkRoom 时整组隐藏（`host-surface.css:551`）；`skipStripGraphOnly` 开启时隐藏 `strip`。 | `emit("setMode", { mode })` (`L5682-5688`) |
| **Right HUD（多隐藏）** | `#toggleNativeGpuGraph` (`L430`), `#hudInChannels` (`L432`), `#hudOutChannels` (`L435`), `#status` (`L436`) | `#hudInChannels`/`#hudOutChannels` 在 Graph 下强制 `hidden = true`（`L6801-6811`）；`#toggleNativeGpuGraph` 硬编码 `hidden style="display:none"`；`#status` CSS `display: none`。 | — |

---

## 3. 左侧插件浏览器 (`#libraryRail` → `#pluginBrowser`, `host-surface.html:441-464`)

展开态宽 `clamp(170px, 18vw, 280px)`，全折叠态宽 `40px`（`.library-rail.all-collapsed`, `host-surface.css:940-965`）。

| 控件 / Selector | 位置 | 交互 / 次级菜单 / 快捷键 | 触发动作 |
| :--- | :--- | :--- | :--- |
| `#toggleBrowser` (`‹`) | `L445` | 快捷键 `P`，折叠/展开插件面板。 | `setBrowserCollapsed()` (`L9951-9958`) |
| `#pluginFilter` (`input[type="search"]`) | `L448` | 实时词元过滤，Graph 下并搜 Built-in 节点；IME composition 保护；`Esc` 首按清空，次按退焦到安全候选控件（`L10028-10052`）。 | `schedulePluginRender()` |
| `#rescanPlugins` (`↻`) | `L448` | 左键增量扫描；`Alt+Click` / `Cmd+Click` 全量重扫；**右键菜单**：`"Clear scan cache and rescan all folders"`（`L10060-10063`）。 | `emit("rescanPlugins")` / `emit("fullRescanPlugins")` |
| `#openPluginFile` (`＋`) | `L448` | 打开 `.vst3`/`.component`/`.clap` 选择器。 | `emit("openPluginFile")` (`L10064`) |
| `.group-row` (`VENDOR` / `CHANNELS`) | `L449-452` | 分组方式滑块切换（延时一帧以保滑块动画）。 | `emit("setPluginGrouping", { by })` (`L9964-9979`) |
| `#pluginFormatRow` (`ALL`/`VST3`/`AU`/`CLAP`) | `L453-458` | 仅当检测到 AU 或 CLAP 支持时显现。 | `syncPluginFormatFilterRow()` (`L10380-10410`) |
| `#pluginList` (`.plugin-group` + `.plugin-row`) | `L459` | 手风琴展开（500ms 错峰 reveal）；行单击选中（`emit("selectPlugin")`）、双击加载（`emit("loadPlugin")`）、左键拖拽至 Mixer/Graph、**右键弹出通道布局菜单 `showPluginChannelMenu`**（`L4640+`: `Clear memory (N ch)`、`Auto / factory layout`、`✓ N ↔ N · processed`、候选声道宽度），同步发起 `emit("queryDragChannels")`。 | `bindPluginRows()` (`L10227-10298`) |

---

## 4. 右侧 Quick Sidebar 壳体 (`.chlora-quick-sidebar`, `host-quick-sidebar.js:2076-2758`, `.css:11-398`)

![Quick Sidebar 展开态](../assets/samples/host-shell/quick-sidebar-open.png)
![Quick Sidebar 动效中间帧](../assets/samples/host-shell/quick-sidebar-animating.png)
![Quick Sidebar AVB / Milan 标签页](../assets/samples/host-shell/quick-sidebar-avb-tab.png)
![Quick Sidebar AES67 / NMOS 标签页](../assets/samples/host-shell/quick-sidebar-aes67-tab.png)
![Quick Sidebar VBAN 标签页](../assets/samples/host-shell/quick-sidebar-vban-tab.png)
![Quick Sidebar WebRTC 标签页](../assets/samples/host-shell/quick-sidebar-webrtc-tab.png)

仅在 `body.surface-graph` 且非 Preset 截屏时显示；收起态贴右缘仅露出 `--qs-rail-w: 24px` 垂直脊柱，展开态抽屉宽 `--qs-drawer-w: clamp(284px, 22vw, 320px)`（DarkRoom 覆盖为 `280px`）。

- **脊柱 Rail (`.qs-spine-rail`)**：展开/折叠键 `[data-qs-toggle-btn]`（快捷键 `N`）+ 5 个垂直 Tab 按钮（均带 `.qs-spine-dot` 告警/状态指示点）：
  1. `Settings` (`#qsSpineTabSettings`)
  2. `AVB` (`#qsSpineTabAvb`)
  3. `AES67` (`#qsSpineTabAes67`)
  4. `VBAN` (`#qsSpineTabVban`)
  5. `WEBRTC` (`#qsSpineTabWebRtc`)
- **公共顶栏 (`.qs-header`, `height: 40px`)**：标题 `[data-qs-header-title]`、`Recover`（`[data-qs-aes67-recover]`，AES67 异常显示）、`Refresh`（`[data-qs-refresh]`）、`Close`（`[data-qs-close]`，`N` 键）。
- **Tab 1 — `Settings` (`#qsPaneSettings`)**：
  - *Audio*：Takeover Route 下拉 + `Start Takeover` / `Stop Takeover` + TCC 权限提示框（`Copy Settings Path`）；App Inputs 状态列表；`Clock mode`（Follow Primary / Fixed Hub Rate）；`Master clock`（Auto Hardware First / Local Hardware AVB / Network PTP / Internal）；`Sample rate` / `Hub rate`；`Buffer size`；`ASRC`（Realtime 64-tap / Mastering 128-tap）；AVB / AES67 跳转摘要行（点击切至对应 Tab）。
  - *Audio Bridge*：`Capacity` 状态、`Rate lock` 开关 (`[role="switch"]`)、`Locked rate` 下拉、`Buffer range`（min – max 内联双选）。
  - *Footer*：`Theme` 2 段滑块（`Light` / `Dark`）+ `All Settings…`（打开 `#settingsDialog`）。
- **Tab 2 — `AVB` (`#qsPaneAvb`)**：NIC 切换器 + Stale 状态 `Refresh`；3 子标签页：**`Clock`**（`Rate` + `Apply`、`Sync all` + `Sync`、Device Clocks 列表、折叠 `Virtual Audio` 表单 NIC/Streams/Ch/Max rate + `Apply`）、**`Devices`**（手风琴设备列表）、**`Snapshots`**（`Export` / `Copy` / `Download`、`Force` 复选 + `Restore`、折叠 `Raw JSON` 文本框）。
- **Tab 3 — `AES67` (`#qsPaneAes67`)**：4 子标签页：**`Clock`**（`Enabled` 开关、`Preset` 5 档、`Profile`、`Format` Sample rate + Encoding、`Primary NIC`、`Channels` 8..512ch、折叠 `Advanced & PTP` [Level / PTP profile / Packet / PTP role / 多选 `Backup NICs` 下拉框 / Domain / Priority1 / Delay asym] + `Retry Bind`）、**`Streams`**（This Mac + 远端流）、**`SDP`**（RTSP Host/Port/Path + `Fetch RTSP`、`Copy Local SDP` / `Copy`、折叠 `Manual SDP Paste / Preview` + `Import SDP`）、**`NMOS`**（`NMOS Node` 开关 + HTTP Port + 折叠 `IS-08 Map`：Prev / Next / `1:1` / `Apply`）。
- **Tab 4 — `VBAN` (`#qsPaneVban`)**：`Enable` 开关 + UDP Port + `Ping`、`Interface` 下拉；3 子标签页：**`Streams`**（Dir + Name + IP + Fmt + Ch + `+ Add` + 流列表）、**`Nodes`**（节点发现列表）、**`MIDI · TXT`**（Target stream & IP:Port、VBAN-MIDI Type/Ch/D1/D2 + `Send`、VBAN-TEXT + `Send`、Monitor + `Clear`）。
- **Tab 5 — `WEBRTC` (`#qsPaneWebRtc`)**：2 子标签页：**`Sessions`**（`WHIP TX` / `WHEP RX` 切换、Endpoint/Auth/ICE/Profile/Transport/Buffer/Channels + `Connect`、活动会话列表）、**`Listen`**（`Enable` 开关 + Port 8443、Profile、Channels + `WHIP In` 勾选、Transport、Buffer、Auth、Bind/Host + URL `Copy`）。

---

## 5. 设置弹窗 (`#settingsDialog`) 与 Preset 库弹窗

![Settings 设置弹窗](../assets/samples/host-shell/settings-modal.png)
![Settings Storage 与 MCP 区块](../assets/samples/host-shell/settings-storage-section.png)
![Preset 库弹窗](../assets/samples/host-shell/preset-library-modal.png)

`.reference-dialog` 基准宽 `700px`，圆角 `18px`，动态由 `fitReferenceDialog()`（`host-surface.html:8185-8191`）按当前 UI 缩放夹紧窗口边界。所有 `<select>` 均由 `ChloraTypography.mountPickers()` 接管为自定义 `.font-picker` 菜单。

| 分组 (`host-surface.html:872-956`) | 控件 / ID | 选项 / 范围 / 交互 | 后端事件 |
| :--- | :--- | :--- | :--- |
| **1. Appearance** | `#settingThemeMode`, `#zoom`, `#settingTitleFont`, `#settingBodyFont` | Theme (`light`/`dark`)、UI scale (`75%–175%`)、Title font (12 种)、Body font (13 种，含 `original`)。 | `setThemeMode`, `setZoom`, `setTitleFont`, `setBodyFont` |
| **2. Window & Graph** | `#settingAlwaysOnTop`, `#settingSkipStripGraphOnly`, `#settingConsoleWidth`, `#settingCableDeadZone`, `#settingRenderScale` | 置顶开关、跳过 Strip 开关、通道宽度 (`48/56/64/80/96/112px`)、线缆死区 (`0/16/32/64px`)、分析器渲染分辨率 (`0.5×–3×`)。 | `setAlwaysOnTop`, `setSkipStripGraphOnly`, `setRenderScale` 等 |
| **3. Unified channels** | `#settingUnifiedEnabled`, `#settingUnifiedFamily`, `#settingUnifiedOrder`, `#resetUnifiedOrder` | 开关、Atmos 9.1.6 / Auro 3D 13.1、可拖拽及 `ArrowLeft/Right/Home/End` 排序槽、`Reset this family`。 | 持久化 Unified 声道映射 |
| **4. Plug-in folders** | `#settingPluginFolders`, `#addPluginFolder`, `#addAuPluginFolder`, `#addClapPluginFolder` | VST3 / AU / CLAP 路径列表（含单行移除）与 `Add folder…`。 | `addPluginFolder` (`VST3`/`AU`/`CLAP`) |
| **5. Blocked plug-ins** | `#settingPluginBlacklist`, `#settingPluginBlacklistScanStatus` | 黑名单滚动区，支持单条 Unblock 解除锁定。 | Unblock 插件事件 |
| **6. Graph presets** | `#chooseGraphPresetFolder`, `#openGraphPresetFolder`, `#refreshGraphPresetFolder` | `Choose…` / `Open` / `Refresh`（`.chlora-preset` 目录管理）。 | `chooseGraphPresetFolder`, `openGraphPresetFolder`, `requestGraphPresets` |
| **7. IR Banks** | `#settingIrBankFolders`, `#chooseIrBankFolder` | IR Bank 目录列表 + `Add folder…`。 | `chooseIrBankFolder` |
| **8. Integration** | `#settingMcpEnabled`, `#settingMcpPath`, `#copyMcpPath` | 启停本地 MCP UDS 服务、复制 socket 路径。 | `setMcpEnabled`, `copyMcpSocketPath` |
| **9. Storage** (`host-storage.js`) | `#refreshStorage`, `#storageSortDisk`, `#storageItems`, `#storageMenu`, `#storageConfirmation` | 刷新、Disk 降序/升序、三级树（Projects / Masks / Active Audio / Unused Audio）；**右键或菜单键弹 `#storageMenu`**：`#storageMenuClearCache`（清除可重建缓存）、`#storageMenuTrash`（切到 `#storageConfirmation`：`#storageCancelTrash` / `#storageConfirmTrash`）、`#storageMenuReveal`（Reveal in Finder）。 | `HostStorageController` 文件管理动作 |

---

## 6. Cheat Sheet 弹窗 (`#cheatSheetDialog`, `host-surface.html:958-1055+`)

![Cheat Sheet 弹窗](../assets/samples/host-shell/cheat-sheet-modal.png)

- **顶栏控件**：标题 `Graph · Cheat Sheet`、关闭按钮 `[data-close-reference]`、视图滑块 `#cheatSheetViewSwitch`（`OVERVIEW` / `DETAILS`）、搜索框 `#cheatSheetFilter`（按 `Esc` 若有检索词则先清空并回滚顶部，空时关闭弹窗 `L9005-9020`）。
- **导航列表**：`#cheatSheetOverview` 卡片视图与 `#cheatSheetModules` 左侧栏共 **27 个模块跳转键**：`Global`, `Group & Comment`, `Cable & Pin`, `Preset`, `Snake`, `Merge`, `Router`, `Align`, `Fanout`, `File Source`, `Playback`, `DarkRoom`, `Device I/O`, `Chloe Input`, `App Input`, `AoIP & Network`, `Monitor Bus`, `Level Meter`, `Jelly`, `Spectrogram`, `LFE Spectrum`, `LFO`, `IR Loader`, `Meris`, `Plug-in`, `Stack`, `I/O & Meters`。

---

## 7. 内置文件浏览器 (`#chloraFileBrowser`, `host-file-browser.js`, `host-file-browser.css`)

![内置文件浏览器](../assets/samples/host-shell/file-browser-modal.png)

顶层非模态/模态复用 `<dialog id="chloraFileBrowser" class="cfb-dialog">`（默认 `browser` 视图可拖 `46px` 标题栏且可调大小 `640×440 .. 1600×1040`；`ir-import` 视图切换复用同一窗口，具体细节见 [native-file-pickers.md](native-file-pickers.md)）。

- **Header 与导航条 (`L983-1006`)**：`#cfbCloseBtn`、后退 `#cfbBackBtn`（`Cmd+[`）、路径输入 `#cfbPathInput`（`Cmd+Shift+G` / `Cmd+L`）、刷新 `#cfbRefreshBtn`（`Cmd+R` / `F5`）、Save 模式文件名框 `#cfbSaveNameInput`。
- **左栏 (`Locations` + `Quick Access`)**：系统 Places + 用户收藏夹 `.cfb-place-btn`，支持右键加入/移除 Quick Access。
- **中栏 (`Files`)**：排序按钮 `Name`/`Size`/`Modified`（`button[data-sort]`）；文件行 `.cfb-row`（含解析弹簧选区/悬停气泡、多选 `Cmd+A`/`Space`）；在 `irLoader` 多选音频文件时选中行呈现拷贝数徽章 `.cfb-copy-badge`（`×N`，点击弹子菜单）；TCC 权限受阻时显示 `#cfbGrantAccessBtn`（`Grant Access…`）。
- **右栏 (`Current path`)**：祖先路径树 `.cfb-tree-btn` + SVG 1px L 型连线。
- **内联确认行与底栏 (`L1054-1069`)**：`#cfbNewFolderRow`（`#cfbNewFolderInput` + `#cfbCreateFolderBtn` + `#cfbCancelFolderBtn`）、覆盖确认行 `#cfbOverwriteRow`（`#cfbKeepEditingBtn` + `#cfbConfirmExistingBtn`）、Footer（`#cfbNewFolderBtn`、状态文 `#cfbStatus`、主按钮 `#cfbOpenBtn`）。
- **右键上下文菜单 (`.cfb-ctx-menu`)**：`Show in Finder`、`Move to Trash`、`Add/Remove Quick Access`，以及 `irLoader` 多选音频时的 **Import copies 二级菜单 (`.cfb-ctx-submenu`)**（预设 `1, 2, 3, 4, 6, 8, 12, 16` + 自定义数字输入 `.cfb-ctx-custom-input` `[1..128]` + `.cfb-ctx-custom-ok`）。

---

## 8. 原生菜单栏、账户窗 (`ChloraAccountWindow`) 与 `ui-app` 控件对照

1. **原生 macOS 菜单栏 (`HostShell::installNativeMenuBar`, `HostShell.h:966-1069`)**：
   - 包含 `Chlora`（`Quit Chlora` `Cmd+Q`）、`File`（`New standalone project` `Cmd+N`、`Open standalone project…` `Cmd+O`、`Save Project` `Cmd+S`、`Load ADM / WAV…`、`CoreAudio Devices…`、`Close project`、`Chlora Account…`）、`Edit`（`Undo` `Cmd+Z`、`Redo` `Cmd+Shift+Z`、`Cut`/`Copy`/`Paste`）、`View`（`UI Scale 75%–175%`、`Zoom In/Out/Actual Size` `Cmd+=/-/0`、`Select All` `Cmd+A`、`Always on Top`、`MCP Control`、`Copy MCP Socket Path`）、`Window`（`Minimize` `Cmd+M`、`Zoom`、`Toggle Full Screen` `Ctrl+Cmd+F`）、`Help`（`Export Diagnostics Bundle…`、`Reveal Host Log in Finder`、`About Chlora`）。
   - **重要分叉缺陷**：`HostShell::installNativeMenuBar()` 完全覆盖了 `ChloraAppKitBridge.mm:1548-1660` (`makeDefaultChloraMenuBarSpec`)，导致实际菜单丢失 `Settings… (Cmd+,)`、`Close Project (Cmd+W)` 及整个 `Audio` 菜单，且 ID 命名不一致（`file.new` vs `file.newProject`、`view.scale.100` vs `view.scale100`、`view.mcpToggle` vs `view.mcpControl`）。
2. **账户登录窗 (`ChloraAccountWindowMac.mm:350-550`)**：
   - 固定尺寸 `440×304` pt（`kCornerRadius = 4.0`），奶油色 Aqua 外观；未登录态呈现 `Email or username`、`Password` 输入框、`Sign in` 主按钮与 `Create account` 次按钮；已登录态隐藏输入框，切换为 `Refresh access` / `Sign out` 与底部 `Account centre`（admin 角色为 `Manage licences`），后台 30s `NSTimer` 校验 + 15 分钟连续离线宽限。
3. **次代 `ui-app` 壳体顶栏 (`host/web-shell/ui-app/src/components/TopChromeBar.tsx`)**：
   - 左侧集成 Brand 与 5 模式胶囊（`STRIP` / `DraftRoom` / `DarkRoom` / `Meris` / `Patchbay`）；中置 `#instanceToggle` / `#instanceMenu` 直接内置全局 `Bypass`、`Undo`/`Redo`、MCP/Scan 状态徽标、`Chloe Sessions`、`Standalone Projects`（内联 Rename / Confirm-Delete）与 `All Graphs` Switch；右侧包含 `IN`/`OUT` HUD、`Undo`/`Redo`、4 色域 Radio（Light/Graphite/Slate/Carbon）与 `Settings`。当前仅用于 `chlora_native_shell_verify`。
