#!/usr/bin/env python3
"""Freeze the current modular UI into an offline, recording-only design laboratory."""
import argparse
import datetime
import hashlib
import json
import pathlib

root = pathlib.Path(__file__).resolve().parents[4]
skill = pathlib.Path(__file__).resolve().parents[1]

MODULAR_UI_DIRS = [
    "host/web-shell/ui",
    "draftroom/graph/ui",
    "draftroom/strip/ui",
    "draftroom/nodes/ui",
    "draftroom/ir-loader/ui",
    "draftroom/analyzers/common/ui",
    "draftroom/analyzers/level-meter/ui",
    "draftroom/analyzers/nebula/ui",
    "draftroom/analyzers/spectrogram/ui",
    "darkroom/workspace/ui",
    "darkroom/sources/ui",
    "darkroom/playback-monitor/ui",
    "darkroom/repair/ui",
    "audio-bridge/chloe-host/ui",
    "audio-bridge/device-io/ui",
    "meris/ui",
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=pathlib.Path, default=root)
    parser.add_argument("--date", default=datetime.date.today().isoformat())
    args = parser.parse_args()

    src = args.repo / "host/web-shell/ui"
    dst = skill / "assets/atlas/source-ui"
    html = (src / "host-surface.html").read_text(encoding="utf-8")
    ending = "})();\n</script>\n</body>"
    assert ending in html, "Production surface closure changed: inspect before exposing the laboratory."
    dst.mkdir(parents=True, exist_ok=True)
    files = {}

    for rel_dir in MODULAR_UI_DIRS:
        mod_dir = args.repo / rel_dir
        if not mod_dir.exists():
            continue
        for p in sorted(mod_dir.rglob("*")):
            if not p.is_file():
                continue
            relative = p.relative_to(mod_dir)
            target = dst / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            data = p.read_bytes()
            target.write_bytes(data)
            files[f"{rel_dir}/{relative}"] = hashlib.sha256(data).hexdigest()

    html = html.replace("<head>", '<head>\n<script src="../lab-init.js"></script>', 1)
    expose = """window.chloraUiLabSource={
 markup:graphNodeInnerMarkup,metrics:graphNodeMetrics,helpers:fileGraphUiHelpers,
 create:createGraphNodeElement,update:updateGraphNodeElement,
 setBrowser:setBrowserCollapsed,render:renderGraph,
 getState:function(){return state;},setState:function(s){state=Object.assign(state,s);},
 setThumb:setChannelThumb
};\n"""
    html = html.replace(ending, expose + ending, 1)
    html = html.replace("</body>", '<script src="../motion-specs.js"></script><script src="../lab-runtime.js"></script>\n</body>', 1)
    (dst / "lab.html").write_text(html, encoding="utf-8")
    manifest = {
        "date": args.date,
        "scope": "Modular CHLORA_HOST_UI_DIRS (16 dirs); Device Input, Device Output and Analyzer excluded as design references",
        "layer": "Frozen working-tree CSS/HTML/JS; authored fixture data; recording backend; no engine, files, audio or native changes",
        "sourceRoot": str(src),
        "modularDirs": MODULAR_UI_DIRS,
        "files": files,
        "previousSnapshot": "history/20261029/provenance.json",
        "palettePolicy": "Existing approved palette retained; snapshot refresh is documentation, not a regenerated test expectation.",
        "labTransform": "Inject recording-only backend and expose source functions; no production file edits",
    }
    (skill / "assets/atlas/provenance.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"snapshot": str(dst), "files": len(files), "bytes": sum(p.stat().st_size for p in dst.rglob("*") if p.is_file())}))


if __name__ == "__main__":
    main()
