# 原生与内置文件选择：模式、外观与生命周期

> 层级：L1 任务（冲突顺序见 [SKILL.md](../SKILL.md)）。Chlora 现已移除全部历史 JUCE `PickerWindow` / `HostIrFileChooser` / `HostIrFileBrowser` 实现；主路径为**零 JUCE 内置 WebUI 文件浏览器（`HostFileBrowserBackend.h` + `host-file-browser.{js,css}`）**，辅以 **`ChloraAppKitBridge` 系统原生 `NSOpenPanel` / `NSSavePanel`** 回退与直调路径，不可与旧文档或 `host-browser.html` 混淆。

---

## 1. 按任务选 Owner 与模式

| 任务 | 现行入口、工厂与模式 | 禁止套用 / 边界 |
| :--- | :--- | :--- |
| **IR Bank / Matrix 导入** | `ChloraIrLoaderUI.beginGroupImport` → `requestGraphIRGroupImport` → `IrRouterMatrixMain.inc:431` (`openIrBankMenu`) / `:337` (`openIrMatrixPicker`) → `MainComponent::launchBuiltInFilePicker` → `PickerOptions::irBank(bankRoot)` / `PickerOptions::irMatrix()` | 非多选 WAV；不保留窗口进入逐通道 Import 视图；注意 `PickerOptions::irMatrix` 当前硬编码了中文标题 `"配套矩阵路由"`（`HostFileBrowserBackend.h:90`，待本地化修正）。 |
| **IR WAV 导入与通道 Mapping (`ir-import`)** | `NativeFilePickerOptions::irWav()` / `PickerOptions::irWav()`（`multipleSelection=true`, `retainForIrImport=true`, `paletteRole="irLoader"`）→ 用户提交音频后，`host-ir-loader.js:1740-1747` 调用 `ChloraFileBrowserWindow.showIrImport(...)` 将同一个 `<dialog id="chloraFileBrowser">` 切换为 `[data-view="ir-import"]` 完成通道映射，支持多选拷贝计数 `×1..128`（`.cfb-copy-badge` / `.cfb-ctx-submenu`） | 不可新建叠加模态框盖在文件浏览器之上（若 `ChloraFileBrowserWindow` 不可用才降级 `.iri-fallback-dialog`）；不可将 WAV 选文件流程跳过 `retainForIrImport` 检查。 |
| **Audio Source / Output / Project / Plug-in / Folder** | 使用 `HostFileBrowserBackend.h`（或 `NativeFilePickerOptions` 转 `.toBuiltInOptions()`）对应静态工厂：<br>• `audioSource()`（`paletteRole="audioSource"`, 单选, 记住目录）<br>• `audioOutput()`（`paletteRole="audioSource"`, `saveTarget=true`, `canCreateDirectories=true`, `rememberSelection=false`）<br>• `project()`（`paletteRole="irLoader"`, `*.filegraph`, 单选）<br>• `plugin()`（`paletteRole="irLoader"`, `*.vst3;*.component;*.clap`, `packageExtensions={"vst3","component","clap"}`）<br>• `folder(title)`（`paletteRole="audioSource"`, `directoriesOnly=true`, `canCreateDirectories=true`） | 共享同一后端与 `<dialog>` 不代表过滤、多选、保存提示、包展开（`isPackage`）或完成策略相同；必须严格调用匹配任务的工厂。 |
| **系统原生 Finder 面板回退与直调** | `MainComponent::launchSystemNativeFilePicker`（`host/app/MainComponent.h:317`）→ `chlora::appkit::showOpenDialogAsync` / `showSaveDialogAsync`（`host/app/ChloraAppKitBridge.h/.mm`），当 `onWebFileBrowserState` 未就绪或用户通过 `fileBrowserFallbackSystem` 显式切换系统面板时触发 | 系统原生 `NSOpenPanel` / `NSSavePanel` 支持 macOS security-scoped bookmarks，但不承载 `ir-import` 内嵌视图与 `×N` copy counts。 |

---

## 2. 外观色域、排版与动效规范

- **独立隔离 4+2 色板（`host/web-shell/ui/host-file-browser.css:21-166`）**：禁止套用宿主常规 `--dark-bg` 或 Graph 节点色作为列表选区，必须严格按 `data-palette-role` 与暗色主题隔离：
  - `irLoader` Light：`--cfb-paper: #fff7e9` / `--cfb-accent: #8e344d` / `--cfb-selection: #e7c0ca` / `--cfb-secondary: #276b57`
  - `irLoader` Dark (`html[data-theme="dark"]`)：`--cfb-paper: #242322` / `--cfb-accent: #ee9fb5` / `--cfb-selection: #613e4b` / `--cfb-secondary: #83d0ad`
  - `audioSource` Light：`--cfb-paper: #eef0dc` / `--cfb-accent: #81522b` / `--cfb-selection: #d4cab2`
  - `audioSource` Dark：`--cfb-paper: #3d3d3d` / `--cfb-control: #1a1a1a` / `--cfb-accent: #c5bfb5` / `--cfb-selection: #1d1d1d`
  - `data-view="ir-import"` 视图色板：Light `--iri-paper: #f1dbdc` / Dark `--iri-paper: #3d3b3b`
  - 注：`host-file-browser.css:61-81,141-151` 遗留的 `html[data-theme="foundry-dark"]` 及 `[data-dark-palette="slate/carbon"]` 选择器当前不会命中。
- **排版继承（`IR-NATIVE-FONT-01`）**：标题栏、栏目头（Locations/Quick Access/Current path）、`Name` 表头、`File name` 标签与主按钮绑定 `--font-title`；路径输入框、列表行、Size/Modified、祖先树、状态栏与上下文菜单绑定 `--font-detail`（`host-file-browser.css:1-10`）。
- **物理动效（已迁入 `host/web-shell/ui/host-file-browser.js`）**：
  - 窗口开合：smoothstep 打开 `320ms`（`Y+6→0`）、关闭 `220ms`（`Y 0→4`）、目录切换 dissolve `200ms`；
  - `MotionValue` 解析弹簧：普通阻尼 `ω = 30.0, ζ = 1.0`（`SelectionLayer`），弹性 `ω = 32.0, ζ = 0.72`（`HoverBubble` 缩放 `0.94→1.0`）；
  - 自动隐藏 `6px` 滚动条（静止 `650ms` 后 `200ms` smoothstep 淡出）；尊重 `prefers-reduced-motion: reduce`。

---

## 3. 事务链、状态防重放与验证入口

- **前后端协议链**：
  - `MainComponent::launchBuiltInFilePicker` → `HostFileBrowserBackend::launch` (`HostFileBrowserBackend.h:253`) 递增 `nextSessionId_` 并通过 `onStateChanged` 推送 JSON 至 `window.ChloraFileBrowserUI.applyState(rawState)`；
  - 用户操作经 `emitEvent("mcHostChrome", { action: "fileBrowser*", serial, sessionId, ... })` 回到 `HostShell.h:1308` → `MainComponent::handleFileBrowserWebAction` → `HostFileBrowserBackend::handleWebAction`（支持 `Sync/Cancel/Navigate/Parent/Back/Forward/DismissOverwrite/Refresh/GrantTcc/Select/Sort/Filter/AddQuickAccess/RemoveQuickAccess/RevealInFinder/MoveToTrash/CreateFolder/Submit/FallbackSystem`）；
  - 收藏夹持久化由 `HostQuickAccessStore`（`host/app/HostQuickAccessStore.h`）写入 `~/Library/Application Support/MC Host/IR Browser Locations.json`。
- **单次消费与生命周期安全**：`HostFileBrowserBackend::handleWebAction` 在首层校验并丢弃非当前 `active_->sessionId` 的迟到前端包（`HostFileBrowserBackend.h:361-374`）；`PickerHandle::cancel()` 与 `MainComponent` 析构均执行原子取消并清空回调；`IrRouterMatrixMain.inc:365-377` 通过 `irMatrixSerial_` + `isolatedLoadAlive_` + `irMatrixTargetCurrent(target)` 保证取消或选取仅消费一次，过期目标必须拒绝。
- **验证入口**：
  - C++ 后端与生命周期：`tests/host_ir_file_browser_verify.cpp`、`tests/host_ir_picker_lifecycle_verify.cpp`、`tests/host_ir_group_main_verify.inc`
  - WebUI 拷贝数与 Import 模态切换：`tests/host_ir_file_browser_copies_verify.mjs`、`tests/host_ir_import_composed_browser_verify.mjs`、`tests/host_ir_import_mode_visibility_browser_verify.mjs`
