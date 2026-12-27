#!/usr/bin/env python3
"""Verify chlora-ui skill integrity: links, anchors, samples manifest, obsolete paths, and clara whitelist."""
import json
import pathlib
import re
import sys
import urllib.parse

SKILL_DIR = pathlib.Path(__file__).resolve().parents[1]
REFS_DIR = SKILL_DIR / "references"
SAMPLES_DIR = SKILL_DIR / "assets/samples"
MANIFEST_PATH = SAMPLES_DIR / "manifest.json"

FROZEN_SAMPLES_54 = [
    # themes (4)
    "themes/theme-light.png",
    "themes/theme-graphite.png",
    "themes/theme-slate.png",
    "themes/theme-carbon.png",
    # host-shell (7)
    "host-shell/topbar-and-shell.png",
    "host-shell/settings-modal.png",
    "host-shell/preset-library-modal.png",
    "host-shell/file-browser-modal.png",
    "host-shell/cheat-sheet-modal.png",
    "host-shell/quick-sidebar-open.png",
    "host-shell/quick-sidebar-animating.png",
    # draftroom-graph (11)
    "draftroom-graph/draftroom-graph-overview.png",
    "draftroom-graph/plugin-line-collapsed.png",
    "draftroom-graph/plugin-line-animating.png",
    "draftroom-graph/plugin-line-expanded.png",
    "draftroom-graph/node-bar-collapsed.png",
    "draftroom-graph/node-bar-expanded.png",
    "draftroom-graph/all-graphs-overview.png",
    "draftroom-graph/aoip-topology-drawer.png",
    "draftroom-graph/canvas-context-menu.png",
    "draftroom-graph/node-context-menu.png",
    "draftroom-graph/wire-context-menu.png",
    # draftroom-strip (3)
    "draftroom-strip/strip-multichannel.png",
    "draftroom-strip/strip-multimono.png",
    "draftroom-strip/strip-slot-menu.png",
    # draftroom-nodes (7)
    "draftroom-nodes/node-stack-card-and-editor.png",
    "draftroom-nodes/node-align-card-and-editor.png",
    "draftroom-nodes/node-lfo-card.png",
    "draftroom-nodes/node-router-matrix-editor.png",
    "draftroom-nodes/node-merge-snake-fanout.png",
    "draftroom-nodes/node-group-comment-pin.png",
    "draftroom-nodes/node-plugin-wrapper.png",
    # draftroom-ir-loader (4)
    "draftroom-ir-loader/ir-loader-card.png",
    "draftroom-ir-loader/ir-loader-waveform-editor.png",
    "draftroom-ir-loader/ir-loader-import-modal.png",
    "draftroom-ir-loader/ir-loader-distance-modal.png",
    # draftroom-analyzers (3)
    "draftroom-analyzers/analyzer-level-meter.png",
    "draftroom-analyzers/analyzer-nebula-jelly.png",
    "draftroom-analyzers/analyzer-spectrogram-lfe.png",
    # darkroom (5)
    "darkroom/darkroom-overview.png",
    "darkroom/darkroom-repair-denoise.png",
    "darkroom/darkroom-repair-fade.png",
    "darkroom/darkroom-playback-monitor.png",
    "darkroom/darkroom-node-menu.png",
    # audio-bridge (2)
    "audio-bridge/chloe-input-card-and-menu.png",
    "audio-bridge/device-io-card-and-submenu.png",
    # network-audio (2)
    "network-audio/webrtc-listener.png",
    "network-audio/aoip-node-cards.png",
    # meris (6)
    "meris/meris-step1-setup.png",
    "meris/meris-step2-measure.png",
    "meris/meris-step3-solve.png",
    "meris/meris-step4-verify.png",
    "meris/meris-step5-deploy.png",
    "meris/meris-advanced-popover.png",
]


def github_slug(heading: str) -> str:
    s = heading.strip().lower()
    s = re.sub(r"[`*_~]", "", s)
    # Remove punctuation except spaces, hyphens, word chars (including CJK)
    out = []
    for ch in s:
        if ch.isalnum() or ch in (" ", "-", "_") or "\u4e00" <= ch <= "\u9fff":
            out.append("-" if ch == " " else ch)
    return "".join(out)


def extract_anchors(md_path: pathlib.Path) -> set[str]:
    anchors = set()
    counts = {}
    for line in md_path.read_text(encoding="utf-8", errors="replace").splitlines():
        for am in re.finditer(r'<a\s+(?:id|name)=["\']([^"\']+)["\']', line):
            anchors.add(am.group(1))
        m = re.match(r"^#{1,6}\s+(.+?)\s*$", line)
        if m:
            base = github_slug(m.group(1))
            if base in counts:
                counts[base] += 1
                anchors.add(f"{base}-{counts[base]}")
            else:
                counts[base] = 0
                anchors.add(base)
    return anchors


def main():
    md_files = [SKILL_DIR / "SKILL.md"] + sorted(REFS_DIR.glob("*.md"))
    anchor_cache = {p: extract_anchors(p) for p in md_files}

    broken_links = []
    total_links = 0
    total_images = 0

    link_re = re.compile(r"(!?)\[[^\]]*\]\(([^)]+)\)")
    for md in md_files:
        text = md.read_text(encoding="utf-8", errors="replace")
        for lineno, line in enumerate(text.splitlines(), 1):
            for m in link_re.finditer(line):
                is_img = m.group(1) == "!"
                raw_target = m.group(2).strip().split()[0]
                if raw_target.startswith(("http://", "https://", "mailto:", "file://")):
                    continue
                total_links += 1
                if is_img:
                    total_images += 1
                target_path_str, _, anchor = raw_target.partition("#")
                target_path_str = urllib.parse.unquote(target_path_str)
                target_path = (md.parent / target_path_str).resolve() if target_path_str else md.resolve()
                if not target_path.exists():
                    broken_links.append(f"{md.relative_to(SKILL_DIR)}:{lineno} -> missing file `{raw_target}`")
                elif anchor and target_path.suffix.lower() == ".md":
                    anchors = anchor_cache.get(target_path) or extract_anchors(target_path)
                    if urllib.parse.unquote(anchor) not in anchors:
                        broken_links.append(f"{md.relative_to(SKILL_DIR)}:{lineno} -> missing anchor `#{anchor}` in `{target_path.name}`")

    # Check manifest & all 91 samples
    manifest_errors = []
    if not MANIFEST_PATH.exists():
        manifest_errors.append("Missing assets/samples/manifest.json")
        manifest_paths = []
    else:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        manifest_paths = [s["path"] for s in manifest.get("samples", [])]

    expected_count = 97
    missing_or_empty_png = []
    for p in manifest_paths:
        fp = SAMPLES_DIR / p
        if not fp.exists() or fp.stat().st_size == 0:
            missing_or_empty_png.append(p)

    # Ensure no DeNoise / Fade sample remnants in manifest or samples dir
    forbidden_sample_hits = [
        p for p in manifest_paths if "denoise" in p.lower() or "repair-fade" in p.lower()
    ]
    for fp in SAMPLES_DIR.rglob("*.png"):
        rel_p = str(fp.relative_to(SAMPLES_DIR))
        if (
            ("denoise" in rel_p.lower() or "repair-fade" in rel_p.lower())
            and rel_p not in forbidden_sample_hits
        ):
            forbidden_sample_hits.append(rel_p)

    # Check assets/reference-ui/ curated files (24 files + README.md, zero DeNoise/Fade)
    ref_ui_dir = SKILL_DIR / "assets/reference-ui"
    expected_ref_ui = [
        "README.md",
        "host/host-surface.css",
        "host/host-dark-themes.css",
        "host/host-quick-sidebar.css",
        "host/host-file-browser.css",
        "host/host-theme.js",
        "host/host-typography.js",
        "draftroom/host-stacked-canvas.css",
        "draftroom/host-aoip-topology.css",
        "draftroom/host-channel.css",
        "draftroom/host-strip-patch.css",
        "draftroom/host-stack.css",
        "draftroom/host-lfo.css",
        "draftroom/host-ir-loader.css",
        "draftroom/host-ir-distance.css",
        "draftroom/host-level-meter.css",
        "draftroom/host-nebula.css",
        "draftroom/host-nebula.js",
        "draftroom/host-spectrogram.css",
        "darkroom/host-file-graph.css",
        "darkroom/host-file-playback.css",
        "darkroom/host-file-monitor.css",
        "audio-bridge/host-chloe-input.css",
        "audio-bridge/host-device-io.css",
        "meris/host-meris.css",
    ]
    missing_ref_ui = [r for r in expected_ref_ui if not (ref_ui_dir / r).exists()]
    forbidden_ref_ui = [
        str(p.relative_to(ref_ui_dir))
        for p in (ref_ui_dir.rglob("*") if ref_ui_dir.exists() else [])
        if p.is_file() and ("denoise" in p.name.lower() or "repair-fade" in p.name.lower())
    ]

    # Check every sample in manifest is referenced by at least one references/*.md
    embedded_samples = set()
    for md in REFS_DIR.glob("*.md"):
        for em in re.finditer(r"assets/samples/([^)\s]+)", md.read_text(encoding="utf-8", errors="replace")):
            embedded_samples.add(em.group(1))
    unreferenced_samples = [p for p in manifest_paths if p not in embedded_samples]

    # Check obsolete JUCE file chooser paths & non-whitelisted clara
    obsolete_juce_hits = []
    clara_hits = []
    obsolete_re = re.compile(r"HostFileChooser|juce::FileChooser")
    clara_re = re.compile(r"\bclara\b", re.IGNORECASE)

    for md in md_files:
        for lineno, line in enumerate(md.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if obsolete_re.search(line):
                obsolete_juce_hits.append(f"{md.relative_to(SKILL_DIR)}:{lineno}: {line.strip()[:120]}")
            for _cm in clara_re.finditer(line):
                if "clara-node-current-design-20261007-v1" in line:
                    continue
                if "拼写" in line or "历史" in line or "typo" in line.lower() or "禁止" in line:
                    continue
                clara_hits.append(f"{md.relative_to(SKILL_DIR)}:{lineno}: {line.strip()[:120]}")

    report = {
        "md_files_checked": len(md_files),
        "total_local_links": total_links,
        "total_image_links": total_images,
        "broken_links": broken_links,
        "frozen_samples_expected": expected_count,
        "manifest_samples_count": len(manifest_paths),
        "missing_or_empty_png": missing_or_empty_png,
        "unreferenced_samples": unreferenced_samples,
        "forbidden_sample_hits": forbidden_sample_hits,
        "missing_ref_ui": missing_ref_ui,
        "forbidden_ref_ui": forbidden_ref_ui,
        "obsolete_juce_hits": obsolete_juce_hits,
        "non_whitelisted_clara_hits": clara_hits,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    ok = (
        not broken_links
        and not manifest_errors
        and len(manifest_paths) >= expected_count
        and not missing_or_empty_png
        and not unreferenced_samples
        and not forbidden_sample_hits
        and not missing_ref_ui
        and not forbidden_ref_ui
        and not obsolete_juce_hits
        and not clara_hits
    )
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
