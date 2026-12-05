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

# Unregister and remove the staging bundle in dist/ so Launchpad / Spotlight only shows /Applications/LiteVideoWallpaper.app
LSREG="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
if [[ -x "$LSREG" ]]; then
    "$LSREG" -u "$SRC_APP" >/dev/null 2>&1 || true
fi
rm -rf "$SCRIPT_DIR/dist"
if [[ -x "$LSREG" ]]; then
    "$LSREG" -f "$DEST_APP" >/dev/null 2>&1 || true
fi

echo "Verifying signature on $DEST_APP..."
codesign --verify --deep --strict "$DEST_APP"

echo "Launching $DEST_APP..."
open -a "$DEST_APP"

echo "Installed and launched: $DEST_APP"
