#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="LiteVideoWallpaper.app"
SRC_APP="$SCRIPT_DIR/dist/$APP_NAME"
DEST_APP="/Applications/$APP_NAME"

"$SCRIPT_DIR/build.sh"

if [[ ! -d "$SRC_APP" ]]; then
    echo "Error: build output not found at $SRC_APP" >&2
    exit 1
fi

if pgrep -x "LiteVideoWallpaper" >/dev/null 2>&1; then
    echo "Stopping running LiteVideoWallpaper instance..."
    pkill -x "LiteVideoWallpaper" || true
    sleep 0.5
fi

echo "Installing to $DEST_APP..."
rm -rf "$DEST_APP"
ditto "$SRC_APP" "$DEST_APP"

echo "Verifying signature on $DEST_APP..."
codesign --verify --deep --strict "$DEST_APP"

echo "Launching $DEST_APP..."
open -a "$DEST_APP"

echo "Installed and launched: $DEST_APP"
