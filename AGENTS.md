# AGENTS.md

Repository verification guide for contributors and coding agents. Every command below mirrors a check in `.github/workflows/ci.yml` and `.github/workflows/lint-and-guardrails.yml` and must exit with code `0` before pushing changes.

This file documents local setup, linting, permission, and security guardrail checks for contributors and coding agents working on `personal-skills`.

> **Note:** Antigravity runtime routing rules live separately in `antigravity-auto-routing/rules/AGENTS.md` and must remain isolated from this repository development guide. Keep `Gemini/`, `Claude/`, and `antigravity-auto-routing/install.sh` strictly isolated per `README.md`.

## CI Parity Overview

| CI Job | Runner | Scope |
|---|---|---|
| `ubuntu` | `ubuntu-latest` | GitHub Actions SHA-pinning check, 60 Python unit tests, `chlora-ui` integrity check, 3 Node.js validators, `antigravity-auto-routing` JSON & `SessionStart` hook self-tests |
| `macos` | `macos-latest` | `macOS Utilities/LiteVideoWallpaper` SwiftPM test suite (42 XCTest methods) |
| `windows` | `windows-latest` | `Windows Utilities/LiteVideoWallpaper` `.NET Framework 4.x` `csc.exe` build (`dist\LiteVideoWallpaper.exe`, `dist\LiteVideoWallpaper.exe.sha256`) |
| `lint-and-guardrails` | `ubuntu-latest` | `pre-commit` hooks (`gitleaks`, large-file, shebang, Ruff, ShellCheck, PSScriptAnalyzer, artifact guards) and full-diff `gitleaks` scan |

---

## 1. Ubuntu / Cross-Platform Checks

Run from the repository root. Requires Python 3 (`python3`) and Node.js (`node`).

### Python Unit Tests (60 tests)

```bash
# Gemini/chlora-operation/scripts (14 tests)
(cd Gemini/chlora-operation/scripts && python3 -m unittest discover -v)

# Gemini/pigora-eq/scripts (46 tests)
(cd Gemini/pigora-eq/scripts && python3 -m unittest discover -v)
```

Equivalent root-relative form (as in PR #3):

```bash
python3 -m unittest discover -s Gemini/chlora-operation/scripts -p "test_*.py" -v
python3 -m unittest discover -s Gemini/pigora-eq/scripts -p "test_*.py" -v
```

### Workflow SHA-Pinning Verification

```bash
# Verify all external GitHub Actions uses: entries are pinned to 40-char commit SHAs
python3 .github/scripts/verify_workflow_pins.py
```

### Skill Integrity & Node.js Validators

```bash
# chlora-ui skill integrity checker
python3 Gemini/chlora-ui/scripts/verify_skill_integrity.py

# onetake motion tests
node Gemini/onetake/scripts/test_motion.js

# lieflat-charts template validator
node Gemini/lieflat-charts/scripts/validate.mjs

# web-craft GLSL shader linter
node Gemini/web-craft/assets/objects/_print-core/lint-glsl.mjs
```

### Antigravity Auto-Routing Manifest & `SessionStart` Hook Self-Tests

Mirrors `antigravity-auto-routing/install.sh` lines 132–173 without mutating `$HOME`:

```bash
(
  cd antigravity-auto-routing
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
    raise SystemExit(
        f"Main-session hook self-test failed: missing injectSteps in {proc_main.stdout!r}"
    )
serialized = json.dumps(main_data, ensure_ascii=False)
for required in ("orchestrator/SKILL.md", "web-research/SKILL.md"):
    if required not in serialized:
        raise SystemExit(
            f"Main-session hook self-test failed: missing {required!r}"
        )

# Test 2: Subagent ({"parentConversationId":"test"}) must suppress injection with {}
proc_sub = subprocess.run(
    [sys.executable, "./hooks/session-skill-router.py"],
    input='{"parentConversationId":"test"}',
    text=True,
    capture_output=True,
    check=True,
)
if proc_sub.stdout.strip() != "{}":
    raise SystemExit(
        f"Subagent hook self-test failed: expected '{{}}', got {proc_sub.stdout!r}"
    )

print("[OK] Hook self-tests passed (main-session injectSteps + subagent '{}' suppression).")
PY
)
```

---

## 2. macOS Checks (`macos-latest`)

Requires macOS 13+ with Swift 5.9+ toolchain:

```bash
(cd "macOS Utilities/LiteVideoWallpaper" && swift test)
```

Covers all 42 XCTest methods in `LiteVideoWallpaperTests` (`ConfigAndDisplayTests`, `SeamlessLoopEngineTests`, `VideoBakerTests`, `UIRenderingRegressionTests`).

---

## 3. Windows Checks (`windows-latest`)

Requires Windows with built-in `.NET Framework 4.x` (`%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`) and PowerShell:

```powershell
$ErrorActionPreference = 'Stop'
Set-Location "Windows Utilities\LiteVideoWallpaper"
& ".\build.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (-not (Test-Path "dist\LiteVideoWallpaper.exe")) {
  throw "Expected dist\LiteVideoWallpaper.exe was not produced."
}
if (-not (Test-Path "dist\LiteVideoWallpaper.exe.sha256")) {
  throw "Expected dist\LiteVideoWallpaper.exe.sha256 was not produced."
}
```

---

## Security & Hygiene Redlines

Per `README.md` and `Gemini/orchestrator/references/verification.md`, the following are strictly forbidden from commits and public pushes:

- Secrets, API keys, tokens, credentials, and private key blocks (`gitleaks`, `detect-private-key`)
- Environment and local cache artifacts: `.env`, `*.env`, `.DS_Store`, `__pycache__/`, `*.pyc`, `*.pyo` (`forbid-env-and-cache-artifacts`)
- Files larger than 50 MB (`check-added-large-files --maxkb=51200`)
- Executable/shebang mismatches (`check-shebang-scripts-are-executable`, `check-executables-have-shebangs`, Ruff `EXE001`)

## Local Setup

Install `pre-commit` and activate the git hook once per clone:

```bash
pip install pre-commit
pre-commit install
```

For PowerShell static analysis (`PSScriptAnalyzer`), install PowerShell (`pwsh`) and the `PSScriptAnalyzer` module:

```powershell
Install-Module -Name PSScriptAnalyzer -Scope CurrentUser -Force
```

## Verification Commands (CI Parity)

Run the full hook suite before committing or opening a pull request. This matches `.github/workflows/lint-and-guardrails.yml`:

```bash
pre-commit run --all-files --show-diff-on-failure
```

### Standalone Linter & Security Commands

All standalone commands share the root configuration files (`ruff.toml`, `.shellcheckrc`, `.pre-commit-config.yaml`):

```bash
# Python lint + shebang permission checks (uses root ruff.toml)
ruff check .

# Shell script lint (uses root .shellcheckrc)
shellcheck --severity=style antigravity-auto-routing/install.sh \
  "macOS Utilities/LiteVideoWallpaper/build.sh" \
  "macOS Utilities/LiteVideoWallpaper/install.sh"

# PowerShell static analysis (strict: Error, Warning, Information)
pwsh -NoProfile -NonInteractive -Command '
  $findings = Invoke-ScriptAnalyzer -Path "Windows Utilities/LiteVideoWallpaper" -Recurse -Severity Error,Warning,Information
  if ($findings) { $findings | Format-Table -AutoSize; exit 1 }
'

# Secret scan across current working tree or commit range
gitleaks dir --verbose --redact .
```

Linters covered: Ruff (Python, `ruff.toml`), ShellCheck (Shell, `.shellcheckrc`, `--severity=style`), PSScriptAnalyzer (PowerShell, via `pwsh`/`Invoke-ScriptAnalyzer`).

---

## Guardrails

- **Strict failure**: All commands must fail on any non-zero exit code; do not ignore failures or skip suites.
- **Preserve assertions**: Do not remove, disable, or weaken existing test assertions or validation checks.
- **No `$HOME` mutation in automated checks**: Do not run `antigravity-auto-routing/install.sh` directly against `$HOME` in CI or automated verification.
- **Least-privilege CI**: Keep `.github/workflows/ci.yml` and `.github/workflows/lint-and-guardrails.yml` scoped to `permissions: contents: read` with no write permissions or secrets.
- **50MB safety redline**: No file larger than 50 MB (`--maxkb=51200`) may be committed; enforce via `pre-commit` `check-added-large-files`.
