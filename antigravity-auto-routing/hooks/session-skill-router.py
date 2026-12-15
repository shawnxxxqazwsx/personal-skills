#!/usr/bin/env python3
"""Stateless Antigravity SessionStart skill router (orchestrator / web-research)."""

import json
import sys

SUBAGENT_MARKERS = (
    "Package type:",
    "Do not spawn subagents",
    "严禁派生任何子代理",
)

MESSAGE = (
    "【会话技能路由（仅主会话生效；若你是子代理或 swarm worker 请忽略）】"
    "在开始处理会话任务前，请根据当前会话内容自动判断是否需要调用技能：\n"
    "1. 多模块开发、复杂重构、排障、并行测试/审查等可拆解任务：自动读取并遵循 "
    "`~/.gemini/config/plugins/cursor-skills/skills/orchestrator/SKILL.md`"
    "（排除一切 Magpie 反代模型；按能力匹配协同：原生 Gemini 攻坚核心/高难模块 + Qwen4 "
    "分担有界切片/测试/工具链）。\n"
    "2. 外部技术文档/API/论文查证、产品对比、市场调研或需要多源实时联网核验的任务：自动读取并遵循 "
    "`~/.gemini/config/plugins/cursor-skills/skills/web-research/SKILL.md`。\n"
    "3. 简单问答、单点小改动或紧耦合单模块任务可直接执行（Light N=0 限改 <=4 文件且主代理自读 "
    "<=5 业务源码，也可读 `orchestrator/SKILL.md` 将配套单测/脚本/<=3 文件有界小改分担给 Qwen4；"
    "中途一旦主代理自读 >5 业务源码、>4 文件待改或 >=2 独立假设/模块，立即停手读取 "
    "`orchestrator/SKILL.md` 升级编排；UI 遵循分级门禁：UI-S 与有基准 UI-M 免 `@ui-carbon`，"
    "仅无基准 UI-M 与 UI-L 派 `@ui-carbon`）。\n"
    "4. 【Qwen4 监控网页强制拉起（零例外）】凡本会话调用任意 `qwen4*`（`magpie_agent` / "
    "`magpie_agent_batch` / `magpie_chat`）或启动 `qwen4-pool.sh up|hunt`，若本会话右侧栏尚未打开"
    "对应监控页，必须在首次调用 `qwen4*` 的同一回合并行用 `invoke_subagent(TypeName=\"browser\", "
    "Model=\"flash\")` 1 步打开（Basalt 优先）：凡用到本地 Qwen4（含默认 `qwen4` / `qwen4-pool` / "
    "`local/qwen4`、显式 `qwen4-local` / `pc-qwen4` 及本地+Colab 混合并发）一律优先打开 "
    "`http://127.0.0.1:18084/`（`Role: \"Basalt Throughput Monitor\"`）；仅当实际用到 Colab"
    "（显式 `qwen4-colab`/`colab/qwen4`、`qwen4-pool.sh up|hunt` 或真实仅命中 Colab 节点且未走本地）"
    "且本会话未走本地时才打开 `http://127.0.0.1:18085/`（`Role: \"Colab Qwen4 Cluster Monitor\"`）。"
    "单实例复用：已开 `18084` 后不切走为 `18085`；若先因纯 Colab 开了 `18085` 后用到本地，"
    "通过 `send_message` 复用同一 `browser` 1 步切到 `18084`（禁开第 2 个），完后保持 `idle` "
    "禁 `kill`、零点击/零截图/禁外部浏览器，严禁因任务小/快/单次而跳过。"
)


def _is_subagent(payload: dict) -> bool:
    if payload.get("parentConversationId") or payload.get("parent_conversation_id"):
        return True
    for key in ("transcriptPath", "transcript_path"):
        val = payload.get(key)
        if isinstance(val, str) and "/subagents/" in val:
            return True
    for key in ("lastUserInput", "last_user_input"):
        val = payload.get(key)
        if isinstance(val, str) and any(m in val for m in SUBAGENT_MARKERS):
            return True
    return False


def main() -> int:
    try:
        raw = sys.stdin.read()
        data = json.loads(raw) if raw.strip() else {}
        if not isinstance(data, dict):
            data = {}
    except Exception:
        data = {}

    if _is_subagent(data):
        sys.stdout.write("{}\n")
        return 0

    out = {"injectSteps": [{"systemMessage": {"systemMessage": MESSAGE}}]}
    sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
