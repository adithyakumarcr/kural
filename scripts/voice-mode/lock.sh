#!/usr/bin/env bash
# Makes extension/lib/voice-mode/helper/requirements.lock from requirements.txt: every package pinned, with the SHA-256
# of every wheel for every platform (uv pip compile --universal --generate-hashes), so Kural installs with
# --require-hashes and a changed file is refused. Run after changing requirements.txt. Needs uv (any recent one; Kural's
# own pinned uv is downloaded by lib/voice-mode/env.js).
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
uv="${UV:-uv}"
"$uv" pip compile "$here/extension/lib/voice-mode/helper/requirements.txt" --universal --generate-hashes \
  --python-version 3.12 --no-header --quiet -o "$here/extension/lib/voice-mode/helper/requirements.lock"
echo "wrote extension/lib/voice-mode/helper/requirements.lock"
