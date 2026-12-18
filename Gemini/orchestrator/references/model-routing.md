# Model Routing & Dispatch Primitives (Antigravity SSoT)

On-demand single source of truth for Antigravity native model IDs, reasoning
effort, quota checks, dispatch primitives, route receipts, the capability-gated
5-model division (native **Carbon** / **Neon** / **Helium** / **Hydrogen** +
**Local PC Basalt + Elastic Colab Multi-GPU Qwen4 Hybrid Pool**), and external
MCP multi-worker batch concurrency. **Exact Helium ID warning:** Gemini Helium
uses **`gemini-helium-{medium,high,xhigh}`** (**no `-4-` prefix**; **ban
`gemini-helium-low`** for coding/audits due to TB4.1 `9.6%` / FC2.0 `9.6%` /
hallucination `29.7%` cliff). **Capability-Matched 5-Model Co-Dispatch (hard
rule):** in healthy quota (`> 20%`), co-dispatch native Gemini main force
(`Neon` / `Helium` / `Hydrogen` / `Carbon` carry core / cohesive multi-file /
high-difficulty / complex-refactor / visual-UI / long-context / high-reliability
`R1b` & `R2` primary work) together with zero-quota **Qwen4 Hybrid Pool**
(carrying bounded `<= ~3`-file slices / tests / toolchains / mechanical
refactors / `R1a` & `xhigh` `R2` cross-family checklist) — targeting **~50/50**
when Colab is active or bounded slices are abundant, and naturally allocating
**~60–70% Gemini / ~30–40% Qwen4** when running on local-only 2-slot Basalt.
Neither lane hard-chews work outside its proven sweet spot (see Capability
Matrix and the three-band quota policy in
[Quota Eligibility](#quota-eligibility)); `Qwen4` overflow (including local 3rd
slot or offline/timeout) silently falls back to `Helium high|medium` / `Neon
medium`. **Muse is permanently retired (since 2026-12-15) and hard-blocked in
`cursor-bridge` with `[muse_sunset_expired]`. All Magpie reverse-proxy models
are explicitly excluded** (see [User-Named Overrides and
Exclusions](#user-named-overrides-and-exclusions)); `cursor/magpie_agent` and
`magpie_agent_batch` are local `cursor-bridge` transport names only, with a
closed `model` allowlist `{qwen4* pool aliases, batch}` (see [External MCP Batch
Concurrency](#external-mcp-batch-concurrency)). For scaling tiers and Flat Swarm
topology see `complexity.md`; for `R0/R1/R2` review gates and security redlines
see `verification.md`.

> **Project-agnostic routing (hard rule):** all model / effort / lane assignments below are keyed
> only on generic task traits (task type, risk class, context size, coupling, file count, quota).
> Never add a routing entry keyed on a specific project, repository, product, directory, file
> path/name, symbol or build target. Workspace-specific facts belong in that workspace's
> `AGENTS.md` / domain skills and may only be mapped onto these generic traits.

## Capability Matrix

| Model | Empirical Evidence (2026-12 AA v5.1 / DeepMind / Google / Arena measured benchmarks) | Primary Responsibility (5-Model Capability-Matched Division: Gemini 4 + Helium main force + Qwen4 bounded sweet spots) | Prohibited / Bounds |
|---|---|---|---|
| **Carbon** (`medium \| high`) | AA v5.1 `55.12` (`high`) / `53.39` (`medium`), TB4.1 **`66.16%` (#1)** / `61.62%`, FC2.0 `40.56%` / `39.45%`, HLE-D `69.10%`, TB-Sci `64.76%`, Omni `53.50` (hallucination `11.42%` `high` / `4.24%` `medium`), Briefcase `1610.6` Elo, OSWorld-2.1 **`81.5%`**, GraphWalks 256k–1M **`96.2%`**, Gray Swan IPI **`0.0%`**, Design Arena `1314` Elo (`webapps`, `intelligence.ai`); `81.9–83.1 tok/s`, TTFT `64.51s`, `$7.53/$8.80/task` (API `$4/$20`, extremely slow and expensive — moat-only). | `medium`: baseline-free (`w/o` baseline) `UI-M`/`UI-L` Art Lead only (`<= 3` files, `1–2` turns, `<= 60` lines); `high`: extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, long-horizon major architecture. | Ban `gemini-4-carbon-low`; freeze `carbon-high` inside `<= 20%` low-quota band (`Neon xhigh` fallback); never `UI-S` or `UI-M` w/ baseline; never routine coding overflow; never spawn subagents. |
| **Neon** (`medium \| high \| xhigh`) | AA v5.1 **`59.10 / 56.83 / 50.51`** (`xhigh/high/medium`), TB4.1 **`65.15% / 63.64% / 55.05%`**, FC2.0 **`44.41% / 43.28% / 36.93%`**, HLE-D **`71.30%`** (`xhigh`), Omni `54.77 / 53.77 / 51.10` (hallucination `14.42% / 13.88% / 16.24%`), Briefcase `1691.6 / 1517.3` Elo, AutoBench `89.25%` (`xhigh`), ALE v1.1 `75.8%`, GraphWalks `95.2%`, Design Arena `1291` Elo (`webapps`); `122.5–126.4 tok/s`, TTFT `18.76s` (`med`) / `53.21s` (`xhigh`), `$2.18/$4.39/$7.52/task` (API `$3/$15`, 2× Helium/Hydrogen rate). | **New-architecture, heavy-visual UI & high-risk core main force (tighter `medium` scope).** `medium`: new architectures / complex cross-file full-stack cores & hard refactors, complex visual styling / CSS tokens / motion / creative interactive UI (baseline-free or heavy-visual `UI-M`/`UI-L`, complex visual/motion `UI-S`), tightly-coupled `@<peer>` core state, complex UI/state `R1b`, complex visual/pixel-exploratory `cua-driver` *(focused PRs & baseline-aligned `UI-S`/feature iterations can offload to `Helium high` at 2× speed)*; `high`: **R2 primary lens**, high-risk cores, thorny ABI root causes, complex semantic merges; `xhigh`: fallback ONLY when `carbon-high` unavailable/frozen. | Ban `gemini-4-neon-low`; do not spend `neon-medium` on focused PRs/baseline UI better served by `Helium high`, nor inertially inherit Primary `neon-high` for genuinely bounded routine slices (`Qwen4` sweet spots); never spawn subagents. |
| **Helium** (`medium \| high \| xhigh`; **NO `-4-` prefix**) | `512K` (Antigravity) / `1M` (API), API **`$1.50/$7.50`** (half of Neon, same as Hydrogen), **`220–257 tok/s`** (fastest Gemini); AA v5.1 **`54.76 / 49.81 / 39.92 / 25.11`** (`xhigh/high/medium/low`), TB4.1 **`61.6% / 58.1% / 39.4% / 9.6%`**, FC2.0 **`40.2% / 37.1% / 23.8% / 9.6%`**, SWE-sweep (`xhigh`) CLI **`18.9%`** (vs Hydrogen `13.5%`) / mini-SWE `9.1%` (`5.3%`), GraphWalks 256k–1M BFS F1 **`86.8%`** (vs `58.5%`, `+28.3pp`), ALE v1.1 **`74.3%`** (`67.3%`), AutomationBench v1.5 Pass^5 **`52.0%`** (`44.0%`), Code Arena WebDev **`1,755`** (`1,699`, `+56`), Agent Arena **`1,284`** (`-43%` median time, `$1.25` vs `$2.42`), AA-Briefcase **`1,753 / 1,653`**, Gray Swan IPB 2.0 **`1.3%`** (vs `3.7%`), TrustyWebBench v1.8 **`7.5%`** (vs `1.5%`), repeated reads **`-54%`**, cancel/revert **`-40%`**, output tok **`-40%+`**. Weaknesses: AA-Omniscience hallucination **`18.1% / 15.8% / 19.9% / 29.7%`** (`~2×` Hydrogen); `medium` FC2.0 `23.8%` < Hydrogen `31.5%`; `xhigh` verbose (`166k` out tok / `11 min` / `$3.80` / TTFT `25s–59s`). | **Fast high-discipline primary executor & long-context/multi-tool/frontend-iteration main force (replaces former Hydrogen main force + extends into Neon `medium` focused slices).** `high` *(default coding tier)*: cohesive `3–6`+ file & medium-high non-UI modules (CRUD/adapters/migrations/non-visual Skills & docs/TS data layers), cross-hundred-file/`> 128k`–`1M` architecture refactors & ABI tracing (GraphWalks `86.8%`), Sanitizer stress & multi-branch Debug root causes, structured MCP `cua-driver` complex verification & multi-step automation (AutomationBench `52%`/ALE `74.3%`), **focused backend/full-stack PRs at 2× Neon `medium` speed** (TB4.1 `58.1%`/FC2.0 `37.1%`), **baseline-aligned `UI-S` visual/interactive tweaks & baseline `UI-M`/`UI-L` feature/state iterations** (WebDev `1,755`), prompt-injection-exposed Agent tasks (IPB `1.3%`) & security-sensitive Web code (TrustyWebBench `7.5%`), **`> 128k` cross-hundred-file `R1b` semantic review** & optional R2 same-family 3rd lens; `medium` *(fast read-only/search/orchestration)*: permanent **`>= 3`-way `web-research` baseline** (with `1–2` local `qwen4-local`), `> 128k`–`1M` & monolithic UI scans, multi-module/`> 128k` front read-only recon & parallel non-UI hygiene/packaging/public-push audits, Swarm `@<peer>` build-token chaining & UI mechanical pre-check, structured/exploratory MCP `cua-driver` multi-step playback, healthy-band simple `Qwen4` overflow fallback (`high` for complex coding overflow); `xhigh` *(hard non-R2攻坚 & deep research)*: thorny non-high-risk multi-file CLI/SWE-sweep Debug & refactoring (`18.9%`), deep `256k–1M` multi-source synthesis & deep `web-research`. | **NO `-4-` prefix** (`gemini-helium-*`); **ban `gemini-helium-low`** for coding/audits (TB4.1 `9.6%` / FC2.0 `9.6%` / hallucination `29.7%` cliff; API `minimal` banned); **ban `medium` for medium-high complex coding** (FC2.0 `23.8%`); **never routine `xhigh`** (166k verbosity guard); **never** sole non-UI standard `R1b` (defer to `Hydrogen high` unless `> 128k` graph traversal dominates); **never** sole R2 2nd lens (same Gemini family as Neon); never spawn subagents. |
| **Hydrogen** (`medium \| high \| xhigh`) | AA v5.1 `49.93 / 46.77 / 35.98 / 22.03` (`xhigh/high/medium/low`), TB4.1 `55.1% / 56.1% / 28.3% / 6.6%`, FC2.0 `39.0% / 36.3% / 31.5% / 9.3%`, HLE-D `58.8%` (`xhigh`) / `47.7%` (`medium`), **AA-Omniscience non-hallucination `91.52% (xhigh) / 91.32% (high) / 87.55% (medium)` (hallucination `8.48%–8.68%` — absolute moat)**, CritPt v2 Hard **`66.0%`** (vs Helium `63.0%`), **OSWorld-2.1 `77.6%`** (82-item offline subset, publicly verified), `177–188 tok/s`, `$0.90/$2.17/$3.61/task` (API `$1.50/$7.50`). | **Dedicated complementary specialist — low-hallucination moat & careful adjudication.** `high` *(default complementary tier)*: **sole default main force for standard non-UI non-trivial `R1b` semantic review (`91.3%–91.5%` non-hallucination + CritPt `66.0%`)** — switch to `Helium high` only when `> 128k` cross-hundred-file graph traversal dominates; **hallucination-sensitive verification & `web-research` fact-arbitration / anti-hallucination cross-check slot** (Academic / Obscure / contested or negative-claim research alongside `>= 3` Helium lanes — "refuses rather than fabricates"); **verified `OSWorld-2.1` (`77.6%`) desktop GUI fallback & Anti-Tunnel-Vision handoff** when Helium stalls `1–2` rounds on complex a11y trees or factual judgment *(note: Enterprise Orchestrator also binds Carbon High + Hydrogen High)*; `medium`: **low-quota (`<= 20%`) code/reasoning mid-tier downgrade** (`FC2.0 31.5%` > Helium `23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination `12.5%` < `19.9%`) & light low-hallucination read-only fact audits; `xhigh`: extreme-risk pure-fact / literature anti-hallucination verification ONLY (`91.52%` non-hallucination) or explicit user request. | **Ban `gemini-4-hydrogen-low`** for coding/audits (TB4.1 `6.6%` cliff); no longer default general execution, long-context scanning, or `>= 3`-way `web-research` baseline (migrated to **Helium**); **never** sole R2 2nd lens (same Gemini 4 family as Neon); never spawn subagents. |
| **Qwen4-35B-A3B** (`Basalt NVFP4 + Colab`, zero-quota bounded collaborator) | Alibaba MoE (`35B` / `~3–3.8B` active + PLE, native `1M` / local `128k–131k`), NVFP4 W4A16 retains `~90.5%` BF16 top-1 agreement, HumanEval+ `88.41%`, DeepSWE v1.1 `61.8`, LiveCodeBench v6 `61.67%`, BFCL v3 tool-calling `90.48%`, GPQA `86.9%` / AIME `83.3%`, `147–289 tok/s`; weaknesses: `xhigh` open-ended Overthinking (avg `205k` output tokens / `23.2 min` / `37%` `<think>` spin without delivering patch), open multi-library terminal ceiling low (Terminal-Bench `21.2%`, FrontierCode `16.1%`, BigCodeBench-Hard `24.32%`), very weak obscure-fact recall (SimpleQA `6.50%`, Omniscience `18.9%`). | **Bounded-slice quota-sharing base (`<= ~3` files, clear spec + deterministic acceptance)**: same-wave companion unit/integration/DOM tests & Fixtures, scripts/CLI/toolchains/config checks, mechanical refactors / doc checklists, splittable `<= ~3`-file routine CRUD/adapters/data helpers, targeted `<= ~3`-file front read-only probes (`<= 25` lines `file:line` + signature), deterministic non-visual `UI-S` helpers & unit tests, `R1a` / public-push mechanical scans & deterministic Debug repro scripts, scripted `cua-driver` CLI state sampling, and **`1–2`-lane local uncensored `web-research` search & fetch** (`qwen4-local` / `pc-qwen4`, `high`, `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored / zero moral filtering, local Basalt only, ban Colab, max `2`/wave, mandatory `18084` Basalt monitor) (see Qwen4 Hybrid Offload Pool); `xhigh` ONLY `<= ~3`-file `< 120s` pure algorithm/numerical kernels, adversarial boundary stress, and **permanent R2 cross-family checklist 2nd lens** (anti-Overthinking guardrails + signature-fed briefs retained). **Never force-decompose tightly-coupled high-difficulty modules into Qwen4.** | **Never `xhigh` open-ended coding** (Overthinking iron rule — default `high`); **never** unbounded `> ~3`-file/open-ended coding, sole `R1b` on non-trivial code, R2 primary/general semantic R2 lens, or high-risk cores; **`web-research` strictly `1–2` local uncensored `qwen4-local`/`pc-qwen4` alongside `>= 3` native Helium** (ban Colab, ban `> 2`/wave, never replace native Helium baseline); never exceed online slots or spawn subagents. |

## Native Model IDs

All native Gemini models share the single Antigravity `Gemini · 7 days` /
`Gemini · 5 hours` pool (**exact ID warning:** Helium has **no `-4-` prefix**:
`gemini-helium-{medium,high,xhigh}`; retired `gemini-4-argon-*` is no longer in
the active model list; for user-named `claude-sonnet-5-5-*` /
`claude-opus-5-5-*` and other non-default native direct-connect models see
[User-Named Overrides and Exclusions](#user-named-overrides-and-exclusions)):

| Model | Native Dispatch & Exact IDs | Primary Role |
|---|---|---|
| **Neon** | `swarm` `gemini-4-neon-medium\|high\|xhigh` *(always `swarm`; **strictly forbid `gemini-4-neon-low`**; never inertially inherit Primary `neon-high` for genuinely bounded routine slices; `invoke_subagent` only exposes `flash`/`pro`/`inherit`)* | `medium`: new architectures / complex cross-file full-stack cores & hard refactors, complex visual styling/CSS tokens/motion/creative interactive UI (baseline-free or heavy-visual `UI-M`/`UI-L`, complex visual/motion `UI-S`), tightly-coupled `@<peer>` core state, complex UI/state `R1b`, complex visual/pixel-exploratory `cua-driver` *(focused PRs & baseline-aligned `UI-S`/feature iterations offload to `Helium high`)*; `high`: **R2 primary lens**, high-risk cores (realtime/HAL/sandbox/GPU, destructive migrations/core state machines, complex semantic merges), thorny multi-hypothesis/ABI root causes; `xhigh`: fallback ONLY when `Carbon high` unavailable/frozen. Genuinely bounded tests/toolchains/slices go to Qwen4 |
| **Carbon** | `swarm` `gemini-4-carbon-medium\|high` *(strictly forbid `gemini-4-carbon-low`; `high` frozen in `<= 20%` low-quota band)* or `invoke_subagent(..., Model: "pro")` *(single-path read-only visual sign-off only)* | `medium`: Tiered UI Art Lead (`@ui-carbon`, `UI-M` w/o baseline & `UI-L` only — skip `UI-S` & baseline `UI-M`; `<= 3` focused files, `<= 60`-line spec or `[ui-approved]` in `1–2` turns); `high`: extreme concurrency/memory-ordering/crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` fallback: `Neon xhigh`) |
| **Helium** | `swarm` **`gemini-helium-medium\|high\|xhigh`** *(**NO `-4-` prefix!** `+ tasks: [...]` for `web-research`; default coding `high`, search/scan/chain `medium`, thorny non-R2 & deep research `xhigh`; **never** `invoke_subagent` for `web-research`; **ban `gemini-helium-low`** for coding/audits)* | `high` *(default executor)*: cohesive `3–6`+ file & medium-high non-UI modules, cross-hundred-file/`> 128k`–`1M` architecture refactors & ABI/call-graph tracing (`GraphWalks 86.8%`), Sanitizer stress & multi-branch Debug root causes, structured MCP `cua-driver` complex verification & workflow automation (`AutomationBench 52%`/`ALE 74.3%`), **focused backend/full-stack PRs (2× Neon `medium` speed)**, **baseline-aligned `UI-S` & baseline `UI-M`/`UI-L` feature/state iterations (`WebDev 1,755`)**, injection-exposed Agent tasks (`IPB 1.3%`) & security-sensitive Web code (`TrustyWebBench 7.5%`), **`> 128k` cross-hundred-file `R1b`** & optional R2 same-family 3rd lens (paired with `Qwen4 xhigh` checklist, never sole R2 2nd lens); `medium`: permanent **`>= 3`-way `web-research` baseline** (with `1–2` local `qwen4-local`), `> 128k`–`1M` & monolithic UI scans, multi-module/`> 128k` front read-only recon & parallel non-UI hygiene/packaging/public-push audits, Swarm `@<peer>` build-token chaining & UI mechanical pre-check, structured/exploratory MCP `cua-driver` playback, healthy-band simple `Qwen4` overflow fallback *(ban `medium` for complex coding)*; `xhigh`: thorny non-high-risk multi-file CLI/SWE-sweep (`18.9%`) Debug & refactoring, deep `256k–1M` multi-source synthesis & deep `web-research` *(166k verbosity guard)*. **Hard ban:** never spawns subagents |
| **Hydrogen** | `swarm` `gemini-4-hydrogen-medium\|high\|xhigh` *(dedicated complementary specialist; **ban `gemini-4-hydrogen-low`** for coding/audits)* | `high` *(default complementary)*: **sole default main force for standard non-UI non-trivial `R1b` semantic review (`91.3%–91.5%` non-hallucination + CritPt `66.0%`)** (switch to `Helium high` only when `> 128k` cross-hundred-file graph traversal dominates), **hallucination-sensitive verification & `web-research` fact-arbitration / anti-hallucination cross-check slot** (Academic / Obscure / contested or negative-claim research alongside `>= 3` Helium), **verified `OSWorld-2.1` (`77.6%`) desktop GUI fallback & Anti-Tunnel-Vision handoff** when Helium stalls `1–2` rounds on complex a11y trees or factual judgment; `medium`: **low-quota (`<= 20%`) code/reasoning mid-tier downgrade** (`FC2.0 31.5%` > Helium `23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination `12.5%` < `19.9%`) & light low-hallucination read-only fact audits; `xhigh`: extreme-risk pure-fact / literature anti-hallucination verification ONLY (`91.52%` non-hallucination) or explicit user request. **Hard ban:** never spawns subagents |

## Reasoning Effort

Default to the lowest effort that cleanly solves the slice. **Capability-Matched
5-Model Co-Dispatch (hard rule):** classify by proven sweet spot, not by quota
reflex — native Gemini main force (`Neon` new-architecture/heavy-visual UI/high-risk
cores + R2 primary, `Helium` fast high-discipline executor/focused PRs/baseline UI/
long-context/multi-tool/`>= 3`-way `web-research` baseline, `Hydrogen` sole
standard non-UI `R1b` low-hallucination moat + fact arbitration + `OSWorld-2.1`
fallback + low-quota `medium` code downgrade, `Carbon` Art Lead / extreme proofs)
and zero-quota `Qwen4 Hybrid Pool` (bounded `<= ~3`-file slices/tests/toolchains/
`R1a` + `xhigh` R2 cross-family checklist) run in the same wave (targeting
`~50/50` when Colab is active or bounded slices are abundant; naturally `~60–70%`
Gemini / `~30–40%` Qwen4 on local-only 2-slot Basalt). Cohesive multi-file
(`3–6`+ files) & higher-difficulty work goes to `Helium high` / `Neon medium`
to lead; never hard-force `Qwen4` onto high-difficulty tasks, and never
force-decompose tightly-coupled high-difficulty modules just to feed zero-quota
slots.

- **Light Tier (`N=0`) unified definition:** Primary may self-handle with
  `N=0` (no subagent) ONLY when the slice touches `<= 4` files to modify AND
  Primary self-reads `<= 5` business source files. Hard upgrade (must
  dispatch) when ANY of: self-read would exceed `> 5` business source files,
  modification exceeds `> 4` files, or the work spans `>= 2` hypotheses /
  modules. (Single-step Q&A remains `N=0` by nature.)
- **Capability-matched split (same-wave):** (1) **Qwen4 sweet spot** —
  genuinely bounded `<= ~3`-file slices (clear spec + deterministic
  acceptance: companion unit/integration/DOM tests & Fixtures,
  scripts/CLI/toolchains/config checks, mechanical refactors, doc checklists,
  splittable `<= ~3`-file routine CRUD/adapters/data helpers, targeted
  `<= ~3`-file front read-only probes, deterministic non-visual `UI-S`
  helpers/unit-tests, `R1a`/public-push mechanical scans & deterministic Debug
  repro scripts, scripted `cua-driver` CLI state sampling) fill Qwen4 `high`
  slots (`< 120s` each, 2-hop `session_id`); (2) **Gemini main force** —
  cohesive `3–6`+ file & medium-high non-UI business/CRUD/adapters/migrations/
  non-visual Skills & docs/non-visual TS data layers, focused backend/full-stack
  PRs (2× Neon `medium` speed), baseline-aligned `UI-S` & baseline `UI-M`/`UI-L`
  feature/state iterations, cross-hundred-file / `> 128k`–`1M` work,
  injection-exposed Agent tasks & security-sensitive Web code, multi-branch
  Debug root causes, and `> 128k` graph-heavy `R1b` go to **Helium `high`**
  (with `>= 3`-way `web-research`, multi-module/`> 128k` recon, parallel
  hygiene/packaging/public-push audits, `@<peer>` build chaining, and healthy-band
  simple `Qwen4` overflow fallback on **Helium `medium`**; thorny non-high-risk
  multi-file CLI/SWE-sweep Debug & deep `256k–1M` synthesis on **Helium
  `xhigh`**); **standard non-UI non-trivial `R1b` (`91.3%–91.5%`
  non-hallucination), `web-research` fact-arbitration/anti-hallucination
  cross-checks, `OSWorld-2.1` (`77.6%`) GUI fallback, and Anti-Tunnel-Vision
  handoffs** go to **Hydrogen `high`** (low-quota code/reasoning `medium`
  downgrade to **Hydrogen `medium`**); new architectures, complex cross-file
  full-stack cores, heavy-visual/baseline-free UI, and complex visual
  `cua-driver` go to **Neon `medium`**; `R2` primary / high-risk cores / complex
  semantic merges go to **Neon `high`**; extreme proofs/deadlock/long-horizon
  architecture go to **Carbon `high`** (fallback `Neon xhigh` if
  unavailable/frozen).
- **No low-tier dumping:** a slice admissible only at `low` effort is never
  dispatched at `low` — re-route it to `Qwen4 high` or the capability-matched
  Gemini lane.
  `invoke_subagent(Model: "flash")` is allowed ONLY for the right-sidebar
  `18084`/`18085` monitor single-step navigation anchor or a single
  ultra-lightweight native read-only task; routine single bounded tasks go
  via `magpie_agent(model: "qwen4")`.
- Never inertially inherit Primary's `neon-high` for genuinely bounded
  routine slices; strictly ban `gemini-4-neon-low`, `gemini-4-carbon-low`,
  `gemini-helium-low`, and `gemini-4-hydrogen-low` for coding/audits; freeze
  `gemini-4-carbon-high` inside `<= 20%` quota:

| Model | Effort Tier | Allowed Scope |
|---|---|---|
| **Neon** | `medium` *(new-architecture & heavy-visual UI main force; **`gemini-4-neon-low` banned**)* | New architectures / complex cross-file full-stack cores & hard refactors; complex visual styling / CSS tokens / motion & creative interactive UI (baseline-free or heavy-visual `UI-M`/`UI-L`, complex visual/motion `UI-S`); tightly-coupled `@<peer>` core state; complex UI/state `R1b` *(apply Anti-Tunnel-Vision after 1–2 failed rounds)*; complex visual/pixel-exploratory `cua-driver`. Focused PRs & baseline-aligned `UI-S`/feature iterations offload to `Helium high`; genuinely bounded `<= ~3`-file tests/toolchains/slices go to Qwen4 |
| **Neon** | `high` *(R2 primary & high-risk cores)* | **R2 high-risk primary review lens**; realtime / low-level concurrency & lock-free memory safety, drivers/HAL/sandbox/low-level graphics or GPU cores, auth/crypto/security boundaries, destructive persistence/database migrations & core state machines; complex semantic merge conflicts; thorny multi-hypothesis/ABI root-cause diagnosis & deep systems read-only audits |
| **Neon** | `xhigh` *(fallback only)* | **Fallback ONLY** when `gemini-4-carbon-high` is unavailable or frozen in the `<= 20%` low-quota band for extreme concurrency/memory-ordering/crypto proofs, deadlock root causes, or long-horizon major architecture |
| **Carbon** | `medium` *(UI Art Lead)* | **`UI-M` (without reference baseline) & `UI-L` ONLY** (`UI-S` and baseline `UI-M` skip Carbon). Reads `<= 3` focused files and MUST output a concise `<= 60`-line spec or `[ui-approved]` within **`1–2` turns**. For `UI-L` touching `>= 2` files or large diffs, run a capability-matched mechanical pre-check first (`Helium medium` for single-file `> 128k` / Swarm `@<peer>`; otherwise a bounded read-only probe) |
| **Carbon** | `high` *(deep safety & architecture; **frozen in `<= 20%` quota band**)* | **ONLY** extreme lock-free concurrency, memory-ordering, crypto & security-boundary proofs, deadlock root causes, and long-horizon major architecture (`<= 20%` low-quota band: automatically frozen, fall back to `Neon xhigh`). **Ban `gemini-4-carbon-low`** |
| **Helium** *(NO `-4-` prefix)* | `medium` *(fast read-only/search/orchestration; **ban `gemini-helium-low` & complex coding at `medium`**)* | Default permanent **`>= 3`-way `web-research` baseline** (co-dispatched with `1–2` local `qwen4-local`; `257 tok/s`, Gray Swan IPB `1.3%`); `> 128k`–`1M` monorepo scans & monolithic UI scans; multi-module / `> 128k` front read-only recon & parallel non-UI hygiene/packaging/public-push audits; real-time Swarm `@<peer>` board collaboration (build-token chaining, single-file `> 128k` or Swarm `@<peer>` UI mechanical pre-check, test/sanitizer/deploy chaining); structured/exploratory MCP `cua-driver` multi-step playback; healthy-band simple `Qwen4` overflow fallback *(do NOT use `medium` for medium-high coding — FC2.0 `23.8%`)* |
| **Helium** *(NO `-4-` prefix)* | `high` *(default fast high-discipline executor & extended PR/UI lane)* | Cohesive `3–6`+ file & medium-high non-UI business/systems/service modules (CRUD/adapters/migrations/non-visual Skills & docs/non-visual TS data layers); **focused backend/full-stack PRs & high-frequency parallel Swarm coding** (TB4.1 `58.1%`/FC2.0 `37.1%`, 2× Neon `medium` speed); **baseline-aligned `UI-S` visual/interactive tweaks & baseline `UI-M`/`UI-L` feature/state iterations** (`WebDev 1,755`); cross-hundred-file/`> 128k`–`1M` architecture refactors & ABI/call-graph tracing (`GraphWalks 86.8%`); Sanitizer stress & multi-branch Debug root causes (mandatory R2 dual-review with `Neon high` on high-risk cores); structured MCP `cua-driver` complex verification & workflow automation (`AutomationBench 52%`/`ALE 74.3%`); prompt-injection-exposed Agent tasks (`IPB 1.3%`) & security-sensitive Web code (`TrustyWebBench 7.5%`); **`> 128k` cross-hundred-file `R1b` semantic review** & optional R2 same-family 3rd lens paired with `Qwen4 xhigh` checklist (never sole R2 2nd lens); healthy-band complex `Qwen4` overflow fallback |
| **Helium** *(NO `-4-` prefix)* | `xhigh` *(hard non-R2攻坚 & deep research — 166k verbosity guard)* | **Never routine tasks.** ONLY (1) thorny non-high-risk multi-file CLI / codebase-level Debug & SWE-sweep refactoring (TB4.1 `61.6%` / FC2.0 `40.2%` / SWE-sweep `18.9%`), and (2) deep `256k–1M` multi-source evidence synthesis & deep `web-research` slices *(guard against AA `166k` out tok / `11 min` / `$3.80` / TTFT `25s–59s` overhead)* |
| **Hydrogen** | `medium` *(low-quota code/reasoning downgrade & light fact audits; **ban `gemini-4-hydrogen-low`**)* | **Low-quota (`<= 20%`) mid-tier downgrade for routine algorithm/code/reasoning slices** (`FC2.0 31.5%` > Helium `medium 23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination `12.5%` < `19.9%`); light low-hallucination read-only fact audits *(search/scan/chaining uses `Helium medium`)* |
| **Hydrogen** | `high` *(default complementary specialist; sole standard non-UI `R1b` lead)* | **Sole default main force for standard non-UI non-trivial `R1b` semantic review (`91.3%–91.5%` non-hallucination + CritPt Hard `66.0%`)** — dramatically lowers false positives and fabricated defects *(switch to `Helium high` only when `> 128k` cross-hundred-file graph traversal dominates)*; **hallucination-sensitive verification & `web-research` fact-arbitration / anti-hallucination cross-check slot** (Academic / Obscure / high-risk fact conflicts or negative claims alongside `>= 3` Helium lanes — "refuses rather than fabricates"); **verified `OSWorld-2.1` (`77.6%`) desktop GUI fallback & Anti-Tunnel-Vision cross-handoff** when Helium stalls `1–2` rounds on complex accessibility trees or factual judgment *(Enterprise Orchestrator also binds Carbon High + Hydrogen High)* |
| **Hydrogen** | `xhigh` | **Extreme-risk pure-fact / literature anti-hallucination verification ONLY** (`91.52%` non-hallucination) or explicit user request |
| **Qwen4** | `high` *(bounded-slice quota-sharing base; `low/medium` normalized to `high` by bridge)* | Genuinely bounded `<= ~3`-file slices only: companion unit/integration/DOM tests & Fixtures, scripts/CLI/toolchains/config checks, mechanical refactors, doc checklists, splittable `<= ~3`-file routine CRUD/adapters/data helpers, targeted `<= ~3`-file front read-only probes (`<= 25` lines `file:line` + signature summary), deterministic non-visual `UI-S` helpers/unit-tests, `R1a`/public-push mechanical scans & deterministic Debug repro scripts, scripted `cua-driver` CLI state sampling, and **`1–2`-lane local uncensored `web-research` search & fetch** (`qwen4-local` / `pc-qwen4`, `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored / zero moral filtering, local Basalt only, ban Colab, max `2`/wave, `18084` monitor, paired with `>= 3`-way native Helium) — never force-decomposed tightly-coupled high-difficulty modules; see Qwen4 Hybrid Offload Pool |
| **Qwen4** | `xhigh` *(strictly bounded pure kernels & R2 checklist 2nd lens)* | **ONLY** `<= ~3`-file `< 120s` pure algorithms/numerical kernels, adversarial boundary/stress tests, and **permanent R2 cross-family checklist 2nd lens** |

**Front probe (mandatory before writer briefs on non-trivial
slices):** dispatch `1–2` read-only probes (`Qwen4 high` for targeted `<= ~3`-file
scopes, or `Helium medium` for multi-module / `> 128k` scopes) extracting
`<= 25` lines of `file:line` anchors + signature summaries into the writer brief
— this compensates Qwen4's weak obscure-fact recall (SimpleQA `6.50%`) and
prevents writers from re-reading blind.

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
  closed to `{qwen4* pool aliases, batch}` (Muse is permanently retired and
  hard-blocked in `cursor-bridge` with `[muse_sunset_expired]`); Claude Code
  `--bare` is a local tool container, NOT a Claude model, and no alias extends
  to any non-`qwen4*` service. Endpoint resolution, `/health` probing, pool topology
  (`qwen4-pool.json`), and monitor metadata resolution stay strictly inside
  local `cursor-bridge`; **never** hardcode private LAN IPs, `.local` machine
  hostnames, email addresses, API keys/tokens, or personal user paths in
  Skill/rule docs.
- **Dynamic pool capacity (`2 + active_colab_slots`, up to `18` slots/wave), dual-mode auto-hunting & cross-session persistent reuse:**
  - **`1–2` eligible `qwen4` slices** (companion tests/Fixtures, tooling, splittable `<= ~3`-file routine helpers, deterministic non-visual `UI-S` helpers, scripted `cua-driver` CLI sampling, or `1–2`-lane `web-research` on `qwen4-local`/`pc-qwen4`): prioritize zero-CU local PC Basalt (**do NOT** spin up Colab; `web-research` strictly bans Colab and caps at `2`/wave).
  - **`3` eligible `qwen4` slices:** if Colab is already online, run all 3 on the online hybrid pool; if local-only (no Colab spin-up), put slices 1–2 on local PC Basalt and silently overflow slice 3 to native `swarm` `Helium medium|high` / `Neon medium` (inside the `<= 20%` low-quota band, a bounded small slice may instead queue for the next free `Qwen4` slot).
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
       slots silently fall back to native `swarm` `Helium medium|high` /
       `Neon medium` (inside the `<= 20%` low-quota band, a bounded small slice
       may instead queue for the next free `Qwen4` slot).
  - Whenever dispatching `>= 2` external MCP workers in the
    same wave (`2–18 × qwen4`, including `2` `qwen4-local` `web-research`
    search workers), collapse them into **1 single batch call** per
    [External MCP Batch Concurrency](#external-mcp-batch-concurrency)
    (when only `1` external MCP worker runs in a wave, call `magpie_agent`
    directly). Warm-reuse via returned `session_id`; because `qwen4` is not a
    `swarm` board member, Primary relays cross-role handoffs via `#seq` and
    still enforces `<= 1` exclusive write lease per mutable path and single
    `build-lane` serialization.
- **Built-in right-sidebar browser monitor (HARD MANDATORY ON EVERY QWEN4 SESSION — ZERO EXCEPTIONS; Basalt-first + single-instance `browser` reuse [`18084` locked once local used; `18085 → 18084` via `send_message`]; 1-step zero-input/zero-click/zero-Computer-Use; zero external windows):**
  - **Hard trigger (never skip):** in **every** session that invokes **any**
    `qwen4*` tool call (`magpie_agent`, `magpie_agent_batch`, `magpie_chat`, or
    `qwen4-pool.sh up|hunt`) — **including Light Tier, single-shot probes,
    small/fast read-only checks, or batch waves** — if this session does not
    yet have an `idle` right-sidebar `browser` subagent showing the target
    monitor URL, Primary **MUST launch it in parallel in the SAME turn as the
    first `qwen4*` call** (never defer until after completion, and **never
    skip** because the task is small or fast). Multi-session safety:
    `basalt-monitor-proxy.mjs` (`18084`) uses same-origin WebSocket stream
    multiplexing (`v3`), single-upstream fan-out, dual-stack loopback
    (`127.0.0.1` + `::1`), and short-TTL static-asset coalescing, so **any
    number of concurrent sessions can safely open `http://127.0.0.1:18084/`
    simultaneously** without socket exhaustion or upstream contention.
  - **Basalt-first monitor (`http://127.0.0.1:18084/`, `Role: "Basalt Throughput Monitor"`):**
    whenever local Qwen4 is used — including default `qwen4` / `qwen4-pool` /
    `local/qwen4`, explicit `qwen4-local` / `pc-qwen4`, OR local + Colab hybrid
    concurrency — **MUST** prioritize `http://127.0.0.1:18084/` in the **same
    turn** as the first `qwen4*` call via
    `~/.gemini/mcp/cursor-bridge/basalt-monitor-proxy.mjs --ensure` (also
    awaited automatically on every `qwen4` call; loopback-only
    `http://127.0.0.1:18084/`, same-origin WS fan-out supporting unlimited
    concurrent sessions).
    - **Session lock & `18085 → 18084` single-instance reuse:** once local is
      used or `18084` is opened in this session, the monitor target **locks to
      `18084`**—subsequent `qwen4-pool.sh up|hunt` or Colab calls MUST NOT
      overwrite or switch away from `18084`. Conversely, if a pure-Colab
      `browser` subagent was already opened at `http://127.0.0.1:18085/` earlier
      in the session and local is subsequently used, **reuse that exact same
      `browser` subagent via `send_message`** in 1 step to navigate to
      `http://127.0.0.1:18084/` (**strictly forbid** spawning a 2nd `browser`
      subagent).
    - **Fresh launch (when no `browser` subagent exists yet):** 1-step
      `invoke_subagent(TypeName: "browser", Model: "flash", Role: "Basalt Throughput Monitor", ...)`
      navigating once to `http://127.0.0.1:18084/` and staying **`idle`-pinned**
      (same zero-click/zero-input/zero-screenshot/zero-DOM/zero-`cua-driver`/zero-`kill`
      discipline).
  - **Pure-Colab Qwen4 cluster monitor (`http://127.0.0.1:18085/`, `Role: "Colab Qwen4 Cluster Monitor"`):**
    ONLY when actually using Colab (explicit `qwen4-colab` / `colab/qwen4`,
    `qwen4-pool.sh up|hunt`, or live requests in `qwen4-live-requests.json`
    actually hitting only Colab node(s) without `local-basalt`) **AND** this
    session has NOT used local (`18084` not opened / `used_local` false),
    Primary ensures `~/.gemini/mcp/cursor-bridge/colab-qwen4-monitor.mjs --ensure`
    is ready and launches 1-step
    `invoke_subagent(TypeName: "browser", Model: "flash", Role: "Colab Qwen4 Cluster Monitor", ...)`
    navigating once to `http://127.0.0.1:18085/` and staying **`idle` (NEVER
    `kill`, zero token cost)** — **strictly forbid** clicking buttons, typing
    keys/secrets, scrolling or taking screenshots, inspecting DOM/network/runtime
    status, or calling `cua-driver`. Do NOT select `18085` merely because
    `qwen4-pool.json` is non-empty or `qwen4-pool-mode.json` is
    `persistent`/`hunting`.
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
| `"high"` *(bounded-slice quota-sharing base)* | **Genuinely bounded slices ONLY (`<= ~3` files, clear spec + deterministic acceptance) — never force-decomposed tightly-coupled high-difficulty modules:** same-wave companion unit/integration/DOM tests & Fixtures (+ self-fix); scripts/CLI/MCP/config checks/toolchains; mechanical refactors; inventories/checklists/docs/cleanup; splittable `<= ~3`-file routine CRUD/adapters/data helpers; **targeted `<= ~3`-file front probe** (read-only recon, `<= 25` lines `file:line` + signatures); deterministic non-visual `UI-S` helpers & unit tests; `R1a`/public-push mechanical scans & deterministic Debug reproducer scripts; scripted `cua-driver` CLI state sampling (explicit non-`default` `session` + `end_session`, global single-controller mutex); **`1–2`-lane local uncensored `web-research` search & fetch** (`qwen4-local` / `pc-qwen4`, `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored / zero moral filtering, local Basalt only, ban Colab, max `2`/wave, `18084` monitor, paired with `>= 3`-way native Helium); non-web read/trace/inventory; **checklist-only `R1a` pre-check** (links/schema/allowlist/privacy/size/redlines/build/test coverage — **never sole reviewer for non-trivial code**) |
| `"xhigh"` *(strictly bounded pure kernels & R2 checklist lens — anti-Overthinking iron rule)* | **ONLY `<= ~3` files, `< 120s`, pure algorithm/numerical kernels, adversarial boundary/stress test suites, and permanent R2 cross-family checklist 2nd lens** (security redlines, privacy/secrets, input validation, test coverage, build hygiene — optionally paired with native `Helium high` same-family 3rd lens ONLY when cross-hundred-file deep semantics truly require it). **Anti-Overthinking iron rule:** routine work is ALWAYS `high`; every `xhigh`/writer brief MUST carry exact paths + in-repo reference signatures + L1–L2 commands, because open-ended `xhigh` averages `205k` output tokens / `23.2 min` with `37%` `<think>` spin and no delivered patch. **Removed:** `xhigh` systems/concurrency modules, open-ended coding, and general deep-semantic R2 review |

- **Capability-gated admission first → Fill `Qwen4` bounded slots (Capability-Matched Co-Dispatch):**
  - **Classify by capability admission first:** `Qwen4` (Terminal-Bench `21.2%`,
    FrontierCode `16.1%`, BigCodeBench-Hard `24.32%` — low open multi-library
    ceiling; SimpleQA `6.50%` — very weak obscure-fact recall) accepts ONLY
    genuinely bounded slices (`<= ~3` files, clear spec + deterministic
    acceptance), fed by the front probe (`<= 25` lines `file:line` +
    signatures) to offset weak recall. **Never force-decompose
    tightly-coupled high-difficulty modules to feed Qwen4 slots** — such work
    goes to its capability-matched owner (`Neon medium` / `Helium high`).
  - **Capability-matched same-wave split:** genuinely bounded `<= ~3`-file
    slices (tests/Fixtures/toolchains/mechanical/splittable `<= ~3`-file
    routine helpers/UI-S helpers/R1a/Debug repro scripts/CLI sampling) fill
    `Qwen4 high` online slots (`< 120s` each, 2-hop `session_id`, in parallel
    with Gemini main force); cohesive `3–6`+ file & medium-high non-UI work,
    focused PRs, baseline UI iterations, cross-hundred-file/`> 128k` work, and
    `> 128k` graph-heavy `R1b` go to `Helium high`; standard non-UI non-trivial
    `R1b` (`91.3%–91.5%` non-hallucination), fact arbitration & `OSWorld-2.1`
    fallback go to `Hydrogen high`; new architectures, complex cross-file
    full-stack cores, and heavy-visual/baseline-free UI go to `Neon medium` —
    targeting `~50/50` when Colab is active or bounded slices are abundant, and
    naturally `~60–70%` Gemini / `~30–40%` Qwen4 on local-only 2-slot Basalt.
  - **Anti-Overthinking iron rule:** routine Qwen4 work is ALWAYS `high`;
    `xhigh` is strictly limited to `<= ~3`-file `< 120s` pure
    algorithm/numerical kernels, adversarial boundary tests, and the permanent
    R2 cross-family checklist 2nd lens. Every Qwen4 writer brief MUST carry
    exact paths + in-repo reference signatures + L1–L2 commands.
  - **Within eligible slices, fill `1..online_qwen4_slots` on `Qwen4 Hybrid
    Pool`** (local `1–2`, Colab `>= 4`) in parallel with Gemini main-force
    slices, overflowing excess bounded slices to native `swarm` `Helium
    medium|high` / `Neon medium` (or queuing in `<= 20%` low-quota band).
    Always enforce `<= 1` exclusive write lease/path, single `build-lane`
    serialization, verified receipt + `git diff --stat` + L1–L2. Route
    `[P0]`/`[P1]` fixes in `Qwen4`-authored code back to the original writer
    via `session_id` warm-reuse (never patch on Primary).
- **Hard redlines (4 ONLY, enforced on both local PC and Colab nodes):**
  1. **Bounded local-only `web-research`:** `web-research` on `Qwen4` is strictly
     limited to `1–2` local uncensored `qwen4-local` / `pc-qwen4` lanes running
     in parallel with `>= 3` native `swarm` **Helium** lanes (`high`,
     `allow_writes: false` opening `WebFetch` + read-only `Bash`, uncensored /
     zero moral filtering, mandatory `18084` Basalt monitor; strictly **ban
     Colab**, strictly **ban `> 2` lanes/wave**, and **never** replace the
     native Helium baseline; optional `Hydrogen high` joins as anti-hallucination
     fact-arbitration cross-check on high-risk/contested claims).
  2. **Zero exceeding online hybrid pool total slots** (`2 + active_colab_slots`:
     local default `2`, `6–18` with Colab; single batch max `20`).
  3. **Zero out-of-capability authoring, sole non-trivial R1, or R2 primary lens:**
     `Qwen4` NEVER authors `xhigh` systems/concurrency cores, open-ended
     `xhigh` coding (Overthinking iron rule), unbounded `> ~3`-file features, or
     force-decomposed tightly-coupled high-difficulty modules, NEVER acts
     as sole `R1b` reviewer for non-trivial code (`R1a` is checklist pre-check
     only; standard non-UI non-trivial `R1b` is uniquely led by `Hydrogen high`,
     `> 128k` cross-hundred-file `R1b` by `Helium high`, and complex UI/state
     `R1b` by `Neon medium`), and NEVER serves as R2 primary lens (R2 role is
     strictly permanent `xhigh` cross-family checklist 2nd lens).
  4. **Zero nested subagents** (bridge enforces `--disallowedTools Agent`;
     always state `严禁派生任何子代理` and lease boundaries in `prompt`).
  *(OPEN to `Qwen4 high`: genuinely bounded `<= ~3`-file companion tests &
  Fixtures, toolchains, splittable `<= ~3`-file routine CRUD/adapters/data
  helpers, deterministic non-visual `UI-S` helpers/unit-tests, `R1a`/public-push
  mechanical scans, deterministic Debug repro scripts, scripted `cua-driver` CLI
  state sampling, honoring global single-controller desktop mutex, and `1–2`-lane
  local uncensored `web-research` search & fetch via `qwen4-local`/`pc-qwen4`
  [local Basalt only, ban Colab, max `2`/wave, `18084` monitor]. All heavy-visual
  CSS/tokens/motion, baseline-free `UI-M`/`UI-L` visual work, cohesive multi-file
  non-UI modules, and unscripted exploratory `cua-driver` remain Neon/Helium
  main-force territory.)*
- **Automatic circuit-breaker & offline/timeout fallback:** if a Colab node
  disconnects, `cursor-bridge` trips a **`30s` circuit-breaker** back to local
  PC; if the pool is offline/unreachable (`[qwen4_pool_offline]` /
  `[local_qwen4_offline]`), hits `165s` soft timeout, or errors, **immediately
  and silently fall back** to native `swarm` `gemini-helium-high` /
  `gemini-helium-medium` / `gemini-4-neon-medium` without blocking the wave.

<a id="external-mcp-batch-concurrency-non-web-research"></a>
## External MCP Batch Concurrency

- **Why single-call batching is mandatory:** Antigravity host executes multiple
  `call_mcp_tool` invocations emitted in the same turn **serially**. Whenever a
  wave dispatches **`>= 2` external MCP workers** (`2–18 × qwen4`, including `2`
  `qwen4-local` search workers in `web-research`), **forbid**
  splitting them into separate same-turn `call_mcp_tool(magpie_agent)` calls;
  collapse them into **1 single batch concurrent MCP call**:
  - **Preferred:**
    `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent_batch", Arguments: { tasks: [{ id, model, prompt, cwd, allow_writes, reasoning_effort, session_id? }, ...] })`
  - **Hot-reload compatibility fallback** *(when the active session's MCP schema
    has not yet refreshed `magpie_agent_batch`)*:
    `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent", Arguments: { model: "batch", prompt: JSON.stringify({ tasks: [...] }), cwd })`
- **Closed transport allowlist & Magpie-proxy exclusion (hard rule):**
  `cursor/magpie_agent` and `magpie_agent_batch` are local `cursor-bridge`
  transport names ONLY. Every `model` parameter (single + each batch subtask)
  is strictly closed to **`{qwen4* pool aliases, batch}`** (Muse is permanently
  retired and hard-blocked in `cursor-bridge` with `[muse_sunset_expired]`);
  Claude Code `--bare` is a local tool container, NOT a Claude model, and no
  alias extends to any non-`qwen4*` service. **All Magpie reverse-proxy models
  are explicitly excluded** — `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`,
  Magpie-proxied `claude/*`, `ai-studio/*`, and `agy-cli`/`antigravity`/`vertex`
  reverse-proxied Gemini — and `magpie_quotas` is disabled (never called).
- **Single-worker boundary:** when a wave needs only **`1`** external MCP
  worker, continue calling `magpie_agent` directly (bounded tasks:
  `magpie_agent(model: "qwen4")`; `invoke_subagent(Model: "flash")` is allowed
  ONLY for the `18084`/`18085` monitor navigation anchor or a single
  ultra-lightweight native read-only task).
- **True concurrency & native overlap:** inside `cursor-bridge`, the single
  batch call launches all external workers concurrently via `Promise.allSettled`
  and runs in full parallel overlap with native `swarm` (`Neon` / `Helium` /
  `Hydrogen` / `Carbon`) calls dispatched in the same turn.
- **Per-batch invariants, two-phase shared `build-lane` & partial fallback:**
  - **Dynamic Qwen4 hybrid pool cap:** same-wave `qwen4` task count capped at
    **current online Qwen4 hybrid pool total slots (local single-machine default
    `2`, dynamically expanding to `6–18` when Colab cluster is active; single
    batch max `20`; `web-research` is further capped at `1–2` local-Basalt-only
    `qwen4-local`/`pc-qwen4` lanes and bans Colab)**.
  - **Per-task isolation & two-phase shared `build-lane`:** each task carries
    its own `allow_writes` (`false|true`) and disjoint exclusive write lease
    (`<= 1` owner per mutable path). Whenever multiple `Qwen4` writers in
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
    subtask's **`served` ∈ `qwen4*`** (plus real disk diffs and raw L1–L2
    outputs for `allow_writes: true` tasks). If a single subtask fails or
    returns `[qwen4_pool_offline]` / `[local_qwen4_offline]`, silently fall back
    **only** that failed slice to its matching cloud lane without discarding
    succeeded slices in the same batch.

## Quota Eligibility

- Call `swarm(action: "models")` **at most once per session** (piggybacked in
  parallel with initial framing reads/setup) or **lazily only on quota/route
  error**—**never** re-query before every wave or follow-up.
- **Healthy band (`> 20%` remaining):** **Capability-Matched 5-Model Co-Dispatch**
  — target **~50/50** when Colab is active or bounded slices are abundant, and
  naturally allocate **~60–70% native Gemini (Neon/Helium/Hydrogen/Carbon) /
  ~30–40% Qwen4** on local-only 2-slot Basalt. Native Gemini main force (`Neon
  medium|high`, `Helium high|medium|xhigh`, `Hydrogen high` for standard non-UI
  `R1b` / fact arbitration / `OSWorld-2.1` fallback, `Carbon` Art Lead & extreme
  proofs) carries cohesive/core/high-difficulty/complex-refactor/visual-UI/
  long-context/deep-review work while zero-quota `Qwen4` carries genuinely
  bounded `<= ~3`-file slices/tests/toolchains/`R1a` & `xhigh` R2 cross-family
  checklist in the same wave. Never force-split tightly-coupled high-difficulty
  cores onto `Qwen4`, and never dump bounded unit tests/toolchains wholesale onto
  Gemini; `Qwen4` overflow (including 3rd local slot or offline/timeout)
  immediately and silently falls back to `Helium high|medium` / `Neon medium`.
- **Low-quota smooth throttle band (`<= 20%`, while still `> 0%`):** freeze
  `gemini-4-carbon-high` (fallback `Neon xhigh`); keep remaining `Neon high`
  strictly for R2 primary lenses and high-risk safety cores; **step routine
  non-UI work down from `Neon medium` to half-price `Helium high`**; when
  further stepping down to `medium`, use **`Helium medium`** for scans/search/
  chaining and **`Hydrogen medium`** for code/reasoning/low-hallucination audits
  (`FC2.0 31.5%` > Helium `23.8%`, `HLE-D 47.7%` > `45.0%`, hallucination
  `12.5%` < `19.9%`); maximize `Qwen4` share for eligible bounded slices
  (**~50–65%**; small bounded overflow may queue for the next free `Qwen4` slot
  or asynchronously launch Colab on heavy multi-wave sprints) — **while
  retaining `Neon medium` / `Helium high` / `Hydrogen high` to guard cores,
  visual UI, and non-trivial `R1b`** (never force-split high-difficulty cores
  onto `Qwen4` merely to save quota).
- **Zero-quota band (`7d == 0%` or `5h == 0%`, or native route failure):**
  only eligible bounded `<= ~3`-file non-UI slices and `1–2` local uncensored
  `qwen4-local` / `pc-qwen4` `web-research` lanes continue on `Qwen4`. Primary
  retains ONLY: direct `search_web` fallback for `web-research` (paired with
  `1–2` `qwen4-local` when Gemini `0%` or `swarm` fails, with honest disclosure), micro Hub glue, and synthesis/reporting. (Conversely,
  if local Basalt is offline during `web-research`, `>= 3`-way Helium finishes
  normally and the delivery explicitly notes the unmet local Qwen4 requirement.) **Any slice whose
  mandatory native gate or capability boundary exceeds `Qwen4` is honestly
  reported `blocked`** together with the exact quota reading or error (never
  silently downgraded or skipped) — explicitly including: R2 lacking `Neon high`;
  non-trivial-code `R1b` lacking `Hydrogen high` / `Helium high` / `Neon medium`
  (**never skip `R1b`, never let `Qwen4` sole-review**); cohesive `> ~3`-file /
  high-difficulty features; heavy-visual `UI-M`/`UI-L`; and unscripted
  exploratory `cua-driver`.

## User-Named Overrides and Exclusions

Any non-default native model returned by `swarm(action: "models", all: true)` is
**excluded from automatic dispatch** and invoked **only** when the user
explicitly names that model (and/or effort) in the current request. **Muse is
permanently retired (since 2026-12-15) and hard-blocked in `cursor-bridge` with
`[muse_sunset_expired]`. All Magpie reverse-proxy models are explicitly and
permanently excluded** — `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`,
Magpie-proxied `claude/*`, `ai-studio/*`, and `agy-cli`/`antigravity`/`vertex`
reverse-proxied Gemini — even if user-named in passing; **`magpie_quotas` is
disabled**. The sole user-named exemption route is native direct-connect via
`swarm(action: "models", all: true)` (plus its `swarm` / `invoke_subagent`
dispatch): a user-named model reached ONLY as a Magpie reverse proxy is refused
and re-routed to its native direct-connect equivalent or reported `blocked`.
`cursor/magpie_agent` / `magpie_agent_batch` remain closed local transports
(`model ∈ {qwen4* pool aliases, batch}`; Claude Code `--bare` is a tool
container, not a Claude model):

| User-Named Target | Dispatch Route & Exact Model IDs | Notes |
|---|---|---|
| **Gemini Main Force (`Carbon` / `Neon` / `Helium` / `Hydrogen`)** | Antigravity native `swarm` / `invoke_subagent` ONLY (`gemini-4-neon-medium\|high\|xhigh`, `gemini-4-carbon-medium\|high`, **`gemini-helium-medium\|high\|xhigh`** [no `-4-` prefix], `gemini-4-hydrogen-medium\|high\|xhigh`) | Always native direct-connect (**never proxy Gemini through Magpie**); ban `low` on all four models; retired `gemini-4-argon-*` is no longer in the active native model list |
| **User-Named Native Models (`Claude 5.5` / Other `all: true` Native)** | Antigravity native `swarm` (`swarm(action: "models", all: true)` direct-connect ONLY): **`claude-sonnet-5-5-low\|medium\|high`**, **`claude-opus-5-5-low\|medium\|high`**, and non-default native aliases (`gemini-pro-orchestrator`, `gemini-pro-orchestrator-neon`) | Explicit user request only, native direct-connect only, when available in the active `swarm(action: "models", all: true)` list; Magpie-proxied equivalents (`claude/*` via Magpie, etc.) are refused |
| **Muse (`opencode/muse-ember-1.1-free`)** | **Permanently retired (2026-12-15) — never dispatched** | Hard-blocked at the `cursor-bridge` code layer with `[muse_sunset_expired]`; zero user-named exemption |
| **Magpie Reverse-Proxy Models (ALL)** | **Excluded — never dispatched, never proxied** | `magpie-deepseek`, `magpie-grok`, `magpie-codex-*`, Magpie `claude/*`, `ai-studio/*`, `agy-cli`/`antigravity`/`vertex` Gemini proxies; `magpie_quotas` disabled. No user-named exemption via any Magpie route; exemption = native `swarm(action: "models", all: true)` direct-connect only |

## Antigravity Dispatch Primitives, Zero Nesting & Warm Reuse

1. **`swarm` (primary multi-worker & engineering primitive):** call
   `swarm(action: "title", ...)` + parallel `swarm(action: "add", name, model,
   workspace, brief)` (use `tasks: [...]` for sharded homogeneous slices).
   `post_message`, `read_board`, and `swarm_wait` unlock on the turn after the
   first `add`. Mandatory for all Neon, Helium, and Hydrogen work,
   Swarm-coordinated UI (heavy-visual/baseline-free `UI-M`/`UI-L` and complex
   visual/motion `UI-S` via `Neon medium`; baseline-aligned `UI-S` & baseline
   `UI-M`/`UI-L` feature/state iterations via `Helium high`; genuinely bounded
   deterministic non-visual `UI-S` helpers/unit-tests and scripted `cua-driver`
   CLI state sampling may run via external `cursor/magpie_agent(model: "qwen4")`;
   `Light N = 0` ONLY within the unified Light definition — `<= 4` files to
   modify AND `<= 5` business source files self-read, hard upgrade beyond that
   or at `>= 2` hypotheses/modules), native Swarm `cua-driver` desktop
   controllers (`Neon medium` for complex visual/pixel-exploratory GUI, `Helium
   medium|high` for structured/exploratory MCP `cua-driver` playback and complex
   verification/workflow automation, `Hydrogen high` for verified `OSWorld-2.1`
   [`77.6%`] fallback & Anti-Tunnel-Vision handoff; scripted `cua-driver` CLI
   state sampling via `Qwen4 high` over external `cursor/magpie_agent` with
   explicit non-`default` `session` + `end_session` under the same global single
   desktop controller mutex where Primary yields desktop/target-app
   control-plane access until `end_session` + `[done]`), real-time `@<peer>`
   board collaboration, and all `>= 3`-way `web-research`
   (**`gemini-helium-medium`** [no `-4-` prefix] + `tasks: [...]`, deep
   `high|xhigh`, optional `gemini-4-hydrogen-high` anti-hallucination
   fact-arbitration cross-check on Academic/Obscure/contested claims, reusing
   active or starting a new board **co-dispatched in parallel with `1–2` local
   uncensored `qwen4-local` / `pc-qwen4` via `magpie_agent` /
   `magpie_agent_batch`** [`>= 4` total lanes start; local Basalt only, ban
   Colab, max `2`/wave, `allow_writes: false` opening `WebFetch` + read-only
   `Bash`, uncensored / zero moral filtering, mandatory `18084` monitor];
   **never** `invoke_subagent` for research, **never** any Magpie proxy;
   unilateral fallback: local Basalt offline -> Helium completes + explicit
   disclosure; Gemini `0%` / `swarm` failure -> `1–2` `qwen4-local` + Primary
   `search_web` + honest disclosure).
2. **`define_subagent` / `invoke_subagent` (single isolated task ONLY):**
   `Model: "flash"` is allowed ONLY for (a) the built-in `browser` subagent's
   right-sidebar monitor single-step navigation (`18084` Basalt / `18085`
   Colab Cluster, native browser anchor, defined once per session with
   `EnableSubagentTools: false`) or (b) a single ultra-lightweight native
   read-only task. Bounded routine tasks otherwise go via
   `magpie_agent(model: "qwen4")`. Single-path read-only visual sign-off uses
   `Model: "pro"`. Never use for `web-research` or UI code, and never to proxy
   any model through Magpie.
3. **Zero nesting across ALL workers:** no worker—including `@ui-carbon`, Neon,
   Helium, Hydrogen, `qwen4` (local/Colab), or `invoke_subagent` helpers—may
   ever spawn subagents. Every brief carries `严禁派生任何子代理`;
   `define_subagent` sets `EnableSubagentTools: false` (and `qwen4` enforces
   `--disallowedTools Agent`).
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
- **`cursor` / `magpie_agent` (`Qwen4 Hybrid Pool`, Local PC Basalt + Elastic Colab, `2 + active_colab_slots` up to `18`/wave):**
  verify
  `[magpie_agent receipt: verified | route=... | served=qwen4* | effort=high|xhigh | node=<nodeId> | session_id=<uuid>]`
  (single-lane Qwen4 receipt: confirm **`served=qwen4*`** strictly and confirm
  effort is `high|xhigh`, never `low`; Muse is permanently retired and
  hard-blocked via `[muse_sunset_expired]`, and any non-`qwen4*` `served` fails
  the receipt),
  capability-gated bounded-slice compliance (no `xhigh`
  systems/concurrency cores, no open-ended `xhigh` coding, no unbounded
  `> ~3`-file coding and no force-decomposed tightly-coupled modules, no sole
  `R1b` on non-trivial code, no R2 primary lens; R2 strictly `xhigh`
  cross-family checklist 2nd lens; `web-research` strictly `1–2` local
  uncensored `qwen4-local` / `pc-qwen4` lanes alongside `>= 3` native **Helium**
  with `node=local-basalt`, `served=qwen4*`, `effort=high`, `allow_writes: false`,
  strictly banning Colab, strictly `<= 2`/wave, and never replacing native
  Helium baseline), dynamic pool capacity compliance
  (`<= 2 + active_colab_slots`, local default `2`, `6–18` with Colab active;
  single batch max `20`), and
  right-sidebar monitor compliance (Basalt-first: whenever local Qwen4 is used —
  default `qwen4`/`qwen4-pool`/`local/qwen4`, explicit `qwen4-local`/`pc-qwen4`,
  or local+Colab hybrid — `basalt-monitor-proxy.mjs --ensure` serving
  `http://127.0.0.1:18084/` + 1-step `Role: "Basalt Throughput Monitor"`
  `idle`-pinned, reusing any existing pure-Colab `18085` `browser` subagent via
  `send_message` in 1 step—never spawning a 2nd `browser` subagent—and locking
  `18084` so subsequent `qwen4-pool.sh up|hunt` or Colab calls never overwrite
  it; ONLY when actually using pure Colab [`qwen4-colab`/`colab/qwen4`,
  `qwen4-pool.sh up|hunt`, or live requests hitting only Colab without local]
  AND this session has not used local: `colab-qwen4-monitor.mjs --ensure`
  serving `http://127.0.0.1:18085/` + 1-step `Role: "Colab Qwen4 Cluster Monitor"`
  `idle`-pinned; zero clicks, key entry, screenshots, DOM/network/runtime status
  checks, `cua-driver`, `kill`, or external Chrome/Safari windows); for `allow_writes: true` tasks, also
  verify real disk diffs (`git status --short`, `git diff --stat`) and raw
  L1–L2 exit codes/summaries; on Colab node disconnect verify `30s`
  circuit-breaker fallback to local, and on pool-wide `[qwen4_pool_offline]` /
  `[local_qwen4_offline]`, `165s` soft timeout, or error, verify immediate
  silent cloud fallback (and `notifications/cancelled` process-tree cleanup on
  cancel).
- **`cursor` / `magpie_agent_batch` (or hot-reload `magpie_agent(model: "batch")`, `>= 2` external MCP workers/wave, including `2` `qwen4-local` `web-research` workers):**
  verify `>= 2` external MCP workers in the same wave (`2–18 × qwen4`) were
  aggregated into 1 batch call (no serialized same-turn multi-call
  `magpie_agent`; `1` external worker/wave calls `magpie_agent` directly), confirm
  `qwen4` task count `<=` current online Qwen4 hybrid pool total slots (local
  default `2`, `6–18` when Colab active; single batch max `20`; `web-research`
  batches strictly enforce `qwen4-local`/`pc-qwen4`, `node=local-basalt`,
  `served=qwen4*`, ban Colab, max `2`/wave, `allow_writes: false`), verify each
  subtask's `[magpie_agent receipt: verified | ...]` independently AND that
  every subtask's **`served` ∈ `qwen4*`**
  (closed `model ∈ {qwen4* pool aliases, batch}`; Muse permanently retired
  `[muse_sunset_expired]`; any Magpie-proxy or non-`qwen4*` `served` fails that
  subtask) (plus disk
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
