#!/usr/bin/env bash
# Every test group of Kural 2 at the same time, about 3 minutes; logs in build/run/tests[-label].   scripts/kit/tests.sh [label]
cd "$(dirname "$0")/../.."; for n in "$PWD"/build/node-v*/bin; do [ -x "$n/node" ] && PATH="$n:$PATH"; done; export PATH; T=build/run/tests${1:+-$1}; mkdir -p $T; export TMPDIR=$(mktemp -d /tmp/kt-XXXXXX); trap 'rm -r -- "$TMPDIR"' EXIT; bad=$TMPDIR/.bad
one(){ local n=$1; shift; timeout 230 node --test --test-reporter=tap --test-timeout=180000 --test-force-exit --test-concurrency=6 "$@" > $T/$n.log 2>&1; echo "$n: $(grep -aE '^# (pass|fail)' $T/$n.log | tr '\n' ' ')"; grep -aE "^\s*not ok" $T/$n.log | head -5; grep -qaE "^# fail 0$" $T/$n.log || touch $bad; }
h=app/host; R="$h/changes/test/random.test.js $h/changes/test/files.test.js $h/changes/test/third.test.js"
one claude $h/claude/test/*.test.js & one changes $(ls $h/changes/test/*.test.js | grep -vE "/(random|files|third).test") & one changes2 $R & one move app/host/test/*.test.js $h/update/test/*.test.js scripts/app/test/*.test.js & one voice $h/voice/test/*.test.js & one projects $h/projects/test/*.test.js & one devices $h/devices/test/*.test.js &
one small $h/{ai,browser,quick,enhance,chatgpt,roles,rules,skills,shortcuts,plugins}/test/*.test.js & one ui app/ui/test/*.test.mjs app/protocol/test/*.test.* app/frame/test/*.test.js bridge/test/*.test.js & wait
# as GitHub's first job: packing, updates and signing
for t in electron-runtime sbom release-verify audit-release mac-swap install-deb; do node "test/$t.test.js" > $T/x-$t.log 2>&1 || { echo "FAILED test/$t.test.js: $T/x-$t.log"; touch $bad; }; done
[ ! -e $bad ]
