#!/usr/bin/env bash
# First step of a release of Kural 2: what is committed here, as ONE commit on the branch release-<version of app/package.json>, pushed to GitHub,
# where build-2.yml builds and tries it on three systems. The single commits stay on this computer.
#   scripts/release/push.sh "what is in it" [branch or commit, else HEAD]        then: scripts/release/runs.py
set -euo pipefail; cd "$(dirname "$0")/../.."; . scripts/release/who.sh; F="${2:-HEAD}"; V=$(version "$F"); B="release-$V"
git fetch -q origin main; P=$(git rev-parse -q --verify "refs/heads/$B" || git rev-parse origin/main)
C=$(git commit-tree "$F^{tree}" -p "$P" -m "${1:?what is in it}"); git branch -f "$B" "$C"; git push origin "$B" 2>&1 | tail -3; git log --oneline -1 "$B" | cat
