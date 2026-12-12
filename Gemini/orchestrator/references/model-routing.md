# Model Routing & Dispatch Primitives (Antigravity SSoT)

On-demand single source of truth for Antigravity native model IDs, reasoning
effort, quota checks, dispatch primitives, route receipts, the capability-gated
division (native **Carbon** / **Neon** / **Hydrogen** + **Muse Specialized
Lane** [only `< 2026-12-15`, see section below] + **Local PC Basalt + Elastic
Colab Multi-GPU Qwen4 Hybrid Pool**), and external MCP multi-worker batch
concurrency. **Balanced ~50/50 Capability-Matched Co-Dispatch (hard rule):**
in healthy quota, target **~50% native Gemini main force** (`Neon` / `Hydrogen`
/ `Carbon` carry core / high-difficulty / complex-refactor / visual-UI /
high-reliability-review work) **+ ~50% non-Gemini quota-sharing**
(**Qwen4** all periods + **Muse** `< 2026-12-15` carry bounded slices / tests /
toolchains / routine auxiliary modules / cross-family audits in the same wave)
— neither lane hard-chews work outside its proven sweet spot (see Capability
Matrix and the three-band quota policy in [Quota
Eligibility](#quota-eligibility)). **All Magpie reverse-proxy models are
explicitly excluded** (see [User-Named Overrides and
Exclusions](#user-named-overrides-and-exclusions)); `cursor/magpie_agent` and
`magpie_agent_batch` are local `cursor-bridge` transport names only, with a
closed `model` allowlist (see [External MCP Batch Concurrency
(Non-Web-Research)](#external-mcp-batch-concurrency-non-web-research)). For
scaling tiers and Flat Swarm topology see `complexity.md`; for `R0/R1/R2`
review gates and security redlines see `verification.md`.

> **Project-agnostic routing (hard rule):** all model / effort / lane assignments below are keyed
> only on generic task traits (task type, risk class, context size, coupling, file count, quota).
> Never add a routing entry keyed on a specific project, repository, product, directory, file
> path/name, symbol or build target. Workspace-specific facts belong in that workspace's
> `AGENTS.md` / domain skills and may only be mapped onto these generic traits.

## Capability Matrix

| Model | Empirical Evidence (2026-12 authoritative measured benchmarks) | Primary Responsibility (Balanced ~50/50: Gemini main force + non-Gemini sweet spots) | Prohibited / Bounds |
|---|---|---|---|
| **Carbon** (`medium \| high`) | AA `60`, Terminal-Bench 4.1 **`66.2%` (#1)**, OSWorld-2.1 **`81.5%`**, GraphWalks 1M `96.2%`, Gray Swan IPI **`0.0%`**, Design Arena **`1768` Elo (#4)**; `73 tok/s`, TTFT `69.6s`, `$7.76/task` (extremely slow and expensive — moat-only). | `medium`: baseline-free (`w/o` baseline) `UI-M`/`UI-L` Art Lead only (`<= 3` files, `1–2` turns, `<= 60` lines); `high`: extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, long-horizon major architecture. | Ban `carbon-low`; freeze `carbon-high` inside `<= 20%` low-quota band; never `UI-S` or `UI-M` w/ baseline; never routine coding overflow; never spawn subagents. |
| **Neon** (`medium \| high \| xhigh`) | AA **`62/60/55`** (`xhigh/high/medium`), AA Coding Agent **#1 (`58.6`)**, FrontierCode 2.0 `44.4%`, Terminal-Bench `65.2%/63.6%`, SEC-bench Pro `90.5%`, `106–108 tok/s`, cost vs Carbon **`~52%` lower** (`$1.90/$3.74/$6.44`). | **Production coding & UI core main force.** `medium`: higher-difficulty cross-file backend / full-stack core features & refactors, ALL visual styling / CSS tokens / motion & complex interactive components (`UI-S` visual, `UI-M`, `UI-L`), tightly-coupled `@<peer>` backend, complex UI/state R1, complex visual `cua-driver`; `high`: **R2 primary lens**, high-risk cores, thorny ABI root causes; `xhigh`: fallback when `carbon-high` unavailable/frozen. | Ban `gemini-4-neon-low`; still never inertially inherit Primary `neon-high` for genuinely bounded routine slices (Qwen4/Muse sweet spots); never spawn subagents. |
| **Hydrogen** (`medium \| high \| xhigh`) | AA `54/51/41` (`xhigh/high/medium`), Terminal-Bench `56.1%` (`high`) vs `28.3%` (`medium`) / `6.6%` (`low`) — a cliff, OSWorld-2.1 `77.6%`, `175–184 tok/s`, **non-hallucination `91.5%`** (`$0.80/$1.87`). | **Fast high-reliability non-UI main force & long-context engine.** `high`: medium-high-difficulty non-UI business / systems / service module implementation, cross-hundred-file / `> 128k` architecture refactors & ABI tracing, Sanitizer stress root-cause, structured `cua-driver` complex verification, **high-reliability non-trivial R1 semantic review (`91.5%` non-hallucination)**; `medium`: permanent **`>= 3`-way `web-research`**, `> 128k`–`1M` scans & monolithic UI, Swarm `@<peer>` build chaining & UI pre-check, structured MCP `cua-driver` multi-step playback. | **Ban `hydrogen-low` for coding/audits** (Terminal-Bench `6.6%` cliff); do not spend Hydrogen on genuinely bounded Qwen4-sweet-spot slices (tests/toolchains) when quota is tight — but medium-high non-UI work is Hydrogen's to lead, not Muse/Qwen4's; **never** sole R2 2nd lens (same Gemini 4 family as Neon); `xhigh` for deep `web-research` only; never spawn subagents. |
| **Argon** (`low \| medium \| high`) | AA `51`, `59 tok/s`, `$7.06/task`; fully superseded by Carbon/Neon. | **User explicitly names native direct-connect Argon only.** | Never proactively dispatched; never via any Magpie reverse proxy (see exclusions). |
| **Muse Ember 1.1** (`opencode/muse-ember-1.1-free`, only `< 2026-12-15`) | Meta native `1M` context / `524K` output (`98%` cache hit, no long-context surcharge), AA `41`, Coding Agent Index `46`, Terminal-Bench 4.1 `54.0%` (**~2× Hydrogen `medium`**), LiveBench Coding `78.2%` / Reasoning `90.6%`, Arena WebDev `1642` / AA-3D `1690` (#10), `296 tok/s`, tool-error rate `0.81%`; weaknesses: hallucination `24.2%` / Omniscience `25.0%`, FrontierCode `29.7%` / Long Agentic `40.1%`, OpenCode `plan` cancels Web Search (`4/4` fail) + multi-step verbal-only/no-tool stagnation risk. | **Routine / medium-difficulty non-UI quota-sharing collaborator** *(Muse only `< 2026-12-15`, see [Muse Specialized Lane](#muse-specialized-lane))*: `~3–6`-file clear-spec routine CRUD / adapters / CLI pipelines / mechanical migrations / non-visual Skills & doc chapters / bounded TS data helpers, plus Qwen4 overflow; parallel non-UI hygiene audits, routine debug-branch hypotheses, **R2 cross-family second lens** and routine non-UI R1 sharing (`[P0]`/`[P1]` require `file:line` + reproducible evidence). High-difficulty cross-module architecture and `> 128k` deep long-context work go to `Neon medium` / `Hydrogen high` (Muse FrontierCode `29.7%`, MLCR `22.8%`, hallucination `24.2%`). | Hard sunset `>= 2026-12-15`; **never `web-research`**; no heavy visual CSS/tokens/motion, high-risk cores/R2 primary lens, `cua-driver`, `@<peer>` / `> 128k` (restore hard boundary — `> 128k` stays Hydrogen), or subagents; mandatory anti-verbal-stagnation gate (target files + expected actions in brief, verify disk `git diff --stat` + raw L1–L2). |
| **Qwen4-35B-A3B** (`Basalt NVFP4 + Colab`, all periods zero-quota base) | Alibaba MoE (`35B` / `~3–3.8B` active + PLE, native `1M` / local `128k–131k`), NVFP4 W4A16 retains `~90.5%` BF16 top-1 agreement, HumanEval+ `88.41%`, DeepSWE v1.1 `61.8`, LiveCodeBench v6 `61.67%`, BFCL v3 tool-calling `90.48%`, GPQA `86.9%` / AIME `83.3%`, `147–289 tok/s`; weaknesses: `xhigh` open-ended Overthinking (avg `205k` output tokens / `23.2 min` / `37%` `<think>` spin without delivering patch), open multi-library terminal ceiling low (Terminal-Bench `21.2%`, FrontierCode `16.1%`, BigCodeBench-Hard `24.32%`), very weak obscure-fact recall (SimpleQA `6.50%`, Omniscience `18.9%`). | **Bounded-slice quota-sharing base (`<= ~3` files, clear spec + deterministic acceptance)**: same-wave companion unit/integration/DOM tests & Fixtures, scripts/CLI/toolchains, mechanical refactors / checklists / docs, read-only probes, deterministic non-visual `UI-S` helpers & unit tests, `R1a` / public-push mechanical scans, scripted `cua-driver` CLI state sampling (see Qwen4 Hybrid Offload Pool); `xhigh` ONLY `<= ~3`-file `< 120s` pure algorithm/numerical kernels, adversarial stress, and `>= 2026-12-15` (or Muse-unavailable fallback) R2 checklist lens (anti-Overthinking guardrails + signature-fed briefs retained). **Never force-decompose tightly-coupled high-difficulty modules into Qwen4.** | **Never `xhigh` open-ended coding** (Overthinking iron rule — default `high`); **never** unbounded `> ~3`-file/open-ended coding, sole R1 on non-trivial code, R2 primary/general semantic R2 lens, or high-risk cores; **never `web-research`**; never exceed online slots or spawn subagents. |

## Native Model IDs

All native Gemini models share the single Antigravity `Gemini · 7 days` /
`Gemini · 5 hours` pool:

| Model | Native Dispatch & Exact IDs | Primary Role |
|---|---|---|
| **Neon** | `swarm` `gemini-4-neon-medium\|high\|xhigh` *(always `swarm`; production/UI main force — **strictly forbid `gemini-4-neon-low`**; never inertially inherit Primary `neon-high` for genuinely bounded routine slices; `invoke_subagent` only exposes `flash`/`pro`/`inherit`)* | `medium`: higher-difficulty cross-file backend/full-stack core features & refactors, ALL visual styling/CSS tokens/motion & complex interactive components (`UI-S` visual, `UI-M`, `UI-L`), tightly-coupled `@<peer>` backend, complex UI/state R1, complex visual `cua-driver`; `high`: **R2 primary lens**, high-risk cores (realtime/HAL/sandbox/GPU, destructive migrations/core state machines, complex semantic merges), thorny multi-hypothesis/ABI root causes; `xhigh`: fallback when `Carbon high` unavailable/frozen. Genuinely bounded tests/toolchains/routine slices go to Qwen4/Muse (see Reasoning Effort) |
| **Carbon** | `swarm` `gemini-4-carbon-medium\|high` *(strictly forbid `gemini-4-carbon-low`; `high` frozen in `<= 20%` low-quota band)* or `invoke_subagent(..., Model: "pro")` *(single-path read-only visual sign-off only)* | `medium`: Tiered UI Art Lead (`@ui-carbon`, `UI-M` w/o baseline & `UI-L` only — skip `UI-S` & baseline `UI-M`; `<= 3` focused files, `<= 60`-line spec or `[ui-approved]` in `1–2` turns); `high`: extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture |
| **Hydrogen** | `swarm` `gemini-4-hydrogen-medium\|high\|xhigh` *(`+ tasks: [...]` for `web-research`; default `medium`, `xhigh` deep `web-research` only; **never** `invoke_subagent` for `web-research`; **ban `hydrogen-low` for coding/audits**)* | `high`: medium-high-difficulty non-UI business/systems/service modules, cross-hundred-file/`> 128k` architecture refactors & ABI tracing, Sanitizer stress root-cause, structured `cua-driver` complex verification, **high-reliability non-trivial R1 semantic review (`91.5%` non-hallucination)**, R2 same-family supplement (paired with `Qwen4 xhigh` checklist, never sole R2 2nd lens); `medium`: permanent **`>= 3`-way `web-research`**, `> 128k`–`1M` scans & monolithic UI, Swarm `@<peer>` board collaboration (build-lane chaining, UI pre-check, board-inline tracing/reviews), structured MCP `cua-driver` multi-step playback, unscripted exploratory MCP `cua-driver`. **Hard ban:** never spawns subagents |
| **Argon** | `swarm` `gemini-4-argon-low\|medium\|high` | Default `medium`; **user-named only** (never proactively dispatched) |

## Reasoning Effort

Default to the lowest effort that cleanly solves the slice. **Balanced
~50/50 Capability-Matched Co-Dispatch (hard rule):** classify by proven
sweet spot, not by quota reflex — **~50% native Gemini main force** (`Neon`
production/UI core + R2, `Hydrogen` medium-high non-UI + long-context + `R1b`,
`Carbon` Art Lead / extreme proofs) and **~50% non-Gemini quota-sharing**
(Qwen4 bounded slices/tests/toolchains all periods; Muse routine
`~3–6`-file non-UI collaboration `< 2026-12-15`) run in the same wave.
Higher-difficulty work goes to Neon/Hydrogen to lead; never hard-force
Qwen4/Muse onto high-difficulty tasks, and never force-decompose
tightly-coupled high-difficulty modules just to feed zero-quota slots.

- **Light Tier (`N=0`) unified definition:** Primary may self-handle with
  `N=0` (no subagent) ONLY when the slice touches `<= 4` files to modify AND
  Primary self-reads `<= 5` business source files. Hard upgrade (must
  dispatch) when ANY of: self-read would exceed `> 5` business source files,
  modification exceeds `> 4` files, or the work spans `>= 2` hypotheses /
  modules. (Single-step Q&A remains `N=0` by nature.)
- **Capability-matched split (same-wave):** (1) **Qwen4 sweet spot** —
  genuinely bounded `<= ~3`-file slices (clear spec + deterministic
  acceptance: companion unit/integration/DOM tests & Fixtures,
  scripts/CLI/toolchains, mechanical refactors, checklists/docs, read-only
  probes, deterministic non-visual `UI-S` helpers/unit-tests, `R1a`/public-push
  mechanical scans, scripted `cua-driver` CLI state sampling) fill Qwen4
  `high` slots (`< 120s` each, 2-hop `session_id`); (2) **Muse sweet spot
  (`< 2026-12-15`)** — routine `~3–6`-file clear-spec non-UI work (CRUD /
  adapters / CLI pipelines / mechanical migrations / non-visual Skills &
  doc chapters / bounded TS data helpers) + Qwen4 overflow; (3) **Gemini main
  force** — higher-difficulty cross-file backend/full-stack cores & refactors
  and all visual UI go to **Neon `medium`**, medium-high non-UI modules /
  cross-hundred-file / `> 128k` work and high-reliability non-trivial `R1b`
  go to **Hydrogen `high`**, `R2` primary / high-risk cores to **Neon
  `high`**, extreme proofs/deadlock/long-horizon architecture to **Carbon
  `high`** (fallback `Neon xhigh` if unavailable/frozen). High-difficulty
  cross-module architecture and `> 128k` deep long-context work NEVER go to
  Muse (FrontierCode `29.7%`, MLCR `22.8%`, hallucination `24.2%`).
- **No low-tier dumping:** a slice admissible only at `low` effort is never
  dispatched at `low` — re-route it to Qwen4 `high`, Muse `medium`, or the
  capability-matched Gemini lane.
  `invoke_subagent(Model: "flash")` is allowed ONLY for the right-sidebar
  `18084`/`18085` monitor single-step navigation anchor or a single
  ultra-lightweight native read-only task; routine single bounded tasks go
  via `magpie_agent(model: "qwen4")`.
- Never inertially inherit Primary's `neon-high` for genuinely bounded
  routine slices; strictly ban `gemini-4-neon-low`, `gemini-4-carbon-low`,
  and `hydrogen-low` for coding/audits; freeze `gemini-4-carbon-high` inside
  `<= 20%` quota:

| Model | Effort Tier | Allowed Scope |
|---|---|---|
| **Neon** | `medium` *(production & UI core main force; **`gemini-4-neon-low` banned**)* | Higher-difficulty cross-file backend/full-stack core features & refactors; ALL visual styling/CSS tokens/motion & complex interactive components (`UI-S` visual, `UI-M`, `UI-L`); tightly-coupled `@<peer>` backend / shared complex state; complex UI/state R1 *(apply Anti-Tunnel-Vision after 1–2 failed rounds)*; complex visual `cua-driver`. Genuinely bounded tests/toolchains/routine files still go to Qwen4/Muse |
| **Neon** | `high` *(R2 primary & high-risk cores)* | **R2 high-risk primary review lens**; realtime / low-level concurrency & lock-free memory safety, drivers/HAL/sandbox/low-level graphics or GPU cores, auth/crypto/security boundaries, destructive persistence/database migrations & core state machines; complex semantic merge conflicts; thorny multi-hypothesis/ABI root-cause diagnosis & deep systems read-only audits |
| **Neon** | `xhigh` *(fallback only)* | **Fallback ONLY** when `gemini-4-carbon-high` is unavailable or frozen in the `<= 20%` low-quota band for extreme concurrency/memory-ordering/crypto proofs, deadlock root causes, or long-horizon major architecture |
| **Carbon** | `medium` *(UI Art Lead)* | **`UI-M` (without reference baseline) & `UI-L` ONLY** (`UI-S` and baseline `UI-M` skip Carbon). Reads `<= 3` focused files and MUST output a concise `<= 60`-line spec or `[ui-approved]` within **`1–2` turns**. For `UI-L` touching `>= 2` files or large diffs, run a capability-matched mechanical pre-check first (`Hydrogen medium` for single-file `> 128k` / Swarm `@<peer>`; otherwise a bounded read-only probe) |
| **Carbon** | `high` *(deep safety & architecture; **frozen in `<= 20%` quota band**)* | **ONLY** extreme lock-free concurrency, memory-ordering, crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` low-quota band: automatically frozen, fall back to `Neon xhigh`). **Ban `gemini-4-carbon-low`** |
| **Hydrogen** | `medium` *(fast long-context/web engine; **ban `hydrogen-low` for coding/audits**)* | Default permanent **`>= 3`-way `web-research`**; `> 128k`–`1M` monorepo scans & monolithic UI; real-time Swarm `@<peer>` board collaboration (build-chaining, single-file `> 128k` or Swarm `@<peer>` UI mechanical pre-check, build/test/sanitizer/deploy token chaining); structured MCP `cua-driver` multi-step playback; unscripted exploratory MCP `cua-driver` |
| **Hydrogen** | `high` *(non-UI main force; R1b high-reliability lead)* | Medium-high-difficulty non-UI business/systems/service module implementation; cross-hundred-file/`> 128k` architecture refactors & ABI/dependency/call-graph tracing; sanitizer (ASan/TSan/UBSan) stress & log root-cause (mandatory R2 dual-review with `Neon high` on high-risk cores); structured MCP `cua-driver` complex verification; **high-reliability non-trivial R1 semantic review (`91.5%` non-hallucination)**; R2 same-family supplement paired with `Qwen4 xhigh` cross-family checklist (never sole R2 2nd lens); deep `web-research` |
| **Hydrogen** | `xhigh` | Deep-dive `web-research` slices **ONLY** |
| **Qwen4** | `high` *(bounded-slice quota-sharing base; `low/medium` normalized to `high` by bridge)* | Genuinely bounded `<= ~3`-file slices only: companion unit/integration/DOM tests & Fixtures, scripts/CLI/toolchains, mechanical refactors, checklists/docs, read-only probes (`<= 25` lines `file:line` + signature summary), deterministic non-visual `UI-S` helpers/unit-tests — never force-decomposed tightly-coupled high-difficulty modules; see Qwen4 Hybrid Offload Pool |
| **Muse** | `medium` *(`< 2026-12-15` only; routine collaborator)* | Pre-probe read-only recon; routine `~3–6`-file clear-spec non-UI slices (CRUD/adapters/CLI pipelines/mechanical migrations/non-visual Skills & docs/bounded TS data helpers); non-UI hygiene audits; routine non-UI R1 sharing (evidence gate) |
| **Muse** | `high` *(`< 2026-12-15` only; routine upper end — NOT high-difficulty)* | Upper end of the routine band only: clear-spec `~3–6`-file non-UI work with deterministic L1–L2, routine debug-branch hypotheses, **R2 cross-family second lens** (evidence gate applies). Hard boundary restored: no `@<peer>` / `> 128k` — high-difficulty cross-module architecture and `> 128k` deep long-context work go to `Neon medium` / `Hydrogen high` (FrontierCode `29.7%`, MLCR `22.8%`, hallucination `24.2%`) |

**Front probe (mandatory before writer briefs on non-trivial
slices):** dispatch `1–2` read-only probes (Qwen4 `high` / Muse `medium`,
`< 2026-12-15`) extracting `<= 25` lines of `file:line` anchors + signature
summaries into the writer brief — this compensates Qwen4's weak obscure-fact
recall (SimpleQA `6.50%`) and prevents writers from re-reading blind.

## Muse Specialized Lane

> **Effective Window, Positioning & Hard Sunset:** Strictly **local date
> `< 2026-12-15`** (inclusive of `2026-12-14`). Starting **`2026-12-15 00:00`
> local time (`>= 2026-12-15`)**, **Muse is hard-disabled** — calling Muse is
> strictly forbidden even as a fallback (`cursor-bridge` code layer hard-blocks
> it with `[muse_sunset_expired]`), and all Muse roles flow seamlessly to native
> `swarm` `Hydrogen` (`medium|high`; `high` first choice for `> 128k`/complex
> non-UI coding & R1b) + `Neon` (`medium|high`) + `Qwen4` capability-gated slots
> (`xhigh` R2 cross-family checklist lens). Outside this
> section, docs reference this window compactly as `(Muse only < 2026-12-15, see
> Muse Specialized Lane)`. **Positioning:** **routine / medium-difficulty
> non-UI quota-sharing collaborator** `< 2026-12-15` within the Balanced
> ~50/50 split (Meta native `1M`
> context / `524K` output, `98%` cache hit with no long-context surcharge; AA
> `41`, Coding Agent Index `46`, Terminal-Bench `54.0%` — ~2× Hydrogen
> `medium` — LiveBench Coding `78.2%` / Reasoning `90.6%`, `296 tok/s`,
> tool-error `0.81%`; weaknesses: hallucination `24.2%` / Omniscience `25.0%`,
> FrontierCode `29.7%` / Long Agentic `40.1%`, OpenCode `plan` Web-Search
> cancellation `4/4`, multi-step verbal-only stagnation risk — all gated
> below).

- **Dispatch primitive & model:**
  `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent", Arguments: { model: "muse", prompt, cwd, allow_writes: false|true, reasoning_effort: "medium"|"high", session_id? })`
  — resolves to **`opencode/muse-ember-1.1-free`** (accepted aliases: `muse`,
  `muse-ember`, `opencode/muse-ember-1.1-free`). Pass `allow_writes: false`
  (`--agent plan`) for read-only tasks and `allow_writes: true` (`--agent build
  --auto`) for non-UI write/exec tasks; always pass `reasoning_effort`
  explicitly (omitted defaults to bridge `high`).
- **Routine quota-sharing roles during `< 2026-12-15` (Balanced ~50/50 — Muse is a collaborator, not the main force):**
  1. **Routine / medium-difficulty non-UI collaboration (`allow_writes: true`; `medium` mechanical, `high` upper-routine only):**
     `~3–6`-file clear-spec slices with deterministic L1–L2 acceptance —
     routine CRUD / adapters / CLI pipelines / mechanical migrations /
     non-visual Skills & documentation chapters / bounded TS data helpers —
     plus overflow from Qwen4's bounded slices. Paired with a strong Primary
     plan & deterministic L1–L2 acceptance; batched with `qwen4` inside **1
     `magpie_agent_batch` call** when `>= 2` external MCP workers run in the
     same wave. High-difficulty cross-module architecture and `> 128k` deep
     long-context work are NOT Muse's — they go to `Neon medium` /
     `Hydrogen high` (FrontierCode `29.7%`, MLCR `22.8%`, hallucination
     `24.2%`).
  2. **Bounded non-visual TS data helpers only (`allow_writes: true`, `medium|high`):**
     bounded TS data helpers (types / data binding / deterministic logic &
     tests) as part of routine slices. **Still banned:** heavy visual CSS /
     design tokens / motion feel and all visual UI (`Neon medium` / Carbon
     Art Lead), `web-research`, `cua-driver`, high-risk cores / R2 primary
     lens, `@<peer>` / `> 128k`.
  3. **Cross-family second lens & routine R1 sharing (`allow_writes: false, reasoning_effort: "high"`, strict evidence gate):**
     **R2 cross-family second lens** (paired with native `Neon high`) and
     **routine non-UI R1 sharing** for `Qwen4`-authored or routine code;
     high-reliability non-trivial `R1b` semantic review is led by
     `Hydrogen high` (`91.5%` non-hallucination), with Muse as routine
     contributor — never sole high-reliability `R1b`.
     **Mandatory evidence gate (`24.2%` hallucination rate):** any Muse review
     finding **MUST include `file:line` (`path:line`) + reproducible evidence**
     (concrete repro command, test, or exact code trace) before it may be
     graded `[P0]` or `[P1]`; unsupported findings cannot block merge.
  4. **Parallel non-UI hygiene audits, routine debug-branch hypotheses & public-push scans (`allow_writes: false, medium|high`):**
     parallel stability/packaging/dead-code/input-validation/CI-hygiene
     audits, routine (single-branch) debug hypotheses, and public-push
     security scans (never `web-research`, never multi-hypothesis deep
     root-cause — that stays `Neon high` / `Hydrogen high`).
- **Anti-verbal-stagnation gate (mandatory for every Muse write brief):**
  the brief MUST list target files + expected actions (exact paths, intended
  edits/commands) — Muse's known multi-step failure mode is verbal-only
  narration without tool calls. Primary MUST verify on disk
  (`git diff --stat` + raw L1–L2 output) after every `allow_writes: true`
  Muse task; a receipt without a matching diff is treated as stagnation and
  re-dispatched with a narrower, action-explicit brief via `session_id`.
- **Parallelism, warm reuse & board relay:**
  - Aggregate **`>= 2` external MCP workers** in the same wave (`>= 2 × muse`
    or `qwen4 + muse`) into **1 batch call** per
    [External MCP Batch Concurrency (Non-Web-Research)](#external-mcp-batch-concurrency-non-web-research).
  - Warm reuse via returned `session_id`; because Muse is not a `swarm` board
    member, Primary relays `#seq` cross-role handoffs and enforces `<= 1`
    exclusive write lease/path & single `build-lane` serialization.
- **Hard redlines & fallback:**
  - **NEVER run `web-research`:** OpenCode `plan` mode cancels Web Search as an
    interactive permission request (`4/4` observed failure); `web-research` runs
    exclusively on native `swarm` `Hydrogen`.
  - **NEVER** write heavy visual CSS / design tokens / motion feel (bounded
    non-visual TS data helpers ARE allowed — see role 2; heavy visual goes to
    `Neon medium` / Carbon Art Lead), spawn subagents (`严禁派生任何子代理`),
    touch high-risk cores / R2 primary lens, take `cua-driver` desktop control,
    or force-fit `@<peer>` / `> 128k` (hard boundary restored — `> 128k` and
    cross-hundred-file deep ABI tracing stay Hydrogen; high-difficulty
    cross-module architecture stays `Neon medium` / `Hydrogen high`).
  - **NEVER** proxy any Gemini model (`Carbon`, `Neon`, `Hydrogen`) through
    Magpie.
  - **Fallback (`< 2026-12-15` only):** on `opencode`/Muse error or
    unavailability, silently fall back to `Qwen4 xhigh` cross-family checklist
    lens (+ optional `Hydrogen high`, never `Hydrogen` alone) for R2 2nd lens,
    and to native `swarm` `Hydrogen` (`medium|high`) / `Neon medium` (or `Qwen4`
    for eligible bounded slices) for other roles. Starting `>= 2026-12-15 00:00`,
    never invoke Muse (`[muse_sunset_expired]`).

<a id="local-pc-qwen4-dual-slot-offload-lane"></a>
## Qwen4 Hybrid Offload Pool (Local PC Basalt + Elastic Colab)

- **Runtime & bounded-slice quota-sharing role:** Hybrid pool combining **Local PC Basalt NVFP4
  (`2` slots)** and **elastic Google Colab 5-layer isolated `1–4` high-bandwidth
  heavy GPUs (`G4 → H100 → A100-HM → A100`, `2–4` slots/GPU; strictly forbid
  downgrading to `L4`/`T4`)** running `Qwen4-35B-A3B` (Alibaba MoE, `35B` /
  `~3–3.8B` active + PLE, native `1M` / local `128k–131k` context; NVFP4 W4A16
  retains `~90.5%` BF16 top-1 agreement; HumanEval+ `88.41%`, DeepSWE v1.1
  `61.8`, LiveCodeBench v6 `61.67%`, BFCL v3 `90.48%`, GPQA `86.9%` / AIME
  `83.3%`, `147–289 tok/s`; best
  container: **Claude Code `--bare` directly via `cursor` MCP** with full
  `Read/Grep/Glob/Bash/Edit/Write` toolchain and `--resume` session warm reuse
  via `session_id`), consuming **zero cloud Gemini quota** across all dates.
  `cursor-bridge` auto-discovers active nodes via `qwen4-pool.json`, delivering
  **simultaneous full-load true parallelism** across local PC + Colab,
  `session_id`/`cwd` prefix-sticky routing, and a **`30s` disconnect
  circuit-breaker** that falls back to local PC automatically.
- **Abstract dispatch primitive (privacy redline):**
  `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent", Arguments: { model: "qwen4", prompt, cwd, allow_writes: false|true, reasoning_effort: "high"|"xhigh", session_id? })`
  (accepted aliases: `qwen4`, `qwen4-pool`, `qwen4-colab`, `qwen4-local`,
  `local-qwen4`, `local/qwen4`, `qwen4-35b-a3b`, `qwen4-max-35b`, `pc-qwen4` ->
  dynamic `route` + `served=qwen4*` + `node=<nodeId>`). **Closed transport
  allowlist:** `cursor/magpie_agent` and `magpie_agent_batch` are local
  `cursor-bridge` transport names only — the `model` parameter is strictly
  closed to `{muse (< 2026-12-15), qwen4* pool aliases, batch}`; Claude Code
  `--bare` is a local tool container, NOT a Claude model, and no alias extends
  to any non-`qwen4*` service. Endpoint resolution, `/health` probing, pool topology
  (`qwen4-pool.json`), and monitor metadata resolution stay strictly inside
  local `cursor-bridge`; **never** hardcode private LAN IPs, `.local` machine
  hostnames, email addresses, API keys/tokens, or personal user paths in
  Skill/rule docs.
- **Dynamic pool capacity (`2 + active_colab_slots`, up to `18` slots/wave), dual-mode auto-hunting & cross-session persistent reuse:**
  - **`1–2` eligible `qwen4` slices** (companion tests/Fixtures, tooling, deterministic non-visual `UI-S` helpers, or scripted `cua-driver` CLI sampling): prioritize zero-CU local PC Basalt (**do NOT** spin up Colab).
  - **`3` eligible `qwen4` slices:** if Colab is already online, run all 3 on the online hybrid pool; if local-only (no Colab spin-up), put slices 1–2 on local PC Basalt and overflow slice 3 to `(Muse only < 2026-12-15, see Muse Specialized Lane)` (`>= 2026-12-15`: fall back to native `swarm` `Hydrogen medium|high` / `Neon medium`; inside the `<= 20%` low-quota band, a bounded small slice may instead queue for the next free Qwen4 slot).
  - **`>= 4` eligible `qwen4` slices in a single wave:** Primary first checks
    `~/.gemini/mcp/cursor-bridge/colab-qwen4-pool/qwen4-pool.sh status`:
    1. **If already online:** pack up to the current online total slots
       (`2 + active_colab_slots`, up to `18`/wave, single batch max `20`)
       directly into **1 single `magpie_agent_batch(model: "qwen4")`** call to
       run in true parallel across local PC + Colab.
    2. **Default auto mode (if offline; fast-fail downgrade → abandon, NEVER
       block-wait):** `75s` per-tier fast-fail timeout across `G4 → H100 →
       A100-HM → A100` (never `L4`/`T4`); **never block a short current
       wave**—only during heavy multi-wave sprints run `colab-gpu` preflight and
       launch `qwen4-pool.sh up --cards <N> --auth <adc|oauth2>` **asynchronously
       in the background** (avoiding user's existing non-`qwen4-s*` sessions;
       first wave proceeds immediately via local PC + cloud Swarm, and each ready
       card incrementally hot-attaches to `qwen4-pool.json`). If all 4 heavy tiers
       fail to allocate, **immediately abandon Colab for this wave** and fall
       back seamlessly to local PC + cloud Swarm without retry loops; on
       success, writes `qwen4-pool-mode.json` (`mode: "default"`, `hunting:
       false`) and keeps the automatic **30-minute idle reclamation watchdog**.
    3. **User-requested persistent hunting mode (`hunt`, cross-session reuse
       until user stops):** ONLY when the user explicitly requests persistent
       hunting / keep-Colab-running ("持续抢卡 / 抢到为止 / 一直挂着 Colab 用"),
       launch `qwen4-pool.sh hunt --cards <N> --auth <adc|oauth2>` in the background
       (writes `~/.gemini/mcp/cursor-bridge/qwen4-pool-mode.json` with `mode:
       "persistent"`, disables 30-min idle auto-reclamation, retries missing
       slots every `180s`, and incrementally hot-attaches each ready card).
       Across **the current session and subsequent new sessions**, whenever
       online or persistent-mode Colab cards are detected, Orchestrator
       automatically keeps reusing them **until the user explicitly commands
       stopping Colab** (`qwen4-pool.sh down --all` stops all `qwen4-s*`
       sessions + hunter and resets mode to `default`).
    4. **Overflow:** any eligible bounded slices exceeding current online pool
       slots overflow to `(Muse only < 2026-12-15, see Muse Specialized Lane)`;
       `>= 2026-12-15`, fall back to native `swarm` `Hydrogen medium|high` /
       `Neon medium` (inside the `<= 20%` low-quota band, a bounded small slice
       may instead queue for the next free Qwen4 slot).
  - Whenever dispatching `>= 2` non-`web-research` external MCP workers in the
    same wave (`2–18 × qwen4` or mixed `qwen4 + muse`), collapse them into **1
    single batch call** per
    [External MCP Batch Concurrency (Non-Web-Research)](#external-mcp-batch-concurrency-non-web-research)
    (when only `1` external MCP worker runs in a wave, call `magpie_agent`
    directly). Warm-reuse via returned `session_id`; because `qwen4` is not a
    `swarm` board member, Primary relays cross-role handoffs via `#seq` and
    still enforces `<= 1` exclusive write lease per mutable path and single
    `build-lane` serialization.
- **Built-in right-sidebar browser monitor (mandatory; proactive pin + `18084 → 18085` single-instance reuse; 1-step zero-input/zero-click/zero-Computer-Use; zero external windows):**
  - **Colab / Hybrid Qwen4 cluster monitor (`http://127.0.0.1:18085/`):**
    in the **same turn** that launches `qwen4-pool.sh up` / `hunt` (OR on first
    Colab/hybrid Qwen4 call, OR whenever `qwen4-pool-mode.json` is
    `persistent`/`hunting`) and Antigravity's right sidebar does not yet show
    `http://127.0.0.1:18085/`, Primary ensures
    `~/.gemini/mcp/cursor-bridge/colab-qwen4-monitor.mjs --ensure` is ready and
    pins `http://127.0.0.1:18085/`:
    - **Single-instance `18084 → 18085` reuse:** if the current session already
      opened an `idle` `browser` subagent for local-only `http://127.0.0.1:18084/`
      (`Basalt Throughput Monitor`), **reuse that exact same `browser` subagent
      via `send_message`** to navigate it to `http://127.0.0.1:18085/`—**strictly
      forbid** spawning a 2nd `browser` subagent.
    - **Fresh launch (when no `browser` subagent exists yet):** send a
      **single-step minimal instruction** to `invoke_subagent(TypeName: "browser",
      Model: "flash", Role: "Colab Qwen4 Cluster Monitor", ...)`: execute
      **exactly 1 navigation** to `http://127.0.0.1:18085/` and return
      immediately. **Strictly forbid** clicking buttons, typing keys/secrets,
      scrolling or taking screenshots, inspecting DOM/network/runtime status, or
      calling `cua-driver` (Computer Use). After navigation completes, keep that
      `browser` subagent **`idle` (NEVER `kill`, zero token cost)** so
      subsequent calls reuse that sidebar panel directly (wake via
      `send_message` only if the user manually closed the tab).
  - **Local-only Basalt monitor (`http://127.0.0.1:18084/`):** when running
    purely local without Colab/hunting enabled, continue using
    `~/.gemini/mcp/cursor-bridge/basalt-monitor-proxy.mjs --ensure` (auto-kept
    alive on every `qwen4` call; loopback-only `http://127.0.0.1:18084/`,
    injecting PC Basalt auth headers & streaming SSE throughput/KV cache/dual-slot
    status) + 1-step `invoke_subagent(TypeName: "browser", Model: "flash", Role: "Basalt Throughput Monitor", ...)`
    navigating once to `http://127.0.0.1:18084/` and staying **`idle`-pinned**
    (same zero-click/zero-input/zero-screenshot/zero-`cua-driver` discipline).
  - **Zero external windows:** **strictly forbid** `cursor-bridge` or any script
    from launching any external Chrome/Safari standalone browser window.
- **Soft timeout, `< 120s` slicing & cancellation cleanup:** default per-call
  soft timeout is **`165s`** (below the MCP `180s` hard limit) with
  **`notifications/cancelled`** immediate process-tree cleanup to prevent orphan
  processes from holding slots. Keep every `Qwen4` call (especially `xhigh`
  production coding) **`< 120s`**—proactively split large vertical features into
  **2 hops** (hop 1 `allow_writes: true` writes code and returns `session_id` →
  hop 2 passes `session_id` to run tests & self-fix) so a `165s` soft-timeout
  kill never loses `session_id`.
- **Effort tiers (`high | xhigh` ONLY; default `high`):** the bridge
  automatically normalizes omitted/`"low"`/`"medium"` to `"high"` and `"max"` to
  `"xhigh"`. Use `"high"` by default and reserve `"xhigh"` for deep-reasoning
  slices:

| `qwen4` `reasoning_effort` | Allowed Scope (`<= 2 + active_colab_slots`, max `18` slots/wave; **capability-gated bounded slices ONLY**) |
|---|---|
| `"high"` *(bounded-slice quota-sharing base)* | **Genuinely bounded slices ONLY (`<= ~3` files, clear spec + deterministic acceptance) — never force-decomposed tightly-coupled high-difficulty modules:** same-wave companion unit/integration/DOM tests & Fixtures (+ self-fix); scripts/CLI/MCP/toolchains; mechanical refactors; inventories/checklists/docs/cleanup; **front probe** (read-only recon, `<= 25` lines `file:line` + signatures); deterministic non-visual `UI-S` helpers & unit tests; `R1a`/public-push mechanical scans; scripted `cua-driver` CLI state sampling (explicit non-`default` `session` + `end_session`, global single-controller mutex); non-web read/trace/inventory; **checklist-only R1a pre-check** (links/schema/allowlist/privacy/size/redlines/build/test coverage — **never sole reviewer for non-trivial code**) |
| `"xhigh"` *(strictly bounded pure kernels & R2 checklist lens — anti-Overthinking iron rule)* | **ONLY `<= ~3` files, `< 120s`, pure algorithm/numerical kernels, adversarial boundary/stress test suites, and R2 cross-family checklist lens (`>= 2026-12-15`, or `< 2026-12-15` fallback when `Muse` is unavailable/errors)** (security redlines, privacy/secrets, input validation, test coverage, build hygiene — optionally paired with native `Hydrogen high` same-family supplement). **Anti-Overthinking iron rule:** routine work is ALWAYS `high`; every `xhigh`/writer brief MUST carry exact paths + in-repo reference signatures + L1–L2 commands, because open-ended `xhigh` averages `205k` output tokens / `23.2 min` with `37%` `<think>` spin and no delivered patch. **Removed:** `xhigh` systems/concurrency modules, open-ended coding, and general deep-semantic R2 review |

- **Capability-gated admission first → Fill `Qwen4` bounded slots (Balanced ~50/50):**
  - **Classify by capability admission first:** `Qwen4` (Terminal-Bench `21.2%`,
    FrontierCode `16.1%`, BigCodeBench-Hard `24.32%` — low open multi-library
    ceiling; SimpleQA `6.50%` — very weak obscure-fact recall) accepts ONLY
    genuinely bounded slices (`<= ~3` files, clear spec + deterministic
    acceptance), fed by the front probe (`<= 25` lines `file:line` +
    signatures) to offset weak recall. **Never force-decompose
    tightly-coupled high-difficulty modules to feed Qwen4 slots** — such work
    goes to its capability-matched owner (`Neon medium` / `Hydrogen high`).
  - **Balanced same-wave split:** genuinely bounded `<= ~3`-file slices
    (tests/Fixtures/toolchains/mechanical/UI-S helpers/R1a/sampling) fill
    Qwen4 `high` online slots (`< 120s` each, 2-hop `session_id`, in parallel
    with the Gemini main force); routine `~3–6`-file non-UI remainder goes to
    `(Muse only < 2026-12-15, see Muse Specialized Lane)`; higher-difficulty
    cross-file cores, visual UI, cross-hundred-file/`> 128k` work go to
    `Neon medium` / `Hydrogen high` — not wholesale to either side.
  - **Anti-Overthinking iron rule:** routine Qwen4 work is ALWAYS `high`;
    `xhigh` is strictly limited to `<= ~3`-file `< 120s` pure
    algorithm/numerical kernels, adversarial boundary tests, and the R2
    cross-family checklist lens. Every Qwen4 writer brief MUST carry exact
    paths + in-repo reference signatures + L1–L2 commands.
  - **Within eligible slices, fill `1..online_qwen4_slots` on `Qwen4 Hybrid
    Pool`** (local `1–2`, Colab `>= 4`) in parallel with Gemini main-force
    slices, overflowing excess bounded slices only to
    `(Muse only < 2026-12-15, see Muse Specialized Lane)` routine band.
    Always enforce `<= 1` exclusive write lease/path, single `build-lane`
    serialization, verified receipt + `git diff --stat` + L1–L2. Route
    `[P0]`/`[P1]` fixes in `Qwen4`/`Muse` code back to the original writer
    via `session_id` warm-reuse (never patch on Primary).
- **Hard redlines (4 ONLY, enforced on both local PC and Colab nodes):**
  1. **Zero `web-research`** (runs exclusively on native `swarm` Hydrogen).
  2. **Zero exceeding online hybrid pool total slots** (`2 + active_colab_slots`:
     local default `2`, `6–18` with Colab; single batch max `20`).
  3. **Zero out-of-capability authoring, sole non-trivial R1, or R2 primary lens:**
     `Qwen4` NEVER authors `xhigh` systems/concurrency cores, open-ended
     `xhigh` coding (Overthinking iron rule), unbounded `> ~3`-file features, or
     force-decomposed tightly-coupled high-difficulty modules, NEVER acts
     as sole R1 reviewer for non-trivial code (R1a is checklist pre-check only;
     high-reliability non-trivial R1b is led by `Hydrogen high`, with routine
     R1 sharing by Muse `< 2026-12-15`), and NEVER serves as R2 primary lens (R2 role is
     strictly `xhigh` checklist lens `>= 2026-12-15` or `< 2026-12-15` on
     `Muse` unavailability/error).
  4. **Zero nested subagents** (bridge enforces `--disallowedTools Agent`;
     always state `严禁派生任何子代理` and lease boundaries in `prompt`).
  *(OPEN to `Qwen4 high`: genuinely bounded `<= ~3`-file companion tests &
  Fixtures, toolchains, deterministic non-visual `UI-S` helpers/unit-tests,
  `R1a`/public-push mechanical scans, scripted `cua-driver` CLI state
  sampling, honoring global single-controller desktop mutex. All visual
  CSS/tokens/motion, `UI-M`/`UI-L` visual work, and unscripted exploratory
  `cua-driver` remain Neon/Hydrogen main-force territory.)*
- **Automatic circuit-breaker & offline/timeout fallback:** if a Colab node
  disconnects, `cursor-bridge` trips a **`30s` circuit-breaker** back to local
  PC; if the pool is offline/unreachable (`[qwen4_pool_offline]` /
  `[local_qwen4_offline]`), hits `165s` soft timeout, or errors, **immediately
  and silently fall back** to `(Muse only < 2026-12-15, see Muse Specialized
  Lane)`; `>= 2026-12-15` (or moat remainder), fall back to native `swarm`
  `gemini-4-hydrogen-high` / `gemini-4-neon-medium` without blocking the wave.

## External MCP Batch Concurrency (Non-Web-Research)

- **Why single-call batching is mandatory:** Antigravity host executes multiple
  `call_mcp_tool` invocations emitted in the same turn **serially**. Whenever a
  wave dispatches **`>= 2` external MCP workers** (e.g., `2–18 × qwen4`, or
  `Muse` / mixed `qwen4 + muse` only `< 2026-12-15`), **forbid** splitting them
  into separate same-turn `call_mcp_tool(magpie_agent)` calls; collapse them into
  **1 single batch concurrent MCP call**:
  - **Preferred:**
    `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent_batch", Arguments: { tasks: [{ id, model, prompt, cwd, allow_writes, reasoning_effort, session_id? }, ...] })`
  - **Hot-reload compatibility fallback** *(when the active session's MCP schema
    has not yet refreshed `magpie_agent_batch`)*:
    `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent", Arguments: { model: "batch", prompt: JSON.stringify({ tasks: [...] }), cwd })`
- **Closed transport allowlist & Magpie-proxy exclusion (hard rule):**
  `cursor/magpie_agent` and `magpie_agent_batch` are local `cursor-bridge`
  transport names ONLY. Every `model` parameter (single + each batch subtask)
  is strictly closed to `{muse (< 2026-12-15), qwen4* pool aliases, batch}`;
  Claude Code `--bare` is a local tool container, NOT a Claude model, and no
  alias extends to any non-`qwen4*` service. **All Magpie reverse-proxy models
  are explicitly excluded** — `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`,
  Magpie-proxied `claude/*`, `ai-studio/*`, and `agy-cli`/`antigravity`/`vertex`
  reverse-proxied Gemini — and `magpie_quotas` is disabled (never called).
- **Single-worker boundary:** when a wave needs only **`1`** external MCP
  worker, continue calling `magpie_agent` directly (bounded tasks:
  `magpie_agent(model: "qwen4")` / Muse routine band `< 2026-12-15`;
  `invoke_subagent(Model: "flash")` is allowed ONLY for the `18084`/`18085`
  monitor navigation anchor or a single ultra-lightweight native read-only
  task).
- **True concurrency & native overlap:** inside `cursor-bridge`, the single
  batch call launches all external workers concurrently via `Promise.allSettled`
  and runs in full parallel overlap with native `swarm` (Neon / Carbon) calls
  dispatched in the same turn.
- **Per-batch invariants, two-phase shared `build-lane` & partial fallback:**
  - **Dynamic Qwen4 hybrid pool cap:** same-wave `qwen4` task count capped at
    **current online Qwen4 hybrid pool total slots (local single-machine default
    `2`, dynamically expanding to `6–18` when Colab cluster is active; single
    batch max `20`)**.
  - **Per-task isolation & two-phase shared `build-lane`:** each task carries
    its own `allow_writes` (`false|true`) and disjoint exclusive write lease
    (`<= 1` owner per mutable path). Whenever multiple `Qwen4`/`Muse` writers in
    the same `magpie_agent_batch` touch a shared compile target graph (e.g.
    C++/CMake), run **2 phases**: (1) concurrent edits + file-level syntax/static
    checks only inside the batch (**NEVER touch the shared `build-lane`
    concurrently inside the batch**); (2) single serial end-of-wave compiled
    L1–L2 run (single `qwen4 high` executor preferred / Primary).
  - **Timeout & cancellation hygiene:** default `165s` per-task soft timeout
    (below MCP `180s` hard limit, with queue-wait deducted from batch deadline)
    and `notifications/cancelled` whole-batch process-group cleanup to prevent
    orphan processes from holding slots.
  - **Independent receipts & partial fallback:** verify every subtask's
    `[magpie_agent receipt: verified | ...]` independently AND that each
    subtask's `served` belongs to the closed allowlist
    `{opencode/muse-ember-1.1-free (< 2026-12-15), qwen4*}` (plus real disk diffs
    and raw L1–L2 outputs for `allow_writes: true` tasks). If a single subtask
    fails or returns `[qwen4_pool_offline]` / `[local_qwen4_offline]`, silently
    fall back **only** that failed slice to its matching cloud lane without
    discarding succeeded slices in the same batch.

## Quota Eligibility

- Call `swarm(action: "models")` **at most once per session** (piggybacked in
  parallel with initial framing reads/setup) or **lazily only on quota/route
  error**—**never** re-query before every wave or follow-up.
- **Healthy band (`> 20%` remaining):** target **~50% native Gemini main
  force** (core / high-difficulty / complex refactors / visual UI / deep
  review: `Neon medium|high`, `Hydrogen high|medium`, `Carbon` Art Lead &
  extreme proofs) **+ ~50% non-Gemini** (Qwen4 bounded slices/tests/toolchains
  all periods + Muse routine `~3–6`-file collaboration `< 2026-12-15`)
  **co-dispatched in the same wave** (Balanced Capability-Matched
  Co-Dispatch). Quota headroom is spent on capability-matched main-force
  work, not hoarded behind a zero-quota-first reflex.
- **Low-quota smooth throttle band (`<= 20%`, while still `> 0%`):** freeze
  `gemini-4-carbon-high`; keep remaining `Neon high` strictly for R2 primary
  lenses and high-risk safety cores; downgrade non-essential `Hydrogen` from
  `high` to `medium`; tilt a larger share (**~65–75%**) of eligible
  bounded/routine-medium slices to Qwen4 + `(Muse only < 2026-12-15, see
  Muse Specialized Lane)` — **but high-difficulty cores and visual UI still
  stay with `Neon medium` / `Hydrogen high` to protect delivery quality**
  (never downgraded onto Qwen4/Muse merely to save quota).
- **Zero-quota band (`7d == 0%` or `5h == 0%`, or native route failure):**
  eligible bounded/routine slices continue on Qwen4 (all periods) + Muse
  (`< 2026-12-15` only before sunset; `>= 2026-12-15` Qwen4 only). Primary
  retains ONLY: direct `search_web` fallback for `web-research` (within
  `N=0` Light bounds), micro Hub glue, and synthesis/reporting. **Any slice
  whose mandatory native gate or main-force duty exceeds the zero-quota
  capability boundary is reported `blocked`** together with the exact quota
  reading or error (never silently downgraded or skipped) — explicitly
  including: R2 with no `Neon high`; non-trivial-code R1b with no native
  reviewer (incl. all `>= 2026-12-15` non-trivial R1 — **never skip R1b,
  never let Qwen4 sole-review**); heavy-visual `UI-M`/`UI-L`; unscripted
  exploratory `cua-driver`; and high-difficulty / non-decomposable slices
  exceeding Qwen4/Muse routine bounds.

## User-Named Overrides and Exclusions

Native **Argon** and any non-default native model returned by
`swarm(action: "models", all: true)` are **excluded from automatic dispatch**
and invoked **only** when the user explicitly names that model (and/or effort)
in the current request. **All Magpie reverse-proxy models are explicitly and
permanently excluded** — `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`,
Magpie-proxied `claude/*`, `ai-studio/*`, and `agy-cli`/`antigravity`/`vertex`
reverse-proxied Gemini — even if user-named in passing; **`magpie_quotas` is
disabled**. The sole user-named exemption route is native direct-connect via
`swarm(action: "models", all: true)` (plus its `swarm` / `invoke_subagent`
dispatch): a user-named model reached ONLY as a Magpie reverse proxy is
refused and re-routed to its native direct-connect equivalent or reported
`blocked`. `cursor/magpie_agent` / `magpie_agent_batch` remain closed local
transports (`model ∈ {muse (< 2026-12-15), qwen4* aliases, batch}`; Claude Code
`--bare` is a tool container, not a Claude model):

| User-Named Target | Dispatch Route & Exact Model IDs | Notes |
|---|---|---|
| **Gemini (Carbon / Neon / Hydrogen / Argon)** | Antigravity native `swarm` / `invoke_subagent` ONLY | Always native direct-connect (**never proxy Gemini through Magpie**; Argon (`59 tok/s`, `$7.06/task`, AA `51`) is user-named native only); Neon (`medium\|high\|xhigh`, ban `low`), Carbon (`medium\|high`, ban `low`, freeze `high` `<= 20%`), and Hydrogen (`medium\|high\|xhigh`, ban `low` for coding/audits) are the ~50% Gemini main-force lanes (core/high-difficulty/visual/deep-review) |
| **Other Native Models (e.g. Claude Opus / Sonnet)** | Antigravity native `swarm` (`swarm(action: "models", all: true)` for exact IDs) ONLY | Explicit user request only, native direct-connect only, when available in the active Antigravity model list; Magpie-proxied equivalents (`claude/*` via Magpie, etc.) are refused |
| **Magpie Reverse-Proxy Models (ALL)** | **Excluded — never dispatched, never proxied** | `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`, Magpie `claude/*`, `ai-studio/*`, `agy-cli`/`antigravity`/`vertex` Gemini proxies; `magpie_quotas` disabled. No user-named exemption via any Magpie route; exemption = native `swarm(action: "models", all: true)` direct-connect only |

## Antigravity Dispatch Primitives, Zero Nesting & Warm Reuse

1. **`swarm` (primary multi-worker & engineering primitive):** call
   `swarm(action: "title", ...)` + parallel `swarm(action: "add", name, model,
   workspace, brief)` (use `tasks: [...]` for sharded homogeneous slices).
   `post_message`, `read_board`, and `swarm_wait` unlock on the turn after the
   first `add`. Mandatory for all Neon work and all Hydrogen main-force work,
   Swarm-coordinated UI (`UI-M`/`UI-L` and visual `UI-S` slices via `Neon
   medium`; genuinely bounded deterministic non-visual `UI-S` helpers/unit-tests
   and scripted `cua-driver` CLI state sampling may run via external
   `cursor/magpie_agent(model: "qwen4")` / Muse routine band
   (`< 2026-12-15`); `Light N = 0` ONLY within the unified Light definition —
   `<= 4` files to modify AND `<= 5` business source files self-read, hard
   upgrade beyond that or at `>= 2` hypotheses/modules), native Swarm
   `cua-driver` desktop controllers (`Neon medium` for complex
   visual/pixel-exploratory GUI, `Hydrogen medium|high` for unscripted
   exploratory MCP `cua-driver` and structured complex verification; scripted
   `cua-driver` CLI state sampling via `Qwen4 high` over external
   `cursor/magpie_agent` with explicit non-`default` `session` + `end_session`
   under the same global single desktop controller mutex where Primary yields
   desktop/target-app control-plane access until `end_session` + `[done]`),
   real-time `@<peer>` board collaboration, and all `>= 3`-way `web-research`
   (`gemini-4-hydrogen-medium` + `tasks: [...]`, reusing active or starting a
   new board; **never** `invoke_subagent`, **never** `Muse`, **never** `qwen4`,
   **never** any Magpie proxy).
2. **`define_subagent` / `invoke_subagent` (single isolated task ONLY):**
   `Model: "flash"` is allowed ONLY for (a) the built-in `browser` subagent's
   right-sidebar monitor single-step navigation (`18084` Basalt / `18085`
   Colab Cluster, native browser anchor, defined once per session with
   `EnableSubagentTools: false`) or (b) a single ultra-lightweight native
   read-only task. Bounded routine tasks otherwise go via
   `magpie_agent(model: "qwen4")` / Muse routine band. Single-path read-only
   visual sign-off uses `Model: "pro"`. Never use for `web-research` or UI
   code, and never to proxy any model through Magpie.
3. **Zero nesting across ALL workers:** no worker—including `@ui-carbon`, Neon,
   Hydrogen, `(Muse only < 2026-12-15)`, `qwen4` (local/Colab), or
   `invoke_subagent` helpers—may ever spawn subagents. Every brief carries
   `严禁派生任何子代理`; `define_subagent` sets `EnableSubagentTools: false` (and
   `qwen4` enforces `--disallowedTools Agent`).
4. **Workspace isolation:** default `workspace: "inherit"` with disjoint path
   leases (+ dedicated build lanes when compiling/testing). Use
   `workspace: "share"` only when paths overlap or build trees collide without
   dedicated lanes (land diffs before `swarm(action: "kill", ...)`).
5. **Warm reuse cap vs. no inter-wave premature kills:** never casually `kill`
   healthy `waiting` `swarm` workers between waves (zero idle tokens, full
   context retained—e.g. winning debug investigator -> fix writer); reuse via
   `post_message(text: "@<name> <续跑指令>")` and `invoke_subagent` via
   `send_message(Recipient: "<conversationId>", Message: "...")`. Workers may
   self-report `[compacted]` in summaries. **Atomic two-step retirement:** once
   a worker accumulates `>= 3` context compactions (`CHECKPOINT`), spans `>= 4`
   major waves, or repeatedly re-reads the same files post-compaction: (1) the
   outgoing worker lands diffs (if `share`) and posts a `<= 20`-line structured
   handover (`#seq`) to **`@coordinator`**; (2) on wakeup, Primary runs
   `swarm(action: "kill", old)` + `swarm(action: "add", new, brief: "...citing #seq...")`
   in the **same turn** (preventing dual-writer overlap or missed wakeups).
   Workers stop immediately on unfrozen interfaces, lease conflicts, external
   edits, or permission/hook denials.
6. **No-polling anti-pattern & long async watchdog:** Primary and all workers
   are strictly forbidden from loop-polling `manage_task(status)` /
   `swarm(action: "status")` / `read_board` / `tail -n`; rely exclusively on
   reactive async wakeups (`swarm_wait`, task notifications), reserving
   `swarm(action: "status")` for anomaly troubleshooting or final receipt checks
   (for external non-swarm lock `blocked`, use a single delayed `schedule` retry
   or `blocked-technical`). For any external/cloud job expected to exceed
   `> 10 min` (Colab, long builds, external CI), Primary must confirm an active
   `schedule` watchdog before entering `swarm_wait` and attach any replacement
   timer **before** cancelling the old one.

## Route Receipts

Verify native Antigravity execution before slice/wave integration (without
polling loops):

- **`swarm`:** verify `read_board` `[done]` posts (use `swarm(action: "status")`
  only for final receipt or anomaly troubleshooting; read-only workers require
  only `[done]` verdicts); for writers, also check real disk diffs
  (`git status --short`, `git diff --stat`) and raw L1–L2 exit codes/summaries.
- **`invoke_subagent`:** verify returned `conversationId` completion message
  (plus disk diffs and raw outputs for write tasks).
- **`cursor` / `magpie_agent` (`Muse`, only `< 2026-12-15`, see [Muse Specialized Lane](#muse-specialized-lane)):**
  verify `[magpie_agent receipt: verified | route=opencode/muse-ember-1.1-free | served=opencode/muse-ember-1.1-free | effort=... | session_id=...]`
  on every call AND that this single-lane Muse receipt has
  `served=opencode/muse-ember-1.1-free` with local date `< 2026-12-15`
  (any other `served` — Magpie proxy or otherwise — fails the receipt); for `allow_writes: true` tasks, also verify disk diffs
  (`git status --short`, `git diff --stat`) and raw L1–L2 outputs; for Muse
  review findings graded `[P0]`/`[P1]`, verify `file:line` + reproducible
  evidence; confirm zero redline hits (no `web-research`, no heavy visual
  styling, no subagents, no high-risk cores/R2 primary lens, no `cua-driver`, no
  `@<peer>` / `> 128k`). On error during `< 2026-12-15`, verify silent fallback to
  native `swarm` `Hydrogen` / `Neon medium` (or `Qwen4` for bounded slices).
- **`cursor` / `magpie_agent` (`Qwen4 Hybrid Pool`, Local PC Basalt + Elastic Colab, `2 + active_colab_slots` up to `18`/wave):**
  verify
  `[magpie_agent receipt: verified | route=... | served=qwen4* | effort=high|xhigh | node=<nodeId> | session_id=<uuid>]`
  (single-lane Qwen4 receipt: confirm `served=qwen4*` exactly — a Muse
  single-lane receipt instead requires `served=opencode/muse-ember-1.1-free`
  with local date `< 2026-12-15`, and batch subtasks are each checked against
  their own target lane's `served`; in all cases confirm not `low`),
  capability-gated bounded-slice compliance (no `xhigh`
  systems/concurrency cores, no open-ended `xhigh` coding, no unbounded
  `> ~3`-file coding and no force-decomposed tightly-coupled modules, no sole R1 on non-trivial code,
  no R2 primary lens; R2 strictly `xhigh` checklist lens
  `>= 2026-12-15` or `< 2026-12-15` when `Muse` is unavailable/errors), dynamic pool capacity compliance (`<= 2 + active_colab_slots`,
  local default `2`, `6–18` with Colab active; single batch max `20`), and
  right-sidebar monitor compliance (on same turn starting `qwen4-pool.sh up`/`hunt`,
  first Colab/hybrid call, or `qwen4-pool-mode.json` `persistent`/`hunting`:
  `~/.gemini/mcp/cursor-bridge/colab-qwen4-monitor.mjs --ensure` serving
  `http://127.0.0.1:18085/`, reusing any existing `idle` `18084` `browser`
  subagent via `send_message`—never spawning a 2nd `browser` subagent—or 1-step
  `invoke_subagent(TypeName: "browser", Model: "flash", Role: "Colab Qwen4 Cluster Monitor", ...)`
  navigating once to `http://127.0.0.1:18085/` and staying `idle`-pinned; when
  local-only without Colab/hunting: `basalt-monitor-proxy.mjs --ensure` serving
  `http://127.0.0.1:18084/` + 1-step `Role: "Basalt Throughput Monitor"`
  `idle`-pinned—zero clicks, key entry, screenshots, DOM/network/runtime status
  checks, `cua-driver`, `kill`, or external Chrome/Safari windows); for `allow_writes: true` tasks, also
  verify real disk diffs (`git status --short`, `git diff --stat`) and raw
  L1–L2 exit codes/summaries; on Colab node disconnect verify `30s`
  circuit-breaker fallback to local, and on pool-wide `[qwen4_pool_offline]` /
  `[local_qwen4_offline]`, `165s` soft timeout, or error, verify immediate
  silent cloud fallback (and `notifications/cancelled` process-tree cleanup on
  cancel).
- **`cursor` / `magpie_agent_batch` (or hot-reload `magpie_agent(model: "batch")`, `>= 2` non-`web-research` external MCP workers/wave):**
  verify `>= 2` non-`web-research` external MCP workers in the same wave were
  aggregated into 1 batch call (no serialized same-turn multi-call
  `magpie_agent`; `1` external worker/wave calls `magpie_agent` directly), confirm
  `qwen4` task count `<=` current online Qwen4 hybrid pool total slots (local
  default `2`, `6–18` when Colab active; single batch max `20`), verify each
  subtask's `[magpie_agent receipt: verified | ...]` independently AND each
  subtask's `served` against its OWN target lane (Qwen4 subtask:
  `served=qwen4*`; Muse subtask: `served=opencode/muse-ember-1.1-free` with
  local date `< 2026-12-15`)
  (closed `model ∈ {muse, qwen4* aliases, batch}`; any Magpie-proxy `served`
  fails that subtask) (plus disk
  diffs, raw L1–L2 outputs, exclusive path leases, and single `build-lane`
  serialization for `allow_writes: true` subtasks), confirm single-slice silent
  cloud fallback without discarding succeeded slices on partial failure/offline,
  and verify whole-batch process-group cleanup on `notifications/cancelled`.
- **Long async jobs (`> 10 min`):** verify a `schedule` watchdog was active
  across `swarm_wait` windows and handoffs replaced timers before cancellation.
- **Desktop computer use (`cua-driver`):** verify single exclusive desktop
  controller (no concurrent Primary/worker or target-app native control-plane GUI overlap),
  reused session MCP or consistent non-`default` CLI `session` label, zero
  unauthorized foreground/desktop escalation, fresh checkpoint proof
  (`verify_state` or targeted `get_window_state`), and `end_session` cleanup.
