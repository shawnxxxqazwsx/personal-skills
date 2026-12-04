# Model Routing & Dispatch Primitives (Antigravity SSoT)

On-demand single source of truth for Antigravity native model IDs, reasoning
effort, quota checks, dispatch primitives, and route receipts. For scaling
tiers and Flat Swarm topology see `complexity.md`; for `R0/R1/R2` review gates
and security redlines see `verification.md`.

## Native Model IDs

All native Gemini models share the single Antigravity `Gemini · 7 days` /
`Gemini · 5 hours` pool:

| Model | Native Dispatch & Exact IDs | Primary Role |
|---|---|---|
| **Neon** | `swarm` `gemini-4-neon-low\|medium\|high\|xhigh` *(always `swarm`; default `medium`, never inertially inherit Primary `neon-high`; `invoke_subagent` only exposes `flash`/`pro`/`inherit`)* | Engineering & UI coding worker: `low` (simple UI copy/style/token/mechanical UI, simple config/rename/format); `medium` (default: routine features, all routine UI coding & GUI perf, complex test algos, Skill authoring/refactor, routine parallel debug, complex UI / complex stateful logic R1 review); `high`/`xhigh` (strict allowlists only) |
| **Carbon** | `swarm` `gemini-4-carbon-medium` **ONLY** *(strictly forbid `gemini-4-carbon-high` and `gemini-4-carbon-low`)* or `invoke_subagent(..., Model: "pro")` *(single-path read-only visual sign-off only)* | Flat UI Art Lead (`@ui-carbon`): visual direction, tokens/skeleton, aesthetic sign-off (incl. 0-to-1/major redesigns; reads `<= 3` focused files/tokens/diffs; when UI touches `>= 2` files or a large diff, `Hydrogen medium` runs read-only inventory & mechanical compliance pre-check first) |
| **Hydrogen** | `swarm` `gemini-4-hydrogen-medium\|high\|xhigh` *(default `medium`; `high` open beyond `web-research`; `xhigh` deep `web-research` only; `web-research` uses `+ tasks: [...]`, **never** `invoke_subagent`)* or `invoke_subagent(..., Model: "flash")` *(single isolated lightweight task only)* | High-frequency 1M-context workhorse: sharded reads/inventory/diff/log/dep scans, UI read-only inventory & mechanical spec pre-check (`>= 2` files/large diff), pure build/test/sanitizer/smoke/package/deploy runs, mechanical non-UI scripts/CMake/CLI/MCP/docs/cleanup, pre-push scans, `>= 3`-way `web-research`, routine audits/tracing/unit tests/`#seq`-frozen local non-UI backend fixes, R1/R2-2nd/delta/incremental reviews. **Hard ban:** never edits UI production code |
| **Argon** | `swarm` `gemini-4-argon-low\|medium\|high` | Default `medium`; **user-named only** (never proactively dispatched) |

## Reasoning Effort

Default to the lowest effort that cleanly solves the slice; prefer Hydrogen for
non-UI mechanical/read/run/routine-review work, never inertially inherit
Primary's `neon-high`, and strictly enforce Carbon `medium`-only plus Neon
`high`/`xhigh` allowlists:

| Model | Effort Tier | Allowed Scope |
|---|---|---|
| **Neon** | `low` | Explicitly enabled: simple UI copy/style/token tweaks, mechanical UI edits, simple config/rename/formatting |
| **Neon** | `medium` *(default engineering & UI coding lane)* | Routine feature implementation, all routine UI coding & GUI perf, complex test algorithms, Skill authoring/refactoring, routine parallel debug, complex UI or complex stateful logic R1 review *(never inertially inherit Primary's `neon-high`)* |
| **Neon** | `high` *(strict allowlist)* | **ONLY**: (1) RT DSP / lock-free concurrency / HAL / sandbox / low-level GPU rendering core implementation; (2) major cross-module architectural refactors & complex semantic merge conflicts; (3) thorny multi-hypothesis / concurrency / ABI root-cause diagnosis & deep RT DSP / concurrency / ABI / architecture read-only audits; (4) R2 high-risk primary review lens |
| **Neon** | `xhigh` *(strict allowlist)* | **ONLY** lock-free concurrency, memory-ordering, crypto/security-boundary proofs, or deadlocked root causes |
| **Carbon** | `medium` *(ONLY allowed Carbon tier)* | All `@ui-carbon` visual direction, tokens/skeleton, and aesthetic sign-off—including 0-to-1 visual design systems and major redesigns. **Strictly forbid `gemini-4-carbon-high` and `gemini-4-carbon-low`**. For `>= 2` UI files or large diffs, run `Hydrogen medium` read-only inventory & mechanical compliance pre-check (4-theme tokens, zero emoji, zero `transition: all`, `:focus-visible`, diff summary) first |
| **Hydrogen** | `medium` *(default)* | Sharded reads/inventory/diff comparison/log & dep scans; UI read-only inventory & mechanical spec pre-check (`>= 2` files or large diff); pure build/test/sanitizer/smoke/package/deploy execution & log extraction; mechanical non-UI scripts/CMake/CLI/MCP/docs/cleanup; public-push scans; default `>= 3`-way `web-research` (`swarm` + `tasks: [...]`) |
| **Hydrogen** | `high` | Routine multi-module read-only audits (stability/packaging/dead code/input validation/CI hygiene); clear-symptom single-point read-only tracing; well-scoped pure unit test / regression fixture authoring; local non-UI backend fixes with `path:line` & fix frozen in `#seq` (excl. RT DSP/lock-free/HAL/complex semantic merges); R1 routine non-high-risk code/build/test/Skill/doc review; R2 2nd orthogonal review lens (redlines/privacy/volume/dead links/CMake/input validation/test coverage); fresh `[P1]` delta re-check; long-session non-high-risk lightweight incremental review; deep `web-research` |
| **Hydrogen** | `xhigh` | Deep-dive `web-research` slices **ONLY** |

## Quota Eligibility

- Call `swarm(action: "models")` **at most once per session** (piggybacked in
  parallel with initial framing reads/setup) or **lazily only on quota/route
  error**—**never** re-query before every wave or follow-up.
- **Active pool (`7d remaining > 0%` and `5h remaining > 0%`):** 100% open to
  native Neon, Carbon, and Hydrogen.
- **Exhausted (`7d == 0%` or `5h == 0%`) or native route failure:** keep the
  slice on Primary (run `search_web` directly for `web-research`) and report
  the exact quota reading or error to the user.

## User-Named Overrides and Exclusions

Native **Argon** and any non-default native model returned by
`swarm(action: "models", all: true)` are **excluded from automatic dispatch**
and invoked **only** when the user explicitly names that model (and/or effort)
in the current request:

| User-Named Target | Dispatch Route & Exact Model IDs | Notes |
|---|---|---|
| **Gemini (Carbon / Neon / Hydrogen / Argon)** | Antigravity native `swarm` / `invoke_subagent` | Always native; Neon/Carbon/Hydrogen are default lanes, Argon is user-named only |
| **Other Native Models (e.g. Claude Opus / Sonnet)** | Antigravity native `swarm` (`swarm(action: "models", all: true)` for exact IDs) | Explicit user request only when available in the active Antigravity model list |

## Antigravity Dispatch Primitives, Zero Nesting & Warm Reuse

1. **`swarm` (primary multi-worker & engineering primitive):** call
   `swarm(action: "title", ...)` + parallel `swarm(action: "add", name, model,
   workspace, brief)` (use `tasks: [...]` for sharded homogeneous slices).
   `post_message`, `read_board`, and `swarm_wait` unlock on the turn after the
   first `add`. Mandatory for all Neon work, all UI coding/GUI perf, and all
   `>= 3`-way `web-research` (`gemini-4-hydrogen-medium` + `tasks: [...]`,
   reusing active or starting a new board; **never** `invoke_subagent`).
2. **`define_subagent` / `invoke_subagent` (single isolated task ONLY):**
   restricted to one lightweight non-UI task (`Model: "flash"`, defined once
   per session with `EnableSubagentTools: false`) or single-path read-only
   visual sign-off (`Model: "pro"`). Never use for `web-research` or UI code.
3. **Zero nesting across ALL workers:** no worker—including `@ui-carbon`, Neon,
   Hydrogen, or `invoke_subagent` helpers—may ever spawn subagents. Every brief
   carries `严禁派生任何子代理`; `define_subagent` sets `EnableSubagentTools: false`.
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
- **Long async jobs (`> 10 min`):** verify a `schedule` watchdog was active
  across `swarm_wait` windows and handoffs replaced timers before cancellation.
