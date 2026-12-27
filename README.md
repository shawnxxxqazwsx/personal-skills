# Personal Skills

个人 Antigravity (Gemini) Skills 同步仓库（原 `codex-skills` 更名并重构）。

## 目录结构

- `Gemini/`：仅同步 **Antigravity (Gemini)** 使用的 16 个 Skills，所有符号链接均已解引用为真实文件，可直接检出或链接到 Antigravity 的本地 skills 目录。
- `Claude/`：面向 **Claude Code / Claude Desktop** 的独立本地模型网关双路 Skill 与自动挂载 Hook 目录，收录模型无关解耦版 [`orchestrator-local`](Claude/orchestrator-local/SKILL.md)、[`web-research-local`](Claude/web-research-local/SKILL.md) 与跨平台 `SessionStart` 路由脚本 [`Claude/hooks/session-skill-router.py`](Claude/hooks/session-skill-router.py)（与 `Gemini/` 隔离、不影响 `antigravity-auto-routing/install.sh`）。
- `antigravity-auto-routing/`：Antigravity 自动触发与一键部署套件（`plugin.json`、`hooks.json`、`hooks/session-skill-router.py`、`rules/AGENTS.md`、`install.sh` 与中文部署指南 [`antigravity-auto-routing/README.md`](antigravity-auto-routing/README.md)）。
- `Windows Utilities/`：Windows 实用轻量化工具源码集合（目前收录原生硬件解码动态壁纸播放器 [`LiteVideoWallpaper`](Windows%20Utilities/LiteVideoWallpaper/README.md)）。
- `macOS Utilities/`：macOS 原生实用轻量化工具源码集合（目前收录基于 AVFoundation / VideoToolbox 双槽提前预解码无缝循环与多屏桌面管控的 [`LiteVideoWallpaper`](macOS%20Utilities/LiteVideoWallpaper/README.md)）。

## 第二台电脑一键部署

克隆仓库后执行一条命令即可安装全部 `Gemini/` Skills 与自动路由 Hook/常驻规则（或加 `--only-routing` 仅装路由核心）：

```bash
git clone https://github.com/shawnxxxqazwsx/personal-skills.git
cd personal-skills
./antigravity-auto-routing/install.sh
```

完整部署、手动安装、Windows 说明与验证/卸载步骤见 [`antigravity-auto-routing/README.md`](antigravity-auto-routing/README.md)。

## 同步边界与安全策略

- **平台限定**：本仓库 `Gemini/` 仅面向 Antigravity (Gemini) 环境，`Claude/` 独立存放 Claude 专属特供 Skill，两者严格隔离、不互相混杂。
- **永久排除项**：永久排除任何服务器运维类 Skill、主机/公网 IP、SSH 配置、环境变量文件（`.env` / `*.env`），以及一切含凭证、私钥、Token 或个人隐私路径的私有文件。
- **体积与卫生控制**：同步时自动跳过 `.DS_Store`、`__pycache__/`、`*.pyc`、符号链接等本地缓存垃圾；`chlora-ui` 省略本地历史图鉴快照（`assets/atlas/`），保留 97 张全量视觉审计离线样本（`assets/samples/`）与 24 份精选现网参考源码（`assets/reference-ui/`），并对本机主目录与云端测试地址做了脱敏。

## `Gemini/` Skills 清单（共 16 项）

### 编排、检索与会话记忆（4 项）

| Skill | 简介 |
|---|---|
| [`orchestrator`](Gemini/orchestrator/SKILL.md) | Antigravity 专属效率优先多代理编排与 Swarm 调度（两档租约驱动并发 `Light 0–3` / `Standard 2–50`、5 模型能力匹配协同：原生 Gemini `Neon`/`Helium`（`gemini-helium-{medium,high,xhigh}` 全面接棒并扩展执行、长上下文图谱与有基准前端迭代）/`Hydrogen`（专职保留低幻觉标准 `R1b`、反幻觉事实仲裁、`OSWorld-2.1` 兜底与低配额 `medium` 代码降档）/`Carbon` + 零配额模型无关 **Local Model Gateway / Local Hybrid Pool**〔本地 Basalt 2 槽 + 弹性 Colab，当前默认承载 `Muse-Glimmer-1.5-30B` Unbound，`<= ~4–5` 文件有界切片、`~35–45%` 健康带 / `~55–70%` 低配额带，任意本地调用零例外强制拉起 `18084` Basalt 监控页〕，云端 `opencode/muse-ember-1.1-free` 已永久退役并排除一切 Magpie 反代、分级 GUI `UI-S/UI-M/UI-L` 与 `cua-driver` 互斥、`R0/R1/R2` 跨家族风险门禁与零全量复审、公开 GitHub 推送安全红线）。 |
| [`web-research`](Gemini/web-research/SKILL.md) | Antigravity `>= 3` 路原生 `swarm` Gemini Helium（`gemini-helium-medium\|high\|xhigh`）+ 同轮并行 `1–2` 路本地无审查模型网关工人（`local-basalt` / `local-pc`，模型无关、当前默认 `Muse-Glimmer-1.5-30B` Unbound、仅本地 Basalt 禁 Colab、零例外拉起 `18084` Basalt 监控页、内容无道德限制）混合并行联网调研，配 Academic/Obscure/冲突默认触发 `gemini-4-hydrogen-high` 反幻觉事实仲裁位与主代理交叉核验，所有 URL 与论文先抓取后引用。 |
| [`memory`](Gemini/memory/SKILL.md) | 基于 `~/.mnemon-mcp/memory.db`（SQLite + FTS5）的跨模型、跨会话长期记忆读写（程序性偏好、项目里程碑与稳定架构事实）。 |
| [`session-handoff`](Gemini/session-handoff/SKILL.md) | 单任务或跨窗口切换时的临时工作态交接摘要与新会话续跑上下文生成。 |

### 音频工程、Chlora 与宿主控制（7 项）

| Skill | 简介 |
|---|---|
| [`aoip`](Gemini/aoip/SKILL.md) | 全生态 Audio-over-IP（AoIP）与网络音频导览（L3 AES67/SMPTE ST 2110-30/-31/-41/ST 2022-7/ST 2059-2/RAVENNA/NMOS/AES70/Dante/Q-LAN/Livewire+/WheatNet-IP/VBAN/NDI/WebRTC WHIP-WHEP/SRT/RIST/JackTrip，L2 AVB/TSN/Avnu Milan/SoundGrid，110+ 全球主流音频厂商与交换机型号矩阵、跨协议桥接与控制面、安全零信任与云化 REMI、NGA/S-ADM、OEM 芯片与 OS/NIC 实时调优、30 项核心 RFC 与高性能开源引擎、合规测试与 Chlora AoIP 后端导航）。 |
| [`chlora-development`](Gemini/chlora-development/SKILL.md) | Chlora 跨平台（macOS / Windows）代码开发、架构、CMake 构建、测试与部署规范（Host、DraftRoom、DarkRoom、Audio Bridge、Network Audio、Meris、CLI/MCP）。 |
| [`chlora-operation`](Gemini/chlora-operation/SKILL.md) | 通过 MCP、原生 `clara` CLI 或受控 UI 回退实时操控运行中的 Chlora 宿主（Graph、Strip、IR Loader、Analyzers、FileGraph、DarkRoom）。 |
| [`chlora-ui`](Gemini/chlora-ui/SKILL.md) | Chlora 全模块宿主界面（Host Shell、Strip、DraftRoom、DarkRoom、Audio Bridge / AoIP、Meris、内置文件浏览器、公共弹层）及独立 CLR Router / CLR 3D Panner UI 的范本级视觉与交互规范，内置 97 张 100% 视觉审计离线 WebKit 样本（`assets/samples/`）与 24 份精选参考 Web UI 源码（`assets/reference-ui/`；公开版省略历史 `assets/atlas/`）。 |
| [`daw-control`](Gemini/daw-control/SKILL.md) | REAPER、Nuendo/Cubase、Pro Tools、Logic Pro、Ableton Live 等常见 DAW 的实时检查、多通道路由、插件重载、导出与落盘信号验证。 |
| [`immersive-audio`](Gemini/immersive-audio/SKILL.md) | 通道/对象/声场/WFS 空间音频格式、心理声学、双耳与扬声器渲染 DSP、房间声学校准、编解码交付标准与论文语料分析。 |
| [`pigora-eq`](Gemini/pigora-eq/SKILL.md) | Pigora 硬件 EQ 模块的公开资料提取、滤波器与控制律拟合、编译后频响验证与上线后审计。 |

### 网页设计、数据可视化与创意媒体（5 项）

| Skill | 简介 |
|---|---|
| [`web-craft`](Gemini/web-craft/SKILL.md) | 全栈网页视觉设计、交互动效编排与无头浏览器门控验证（显式分流 Track A `commerce` 商业站与 Track B `showcase` 创意动效站）。 |
| [`lieflat-charts`](Gemini/lieflat-charts/SKILL.md) | 面向真实定量数据的单文件 HTML 统计图表与 R01–R12 中英双语数据叙事报告生成（严格复用 Lupi/Basics/Glance/Maps/Interactive 原版模板）。 |
| [`threejs`](Gemini/threejs/SKILL.md) | 基于 three.js r185（`WebGPURenderer` + 自动 WebGL2 回退）、TSL 节点材质、物理与后处理的实时 3D 场景构建与排障。 |
| [`onetake`](Gemini/onetake/SKILL.md) | 基于单文件确定性 HTML 合成（`window.__seek(t)`）的 10–60 秒产品动效短片与多语配音功能演示渲染（`.mp4`）。 |
| [`imagegen`](Gemini/imagegen/SKILL.md) | 独立位图素材（`.png` / `.jpg` / `.webp`）的生成与参考图编辑（摄影视觉、插画、概念图、贴图与透明背景抠图）。 |

## `Claude/` Skills 与默认 Hook 清单（共 2 项 Skill + 1 项 `SessionStart` Hook）

| 组件 | 简介 |
|---|---|
| [`orchestrator-local`](Claude/orchestrator-local/SKILL.md) | 面向 Claude Code / Claude Desktop 的模型无关本地模型网关双路编排（原 `orchestrator-qwen` 解耦升级，原生 `Agent` 继承活动本地模型、并发硬上限 2、独占写租约与磁盘验收、`SendMessage` 热复用命中三级 KV 缓存池、调用本地模型零例外强制拉起 `http://127.0.0.1:8080/` Basalt 监控页）。 |
| [`web-research-local`](Claude/web-research-local/SKILL.md) | 面向 Claude Code / Claude Desktop 的模型无关本地模型网关双路无道德限制联网调研（原 `web-research-qwen` 解耦升级，每轮恰 2 路 `Agent` 并行、超 2 角度按 `2 路 × N 波` 扩轮、`Verify Before Cite` 真实抓页核验、调用本地模型零例外强制拉起 `http://127.0.0.1:8080/` Basalt 监控页）。 |
| [`session-skill-router.py`](Claude/hooks/session-skill-router.py) | 跨平台无状态 `SessionStart` 技能路由 Hook：主会话默认挂载 `orchestrator-local`、`web-research-local` 与强制 Basalt 监控页规则，子代理静默返回 `{}`，纯 ASCII JSON 输出免疫 Windows GBK 乱码。 |

安装命令：

```bash
mkdir -p ~/.claude/skills ~/.claude/hooks
cp -Rf Claude/orchestrator-local Claude/web-research-local ~/.claude/skills/
cp -f Claude/hooks/session-skill-router.py ~/.claude/hooks/session-skill-router.py
```

在 `~/.claude/settings.json` 的 `hooks.SessionStart` 中挂载：

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/session-skill-router.py",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

## LiteVideoWallpaper 构建、校验与自动发布

- **macOS 本地构建**：进入 `macOS Utilities/LiteVideoWallpaper` 执行 `./build.sh`（使用独立 `mktemp -d` 编译并在退出时自动清理，产物输出至 `dist/LiteVideoWallpaper.app`；可设置 `CODESIGN_IDENTITY` 启用 Developer ID + Hardened Runtime 签名，否则回退 ad-hoc 签名），或运行 `./install.sh` 安装到 `/Applications/LiteVideoWallpaper.app`。
- **Windows 本地构建**：进入 `Windows Utilities/LiteVideoWallpaper` 执行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1`，产物与校验文件输出至 `dist\LiteVideoWallpaper.exe` 和 `dist\LiteVideoWallpaper.exe.sha256`；执行 `.\register_start_menu.ps1` 会从 `dist\` 注册开始菜单与 `App Paths`。
- **自动发布（GitHub Actions）**：推送语义化标签 `litevideowallpaper-v*`（例如 `git tag litevideowallpaper-v1.0.1 && git push origin litevideowallpaper-v1.0.1`）或在 Actions 页面手动触发 `release-litevideowallpaper.yml`，即可并行构建 `litevideowallpaper-macos-arm64.zip` 与 `litevideowallpaper-windows-x64.zip`、生成 `SHA256SUMS.txt`、附加 GitHub 构建溯源证明（`actions/attest-build-provenance`）并发布 GitHub Release（配置签名/公证 Secrets 时自动签名，未配置时发出告警并继续无签名构建）。
- **下载产物校验**：
  ```bash
  # macOS / Linux
  shasum -a 256 -c SHA256SUMS.txt --ignore-missing
  gh attestation verify litevideowallpaper-macos-arm64.zip --repo shawnxxxqazwsx/personal-skills
  ```
  ```powershell
  # Windows (PowerShell)
  (Get-FileHash .\litevideowallpaper-windows-x64.zip -Algorithm SHA256).Hash.ToLowerInvariant()
  gh attestation verify .\litevideowallpaper-windows-x64.zip --repo shawnxxxqazwsx/personal-skills
  ```
