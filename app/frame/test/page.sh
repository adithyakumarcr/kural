#!/usr/bin/env bash
# The AI's page in real Electron, without VS Code: app/frame/test/page.sh [name of a part …]. Needs a build in build/vscode-out (for its Electron), Xvfb, xdotool.
# Its websites are one small server on this computer under made-up names (*.example, arm.lan).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"; B="$(readlink -f "$APP/../build")"; R="${KURAL_TEST_RUN:-$B/run/frame-page}"; mkdir -p "$R/xdg" "$R/home"; chmod 700 "$R/xdg"
DISP="${KURAL_TEST_DISPLAY:-:93}"; PIDS=(); trap 'for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done' EXIT
if [ ! -x "$R/electron/codium" ]; then mkdir -p "$R/electron"; cp -al "$B/vscode-out/linux-x64/." "$R/electron/"; fi; rm -rf "$R/electron/resources/app" "$R/data"; ln -s "$HERE/page" "$R/electron/resources/app"
if ! xdpyinfo -display "$DISP" >/dev/null 2>&1; then Xvfb "$DISP" -screen 0 1600x1000x24 -ac >"$R/x.log" 2>&1 & PIDS+=($!); sleep 1; DISPLAY="$DISP" openbox >"$R/ob.log" 2>&1 & PIDS+=($!); sleep 0.5; fi
env -i HOME="$R/home" PATH="$PATH" DISPLAY="$DISP" XDG_RUNTIME_DIR="$R/xdg" LANG=en_GB.UTF-8 KURAL_APP="$APP" KURAL_PAGE_RUN="$R" ONLY="$*" timeout "${KURAL_TEST_TIME:-240}" dbus-run-session -- "$R/electron/codium" --no-sandbox --disable-gpu ${KURAL_TEST_SCALE:+--force-device-scale-factor=$KURAL_TEST_SCALE} >"$R/app.log" 2>&1 || true
grep -E "^(ok|BAD|==|     )" "$R/app.log" || true; if grep -qE "^BAD" "$R/app.log" || ! grep -q "^== end" "$R/app.log"; then tail -5 "$R/app.log"; exit 1; fi
