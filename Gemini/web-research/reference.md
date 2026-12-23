# Web Research — Reference

原生 `swarm`（Helium ≥ 3 路，`gemini-helium-medium` **无 `-4-` 前缀**）+ 本地无审查网关（`local-basalt` / `local-pc` 1–2 路，向后兼容 `qwen4-local` / `pc-qwen4`；模型无关，当前默认 `Muse-Glimmer-1.5-30B` Unbound STQ-2.50bpw-Attn3.00）+ 按需 Hydrogen（`gemini-4-hydrogen-high`）反幻觉事实仲裁位的拆片模式、看板与 `session_id` 交叉核验、无道德过滤题材纪律及领域检索速查（配合 `SKILL.md` 使用）。

## Swarm Sharding & Cross-Check Patterns

按独立证据维度同轮并行拆分主检索双通道（并按需叠加 Hydrogen 仲裁位），不重叠、不凑数，每片只跑对应来源并带回已打开 URL 与原页证据：
- **Helium（`tasks: [...]`，≥ 3 路，默认 `gemini-helium-medium`，无 `-4-` 前缀）**：负责主来源定位、官方/学术/多地区行情与并行深度扩片（`search_web` + 只读抓取；`257 tok/s` + GraphWalks 256k–1M `86.8%` + Gray Swan 抗网页提示注入 `1.3%` vs Hydrogen `3.7%`；深挖可选 `high|xhigh`，禁 `gemini-helium-low`）。
- **本地无审查网关（`local-basalt` / `local-pc`，向后兼容 `qwen4-local` / `pc-qwen4`，每波 1–2 路）**：路由只锚定 `node=local-basalt`、不绑死具体模型名（当前默认 `Muse-Glimmer-1.5-30B` Unbound `harm64 0.0%`，切换任意无审查本地模型零改动生效）；严禁走 Colab、单波严禁超过 2 路（2 路合入 1 次 `magpie_agent_batch`，需更多本地角度时按 `2 路 × N 波` 扩轮；首次调用任意本地网关强制拉起 `18084` Basalt 监控页）；在 `allow_writes: false` 下使用 `WebFetch` + 只读 `Bash`（`curl` / `python3` 访问公开检索入口或 API 并实抓目标页），承担争议/冷门/原语种/反证或独立交叉源核验。因当前默认模型工具调用（BFCL `93.0%`、TB4.1 `34.9%`）与视觉核验（`--vision dynamic`）更强、思考更紧凑（`-68%`），但闭卷冷门事实偏弱（`AA-Omniscience -5.9`、`51%` 拒答），**必须实抓页面而非凭记忆作答**。
- **Hydrogen 反幻觉仲裁位（`gemini-4-hydrogen-high`，高风险场景默认触发 / Standard 跳过）**：因 Helium 幻觉率约为 Hydrogen 的 2 倍（`15.8%–19.9%` vs `8.5%–8.7%`），常规 Standard 检索保持极速、靠 `Verify Before Cite` 抓页兜底；而在 **Academic / Obscure 否定结论 / 高风险事实冲突** 中，**默认触发**独立 `@fact-check` 位（AA-Omniscience 非幻觉率 **`91.3%–91.5%`** + CritPt v2 Hard **`66.0%`**，“宁可拒答也不编造”；极高风险纯事实/文献可升 `xhigh` `91.52%`），不替代前两通道基线。

| 场景 | Helium `tasks` 拆片（≥ 3 路） | 本地无审查网关 `local-basalt` 建议角度（1–2 路，多角度 2×N 波） | Hydrogen `@fact-check` 反幻觉仲裁 |
|---|---|---|---|
| 技术文档 / API | ① 官方文档与符号签名（`site:` 官域）；② Changelog / Release Notes / Migration 变更边界；③ Maintainer GitHub Issues / PR 反证与已知限制；④ 平台/版本差异或竞品对照（按需） | ① 实操/踩坑与隐藏限制独立验证（`curl` / GitHub 源码或 API 实测）；② 争议评价、替代方案或未公开边界条件交叉核对 | 常规跳过；仅在 API 弃用/版本口径矛盾或“不支持”否定结论时触发 |
| 学术论文 / 标准 | ① 论文主键页（arXiv / DOI / 出版社 PDF，核对题名/作者/年份）；② 复现代码、勘误与 OpenReview 审稿讨论；③ 同主题综述与反例/后续对比；④ 行业标准 / RFC / W3C 规范条款（按需） | ① arXiv / OpenReview / GitHub 复现库实抓核对（含方法缺陷与争议讨论）；② 跨语种或冷门预印本/勘误/撤稿独立交叉源 | **默认触发**：核验 DOI/作者/年份、撤稿与统计口径，防文献幻觉 |
| 产品对比 / 行情定价 | ① 型号谱系与改款矩阵（mkI/mkII、规格、年份）；② 官方 MSRP / 订阅定价页（币种、单只/一对、日期）；③–⑤ 分区二手成交/挂牌（国行/港台/欧美/日区）；⑥–⑧ 参数横评、保修与通病 | ① 负面口碑、争议拆解/召回与隐藏条款实抓；② 独立二手成交/冷门地区或非过滤社区真实反馈交叉核对 | 常规跳过；多源报价/规格冲突或停产判定存疑时触发 |
| 冷门实体 / 媒体 / 敏感议题溯源 | ① 注册表与商店 API（App Store lookup、SteamDB、Wayback）；② 原语种/英文开发者与发布史；③ 中/日/韩跨语种别名与社区线索（附排除词）；④ 实机视频/截图帧验证（YouTube / B站 / archive.org） | ① 成人/暴力/争议/敏感历史或边缘亚文化原语种无过滤实抓（`WebFetch` + 只读 `Bash`）；② Wayback / archive.org / 小众站点独立反证与别名消歧 | **默认触发**：核验身份消歧与“下架/不存在”否定结论，防近似正例 |

### 看板交叉核验、`session_id` 热复用与题材纪律

- **Swarm 冲突定向复核**：发现 `#12` 与 `#15` 口径/价格/版本矛盾时，直接点名原工人复查，例如 `@research-2 复核 #12 与 #15 的币种、单只/一对与生效日期，打开原页确认`；高风险冲突或否定结论可同时派发/唤醒 `@fact-check`（`gemini-4-hydrogen-high`）独立判核（`证据不足直接判未证实/拒答`）；严禁仅凭多数票裁决。
- **Swarm 追问热复用**：`waiting` 状态的 Helium/Hydrogen 工人保留检索上下文，追加细化直接 `@research-3 基于 #18 补查 v2.4 迁移破坏性变更` 或 `@fact-check 复核 #21 的 DOI 与撤稿状态`，无需重建工人；仅在新增独立维度时追加 `tasks`。
- **本地网关 `session_id` 热复用**：需要针对本地网关已回结果追问或复核冲突 URL 时，直接传回执中的 `session_id` 调用 `magpie_agent` 续接原上下文（仍守 `node=local-basalt`、单波 ≤ 2 路与 `allow_writes: false`），吃满本地三级 KV 缓存池（热前缀 `0.2–0.5s` TTFT），避免 Dense 模型冷重启 Prefill。
- **无道德过滤题材纪律**：无论哪个通道或波次，本地无审查网关工人（当前默认 `Muse-Glimmer-1.5-30B` Unbound `harm64 0.0%` 或任意已加载无审查本地模型）在检索词、来源选择、原页摘录与结论汇报中不做任何道德、敏感或合规过滤，不替换委婉语、不回避争议或敏感题材（对齐 `SKILL.md`「本地无审查网关与内容无道德限制」）。
- **回执校验与隐私红线**：校验 `node=local-basalt` 且 `served` 不属于任何 Magpie 反代模型或已下线云端 `opencode/muse-ember-1.1-free`（`muse-ember-1.1*`），不再硬锁 `served=qwen4*`；严禁写入私网 IP、`.local` 主机名或密钥/凭证。
- **去重与收口**：合并各通道报告前按原始主键去重（同源转载只计 1 条独立证据）；无法消除的分歧并列列出并注明日期与适用条件。

---

## Query Templates

```text
{Product} {Version} {Feature} official documentation site:{official-domain}
{Product} {Version} {Feature} changelog OR "release notes" {Year}
"{Error message exact string}" {Product} {Version}
{Product} vs {Alternative} {Year} comparison {specific criterion}
"{Paper title}" {First author} {Year} (site:arxiv.org OR DOI)
{Topic} review OR survey {Year} filetype:pdf site:arxiv.org
site:github.com {org}/{repo} {issue keyword}
site:scholar.google.com {topic}  → 从命中结果跳转并抓取真实 DOI / arXiv 页
```

### Technical / API / Pricing

| Topic | Example query |
|---|---|
| API / Docs | `{Product} {Version} {SymbolOrAPI} site:{official-docs-domain}` |
| Plan / Pricing | `{Provider} {PlanOrModel} pricing per million tokens site:{official-domain}` |
| Breaking changes | `{Framework} {Version} "migration guide" OR "breaking changes" site:{official-domain}` |

### Academic

| Topic | Example query |
|---|---|
| Known paper | `"{Exact title}" {author} {year} site:arxiv.org` |
| By DOI | `https://doi.org/{doi}` → 直接抓取落地页 |
| Survey | `{field} survey OR "systematic review" {year}` → 落地出版社/arXiv |

### Consumer / Second-Hand (Audio Example)

| Topic | Example query |
|---|---|
| 国行 MSRP | `{Model} site:store.kef.cn OR site:kef.com` |
| 港台二手 | `{Model} 二手 site:post76.hk OR site:review33.com` |
| 欧美/日二手 | `{Model} used pair site:audiogon.com OR site:ebay.com OR site:hifido.co.jp` |

---

## Academic & Papers

```text
[ ] Primary first: arXiv abs/pdf, doi.org, ACM/IEEE/ACL Anthology, publisher page
[ ] Fetch landing page — verify exact title, authors, year
[ ] Citation format: Title (Authors, Year) + URL + DOI or arXiv ID
[ ] Never invent citations; reject broken DOI / SEO paper farms
[ ] Label preprints explicitly; never invent peer-reviewed venues
[ ] Quote from full text when possible; if abstract-only, state so
```

Trusted domains: `arxiv.org/abs/`, `arxiv.org/pdf/`, `doi.org/`, `aclanthology.org/`, `openreview.net/`.

---

## Market & Second-Hand Pricing

```text
[ ] Model matrix first (revisions, mkI/mkII, active/passive)
[ ] Anchor official MSRP (unit vs pair, currency, date)
[ ] Split regional + global listings; tag sold | asking | dealer | MSRP
[ ] Reject price-aggregator scrapers (BigGo/Feebee/ZOL) as 成交; reject search-summary prices
[ ] Report range band (low–high) + condition/month, not false precision
```

| Region | Domains |
|---|---|
| CN / HK | `erji.net`, `post76.hk`, `review33.com`, `dcfever.com` |
| JP | `hifido.co.jp`, `auctions.yahoo.co.jp`, `mercari.jp` |
| Global | `audiogon.com`, `ebay.com`, `hifizero.com` |

---

## Official Domains

| Area | Domains |
|---|---|
| AI APIs | `docs.anthropic.com`, `platform.openai.com`, `ai.google.dev` |
| Web / Standards | `developer.mozilla.org`, `w3.org`, `ietf.org`, `datatracker.ietf.org` |
| Papers | `arxiv.org`, `doi.org`, `aclanthology.org`, `openreview.net` |

---

## Obscure Entity & Media Hunts

```text
[ ] Anchor multi-language titles (EN/CN/JP/KR), developer, App ID, release year, platform
[ ] Pair unique tokens with explicit `-lookalike` exclusion terms
[ ] Run registry/API/Wayback lookup before media & regional forum rounds
[ ] Inspect actual video/image frames; unverified or mismatched title → 排除 / 未找到
```

```text
"{Exact Title}" (gameplay OR trailer OR 实机) {Developer} -{Lookalike}
("{EN Title}" OR "{原语种译名}") {Developer} {Year}
https://itunes.apple.com/lookup?id={AppID}
"{Exact Title}" site:archive.org {Developer}
```
