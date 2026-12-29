#!/usr/bin/env bash
# Makes the setup for Windows from a finished program (scripts/app/build.sh in Git Bash). The program is only read.
#   scripts/app/make-win.sh [app folder]      default: build/kural-2/win32-x64
# -> build/packages/Kural-2.0.0-alpha.6-windows-x64-setup.exe (1.x's and Kural 2's updater take this one) and the list of parts.
# Needs Node (npm) and NSIS (makensis). Not signed: a certificate is used on Linux only (scripts/sign-win.sh), and Windows says
# "protected your PC" for a program without one. KURAL_PACKAGES: another folder for the result.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; case "${1:-}" in -h|--help) sed -n '2,7s/^# \{0,1\}//p' "$0"; exit 0 ;; esac
python3 -c '' >/dev/null 2>&1 || python3() { python "$@"; }      # (on Windows it is called python)
APP="$(cd "${1:-$ROOT/build/kural-2/win32-x64}" 2>/dev/null && pwd)" && [ -f "$APP/Kural.exe" ] || { echo "There is no built program: scripts/app/build.sh, or name its folder." >&2; exit 1; }
winpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
MAKENSIS=makensis; if ! command -v makensis >/dev/null 2>&1; then MAKENSIS="/c/Program Files (x86)/NSIS/makensis.exe"; [ -x "$MAKENSIS" ] || { echo "NSIS is missing (makensis)." >&2; exit 1; }; fi
VERSION="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1],encoding="utf-8"))["kural"]["version"])' "$APP/resources/app/product.json" | tr -d '\r')"
OUT="${KURAL_PACKAGES:-$ROOT/build/packages}"; mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"; SETUP="$OUT/Kural-$VERSION-windows-x64-setup.exe"
python3 -I "$ROOT/scripts/sbom.py" "$OUT/kural-$VERSION-windows-x64.cdx.json" --app-root "$APP/resources/app" --platform windows-x64
# A copy gets the icon and the name (resedit, from the lock file, without any install script; VSCodium's program is not changed twice)
S="$OUT/.stage"; rm -rf "$S"; mkdir "$S"; trap 'rm -rf "$S" || true' EXIT; cp -a "$APP" "$S/Kural"
(cd "$ROOT" && npm ci --ignore-scripts --no-audit --no-fund --silent >/dev/null)
node "$ROOT/scripts/win-exe.js" "$S/Kural/Kural.exe" "$ROOT/assets/kural-2/kural.ico" "$VERSION" Kural
echo "Making the setup, some minutes ..."
"$MAKENSIS" -V2 -DVERSION="$VERSION" -DSRC="$(winpath "$S/Kural")" -DICON="$(winpath "$ROOT/assets/kural-2/kural.ico")" -DOUT="$(winpath "$SETUP")" "$(winpath "$ROOT/installer/kural-2.nsi")"
echo "Built: $SETUP"
