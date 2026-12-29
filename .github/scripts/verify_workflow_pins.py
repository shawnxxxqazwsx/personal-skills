#!/usr/bin/env python3
"""Verify all external GitHub Actions `uses:` references are pinned to 40-char commit SHAs."""

from __future__ import annotations

import pathlib
import re
import sys

DEFAULT_WORKFLOWS_DIR = pathlib.Path(__file__).resolve().parents[1] / "workflows"
USES_RE = re.compile(r"^\s*(?:-\s+)?uses:\s*(.+?)\s*$")
BLOCK_SCALAR_RE = re.compile(r":\s*[|>][+-]?\d*(?:\s+#.*)?$")
SHA40_RE = re.compile(r"^[0-9a-f]{40}$")


def _strip_yaml_value(raw: str) -> str:
    """Strip surrounding quotes or trailing unquoted YAML comments from a scalar value."""
    value = raw.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        return value[1:-1].strip()
    if "#" in value:
        # Remove inline comment preceded by whitespace (e.g. "actions/checkout@<sha> # v7.0.1")
        value = re.split(r"\s+#", value, maxsplit=1)[0].strip()
    return value


def _is_exempt_uses(target: str) -> bool:
    """Exclude local composite/reusable workflow paths and Docker image references."""
    return target.startswith("./") or target.startswith("docker://")


def _is_pinned_to_sha(target: str) -> bool:
    """Return True iff target has an `@<40-char lowercase hex SHA>` ref."""
    if "@" not in target:
        return False
    action_path, ref = target.rsplit("@", 1)
    return bool(action_path) and bool(SHA40_RE.fullmatch(ref))


def check_workflow_file(path: pathlib.Path) -> tuple[int, list[str]]:
    """Scan a single workflow YAML file and return (checked_count, violations)."""
    checked = 0
    violations: list[str] = []
    in_block_scalar = False
    block_indent = 0

    lines = path.read_text(encoding="utf-8").splitlines()
    for lineno, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped:
            continue

        indent = len(line) - len(line.lstrip(" "))
        if in_block_scalar:
            if indent > block_indent:
                continue
            in_block_scalar = False

        if stripped.startswith("#"):
            continue

        match = USES_RE.match(line)
        if match:
            target = _strip_yaml_value(match.group(1))
            if target and not _is_exempt_uses(target):
                checked += 1
                if not _is_pinned_to_sha(target):
                    violations.append(
                        f"{path}:{lineno}: unpinned GitHub Action reference: {target!r} "
                        "(expected 40-character lowercase commit SHA)"
                    )
            continue

        if BLOCK_SCALAR_RE.search(line):
            in_block_scalar = True
            block_indent = indent

    return checked, violations


def collect_workflow_files(targets: list[str]) -> list[pathlib.Path]:
    """Resolve CLI target paths (files or directories) into sorted workflow YAML files."""
    roots = [pathlib.Path(t) for t in targets] if targets else [DEFAULT_WORKFLOWS_DIR]
    files: list[pathlib.Path] = []
    for root in roots:
        if root.is_file():
            files.append(root)
        elif root.is_dir():
            files.extend(
                sorted(
                    p
                    for p in root.iterdir()
                    if p.is_file() and p.suffix in (".yml", ".yaml")
                )
            )
        else:
            raise SystemExit(f"Error: workflow path does not exist: {root}")
    return files


def main(argv: list[str]) -> int:
    workflow_files = collect_workflow_files(argv)
    if not workflow_files:
        print("Error: no workflow YAML files found to verify.", file=sys.stderr)
        return 1

    total_checked = 0
    all_violations: list[str] = []
    for wf in workflow_files:
        checked, violations = check_workflow_file(wf)
        total_checked += checked
        all_violations.extend(violations)

    if all_violations:
        print(
            f"[FAIL] Found {len(all_violations)} unpinned GitHub Action reference(s):",
            file=sys.stderr,
        )
        for violation in all_violations:
            print(f"  - {violation}", file=sys.stderr)
        return 1

    print(
        f"[OK] Verified {total_checked} external GitHub Action reference(s) across "
        f"{len(workflow_files)} workflow file(s) are pinned to 40-character commit SHAs."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
