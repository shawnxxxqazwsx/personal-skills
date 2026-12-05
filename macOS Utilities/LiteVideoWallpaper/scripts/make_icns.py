#!/usr/bin/env python3
"""Extract the 256x256 PNG from Windows app.ico and build Resources/AppIcon.icns."""

from __future__ import annotations

import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"

ICONSET_SPECS = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024),
]


def extract_best_png(ico_path: Path) -> bytes:
    data = ico_path.read_bytes()
    if len(data) < 6:
        raise ValueError(f"Invalid ICO file (too small): {ico_path}")

    reserved, ico_type, count = struct.unpack_from("<HHH", data, 0)
    if reserved != 0 or ico_type != 1 or count < 1:
        raise ValueError(f"Unsupported ICO header in {ico_path}: reserved={reserved}, type={ico_type}, count={count}")

    best_entry: tuple[int, int, bytes] | None = None
    for idx in range(count):
        offset_entry = 6 + idx * 16
        if offset_entry + 16 > len(data):
            break
        raw_w, raw_h, _, _, _, bpp, size, offset = struct.unpack_from("<BBBBHHII", data, offset_entry)
        width = 256 if raw_w == 0 else raw_w
        height = 256 if raw_h == 0 else raw_h
        payload = data[offset : offset + size]
        if len(payload) != size or not payload.startswith(PNG_SIGNATURE):
            continue
        score = width * height
        if best_entry is None or (score, bpp) > (best_entry[0], best_entry[1]):
            best_entry = (score, bpp, payload)

    if best_entry is None:
        raise ValueError(f"No embedded PNG image found in {ico_path}")
    return best_entry[2]


def build_icns(ico_path: Path, out_icns: Path) -> None:
    if not ico_path.is_file():
        raise FileNotFoundError(f"Source icon not found: {ico_path}")

    for tool in ("sips", "iconutil"):
        if shutil.which(tool) is None:
            raise RuntimeError(f"Required macOS tool not found in PATH: {tool}")

    png_bytes = extract_best_png(ico_path)
    out_icns.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="litevideowallpaper_icns_") as tmp:
        tmp_dir = Path(tmp)
        src_png = tmp_dir / "source.png"
        src_png.write_bytes(png_bytes)

        iconset_dir = tmp_dir / "AppIcon.iconset"
        iconset_dir.mkdir()

        for filename, size in ICONSET_SPECS:
            dest_png = iconset_dir / filename
            subprocess.run(
                ["sips", "-z", str(size), str(size), str(src_png), "--out", str(dest_png)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )

        subprocess.run(
            ["iconutil", "-c", "icns", str(iconset_dir), "-o", str(out_icns)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )


def main() -> int:
    project_root = Path(__file__).resolve().parent.parent
    ico_path = (project_root / ".." / ".." / "Windows Utilities" / "LiteVideoWallpaper" / "app.ico").resolve()
    out_icns = project_root / "Resources" / "AppIcon.icns"

    build_icns(ico_path, out_icns)
    size_bytes = os.path.getsize(out_icns)
    print(f"Generated {out_icns} ({size_bytes} bytes) from {ico_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
