#!/usr/bin/env python3
"""Portable stateless Claude Code / Claude Desktop SessionStart skill router
(orchestrator-local / web-research-local + mandatory Basalt monitor webpage).

Cross-platform (macOS / Linux / Windows):
- Suppresses injection for subagents (supports both /subagents/ and \\subagents\\).
- Emits pure-ASCII JSON (ensure_ascii=True) so Windows GBK/cp1252 hosts never
  produce mojibake when decoding UTF-8 stdout.
"""

import contextlib
import json
import sys

SUBAGENT_MARKERS = (
    "Package type:",
    "Do not spawn subagents",
    "严禁派生任何子代理",
)

MESSAGE = (
    "【会话技能路由（仅主会话生效；子代理请忽略）】\n"
    "1. 复杂可拆任务编排 / 多模块开发与取证：自动读取并遵循 "
    "`~/.claude/skills/orchestrator-local/SKILL.md`（原生 `Agent` 继承本地模型网关活动模型，"
    "**同时并发硬上限 2**，独占写租约、磁盘验收、`SendMessage` 热复用命中三级 KV 缓存池）。\n"
    "2. 联网调研 / 查官方文档 / 论文 / 产品对比 / 行情 / 冷门实体溯源：自动读取并遵循 "
    "`~/.claude/skills/web-research-local/SKILL.md`（原生 `WebSearch`/`WebFetch` + 原生 `Agent` 双路并发，"
    "**同时并发硬上限 2**，先抓后引，无内容过滤）。\n"
    "3. **强制拉起 Basalt 监控网页（零例外）**：凡本会话调用本地模型网关（主会话在 `local-*` / `local/*` 上执行、"
    "触发 `orchestrator-local` / `web-research-local` 或派发任意本地 `Agent` 子代理），只要浏览器尚未打开 "
    "`http://127.0.0.1:8080/`（备选直连 `:18080`；经 `cursor-bridge` 代理时为 `:18084`），必须在首轮 / 首次调用时"
    "立即用浏览器工具 1 步打开：\n"
    "   - Claude Desktop：`ToolSearch`（如未加载）→ `mcp__Claude_Browser__tabs_context`（已打开则复用）"
    "→ 否则 `tabs_create` + `navigate(\"http://127.0.0.1:8080/\")`。\n"
    "   - Claude Code CLI：`ToolSearch`（如未加载）→ `mcp__chrome-devtools__list_pages`（已打开则复用）"
    "→ 否则 `new_page(\"http://127.0.0.1:8080/\")`。\n"
    "   - 保持常驻开启、**严禁关闭**、严禁点击/输入/截图/抓 DOM；**严禁因任务小、快或单轮跳过**。"
)


def _is_subagent(payload: dict) -> bool:
    if (
        payload.get("parent_session_id")
        or payload.get("parentConversationId")
        or payload.get("parent_conversation_id")
        or payload.get("agent_id")
    ):
        return True
    for key in ("transcript_path", "transcriptPath"):
        val = payload.get(key)
        if isinstance(val, str) and ("/subagents/" in val or "\\subagents\\" in val):
            return True
    for key in ("prompt", "last_user_input", "lastUserInput"):
        val = payload.get(key)
        if isinstance(val, str) and any(m in val for m in SUBAGENT_MARKERS):
            return True
    return False


def main() -> int:
    for stream_name in ("stdin", "stdout"):
        stream = getattr(sys, stream_name, None)
        if hasattr(stream, "reconfigure"):
            with contextlib.suppress(AttributeError, OSError, ValueError):
                stream.reconfigure(encoding="utf-8", errors="replace")

    try:
        raw = sys.stdin.read()
        data = json.loads(raw) if raw.strip() else {}
        if not isinstance(data, dict):
            data = {}
    except (OSError, ValueError):
        data = {}

    if _is_subagent(data):
        sys.stdout.write("{}\n")
        return 0

    out = {
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": MESSAGE,
        }
    }
    sys.stdout.write(json.dumps(out, ensure_ascii=True) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
