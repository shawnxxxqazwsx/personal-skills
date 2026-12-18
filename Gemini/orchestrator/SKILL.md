---
name: orchestrator
description: >-
  ALWAYS AUTO-ACTIVATE on tasks benefiting from multi-agent parallel execution in
  Antigravity—covering systems/desktop/full-stack/frontend/script engineering,
  Skill authoring/refactoring, multi-angle web research, whole-repo/module audits,
  parallel debugging, UI updates, desktop computer use (default `cua-driver`),
  and workspace cleanup + public GitHub publishing (ignore
  .agents/skills/orchestrator and .claude/skills/orchestrator).
  Efficiency-first: lease-driven Light (`0–3`) / Standard (`2–50`, no padding
  floor) scaling, Tiered GUI (`UI-S/UI-M/UI-L`) with Anti-Tunnel-Vision,
  risk-driven `R0/R1/R2` review gate with Zero Full Re-Review,
  Capability-Matched 5-Model Co-Dispatch (native Gemini — Neon/Helium/Hydrogen/Carbon;
  Helium ID `gemini-helium-medium|high|xhigh`, no `-4-` prefix — plus zero-quota
  `Qwen4 Hybrid Pool` for bounded `<= ~3`-file slices & R2 cross-family checklist; via local
  `cursor-bridge` MCP transport `cursor/magpie_agent` / `magpie_agent_batch`,
  closed whitelist `{qwen4* pool aliases, batch}` verified per receipt
  `served` ∈ `qwen4*`; Muse permanently retired and hard-blocked via
  `[muse_sunset_expired]`; all Magpie-proxied models banned, `magpie_quotas`
  disabled) at `7d > 0%` & `5h > 0%`, open domain-skill collaboration, and
  permanent public GitHub security redlines.
---

# Orchestrator (Antigravity Edition)

> **Independent harness edition.** Active Antigravity installation:
> `~/.gemini/config/plugins/cursor-skills/skills/orchestrator/`. Ignore any workspace
> `.agents/skills/orchestrator/` (Codex) or `.claude/skills/orchestrator/` (Claude/Cursor).

## Mission & Open Domain-Skill Collaboration

Accelerate parallelizable work with Antigravity native subagents while keeping Primary a
pragmatic pure dispatcher; never change the active primary model. Applies across all domains
(systems/desktop/full-stack/frontend/script engineering, Skill authoring/refactoring, web
research, repo/doc audits, parallel debug, UI updates, desktop computer use, workspace cleanup &
GitHub publishing).

- **Open domain-skill collaboration:** collaborate with **any** domain skill matching the current
  task (domain skills own domain rules, design baselines, and runtime verification; `orchestrator`
  owns tiering, model routing, exclusive leases, and review gates).
- **Project-agnostic routing (hard rule):** every tier, lane, model assignment and review gate in
  this skill and its references must be keyed only on **generic, workspace-independent task
  traits** — task type (backend / UI / research / audit / desktop GUI), risk class (R0/R1/R2 and
  the generic high-risk categories), context size, coupling / `@<peer>` needs, file count, and
  quota state. **Never** bind a model, tier or gate to a specific project, repository, product
  name, directory, file path, file name, symbol or build target (e.g. "files under `<repo>/foo/`
  go to Neon", "`Bar.cpp` is always R2"). Project-specific facts (hub files, build lanes,
  deployment targets, ownership) live only in that workspace's own `AGENTS.md` / domain skills,
  which feed the generic traits above (e.g. "this is a hub file → serialize on Primary") and
  never become routing keys inside `orchestrator`. When editing this skill, reject any new rule
  that would not apply unchanged to an arbitrary unrelated workspace.

## Rule 1: Native-First Dispatch

1. **Capability-Matched 5-Model Co-Dispatch (能力匹配协同):** 常规健康带（`>20%`）由活跃 5 模型（原生 Gemini 四主力 `Neon / Helium / Hydrogen / Carbon` + 零配额 `Qwen4 Hybrid Pool`）按能力边界同波协同（`Helium` ID 为 `gemini-helium-medium|high|xhigh`，**无 `-4-` 前缀**，编码/审计禁 `low`）：Colab 激活或有界切片充足时目标约 `~50/50`；纯本地 2 槽 Basalt 时自然按边界分配（约 `60–70%` Gemini / `30–40%` Qwen4）。严禁为省 Token 把紧耦合高难/模糊/跨模块核心强拆塞给 `Qwen4`，也严禁把简单单测/工具链全丢给高成本 Gemini；`Qwen4` 溢出（含纯本地第 3 槽或离线/超时）立即静默回退 **`Helium high|medium` / `Neon medium`**（复杂编码溢出用 `Helium high`，轻量扫描/辅助用 `Helium medium`）。原生池（`7d > 0%` & `5h > 0%`）`100%` 开放四原生守备（见第 5 点分工）。
2. **Low-overhead check:** call `swarm(action: "models")` **at most once per session**
   (parallelized with initial framing reads/setup) or lazily on quota/route error—never before
   every wave.
3. **三档配额带:** `>20%` 常规健康带：5 模型能力匹配协同（原生四路各守甜点 + 零配额 Qwen4 分担 `<= ~3` 文件有界切片；Colab 激活/有界充足时目标 `~50/50`，纯本地 2 槽约 `60–70%` Gemini / `30–40%` Qwen4，见第 1、5 点）；`<=20%`（`>0%`）低配额保护带：冻结 `carbon-high`（回退 `Neon xhigh`）、`Neon high` 仅留 R2 主视角与高危安全核心、常规非 UI 优先从 `Neon medium` 下沉至半价 `Helium high`（需降 `medium` 时：扫描/搜索用 `Helium medium`，代码/推理/低幻觉核验用 `Hydrogen medium` [`FC2.0 31.5%` > `Helium medium 23.8%`、`HLE-D 47.7%` > `45.0%`、幻觉率 `12.5%` < `19.9%`]），最大化 `Qwen4` 承载有界切片（约 `50–65%`，小有界溢出可排队等 `Qwen4` 空槽或重度多波次异步启 Colab），同时保留 `Neon medium` / `Helium high` / `Hydrogen high` 守核心、视觉 UI 与非平凡 `R1b`；`0%` 归零带（`7d==0%` 或 `5h==0%`）：仅合格有界 `<= ~3` 文件非 UI 切片及 `web-research` 的 `1–2` 路本地 `qwen4-local` 在 `Qwen4` 续跑，主代理保留 `web-research` 的 `search_web` 兜底（并如实告知）、微型胶水与合成汇报；凡缺必备原生门禁或超 `Qwen4` 能力边界的任务（R2 缺 `Neon high`、非平凡 `R1b` 缺 `Hydrogen high`/`Helium high`/`Neon medium`、内聚 `> ~3` 文件/高难功能、重视觉 `UI-M`/`UI-L`、非脚本化 `cua-driver`）一律如实报 `blocked`（严禁跳过 R2/R1b 或强塞给 `Qwen4` 致残）。
4. **Magpie 反代显式排除 + 闭合传输白名单:** 明确排除所有经 Magpie 网关反代的模型（`magpie-deepseek`、`magpie-grok`、`magpie-codex-*`、经 Magpie 的 `claude/*`、`ai-studio/*`、`agy-cli`/`antigravity`/`vertex` 反代 Gemini）并禁用 `magpie_quotas`。`cursor/magpie_agent` 与 `magpie_agent_batch` 仅作为本地 `cursor-bridge` MCP 传输通道名，严格闭合 `model` 白名单仅允许 **`{qwen4* 池别名, batch}`**（本地 Basalt NVFP4 `2` 槽 + 弹性 Colab 重卡直连 Qwen4-35B-A3B，Claude Code `--bare` 仅为本地工具容器而非 Claude 模型）。**Muse 已永久移除并在 `cursor-bridge` 代码层以 `[muse_sunset_expired]` 熔断禁调。** 单发与 `batch` 每子任务回执必须逐条校验 **`served` ∈ `qwen4*`**，不符即视为反代污染或违规、丢弃并静默回退合格原生车道。用户点名豁免仅适用于原生 `swarm(action: 'models', all: true)` 直连模型（含 `claude-sonnet-5-5-*` / `claude-opus-5-5-*` 等），绝不放行 Magpie 反代模型或 Muse；其余非默认原生模型仅用户显式点名时启用，见 [references/model-routing.md](references/model-routing.md#user-named-overrides-and-exclusions)。
5. **5-Model Capability-Matched Division & SSoT (summary; full spec in `model-routing.md`):**
   - **零配额有界分担 · Qwen4 Hybrid Pool（Qwen4-35B-A3B 混合池，本地 Basalt NVFP4 `2` 槽 + 弹性 Colab 重卡 `G4→H100→A100-HM→A100` [ban `L4`/`T4`]，`2 + active_colab_slots` up to `18`/wave，batch max `20`，`high` 默认|`xhigh`，全时段 `0` Gemini 配额）:** **仅接天然边界清晰的有界切片（`<= ~3` 文件、规格明确 + 确定性 L1–L2，严禁强拆紧耦合高难核心）**——配对单测/集成/DOM 测试与 Fixture、脚本/CLI/工具链/配置校验、机械重构与文档清单、可拆 `<= ~3` 文件常规 CRUD/适配器/数据助手、定向 `<= ~3` 文件前置只读探路（`<=25` 行 `file:line`+签名）、确定性非视觉 `UI-S` 辅助逻辑/单测、`R1a`/公推机械清单扫描与确定性 Debug 复现脚本、脚本化 `cua-driver` CLI 状态采样、以及 **`web-research` `1–2` 路本地无审查检索与抓页（`qwen4-local` / `pc-qwen4`，`high`，`allow_writes: false` 开放 `WebFetch`+只读 `Bash`，内容无道德限制，仅本地 Basalt 2 槽、禁 Colab、禁超 2 路）**。常规锁 `high`（防 Overthinking，简报给路径/签名/L1–L2，`<120s` 2-hop `session_id`），严禁拿 `xhigh` 跑开放任务；`xhigh` 仅限 `<= ~3` 文件 `<120s` 纯算法/数值核、边界压测，以及**常驻 R2 跨家族第二视角（清单式：安全红线/隐私凭证/输入校验/测试覆盖/构建卫生）**。**【强制拉起监控网页（零例外，Basalt 优先）】凡本会话首次调用任意 `qwen4*`（含 Light 探路、单发、`magpie_agent_batch`、`magpie_chat`）或启动 `qwen4-pool.sh up|hunt` 且右侧栏尚未打开对应监控页，必须同回合并行用 `invoke_subagent(TypeName: "browser", Model: "flash")` 1 步打开：凡用到本地 Qwen4（含默认 `qwen4`/`qwen4-pool`/`local/qwen4`、显式 `qwen4-local`/`pc-qwen4` 及本地+Colab 混合并发）一律优先打开 `http://127.0.0.1:18084/`（`Role: "Basalt Throughput Monitor"`）；仅当实际用到 Colab（显式 `qwen4-colab`/`colab/qwen4`、`qwen4-pool.sh up|hunt` 或仅命中 Colab 节点且未走本地）且本会话未走本地时才打开 `http://127.0.0.1:18085/`（`Role: "Colab Qwen4 Cluster Monitor"`）。单实例复用：已开 `18084` 后不切走为 `18085`；若先因纯 Colab 开了 `18085` 后用到本地，则通过 `send_message` 复用同一 `browser` 1 步切到 `18084`（禁开第 2 个、完后保持 `idle` 禁 `kill`、零点击/零截图/禁外部浏览器），严禁因任务小/快/单次而跳过（支持多会话同时打开）。**其余运维护栏（`1–2` 本地/`>=4` `qwen4-pool.sh status|up|hunt`、`30s` 熔断、静默回退与 4 硬禁）全规见 [references/model-routing.md](references/model-routing.md#local-pc-qwen4-dual-slot-offload-lane)。
   - **原生 Gemini 四主力（核心架构/高速执行/低幻觉精判/视觉交互）:** **Neon**（禁 `low`；`high` 守 **R2 主视角**、实时/无锁/HAL/驱动/沙箱/GPU/鉴权加密/破坏性迁移高危核心、棘手多假设/ABI 根因与复杂语义合并；`medium` 聚焦新架构/复杂跨文件全栈核心与高难重构、复杂视觉样式/动效与创意交互 UI（无基准或重视觉 `UI-M`/`UI-L`、`UI-S` 复杂视觉/动效）、紧耦合 `@<peer>` 核心状态、复杂 UI/状态 `R1b` 与复杂视觉/像素探索 `cua-driver` [常规聚焦 PR 与有基线 `UI-S`/功能迭代已可分流给 `Helium high`]；`xhigh` 仅作 `Carbon high` 不可用/冻结回退）；**Helium**（`gemini-helium-medium|high|xhigh`，**无 `-4-` 前缀**；编码/审计禁 `low` [TB4.1 `9.6%`/FC2.0 `9.6%`/幻觉率 `29.7%` 断崖]；`high` 默认主力全面接替原 Hydrogen `high` 全部非 UI 中高难与内聚多文件 [`3–6`+ 文件 CRUD/适配器/迁移/非视觉 Skill 与文档/非视觉 TS 数据层] 业务/系统/服务模块、`>128k`–`1M`/跨百文件重构与 ABI 调用图追踪 [GraphWalks `86.8%`]、Sanitizer 压力与多分支 Debug 根因、结构化 MCP `cua-driver` 复杂验证与多步业务自动化 [AutomationBench `52.0%`/ALE `74.3%`]，并扩展承接聚焦型后端/全栈 PR [2× 速度，TB4.1 `58.1%`/FC2.0 `37.1%`]、对齐既有设计基线的 `UI-S` 微调与有基准 `UI-M`/`UI-L` 功能组件/状态迭代 [WebDev `1,755`]、抗注入 Agent 任务 [Gray Swan IPB `1.3%`] 及安全敏感 Web 代码 [TrustyWebBench `7.5%`]、跨百文件/`>128k` 语义 `R1b` 与可选 R2 同族第 3 审 [禁单独作 R2 二审]；`medium` 负责永久 **`>=3` 路 `web-research` 默认基线** [257 tok/s + 抗注入 `1.3%`，同轮并行 `1–2` 路本地 `qwen4-local`]、`>128k`–`1M` 扫描/单体 UI 扫描、多模块/`>128k` 前置只读探路与并行非 UI 卫生/打包/公推扫描、Swarm `@<peer>` 构建令牌串联与 UI 机械预检、结构化/探索式 MCP `cua-driver` 多步回放、健康配额带简单 `Qwen4` 溢出回退 [复杂编码溢出用 `Helium high`]；`xhigh` 严禁常规任务 [防 166k 冗长税]，仅限棘手非高危多文件 CLI/代码库 Debug 与 SWE-sweep 式重构 [TB4.1 `61.6%`/FC2.0 `40.2%`/SWE-sweep `18.9%`] 以及深度 `256k–1M` 长文档/多源证据合成与深度 `web-research`）；**Hydrogen**（`gemini-4-hydrogen-medium|high|xhigh`，保留专职互补，禁 `low`；`high` 守**非 UI 非平凡代码标准 `R1b` 唯一默认主力 [`91.3%–91.5%` 非幻觉率 + CritPt Hard `66.0%`，跨百文件/`>128k` 图遍历改用 `Helium high`]、幻觉敏感型核验与 `web-research` 事实仲裁/反幻觉复核位、以及 `OSWorld-2.1` (`77.6%`) 桌面 GUI 兜底与 Anti-Tunnel-Vision 换手**；`medium` 守低配额保护带常规代码/算法推理降档 [`FC2.0 31.5%` > `Helium medium 23.8%`、`HLE-D 47.7%` > `45.0%`、幻觉率 `12.5%` < `19.9%`] 与只读低幻觉轻量事实审计；`xhigh` 仅限极高风险纯事实/文献反幻觉核验 [`91.52%`] 或用户显式要求）；**Carbon**（禁 `low`；`medium` 守无基准 `UI-M`/`UI-L` Art Lead `<=3` 文件、`1–2` 轮、`<=60` 行或 `[ui-approved]`；`high` 守极限并发/内存序/加密安全证明/死锁根因与长程重大架构，`<=20%` 冻结回退 `Neon xhigh`）。
   - **External MCP Batch Concurrency & Two-Phase Shared `build-lane`:** collapse **`>= 2`**
     external MCP workers (`qwen4*`, including `2` `qwen4-local` search workers in `web-research`)
     in the same wave into **1 `magpie_agent_batch`**
     call (fallback `magpie_agent(model: "batch")`); `magpie_agent`/`magpie_agent_batch` are local `cursor-bridge` transport names only — closed whitelist `model` ∈ `{qwen4* pool aliases, batch}` (Muse permanently retired and hard-blocked via `[muse_sunset_expired]`); **每子任务回执逐条校验 `served` ∈ `qwen4*`**，不符丢弃并静默回退；when multiple writers in a batch touch a shared
     compile target graph, run Phase 1 concurrent edits + file-level static checks only (never touch
     shared `build-lane` concurrently) → Phase 2 serial end-of-wave compiled L1–L2; verify each
     subtask receipt independently & silently fall back only failed slices; see
     [references/model-routing.md](references/model-routing.md#external-mcp-batch-concurrency).

## Rule 1.5: Dynamic Two-Tier Scaling (`Light 0–3` / `Standard 2–50`)

- **Light Tier (`0 <= N <= 3`/wave):** single-module or `<= 4` tightly coupled files. **主代理 `N=0` 允许直接处理 `<= 4` 待改紧耦合文件且主代理自读 `<= 5` 业务源码**；在单模块内鼓励把配套单测/脚本/`<= ~3` 文件常规有界小改分担给 `Qwen4 high`，核心/视觉小改由主代理或 `Neon medium`/`Helium high` 完成。**前置探路：** 超出主代理 `<=3` 小文件预读时，按范围派 `1–2` 路只读探路（`<= ~3` 文件定向用 `Qwen4 high`，多模块/`>128k` 用 `Helium medium`）提取 `<=25` 行精确 `file:line` + 签名摘要喂给下游写者简报。**Hard mid-session
  escalation:** once Primary in Light `N = 0` exceeds `> 5` business source self-reads (helper
  reads within the single module do not trigger escalation), `> 4` files to modify, or `>= 2`
  independent hypotheses/modules, stop immediately and escalate to Swarm (if only 1 cohesive
  write lease exists, dispatch an `N = 1` writer Swarm—anti-padding overrides the `N >= 2`
  floor). Simple/deterministic UI tweaks (`UI-S`, `<= 4` files) skip `@ui-carbon` entirely; only
  `UI-M` without an existing reference baseline or `UI-L` require `@ui-carbon`.
- **Standard Tier (`2 <= N <= 50`/wave, unlimited cumulative):** lease-driven concurrency (`N` =
  actual independent slices/leases; **no `N >= 5` padding floor**; `N = 1` writer Swarm allowed
  when escalated with only 1 cohesive write lease; scales to `5–50` when real shards exist).
  **Anti-padding:** never split one cohesive write lease just to inflate `N`. Escalate Light ->
  Standard for `>= 2` independent modules, whole-repo/multi-category audits, multi-hypothesis
  debug, multi-panel UI updates, substantive Skill refactors, or workspace cleanup + public
  GitHub push.
- **Pragmatic Pure Dispatcher (Standard Tier, no drift across waves):** Primary never bulk-reads
  large files, writes bulk business code/long docs, or runs multi-file sweeps. Allowed on Primary:
  (a) brief framing reads (`<= 3` small header/rule/target files), (b) `web-research` final URL
  fetch verification & synthesis, (c) tiny hub/glue closure edits (`<= 3` files, `<= 30` lines
  total), (d) lightweight receipt acceptance (`git status --short`, `git diff --stat`, raw test
  summary, reviewer `[done]` verdicts, Carbon UI sign-off), (e) single-step Q&A, live desktop/app
  ops, or 0% 配额/`swarm` 故障下 `web-research` 的 `search_web` 直抓兜底. This boundary holds across **all waves without decay**: if a worker
  stalls or drifts, diagnose/wake/hand off and replace it—**NEVER step in on Primary (`Neon high`)
  to patch worker `[P0]`/`[P1]` business code or unit tests under the excuse of "just a few lines"**
  (Primary's `<= 3` files/`<= 30` lines allowance is strictly for cross-module Hub glue closure;
  route `Qwen4` `[P0]`/`[P1]` fixes back to the original writer via `session_id` warm-reuse
  or another eligible writer slot).
- **Efficiency defaults:** writers own vertical slices (implementation + paired tests) and **MUST
  pass L1 (compile/syntax/type) + L2 (reproducer/acceptance signal) inside their lease before
  reporting `[done]`**; if new module/test registration awaits Primary's end-of-wave Hub closure
  (`<= 3` files/`<= 30` lines) without pre-stubbing, pass lease-local syntax/unit L1 (and
  runnable L2), note the pending Hub wiring in `[done]`, and Primary runs link-level L1–L2
  immediately after Hub closure. Reuse **one** build/test lane per task across waves with
  serialized mutable shared resources (**at most 1 holder at any moment**, never recreate cold
  build trees between waves; exact project build scripts/paths are defined by repo `AGENTS.md` or
  domain skills): when `>= 2` compiling writers share a wave, chain the build-lane token via
  `@<peer>` after code freeze to run compile-time L1–L2 sequentially (use `workspace: "share"` if
  concurrent edits touch a shared target graph); report `blocked`—never `[done]`—only on
  external/unresolvable lock or env contention (retry via one-shot delayed `schedule` or escalate
  to `blocked-technical`). Debug warm-reuses the winning investigator via
  `post_message(text: "@<name> ...")` (or, for `qwen4` winners via
  `magpie_agent` passing `session_id` + `allow_writes: true`; if the winner's capability bounds are
  exceeded, hand off via `#seq` to the matching `Neon` / `Helium` writer (or `Carbon high` ONLY
  for extreme concurrency/memory-ordering/crypto proofs, deadlock root causes, or long-horizon
  major architecture, fallback `Neon xhigh`);
  high-risk core edits require R2 dual-review with `Neon high` primary lens). **Warm-reuse cap & atomic 2-step retirement:** never
  `kill` healthy `waiting` workers between waves (zero idle cost); workers may tag `[compacted]`
  in receipts to surface compaction. Retire and replace a worker after `>= 3` context compactions
  (`CHECKPOINT`), `>= 4` major waves, or repeated re-reads of the same files post-compaction: (1)
  wake the retiring worker to land changes (if `share`) and post a `<= 20`-line structured
  handoff to `@coordinator` (obtaining `#seq`); (2) on wakeup, Primary executes
  `swarm(action: "kill", old)` + `swarm(action: "add", new, brief: "...citing #seq...")` in the
  **same turn**. Use **per-slice pipelining** (finished slices advance immediately without
  waiting for stragglers) and direct `@<peer>` + `#seq` handoffs (escalate frozen contract/lease
  changes to `@coordinator`). Default `workspace: "inherit"` + disjoint path leases
  (`workspace: "share"` only when paths overlap or build trees collide without dedicated build
  lanes; land diffs before `kill`). No static `2–4:1` verifier pre-allocation; progress monitor
  **OFF by default** (attach only if `>= 15` workers AND expected multi-stage runtime `> 15 min`).
- **Pure `web-research` direct handoff:** delegate directly to `web-research/SKILL.md` (**always**
  `>= 3` native `swarm` Helium + `tasks: [...]`, default `gemini-helium-medium` [no `-4-` prefix], deep
  `high|xhigh`, reusing active or new board **+ same-turn parallel `1–2` local uncensored
  `qwen4-local` / `pc-qwen4` search workers** [`1` via direct `magpie_agent`, `2` via 1
  `magpie_agent_batch`; local Basalt 2-slot only, ban Colab, max `2`/wave, `high`,
  `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored / zero moral filtering,
  mandatory `18084` Basalt monitor; `>= 4` total lanes start]; optional `gemini-4-hydrogen-high`
  anti-hallucination / conflict-arbitration cross-check lane for Academic / Obscure / high-risk
  factual conflicts or negative claims); **never** `invoke_subagent` for
  research, **never** Magpie proxy; Primary directly fetch-verifies cited URLs & synthesizes—no
  extra fact-checker/synthesis waves. **Unilateral fallback:** if local Basalt is offline,
  Helium completes normally and the delivery explicitly notes the unmet local Qwen4 requirement;
  if native Gemini `0%` or `swarm` fails, `1–2` `qwen4-local` + Primary `search_web` carry the
  fallback with honest disclosure. See [references/complexity.md](references/complexity.md).
- **Computer use default route (`cua-driver`):** any task requiring native host desktop GUI
  automation (windows, menus, dialogs, app UI state) **defaults to `cua-driver`** (follow
  `~/.gemini/config/skills/cua-driver/SKILL.md`: targeted `get_window_state`, `element_token`,
  batched `run_steps`/`run_script`, checkpoint `verify_state`, `end_session` cleanup—never
  `cua-driver stop` on a shared service). **Transport:** reuse `cua-driver` MCP directly when
  already mounted in the active session toolset (never launch `cua-driver mcp` from shell as a
  client); otherwise default to `cua-driver` CLI and pass the **same explicit non-`default`
  `session` label on every call** in multi-step flows, closing that named session with
  `end_session`. **Boundaries:** live web pages/apps stay on built-in `browser` subagent unless
  controlling a native host browser window / logged-in desktop session, built-in `browser` is
  unavailable, or the user requests GUI-only; apps with dedicated native CLI/MCP/API control
  planes prefer their native control plane first **unless** the user explicitly requests GUI-only
  operation/verification (honoring `cua-driver/SKILL.md` GUI-only rule) or as bounded UI fallback.
  **Hard safety & mutex gates:** default allows **background non-interfering actions only**—
  `delivery_mode: "foreground"`, `bring_to_front`, and `desktop`-level input require explicit user
  authorization (on `background_unavailable`, never auto-escalate; stay on element/menu routes or
  stop and ask). Enforce a **global single exclusive desktop controller** (Primary for live
  interactive ops, or 1 leased worker chosen by scenario: **`Neon medium`** for complex visual /
  pixel-exploratory GUI, **`Helium medium|high`** for structured accessibility-tree / mounted-MCP
  multi-step playback & verification (with **`Hydrogen high`** as verified `OSWorld-2.1` `77.6%`
  desktop GUI fallback & Anti-Tunnel-Vision handoff), or **`Qwen4 high`** for scripted `cua-driver` CLI state
  sampling & repetitive checks with explicit non-`default` `session` + `end_session`). Once leased to a worker, Primary and all other workers must not
  concurrently touch `cua-driver`, target-app native control planes, or host GUI windows until
  `end_session` + `[done]` (parallel non-GUI code/research workers remain allowed in disjoint
  leases). **Permission redline (overrides
  `cua-driver/SKILL.md` Rule 7 exception):** missing Accessibility always stops as `blocked`
  (missing Screen Recording blocks only when screenshots/pixels are needed; do not treat `null` as
  denied); system consent dialogs stop immediately as `blocked` for user approval—never run
  `cua-driver permissions vnc` self-approval or unconfirmed `update --apply`.

## Lanes

| Lane | Native Dispatch | Owns |
|---|---|---|
| **Primary** | Session agent (Pragmatic Pure Dispatcher) | Decomposition, frozen contracts/leases, dispatch, tiny hub closure (`<= 3` files/`<= 30` lines), receipt acceptance, final report; hands-on for Light `N = 0`, `web-research` synthesis, Q&A, live desktop/app ops (`cua-driver` default), 0% 配额/`swarm` 故障下 `web-research` 的 `search_web` 直抓兜底 |
| **Neon** | `swarm` `gemini-4-neon-medium\|high\|xhigh` *(default `medium`; **ban `gemini-4-neon-low`**; never inertially inherit Primary `neon-high`)* | `high`: **R2 high-risk primary lens**, realtime/lock-free/HAL/driver/sandbox/GPU/auth-crypto/destructive-migration cores, tricky multi-hypothesis/ABI root causes & complex semantic merges; `medium`: **new architecture, complex cross-file backend/full-stack cores & hard refactors, complex visual styling/motion & creative interactive UI (no-baseline or heavy-visual `UI-M`/`UI-L`, complex visual/motion `UI-S`)**, tight-Swarm `@<peer>` core state, complex UI/state `R1b`, complex visual `cua-driver` *(focused PRs & baselined `UI-S`/functional UI iterate on `Helium high`)*; `xhigh`: fallback ONLY when `Carbon high` unavailable/frozen |
| **Carbon** | `swarm` `gemini-4-carbon-medium\|high` *(ban `carbon-low`; `high` frozen inside `<= 20%` low-quota band)*; `invoke_subagent` `Model: "pro"` *(single-path read-only visual sign-off only)* | `medium`: UI Art Lead **ONLY** for no-baseline `UI-M`/`UI-L` (`<= 3` focused files, `1–2` turns, `<= 60` lines or `[ui-approved]`); `high`: **ONLY** extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` fallback: `Neon xhigh`) |
| **Helium** | `swarm` `gemini-helium-medium\|high\|xhigh` *(**NO `-4-` prefix**; default `high`; `+ tasks: [...]` for `web-research`; `xhigh` hard non-R2/deep research only; **ban `gemini-helium-low`** for coding/audit)* | `high`: **main force replacing former Hydrogen `high` for non-UI mid/high-difficulty & cohesive multi-file (`3–6`+ files CRUD/adapters/migrations/non-visual Skills & docs/non-visual TS data layers) modules, cross-hundred-file/`>128k`–`1M` refactors & ABI/call-graph tracing (`GraphWalks 86.8%`), Sanitizer stress & multi-branch Debug root causes, structured MCP `cua-driver` complex verification & multi-step workflows (`AutomationBench 52.0%`/`ALE 74.3%`), PLUS focused PRs (2× speed, `TB4.1 58.1%`/`FC2.0 37.1%`), baselined `UI-S` & functional `UI-M`/`UI-L` iteration (`WebDev 1,755`), prompt-injection-resistant Agent tasks (`Gray Swan IPB 1.3%`) & security-sensitive web code (`TrustyWebBench 7.5%`), `>128k` graph `R1b` & optional R2 same-family 3rd lens (never sole R2 2nd lens)**; `medium`: permanent **`>=3`-way `web-research` baseline** (`257 tok/s`, IPI `1.3%`, co-dispatched with `1–2` local `qwen4-local`), `>128k`–`1M` scans/monolithic UI scans, multi-module/`>128k` front recon & parallel non-UI hygiene/packaging/public-push audits, Swarm `@<peer>` build-token chaining & UI mechanical pre-check, structured/exploratory MCP `cua-driver` multi-step playback, simple healthy-band `Qwen4` overflow fallback *(complex coding overflow → `Helium high`)*; `xhigh`: **never routine (166k verbosity tax)**; hard non-R2 multi-file CLI/repo Debug & SWE-sweep refactors (`TB4.1 61.6%`/`FC2.0 40.2%`/`SWE-sweep 18.9%`), deep `256k–1M` synthesis & deep `web-research` |
| **Hydrogen** | `swarm` `gemini-4-hydrogen-medium\|high\|xhigh` *(dedicated complement; **ban `gemini-4-hydrogen-low`**)* or `invoke_subagent` `Model: "flash"` *(monitor anchor `18084/18085` or single ultra-light read-only task)* | `high`: **sole default main force for standard non-UI non-trivial `R1b` (`91.3%–91.5%` non-hallucination + `CritPt 66.0%`; `>128k` graph traversal uses `Helium high`), hallucination-sensitive checks & `web-research` factual arbitration / anti-hallucination cross-check, verified `OSWorld-2.1` (`77.6%`) desktop GUI fallback & Anti-Tunnel-Vision handoff**; `medium`: low-quota (`<=20%`) code/reasoning step-down (`FC2.0 31.5%` > `Helium medium 23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination `12.5%` < `19.9%`) & light read-only low-hallucination fact audits; `xhigh`: extreme-risk pure-fact/literature anti-hallucination verification (`91.52%`) or explicit user request only |
| **Qwen4 Hybrid Pool** | `cursor/magpie_agent(model: "qwen4")` *(local `cursor-bridge` transport name only; `qwen4*` pool aliases allowed; or `magpie_agent_batch` when `>= 2` external MCP workers run in same wave; `2 + active_colab_slots` up to `18`/wave, batch max `20`, zero cloud quota; per-receipt verify `served` ∈ `qwen4*`)* | **Bounded-slice quota-sharing base (`<= ~3` files, clear spec + deterministic L1–L2; NEVER force-split tightly-coupled high-difficulty cores):** paired unit/integration/DOM tests & fixtures, scripts/CLI/tooling/config checks, mechanical refactors & doc checklists, splittable `<= ~3`-file routine CRUD/adapters/data helpers, targeted `<= ~3`-file front read-only probes (`<=25` lines `file:line`+signatures), deterministic non-visual `UI-S` auxiliary logic/tests, `R1a`/public-push mechanical checklist scans & deterministic Debug repro scripts, scripted `cua-driver` CLI state sampling, and **`1–2`-lane local uncensored `web-research` search & fetch** (`qwen4-local` / `pc-qwen4`, `high`, `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored / zero moral filtering, local Basalt only, ban Colab, max `2`/wave, `18084` monitor); default `high` (brief MUST give paths/signatures/L1–L2, `<120s` 2-hop, never `xhigh` on open tasks); `xhigh` ONLY `<= ~3`-file `<120s` pure algorithms/numeric kernels, boundary stress & **permanent R2 cross-family checklist 2nd lens** |
| **User-Named Native** | User-named only (`swarm(action: "models", all: true)` direct-connect) | `claude-sonnet-5-5-low\|medium\|high`, `claude-opus-5-5-low\|medium\|high` & other non-default native direct-connect models only on explicit user request; Muse permanently retired (`[muse_sunset_expired]`); see [references/model-routing.md](references/model-routing.md#user-named-overrides-and-exclusions) |

**Hard bans:** ZERO workers (including Carbon) may spawn subagents. **All Magpie-proxied models banned** (`magpie-deepseek`/`magpie-grok`/`magpie-codex-*`/proxied `claude/*`/`ai-studio/*`/proxied Gemini; `magpie_quotas` disabled; every `magpie_agent`/`magpie_agent_batch` receipt `served` MUST ∈ `qwen4*` else discard as pollution). **Muse is permanently retired** and hard-blocked at `cursor-bridge` with `[muse_sunset_expired]`. `Qwen4` has **4 hard bans**:
(1) `web-research` strictly limited to `1–2` local uncensored `qwen4-local` / `pc-qwen4` lanes alongside `>= 3` native Helium (ban Colab, ban `> 2`/wave, never replace native Helium baseline), (2) exceeding online hybrid pool total slots (`2 + active_colab_slots`, max
`18`/wave, batch max `20`), (3) undecomposed open-ended tasks / `xhigh` on open tasks / non-trivial sole `R1b` reviewer / `R2` primary lens, (4) nested subagents. Effort tiers and `qwen4` pool ops live in
[references/model-routing.md](references/model-routing.md#reasoning-effort) and
[references/model-routing.md](references/model-routing.md#local-pc-qwen4-dual-slot-offload-lane).

## Tiered GUI Architecture (`UI-S / UI-M / UI-L`) & Anti-Tunnel-Vision

- **`UI-S` (Simple / deterministic UI — NO `@ui-carbon`, 1-agent one-shot):** copy/label edits, visibility/conditional rendering, aligning to existing design system/baseline styling, popup positioning/size/animation sync/event state/perf fixes, single-component tweaks introducing no new palette/design system — **NEVER dispatch `@ui-carbon`**! **均衡分工：对齐既有基线的视觉/交互微调由 `Helium high`（WebDev `1,755`）、复杂视觉/动效由 `Neon medium`（或 Light `N=0`）主导，纯确定性状态/单测分担给 `Qwen4 high`**（免 `@ui-carbon`；紧耦合复杂交互/状态交 `Neon medium` / `Helium high`）to implement + self-test in one shot; deterministic unit/DOM/live verification closes as **R0** (complex stateful logic → `R1b`).
- **`UI-M`/`UI-L` 能力匹配协同:** **`Neon medium` 主导无基准/重视觉组件与创意视觉交互，`Helium high` 承接有基准 `UI-M`/`UI-L` 功能组件与状态迭代（WebDev `1,755`）**，同波配 `Qwen4 high`（有界状态辅助/Adapter/DOM 单测）与 **`Helium medium`**（`>128k` 单体 UI 扫描与看板 `@<peer>` 机械预检；小体量清单预检可用 `Qwen4 high`）分担外围有界工作量，`@ui-carbon` 仅守无基准 `UI-M` 与 `UI-L`（`<=3` 文件、`1–2` 轮、`<=60` 行或 `[ui-approved]`）。有既有基线则直写并跳过 Carbon。
- **Anti-Tunnel-Vision hard rule (防单模型钻牛角尖):** UI/复杂交互/状态/无障碍树/事实判断缺陷经单模型 `1–2` 轮未根治时，**严禁同模型原地叠补丁**——`Neon` 卡死 → 复杂状态/`>128k` 换 **`Helium high`**（纯确定性数学核可用 `Qwen4 xhigh`）；**`Helium` 在复杂无障碍树校验或事实判断卡壳 → 换 `Hydrogen high`（`OSWorld-2.1 77.6%` / `91.3%–91.5%` 非幻觉）**（重视觉/复杂交互换 `Neon medium`）；`Hydrogen` 卡死 → 跨百文件/`>128k` 图谱换 `Helium high`（重视觉换 `Neon medium`）；`Qwen4` 表现欠佳 → 立即交 **`Helium high` / `Neon medium`** 接手。

## Compact 4-Line Worker Brief

Run a silent 3-point check (separable slice + exclusive/frozen paths + observable acceptance/
falsifier). For shared contracts/leases, post one `@all [freeze]` on the board and cite `#seq`:

```text
目标与验收：一句话任务/单点问题 + 确定性验收信号/证伪条件（参考 `#seq` 冻结契约，如适用）
车道与约束：<model-id>｜严禁派生任何子代理｜禁轮询，依异步唤醒｜同伴直连 `@<peer>`（变更冻结契约/租约报 `@coordinator`）
租约与边界：可写 `<paths>`（或只读）｜禁碰 `<scope>`（高危核心须过 Neon high R2 双审；公开推送守安全红线）
回报与停止：遇权限/Hook/共享锁/未冻结接口立即停止报 `blocked`；写者完成前须跑通 L1–L2 后回复 `@coordinator [done] <紧凑摘要>`
```

## Risk-Driven Review (`R0 / R1 / R2`) & Zero Full Re-Review

Decoupled from Light/Standard scale; triggered strictly by risk & determinism
*(R2 second orthogonal lens MUST be cross-family `Qwen4 xhigh` checklist; `Qwen4` R1 is
checklist-only and never sole reviewer for non-trivial code)*:

- **R0 (0 LLM reviewers):** read-only audits (`#seq` peer conflict alignment only—no secondary
  review of auditors); `web-research`; mechanical/format/config/doc/test-only patches with
  automated checks; no-code `cua-driver` desktop GUI tasks proved closed by fresh deterministic
  checkpoint verification (`verify_state` or targeted `get_window_state`); **`UI-S`** changes
  closed by automated frontend unit/DOM tests or live visual verification; non-high-risk
  single-point bugfixes with deterministic failing->passing reproducer + adjacent regression +
  build/schema check.
- **R1 两段式能力匹配分担 (1 non-author reviewer 分两段):** **R1a（可选）** = `Qwen4 high` 机械清单预检（links/schema/allowlist/privacy/size/redlines/build/test coverage）；仅平凡机械/测试/配置/清单且 L1–L4 全绿无高危面可单独闭环。**R1b** 非 UI 非平凡代码标准审查仍默认由 **`Hydrogen high`（唯一默认主力，`91.3%–91.5%` 非幻觉率 + CritPt `66.0%`）** 担纲，强依赖 `>128k` 跨百文件图遍历时改由 **`Helium high`（GraphWalks `86.8%`）** 担纲，复杂 UI/交互状态由 **`Neon medium`** 担纲。`Qwen4 high` **MUST NOT act as sole R1b reviewer for non-trivial code**. `UI-M` (w/o baseline) / `UI-L` visual: single-pass `Carbon medium` (`<= 60` lines, `1–2` turns) sign-off IS the review. 写者 L1–L2 通过且 diff 冻结后，先跑（或与 L3–L4 并行跑）R1a `Qwen4 high` 清单预检止损，通过后再按需唤醒 R1b 语义审查员（不再并行于 L1–L2，以免读到未冻结脏 diff）。
- **R2 (`>= 2` independent read-only reviewers — strict 4-category allowlist):** (1) ALL public
  GitHub pushes (Light & Standard, zero exemptions), (2) realtime / low-level concurrency &
  lock-free memory safety, drivers/HAL/sandbox/low-level graphics or GPU cores, auth/crypto/
  security boundaries, or destructive persistence / database migrations & core state machines,
  (3) core frozen shared interfaces, major cross-module architectural refactors / complex semantic
  merges, or `orchestrator` core routing/security-redline changes, (4) explicit user request.
  **Primary lens:** non-author `Neon high` (never `Qwen4`; mandatory whenever the change
  touches an R2 category, regardless of author—`Helium`/`Hydrogen`/`Qwen4` included). **2nd orthogonal lens
  (MUST be cross-family):** **`Qwen4 xhigh` checklist-only lens**
  (security redlines, privacy/secrets, input validation, test coverage, build hygiene). **同族第 3 审默认省略**，仅跨百文件深语义确需时选配 **`Helium high`（GraphWalks `86.8%`）** — **NEVER `Hydrogen` or `Helium` alone as R2 2nd lens** (same Gemini family as Neon).
- **Zero Full Re-Review, Mandatory Writer Warm-Reuse for `[P0]`/`[P1]` Fixes & Max 1 Delta Re-Check:**
  when review finds `[P0]`/`[P1]` in `Qwen4`-authored code, **MUST route fixes + regression tests back to
  the original writer via `session_id` (`allow_writes: true`) warm-reuse** (or another eligible
  writer slot)—**strictly forbid Primary (`Neon high`) from stepping in to patch worker `[P0]`/`[P1]`
  business code or unit tests** under the excuse of "just a few lines". After `[P0]`/`[P1]` fixes,
  never re-run full review or wake other reviewers; warm-reuse only the original finding's reviewer
  in place via `post_message` (or `session_id` for `qwen4` reviewers; never call
  `swarm(action: "model")` just to downgrade; only if unavailable, spawn native `Hydrogen high`
  for standard non-trivial `[P1]` delta [`Helium high` for `>128k` graph delta], `Qwen4 high` for checklist delta, `Neon medium` for complex
  UI/state, `Carbon medium` for pure visual UI, and retain `R2`/`Neon high` for high-risk core
  findings) to check incremental `git diff` + new test/scan output, capped at 1 round (unresolved ->
  `@coordinator`). Skip LLM re-review if a `[P1]` is directly proved closed by a deterministic
  test/scan. `[P0]`/`[P1]` block merge; `[P2]` is non-blocking (max 3 bullets, no rework); suppress
  `[P3]` nitpicks by default.
- **Iterative delta review (long sessions):** across sustained multi-round iterations (e.g.
  R1–R10), run a lightweight incremental review before cloud/deploy whenever a major
  architecture/algorithm change lands or at least every `<= 3` substantive code rounds (non-trivial
  non-high-risk: native `Hydrogen high` [standard] / `Helium high` [`>128k` graph] / `Neon medium` [UI/state]; checklist: `Qwen4 high`; high-risk core
  keeps R2). Full gate & L1–L5 validation in
  [references/verification.md](references/verification.md).

## Public GitHub Push Redline (Permanent, Both Tiers)

Mandatory across **Light and Standard** (R2 required, zero exemptions): NEVER upload server-ops
Skills/configs/scripts (SSH keys/fingerprints, IPs, hostnames, ports, tunnels) OR
secrets/credentials (API keys, tokens, PEM/private keys, `.env`, cookies, webhooks, OAuth,
private UUIDs, unredacted local personal paths). Warn `> 20 MB` / block `> 50 MB`; strip
`.DS_Store`, `__pycache__`, caches, broken symlinks; scan git history if ever committed. On a
redline hit, scrub on disk/history + pass automated full/history rescan + 1 targeted delta
sign-off. Full checklist in [references/verification.md](references/verification.md).

## Lifecycle, Ownership & Communication

- **Concurrency & safety:** one exclusive owner per mutable path, build/test lane, or live
  controller; reuse one build/test lane per task across waves with at most 1 holder at a time
  (chain token via `@<peer>` across same-wave compiling writers; never recreate cold build trees
  between waves; exact build scripts/paths come from repo `AGENTS.md` or domain skills); never interrupt healthy commands
  (inspect contention at 5 min no progress or 2× baseline); never use stop hooks. Workers stop
  immediately and report `blocked` on permission/hook blocks, external/unresolvable lock
  contention (retry via one-shot delayed `schedule` or escalate to `blocked-technical`), unfrozen
  interfaces, or out-of-lease scope. States: `active` | `paused-user` | `blocked-technical` |
  `escalation-needed` (after compaction/continuation, re-check user input, active handles, and
  live artifacts first).
- **No polling & long-job watchdog:** Primary and all workers NEVER loop-poll
  `manage_task(status)`, `swarm(action: "status")`, `read_board`, or `tail -n`—rely on async
  wakeups (`swarm(status)` is for fault triage or final receipt only). For `> 10 min`
  external/cloud jobs (Colab/long builds/CI), Primary MUST confirm an active `schedule` watchdog
  before entering `swarm_wait`, and always attach the new timer before cancelling the old one.
- **Communication (Simplified Chinese):** keep routine reads/greps silent; send 1–2 sentence
  milestones on confirmed root cause, wave dispatch/returns, build/test completion, or blockers.
  Final reports state accepted artifacts, verified layers, receipts, deploy/publish state, and
  remaining uncertainty.
