#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

TARGET_DIR="$HOME/.gemini/config/plugins/cursor-skills"
ONLY_ROUTING=0

usage() {
  cat <<'EOF'
Usage: install.sh [OPTIONS]

Idempotently install the Antigravity auto-routing suite and Gemini skills.

Options:
  --only-routing   Install only orchestrator + web-research skills alongside
                   plugin.json, hooks.json, session-skill-router.py, and AGENTS.md
  --target <dir>   Override target plugin directory
                   (default: $HOME/.gemini/config/plugins/cursor-skills)
  -h, --help       Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --only-routing)
      ONLY_ROUTING=1
      shift
      ;;
    --target)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "[ERROR] --target requires a non-empty directory argument." >&2
        usage >&2
        exit 1
      fi
      TARGET_DIR="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ -z "$TARGET_DIR" || "$TARGET_DIR" == "/" ]]; then
  echo "[ERROR] Refusing invalid target directory: '$TARGET_DIR'" >&2
  exit 1
fi

for req in \
  "$SCRIPT_DIR/plugin.json" \
  "$SCRIPT_DIR/hooks.json" \
  "$SCRIPT_DIR/hooks/session-skill-router.py" \
  "$SCRIPT_DIR/rules/AGENTS.md" \
  "$REPO_ROOT/Gemini/orchestrator/SKILL.md" \
  "$REPO_ROOT/Gemini/web-research/SKILL.md"; do
  if [[ ! -f "$req" ]]; then
    echo "[ERROR] Missing required source file: $req" >&2
    exit 1
  fi
done

if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] python3 is required to run hook self-tests and Antigravity SessionStart routing." >&2
  exit 1
fi

mkdir -p "$TARGET_DIR/hooks" "$TARGET_DIR/rules" "$TARGET_DIR/skills"

install_file() {
  local src="$1"
  local dst="$2"
  # Unlink symlinked destination first so GNU/BSD cp never writes through a symlink target.
  if [[ -L "$dst" ]]; then
    rm "$dst"
  fi
  cp -f "$src" "$dst"
}

install_file "$SCRIPT_DIR/plugin.json" "$TARGET_DIR/plugin.json"
install_file "$SCRIPT_DIR/hooks.json" "$TARGET_DIR/hooks.json"
install_file "$SCRIPT_DIR/hooks/session-skill-router.py" "$TARGET_DIR/hooks/session-skill-router.py"
chmod +x "$TARGET_DIR/hooks/session-skill-router.py"
install_file "$SCRIPT_DIR/rules/AGENTS.md" "$TARGET_DIR/rules/AGENTS.md"

SKILLS=()
if [[ "$ONLY_ROUTING" -eq 1 ]]; then
  SKILLS=("orchestrator" "web-research")
else
  while IFS= read -r dir; do
    [[ -d "$dir" ]] || continue
    SKILLS+=("$(basename "$dir")")
  done < <(find "$REPO_ROOT/Gemini" -mindepth 1 -maxdepth 1 -type d | sort)
fi

if [[ "${#SKILLS[@]}" -eq 0 ]]; then
  echo "[ERROR] No skills found to install." >&2
  exit 1
fi

INSTALLED_SKILLS=()
for skill_name in "${SKILLS[@]}"; do
  if [[ -z "$skill_name" || "$skill_name" == *"/"* || "$skill_name" == *".."* ]]; then
    echo "[ERROR] Invalid skill name: '$skill_name'" >&2
    exit 1
  fi
  src_skill="$REPO_ROOT/Gemini/$skill_name"
  dest_skill="$TARGET_DIR/skills/$skill_name"
  if [[ ! -d "$src_skill" ]]; then
    echo "[ERROR] Source skill directory not found: $src_skill" >&2
    exit 1
  fi
  # Unlink symlinked skill entries before copying so we never write through a symlink target.
  if [[ -L "$dest_skill" ]]; then
    rm "$dest_skill"
  fi
  mkdir -p "$dest_skill"
  cp -Rf "$src_skill/." "$dest_skill/"
  INSTALLED_SKILLS+=("$skill_name")
done

echo "[OK] Installed plugin files to: $TARGET_DIR"
echo "[OK] Installed ${#INSTALLED_SKILLS[@]} skill(s): ${INSTALLED_SKILLS[*]}"

# Self-test 1 & 2: validate manifests and run SessionStart hook from $TARGET_DIR
(
  cd "$TARGET_DIR"
  python3 - <<'PY'
import json
import subprocess
import sys

for manifest in ("plugin.json", "hooks.json"):
    with open(manifest, "r", encoding="utf-8") as f:
        json.load(f)

# Test 1: Main session ({}) must emit injectSteps containing both skill paths
proc_main = subprocess.run(
    [sys.executable, "./hooks/session-skill-router.py"],
    input="{}",
    text=True,
    capture_output=True,
    check=True,
)
main_data = json.loads(proc_main.stdout)
if not isinstance(main_data, dict) or not main_data.get("injectSteps"):
    raise SystemExit(f"Main-session hook self-test failed: missing injectSteps in {proc_main.stdout!r}")
serialized = json.dumps(main_data, ensure_ascii=False)
for required in ("orchestrator/SKILL.md", "web-research/SKILL.md"):
    if required not in serialized:
        raise SystemExit(f"Main-session hook self-test failed: missing {required!r}")

# Test 2: Subagent ({"parentConversationId":"test"}) must suppress injection with {}
proc_sub = subprocess.run(
    [sys.executable, "./hooks/session-skill-router.py"],
    input='{"parentConversationId":"test"}',
    text=True,
    capture_output=True,
    check=True,
)
if proc_sub.stdout.strip() != "{}":
    raise SystemExit(f"Subagent hook self-test failed: expected '{{}}', got {proc_sub.stdout!r}")

print("[OK] Hook self-tests passed (main-session injectSteps + subagent '{}' suppression).")
PY
)

# Read-only check of $HOME/.gemini/config/config.json
CONFIG_JSON="$HOME/.gemini/config/config.json"
if [[ -f "$CONFIG_JSON" ]]; then
  python3 - "$CONFIG_JSON" <<'PY'
import json
import sys

path = sys.argv[1]
try:
    with open(path, "r", encoding="utf-8") as f:
        cfg = json.load(f)
except Exception as exc:
    print(f"[WARN] Could not parse {path} (read-only check skipped): {exc}")
    raise SystemExit(0)

plugins = cfg.get("plugins") if isinstance(cfg, dict) else None
if not isinstance(plugins, dict):
    plugins = {}

cs_cfg = plugins.get("cursor-skills")
if isinstance(cs_cfg, dict) and cs_cfg.get("enabled") is False:
    print(
        f"[WARN] {path} has plugins.cursor-skills.enabled = false; "
        "enable it (or remove the disabled flag) so Antigravity loads the plugin."
    )
else:
    print(f"[OK] Read-only check: cursor-skills is not disabled in {path}.")

swarm_cfg = plugins.get("swarm")
if not (isinstance(swarm_cfg, dict) and swarm_cfg.get("enabled") is True):
    print(
        f"[WARN] {path} does not have plugins.swarm.enabled = true; "
        "enable swarm in Antigravity settings so multi-agent orchestration works."
    )
else:
    print(f"[OK] Read-only check: plugins.swarm.enabled = true in {path}.")
PY
else
  echo "[INFO] $CONFIG_JSON not found (fresh environment); ensure Antigravity has Swarm enabled after first launch."
fi
