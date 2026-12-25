#!/usr/bin/env bash
# Voice mode's development environment: a Python venv with the helper's packages (extension/lib/voice-mode/helper/
# requirements.txt) in build/voice-dev/venv, which the tests find by themselves (test/voice-mode/python.js). Models are
# cached in build/voice-dev/models (git-ignored). No sudo; safe to run again.
#   scripts/voice-mode/dev-env.sh            # make or update the venv
#   scripts/voice-mode/dev-env.sh --minimal  # only numpy (enough for the contract tests; what CI uses)
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
dir="$here/build/voice-dev"
mkdir -p "$dir/models"
[ -x "$dir/venv/bin/python" ] || python3 -m venv "$dir/venv"
"$dir/venv/bin/pip" install -q --upgrade pip
if [ "${1:-}" = "--minimal" ]; then
  "$dir/venv/bin/pip" install -q "$(grep '^numpy==' "$here/extension/lib/voice-mode/helper/requirements.txt")"
else
  "$dir/venv/bin/pip" install -q -r "$here/extension/lib/voice-mode/helper/requirements.txt"
fi
echo "voice dev env: $dir/venv/bin/python"
