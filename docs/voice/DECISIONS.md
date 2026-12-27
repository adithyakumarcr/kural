# Voice mode — decisions

Each: the options, the choice, the evidence, and how to reverse it. Adithya's answers before the run (17 Dec 2026):
new button beside the mic (Dictate and Listen stay); **Python helper allowed**; Claude only (Haiku talks, the chat's
Claude works); push the branch and open a PR at the end.

## D1 — Helper language: Python, and the conductor stays in Kural

- **Options.** A Python helper · B Node helper (whisper.cpp WebAssembly as today, onnxruntime-node) · C wherever the
  existing pieces run (Node helpers).
- **Choice.** A, a Python helper for listening and the voice. The **conductor, talker, chunker, history and the
  Claude Code bridge run in the extension host**, not in the helper (the spec put the conductor in the helper).
- **Evidence.** Streaming partials need a full Whisper pass every ~0.4 s: faster-whisper base.en takes ~0.27 s on this
  CPU, the existing whisper.cpp WebAssembly build ~2–3 s (it always encodes 30 s). Silero VAD and Smart Turn are ONNX
  models with Python reference code; Adithya allowed Python. The conductor needs Kural's Claude integration
  (`ClaudeProcess`, the chat, its permission cards), which lives in the extension host; keeping it there also keeps
  the conversation when the helper crashes (the helper only holds audio and models: "disposable", §4.2).
- **Reverse.** The helper protocol (protocol.js `toHelper`/`fromHelper`) doesn't care what implements it; a Node
  helper speaking the same frames can replace `helper/` without touching the conductor.

## D2 — IPC: stdio frames

- **Choice.** A: `[u32 header length][u32 binary length][JSON header][PCM16]` on the helper's stdin/stdout
  (`framing.js`, `framing.py`). Page ⇄ host is the webview's `postMessage` (`{type: "voiceMode", m}`).
- **Evidence.** No port, nothing listening, the audio never touches the disk; Kural's other helpers already use stdio.
- **Reverse.** Only `helper-client.js` and `kural_voice/__main__.py` know the transport.

## D3 — How the talker reaches Haiku: Kural's own `claude` login

- **Options.** A Messages API directly · B Claude Code CLI with Haiku.
- **Choice.** B. A warm `claude -p --input-format stream-json --include-partial-messages --safe-mode --tools ""`
  process per voice session (`ClaudeProcess`), the §8 prompt as its system prompt, Haiku by default
  (`kural.voiceMode.talker.model`: haiku | sonnet).
- **Evidence.** No API credential exists on this machine and Kural never asks for one (the spec forbids creating
  credentials). Measured first token 549–697 ms through the CLI, which fits the budget.
- **Asking for work: tags instead of a tool.** The talker writes `<delegate>task</delegate>` / `<stop_job/>` in its
  reply; the talker client strips them from what is spoken and raises events. A real tool through the CLI would need
  an MCP server just for that (a process, a socket and a token per session); tags stream with the text, cost nothing,
  and are covered by tests. **Reverse:** a `delegate_to_claude_code` MCP tool can emit the same `delegate` event.
- **History.** Kural keeps the conversation (history.js) and sends it with each turn, so what Claude remembers is
  exactly what you heard (the CLI's own session can't be edited after an interruption).

## D4 — Models and the helper's Python

- **Choice (tentative, finished in Stage 3).** Downloaded the first time you start voice mode, after a consent prompt
  that shows the size, into `<globalStorage>/voice-mode/`, each file pinned by SHA-256 (as voice input and Listen do).
  The voice reuses Listen's download folder (no second copy for people who use Listen). During development: the
  git-ignored `build/voice-dev/`.
- **Licences.** faster-whisper (MIT), CTranslate2 (MIT), Whisper base.en weights (MIT), Silero VAD v6 (MIT, bundled
  in faster-whisper), Smart Turn v3.2 (BSD-2-Clause), onnxruntime (MIT), numpy (BSD-3), Supertonic 3 weights
  (OpenRAIL-M, already used by Listen; its LICENSE is downloaded with it).

## D5 — Where the voice detector runs: the helper

- **Choice.** Silero VAD in the helper (on every 32 ms frame); the page only fades/ducks when told, and reports exactly
  what was audible. Chromium's own echo cancellation, noise suppression and gain control are on in `getUserMedia`.
- **Evidence.** One detector, one source of truth (the helper also needs it for turn detection); frames already reach
  the helper. The fade target (≤ 200 ms from speech onset) is measured end to end in E4; if it is missed, a quick
  energy check in the page can duck first (logged as a known gap if needed).
- **Reverse.** The barge-in policy takes `vad` events from any source.

## D6 — End-to-end tests: the real app, a test-only socket and Chromium's fake microphone

- **Choice.** No Playwright (not in the repo). `test/voice-mode/e2e/` starts the installed Kural under `xvfb-run` with
  this repo's extension (`--extensionDevelopmentPath`), a throwaway profile/home/project, the fake Claude and
  `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>`. Timed scenarios inject audio through a
  control socket that exists only with `KURAL_VOICE_E2E=1` (`lib/voice-mode/e2e-control.js`).
- **Evidence.** E1 passes (7 s). The socket is created in the test's own folder (0600); without the variable nothing
  listens.

## D7 — "Opt-in" means nothing runs until you start it

- **Choice.** The voice mode button shows by default (`kural.voiceMode.enabled`, default true: Adithya asked for a new
  button). Until you press it, no helper, no microphone, no download, no Claude process. The spec's "default false" for
  the setting would hide the button entirely.
- **Reverse.** Set the default to false in package.json.

## D8 — Turn detection: Smart Turn v3.2 + silence, fixtures from a real recording

- **Choice.** After ~300 ms of silence the helper asks Smart Turn (8 s of audio, BSD-2, 8.7 MB, ~50 ms): "finished"
  (≥ 0.8) ends the turn at once; otherwise the turn ends after `kural.voiceMode.turn.silenceMs` (default 2400 ms) of
  silence. A transcript ending in a filler ("um", "and", a comma) counts as unfinished.
- **Evidence.** On real speech Smart Turn separates mid-sentence (≤ 0.31) from the end (≥ 0.85). Synthetic speech
  always sounds finished to it, so the thinking-pause fixture (`pause.wav`) is cut into the real JFK recording
  (public domain) instead of being made by the voice.
- **Reverse.** `turn.smartTurn: false` in the helper's config falls back to silence only (v1).

## D9 — Real work runs in the chat you started voice mode from, with that chat's model

- **Choice.** A delegated task is sent as a message in the chat tab where voice mode was started, run by that chat's
  Claude model with Kural's permission rules; the spec's "Claude Code with Opus" holds when that chat is on Opus
  (Kural's default for Claude). Voice mode needs a Claude chat (the button says so otherwise).
- **Evidence.** Reuses the cards, Undo, Files changed and the queue as they are; no second permission system.
  Switching the user's model behind their back would surprise them.
- **Reverse.** `bridge.js` can set the job's model per message.

## D10 — Barge-in: duck at once, stop on real words

- **Choice.** Speech onset while Kural talks lowers its voice at once (duck to ~20 % over 60 ms). It stops (fade
  ~80 ms) only when you have talked ≥ `kural.voiceMode.bargeIn.minSpeechMs` (300) **and** the transcript has a word that
  isn't a backchannel (mm-hmm, uh-huh, yeah, okay, right…). A blip that ends without that restores the voice.
- **Evidence.** The spec asks both for "quiet within 200 ms" and "a cough or mm-hmm doesn't stop it": ducking gives the
  first, the word check the second. "Faded" in E4 is measured as reaching the ducked level.

## D11 — Test recordings

- **Choice.** `scripts/voice-mode/make-fixtures.js` makes `test/fixtures/voice-mode/*.wav` (16 kHz mono) with Listen's
  voice (Supertonic F1), plus a synthetic cough and keyboard clicks; `pause.wav` from the JFK recording (D8). Whisper
  base.en transcribes all of them correctly (checked).

## D12 — Branches

- `feature/voice-mode` (Stage 1 and 3), `feature/voice-mode-track-a|b|c` (Stage 2, in their own worktrees). The earlier
  local branch `voice-mode` (hard reset to `main` at Adithya's request) is left alone.

## D13 — Contract change A1: the pause fixture, not the threshold

- **Choice.** `pause.wav` had a 2.85 s pause (2.2 s of the recording + 1.0 s added + the recording's own pause), longer
  than the default `turn.silenceMs` 2400, so E3 split it. The spec's E3 is a 2-second thinking pause, so the fixture was
  remade with 0.35 s added (a real 2.2 s pause) and the default stays 2400 (a longer default makes every turn Smart Turn
  calls unfinished wait longer). The Python test lost its expectedFailure mark; the test that assumed a split now checks
  that the pause is bridged in one utterance.
- **Reverse.** Set the default to 3000 and remake the fixture with 1.0 s.

## D14 — Contract change C1: the browser's audio processing in `mic_ready`

- **Choice.** Accepted: `mic_ready` may carry `processing` (the track's applied echoCancellation, noiseSuppression,
  autoGainControl, sampleRate), logged by the conductor, so a support log shows whether the browser's echo canceller was on.

## D15 — A voice job never runs in Auto

- **Choice.** While a job voice mode started runs (`tab.voiceJob`), the chat's permission check treats Auto as Agent:
  commands and outside files ask (by voice and on the card). The spec: risky actions are confirmed by voice before they
  run; in Auto nothing would ask, and nobody may be looking at the screen. Kural's own rules are otherwise unchanged
  (Plan/Ask stay stricter; "Allow all" given on a card still applies).
- **Reverse.** Remove the line in `onPermission` (lib/chat/index.js).
