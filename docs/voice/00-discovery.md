# Voice mode — Phase 0 discovery

17 Dec 2026, branch `feature/voice-mode`, from `main` at `d25ed0d`. Each finding is marked **observed** (seen in the
code or measured here), **inferred**, or **decided** (what voice mode does about it; reasons in DECISIONS.md).

## 1. Kural's structure

- **Observed.** Kural is VSCodium 1.140 rebranded (`scripts/rebrand.py`) plus a built-in extension `extension/`
  (id `kural.kural`, plain JavaScript, no build step, no npm packages at runtime). The chat is a **webview view**
  (`lib/chat/index.js` the backend in the extension host, `media/chat.js` + `media/chat-columns.js` the page). Messages
  between them are `postMessage` objects `{type, …}` dispatched in `ChatView.handle()` (`lib/chat/index.js`).
- **Observed.** Heavy local work already runs in **helper processes** the extension host starts with Kural's own
  program as Node (`ELECTRON_RUN_AS_NODE=1`): Whisper for voice input (`lib/voice/transcriber.js`,
  `whisper-worker.js`) and the Listen voice (`lib/listen/speaker.js`, `tts-worker.js`). Their protocol is stdio.
- **Observed.** Processes: renderer (workbench + webviews), extension host (all of Kural's logic, Claude Code processes),
  main (Electron). `rebrand.py` patches the main process and webview frames so **Kural's webviews may use the
  microphone** (`webview_microphone`, `patch_webview_pre_text`, `patch_main_permissions_text`); those patches are in
  the installed app.
- **Decided.** Voice mode lives in `extension/lib/voice-mode/` (host) and `extension/media/voice-mode/` (page),
  with its Python helper in `extension/lib/voice-mode/helper/`. Wired into the chat like voice input and Listen.

## 2. Existing voice pieces

| Piece | Where | Engine | Local? | Streaming? |
|---|---|---|---|---|
| Mic capture | `media/voice.js` | `getUserMedia({audio: {channelCount: 1, echoCancellation, noiseSuppression}})` + `MediaRecorder`; resampled to 16 kHz with `OfflineAudioContext` **after** recording | yes | **no** (whole recording) |
| Speech-to-text | `lib/voice/transcriber.js` + `whisper-worker.js` | whisper.cpp 1.9.5 compiled to WebAssembly, `ggml-base.en-q5_1` | yes | **no**; ~2–3 s per request whatever the length (the encoder always runs a 30 s window) |
| Cleanup | `lib/voice/cleanup.js` | the quickest Claude model | Claude | — |
| Text-to-speech | `lib/listen/` | Supertonic 3 on onnxruntime-node (native), 44.1 kHz, voice F1 | yes | per sentence (whole sentence at once), no word timings |
| Playback | `media/listen.js` | WebAudio `AudioBufferSourceNode`s in the **chat webview** | yes | sentence queue |

- **Observed.** Nothing is remote: C1/C3 are already met by the existing pieces.
- **Observed (measured, Listen spike `docs/benchmarks/listen-2026-10-21.md`).** Supertonic: ~1 s for 10 words on 4–8
  threads, 765 MB in memory. Piper 0.1–0.2 s but a flatter voice; Kokoro fp16 ~0.7–1 s.
- **Observed.** The mic capture has no frame stream (it records, then decodes). The page CSP is
  `script-src 'nonce-…'` only, so an `AudioWorklet` module can't load; a `ScriptProcessorNode` can.
- **Decided.** Voice mode captures with its own page code (frames of 512 samples at 16 kHz, 32 ms) and plays in the
  chat webview (so Chromium's echo canceller sees the voice). Speech-to-text moves to **faster-whisper** in the Python
  helper (streaming partials need ~0.3 s passes). The voice stays **Supertonic** (the one Kural users already have),
  ported into the helper.

## 3. Claude integration

- **Observed.** Kural runs Claude Code as `claude -p --input-format stream-json --output-format stream-json`
  (`ClaudeProcess`, `lib/ai/claude.js`), with the user's own login (no API key; `claude auth status` on this machine:
  logged in with claude.ai, no `ANTHROPIC_API_KEY`). `ClaudeSession` keeps warm one-shot processes
  (`--safe-mode`, `--tools ""`, `--include-partial-messages` for streamed text).
- **Observed.** Permissions: Claude Code sends `control_request {subtype: "can_use_tool"}`; the chat's
  `onPermission()` (`lib/chat/index.js`) applies `permission-policy.js` `decide()` and, when it must ask, posts a
  permission card and waits (`r.perms` resolvers keyed by card id). Messages sent during an answer are queued/steered
  (`queueSend`). Streaming events reach the page as blocks.
- **Observed (measured).** Haiku through a warm `claude` process with `--include-partial-messages`, safe mode, no
  tools, a one-line system prompt: **first token 549–697 ms**, whole short replies 1.8–2.7 s (4 questions).
- **Decided.** The talker uses its own warm `ClaudeProcess` (Haiku by default). Real work is a message in the chat voice
  mode was started from (that chat's Claude, Kural's permission rules and cards unchanged).

## 4. Tooling

- **Observed.** JavaScript (CommonJS), no lint config in the repo; tests are plain Node scripts `test/*.test.js` run by
  `test/run.js` (`npm test`), each printing `ok`/`FAIL`; live tests `test/*.live.js` are run by hand. CI:
  `.github/workflows/build.yml` (`npm test` on Ubuntu, macOS, Windows, then the builds). Downloads are pinned by size +
  SHA-256 (`lib/voice/assets.js` `Assets`). Settings namespace `kural.*`. Logging: `lib/log.js` (in memory, "Kural: Show
  Log"). UI tests of the built app have been done by hand over CDP (CLAUDE.md); no Playwright.
- **Observed.** Native binaries are not shipped in the extension; they're downloaded per platform from this repo's
  releases after consent (onnxruntime-node for Listen).
- **Decided.** Voice mode's tests follow the same style; the Python helper's tests run from a JS test when a Python with
  the packages is found (dev venv `build/voice-dev/venv`), otherwise they say "skipped".

## 5. Environment

- **Observed.** Ubuntu 24.04.5, Intel Core Ultra 7 255H (16 threads), 30 GB RAM. An NVIDIA RTX 4050 is present but
  **has no driver** (`nvidia-smi` fails), so **every latency number here is CPU-only**. Python 3.12.3, Node 22.23.5.
  `kural-voice-preflight.sh --check`: Ready (xvfb-run, pactl/parec, sox, ffmpeg, espeak-ng, python3-venv, build tools).
  Installed Kural: `/usr/share/kural` (VSCodium 1.140.06880), used for the end-to-end runs with this repo's extension.
- **Observed (measured).** faster-whisper int8 on CPU, 8 threads (`build/voice-dev/bench_stt.py`, JFK sample):

  | Model | 2 s audio | 4 s audio | 11 s audio |
  |---|---|---|---|
  | tiny.en | 202 ms | 209 ms | 220 ms |
  | base.en | 274 ms | 265 ms | 295 ms |
  | small.en | 731 ms | 732 ms | 814 ms |
  | distil-small.en | 685 ms | 703 ms | 737 ms |

- **Observed (measured).** Smart Turn v3.2 (CPU, int8): 31–66 ms per check. On the real JFK recording it says
  "unfinished" mid-sentence (0.02–0.31) and "finished" at the end (0.85–0.96). On sentences made by the Supertonic voice
  it always says "finished" (0.77–0.99), even cut mid-word: synthetic speech isn't a fair test of it.
