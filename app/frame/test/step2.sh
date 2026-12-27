#!/usr/bin/env bash
# The frame's pass list on the real app from source:  app/frame/test/step2.sh [--wayland] [--keep] [--built] [parts ...]
# Own X server (:96 with openbox; Wayland: Weston inside :187), own data in build/run/step2. Before: scripts/app/transpile.sh. Results and pictures: build/run/step2-out
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../../.." && pwd)"; B="$(readlink -f "$ROOT/build")"; NAME=step2; OUT="$B/run/step2-out"; S="$B/run/step2-samples"; DISP=:96; PORT=9471; WAY=(); KEEP=""; BUILT=(); PARTS=()
while [ $# -gt 0 ]; do case "$1" in --wayland) WAY=(--wayland); NAME=step2w; OUT="$OUT-wayland"; DISP=:187; PORT=9472; shift;; --keep) KEEP=1; shift;; --built) BUILT=(--built); shift;; *) PARTS+=("$1"); shift;; esac; done
taken() { (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; }        # a copy that still ends holds the port, and the next run would test that one
for i in $(seq 40); do taken || break; sleep 0.25; done; ! taken || { echo "port $PORT is taken: another copy still runs"; exit 1; }
PIDS=(); trap 'kill "$(cat "$B/run/$NAME/data/code.lock" 2>/dev/null)" 2>/dev/null || true; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; for i in $(seq 40); do taken || break; sleep 0.25; done' EXIT; mkdir -p "$OUT" "$B/run/frame-ext" "$B/run/step2-xdg"; chmod 700 "$B/run/step2-xdg"; rm -rf "$S"
"$ROOT/scripts/app/sample.sh" "$S" >/dev/null
mkdir -p "$S/seam-core/src"; cat > "$S/seam-core/src/seam.h" <<'X'
#pragma once
/// Length of a seam in millimetres.
double seam_length(double x0, double y0, double x1, double y1);
X
printf '#include "seam.h"\n#include <cmath>\n\ndouble seam_length(double x0, double y0, double x1, double y1) {\n  return std::hypot(x1 - x0, y1 - y0);\n}\n' > "$S/seam-core/src/seam.cpp"
printf '#include "seam.h"\n#include <cstdio>\n\nint main() {\n  double mm = seam_length(0, 0, 30, 40);\n  std::printf("%%.1f mm\\n", mm);\n  return wrong_name;\n}\n' > "$S/seam-core/src/main.cpp"; printf -- '-xc++\n-std=c++17\n-Isrc\n' > "$S/seam-core/compile_flags.txt"
git -C "$S/seam-core" init -q -b main; git -C "$S/seam-core" add -A; git -C "$S/seam-core" -c user.name=Sample -c user.email=sample@localhost commit -qm "Seam"
if ! xdpyinfo -display "$DISP" >/dev/null 2>&1; then Xvfb "$DISP" -screen 0 1600x1000x24 -ac -noreset >"$OUT/x.log" 2>&1 & PIDS+=($!); sleep 1; [ ${#WAY[@]} -gt 0 ] || { DISPLAY="$DISP" openbox >"$OUT/ob.log" 2>&1 & PIDS+=($!); sleep 0.5; }; fi
if [ ${#WAY[@]} -gt 0 ]; then L=us; case " ${PARTS[*]:-} " in *" dead "*) L=de;; esac; DISPLAY="$DISP" setxkbmap "$L"; echo "$L" > "$OUT/keyboard"      # Weston takes the keyboard of its X server, once
  export KURAL_XDG="$B/run/step2-xdg" WAYLAND_DISPLAY=kural-step2; XDG_RUNTIME_DIR="$KURAL_XDG" DISPLAY="$DISP" weston --backend=x11 --shell=kiosk --width=1600 --height=1000 --socket=kural-step2 --idle-time=0 --renderer=pixman >"$OUT/weston.log" 2>&1 & PIDS+=($!); sleep 1.5; fi      # its GL draws in pieces here: black pictures that no real screen shows
# the probe's sockets need a short path
rm -rf "$B/run/step2-claude"; chmod +x "$ROOT/app/host/claude/test/fake-claude.js"; export KURAL_CLAUDE="$ROOT/app/host/claude/test/fake-claude.js" FAKE_DIR="$B/run/step2-claude"        # never the real one
# a web page is never opened in a real browser from here: dev.sh's stand-ins write it down
: > "$OUT/browser.txt"; export KURAL_TEST_BROWSER="$OUT/browser.txt"; [ ${#WAY[@]} -eq 0 ] || KURAL_TEST_ARGS="--inspect=127.0.0.1:9473 ${KURAL_TEST_ARGS:-}"; case " ${PARTS[*]:-} " in *" idle "*) export KURAL_TEST_IDLE=4000;; esac
export KURAL_TEST_UI=plain KURAL_TEST_EXT="$HERE/probe" KURAL_TEST_EXTENSIONS="$B/run/frame-ext" KURAL_TEST_PROBE="$B/run/$NAME/probe"
nice "$ROOT/scripts/app/dev.sh" --name "$NAME" --display "$DISP" --port "$PORT" --fresh "${WAY[@]}" "${BUILT[@]}" ${KURAL_TEST_ARGS:+-- $KURAL_TEST_ARGS} >"$OUT/app.log" 2>&1 & APP=$!; PIDS+=($APP)
KURAL_TEST_OUT="$OUT" KURAL_TEST_SAMPLES="$S" KURAL_TEST_APP_PID="$APP" KURAL_TEST_NAME="$NAME" node "$HERE/step2.mjs" "$PORT" "$DISP" "${PARTS[@]}" && R=0 || R=$?
[ -n "$KEEP" ] && { trap - EXIT; echo "still running: ${PIDS[*]}, app $(cat "$B/run/$NAME/data/code.lock")"; }; exit $R
