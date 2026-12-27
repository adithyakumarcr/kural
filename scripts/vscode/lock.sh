#!/usr/bin/env bash
# Shared reader for vscode.lock: `. scripts/vscode/lock.sh; lock_get vscode_commit`. Source it, don't run it.
# `move <from> <to>`: mv that waits on Windows.
KURAL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lock_get() {   # lock_get <key>: the value of key=value in vscode.lock (lines starting with # are comments)
  local v
  v="$(grep -E "^$1=" "$KURAL_ROOT/vscode.lock" | head -1 | cut -d= -f2-)"
  [ -n "$v" ] || { echo "vscode.lock has no $1" >&2; return 1; }
  printf '%s\n' "$v"
}
# Windows moves no folder in which something is still open: a program that has just run, the virus scanner that reads what was just written. That is over
# in a moment, so it is asked again for half a minute, and then the folder is copied.
move() {
  local i=0
  case "$(uname -s)" in MINGW*|MSYS*) ;; *) mv "$1" "$2"; return ;; esac
  if [ -e "$2" ]; then echo "$2 is still there: something in it is open. Close it and build again." >&2; return 1; fi      # (mv would put the new one into it)
  while ! mv "$1" "$2"; do
    i=$((i+1)); if [ $i -ge 10 ]; then echo "copying $1 instead"; cp -a "$1" "$2" || return 1; rm -rf "$1" || echo "$1 stays: something in it is still open"; return 0; fi
    sleep "${KURAL_MOVE_WAIT:-3}"
  done
}
