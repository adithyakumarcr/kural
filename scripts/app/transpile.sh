#!/usr/bin/env bash
# VS Code's source -> build/vscode-src/out, without type check: about 4 s. `--watch` keeps going. Only the frame area runs this.
set -euo pipefail
B="$(readlink -f "$(cd "$(dirname "$0")/../.." && pwd)/build")"; cd "$B/${KURAL_VSCODE:-vscode-src}"; export PATH="$(ls -d "$B"/node-v*-linux-x64 | head -1)/bin:$PATH"
exec node build/next/index.ts transpile --out out "$@"
