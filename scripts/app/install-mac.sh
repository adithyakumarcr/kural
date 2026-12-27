#!/usr/bin/env bash
# Kural 2 on a Mac (Apple Silicon) from its source: build it, try it, and only then put it into Applications in place of the Kural there.
#   scripts/app/install-mac.sh              fetch VS Code's source, build (the first time about half an hour), try, install, open
#   scripts/app/install-mac.sh --quick      VS Code as it was built last, only Kural's own parts new
#   scripts/app/install-mac.sh --back       the version that was installed before
#   scripts/app/install-mac.sh --back-to-1  Kural 1.x, as it was before Kural 2 took its place
# No data is touched: Kural 2 has its own ("~/Library/Application Support/Kural 2", ~/.kural-2) and only reads 1.x's.
# Nothing here needs an administrator's password.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT"
APP="${KURAL_MAC_APP:-/Applications/Kural.app}"; NEW="$ROOT/build/kural-2/darwin-arm64/Kural.app"; KEEP="$ROOT/build/packages"
die() { echo "Error: $*" >&2; exit 1; }
WHAT=install QUICK=""
case "${1:-}" in "") ;; --quick) QUICK=1 ;; --back) WHAT="before" ;; --back-to-1) WHAT="1.x" ;; -h|--help) sed -n '2,8s/^# \{0,1\}//p' "$0"; exit 0 ;; *) die "Unknown option: $1 (try --help)" ;; esac
[ "$(uname -s)" = Darwin ] || die "this is for a Mac. On Ubuntu: scripts/app/build.sh, scripts/app/make-deb.sh"
[ "$(uname -m)" = arm64 ] || die "this needs a Mac with Apple Silicon (M1 or newer), in a Terminal that doesn't run under Rosetta."
[ ! -L "$ROOT/build" ] || die "run it in the repository itself, not in a worktree of it."
. "$ROOT/extension/lib/mac-swap.sh"
running() { pgrep -f "^$APP/Contents/" >/dev/null 2>&1; }
inside() { local p=$$ c; while [ -n "$p" ] && [ "$p" -gt 1 ]; do c="$(ps -o command= -p "$p" 2>/dev/null)" || return 1; case "$c" in "$APP/Contents/"*) return 0 ;; esac; p="$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ')"; done; return 1; }
if inside; then die "this terminal is inside Kural, which has to close for it. Use the Terminal app."; fi
closed() {      # never forced: he may have a file that isn't saved
  running || return 0
  echo "Kural is open: it is asked to close, and this waits for it ..."; osascript -e 'tell application id "com.kural" to quit' >/dev/null 2>&1 || true
  while running; do sleep 0.5; done
}
kind() { if [ -e "$1/Contents/Resources/app/bin/kural-2" ]; then echo before; else echo 1.x; fi; }      # which way back an app is
clone() { rm -rf "$2.part"; cp -cR "$1" "$2.part" 2>/dev/null || { rm -rf "$2.part"; ditto "$1" "$2.part"; }; rm -rf "$2"; mv "$2.part" "$2"; }      # (cp -c: no space on Apple's file system)
# Keeps the Kural that is installed. One of 1.x is never written over by a Kural 2.
keep() { if [ -d "$APP" ] && kural_app_ok "$APP"; then mkdir -p "$KEEP"; clone "$APP" "$KEEP/Kural $(kind "$APP").app"; fi; }
tries() { # app: starts it with a data folder of its own; done when its window, its host and a chat with a stand-in for Claude work
  local t r=0; t="$(mktemp -d /tmp/k2.XXXXXX)"; echo "Trying $1 ..."      # short: a Mac allows 104 characters for a socket's name
  "$NODE" "$ROOT/scripts/app/start-check.js" "$1/Contents/MacOS/Kural" "$t" || r=1
  if [ $r = 0 ]; then rm -rf "$t"; else echo "What it left: $t" >&2; fi
  return $r
}

if [ "$WHAT" != install ]; then
  FROM="$KEEP/Kural $WHAT.app"; kural_app_ok "$FROM" || die "there is no kept version ($FROM)."
  closed; T="$KEEP/.back.app"; clone "$FROM" "$T"; if [ "$WHAT" = 1.x ] || [ "$(kind "$APP")" = 1.x ]; then keep; fi
  kural_swap "$T" "$APP" || exit 1; rm -rf "$T"; echo "Back: $APP is the version of before."; open "$APP"; exit 0
fi

xcode-select -p >/dev/null 2>&1 || die "Apple's command line tools are missing: xcode-select --install"
if [ -z "$QUICK" ]; then scripts/vscode/fetch.sh; scripts/app/build.sh; else scripts/app/build.sh --quick; fi
NODE="$(ls -d "$ROOT"/build/node-v*-darwin-arm64/bin/node 2>/dev/null | tail -1 || true)"; [ -x "$NODE" ] || NODE="$(command -v node)" || die "no Node to try the program with."
tries "$NEW" || die "the new build doesn't work here. Nothing was installed."
closed; keep; WAS=""; if [ -d "$APP" ]; then WAS="$KEEP/Kural $(kind "$APP").app"; fi
kural_swap "$NEW" "$APP" || exit 1
if ! tries "$APP"; then      # it did a moment ago: something is different about Applications
  if [ -d "$WAS" ]; then kural_swap "$WAS" "$APP" && echo "The version of before is back." >&2; fi; exit 1
fi
echo "Installed: $APP"
for D in /opt/homebrew/bin /usr/local/bin "$HOME/.local/bin"; do      # the command, where it can be written without a password
  case ":$PATH:" in *":$D:"*) if [ -d "$D" ] && [ -w "$D" ] && { [ ! -e "$D/kural" ] || [ -L "$D/kural" ]; }; then ln -sfn "$APP/Contents/Resources/app/bin/kural" "$D/kural"; echo "In a terminal: kural"; break; fi ;; esac
done
echo "Back to the version of before: scripts/app/install-mac.sh --back"; if [ -d "$KEEP/Kural 1.x.app" ]; then echo "Back to Kural 1.x: scripts/app/install-mac.sh --back-to-1"; fi
open "$APP"
