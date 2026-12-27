#!/usr/bin/env bash
# Runs a command on GitHub. When it fails, its last lines also stand on the page of the run (a log is only for who is signed in).
# GitHub cuts such a message after 4096 letters, and why it failed is at the end: noise goes, and the start is what is left out.
for what in "$@"; do case "$what" in *.sh | *.js) break; esac; done; what=${what##*/}; log=$(mktemp); "$@" 2>&1 | tee "$log"; code=${PIPESTATUS[0]}
if [ "$code" != 0 ]; then t=$(tr -d '\r' < "$log" | grep -av 'signtool.exe\|compile cache entries' | uniq | tail -n 45 | cut -c1-400 | tail -c 3300 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}'); echo "::error title=$what ended with $code::$t"; fi
rm -f "$log"; exit "$code"
