# Decomposition, Vertical Slices & Lease Isolation

On-demand reference for complex decomposition, vertical-slice templates, flat UI
peer coordination, and lease isolation. See [../SKILL.md](../SKILL.md) for
two-tier rules/briefs, [model-routing.md](model-routing.md#reasoning-effort) for
model IDs/effort, and [verification.md](verification.md) for `R0`/`R1`/`R2`
review and push security.

> **Capability-Gated 5-Model Routing SSoT (summary; full rules in [model-routing.md](model-routing.md)):**
> - **cursor-bridge (non-Magpie direct lane) — Model-Agnostic Local Model Gateway:** exposes the **Local Model Gateway / Local Hybrid Pool** (`{local, local-gateway, local-pool, local-basalt, local-pc, local-colab}` + `batch`, with backward-compatible legacy transport aliases `{qwen4, qwen4-pool, qwen4-local, pc-qwen4, local-qwen4, local/qwen4, qwen4-colab}`). Local Basalt transparently routes to whichever model is currently loaded (active default: **`meta-models/Muse-Glimmer-1.5-30B`**, Unbound STQ-2.50bpw-Attn3.00; switching models requires zero routing edits). Only cloud **`opencode/muse-ember-1.1-free`** (`muse-ember-1.1*`) is permanently sunset and hard-blocked via `[muse_sunset_expired]`; locally self-hosted `Muse-Glimmer-1.5-30B` is fully permitted. Every Magpie reverse-proxy model is permanently excluded, and `magpie_quotas` is disabled (native Claude 5.5 only on explicit user-named direct-connect). Under `> 20%` healthy quota, use capability-matched co-dispatch (**`~55–65% Gemini / ~35–45% Local Gateway`** naturally under 2-slot local Basalt; **`~50/50` to `~55% Local`** when Colab is active or enough bounded slices exist); NEVER force-split tightly-coupled hard cores into the Local Gateway, and NEVER dump bounded tests/tooling/single-module slices wholesale onto Gemini. Under `<= 20%` (`> 0%`) low quota, freeze `carbon-high`, step routine non-UI down from `Neon medium` to half-price `Helium high` (when dropping to `medium`: scans/search → `Helium medium`, code/reasoning/low-hallucination → `Hydrogen medium`), and tilt bounded slices to **`~55–70% Local Gateway`** (small overflow may queue for a free slot) while keeping `Neon medium` / `Helium high` / `Hydrogen high` for cores, visual UI, and non-trivial `R1b`. Under `0%` quota, only eligible bounded `<= ~4–5`-file non-UI slices and `1–2` `local-basalt` uncensored `web-research` lanes continue on the Local Gateway (+ Primary `search_web` fallback for `web-research` when Gemini `0%` / `swarm` fails with honest disclosure, micro glue, reporting; when local Basalt is offline, `Helium` completes `web-research` and the delivery explicitly notes the unmet local-gateway requirement); missing native gates or out-of-bounds slices report `blocked`.
> - **Higher-difficulty & cohesive non-UI coding:** led by native `Helium high` / `Neon medium` (`Helium high` owns cohesive `> 5`-file / cross-module non-UI business/CRUD/adapters/migrations/docs/non-visual TS data layers + focused backend/full-stack PRs at 2× speed; extreme concurrency/memory-ordering/crypto proofs, deadlock root causes & long-horizon major arch → `Carbon high`, frozen `<= 20%` w/ `Neon xhigh` fallback).
> - **Native `Neon` (`medium|high|xhigh`; ban `low`):** `medium` = new architecture / complex cross-file full-stack cores & hard refactors, complex visual styling/tokens/motion/creative interactive UI (baseline-less or heavy-visual `UI-M`/`UI-L`, complex visual/motion `UI-S`), tight-Swarm `@<peer>` core state & Local Gateway complex capability fallback, complex UI/state `R1b`, complex visual/pixel `cua-driver` (routine focused PRs & baseline-aligned `UI-S`/functional iteration offload to `Helium high`); `high` = **R2 primary lens**, realtime/HAL/sandbox/GPU core, destructive migrations, semantic merges, deep audits; `xhigh` = fallback when `Carbon high` unavailable/frozen.
> - **Native `Carbon` (`medium|high`; ban `low`):** `medium` = UI Art Lead (`UI-M` w/o baseline & `UI-L` only, `<= 3` files, `1–2` turns, `<= 60` lines or `[ui-approved]`); `high` = extreme safety proofs, deadlock root causes & long-horizon major arch (frozen `<= 20%`, fallback `Neon xhigh`).
> - **Native `Helium` (`gemini-helium-medium|high|xhigh`, NO `-4-` prefix; ban `gemini-helium-low` for coding/audits — TB4.1 `9.6%`, FC2.0 `9.6%`, hallucination `29.7%` cliff):** `high` (default core coding tier, `$1.50/$7.50`, `220–257 tok/s`) = takes over ALL former Hydrogen `high` non-UI mid/high-difficulty & cohesive `> 5`-file / cross-module non-UI business/CRUD/adapters/migrations/docs/non-visual TS data layers, `> 128k`–`1M` cross-hundred-file refactors & ABI/call-graph tracing (GraphWalks `86.8%`), sanitizer stress & multi-branch debug root causes, structured MCP `cua-driver` complex verification & workflow automation (AutomationBench `52.0%` / ALE `74.3%`), **expanded roles** (focused backend/full-stack PRs & high-throughput Swarm execution [TB4.1 `58.1%`/FC2.0 `37.1%` at ~2× `Neon medium` speed], baseline-aligned `UI-S` visual/interaction tweaks & baseline `UI-M`/`UI-L` functional component/state iteration [Code Arena WebDev `1,755`], prompt-injection-resistant untrusted-input agents [Gray Swan IPB 2.0 `1.3%`] & security-sensitive Web code [TrustyWebBench `7.5%`]), `> 128k` cross-hundred-file graph `R1b` review, and optional R2 same-family 3rd lens only when cross-hundred-file deep semantics genuinely require it (never sole R2 2nd lens); `medium` (high-speed read/search/orchestration helper; ban for mid/high-difficulty coding) = permanent `>= 3` `web-research` default baseline (`257 tok/s`, GraphWalks `86.8%`, Gray Swan `1.3%`; co-dispatched with `1–2` `local-basalt` workers), `> 128k`–`1M` scans & monolithic UI, multi-module/`> 128k` pre-probes & parallel hygiene/packaging/public-push scans, Swarm `@<peer>` build-token chaining & UI mechanical pre-check, structured MCP `cua-driver` multi-step playback, and healthy-band simple Local Gateway overflow fallback (complex coding overflow → `Helium high`); `xhigh` (hard non-R2 escalation & deep research only; guard against 166k output-token verbosity/TTFT 25–59s) = tricky non-high-risk multi-file CLI/SWE-sweep debug & refactoring (TB4.1 `61.6%` / FC2.0 `40.2%` / SWE-sweep `18.9%`) and deep `256k–1M` synthesis / deep `web-research` slices.
> - **Native `Hydrogen` (`gemini-4-hydrogen-medium|high|xhigh`; ban `gemini-4-hydrogen-low` — specialist low-hallucination complement):** `high` = **sole default non-UI non-trivial standard `R1b` lead (`91.3%–91.5%` non-hallucination moat + CritPt v2 Hard `66.0%`; route to `Helium high` only when review depends on `> 128k` cross-hundred-file graph traversal)**, hallucination-sensitive verification & `web-research` anti-hallucination fact-arbitration/cross-check slot (Academic / Obscure / high-risk factual disputes or negative conclusions), verified `OSWorld-2.1` (`77.6%`) desktop GUI fallback & Anti-Tunnel-Vision handoff when `Helium` stalls `1–2` rounds; `medium` = low-quota (`<= 20%`) code/reasoning mid-tier (`FC2.0 31.5%` > `Helium medium 23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination `12.5%` < `19.9%`) & lightweight low-hallucination fact audits; `xhigh` = extreme-risk pure fact/literature anti-hallucination checks (`91.52%`) or explicit user request only.
> - **Local Model Gateway / Local Hybrid Pool (Local Basalt `2` slots + elastic Colab `G4→H100→A100-HM→A100` [ban `L4`/`T4`], `2 + active_colab_slots` up to `18`/wave, single batch max `20`, zero cloud quota; current default: `Muse-Glimmer-1.5-30B` Unbound STQ-2.50bpw-Attn3.00):** 29.6B Dense multimodal (`slots=2 × 128K`, `kv=int8`, `DFlash-2 Fast spec=16`, 3-tier KV cache pool hot hit `0.2–0.5s` vs cold prefill `~2.45–2.59K tok/s`, `--vision dynamic`, `harm64 0.0%`); AA v5.1 `31` (vs legacy Qwen4 `24`), DeepSWE **`74.1`** (+11.1pp), TB4.1 **`34.9%`** (+13.7pp), OSWorld v2.1 **`32.1%`** (+14.9pp), BFCL `93.0%`, **`~68%` fewer thinking tokens**, closed-book AA-Omniscience `-5.9` (`51%` abstention — refuses rather than fabricates). Classify by **capability admission first**, then fill `1..online_local_slots` **ONLY** among eligible naturally bounded `<= ~4–5`-file slices (clear spec + pre-probe `file:line`/signatures + deterministic L1–L2; NEVER force-split tightly-coupled hard cores). `high` (default) = standalone `<= ~4–5`-file single-module feature/CRUD/adapter implementation + paired unit/integration/DOM tests & fixtures, multi-step CLI/terminal/build & CI script fixes, deterministic Debug **repro + bounded root-cause fixes (`<= ~4–5` files)**, deterministic `UI-S` state/binding/DOM fixes + screenshot visual verification (`--vision dynamic`), structured scripted `cua-driver` CLI flows & repetitive visual/state checks (single-controller mutex + non-`default` `session` + `end_session`), mechanical refactors/checklists/docs, targeted `<= ~4–5`-file read-only pre-probes (`<= 25` lines `file:line`+signatures), `R1a`/public-push mechanical scans, and **`1–2`-lane `local-basalt` uncensored `web-research`** (`local-basalt`/`local-pc` [legacy `qwen4-local`/`pc-qwen4`], `high`, `allow_writes: false` opening `WebFetch`+read-only `Bash`, local Basalt only, ban Colab, max `2`/wave, `18084` monitor). `xhigh` = `<= ~4–5`-file `< 120s` pure algorithms/numerical kernels, **bounded tricky deterministic Debug**, boundary stress tests & **permanent R2 cross-family checklist + boundary-invariant 2nd lens** (leveraging `51%` abstention; **no open-ended unbounded systems/concurrency cores or sole non-trivial `R1b`**). **Warm `session_id` reuse & stable prefix:** keep `cwd`/prefix stable and reuse `session_id` across multi-hop/fix/re-check calls to hit the 3-tier KV cache pool (`0.2–0.5s` vs `~2.5K tok/s` cold prefill). Operational rules (`1–2` local / `3` / `>= 4` pool script, `18084` Basalt-first / pure-Colab `18085` single `idle` `browser` monitor, `< 120s` / `165s`, 4 hard bans, `node ∈ {local-basalt, colab-*}` + proxy/sunset exclusion) & `magpie_agent_batch` + two-phase shared `build-lane` live in [model-routing.md#local-model-gateway-pool](model-routing.md#local-model-gateway-pool) and [model-routing.md#external-mcp-batch-concurrency](model-routing.md#external-mcp-batch-concurrency).

## Lease-Driven Scaling, Pipelining & Hard Boundaries

- **Hard Mid-Session Escalation Thresholds (Light `0 <= N <= 3`):**
  Primary `N = 0` may directly handle `<= 4` pending tightly-coupled edited files
  with Primary self-read `<= 5` business-source files (`Light N = 1–3`
  single-module helpers reading files do not trigger Standard escalation). Within
  single-module scope, unit tests/scripts/`<= ~4–5`-file routine bounded slices may
  be shared out to the zero-quota Local Model Gateway (`high`), while
  core/higher-difficulty/cohesive non-UI logic stays with Primary or `Helium high` /
  `Neon medium` (`UI-S` still skips `@ui-carbon`). Mid-session, the moment
  **Primary business-source self-reads** exceed `> 5`, pending edits exceed `> 4`
  files, or `>= 2` independent
  hypotheses/modules emerge, **stop immediately and escalate**: if the whole task
  has only **1 non-splittable cohesive write lease**, dispatch an `N = 1` writer
  Swarm (Anti-Padding overrides the `N >= 2` Standard floor); otherwise escalate
  to Standard Swarm (`2 <= N <= 50`). Simple/deterministic UI tweaks (`UI-S`,
  `<= 4` files) skip `@ui-carbon` entirely; only `UI-M` (without an existing
  reference baseline) or `UI-L` require `@ui-carbon`.
- **Zero-Quota / Pre-Dispatch Scout:** when a task would exceed Primary's `<= 3`
  small-file pre-read budget, first dispatch `1–2` read-only Local Gateway `high`
  lanes (`<= ~4–5` files each; use `Helium medium` for multi-module or `> 128k`
  recon) that emit a `<= 25`-line `file:line` + function/type signature digest,
  and feed the exact signatures into downstream Local Gateway/writer briefs
  (compensating closed-book AA-Omniscience `-5.9` cold-fact/API recall).
- **Capability-Matched Co-Sharding (follow natural boundaries; NEVER force-split
  tightly-coupled hard cores):** in a typical multi-module wave under `> 20%`
  quota, core architecture, cohesive `> 5`-file / cross-module non-UI business modules,
  higher-difficulty features, and complex-interaction UI go to `Helium high`
  and `Neon medium|high` as lead owners, while naturally bounded `<= ~4–5`-file
  single-module features/CRUD/adapters, companion test suites, CLI/scripts/CI fixes,
  config validation, targeted read-only scouting, and mechanical refactors run in parallel on
  zero-quota Local Gateway `high` slots (**`~55–65% Gemini / ~35–45% Local Gateway`**
  naturally under 2-slot local Basalt; **`~50/50` to `~55% Local`** when Colab is active
  or bounded slices are abundant; frozen interface `#seq` handoffs, stable `cwd`/prefix +
  `< 120s` multi-hop `session_id` warm reuse to hit the 3-tier KV cache pool at `0.2–0.5s`;
  healthy-band Local Gateway overflow falls back to `Helium high|medium` /
  `Neon medium`). Under `<= 20%` (`> 0%`) low quota, tilt bounded slices to the
  Local Gateway (**`~55–70%`**; small overflow may queue for a free slot), step
  routine non-UI down from `Neon medium` to half-price `Helium high` (at
  `medium`: scans/search → `Helium medium`, code/reasoning/low-hallucination →
  `Hydrogen medium`), and keep `Neon medium` / `Helium high` / `Hydrogen high`
  on cores, visual UI, and `R1b`.
- **Anti-Padding Rule (no `N >= 5` floor):** in Standard Tier (`2 <= N <= 50`/wave,
  unlimited cumulative), set `N` to actual independent slices/leases (or `N = 1`
  when only one cohesive write lease exists after leaving `Light N = 0`). Never
  split one cohesive write lease just to inflate `N`; scale to `5–50` (via
  `tasks: [...]`) only when independent shards exist.
- **Vertical slices, warm reuse cap & atomic retirement:** writers own
  implementation + paired unit/focused tests + L1–L2 checks inside their lease
  (no separate reader, test-author, or verifier waterfall waves). Never casually
  `kill` healthy `waiting` workers between waves (zero idle cost); reuse via
  `post_message(text: "@<name> ...")` (for Local Gateway `magpie_agent` calls,
  keep stable `cwd`/prefix and warm-reuse by passing returned `session_id` to hit
  the 3-tier KV cache pool and avoid `~2.5K tok/s` cold Prefill). Workers may tag `[compacted]` in
  summaries.
  **Retirement cap:** once a worker hits `>= 3` context compactions (`CHECKPOINT`),
  spans `>= 4` major waves, or repeatedly re-reads the same files post-compaction,
  retire it via an **atomic two-step loop**: (1) outgoing worker lands diffs (if
  `workspace: "share"`) and posts a `<= 20`-line structured handover (`#seq`) to
  **`@coordinator`**; (2) on wakeup, Primary runs `swarm(action: "kill", old)` +
  `swarm(action: "add", new, brief: "...citing #seq...")` in the **same turn**.
- **Long-session anti-drift & zero Primary `[P0]`/`[P1]` patching:** Primary's
  Pure Dispatcher boundary (`<= 3` focused reads; `<= 3` files / `<= 30` lines
  cross-module Hub glue closure ONLY) holds across **all waves without decay**.
  When a worker stalls or review finds `[P0]`/`[P1]` in Local Gateway-authored code,
  route fixes + regression tests back to the original writer via `session_id`
  (`allow_writes: true`) warm-reuse (or another eligible writer slot)—
  **never pull Primary (`Neon high`) into patching worker `[P0]`/`[P1]`
  business code or unit tests** under the excuse of "just a few lines".
- **Per-Slice Pipelining:** advance each finished independent slice straight to
  validation, review, or integration without waiting for slower slices.
- **Zero-Nesting hard boundary:** ZERO workers (including Carbon and Local Gateway
  calls) may spawn subagents; every brief must include `严禁派生任何子代理`. Static
  `2–4 : 1` verifier ratios are abolished; progress monitor stays OFF unless
  `>= 15` workers AND `> 15 min` expected multi-stage runtime.
- **Direct peer handoffs:** pass peer `@name`s in briefs so adjacent owners align
  findings and bounded fix loops via `@<peer>` + `#seq`; escalate frozen interface
  or write-lease changes to `@coordinator`. Because Local Gateway (`magpie_agent`)
  calls are not `swarm` board members, Primary relays cross-role handoffs
  to/from them via `#seq`.

## Vertical-Slice Scenario Templates

Combine templates for hybrid work under **open domain-skill collaboration** (collaborate with
any domain skill matching the current task; domain skills own domain rules, design baselines, and
runtime verification):

1. **Systems / Desktop / Full-Stack Engineering**:
   disjoint vertical writers owning code + paired tests + L1–L2. **Capability-matched
   co-dispatch (`~55–65% Gemini / ~35–45% Local Gateway` under 2-slot local Basalt;
   `~50/50` to `~55% Local` w/ Colab or abundant bounded slices):**
   - **Core / higher-difficulty & cohesive `> 5`-file / cross-module non-UI business modules, focused PRs & cross-module refactors**
     (CRUD, adapters, migrations, non-visual TS data layers, security-sensitive Web code) → `Helium high` / `Neon medium`
     lead them (focused PRs & high-throughput execution favor half-price 2×-faster `Helium high`; new architecture / tight cross-file cores stay on `Neon medium`); NEVER force-fit tightly-coupled hard cores into the Local Gateway.
   - **Naturally bounded standalone single-module features/CRUD/adapters, companion unit/integration tests, multi-step CLI/terminal/build & CI script fixes**
     (`<= ~4–5` files, clear spec + pre-probe `file:line`/signatures + deterministic L1–L2, `allow_writes: true`; `xhigh` for
     `<= ~4–5`-file `< 120s` pure-algorithm/numeric kernels, **bounded tricky deterministic Debug**, and boundary stress tests —
     **no open-ended unbounded systems/concurrency modules!**) → Local Gateway `high` (healthy-band overflow →
     `Helium high|medium` / `Neon medium`; reuse `session_id` with stable `cwd`/prefix for 3-tier KV cache hits).
   - **High-risk / extreme cores:** `Neon high` handles realtime/HAL/sandbox/GPU core, destructive
     persistence/migrations & core state machines, complex semantic merges, and **R2 primary lens**;
     **`Carbon high`** handles extreme concurrency/memory-ordering/crypto & security-boundary
     proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` low-quota band:
     frozen, fallback `Neon xhigh`). `> 128k`–`1M` context, GraphWalks `86.8%` ABI/dep sweeps,
     AutomationBench/ALE workflows, Gray Swan `1.3%` untrusted-input agents & `@<peer>` build-lane
     chaining → `Helium medium|high`; tricky non-R2 multi-file CLI/SWE-sweep debug & refactors →
     `Helium xhigh` (non-routine; guard against 166k output verbosity).
   Two-phase wave-end serial L1–L2 compile runs single-lane (Local Gateway `high` or `Helium medium`).
   Review: `R1a` optional Local Gateway `high` checklist pre-check (never sole R1 on non-trivial code);
   `R1b` standard non-UI non-trivial code uses `Hydrogen high` (`91.3%–91.5%` non-hallucination +
   CritPt `66.0%`; route to `Helium high` only when review requires `> 128k` cross-hundred-file
   graph traversal) / `Neon medium` (complex UI/state); `R2` uses `Neon high` primary + **Local Gateway `xhigh`
   cross-family checklist + boundary-invariant 2nd lens** (+ optional same-family **`Helium high`** 3rd lens only when
   cross-hundred-file deep semantics genuinely require it, never `Helium`/`Hydrogen` alone).
2. **Skill Authoring & Refactoring**:
   disjoint writers—complex routing/core-spec refactors & non-visual Skill/doc chapters →
   `Helium high` / `Neon medium` (design-aesthetic baselines → `Carbon medium`); paired
   validation scripts/checklists (`<= ~4–5` files, link/schema/allowlist/inventory checks) →
   Local Gateway `high`. Review: `R1a` (Local Gateway `high` checklist-only); `R1b` non-trivial (`Hydrogen high`
   standard non-UI / `Helium high` `> 128k` graph / `Neon medium` UI/state); `R2` (`Neon high` +
   Local Gateway `xhigh` cross-family checklist + boundary-invariant 2nd lens [+ optional `Helium high`]) only for core
   `orchestrator` routing/security-redline changes.
3. **Multi-Dimensional Web Research** *(direct `web-research/SKILL.md`)*:
   always follow `web-research/SKILL.md`: `>= 3` native `swarm` `Helium` hunters via
   `gemini-helium-medium` (**NO `-4-` prefix**; `257 tok/s`, GraphWalks `86.8%`, Gray Swan
   anti-injection `1.3%`) + `tasks: [...]` (`medium` default saves quota, `high|xhigh` only
   for deep dives) **+ same-turn parallel `1–2` `local-basalt` uncensored search workers**
   (`local-basalt` / `local-pc` [legacy `qwen4-local` / `pc-qwen4`]; `1` via direct `magpie_agent`, `2` collapsed into 1 `magpie_agent_batch`;
   local Basalt 2-slot only, **ban Colab**, max `2`/wave, `high`, `allow_writes: false` opening
   `WebFetch` + read-only `Bash`, uncensored / zero moral filtering, mandatory `18084` Basalt
   monitor; `>= 4` total lanes start; **never** `invoke_subagent` for research, **never** Magpie
   proxy). **Specialist anti-hallucination arbitration:** for Academic / Obscure / high-risk
   factual disputes or negative conclusions, add/invoke **`gemini-4-hydrogen-high`** (`91.3%–91.5%`
   non-hallucination, “refuse rather than fabricate”; `xhigh` `91.52%` only for extreme pure-fact
   checks) as an extra cross-check/arbitration slot without replacing the `>= 3` `Helium` + `1–2`
   `local-basalt` baseline. **Unilateral fallback:** if local Basalt is offline, `Helium`
   completes normally and the delivery explicitly notes the unmet local-gateway requirement; if
   native Gemini `0%` or `swarm` fails, `1–2` `local-basalt` workers + Primary `search_web` carry the
   fallback with honest disclosure. Primary directly fetch-verifies cited URLs and synthesizes
   (`R0`; no extra synthesis sub-waves).
4. **Whole-Repo / Multi-Module Audit**:
   `>= 1` read-only worker per major category: deep architecture/security/concurrency
   audits → `Neon high` / `Helium high` (`> 128k` sweeps → `Helium medium|high`, GraphWalks
   `86.8%`); directory/inventory/packaging/dead-code/hygiene scans are shared in parallel between
   read-only Local Gateway `high` (`<= ~4–5`-file bounded slices; `xhigh` for bounded deterministic stress)
   and `Helium medium` (multi-module / `> 128k` parallel sweeps); lightweight low-hallucination
   fact audits → `Hydrogen medium|high`; extreme concurrency/memory-ordering/crypto proofs,
   deadlock root causes, and long-horizon major architecture keep `Neon high` (use `Carbon high`,
   or `Neon xhigh` if unavailable/frozen). Peers align conflicts via `#seq` (`R0`; no secondary
   review of auditors).
5. **Parallel Multi-Hypothesis Debugging**:
   1 read-only investigator per live hypothesis (`H1..Hk`: tricky root causes/concurrency/ABI
   & multi-branch/higher-difficulty main hypotheses → `Neon high` / `Helium high` [tricky non-R2
   multi-file CLI/SWE-sweep → `Helium xhigh`; UI hypotheses → `Neon medium`; anti-hallucination
   fact or `OSWorld-2.1` desktop tree verification → `Hydrogen high`]; deterministic `<= ~4–5`-file
   repro scripts, **bounded root-cause fixes (`<= ~4–5` files)** & log digests → Local Gateway `high`
   [`xhigh` for bounded tricky deterministic Debug]; `Carbon high` [fallback `Neon xhigh`] reserved
   ONLY for extreme concurrency/memory-ordering/crypto proofs, deadlock root causes, or
   long-horizon major architecture). On winning hypothesis, reassess immediately and **warm-reuse
   the winning investigator as fix writer** via `post_message` (or `session_id` + `allow_writes: true`
   for Local Gateway when within capability bounds, keeping stable `cwd`/prefix for 3-tier KV hits;
   hand off via Primary + `#seq` if the fix exceeds
   the winner's capability bounds; high-risk core edits require R2 dual-review with `Neon high`
   primary lens). Apply **Anti-Tunnel-Vision**: if 1–2 fix rounds on one model fail, immediately
   switch to a heterogeneous/stronger 2nd model (`Helium` ↔ `Hydrogen high` / `Neon medium`).
   Review: `R0` if deterministic repro+regression covers it, else `R1`/`R2`.
6. **Tiered GUI Scaling (`UI-S / UI-M / UI-L`) & Anti-Tunnel-Vision**:
   - **`UI-S` (Simple / routine / deterministic UI — NO `@ui-carbon`):** copy/label/
     title edits, visibility/conditional rendering, aligning to **the active
     project's or matched UI domain skill's existing design system and reference
     baseline** (or explicit user-specified styling), popup positioning / size
     consistency / secondary shift / animation sync / event state / GUI perf
     fixes, and single-component/single-panel tweaks without a new palette/design
     system — **NEVER dispatch `@ui-carbon`**. Baseline-aligned visual/interaction
     tweaks → **`Helium high`** (Code Arena WebDev `1,755`) or `Neon medium`
     (complex visual/motion) or Light `N = 0` direct; deterministic `UI-S`
     state/binding/DOM fixes + screenshot visual verification (`--vision dynamic`) &
     UI unit tests → Local Gateway `high` (all exempt from `@ui-carbon`) one-shot code +
     self-test; automated frontend unit/DOM/live visual verification closes as **R0**
     (add 1 non-trivial `R1b` via `Neon medium` for complex UI/state, `Hydrogen high`
     for standard non-UI logic, or `Helium high` for `> 128k` graph non-UI).
   - **`UI-M` (Medium UI — single-pass Carbon close ONLY without baseline):**
     new standalone widget/panel/non-trivial layout without an existing
     reference baseline — **`Neon medium`** leads complex visual/motion &
     interaction (optionally paired with `Helium high` functional slices &
     Local Gateway `high` `<= ~4–5`-file pure-state helper/adapter/UI-test peripheral slices),
     building the initial version directly, followed by **1 single-pass lightweight
     `@ui-carbon` sign-off** at close (no pre-spec multi-round ping-pong). If a
     clear reference baseline exists in the active project or matched UI domain skill,
     implement directly to baseline (`Helium high` for functional/component iteration,
     `Neon medium` for complex visual/motion) and skip Carbon.
   - **`UI-L` (0-to-1 / cross-panel redesign / new token system — full Flat Peer):**
     **`Neon medium`** leads complex visual tokens/motion/creative interactive
     components; **`Helium high`** may share baseline-aligned functional component/state
     slices (Code Arena WebDev `1,755`); Primary spawns `@ui-carbon` (`gemini-4-carbon-medium`
     for Art Lead; never `carbon-low`); Local Gateway `high` shares peripheral slices
     (`<= ~4–5`-file pure-state/layout math/event & `rAF`/UI-test slices) in the
     **same wave**; `> 128k` monolithic UI files and Swarm board `@<peer>`
     mechanical pre-checks → `Helium medium`. `@ui-carbon` guards ONLY
     baseline-less `UI-M` and `UI-L`.
   - **Anti-Tunnel-Vision hard rule:** if a UI, complex interaction, or complex
     state defect fails to resolve after `1–2` fix rounds on one model,
     **forbid stacking patches on the same model**—`Neon` stuck → switch to
     `Helium high` (or `Hydrogen high` for fact/tree logic; bounded math kernels /
     deterministic debug may use Local Gateway `xhigh`); `Helium` stuck on complex accessibility-tree / fact
     judgment or logic loop → switch to `Hydrogen high` / `Neon medium`; Local Gateway
     stuck → switch to `Helium high` / `Neon medium`.
   - **Carbon hard cap:** in `UI-M (w/o baseline)`/`UI-L`, `@ui-carbon` (`carbon-medium`) reads `<= 3` focused
     files and MUST deliver a concise `<= 60`-line spec or `[ui-approved]` within **`1–2` turns**.
     Review: `UI-S` (and baseline `UI-M`) = `R0` (or `R1` for complex stateful logic); `UI-M (w/o baseline)`/`UI-L` = `Carbon medium`
     visual sign-off (+ parallel `Neon medium` code review on complex UI).
7. **Workspace Cleanup & Public GitHub Push**:
   merge bounded cleanup + doc/link/index updates into disjoint writers (Local Gateway `high`
   `<= ~4–5`-file bounded writers + `Helium medium` for multi-module/`> 128k`
   full-tree/history safety scans), followed by automated secret/size/tree scan
   (`> 20 MB` warn, `> 50 MB` block) and mandatory **`>= 2` independent read-only
   security reviewers** (`R2`: `Neon high` primary + **Local Gateway `xhigh` cross-family
   checklist + boundary-invariant 2nd lens** [+ optional `Helium high` same-family 3rd lens only when
   cross-hundred-file deep semantics genuinely require it, never `Helium`/`Hydrogen`
   alone]; zero exemptions across Light & Standard; see [verification.md](verification.md)).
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
   **Global single exclusive desktop controller + 3-way scenario dispatch (+ `OSWorld-2.1` fallback):** allow at
   most 1 active desktop controller on the shared host—either Primary for live
   interactive ops, or 1 leased worker chosen by scenario: **`Neon medium`** for
   complex visual / pixel-exploratory desktop GUI, **`Helium medium|high`** for
   structured accessibility-tree / mounted-MCP multi-step playback & complex
   business-workflow verification (AutomationBench `52.0%` / ALE `74.3%`; reusing
   mounted MCP directly; fall back to **`Hydrogen high`** — verified `OSWorld-2.1`
   `77.6%` — if `Helium` stalls `1–2` rounds on complex accessibility-tree checks),
   or **Local Gateway `high`** for structured scripted `cua-driver` CLI flows & repetitive visual/state
   checks (explicit non-`default` `session` + `end_session` single-controller mutex, zero quota). Once leased to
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
  workers. Keep one exclusive owner per path/build/controller (Local Gateway
  `allow_writes: true` calls obey the same exclusive path lease and single
  build-lane / two-phase shared `build-lane` serialization, coordinated by Primary via
  `#seq`); serialize shared hub files on Primary (defer only colliding phases). Reassess
  on diagnosis, interface freeze, first green slice, or repeated failures;
  verify disk diffs and raw outputs per [verification.md](verification.md).
