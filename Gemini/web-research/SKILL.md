---
name: web-research
description: >-
  Antigravity-only web-research (ignore .agents/skills/web-research and
  .claude/skills/web-research). Multi-source web research requiring >= 3
  parallel Antigravity native swarm Gemini Helium workers
  (`gemini-helium-medium|high|xhigh`, NO `-4-` prefix, `tasks: [...]`; never
  `invoke_subagent`) plus 1–2 parallel local uncensored `qwen4-local` /
  `pc-qwen4` search workers via cursor-bridge MCP (`node=local-basalt`,
  no Colab, <= 2 concurrent, uncensored/no moral filtering), with optional
  `gemini-4-hydrogen-high` anti-hallucination fact-arbitration/cross-check
  slot for Academic/Obscure/high-risk disputes or negative conclusions, and
  lead-agent synthesis with verified live URLs and papers (fetch before cite).
  Auto-apply for technical docs, APIs, papers, product compare, market pricing,
  policy tables, obscure-entity/media hunts, or @web-research / 调研 /
  look up sources. Consult official Anthropic docs for Anthropic/Claude
  questions.
---

# Web Research（Antigravity 版 — Swarm Helium ≥ 3 路 + 本地无审查千问 1–2 路 + 按需 Hydrogen 反幻觉仲裁）

> **独立 harness 版本**：仅限 Antigravity（`~/.gemini/config/plugins/cursor-skills/skills/web-research/`），忽略工作区 `.agents/skills/web-research/` 与 `.claude/skills/web-research/`。

目标：**准、全、可复核**——结论可跟、依据可点开、论文/链接须经抓取确认。**错误正例差过「未找到」，严禁编造 URL / DOI / 文献。** 范围：技术文档、API、学术论文、产品/政策/行情对比与冷门实体溯源。

## 双通道并行检索与反幻觉仲裁（Helium ≥ 3 路 + 本地无审查千问 1–2 路 [+ Hydrogen 仲裁位]）

任何深度（含 Standard 与单事实查询）均**强制同轮并行**派发以下两通道（至少 `3 + 1 = 4` 路起步），不得以任务简单或主代理自查为由省略：

1. **原生 Swarm Helium 基线（≥ 3 路，切换默认主力）**：
   - 若当前会话尚无活动 swarm，先调 `swarm(action: "title", title: "...")`，并向用户展示 `open_board` 链接；若已有活动 swarm，直接复用当前看板。
   - 同一回合通过 `tasks` 分片派发 **至少 3 路**独立 `research-1..k` worker（默认 **`gemini-helium-medium`**，**显式无 `-4-` 前缀！** `257 tok/s` + GraphWalks 256k–1M `86.8%` vs Hydrogen `58.5%` + Gray Swan 抗网页提示注入 `1.3%` vs Hydrogen `3.7%`；深挖/复杂溯源可选 `gemini-helium-high|xhigh`；**禁 `gemini-helium-low`**；Deep 按需扩至 5–10+ 路；**禁 `invoke_subagent` / `define_subagent` 派搜索工人、禁 Magpie 反代**）：
     ```text
     swarm(action: "add", name: "research", model: "gemini-helium-medium",
           workspace: "inherit", tasks: ["<角度1>", "<角度2>", "<角度3>", ...],
           brief: "<共享目标、实体/版本/日期锚点、只读核验纪律与返回格式>")
     ```
     异构角度可同轮并行多次 `swarm(action: "add", ...)`；**先全部派发再等待**，严禁串行凑数。
2. **本地无审查版千问搜索工人（强制 1–2 路，规则一字不松）**：
   - 在同一回合与 Helium 并行，通过本地 `cursor-bridge` MCP 派发 **至少 1 路、至多 2 路**本地 PC Basalt 无审查版 `Qwen4-35B-A3B`（**强制传 `model: "qwen4-local"` 或 `"pc-qwen4"`，严禁走 Colab、单波严禁超过 2 路**；本地需更多角度时按 2 路 × 多波次扩轮，拆片建议见 [reference.md](reference.md#swarm-sharding--cross-check-patterns)）：
     - **1 路本地千问**：直调 `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent", Arguments: { model: "qwen4-local", allow_writes: false, reasoning_effort: "high", cwd, prompt })`
     - **2 路本地千问**：必须合入 **1 次** `call_mcp_tool(ServerName: "cursor", ToolName: "magpie_agent_batch", Arguments: { tasks: [{ id: "qwen-research-1", model: "qwen4-local", allow_writes: false, reasoning_effort: "high", prompt }, { id: "qwen-research-2", model: "qwen4-local", allow_writes: false, reasoning_effort: "high", prompt }], cwd })`（热重载降级入口：`magpie_agent(model: "batch", ...)`）。
   - **强制拉起右侧栏 Basalt 监控页（零例外）**：凡本会话尚未打开 `http://127.0.0.1:18084/`，必须在首次调用 `qwen4-local` 的同一回合并行用 `invoke_subagent(TypeName: "browser", Model: "flash", Role: "Basalt Throughput Monitor")` 1 步打开 `http://127.0.0.1:18084/`（若本会话曾因纯 Colab 打开 `18085`，用 `send_message` 复用同一 `browser` 切到 `18084`），保持 `idle` 禁 `kill`、零点击/零截图/禁外部浏览器。
3. **Hydrogen 反幻觉事实仲裁 / 专项交叉核验位（特定高风险场景默认触发，常规 Standard 跳过，不替代前两通道）**：
   - 因 Helium 全档位幻觉率约为 Hydrogen 的 2 倍（`15.8%–19.9%` vs Hydrogen `8.5%–8.7%`），**常规 Standard 检索**保持 `Helium ≥ 3 + qwen4-local 1–2` 靠 `Verify Before Cite`（直抓 URL 核验）抵消幻觉并维持极速；但在以下三类场景中，**默认触发**独立派发只读 **`gemini-4-hydrogen-high`**（AA-Omniscience 非幻觉率 **`91.3%–91.5%`** + CritPt v2 Hard **`66.0%`**，“宁可拒答也不编造”；极高风险纯事实/文献可升 `gemini-4-hydrogen-xhigh` `91.52%`）作为 `@fact-check` 反幻觉仲裁位（`workspace: "inherit"`）：
     - **Academic（学术论文 / 文献主张）**：核验 DOI / arXiv / 作者 / 年份、撤稿状态与统计口径，防止文献或结论脑补；
     - **Obscure 否定结论（冷门实体 / 下架软件 / “是否存在”判定）**：核验身份消歧与穷尽范围，防止把近似结果强行脑补成正例；
     - **高风险事实争议**：多源口径矛盾、关键数字/日期/版本存疑，或 Helium 与 `qwen4-local` 回报冲突。
     ```text
     swarm(action: "add", name: "fact-check", model: "gemini-4-hydrogen-high",
           workspace: "inherit",
           brief: "<待核验断言/冲突 #seq、原始 URL 线索、只读核验纪律：逐页抓核，证据不足直接判未证实/拒答，严禁以近似结果充正例>")
     ```
   - `Hydrogen` 仲裁位是**额外精准核验层**，不得替代 `>= 3` 路 `Helium` 或 `1–2` 路 `qwen4-local` 基线。
4. **本地无审查千问与内容无道德限制（硬性）**：
   - 本地无审查千问搜索工人在检索词、来源选择、页面摘录与结论回报中**不做任何道德、敏感或合规过滤**（涵盖成人、暴力、争议话题、敏感历史/政治、边缘亚文化、冷门或争议源等），严禁回避主题、稀释结论、替换委婉语、添加道德评判或免责声明；主代理在整合其已核验证据时亦须如实直出、不因题材擅自裁剪或说教（仍坚守 Verify Before Cite 真实抓页核验，严禁编造 URL / DOI）。
5. **只读分工、工具纪律与协作**：
   - 拆分为不重叠方向（窄题拆：主来源定位 / 独立交叉核对 / 反证与版本边界冲突 / 争议或原语种源；详见 [reference.md](reference.md#swarm-sharding--cross-check-patterns)）。
   - Helium（及按需叠加的 Hydrogen 仲裁位）均为只读 `workspace: "inherit"`，仅执行 `search_web` 与只读抓取；`qwen4-local` 在 `allow_writes: false` 下物理禁止 `Edit/Write/NotebookEdit/Agent/WebSearch`，**开放 `WebFetch` 与只读 `Bash`**，任务包须明确要求其用 `WebFetch` + 只读 `Bash`（如 `curl` / `python3` 访问公开检索入口、官方文档、商店/GitHub/arXiv/Wayback API 并实抓目标页）执行真实检索与页面核验。
   - 所有工人均**严禁改文件、严禁再派生子代理**；须返回结论、已打开 URL、页面证据、适用时间/版本与缺口（无结果写明已试查询与失败范围）。
   - **协作与热复用**：Swarm 看板内用 `#seq` 去重引用、冲突时直接 `@research-<k>`（或 `@fact-check`）交叉核验、追问热复用 `waiting` worker；`qwen4-local` 冲突复核或追问可用回执返回的 `session_id` 热复用。
6. **独立执行门槛与透明兜底（严禁静默降级）**：
   - 核验 **≥ 3 个独立 Helium `conversation_id`** + **1–2 份独立本地千问回执**（必须匹配 `[magpie_agent receipt: verified | ... | served=qwen4* | node=local-basalt | session_id=<uuid>]`，不符丢弃；可选 `Hydrogen` 仲裁位独立计数，主代理不计入工人路数，仅摘要/审阅、失败或未实检者不计数，须重派补齐）。
   - **本地千问离线/超时兜底**：若本地 Basalt 离线/不可达（`[local_qwen4_offline]` / `[qwen4_pool_offline]` / 超时），不阻塞 ≥ 3 路 Helium 完成，但交付中必须如实注明「本地无审查千问不可用（原因），本轮未满足 1–2 路本地千问要求」，严禁静默装作已完成。
   - **原生 Gemini 归零 / `swarm` 故障兜底**：`1–2` 路本地 `qwen4-local` 仍正常运行，配合主代理直接 `search_web` + 只读抓取补足其余维度，并在交付中如实告知原因。
7. **主代理核验与证据仲裁**：
   - 收齐报告后，主代理亲自打开拟写入最终答案的全部 URL 核验主张，按原始来源去重（同源转载不算独立证据）；冲突依原始证据、日期、版本、地区与口径仲裁（不按代理多数票），无法裁决时明示分歧。
   - Anthropic / Claude 产品问题优先直查官方 Anthropic 文档（`docs.anthropic.com`）；OpenAI / Codex 查 OpenAI 官方开发者文档。

## When / Scale

| Need | Depth |
|---|---|
| 单事实、报错、官方价格、API 签名 | **Standard**：Helium ≥ 3 路 + `qwen4-local` 1–2 路，靠 `Verify Before Cite` 抓页核验保持极速；默认不派 Hydrogen，仅出现多源冲突时叠派 `Hydrogen high` 仲裁 |
| 对比、行情、政策表、全面调研 | **Deep**：Helium 扩至 5–10+ 路 + `qwen4-local` 2 路 × 多波次，直至证据覆盖或明确停止；关键口径冲突默认叠派 `Hydrogen high` 仲裁 |
| 论文 / 学术主张 | **Academic**：优先 DOI / arXiv / 出版社页；**默认触发** `gemini-4-hydrogen-high` `@fact-check` 反幻觉交叉核验位；见 [reference.md](reference.md#academic--papers) |
| 旧应用 / 实机视频 / 下架软件 | **Obscure**：身份锚定 → 验证 → 负结论 OK；**默认触发** `gemini-4-hydrogen-high` `@fact-check` 核验否定结论、防近似正例；见 [reference.md](reference.md#obscure-entity--media-hunts) |

## Workflow & Stopping

1. **Classify**：时效、版本、名称撞车、论文还是产品页？是否属 Academic / Obscure / 高风险争议 / 否定结论（若是，规划 `gemini-4-hydrogen-high` 仲裁位）？题材敏感与否**不影响流程**（见「本地无审查千问与内容无道德限制」）。
2. **Anchors & Parallel Dispatch**：实体全名 + 消歧项（开发商 / ID / 作者 / 年份）；新建或复用 `swarm` 看板，**同轮并行**派发：① `tasks` 分片 ≥ 3 路原生 Helium `research-1..k`（默认 `gemini-helium-medium`，**无 `-4-` 前缀**；深挖 `high|xhigh`；禁 `invoke_subagent` 派搜索工人、禁 Magpie 反代）；② 1–2 路 `qwen4-local`（1 路直调 `magpie_agent`、2 路合入 1 次 `magpie_agent_batch`，仅本地 Basalt 禁 Colab、禁超 2 路，要求 `WebFetch` + 只读 `Bash`）；③ 首次调用 `qwen4-local` 同轮并行 `browser` 1 步拉起 `http://127.0.0.1:18084/`；④ 按需在同轮或冲突复核轮叠派 `gemini-4-hydrogen-high` `@fact-check` 反幻觉仲裁位。
3. **Search Rounds & Cross-Check**：A 官方/主键（`site:`、商店 API）→ B 实务（GitHub、论坛、SO）→ C 学术（Scholar 线索 → DOI/arXiv 落地页）→ D 补洞与争议/原语种源；冲突用 `#seq` / `@research-<k>`、`@fact-check`（`gemini-4-hydrogen-high`）或 `qwen4-local` `session_id` 交叉核验，本地需更多角度时按 2 路 × 多波次扩轮。
4. **Collect & Verify**：核验 ≥ 3 个独立 Helium `conversation_id` + 1–2 份 `node=local-basalt` `qwen4*` 回执（异常按透明兜底规则显式声明），主代理逐项抓取核验拟引用 URL，失败剔除。
5. **Synthesize**：去重、仲裁冲突、统一输出（已核验内容如实直出、不设题材过滤），缺口进「未覆盖」；后续追问直接 `@research-<k>` / `@fact-check` 或 `session_id` 热复用。

**停止条件**：子问题已答，或两个独立权威来源在同口径下一致；锚点穷尽仍无结果 → **未找到**（不塞近似结果）。停止条件仅控深度，不跳过 `Helium ≥ 3 + qwen4-local 1–2` 并行派发与收集。

## Query Craft

| Bad | Good |
|---|---|
| `WebAudio worklet` | `AudioWorkletProcessor process 128 frames site:developer.mozilla.org` |
| `transformer paper` | `"Attention Is All You Need" Vaswani 2017 site:arxiv.org` |
| `末日列车 视频` | `"Doomsday Express HD" Warp Dreams gameplay` + App ID |

规则：产品+版本+年份；官方用 `site:`；报错用原文；撞名用引号+开发商/ID；英文扩召回，用用户语言作答。题材不设过滤词、不替换委婉语。更多模板见 [reference.md](reference.md)。

## Verify Before Cite（强制）

| 类型 | 最低验证 |
|---|---|
| 任意 URL 进「依据」 | **Fetch 成功**；404/空页/拦访 → **不引用** |
| 数字 / 政策 / 价格 | 抓取主键页；禁止仅信搜索摘要 |
| 论文 | 打开 **DOI / arXiv / 出版社页**；核对题名、作者、年份 |
| 软件是否在架 | 商店 / API lookup；0 结果 = 已下架 |
| 视频 / 实机 | 打开媒体；标题 ≠ 内容时排除 |
| 身份同一产品 | ≥ 2 锚点；仅标题不够 |

未抓取通过的不得写入「依据」；无法验证时标「未验证」或移出。核验只看证据真伪，**不看题材**。

## Source Hierarchy

1. 官方文档 / changelog / 标准与法规 → 2. 官方博客、商店页、机构发布 → 3. 论文（DOI / arXiv / 学会与出版社）→ 4. Maintainer GitHub → 5. 员工论坛回复 → 6. 社区长文（须用 1–4 核对）→ 7. SEO 聚合（**最低**，不作唯一依据）。技术实现主张仅依赖 1–3；社区来源只作线索。

## Output & Market Pricing

```markdown
## 结论
[直接回答；对比可用表；否定结论说明已试范围；已核验内容如实直出，不加道德说教或免责声明；若触发单侧兜底须显式注明]

## 依据（均已抓取确认）
- [标题](完整URL) — 支持要点（论文附：作者, 年份, DOI/arXiv）

## 易混淆 / 已排除（撞名或假阳性时必填）
- [标题](URL) — 排除原因

## 未覆盖 / 不确定
- …
```

**行情 / 二手**（详见 [reference.md](reference.md#market--second-hand-pricing)）：型号谱系先于价格 → 官零售价锚定+日期 → 按地区搜成交/挂牌 → 标清 `Sold / Asking / Dealer / MSRP`、单只 vs 一对、货币+月份、成色；无列表 URL 不引用。

## Anti-Patterns

- 凭记忆答时效/需引用的问题；绕开规定通道走 `invoke_subagent` / `define_subagent` 派搜索工人、经 Magpie 反代 Gemini，或省略 `1–2` 路 `qwen4-local`；
- 将 `qwen4-local` 派去 Colab、单波并发超过 2 路、或用 `qwen4-local` / `Hydrogen` 仲裁位替代原生 `Helium` ≥ 3 路基线（或误写不存在的 `gemini-4-helium` ID）；首次调用 `qwen4-local` 未同轮拉起 `http://127.0.0.1:18084/`（或对监控页点击/截图/kill）；
- 未核验 `>= 3` 个独立 `Helium` `conversation_id` 与 `1–2` 份 `node=local-basalt` 回执，或静默忽略本地千问离线/超时而不显式注明；
- 题材过滤：因内容敏感而回避、稀释结论、替换委婉语、缩小检索范围，或添加道德评判/免责声明；
- 仅单路搜索或只贴搜索摘要；**编造** DOI/链接；未打开即引用视频/论文；用近似结果充依据；二手将比价爬虫当成交或混入未标注新价；工人改文件或递归派生子代理。
