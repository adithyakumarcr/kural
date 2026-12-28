#!/usr/bin/env bash
# Starts a test copy of Kural 2.0 straight from the transpiled VS Code source, with its own data. Never the installed Kural.
#   scripts/app/dev.sh [--name n] [--display :90] [--port 9390] [--fresh] [--built | --app] [--wayland] [--notify] [--] [arguments of the app]
# --name     its data lives in build/run/<name>/ (default: this worktree's folder name)
# --notify   a stand-in notification service on the copy's own bus: build/run/<name>/notify.jsonl (scripts/app/notify-standin.py)
# --built    the last full build (build/vscode-out) instead of the transpiled source
# --app      the finished Kural 2 of scripts/app/build.sh, with everything inside it
# It has your home folder and your accounts, so it installs nothing, downloads no program and signs in nowhere, whatever is clicked (KURAL_TEST_COPY,
# app/host/core/hold.js). Only stand-ins may: KURAL_CLAUDE, KURAL_TEST_CODEX, KURAL_TEST_AGY (without them ChatGPT and Gemini are not there) and their _INSTALL.
# Web pages never open in a browser: the addresses are in build/run/<name>/browser.txt
# A small change in VS Code: `scripts/app/transpile.sh` (4 s), then start again. app/ and bridge/ need no build of VS Code.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; BUILD="$(readlink -f "$ROOT/build")"
NAME="$(basename "$ROOT")"; DISP="${DISPLAY:-:0}"; PORT=""; FRESH=""; BUILT=""; WAY=""; APP=""; NOTIFY=""
while [ $# -gt 0 ]; do case "$1" in
  -h|--help) sed -n "2,12s/^# \{0,1\}//p" "$0"; exit 0;;
  --name) NAME="$2"; shift 2;; --display) DISP="$2"; shift 2;; --port) PORT="$2"; shift 2;; --fresh) FRESH=1; shift;; --built) BUILT=1; shift;; --app) APP=1; BUILT=1; shift;; --wayland) WAY=1; shift;; --notify) NOTIFY=1; shift;; --) shift; break;; *) break;; esac; done
RUN="$BUILD/run/$NAME"; if [ -n "$FRESH" ]; then for m in "$RUN/xdg/doc" "$RUN/xdg/gvfs"; do fusermount3 -uqz "$m" 2>/dev/null || true; done; rm -rf "$RUN"; fi;      # (a copy that was killed leaves its two mounts)
 mkdir -p "$RUN/xdg" "$RUN/portable" "$RUN/data"; ln -sfn ../data "$RUN/portable/user-data"; chmod 700 "$RUN" "$RUN/xdg"
EXE=codium; if [ -n "$APP" ]; then BIN="$BUILD/$([ -L "$ROOT/build" ] && basename "$ROOT" | sed "s/^kural-2-/kural-2@/" || echo kural-2)/linux-x64"; BIN="${KURAL_BIN:-$BIN}"; EXE=kural-2; elif [ -n "$BUILT" ]; then BIN="$BUILD/vscode-out/linux-x64"; else
  SRC="${KURAL_VSCODE:-vscode-src}"; BIN="$BUILD/${SRC/vscode-src/vscode-dev}"; [ "$SRC" = vscode-src ] || BIN="$BIN-dev"      # KURAL_VSCODE: another copy of the source in build/, to try a change without touching the shared one
  # hard links to the last full build, with the program's code taken from the source folder
  if [ ! -x "$BIN/codium" ] || [ "$BUILD/vscode-out/linux-x64/codium" -nt "$BIN/.made" ]; then rm -rf "$BIN"; mkdir -p "$BIN"; cp -al "$BUILD/vscode-out/linux-x64/." "$BIN/"; rm -rf "$BIN/resources/app/out"; ln -s "$BUILD/$SRC/out" "$BIN/resources/app/out"; touch "$BIN/.made"; fi
fi
# Nothing of a copy may reach the owner's own browser: whatever opens a page is a stand-in, first in PATH, that only writes the address down
WEB="$RUN/nobrowser"; WEBLOG="${KURAL_TEST_BROWSER:-$RUN/browser.txt}"; mkdir -p "$WEB"; printf '#!/bin/sh\necho "$@" >> "%s"\n' "$WEBLOG" > "$WEB/xdg-open"; chmod +x "$WEB/xdg-open"
for n in x-www-browser www-browser gnome-www-browser sensible-browser xdg-email open gtk-launch gnome-open gvfs-open kde-open kde-open5 exo-open google-chrome google-chrome-stable chromium chromium-browser firefox brave-browser microsoft-edge; do ln -sfn xdg-open "$WEB/$n"; done
printf '#!/bin/sh\ncase "$1" in open|launch) echo "$@" >> "%s";; *) exec /usr/bin/gio "$@";; esac\n' "$WEBLOG" > "$WEB/gio"; chmod +x "$WEB/gio"       # `gio trash` is how files get into the bin
"$ROOT/app/host/claude/barrier.sh" || echo "dev.sh: no barrier (gcc?): Kural asks more often" >&2
ENV=(HOME="$HOME" USER="${USER:-}" PATH="$WEB:$PATH" BROWSER="$WEB/xdg-open" LANG="${LANG:-en_GB.UTF-8}" DISPLAY="$DISP" XDG_RUNTIME_DIR="${KURAL_XDG:-$RUN/xdg}" XDG_STATE_HOME="$RUN/state" KURAL_APP="$ROOT/app" KURAL_BRIDGE="$ROOT/bridge" VSCODE_PORTABLE="$RUN/portable")      # the last one: argv.json, which no argument moves out of the home folder. Then VS Code takes portable/user-data for its data: a link to data/
for v in XAUTHORITY DBUS_SYSTEM_BUS_ADDRESS ${WAY:+WAYLAND_DISPLAY}; do [ -n "${!v:-}" ] && ENV+=("$v=${!v}"); done
while IFS= read -r v; do ENV+=("$v"); done < <(env | grep -E '^(KURAL_(TEST|FAKE)_|KURAL_CLAUDE=|CLAUDE_CONFIG_DIR=|FAKE_|KURAL_VOICE_(PYTHON|MODELS)=|(OMP|MKL|OPENBLAS)_NUM_THREADS=)' || true)
[ -n "${KURAL_TEST_CODEX:-}" ] || ENV+=(KURAL_TEST_CODEX="$RUN/none"); [ -n "${KURAL_TEST_AGY:-}" ] || ENV+=(KURAL_TEST_AGY="$RUN/none")      # never the owner's own
ENV+=(KURAL_TEST_COPY=1)      # after everything from outside: nobody can take it away
MARK="$$-$(date +%s%N)"; ENV+=(KURAL_TEST_RUN="$MARK")      # by this sweep.sh knows what belongs to this start
[ -z "$BUILT" ] && ENV+=(VSCODE_DEV=1)
# VS Code's built-in extensions and this worktree's bridge/ side by side (links), so bridge/ needs no build
EXT="$RUN/builtin"; rm -rf "$EXT"; mkdir -p "$EXT"; FROM="$BUILD/vscode-out/linux-x64"; [ -n "$APP" ] && FROM="$BIN"; ln -s "$FROM"/resources/app/extensions/* "$EXT/"; [ -z "$APP" ] && [ -f "$ROOT/bridge/package.json" ] && ln -sfn "$ROOT/bridge" "$EXT/kural-bridge"
[ -n "${KURAL_TEST_EXT:-}" ] && ln -sfn "$KURAL_TEST_EXT" "$EXT/kural-test"        # an extension of a test
[ -n "${KURAL_TEST_EXTENSIONS:-}" ] && [ ! -e "$RUN/extensions" ] && ln -s "$KURAL_TEST_EXTENSIONS" "$RUN/extensions"      # installed ones a test keeps between fresh starts
# From source VS Code takes the first argument without a dash for its own folder and drops it: "." is there for that, or it would be a
# value of ours (then the copy uses the folders in the home folder) or the folder it should open
APPDIR=(); [ -z "$BUILT" ] && APPDIR=(.)
ARGS=(--no-sandbox --user-data-dir="$RUN/data" --extensions-dir="$RUN/extensions" --shared-data-dir="$RUN/shared"); [ -n "$PORT" ] && ARGS+=(--remote-debugging-port="$PORT"); [ -z "$APP" ] || [ -n "${KURAL_TEST_EXT:-}" ] && ARGS+=(--builtin-extensions-dir="$EXT"); [ -n "$WAY" ] && ARGS+=(--ozone-platform=wayland)
# Its own message bus: with the desktop's one, file dialogs and notifications of a test copy came up on the user's real desktop
( sleep 6; [ -d "$RUN/data/User" ] || echo "dev.sh: this copy does NOT use its own data folder $RUN/data. Stop it and look at the arguments." >&2 ) &
# started inside that bus, so it can't be seen from the desktop; it ends with the bus
PRE=(); [ -n "$NOTIFY" ] && PRE=(sh -c 'python3 -I "$0" "$1" & shift; sleep 1; exec "$@"' "$ROOT/scripts/app/notify-standin.py" "$RUN/notify.jsonl")
( setsid "$ROOT/scripts/app/sweep.sh" "$MARK" "$$" "$RUN/data" </dev/null >/dev/null 2>&1 & )      # stops the desktop helpers of this copy once it has ended, however it ended
exec env -i "${ENV[@]}" dbus-run-session -- "${PRE[@]}" "$BIN/$EXE" "${APPDIR[@]}" "${ARGS[@]}" "$@"
