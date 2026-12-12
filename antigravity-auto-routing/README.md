# Antigravity 自动路由套件部署指南

本目录为第二台电脑提供开箱即用的 Antigravity 自动触发套件，包含插件清单、会话启动路由 Hook、常驻编排规则与幂等安装脚本：

- `plugin.json`：声明插件 `cursor-skills`（保持此名使规则与路由中的 `~/.gemini/config/plugins/cursor-skills/skills/{orchestrator,web-research}/SKILL.md` 开箱一致）。
- `hooks.json`：在 `SessionStart` 事件触发 `python3 ./hooks/session-skill-router.py`。
- `hooks/session-skill-router.py`：无状态会话启动路由器；为主会话注入 `orchestrator` / `web-research` 路由提示，并自动识别且抑制子代理 / Swarm Worker（返回 `{}`）。
- `rules/AGENTS.md`：Always-On 全局常驻编排规则（两档租约分轨、~50/50 均衡协同与原生 Gemini 主力、GUI 分级与 `cua-driver`、风险驱动门禁及安全红线）。
- `install.sh`：幂等安装与自检脚本。

---

## 1. 第二台电脑一键部署

在第二台电脑克隆本仓库后，只需执行一条命令：

```bash
git clone https://github.com/shawnxxxqazwsx/personal-skills.git
cd personal-skills
./antigravity-auto-routing/install.sh
```

常用安装选项：

```bash
# 仅安装自动路由核心（orchestrator + web-research + plugin.json + hooks + rules）
./antigravity-auto-routing/install.sh --only-routing

# 先安装到临时目录做沙盒演练（不影响本机 ~/.gemini）
./antigravity-auto-routing/install.sh --target /tmp/test-cursor-skills
```

脚本行为说明：
1. 默认安装到 `$HOME/.gemini/config/plugins/cursor-skills/`；**不会删除**目标目录中已有的其他自定义 Skill 或无关文件（仅更新本套件声明的文件与同名 Skill 子目录；若旧目标为软链接会先安全解除软链接再拷贝真实文件）。
2. 安装后自动执行两项 Hook 自测（主会话注入与子代理抑制）。
3. 若本机存在 `$HOME/.gemini/config/config.json`，会**只读检查**是否意外禁用了 `cursor-skills` 或未开启 `swarm`，并给出提示（不会修改你的 `config.json`）。

---

## 2. Antigravity 自动发现原理

1. **插件自动发现**：Antigravity 启动时自动扫描 `$HOME/.gemini/config/plugins/<name>/plugin.json`。只要 `config.json` 中未显式设置 `"cursor-skills": {"enabled": false}`，该插件即自动启用。
2. **Hook 自动挂载**：插件根目录下的 `hooks.json` 会被直接识别（无需额外 `.claude-plugin` 中转）。每次新会话触发 `SessionStart` 时，Antigravity 在插件目录上下文中运行 `python3 ./hooks/session-skill-router.py`：
   - **主会话**：输出 `{"injectSteps": [{"systemMessage": ...}]}`，提醒主代理按任务性质读取 `orchestrator/SKILL.md` 或 `web-research/SKILL.md`。
   - **子代理 / Swarm Worker**：通过 `parentConversationId`、`transcriptPath`（含 `/subagents/`）或提示词标记识别，直接输出 `{}`，避免子代理套娃调度。
3. **常驻规则加载**：插件根目录下的 `rules/AGENTS.md` 会作为插件常驻规则自动生效，并与 `orchestrator` / `web-research` 形成跨宿主隔离（忽略工作区 `.agents/skills/` 与 `.claude/skills/` 同名文件）。
4. **前置设置建议**：确认 `$HOME/.gemini/config/config.json` 中 `plugins.swarm.enabled` 为 `true`，以便原生 `swarm` 调度正常可用。

---

## 3. 手动部署步骤

若不使用 `install.sh`，可按以下步骤手动部署到 `$HOME/.gemini/config/plugins/cursor-skills/`：

```bash
TARGET="$HOME/.gemini/config/plugins/cursor-skills"
mkdir -p "$TARGET/hooks" "$TARGET/rules" "$TARGET/skills"

cp antigravity-auto-routing/plugin.json "$TARGET/plugin.json"
cp antigravity-auto-routing/hooks.json "$TARGET/hooks.json"
cp antigravity-auto-routing/hooks/session-skill-router.py "$TARGET/hooks/session-skill-router.py"
chmod +x "$TARGET/hooks/session-skill-router.py"
cp antigravity-auto-routing/rules/AGENTS.md "$TARGET/rules/AGENTS.md"

# 拷贝全部 skills（或仅拷贝 orchestrator 与 web-research）
cp -Rf Gemini/* "$TARGET/skills/"
```

---

## 4. Windows 注意事项

- **目标目录**：Windows 下 Antigravity 插件目录位于 `%USERPROFILE%\.gemini\config\plugins\cursor-skills\`（PowerShell 为 `$env:USERPROFILE\.gemini\config\plugins\cursor-skills`）。
- **安装方式**：
  - **推荐（Git Bash / WSL）**：在 Git Bash 中直接运行 `./antigravity-auto-routing/install.sh`（`$HOME` 自动映射到用户主目录）。
  - **PowerShell 手动拷贝**：
    ```powershell
    $Target = "$env:USERPROFILE\.gemini\config\plugins\cursor-skills"
    New-Item -ItemType Directory -Force -Path "$Target\hooks", "$Target\rules", "$Target\skills" | Out-Null
    Copy-Item -Force antigravity-auto-routing\plugin.json "$Target\plugin.json"
    Copy-Item -Force antigravity-auto-routing\hooks.json "$Target\hooks.json"
    Copy-Item -Force antigravity-auto-routing\hooks\session-skill-router.py "$Target\hooks\session-skill-router.py"
    Copy-Item -Force antigravity-auto-routing\rules\AGENTS.md "$Target\rules\AGENTS.md"
    Copy-Item -Recurse -Force Gemini\* "$Target\skills\"
    ```
- **Python 命令可用性**：`hooks.json` 默认调用 `python3 ./hooks/session-skill-router.py`。请确保终端中 `python3 --version` 可执行；若 Windows 仅安装了 `python` 或 `py` 启动器，可建立 `python3` 别名或临时将本机 `hooks.json` 中的 `python3` 改为 `python` / `py -3`。
- **行尾符**：保持 `session-skill-router.py` 与 `install.sh` 为 LF 行尾（若在 Windows Git Bash 下运行 `install.sh`，避免自动转换为 CRLF）。

---

## 5. 主会话与子代理抑制验证命令

部署完成后（无需重启即可单独验证脚本行为；新开 Antigravity 会话时自动触发）：

```bash
cd "$HOME/.gemini/config/plugins/cursor-skills"

# 1. 主会话触发验证：必须输出 injectSteps，且包含 orchestrator/SKILL.md 与 web-research/SKILL.md
echo '{}' | python3 ./hooks/session-skill-router.py

# 2. 子代理 / Swarm Worker 抑制验证：必须输出 {}
echo '{"parentConversationId":"test"}' | python3 ./hooks/session-skill-router.py

# 3. 额外标记抑制验证（transcriptPath 或 prompt 标记）：也应输出 {}
echo '{"transcriptPath":"/tmp/session/subagents/worker.jsonl"}' | python3 ./hooks/session-skill-router.py
echo '{"lastUserInput":"严禁派生任何子代理"}' | python3 ./hooks/session-skill-router.py
```

---

## 6. 卸载与回滚方法

- **仅临时停用插件（保留文件）**：在 `$HOME/.gemini/config/config.json` 的 `plugins` 中添加或修改：
  ```json
  "cursor-skills": {
    "enabled": false
  }
  ```
- **仅撤回自动触发 Hook 与常驻规则（保留 `plugin.json` 与 Skills）**：
  ```bash
  rm -f "$HOME/.gemini/config/plugins/cursor-skills/hooks.json" \
        "$HOME/.gemini/config/plugins/cursor-skills/hooks/session-skill-router.py" \
        "$HOME/.gemini/config/plugins/cursor-skills/rules/AGENTS.md"
  ```
- **彻底卸载**：删除由本仓库安装的子目录或整个 `$HOME/.gemini/config/plugins/cursor-skills` 目录（若该目录下还存放了你自己的私有 skill，请只删除本仓库对应的 skill 子目录与 manifest/hook/rule 文件）。
