# Decomposition, Vertical Slices & Lease Isolation

On-demand reference for complex decomposition, vertical-slice templates, flat UI
peer coordination, and lease isolation. See [../SKILL.md](../SKILL.md) for
two-tier rules/briefs, [model-routing.md](model-routing.md#reasoning-effort) for
model IDs/effort, and [verification.md](verification.md) for `R0`/`R1`/`R2`
review and push security.

> **Capability-Gated 5-Model Routing SSoT (summary; full rules in [model-routing.md](model-routing.md)):**
> - **cursor-bridge (non-Magpie direct lane) — Balanced ~50/50 Co-Dispatch:** exposes ONLY `Qwen4` and `Muse` (`< 2026-12-15`; every Magpie reverse-proxy model excluded); under `> 20%` quota, native Gemini owns the core/high-difficulty ~50% of slices while zero-quota `Qwen4` + `Muse` own the naturally-bounded/routine ~50% and share the quota pressure; the `<= 20%` low-quota band raises the `Qwen4`/`Muse` share further. NEVER force-fit hard cores into `Qwen4`/`Muse`.
> - **Higher-difficulty & complex non-UI coding:** led by native `Neon medium` / `Hydrogen high` (extreme concurrency/memory-ordering/crypto proofs, deadlock root causes & long-horizon major arch → `Carbon high`, frozen `<= 20%` w/ `Neon xhigh` fallback; routine/moderate `~3–6`-file non-UI auxiliary slices co-shared by `(Muse only < 2026-12-15)`);
> - **Native `Neon` (`medium|high|xhigh`; ban `low`):** `medium` = higher-difficulty multi-file backend/full-stack core & refactors, visual styling/tokens/motion/complex UI, complex visual `cua-driver`, tight-Swarm `@<peer>` backend & capability fallback, complex UI/state R1; `high` = **R2 high-risk primary lens**, realtime/HAL/sandbox/GPU core, destructive migrations, semantic merges, deep audits; `xhigh` = fallback when `Carbon high` unavailable/frozen.
> - **Native `Carbon` (`medium|high`; ban `low`):** `medium` = UI Art Lead (`UI-M` w/o baseline & `UI-L` only, `<= 3` files, `1–2` turns, `<= 60` lines or `[ui-approved]`); `high` = extreme safety proofs, deadlock root causes & long-horizon major arch (frozen `<= 20%`).
> - **Native `Hydrogen` (`medium|high|xhigh`):** `> 128k`–`1M` context (`> 128k` monolithic UI, cross-hundred-file ABI/dep tracing), Swarm `@<peer>` (UI pre-check, build-lane chaining), structured MCP `cua-driver`, sanitizer stress, mid/high-difficulty non-UI coding (`high`) & high-reliability R1, **permanent `web-research` (`>= 3` Swarm)**, and `>= 2026-12-15` R2 same-family supplement (never sole R2 2nd lens).
> - **Muse `(Muse only < 2026-12-15, see model-routing.md#muse-specialized-lane)`:** execution-first (`24.2%` hallucination); routine/medium-difficulty (`~3–6`-file) non-UI helper modules & `Qwen4` overflow, cross-family R2 2nd lens & routine R1 sharing (`[P0]`/`[P1]` MUST cite `file:line` + reproducible evidence), parallel non-UI audits/public-push scans; **never `web-research`**, heavy visual styling, `cua-driver`, high-risk cores/R2 primary lens, `@<peer>`/`> 128k`, or subagents (`> 128k` and hard coding stay with `Hydrogen`/`Neon`).
> - **`Qwen4 Hybrid Pool` (Basalt NVFP4 `2` slots + Colab `G4→H100→A100-HM→A100` [ban `L4`/`T4`], `2 + active_colab_slots` up to `18`/wave, zero cloud quota):** classify by **capability admission first**, then fill `1..online_qwen4_slots` **ONLY** among eligible naturally bounded slices (`<= ~3` files, clear spec + deterministic acceptance: tests, scripts/CLI/tooling, checklists/inventories, `UI-S` logic, mechanical refactors, scripted `cua-driver` CLI); `high` = bounded slices & checklist-only R1 (never sole R1 on non-trivial code); `xhigh` = bounded algorithms/stress tests (`<= ~3`-file `< 120s` only) & R2 cross-family checklist lens (`>= 2026-12-15`, or `< 2026-12-15` `Muse`-unavailable fallback; **no `xhigh` systems/concurrency modules**). Operational rules (`1–2` local / `3` / `>= 4` `qwen4-pool.sh`, `18085`/`18084` single `idle` `browser` monitor, `< 120s` / `165s`, 4 hard bans) & `magpie_agent_batch` + two-phase shared `build-lane` live in [model-routing.md#local-pc-qwen4-dual-slot-offload-lane](model-routing.md#local-pc-qwen4-dual-slot-offload-lane) and [model-routing.md#external-mcp-batch-concurrency-non-web-research](model-routing.md#external-mcp-batch-concurrency-non-web-research).

## Lease-Driven Scaling, Pipelining & Hard Boundaries

- **Hard Mid-Session Escalation Thresholds (Light `0 <= N <= 3`):**
  Primary `N = 0` may directly handle `<= 4` pending tightly-coupled edited files
  with Primary self-read `<= 5` business-source files (`Light N = 1–3`
  single-module helpers reading files do not trigger Standard escalation). Within
  single-module scope, unit tests/scripts/`<= ~3`-file routine bounded slices may
  be shared out to zero-quota `Qwen4 high` / `< 2026-12-15` `Muse high`, while
  core/higher-difficulty logic stays with Primary or `Neon medium` /
  `Hydrogen high` (`UI-S` still skips `@ui-carbon`). Mid-session, the moment
  **Primary business-source self-reads** exceed `> 5`, pending edits exceed `> 4`
  files, or `>= 2` independent
  hypotheses/modules emerge, **stop immediately and escalate**: if the whole task
  has only **1 non-splittable cohesive write lease**, dispatch an `N = 1` writer
  Swarm (Anti-Padding overrides the `N >= 2` Standard floor); otherwise escalate
  to Standard Swarm (`2 <= N <= 50`). Simple/deterministic UI tweaks (`UI-S`,
  `<= 4` files) skip `@ui-carbon` entirely; only `UI-M` (without an existing
  reference baseline) or `UI-L` require `@ui-carbon`.
- **Zero-Quota Pre-Dispatch Scout:** when a task would exceed Primary's `<= 3`
  small-file pre-read budget, first dispatch `1–2` read-only `Qwen4 high`
  (or `< 2026-12-15` `Muse medium`) lanes that emit a `<= 25`-line `file:line` +
  function/type signature digest, and feed the exact signatures into downstream
  `Qwen4`/`Muse` writer briefs (compensating low-SimpleQA cold-API recall).
- **Natural ~50/50 Co-Sharding (follow natural boundaries; NEVER force-split
  tightly-coupled hard cores):** in a typical multi-module wave, the core
  architecture / higher-difficulty business features / complex-interaction UI
  (~50% of slices) go to `Neon medium|high` and `Hydrogen high` as the lead
  owners, while the naturally decoupled pair test suites, CLI/scripts/adapters,
  config validation, read-only scouting, and routine helper modules (~50% of
  slices; `<= ~3` files → `Qwen4 high`, `~3–6`-file routine non-UI → `< 2026-12-15`
  `Muse high`) run in parallel on the zero-quota lanes to share quota pressure
  (frozen interface `#seq` handoffs, `< 120s` 2-hop `session_id` reuse).
- **Anti-Padding Rule (no `N >= 5` floor):** in Standard Tier (`2 <= N <= 50`/wave,
  unlimited cumulative), set `N` to actual independent slices/leases (or `N = 1`
  when only one cohesive write lease exists after leaving `Light N = 0`). Never
  split one cohesive write lease just to inflate `N`; scale to `5–50` (via
  `tasks: [...]`) only when independent shards exist.
- **Vertical slices, warm reuse cap & atomic retirement:** writers own
  implementation + paired unit/focused tests + L1–L2 checks inside their lease
  (no separate reader, test-author, or verifier waterfall waves). Never casually
  `kill` healthy `waiting` workers between waves (zero idle cost); reuse via
  `post_message(text: "@<name> ...")` (for `qwen4` or
  `(Muse only < 2026-12-15)` `magpie_agent` calls, warm-reuse by passing
  returned `session_id`). Workers may tag `[compacted]` in summaries.
  **Retirement cap:** once a worker hits `>= 3` context compactions (`CHECKPOINT`),
  spans `>= 4` major waves, or repeatedly re-reads the same files post-compaction,
  retire it via an **atomic two-step loop**: (1) outgoing worker lands diffs (if
  `workspace: "share"`) and posts a `<= 20`-line structured handover (`#seq`) to
  **`@coordinator`**; (2) on wakeup, Primary runs `swarm(action: "kill", old)` +
  `swarm(action: "add", new, brief: "...citing #seq...")` in the **same turn**.
- **Long-session anti-drift & zero Primary `[P0]`/`[P1]` patching:** Primary's
  Pure Dispatcher boundary (`<= 3` focused reads; `<= 3` files / `<= 30` lines
  cross-module Hub glue closure ONLY) holds across **all waves without decay**.
  When a worker stalls or review finds `[P0]`/`[P1]` in `Qwen4`/`Muse` code,
  route fixes + regression tests back to the original writer via `session_id`
  (`allow_writes: true`) warm-reuse (or another eligible writer slot)—
  **never pull Primary (`Neon high`) into patching worker `[P0]`/`[P1]`
  business code or unit tests** under the excuse of "just a few lines".
- **Per-Slice Pipelining:** advance each finished independent slice straight to
  validation, review, or integration without waiting for slower slices.
- **Zero-Nesting hard boundary:** ZERO workers (including Carbon,
  `(Muse only < 2026-12-15)`, and `qwen4` calls) may spawn
  subagents; every brief must include `严禁派生任何子代理`. Static `2–4 : 1`
  verifier ratios are abolished; progress monitor stays OFF unless `>= 15`
  workers AND `> 15 min` expected multi-stage runtime.
- **Direct peer handoffs:** pass peer `@name`s in briefs so adjacent owners align
  findings and bounded fix loops via `@<peer>` + `#seq`; escalate frozen interface
  or write-lease changes to `@coordinator`. Because `(Muse only < 2026-12-15)`
  and `qwen4` (`magpie_agent`) calls are not `swarm` board members,
  Primary relays cross-role handoffs to/from them via `#seq`.

## Vertical-Slice Scenario Templates

Combine templates for hybrid work under **open domain-skill collaboration** (collaborate with
any domain skill matching the current task; domain skills own domain rules, design baselines, and
runtime verification):

1. **Systems / Desktop / Full-Stack Engineering**:
   disjoint vertical writers owning code + paired tests + L1–L2. **Balanced ~50/50
   co-dispatch, classified by capability admission:**
   - **Core / higher-difficulty modules & cross-module refactors** (~50% of slices) →
     `Neon medium` / `Hydrogen high` lead them; NEVER force-fit tightly-coupled hard cores
     into zero-quota lanes.
   - **Naturally bounded pair unit/integration tests, CLI/toolchain/adapters** (`<= ~3`
     files, clear spec + deterministic acceptance; explicit paths + in-repo signatures +
     L1–L2 commands in the brief, `allow_writes: true`; `xhigh` only for `<= ~3`-file
     `< 120s` bounded pure-algorithm/numeric kernels and adversarial stress tests —
     **no `xhigh` systems/concurrency modules!**) → `Qwen4 high`; **routine medium
     non-UI helper modules** (`~3–6` files, incl. `Qwen4` overflow) → `(Muse only <
     2026-12-15)` `Muse high` — together sharing roughly half of the slices.
   - **High-risk / extreme cores:** `Neon high` handles realtime/HAL/sandbox/GPU core, destructive
     persistence/migrations & core state machines, complex semantic merges, and **R2 primary lens**;
     **`Carbon high`** handles extreme concurrency/memory-ordering/crypto & security-boundary
     proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` low-quota band:
     frozen, fallback `Neon xhigh`). `> 128k` context and `@<peer>` build-lane chaining,
     `> 128k`–`1M` log/ABI/dep sweeps → `Hydrogen medium|high`.
   Two-phase wave-end serial L1–L2 compile runs single-lane (`Qwen4 high` or `Hydrogen medium`).
   Review: `R1` non-trivial code uses `Hydrogen high` (core/higher-difficulty non-UI) /
   `Neon medium` (complex UI/state) / `(Muse only < 2026-12-15)` `high` (routine non-UI co-share,
   `file:line` + repro evidence) (`Qwen4` checklist-only R1, never sole R1 for non-trivial code);
   `R2` uses `Neon high` primary + **cross-family 2nd lens** (`< 2026-12-15` `Muse high`
   [`file:line` + repro]; `>= 2026-12-15` or `< 2026-12-15` `Muse`-unavailable fallback: `Qwen4 xhigh`
   checklist [+ optional `Hydrogen high`], never `Hydrogen` alone).
2. **Skill Authoring & Refactoring**:
   disjoint writers—complex routing/core-spec refactors → `Hydrogen high` / `Neon medium`
   (design-aesthetic baselines → `Carbon medium`); paired validation scripts/checklists
   (`<= ~3` files, link/schema/allowlist/inventory checks) → `Qwen4 high`; routine
   reference sections/template expansions → `(Muse only < 2026-12-15)` `Muse high`. Review: `R1` non-trivial (`Hydrogen high` (core/higher-difficulty non-UI) / `Neon medium` (complex UI/state) / `(Muse only < 2026-12-15)` `high` (routine non-UI co-share, `file:line` + repro evidence); `Qwen4` checklist-only); `R2` (`Neon high` + cross-family 2nd lens) only for
   core `orchestrator` routing/security-redline changes.
3. **Multi-Dimensional Web Research** *(direct `web-research/SKILL.md`)*:
   always follow `web-research/SKILL.md`: native `swarm` `Hydrogen` (`>= 3` hunters via
   `gemini-4-hydrogen-medium` + `tasks: [...]`, `medium` default saves quota, `high|xhigh`
   only for deep dives; **never**
   `invoke_subagent`, **never** `Muse`, **never** `qwen4`); Primary directly fetch-verifies cited
   URLs and synthesizes (`R0`; no extra fact-checker or synthesis sub-waves).
4. **Whole-Repo / Multi-Module Audit**:
   `>= 1` read-only worker per major category: deep architecture/security/concurrency
   audits → `Neon high` / `Hydrogen high` (`> 128k` sweeps → `Hydrogen medium|high`);
   directory/inventory/packaging/dead-code/hygiene scans are shared in parallel between
   read-only `Qwen4 high` (`xhigh` for bounded deterministic stress) and
   `(Muse only < 2026-12-15)` `Muse high` (~half the lenses each); extreme
   concurrency/memory-ordering/crypto proofs, deadlock root causes, and long-horizon
   major architecture keep `Neon high` (use `Carbon high`, or `Neon xhigh` if unavailable/frozen).
   Peers align conflicts via `#seq` (`R0`; no secondary review of auditors).
5. **Parallel Multi-Hypothesis Debugging**:
   1 read-only investigator per live hypothesis (`H1..Hk`: tricky root causes/concurrency/ABI
   & higher-difficulty main hypotheses → `Neon high` / `Hydrogen high` (UI hypotheses →
   `Neon medium`); bounded repro scripts/log digests & routine peripheral hypotheses shared
   in parallel between `Qwen4 high` (deterministic `<= ~3`-file) and `(Muse only < 2026-12-15)`
   `Muse high`; `Carbon high` [fallback `Neon xhigh`] reserved ONLY for extreme
   concurrency/memory-ordering/crypto proofs, deadlock root causes, or long-horizon
   major architecture). On winning hypothesis, reassess immediately and **warm-reuse the winning
   investigator as fix writer** via `post_message` (or `session_id` + `allow_writes: true` for
   `qwen4` / `Muse` when within capability bounds; hand off via Primary + `#seq` if the fix
   exceeds the winner's capability bounds; high-risk core edits require R2 dual-review with `Neon
   high` primary lens). Apply **Anti-Tunnel-Vision**: if 1–2 fix rounds on one model fail,
   immediately switch to a heterogeneous/stronger 2nd model. Review: `R0` if deterministic
   repro+regression covers it, else `R1`/`R2`.
6. **Tiered GUI Scaling (`UI-S / UI-M / UI-L`) & Anti-Tunnel-Vision**:
   - **`UI-S` (Simple / routine / deterministic UI — NO `@ui-carbon`):** copy/label/
     title edits, visibility/conditional rendering, aligning to **the active
     project's or matched UI domain skill's existing design system and reference
     baseline** (or explicit user-specified styling), popup positioning / size
     consistency / secondary shift / animation sync / event state / GUI perf
     fixes, and single-component/single-panel tweaks without a new palette/design
     system — **NEVER dispatch `@ui-carbon`**. Visual/interaction tweaks → `Neon medium`
     (or Light `N = 0` direct); deterministic data-binding / UI unit tests → `Qwen4
     high` (both exempt from `@ui-carbon`) one-shot code + self-test; automated
     frontend unit/DOM/live visual verification closes as **R0** (add 1 non-trivial R1 via
     `Neon medium` / `Hydrogen high` / `(Muse only < 2026-12-15)` for complex stateful logic).
   - **`UI-M` (Medium UI — single-pass Carbon close ONLY without baseline):**
     new standalone widget/panel/non-trivial layout without an existing
     reference baseline — **`Neon medium`** leads components & visual
     interaction (optionally paired with `Qwen4 high` `<= ~3`-file pure-state
     helper/adapter/UI-test peripheral slices), building the initial version
     directly, followed by **1 single-pass lightweight `@ui-carbon` sign-off**
     at close (no pre-spec multi-round ping-pong). If a clear reference baseline
     exists in the active project or matched UI domain skill, implement directly to
     baseline and skip Carbon.
   - **`UI-L` (0-to-1 / cross-panel redesign / new token system — full Flat Peer):**
     **`Neon medium`** leads component & visual interaction (CSS tokens/motion/
     complex components); Primary spawns `@ui-carbon` (`gemini-4-carbon-medium` for
     Art Lead; never `carbon-low`); `Qwen4 high` shares peripheral slices
     (`<= ~3`-file pure-state/layout math/event & `rAF`/UI-test slices) in the
     **same wave**; `> 128k` monolithic UI files and Swarm board `@<peer>`
     mechanical pre-checks → `Hydrogen medium`. `@ui-carbon` guards ONLY
     baseline-less `UI-M` and `UI-L`.
   - **Anti-Tunnel-Vision hard rule:** if a UI, complex interaction, or complex
     state defect fails to resolve after `1–2` fix rounds on one model,
     **forbid stacking patches on the same model**—`Neon` stuck → switch to
     `Hydrogen high` (bounded math kernels may use `Qwen4 xhigh`); `Qwen4` stuck
     → switch to `Neon medium` / `Hydrogen high`.
   - **Carbon hard cap:** in `UI-M`/`UI-L`, `@ui-carbon` (`carbon-medium`) reads `<= 3` focused
     files and MUST deliver a concise `<= 60`-line spec or `[ui-approved]` within **`1–2` turns**.
     Review: `UI-S` = `R0` (or `R1` for complex stateful logic); `UI-M`/`UI-L` = `Carbon medium`
     visual sign-off (+ parallel `Neon medium` code review on complex UI).
7. **Workspace Cleanup & Public GitHub Push**:
   merge bounded cleanup + doc/link/index updates into disjoint writers (`Qwen4 high`
   bounded writers + `(Muse only < 2026-12-15)` `Muse medium|high` / `Hydrogen medium`
   for full-tree/history safety scans), followed by automated
   secret/size/tree scan (`> 20 MB` warn, `> 50 MB` block) and mandatory **`>= 2` independent
   read-only security reviewers** (`R2`: `Neon high` primary + **cross-family 2nd lens**:
   `< 2026-12-15` `Muse high` [`file:line` + reproducible evidence]; `>= 2026-12-15` or
   `< 2026-12-15` `Muse`-unavailable fallback: `Qwen4 xhigh` checklist [+ optional `Hydrogen high`],
   never `Hydrogen` alone; zero exemptions across Light & Standard; see [verification.md](verification.md)).
8. **Computer Use / Native Desktop GUI Automation** *(+ `cua-driver`)*:
   **default to `cua-driver`** (follow `~/.gemini/config/skills/cua-driver/SKILL.md`:
   reuse mounted `cua-driver` MCP directly when available in the session toolset—never
   spawn `cua-driver mcp` from shell; otherwise default to `cua-driver` CLI with the
   **same explicit non-`default` `session` label on every call** in multi-step flows).
   **Boundaries:** keep pure web pages/apps on the built-in `browser` subagent unless
   controlling a native host browser window / logged-in desktop session, built-in
   `browser` is unavailable, or the user requests GUI-only; prefer dedicated native
   CLI/MCP/API control planes of the target app first **unless** the user explicitly
   requests GUI-only operation/verification or a bounded UI fallback.
   **Global single exclusive desktop controller + 3-way scenario dispatch:** allow at
   most 1 active desktop controller on the shared host—either Primary for live
   interactive ops, or 1 leased worker chosen by scenario: **`Neon medium`** for
   complex visual / pixel-exploratory desktop GUI, **`Hydrogen medium|high`** for
   structured accessibility-tree / mounted-MCP multi-step playback & verification
   (reusing mounted MCP directly), or **`Qwen4 high`** for scripted `cua-driver`
   CLI state sampling & repetitive GUI checks (explicit non-`default` `session` +
   `end_session` single-controller mutex, zero quota); **`Muse` NEVER operates
   `cua-driver`**. Once leased to
   a worker, Primary and all other workers must not concurrently invoke `cua-driver`,
   target-app native control planes, or touch host GUI windows until `end_session` +
   `[done]` (parallel non-GUI code/research workers remain allowed in disjoint leases). **Hard safety gates:**
   default allows **background non-interfering actions only** (`delivery_mode:
   "foreground"`, `bring_to_front`, and `desktop`-level input require explicit user
   authorization; on `background_unavailable`, never auto-escalate—stay on element/menu
   routes or stop and ask); follow narrow `get_window_state` -> `element_token` ->
   batched `run_steps` / `run_script` -> checkpoint `verify_state` -> `end_session`
   (never `cua-driver stop` on a shared service); **override `cua-driver/SKILL.md` Rule 7
   exception**—missing Accessibility always stops as `blocked` (missing Screen Recording
   blocks only when screenshots/pixels are needed, without treating `null` as denied)
   and system consent dialogs stop immediately as `blocked` for user approval (never
   `permissions vnc` self-approval or unconfirmed `update --apply`). Review: `R0` for
   no-code `cua-driver` GUI tasks proved closed by fresh deterministic checkpoint
   verification (`verify_state` or targeted `get_window_state`), else follow code/risk
   tier.

## Read/Write Lease Isolation & Pre-Dispatch Check

Run a **silent 3-point check** before dispatching (no manifest boilerplate): (1)
bounded deliverable + observable acceptance/falsifier; (2) exclusive writable
paths + frozen shared interfaces (`@all [freeze]` when shared); (3) non-colliding
build/execution lane + peer `@name` handoff targets.

- **Single Reusable Build/Test Lane (1 holder at a time):** each task strictly
  reuses a single build/test lane across waves with serialized mutable shared
  resources (**at most 1 holder at any moment**, never recreate cold build trees
  between waves; exact project build scripts/paths are defined by repo
  `AGENTS.md` or domain skills). When `>= 2` compiling writers run in the same wave,
  freeze code and pass the build token serially via `@<peer>` to run compiled
  L1–L2 (or use `workspace: "share"` if concurrent edits touch a shared target
  graph); report `blocked` only for external/unresolvable lock contention (use a
  single delayed `schedule` retry or `blocked-technical`). If new module/test
  registrations wait for Primary's end-of-wave Hub closure (`<= 3` files /
  `<= 30` lines) without pre-staged stubs, writers pass in-lease syntax/standalone
  L1 (and runnable L2) and flag pending Hub items in `[done]`; Primary runs
  link-stage L1–L2 immediately after Hub closure.
- **Default `workspace: "inherit"`:** keep readers and disjoint writers on
  `workspace: "inherit"` with exclusive path leases (+ the task's reused build
  lane). Use `workspace: "share"` **only** when paths overlap or build trees
  collide without dedicated lanes; always land diffs before `kill`.
- **Read/write concurrency & hub serialization:** readers safely share an
  immutable revision or frozen interface; writes conflict with any read/write
  sharing mutable state, transitive deps, build trees, generated artifacts, or
  live controllers. Never mutate shared inputs mid-flight or interrupt healthy
  workers. Keep one exclusive owner per path/build/controller (`qwen4` and
  `(Muse only < 2026-12-15)` `allow_writes: true` calls obey the same exclusive
  path lease and single build-lane / two-phase shared `build-lane` serialization, coordinated by Primary via
  `#seq`); serialize shared hub files on Primary (defer only colliding phases). Reassess
  on diagnosis, interface freeze, first green slice, or repeated failures;
  verify disk diffs and raw outputs per [verification.md](verification.md).
