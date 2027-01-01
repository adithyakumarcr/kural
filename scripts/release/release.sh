#!/usr/bin/env bash
# Second step: after ONE green run of release-<version>, the same files as a merge commit on main, then the tag. The tag's run releases what the green run built.
#   scripts/release/release.sh <the commit that was green>        then: node scripts/release/look.js
set -euo pipefail; cd "$(dirname "$0")/../.."; . scripts/release/who.sh; R=$(git rev-parse "${1:?the commit that was green}^{commit}"); V=$(version "$R")
[ "$R" = "$(git rev-parse "release-$V")" ] || { echo "$1 is not the newest commit of release-$V"; exit 1; }
git fetch -q --tags origin main; M=$(git rev-parse origin/main); git merge-base --is-ancestor "$M" "$R" || { echo "main went on meanwhile"; exit 1; }
! git rev-parse -q --verify "refs/tags/v$V" >/dev/null || { echo "v$V exists already"; exit 1; }
scripts/release/runs.py --green "$R" || { echo "no green run of $R"; exit 1; }
C=$(git commit-tree "$R^{tree}" -p "$M" -p "$R" -m "Kural $V"); git push origin "$C:refs/heads/main"; git tag "v$V" "$C"; git push origin "v$V"; echo "$C"
