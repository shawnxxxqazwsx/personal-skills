#!/usr/bin/env python3
"""Serve this skill's design atlas and offline live samples on loopback."""
import argparse
import http.server
import pathlib
import posixpath
import urllib.parse

SKILL_DIR = pathlib.Path(__file__).resolve().parents[1]
ASSETS_DIR = SKILL_DIR / "assets"
ATLAS_DIR = ASSETS_DIR / "atlas"
SAMPLES_DIR = ASSETS_DIR / "samples"


class AtlasRequestHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        parsed = urllib.parse.urlsplit(path).path
        clean = posixpath.normpath(urllib.parse.unquote(parsed))
        parts = [p for p in clean.split("/") if p and p not in (".", "..")]
        if parts and parts[0] == "samples":
            base = SAMPLES_DIR
            parts = parts[1:]
        elif len(parts) >= 2 and parts[0] == "assets" and parts[1] == "samples":
            base = SAMPLES_DIR
            parts = parts[2:]
        else:
            base = ATLAS_DIR
        target = base
        for part in parts:
            target = target / part
        return str(target)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=17869)
    args = parser.parse_args()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), AtlasRequestHandler)
    print(f"Chlora UI atlas: http://127.0.0.1:{args.port}/index.html", flush=True)
    print(f"Live samples:    http://127.0.0.1:{args.port}/index.html#samples", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
