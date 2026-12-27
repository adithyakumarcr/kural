#!/usr/bin/env bash
# The overlay's proof without VS Code: app/frame/test/lift.sh [--wayland]. Needs a build in build/vscode-out (for its Electron).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$HERE/../.." && pwd)"; B="$(readlink -f "$APP/../build")"; R="$B/run/frame-lift"; mkdir -p "$R/xdg"; chmod 700 "$R/xdg"
DISP="${KURAL_TEST_DISPLAY:-:91}"; WAY=""; [ "${1:-}" = --wayland ] && { WAY=1; DISP="${KURAL_TEST_WAYLAND_DISPLAY:-:92}"; }; EXTRA=(); PIDS=(); trap 'for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done' EXIT
if [ ! -x "$R/electron/codium" ]; then mkdir -p "$R/electron"; cp -al "$B/vscode-out/linux-x64/." "$R/electron/"; rm -rf "$R/electron/resources/app"; ln -s "$HERE/lift" "$R/electron/resources/app"; fi
if ! xdpyinfo -display "$DISP" >/dev/null 2>&1; then Xvfb "$DISP" -screen 0 1600x1000x24 -ac >"$R/x.log" 2>&1 & PIDS+=($!); sleep 1; [ -n "$WAY" ] || { DISPLAY="$DISP" openbox >"$R/ob.log" 2>&1 & PIDS+=($!); sleep 0.5; }; fi
export XDG_RUNTIME_DIR="$R/xdg"; W=""
# Weston in an X server without a window manager lies at 0,0, so the points of the test fit
if [ -n "$WAY" ]; then DISPLAY="$DISP" weston --backend=x11 --shell=kiosk --width=1600 --height=1000 --socket=kural-lift --idle-time=0 >"$R/weston.log" 2>&1 & PIDS+=($!); sleep 1.5; EXTRA=(--ozone-platform=wayland); W="WAYLAND_DISPLAY=kural-lift"; fi
env -i HOME="$HOME" PATH="$PATH" DISPLAY="$DISP" XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" $W KURAL_APP="$APP" KURAL_LIFT_DATA="$R/data" "$R/electron/codium" --no-sandbox --remote-debugging-port=9491 "${EXTRA[@]}" >"$R/app.log" 2>&1 & PIDS+=($!)
sleep 2; DISPLAY="$DISP" scrot -o "$R/start.png"; SHOT="$R/menu.png" timeout 50 node "$HERE/lift.mjs" 9491 "$DISP"
