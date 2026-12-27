#!/bin/sh
# Builds barrier.c: barrier.sh [where to]. Without gcc (or not on Linux) there is none, and Kural's strict rules stay (guard.js).
set -eu; d="$(cd "$(dirname "$0")" && pwd)"; out="${1:-$d/barrier.so}"; [ "$(uname -s)" = Linux ] || { echo "the barrier is for Linux only" >&2; exit 1; }
[ -f "$out" ] && [ "$out" -nt "$d/barrier.c" ] && exit 0
"${CC:-gcc}" -O2 -fPIC -shared -fvisibility=hidden -fno-builtin-execl -Wall -Wextra -Wno-misleading-indentation -Wno-nonnull-compare -Werror=implicit-function-declaration -U_FORTIFY_SOURCE -Wl,-z,now,-z,relro -o "$out.$$" "$d/barrier.c" -ldl
chmod 755 "$out.$$"; mv "$out.$$" "$out"
