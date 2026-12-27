#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP_ROOT="${TMPDIR:-/tmp}"
TMP_ROOT="${TMP_ROOT%/}"
BUILD_PATH="$(mktemp -d "${TMP_ROOT}/litevideowallpaper-macos-build.XXXXXX")"
cleanup() {
    rm -rf "$BUILD_PATH"
}
trap cleanup EXIT
DIST_DIR="$SCRIPT_DIR/dist"
APP_BUNDLE="$DIST_DIR/LiteVideoWallpaper.app"
ICNS_PATH="$SCRIPT_DIR/Resources/AppIcon.icns"
INFO_PLIST="$SCRIPT_DIR/Resources/Info.plist"
WIN_ICO="$SCRIPT_DIR/../../Windows Utilities/LiteVideoWallpaper/app.ico"

if [[ ! -f "$ICNS_PATH" ]] || [[ -f "$WIN_ICO" && "$WIN_ICO" -nt "$ICNS_PATH" ]]; then
    echo "Generating AppIcon.icns..."
    python3 "$SCRIPT_DIR/scripts/make_icns.py"
fi

echo "Building LiteVideoWallpaper (release) via $BUILD_PATH..."
swift build -c release --package-path "$SCRIPT_DIR" --build-path "$BUILD_PATH"

BIN_DIR="$(swift build -c release --package-path "$SCRIPT_DIR" --build-path "$BUILD_PATH" --show-bin-path)"
BIN_PATH="$BIN_DIR/LiteVideoWallpaper"

if [[ ! -x "$BIN_PATH" ]]; then
    echo "Error: compiled binary not found at $BIN_PATH" >&2
    exit 1
fi

echo "Assembling $APP_BUNDLE..."
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"

cp "$BIN_PATH" "$APP_BUNDLE/Contents/MacOS/LiteVideoWallpaper"
chmod +x "$APP_BUNDLE/Contents/MacOS/LiteVideoWallpaper"
cp "$INFO_PLIST" "$APP_BUNDLE/Contents/Info.plist"
cp "$ICNS_PATH" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
printf 'APPL????' > "$APP_BUNDLE/Contents/PkgInfo"

if [[ -n "${CODESIGN_IDENTITY:-}" ]]; then
    echo "Signing $APP_BUNDLE with identity: $CODESIGN_IDENTITY (hardened runtime + timestamp)..."
    codesign --force --deep --options runtime --timestamp --sign "$CODESIGN_IDENTITY" "$APP_BUNDLE"
else
    echo "Signing $APP_BUNDLE (ad-hoc)..."
    codesign --force --deep --sign - "$APP_BUNDLE"
fi
codesign --verify --deep --strict "$APP_BUNDLE"

echo "Build complete: $APP_BUNDLE"
