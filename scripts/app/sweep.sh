#!/usr/bin/env bash
# What a test copy leaves behind: its message bus starts the desktop's helpers (xdg-desktop-portal, gvfsd ...). A copy that ends by force leaves them
# running, and two of them show up as disks "doc" and "gvfs" in the owner's file manager. dev.sh starts this beside each copy.
#   scripts/app/sweep.sh <mark> <pid of the copy's bus> <the copy's data folder>
# It waits until the bus's starter and every program of the copy have ended, then stops the helpers. Only what carries this start's mark
# (KURAL_TEST_RUN) is touched: never the desktop's own helpers, nor those of another copy or of the next start with the same name.
set -uo pipefail
MARK="KURAL_TEST_RUN=${1:?mark}"; BUS="${2:?pid}"; DATA="${3:?folder}"
[ "${#1}" -ge 8 ] || { echo "sweep.sh: the mark is too short" >&2; exit 2; }
marked() { local f; for f in $(grep -lszxF -- "$MARK" /proc/[0-9]*/environ 2>/dev/null); do f="${f#/proc/}"; echo "${f%/environ}"; done; }
folder() { tr '\0' '\n' < "/proc/$1/environ" 2>/dev/null | sed -n 's/^XDG_RUNTIME_DIR=//p' | head -1; }
helper() { case "$(readlink "/proc/$1/exe" 2>/dev/null)" in /usr/libexec/*|/usr/lib/*|/usr/bin/dbus-daemon*) return 0;; esac; return 1; }
running() { grep -qszxF -- "--user-data-dir=$DATA" /proc/[0-9]*/cmdline; }      # not by the mark: Electron writes its title over it
while kill -0 "$BUS" 2>/dev/null; do sleep 2; done
while running; do sleep 2; done
XDG=""; for p in $(marked); do XDG="$(folder "$p")"; [ -z "$XDG" ] || break; done
for sig in TERM KILL; do
  for p in $(marked); do helper "$p" && kill -$sig "$p" 2>/dev/null; done
  for i in 1 2 3 4 5 6; do n=0; for p in $(marked); do helper "$p" && n=1; done; [ $n = 1 ] || break 2; sleep 0.5; done
done
# a helper that was killed leaves its disk without anybody behind it: only such a dead one is taken away
[ -z "$XDG" ] || for m in "$XDG/doc" "$XDG/gvfs"; do case "$(LC_ALL=C stat "$m" 2>&1)" in *"not connected"*) fusermount3 -uqz "$m" 2>/dev/null;; esac; done
exit 0
