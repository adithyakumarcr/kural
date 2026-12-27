#!/usr/bin/env bash
# Talking in the real app from source, with a pretended engine (voice-host.mjs, put in front of the real host) and Chromium's pretended
# microphone:  app/ui/test/voice.app.sh [--engine] [--keep]      Own X server :97, port 9397, data in build/run/voicepage. It can't reach the sound card (scripts/app/silent.sh).
# --engine: the app's own engine with the real helper instead of the pretended one (build/voice-dev, scripts/voice-mode/dev-env.sh): the parts
# of voice.engine.mjs. The microphone then hears the recording that lies in shots/voice-app/mic.wav, once each time it opens.
# Before: cd app && npx vite build ui
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; B="$(readlink -f "$ROOT/build")"; OUT="$B/shots/voice-app"; S="$B/run/voicepage-samples"; X="$B/run/vp-xdg"; KEEP=""; ENGINE=""; WAV="$ROOT/test/fixtures/voice-mode/question.wav"
while [ $# -gt 0 ]; do case "$1" in --keep) KEEP=1; shift;; --engine) ENGINE=1; shift;; --wav) WAV="$2"; shift 2;; *) break;; esac; done
taken() { (exec 3<>/dev/tcp/127.0.0.1/9397) 2>/dev/null; }; for i in $(seq 40); do taken || break; sleep 0.25; done; ! taken || { echo "port 9397 is taken: another copy still runs"; exit 1; }
PIDS=(); 
# everything of this copy names its own runtime folder: only that is stopped
ends() { set +e; for sig in TERM KILL; do for d in /proc/[0-9]*; do [ -O "$d" ] && grep -qz "^XDG_RUNTIME_DIR=$X\$" "$d/environ" 2>/dev/null && kill -$sig "${d#/proc/}" 2>/dev/null; done; sleep 1; done; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; }; trap ends EXIT; mkdir -p "$OUT"; [ -d "$S" ] || "$ROOT/scripts/app/sample.sh" "$S" >/dev/null
xdpyinfo -display :97 >/dev/null 2>&1 || { Xvfb :97 -screen 0 1600x1000x24 -nolisten tcp >"$OUT/x.log" 2>&1 & PIDS+=($!); sleep 1
  # Alt Esc belongs to this desktop and does nothing, as in GNOME with one window: Kural never gets that key
  python3 -c 'import re,sys; s=open("/etc/xdg/openbox/rc.xml").read(); s,n=re.subn(r"(<keybind key=\"A-Escape\">).*?(</keybind>)", r"\1<action name=\"Debug\"><string>kept</string></action>\2", s, flags=re.S); assert n; open(sys.argv[1],"w").write(s)' "$OUT/openbox.xml"
  env -u DBUS_SESSION_BUS_ADDRESS XDG_RUNTIME_DIR="$X" DISPLAY=:97 openbox --config-file "$OUT/openbox.xml" >"$OUT/ob.log" 2>&1 & PIDS+=($!); sleep 0.5; }
rm -rf "$B/run/voicepage-claude"; chmod +x "$ROOT/app/host/claude/test/fake-claude.js"; export KURAL_CLAUDE="$ROOT/app/host/claude/test/fake-claude.js" FAKE_DIR="$B/run/voicepage-claude"
if [ -n "$ENGINE" ]; then . "$B/voice-dev/env.sh"; nice "$KURAL_VOICE_PYTHON" "$ROOT/app/ui/test/voice.says.py" "$KURAL_VOICE_MODELS" "$B/run/voicepage-says"; export KURAL_SAYS="$B/run/voicepage-says"; cp "$WAV" "$OUT/mic.wav"; WAV="$OUT/mic.wav%noloop"; fi
KURAL_STAY="$KEEP" nice "$ROOT/scripts/app/silent.sh" "$X" "$ROOT/scripts/app/dev.sh" --name voicepage --display :97 --port 9397 --fresh -- --use-fake-device-for-media-stream --use-file-for-fake-audio-capture="$WAV" >"$OUT/app.log" 2>&1 & PIDS+=($!)
KURAL_VOICE_ENGINE="$ENGINE" node "$ROOT/app/ui/test/voice.app.mjs" "$S" "$OUT" "$X" && R=0 || R=$?
[ -n "$KEEP" ] && { trap - EXIT; echo "still running: ${PIDS[*]}"; }; exit $R
