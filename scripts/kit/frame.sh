#!/usr/bin/env bash
# The AI's page in real Electron (app/frame/test/page.sh), its parts in four groups side by side, about 2 minutes; logs in build/run/frame-1 to 4.   scripts/kit/frame.sh
cd "$(dirname "$0")/../.."; for n in "$PWD"/build/node-v*/bin; do [ -x "$n/node" ] && PATH="$n:$PATH"; done; export PATH; R="$(readlink -f build)/run"
g(){ local n=$1 c; shift; mkdir -p $R/frame-$n; KURAL_TEST_RUN=$R/frame-$n KURAL_TEST_DISPLAY=:$((230+n)) KURAL_TEST_TIME=${T:-140} bash app/frame/test/page.sh "$@" </dev/null > $R/frame-$n/log 2>&1; c=$?; echo "group $n: $(grep -c '^ok' $R/frame-$n/log) ok, $(grep -c '^BAD' $R/frame-$n/log) bad, exit $c"; grep '^BAD' $R/frame-$n/log; return $c; }
g 1 hidden questions broken draft forms & a=$!; g 2 gate look shown picture two & b=$!; g 3 design words places keys gates & c=$!; g 4 machine secrets stuck rights apart & d=$!; e=0; for p in $a $b $c $d; do wait $p || e=1; done; exit $e
