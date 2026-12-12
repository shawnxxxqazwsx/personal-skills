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
  risk-driven `R0/R1/R2` review gate with Zero Full Re-Review, Balanced
  ~50/50 Co-Dispatch architecture (~50% native Gemini — Neon/Hydrogen/Carbon
  as core & high-difficulty main force — plus ~50% non-Gemini `Qwen4` /
  `<2026-12-15 Muse` sharing quota pressure in their capability sweet spots;
  via local `cursor-bridge` MCP transport `cursor/magpie_agent` /
  `magpie_agent_batch`, closed whitelist `{muse (<2026-12-15), qwen4*, batch}`
  verified per receipt `served`; all Magpie-proxied models banned,
  `magpie_quotas` disabled) at `7d > 0%` & `5h > 0%`, open domain-skill
  collaboration, and permanent public GitHub security redlines.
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

1. **Balanced ~50/50 Co-Dispatch (撤回旧全量零配额优先):** 常规健康带（`>20%`）目标约 `50%` 原生 Gemini（Neon+Carbon+Hydrogen，核心与高难主力）+ 约 `50%` 非 Gemini（`Qwen4` / `<2026-12-15 Muse`，分担额度压力的协作者）同波协同。严禁为省 Token 把高难/模糊/跨模块核心强塞给 `Qwen4`/`Muse`，也严禁把简单单测/脚本/辅助切片全丢给高成本 Gemini。原生池（`7d > 0%` & `5h > 0%`）`100%` 开放三原生守备（见第 5 点分工）。
2. **Low-overhead check:** call `swarm(action: "models")` **at most once per session**
   (parallelized with initial framing reads/setup) or lazily on quota/route error—never before
   every wave.
3. **三档配额带:** `>20%` 常规健康带：~50/50 均衡协同（见第 1、5 点）；`<=20%`（`>0%`）低配额保护带：冻结 `carbon-high`、`Neon high` 仅留 R2 主视角与高危安全核心、非必要 `Hydrogen` 降 `medium`，更多合格有界/常规中等切片倾斜给 `Qwen4` 与 `<2026-12-15 Muse`（约 `65–75%`），同时保留 `Neon medium` / `Hydrogen high` 处理高难核心与视觉 UI 确保不卡死；`0%` 归零模式（`7d==0%` 或 `5h==0%`）：合格有界/常规非 UI 切片交 `Qwen4` / `<2026-12-15 Muse`，主代理负责 `web-research` 的 `search_web` 兜底、微型胶水与合成汇报；凡缺必备原生门禁或超出零配额能力边界的高难/R2/`>=2026-12-15` 非平凡 R1/重视觉任务如实报 `blocked`（严禁跳过 R2/R1 或强塞给 Qwen4 致残；含 R2 缺 `Neon high`、`>=2026-12-15` 非平凡代码 `R1b` 缺原生审查员[严禁跳过 R1b 或违规让 Qwen4 独审]、未脚本化 `cua-driver` 及超 Qwen4 边界不可拆切片）。
4. **Magpie 反代显式排除 + 闭合传输白名单:** 明确排除所有经 Magpie 网关反代的模型（`magpie-deepseek`、`magpie-grok`、`magpie-codex-*`、经 Magpie 的 `claude/*`、`ai-studio/*`、`agy-cli`/`antigravity`/`vertex` 反代 Gemini）并禁用 `magpie_quotas`。`cursor/magpie_agent` 与 `magpie_agent_batch` 仅作为本地 `cursor-bridge` MCP 传输通道名，严格闭合 `model` 白名单仅允许两条非 Magpie 直连零配额车道：`muse`（OpenCode CLI 直连 `opencode/muse-ember-1.1-free`，仅 `< 2026-12-15`，到期硬停 `[muse_sunset_expired]`）与 `qwen4`（及 `qwen4*` 池别名，本地 Basalt NVFP4 `2` 槽 + 弹性 Colab 重卡直连 Qwen4-35B-A3B，Claude Code `--bare` 仅为本地工具容器而非 Claude 模型），以及 `batch` 聚合入口。单发与 `batch` 每子任务回执必须逐条校验 `served` 属于 `{opencode/muse-ember-1.1-free (< 2026-12-15), qwen4*}`，不符即视为反代污染、丢弃并静默回退合格车道。用户点名豁免仅适用于原生 `swarm(action: 'models', all: true)` 直连模型，绝不放行 Magpie 反代模型；其余非默认原生模型仅用户显式点名时启用，见 [references/model-routing.md](references/model-routing.md#user-named-overrides-and-exclusions)。
5. **Balanced ~50/50 分工 & SSoT (summary; full spec in `model-routing.md`):**
   - **非 Gemini 半壁 · Qwen4（~50% 分担，Qwen4-35B-A3B 混合池，本地 Basalt NVFP4 `2` 槽 + 弹性 Colab 重卡 `G4→H100→A100-HM→A100` [ban `L4`/`T4`]，`2 + active_colab_slots` up to `18`/wave，`high` 默认|`xhigh`，全时段 `0` Gemini 配额）:** **仅接天然边界清晰的有界切片（`<= ~3` 文件、规格明确 + 确定性 L1–L2，严禁强拆紧耦合高难核心）**——配对单测/集成/DOM 测试与 Fixture、脚本/CLI/工具链/配置校验、机械重构与文档清单、只读文件/签名探路、确定性非视觉 `UI-S` 辅助逻辑/单测、`R1a`/公推机械清单扫描、脚本化 `cua-driver` CLI 检查。常规锁 `high`（防 Overthinking，简报给路径/签名/L1–L2，`<120s` 2-hop `session_id`），严禁拿 `xhigh` 跑开放任务；`xhigh` 仅接 `<= ~3` 文件 `<120s` 纯算法/数值核、边界压测与 `>=2026-12-15`（或 Muse 回退）R2 跨家族清单第二视角。保留运维护栏（`1–2` 本地/`>=4` `qwen4-pool.sh status|up|hunt`、`30s` 熔断、`18085`/`18084` 单例 `idle` `browser` 监控、静默回退与 4 硬禁）；全规见 [references/model-routing.md](references/model-routing.md#local-pc-qwen4-dual-slot-offload-lane)。
   - **非 Gemini 半壁 · Muse（仅 `< 2026-12-15`，OpenCode CLI 直连 `opencode/muse-ember-1.1-free`，`medium|high`，`0` Gemini 配额）:** **承接常规/中等难度（`~3–6` 文件、规格清晰 + 确定性 L1–L2；MLCR `22.8%` 故不碰 `>128k` 深层长上下文与高难跨模块架构）非 UI 辅助特性与 Qwen4 溢出**——常规 CRUD/适配器/序列化/CLI 管线/机械跨文件迁移/非视觉 Skill 与文档章节/有界非视觉 TS 数据层、并行非 UI 卫生/打包只读审计、常规 Debug 分支假设排查（与 Hydrogen/Neon 并行）、**R2 跨家族第二视角**及常规非 UI R1 分担（`[P0]`/`[P1]` 须 `file:line`+可复现证据；复杂/高难语义 R1 交 `Hydrogen high` / `Neon medium`）。禁 `web-research`、重视觉、`cua-driver`、高危核心、`@<peer>`/`>128k`，禁派生子代理；见 [references/model-routing.md](references/model-routing.md#muse-specialized-lane)。
   - **原生 Gemini 半壁主力（~50%，核心架构/较高难度编码/视觉交互/高可靠推理）:** **Neon**（禁 `low`；`high` 守 R2 主视角、实时/无锁/HAL/驱动/沙箱/GPU/鉴权加密/破坏性迁移高危核心、棘手多假设/ABI 根因与复杂语义合并；`medium` 担纲较高难度跨文件后端/全栈核心特性与复杂重构、全部视觉样式/动效及复杂交互 UI 组件（`UI-S` 视觉、`UI-M`、`UI-L`）、紧耦合 `@<peer>` 协同、复杂 UI/状态 R1 与复杂视觉 `cua-driver`；`xhigh` 为 Carbon high 冻结回退）；**Hydrogen**（禁 `low` 跑编码/审计；`high` 担纲中高难度非 UI 业务/系统/服务模块开发、跨百文件/`>128k` 长上下文重构与 ABI 追踪、Sanitizer 压力根因分析及高可靠非平凡 R1 代码审查（`91.5%` 非幻觉率）；`medium` 负责永久 `>=3` 路 `web-research`、Swarm `@<peer>` 构建令牌串联与 `>128k` 扫描/UI 预检、结构化 MCP `cua-driver` 多步回放与验证）；**Carbon**（禁 `low`；`medium` 守无基准 `UI-M`/`UI-L` Art Lead `<=3` 文件、`1–2` 轮、`<=60` 行；`high` 守极限并发/内存序/加密证明/死锁与长程重大架构，`<=20%` 冻结回退 `Neon xhigh`）。
   - **External MCP Batch Concurrency & Two-Phase Shared `build-lane`:** collapse **`>= 2`
     non-`web-research`** external MCP workers in the same wave into **1 `magpie_agent_batch`**
     call (fallback `magpie_agent(model: "batch")`); `magpie_agent`/`magpie_agent_batch` are local `cursor-bridge` transport names only — closed whitelist `model` ∈ {`muse` (direct `opencode/muse-ember-1.1-free`, `<2026-12-15` only, else `[muse_sunset_expired]`), `qwen4`/`qwen4*`, `batch`}; **每子任务回执逐条校验 `served` ∈ `{opencode/muse-ember-1.1-free (< 2026-12-15), qwen4*}`**，不符丢弃回退；when multiple writers in a batch touch a shared
     compile target graph, run Phase 1 concurrent edits + file-level static checks only (never touch
     shared `build-lane` concurrently) → Phase 2 serial end-of-wave compiled L1–L2; verify each
     subtask receipt independently & silently fall back only failed slices; see
     [references/model-routing.md](references/model-routing.md#external-mcp-batch-concurrency-non-web-research).

## Rule 1.5: Dynamic Two-Tier Scaling (`Light 0–3` / `Standard 2–50`)

- **Light Tier (`0 <= N <= 3`/wave):** single-module or `<= 4` tightly coupled files. **主代理 `N=0` 允许直接处理 `<= 4` 待改紧耦合文件且主代理自读 `<= 5` 业务源码**；在单模块内鼓励把配套单测/脚本/`<= ~3` 文件常规有界小改分担给 `Qwen4 high` / `<2026-12-15 Muse high`，核心/视觉小改由主代理或 `Neon medium`/`Hydrogen high` 完成。**前置探路：** 超出主代理 `<=3` 小文件预读时，先派 `1–2` 路只读 `Qwen4 high`（或 `<2026-12-15 Muse medium`）提取 `<=25` 行精确 `file:line` + 签名摘要喂给下游写者简报。**Hard mid-session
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
  ops, or 0% 配额下 `web-research` 的 `search_web` 直抓兜底. This boundary holds across **all waves without decay**: if a worker
  stalls or drifts, diagnose/wake/hand off and replace it—**NEVER step in on Primary (`Neon high`)
  to patch worker `[P0]`/`[P1]` business code or unit tests under the excuse of "just a few lines"**
  (Primary's `<= 3` files/`<= 30` lines allowance is strictly for cross-module Hub glue closure;
  route `Qwen4`/`Muse` `[P0]`/`[P1]` fixes back to the original writer via `session_id` warm-reuse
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
  `post_message(text: "@<name> ...")` (or, for `qwen4` / `(Muse only < 2026-12-15)` winners via
  `magpie_agent` passing `session_id` + `allow_writes: true`; if the winner's capability bounds are
  exceeded, hand off via `#seq` to the matching `Neon` / `Hydrogen` writer (or `Carbon high` ONLY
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
  `>= 3` native `swarm` Hydrogen + `tasks: [...]`, default `gemini-4-hydrogen-medium`, deep
  `high|xhigh`; reuse active or new board; **never** `invoke_subagent`, **never** `Muse`, **never**
  `qwen4`; Primary directly fetch-verifies cited URLs & synthesizes—no extra fact-checker/synthesis
  waves). See [references/complexity.md](references/complexity.md).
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
  pixel-exploratory GUI, **`Hydrogen medium|high`** for structured accessibility-tree / mounted-MCP
  multi-step playback & verification, or **`Qwen4 high`** for scripted `cua-driver` CLI state
  sampling & repetitive checks with explicit non-`default` `session` + `end_session`; `Muse` NEVER
  operates `cua-driver`). Once leased to a worker, Primary and all other workers must not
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
| **Primary** | Session agent (Pragmatic Pure Dispatcher) | Decomposition, frozen contracts/leases, dispatch, tiny hub closure (`<= 3` files/`<= 30` lines), receipt acceptance, final report; hands-on for Light `N = 0`, `web-research` synthesis, Q&A, live desktop/app ops (`cua-driver` default), 0% 配额下 `web-research` 的 `search_web` 直抓兜底 |
| **Neon** | `swarm` `gemini-4-neon-medium\|high\|xhigh` *(default `medium`; **ban `gemini-4-neon-low`**; never inertially inherit Primary `neon-high`)* | `high`: **R2 high-risk primary lens**, realtime/lock-free/HAL/driver/sandbox/GPU/auth-crypto/destructive-migration cores, tricky multi-hypothesis/ABI root causes & complex semantic merges; `medium`: **main force for higher-difficulty cross-file backend/full-stack core features & complex refactors, all visual styling/motion and complex interactive UI components (`UI-S` visual, `UI-M`, `UI-L`)**, tight-Swarm `@<peer>` collaboration, complex UI/state R1, complex visual `cua-driver`; `xhigh`: fallback ONLY when `Carbon high` unavailable/frozen |
| **Carbon** | `swarm` `gemini-4-carbon-medium\|high` *(ban `carbon-low`; `high` frozen inside `<= 20%` low-quota band)*; `invoke_subagent` `Model: "pro"` *(single-path read-only visual sign-off only)* | `medium`: UI Art Lead **ONLY** for no-baseline `UI-M`/`UI-L` (`<= 3` focused files, `1–2` turns, `<= 60` lines or `[ui-approved]`); `high`: **ONLY** extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` fallback: `Neon xhigh`) |
| **Hydrogen** | `swarm` `gemini-4-hydrogen-medium\|high\|xhigh` *(`+ tasks: [...]` for `web-research`; `xhigh` deep `web-research` only; **ban `hydrogen-low` for coding/audit**)* or `invoke_subagent` `Model: "flash"` *(允许用于 `18084/18085` 监控锚点或单路极轻量原生只读小任务，优先用 `Qwen4` 分担常规单测/脚本)* | `high`: **main force for mid/high-difficulty non-UI business/system/service modules, cross-hundred-file/`>128k` long-context refactors & ABI tracing, Sanitizer stress root-cause analysis, high-reliability non-trivial R1 code review (`91.5%` non-hallucination)**; `medium`: permanent **`web-research` (`>=3` 路)**, Swarm `@<peer>` build-token chaining & `>128k` scan/UI pre-check, structured MCP `cua-driver` multi-step playback & verification; `>= 2026-12-15` R2 same-family supplement (never sole 2nd lens) |
| **Muse** *(仅 `< 2026-12-15`，OpenCode CLI 直连 `opencode/muse-ember-1.1-free`，到期硬停 `[muse_sunset_expired]`；见 [Muse Specialized Lane](references/model-routing.md#muse-specialized-lane))* | `cursor/magpie_agent(model: "muse")` *(local `cursor-bridge` transport name only; or `magpie_agent_batch` when `>= 2` external MCP workers run in same wave; per-receipt verify `served == opencode/muse-ember-1.1-free`)* | **~50% quota-sharing collaborator (`< 2026-12-15`, `medium|high`, `0` Gemini quota):** routine/medium-difficulty (`~3–6` files, clear spec + deterministic L1–L2; MLCR `22.8%` so NO `>128k` deep long-context or high-difficulty cross-module arch) non-UI auxiliary features & `Qwen4` overflow — routine CRUD/adapters/serialization/CLI pipelines/mechanical cross-file migrations/non-visual Skill & doc chapters/bounded non-visual TS data layers, parallel non-UI hygiene & packaging read-only audits, routine Debug branch-hypothesis investigation (in parallel with Hydrogen/Neon), **R2 cross-family 2nd lens** & routine non-UI R1 sharing (**`[P0]`/`[P1]` MUST cite `file:line` + reproducible evidence**; complex/high-difficulty semantic R1 → `Hydrogen high`/`Neon medium`). **Never `web-research`**, no heavy visual styling, no high-risk cores/R2 primary lens, no `cua-driver`, no `@<peer>`/`>128k`, no nested subagents |
| **Qwen4 Hybrid Pool** | `cursor/magpie_agent(model: "qwen4")` *(local `cursor-bridge` transport name only; `qwen4*` pool aliases allowed; or `magpie_agent_batch` when `>= 2` external MCP workers run in same wave; `2 + active_colab_slots` up to `18`/wave, batch max `20`, zero cloud quota; per-receipt verify `served` ∈ `qwen4*`)* | **~50% quota-sharing collaborator (bounded slices ONLY, `<= ~3` files, clear spec + deterministic L1–L2; NEVER force-split tightly-coupled high-difficulty cores):** paired unit/integration/DOM tests & fixtures, scripts/CLI/tooling/config checks, mechanical refactors & doc checklists, read-only file/signature pre-scouts, deterministic non-visual `UI-S` auxiliary logic/tests, `R1a`/public-push mechanical checklist scans, scripted `cua-driver` CLI checks; default `high` (brief MUST give paths/signatures/L1–L2, `<120s` 2-hop, never `xhigh` on open tasks); `xhigh` ONLY `<= ~3`-file `<120s` pure algorithms/numeric kernels, boundary stress & `>=2026-12-15` (or Muse fallback) R2 cross-family checklist 2nd lens |
| **Argon / Other** | User-named only | Exact routes in [references/model-routing.md](references/model-routing.md#user-named-overrides-and-exclusions) |

**Hard bans:** ZERO workers (including Carbon) may spawn subagents. **All Magpie-proxied models banned** (`magpie-deepseek`/`magpie-grok`/`magpie-codex-*`/proxied `claude/*`/`ai-studio/*`/proxied Gemini; `magpie_quotas` disabled; every `magpie_agent`/`magpie_agent_batch` receipt `served` MUST ∈ `{opencode/muse-ember-1.1-free (< 2026-12-15), qwen4*}` else discard as proxied pollution). `Qwen4` has **4 hard bans**:
(1) `web-research`, (2) exceeding online hybrid pool total slots (`2 + active_colab_slots`, max
`18`/wave, batch max `20`), (3) undecomposed open-ended tasks / `xhigh` on open tasks / non-trivial sole `R1b` reviewer / `R2` primary lens, (4) nested subagents.
`Muse` *(仅 `< 2026-12-15`，到期 `[muse_sunset_expired]` 硬停)*
bans `web-research`, heavy visual styling, high-risk cores/R2 primary lens, `cua-driver`, tight
Swarm `@<peer>`/`>128k` (MLCR `22.8%`，不碰 `>128k` 深层长上下文与高难跨模块架构), and nested subagents. Effort tiers, Muse lane, and `qwen4` pool ops live in
[references/model-routing.md](references/model-routing.md#reasoning-effort),
[references/model-routing.md](references/model-routing.md#muse-specialized-lane), and
[references/model-routing.md](references/model-routing.md#local-pc-qwen4-dual-slot-offload-lane).

## Tiered GUI Architecture (`UI-S / UI-M / UI-L`) & Anti-Tunnel-Vision

- **`UI-S` (Simple / deterministic UI — NO `@ui-carbon`, 1-agent one-shot):** copy/label edits, visibility/conditional rendering, aligning to existing design system/baseline styling, popup positioning/size/animation sync/event state/perf fixes, single-component tweaks introducing no new palette/design system — **NEVER dispatch `@ui-carbon`**! **均衡分工：视觉/交互由 `Neon medium`（或 Light `N=0`）主导，纯确定性状态/单测分担给 `Qwen4 high`**（免 `@ui-carbon`；紧耦合复杂交互/状态交 `Neon medium` / `Hydrogen high`）to implement + self-test in one shot; deterministic unit/DOM/live verification closes as **R0** (complex stateful logic → `R1b`).
- **`UI-M`/`UI-L` 均衡协同:** **`Neon medium` 主导组件与视觉交互实现**，同波配 `Qwen4 high`（有界状态辅助/Adapter/DOM 单测）与 `Hydrogen medium`（`>128k` 单体 UI 与看板 `@<peer>` 机械预检；小体量清单预检可用 `Qwen4 high`）分担 ~50% 外围工作量，`@ui-carbon` 仅守无基准 `UI-M` 与 `UI-L`（`<=3` 文件、`1–2` 轮、`<=60` 行或 `[ui-approved]`）。有既有基线则直写并跳过 Carbon。
- **Anti-Tunnel-Vision hard rule (防单模型钻牛角尖):** UI/复杂交互/状态缺陷经单模型 `1–2` 轮未根治时，**严禁同模型原地叠补丁**——`Neon` 卡死 → 复杂状态/`>128k` 换 `Hydrogen high`（纯确定性数学核可用 `Qwen4 xhigh`）；`Qwen4` 表现欠佳 → 立即交 `Neon medium` / `Hydrogen high` 接手。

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
*(R2 second orthogonal lens MUST be cross-family; `Qwen4` R1 is checklist-only and never sole
reviewer for non-trivial code; Muse findings require `file:line` + reproducible
evidence to be graded `[P0]`/`[P1]`, `(Muse only < 2026-12-15, see Muse
Specialized Lane)`)*:

- **R0 (0 LLM reviewers):** read-only audits (`#seq` peer conflict alignment only—no secondary
  review of auditors); `web-research`; mechanical/format/config/doc/test-only patches with
  automated checks; no-code `cua-driver` desktop GUI tasks proved closed by fresh deterministic
  checkpoint verification (`verify_state` or targeted `get_window_state`); **`UI-S`** changes
  closed by automated frontend unit/DOM tests or live visual verification; non-high-risk
  single-point bugfixes with deterministic failing->passing reproducer + adjacent regression +
  build/schema check.
- **R1 两段式均衡分担 (1 non-author reviewer 分两段):** **R1a（可选）** = `Qwen4 high` 机械清单预检（links/schema/allowlist/privacy/size/redlines/build/test coverage）；仅平凡机械/测试/配置/清单且 L1–L4 全绿无高危面可单独闭环。**R1b** 非平凡代码由 **`Hydrogen high`（主力高可靠语义审） / `<2026-12-15 Muse high`（常规非 UI 模块分担额度，须 `file:line`+证据） / `Neon medium`（复杂 UI/交互状态）按难度分担**。`Qwen4 high` **MUST NOT act as sole R1b reviewer for non-trivial code**. `UI-M` (w/o baseline) / `UI-L` visual: single-pass `Carbon medium` (`<= 60` lines, `1–2` turns) sign-off IS the review. 写者 L1–L2 通过且 diff 冻结后，先跑（或与 L3–L4 并行跑）R1a `Qwen4 high` 清单预检止损，通过后再按需唤醒 R1b 语义审查员（不再并行于 L1–L2，以免读到未冻结脏 diff）。
- **R2 (`>= 2` independent read-only reviewers — strict 4-category allowlist):** (1) ALL public
  GitHub pushes (Light & Standard, zero exemptions), (2) realtime / low-level concurrency &
  lock-free memory safety, drivers/HAL/sandbox/low-level graphics or GPU cores, auth/crypto/
  security boundaries, or destructive persistence / database migrations & core state machines,
  (3) core frozen shared interfaces, major cross-module architectural refactors / complex semantic
  merges, or `orchestrator` core routing/security-redline changes, (4) explicit user request.
  **Primary lens:** non-author `Neon high` (never `Muse` or `Qwen4`; mandatory whenever the change
  touches an R2 category, regardless of author—`Hydrogen`/`Qwen4` included). **2nd orthogonal lens
  (MUST be cross-family):** `< 2026-12-15` `Muse high` (`file:line` + reproducible evidence required
  for `[P0]`/`[P1]`); **`>= 2026-12-15` (or `< 2026-12-15` fallback on `Muse` error/unavailability): `Qwen4 xhigh` checklist-only lens**
  (security redlines, privacy/secrets, input validation, test coverage, build hygiene). **同族第三审 `Hydrogen high` 默认省略**，仅 `>=2026-12-15` 跨百文件深语义确需时选配 — **NEVER `Hydrogen` alone as R2 2nd lens** (same Gemini 4 family as Neon).
- **Zero Full Re-Review, Mandatory Writer Warm-Reuse for `[P0]`/`[P1]` Fixes & Max 1 Delta Re-Check:**
  any `[P0]`/`[P1]` from `Muse` MUST include `file:line` + reproducible evidence. When review finds
  `[P0]`/`[P1]` in `Qwen4`- or `Muse`-authored code, **MUST route fixes + regression tests back to
  the original writer via `session_id` (`allow_writes: true`) warm-reuse** (or another eligible
  writer slot)—**strictly forbid Primary (`Neon high`) from stepping in to patch worker `[P0]`/`[P1]`
  business code or unit tests** under the excuse of "just a few lines". After `[P0]`/`[P1]` fixes,
  never re-run full review or wake other reviewers; warm-reuse only the original finding's reviewer
  in place via `post_message` (or `session_id` for `Muse` / `qwen4` reviewers; never call
  `swarm(action: "model")` just to downgrade; only if unavailable, spawn `(Muse only < 2026-12-15)`
  `high` / native `Hydrogen high` for non-trivial `[P1]` delta, `Qwen4 high` for checklist delta,
  `Neon medium` for complex UI/state, `Carbon medium` for pure visual UI, and retain `R2`/`Neon high`
  for high-risk core findings) to check incremental `git diff` + new test/scan output, capped at
  1 round (unresolved -> `@coordinator`). Skip LLM re-review if a `[P1]` is directly proved closed by
  a deterministic test/scan. `[P0]`/`[P1]` block merge; `[P2]` is non-blocking (max 3 bullets, no
  rework); suppress `[P3]` nitpicks by default.
- **Iterative delta review (long sessions):** across sustained multi-round iterations (e.g.
  R1–R10), run a lightweight incremental review before cloud/deploy whenever a major
  architecture/algorithm change lands or at least every `<= 3` substantive code rounds (non-trivial
  non-high-risk: `(Muse only < 2026-12-15)` `high` / native `Hydrogen high` / `Neon medium`; checklist:
  `Qwen4 high`; high-risk core keeps R2). Full gate & L1–L5 validation in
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
