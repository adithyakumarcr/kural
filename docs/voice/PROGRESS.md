# Voice mode — progress

If a run stops and starts again: read this file first and carry on from "Next".

## Stage 1 — discovery and contract (lead) — done, 17 Dec 2026

- Preflight (`./kural-voice-preflight.sh --check --kural-dir "$PWD"`): **Ready**. Every tool present (xvfb-run, pactl,
  parec, sox, ffmpeg, espeak-ng, python3 + venv, build tools, Node 22.23.5, npm 10.9.9, audio server reachable).
  "No NVIDIA GPU detected": the RTX 4050 has no driver, so all numbers are CPU-only.
- Discovery: `docs/voice/00-discovery.md`. Decisions D1–D12: `docs/voice/DECISIONS.md`. Ownership:
  `docs/voice/OWNERSHIP.md`. Track briefs: `docs/voice/tracks/`.
- Contract (protocol v1): `protocol.js`, `framing.js` + `framing.py`, `machine.js`, `interfaces.js`, `helper-client.js`,
  the helper's main loop `kural_voice/__main__.py` with `engines.py` (interfaces + stand-ins), fakes
  `test/voice-mode/fakes.js`, the fake Claude `test/voice-mode/fake-claude-voice.js`, fixtures
  `test/fixtures/voice-mode/*.wav` (`scripts/voice-mode/make-fixtures.js`), dev env `scripts/voice-mode/dev-env.sh`.
- Self-check:
  - `test/voice-mode-protocol.test.js` 8/8 ok (incl. frames through Python's framing.py)
  - `test/voice-mode-machine.test.js` 29/29 ok (every §5 transition, stale turnIds, clear-yes rule, 3000 random events)
  - `test/voice-mode-contract.test.js` 7/7 ok (fakes conform; the real HelperClient drives the real Python helper with
    its stand-in engines: speech → vad → turn_end, speak → audio, cancel, ping, crash vs stop)
  - E2E harness `test/voice-mode/e2e/` (installed Kural + this extension under xvfb-run, throwaway profile, fake Claude,
    Chromium's fake microphone, test-only control socket): **E1 passes** (7.3 s; text chat answers, no errors in
    Kural's log)
  - `npm test`: all files pass (after fixing two existing tests' expectations about the chat's wiring order)
  - CI: `build.yml`'s test job makes the helper's Python (numpy only) so the contract tests run there too.
- Measurements (CPU, Intel Core Ultra 7 255H): faster-whisper base.en 265–295 ms a pass (tiny 202–220, small 731–814);
  Smart Turn v3.2 31–66 ms; Haiku first token through the `claude` CLI 549–697 ms.

## Stage 2 — tracks

Contract frozen at commit `c74f746` (protocol v1).

Fanned out to three agents in their own worktrees (A listening, B speaking, C barge-in). Each writes its section below.

## Next

Stage 2 tracks A, B, C in parallel; then Stage 3 (integration: conductor, bridge, UI, env/downloads, E2E E2–E10).
