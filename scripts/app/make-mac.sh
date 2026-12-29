#!/usr/bin/env bash
# Makes what people download for the Mac from a finished, signed app (scripts/app/build.sh on a Mac). The app is only read.
#   scripts/app/make-mac.sh [Kural.app]      default: build/kural-2/darwin-arm64/Kural.app
# -> build/packages/Kural-2.0.0-alpha.6-macos-arm64.zip (the one 1.x's and Kural 2's updater take), the .dmg, and the list of parts.
# The names are 1.x's: Kural 2 takes the place of Kural 1.3 in Applications. Its data is its own.
# KURAL_PACKAGES: another folder for the result.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; case "${1:-}" in -h|--help) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 0 ;; esac
APP="$(cd "${1:-$ROOT/build/kural-2/darwin-arm64/Kural.app}" 2>/dev/null && pwd -P)" || { echo "There is no built app: scripts/app/build.sh, or name it." >&2; exit 1; }
. "$ROOT/extension/lib/mac-swap.sh"      # the same look at the app as the updater's: what it would refuse is not packed
kural_app_ok "$APP" && [ "$(basename "$APP")" = Kural.app ] || { echo "$APP is not a whole Kural.app: ${kural_why:-its name}" >&2; exit 1; }
codesign --verify --deep --strict "$APP"
VERSION="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["kural"]["version"])' "$APP/Contents/Resources/app/product.json")"
OUT="${KURAL_PACKAGES:-$ROOT/build/packages}"; mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd -P)"; F="$OUT/Kural-$VERSION-macos-arm64"
R="$(mktemp -d "$OUT/.stage.XXXXXX")"; trap 'rm -rf "$R"' EXIT
python3 -I "$ROOT/scripts/sbom.py" "$OUT/kural-$VERSION-macos-arm64.cdx.json" --app-root "$APP/Contents/Resources/app" --platform macos-arm64
echo "Zipping ..."; (cd "$(dirname "$APP")" && zip -qry -X "$R/k.zip" Kural.app)      # -y keeps the links inside the app
mv "$R/k.zip" "$F.zip"; echo "Built: $F.zip"
if command -v hdiutil >/dev/null 2>&1; then
  echo "Making the .dmg ..."; mkdir "$R/dmg"; ditto "$APP" "$R/dmg/Kural.app"; ln -s /Applications "$R/dmg/Applications"
  # (GitHub's Macs sometimes say "Resource busy" the first time)
  for i in 1 2 3; do rm -f "$F.dmg"; if hdiutil create -quiet -volname Kural -srcfolder "$R/dmg" -fs HFS+ -format UDZO "$F.dmg"; then break; fi; [ "$i" != 3 ] || exit 1; sleep $((i * 5)); done
  echo "       $F.dmg"
fi
