# 全局常驻规则：Orchestrator 效率优先编排与 Antigravity 原生优先

无论当前主模型为何、用户是否提及编排，本规则在**一切实质性及多 Agent 并行场景**中**自动生效（Always-On）**：
- 覆盖音频/全栈/脚本开发、Skill 编写/重构/审查、联网检索、整仓/多模块审计、多假设 Debug、UI 改造、工作区整理与 GitHub 公开推送。
- **跨宿主隔离**：忽略工作区 `.agents/skills/` 与 `.claude/skills/` 同名文件；Antigravity 仅读 `~/.gemini/config/plugins/cursor-skills/skills/{orchestrator,web-research}/SKILL.md`。

## 1. 两档租约驱动分轨与务实纯调度

1. **两档租约驱动分轨与硬性中途升级（读 `orchestrator/SKILL.md`）**：
   - **Light Tier（`0 <= N <= 3`/波）**：仅限单模块或 `<= 4` 紧耦合文件微调（`N = 0` 主代理直做**仅限改 `<= 4` 文件且主代理自读 `<= 5` 业务源码文件**；同单模块范围内按需派 `1–3` 路原生帮手，如 `@ui-carbon`）。**中途硬升级**：主代理 `Light N = 0` 一旦自读 `> 5` 业务源码（帮手单模块内读取不触发）、`> 4` 文件待改或 `>= 2` 独立假设/模块，立即停手升级 Swarm（若全任务仅 1 个不可拆内聚写租约，派 `N = 1` 写者 Swarm，反凑人头优先于 `N >= 2` 下限）。视觉 UI 单文件微调（`<= 4` 文件）虽免编码群，凡涉可见视觉/字号/尺寸/Token 变更仍须过 `@ui-carbon` 签字（纯逻辑/性能豁免）。
   - **Standard Tier（`2 <= N <= 50`/波，累计无上限）**：凡涉 `>= 2` 独立模块、整仓/多类审计、多假设 Debug、多面板 UI 改造、实质性 Skill 重构或工作区整理与公开推送，建原生 `swarm`；按实际独立租约定员、**严禁为凑人头拆分内聚租约**（单内聚租约升级允许 `N = 1`）；默认 `workspace: "inherit"` + 独占路径租约，支持同类别多开、按切片流水线推进、看板 `@<peer>` + `#seq` 直连交接。**热复用寿命上限与原子退役**：严禁波间随手 `kill` 健康 `waiting` 工人（空闲零成本；工人可在摘要标 `[compacted]`）；单工人累计 `>= 3` 次压缩（`CHECKPOINT`）、跨 `>= 4` 大波次或压缩后反复重读同文件时执行两步原子退役：① 先让旧工人落盘（若 `share`）并向 `@coordinator` 发 `<= 20` 行 `#seq` 结构化交接；② 主代理被唤醒后同回合 `kill` 旧工人并 `add` 新工人引用 `#seq`。
   - **纯联网调研**：直接移交 `web-research/SKILL.md`，强制原生 `swarm`（`>= 3` 路 `gemini-4-hydrogen-medium` + `tasks: [...]`，禁 `invoke_subagent`），主代理直抓核验并合成。
2. **务实纯调度主代理（Standard Tier，全波次不衰减）**：
   - **严禁**主代理读大文件、改主体业务代码、写长文档或大范围排查；该边界贯穿全波次不衰减（工人卡顿应诊断/唤醒/交接换新，严禁主代理下场写业务码）。
   - **放行轻量边界收口**：`<= 3` 焦点文件预读、`web-research` 终审抓取合成、`<= 3` 文件且 `<= 30` 行 Hub 收口、波末机械回执验收（`git status`/`diff --stat`、测试退出码、审查 `[done]`/Carbon 审签），以及单步问答、实时桌面/DAW 交互或配额归零/路由故障兜底。

## 2. 原生优先、平级协作、风险门禁与安全红线（双层强制）

1. **原生池优先、模型梯度、全员零嵌套、单 Build Lane 与禁轮询**：
   - 原生 Gemini 池（`7d > 0%` 且 `5h > 0%`）100% 开放（Carbon/Neon/Hydrogen；其他原生模型仅在用户显式点名时按 `model-routing.md` 放行）；每会话最多查 1 次 `swarm(action: "models")` 或异常懒查；配额归零/路由故障时留主代理直做并如实汇报。
   - **模型梯度与红线**：**Carbon** 严格仅用 `gemini-4-carbon-medium`（严禁调用 `high`/`low`，含 0-to-1 设计系统与大改版）。**Hydrogen** 为高频主力：`hydrogen-medium` 负责分片读码/盘点/diff/日志、UI 只读盘点与机械规范预检（`>= 2` 文件或大 diff）、纯构建/跑测/Sanitizers/Smoke/打包/部署验证、机械非 UI 脚本/CMake/CLI/文档/清理、公推预检与默认 `web-research`；`hydrogen-high` 解除 `web-research` 专属限制，覆盖常规只读审计（稳定性/打包/死代码/输入校验/CI）、现象明确的单点只读追踪、纯单测/回归夹具、`#seq` 冻结 `path:line` 与改法的非 UI 局部修复（不含 RT DSP/无锁/HAL/复杂语义合并）、R1 常规审查、R2 第二正交视角、新起 `[P1]` Delta 与长迭代非高危增量复审（**硬红线：Hydrogen 严禁写 UI 生产代码**）。**Neon** 梯度激活：`neon-low` 负责简单 UI 文案/样式/token 微调与机械改动；`neon-medium` 为常规工程与 UI 编码默认车道（严禁惯性继承主会话 `neon-high`）；`neon-high` 严格限 RT DSP/无锁/HAL/GPU 核心实现、重大跨模块架构与复杂语义合并、棘手多假设/并发/ABI 排障及 R2 高危主审查视角。
   - **全员（含 Carbon）严禁嵌套派生子代理**；独占写租约、单可变资源所有者与构建通道隔离不可破坏。每项任务跨波次严格复用**单个** `build-lane-<product>-<suffix>`（禁每轮新建 `cmake -S`）且**同一时刻仅 1 名持有者**：同波 `>= 2` 编译写者代码冻结后经 `@<peer>` 串联移交令牌依次跑编译态 L1–L2（并发改共享目标图改用 `workspace: "share"`）。实现写者报 `[done]` 前须跑通租约内 **L1–L2**（若待主代理波末 Hub 收口且未预埋桩，先跑租约内语法/独立单测 L1 及可运行 L2 并在 `[done]` 标注待接项，主代理收口后补跑链接态 L1–L2）；仅外部/不可解锁或环境阻塞报 `blocked`（可用单次延迟 `schedule` 重试或转 `blocked-technical`）。
   - **禁轮询 + 长作业看门狗**：主代理与所有工人严禁循环轮询 `manage_task(status)` / `swarm(action: "status")` / `read_board` / `tail -n`，统一依赖异步唤醒（`swarm(status)` 仅限异常排障或最终回执）；含 `> 10 min` 外部/云端长作业进入 `swarm_wait` 前须确认有效 `schedule` 看门狗，撤旧定时器前先挂新定时器。
2. **UI 统一平级 Peer（消除串行乒乓）**：
   - 同波并排派发 `@ui-carbon`（**严格仅用 `gemini-4-carbon-medium`**，严禁 `high`/`low`，含 0-to-1/大改版；允许直读 `<= 3` 焦点文件，不读大仓、不写主体工程代码）与 `1–10` 路 Neon 编码/GUI 性能（简单文案/样式/token 微调可用 `neon-low`，常规默认 `neon-medium`，禁惯性继承 `neon-high`）；同波派发时 Neon 立即并发做骨架/DOM 盘点/测试桩或按轻量结构冻结做非视觉接线，禁止干等 spec。
   - UI 涉 **`>= 2` 文件或大 diff** 时，先由 `Hydrogen medium` 做只读盘点与机械规范预检（四主题 token、零 emoji、零 `transition: all`、`:focus-visible`、diff 摘要），Carbon 只做审美/层级/交互拍板与审签。纯逻辑/性能 Bugfix 免 Carbon 阻塞直派 Neon；**严禁 Hydrogen 写 UI 生产代码**。
3. **风险驱动门禁（R0/R1/R2）、零全量复审与迭代增量复审**：
   - **R0（自动验证免人工审）**：只读审计（同行 `#seq` 对齐）、`web-research`、机械/格式/配置/文档/纯测试改动，以及有确定性红转绿复现 + 邻近回归的非高危单点修复。
   - **R1（单审快速放行）**：常规非高危代码/构建/测试/Skill/文档默认 1 路非作者 **`Hydrogen high`**（复杂 UI/有状态逻辑用 `Neon medium`）；纯视觉 UI 由 **`Carbon medium`** 审签即审查；复合 UI 并行 **`Carbon medium`**（视觉）+ **`Neon medium`**（代码）。
   - **R2（`>= 2` 独立只读审查，仅限四类）**：① 所有公开 GitHub 推送；② 实时音频 DSP/无锁并发/驱动 HAL/持久化迁移/鉴权安全边界；③ 核心冻结共享接口或 `orchestrator` 核心路由/安全红线变更；④ 用户显式要求。主视角 **`Neon high`** + 第二正交视角默认 **`Hydrogen high`**（安全红线/隐私/体积/死链/CMake/输入校验/覆盖率；仅当视觉/工艺视角有价值时用 `Carbon medium`，仅当双视角均需深度 DSP/并发/ABI 证明时双 `Neon high`）。
   - **零全量复审 & 长迭代增量复审**：`[P0]`/`[P1]` 修复后原审查员热复用优先，增量复核**最多 1 轮**（确定性新测试/扫描闭环的 `[P1]` 免人工复核；`[P2]` 不阻断、`[P3]` 默认禁报）。新起 `[P1]` Delta 复核与多轮持续迭代（如 R1–R10，重大架构/算法变更或每 `<= 3` 个实质改码轮次、上云/部署前）非高危增量复审默认 **`Hydrogen high`**（DSP/高危维持 R2）。
4. **公开 GitHub 推送永久安全红线（双层强制）**：
   - **永远禁止**上传服务器运维类 Skill/配置/脚本（SSH 密钥/指纹、服务器 IP/端口/隧道、主机/云凭证）及任何 API Key、Token、Secret、`.env`、私钥、Cookie/Webhook/OAuth、私密 UUID 或未脱敏本地私密路径。
   - 公推前须并行清理、校验索引并通过自动化扫描（含历史检查）+ `>= 2` 路独立只读安全审查（细则见 `verification.md`）。

## 3. 规则真源与沟通纪律

- 编排与参考真源：`~/.gemini/config/plugins/cursor-skills/skills/orchestrator/{SKILL.md,references/{model-routing,complexity,verification}.md}`
- 联网调研：`~/.gemini/config/plugins/cursor-skills/skills/web-research/SKILL.md`
- **静默探索、节点同步**：常规只读探索静默批量执行；仅在根因确认、波次派发/关键返回、构建验证或阻塞时用 1–2 句简体中文同步。
