# Repository Development & Verification Guide

This file documents local setup, linting, permission, and security guardrail checks for contributors and coding agents working on `personal-skills`.

> **Note:** Antigravity runtime routing rules live separately in `antigravity-auto-routing/rules/AGENTS.md` and must remain isolated from this repository development guide. Keep `Gemini/`, `Claude/`, and `antigravity-auto-routing/install.sh` strictly isolated per `README.md`.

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

### Python Unit Tests

When modifying Python scripts under `Gemini/chlora-operation/scripts` or `Gemini/pigora-eq/scripts`, run their unit test suites:

```bash
python3 -m unittest discover -s Gemini/chlora-operation/scripts -p "test_*.py" -v
python3 -m unittest discover -s Gemini/pigora-eq/scripts -p "test_*.py" -v
```
