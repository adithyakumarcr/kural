#!/usr/bin/env bash
# Kural 2.0 as a finished program: VS Code from source with patches/kural, the page (app/ui), the frame, the host and the bridge.
#   scripts/app/build.sh [--quick]      -> build/kural-2/<system>/...   (Linux about 5 minutes, the first time more; nothing is installed)
#       linux-x64/kural-2      darwin-arm64/Kural.app      win32-x64/Kural.exe (Windows: Git Bash)
# A worktree beside the repository (its build/ is a link to this one) gets a program of its own: build/kural-2@<area>/<system>
# --quick: VS Code as it was built last, only Kural's own parts new (half a minute)
# build/vscode-src is built as it stands (scripts/vscode/fetch.sh makes it from patches/kural), at most 12 processors, nice.
# KURAL_VSCODE=<folder in build/>: another source than vscode-src; its compiled VS Code goes to build/<folder>-out, not to vscode-out.
# Runs under macOS's old bash 3.2 and with BSD tools: no lower case in ${}, no arrays that may be empty, no GNU options outside the Linux branch.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT"; mkdir -p build; B="$(cd build && pwd -P)"
. scripts/vscode/lock.sh      # move
SRC="$B/${KURAL_VSCODE:-vscode-src}"; VSOUT="$B/vscode-out"; if [ "${KURAL_VSCODE:-vscode-src}" != vscode-src ]; then VSOUT="$SRC-out"; fi
python3 -c '' >/dev/null 2>&1 || python3() { python "$@"; }      # (on Windows it is called python)
QUICK=""; case "${1:-}" in "") ;; --quick) QUICK=1 ;; -h|--help) sed -n '2,10s/^# \{0,1\}//p' "$0"; exit 0 ;; *) echo "Unknown option: $1 (try --help)" >&2; exit 1 ;; esac
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) P=linux-x64 ;; Darwin-arm64) P=darwin-arm64 ;; MINGW*-x86_64|MSYS*-x86_64) P=win32-x64 ;;
  *) echo "Kural 2 builds on Linux x64, on a Mac with Apple Silicon and on Windows x64 (Git Bash). This is $(uname -s) $(uname -m)." >&2; exit 1 ;; esac
WHO=kural-2; if [ -L build ]; then WHO="$(basename "$ROOT" | sed 's/^kural-2-/kural-2@/')"; fi; OUT="$B/$WHO/$P"
say() { echo "== $*"; }
# IN: the folder package.py works on (on a Mac the app bundle), RES: where VS Code's own files are in it
IN=""; RES=resources/app; VS="$VSOUT/$P"
running() { pgrep -f "^$1" >/dev/null; }
case "$P" in
  linux-x64) EXE="$OUT/kural-2"; NODE=linux-x64/bin
    run() { nice -n 10 taskset -c 0-11 "$@"; }; [ "$(nproc)" -gt 12 ] || run() { nice -n 10 "$@"; }
    hash() { sha256sum; }; copy() { cp -a --reflink=auto "$1" "$2"; }; ;;
  darwin-arm64) VS="$VS/VSCodium.app"; IN="/Kural.app"; RES=Contents/Resources/app; EXE="$OUT$IN/Contents/MacOS/Kural"; NODE=darwin-arm64/bin
    run() { nice -n 10 "$@"; }; hash() { shasum -a 256; }; copy() { ditto "$1" "$2"; } ;;
  win32-x64) EXE="$OUT/Kural.exe"; NODE=win-x64
    run() { "$@"; }; hash() { sha256sum; }; copy() { cp -a "$1" "$2"; }; running() { [ -f "$1" ] && ! ( : >> "$1" ) 2>/dev/null; } ;;      # (a program that runs can't be opened for writing)
esac
if running "$EXE"; then echo "Kural 2 is running from $OUT: close that copy first, a new build would take its files away." >&2; exit 1; fi
if [ -z "$QUICK" ]; then
  # scripts/vscode/build.sh compares the stamp of fetch.sh only; a change made in the source since then counts here
  [ -f "$SRC/.kural-source-stamp" ] || { echo "No VS Code source in $SRC: scripts/vscode/fetch.sh makes it." >&2; exit 1; }
  now="$(cd "$SRC" && { cat .kural-source-stamp; git diff HEAD -- src extensions build product.json package.json; find src/vs/platform/kural src/vs/workbench/contrib/kural -type f | LC_ALL=C sort | while IFS= read -r f; do cat "$f"; done; } | hash | cut -d' ' -f1)"
  if [ "$(cat "$VSOUT/$P.kural" 2>/dev/null)" != "$now" ]; then rm -f "$VSOUT/$P.stamp" "$VSOUT/$P.kural"; fi
  say "VS Code"; VSCODE_SRC="$SRC" VSCODE_OUT="$VSOUT" run scripts/vscode/build.sh --download-node "$P"; echo "$now" > "$VSOUT/$P.kural"
  if [ "$VSOUT" = "$B/vscode-out" ] && [ -d "$B/vscode-dev" ]; then touch "$B/vscode-dev/.made"; fi      # scripts/app/dev.sh keeps its copy: others may be running from it
fi
[ -f "$VS/$RES/package.json" ] || { echo "No build of VS Code yet: run without --quick." >&2; exit 1; }
grep -q kuralFrame "$VS/$RES/out/mainImpl.js" || { echo "The last build of VS Code is without Kural's patches: run without --quick." >&2; exit 1; }
# the Node VS Code was built with; a Mac may have no other. (A folder with a space in its name counts too.)
for n in "$B"/node-v*-$NODE; do if [ -d "$n" ]; then PATH="$n:$PATH"; fi; done; export PATH
say "barrier"; app/host/claude/barrier.sh || echo "   none (Linux with gcc only): Kural asks more often instead (app/host/claude/guard.js)"
say "page"; [ -d app/node_modules ] || (cd app && run npm ci --ignore-scripts --no-audit --no-fund); (cd app && run node node_modules/vite/bin/vite.js build --config ui/vite.config.js | tail -1)
say "Kural 2"; rm -rf "$OUT.new"; mkdir -p "$B/$WHO"; if [ -n "$IN" ]; then mkdir -p "$OUT.new"; fi; copy "$VS" "$OUT.new$IN"
if [ -L build ] && [ ! -e downloads ]; then mkdir -p "$(dirname "$B")/downloads"; ln -s "$(dirname "$B")/downloads" downloads; fi      # a worktree uses what is there
python3 -I scripts/electron_runtime.py "$OUT.new$IN" "$P"      # the pinned Electron, as in 1.x; before package.py: it looks for VSCodium's names
python3 -I scripts/app/package.py "$ROOT" "$OUT.new$IN"
if [ "$P" = darwin-arm64 ]; then say "signature"; scripts/app/sign-mac.sh "$OUT.new$IN"; fi      # last: every change after it breaks it
rm -rf "$OUT.old"; if [ -d "$OUT" ]; then move "$OUT" "$OUT.old"; fi; move "$OUT.new" "$OUT"; rm -rf "$OUT.old" || echo "$OUT.old stays: something in it is still open"
say "done: $EXE ($(du -sh "$OUT" | cut -f1))"
