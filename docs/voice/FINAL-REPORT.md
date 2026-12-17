# Voice mode — final report

Branch `feature/voice-mode` (from `main` at `d25ed0d`), 17 Dec 2026. Built without anyone watching, from Adithya's
build spec; his answers before the run: a new button beside the mic (Dictate and Listen stay), Python allowed, Claude
only, push the branch and open a pull request at the end. Nothing is merged.

## What was built

A spoken conversation with the chat's Claude, in the chat. Press the button left of the mic (or Ctrl+Alt+Shift+V) and
just talk. Kural hears when you start and stop, waits through thinking pauses, answers out loud about a second later
(you hear the first sentence while the rest is still being written), and keeps listening. Talk over it and its voice
dips at once and stops when you say real words; "mm-hmm", a cough or typing don't stop it; it remembers only what you
heard. Real work goes to the chat's own Claude as a message (code and diffs on screen); anything that needs your OK is
asked by voice and only a clear yes allows it. A bar above the box always shows whether it's listening.

```
 Chat page (webview)                    Kural (extension host)                     Voice helper (Python)
 ─────────────────────                  ──────────────────────                     ─────────────────────
 capture.js  mic → 512-sample frames ─► index.js (session) ── frames on stdio ───► Silero VAD (every 32 ms)
 player.js   gapless, duck/fade,   ◄─── conductor.js ◄─ vad/partials/turn_end ──── faster-whisper (2 lanes)
             bookmarks, tap             machine.js (pure state machine)            Smart Turn (end of turn)
 ui.js       button + bar               barge.js · history.js                      Supertonic voice
                                        talker.js ── Haiku (your claude login) ──► Claude (text only)
                                        bridge.js ── a message in this chat ─────► the chat's Claude + its cards
```

Everything but Claude runs on the computer; only text leaves it. Nothing runs or downloads until you start it.

## Decisions (docs/voice/DECISIONS.md has the evidence and how to reverse each)

| # | What | Why |
|---|---|---|
| D1 | Python helper for listening and the voice; the conductor, talker, history and bridge stay in Kural | faster-whisper 0.27 s a pass vs 2–3 s for the old WebAssembly Whisper; Kural's Claude integration and permission cards live in Kural; a helper crash loses no conversation |
| D2 | stdio frames (JSON + PCM16), no port | nothing listens, audio never touches the disk |
| D3 | Haiku through your `claude` login; work handed over with `<delegate>` tags | no API key exists and none may be made; first token ~0.5–1 s measured; a tool would need an MCP server |
| D4 | Downloaded once after consent: pinned uv → own Python → hashed packages → pinned models | Ubuntu has no python3-venv by default; nothing system-wide; every file checked |
| D5 | Voice detection in the helper; the page ducks/fades when told | one detector for both turn-taking and barge-in; measured 145–172 ms to quiet |
| D6 | End-to-end tests in the installed app, a test-only socket, Chromium's fake microphone | no Playwright in the repo; E1–E10 run in ~4 minutes |
| D7 | The button shows by default; "opt-in" = nothing runs until you click | the spec's default-off would hide the button |
| D8 | Smart Turn v3.2 + silence for turn ends; the pause fixture from a real recording | synthetic speech always sounds finished to Smart Turn |
| D9 | Jobs run in the chat voice mode started from, with that chat's model | reuses cards, Undo, Files changed; no surprise model switch |
| D10 | Barge-in: duck on speech onset, stop on a real word after 300 ms | "quiet within 200 ms" and "a cough doesn't stop it" at once |
| D11 | Test recordings made with Listen's voice | Whisper transcribes all of them correctly |
| D12 | Branches `feature/voice-mode` + three track branches | — |
| D13 | Contract change A1: the pause fixture was wrong (2.85 s), remade at 2.2 s | the spec's E3 is a 2-second pause; the default stays 2400 ms |
| D14 | Contract change C1: `mic_ready.processing` | the log shows whether echo cancellation was really on |
| D15 | A voice job never runs in Auto | risky actions must be confirmed by voice; nobody may be looking |

## Test results

- **Unit/integration** (`npm test`): all 171 files pass. Voice mode's own: protocol 8, machine 30, contract 7, conductor 9,
  bridge 8, barge 27, history 18, capture 20 (+2 runs in real Chrome), chunker 7, normaliser 5 (91-row table), talker 13,
  player 12 (+1 in a real AudioContext), Python listening 22, Python voice 11.
- **End to end in the installed Kural** (`node test/voice-mode/e2e/run.js`): **E1–E10 and E2b pass** (see the table
  below); opt-in **R1, R2** (real Claude) and **S1** (first start through the consent bar) pass.
- **The real first-time install** (`node test/voice-mode/env.live.js`): 29 s with Listen's voice already there, 65 s
  from scratch in S1; 631 MB on disk plus Listen's 412 MB voice.

| Scenario | Result | Numbers |
|---|---|---|
| E1 Kural starts; text chat answers | pass | — |
| E2 A question by voice | pass | speech end → heard 676 ms (fake Claude, 153 ms first token) |
| E2b The real microphone path | pass | 354 frames from the page's capture; "…script do." heard |
| E3 A 2.2 s thinking pause | pass | one turn, the whole sentence, ended by Smart Turn |
| E4 Interrupting | pass | onset → voice lowered 145–172 ms (≤ 200); → stopped 717 ms; history cut at "…compiles the extension first. —" |
| E5 "Mm-hmm" | pass | ducked once, not stopped, the whole answer heard |
| E6 Keyboard noise | pass | no voice detected at all |
| E7 Real work while talking | pass | job delegated; a follow-up answered while it ran; summed up when done |
| E8 Approval: no, then yes | pass | cards `denied`, then `allowed` |
| E9 Helper killed mid-reply | pass | "Voice restarted", new helper, text chat fine |
| E10 Voice mode off | pass | helper gone, microphone released |
| R1 Real Haiku (3 runs) | pass | speech end → heard 1.33 / 1.55 / 1.82 s; Haiku first token 506 / 724 / 1024 ms |
| R2 Real Claude Code delete | pass | asked by voice; "no" → card denied, file kept |
| S1 First start | pass | consent first, nothing ran before; listening 65 s after agreeing |

### Latency against the targets (CPU only: the RTX 4050 has no driver; no GPU numbers)

| Step | Target | Measured here (median) |
|---|---|---|
| Final transcript after turn end | ≤ 500 ms | 0 ms when the final was already made (speculative final); 392 ms speech end → turn end with base.en (tiny.en 289) |
| Speech end → turn end | — | 125–160 ms when Smart Turn says finished (E2, R1) |
| Haiku first token | — | 697 ms (15 requests, 482–1903) |
| First token → first chunk text | — | 20–110 ms (first piece cut at the first clause) |
| First chunk → audio made | — | 206–347 ms (3–8 words, 4 denoising steps) |
| **Speech end → first audio heard** | **≤ 1.2 s with a GPU** | **673–703 ms with the fake Claude; 1.33–1.82 s (median 1.55 s) with real Haiku** |
| Speech onset → voice lowered | ≤ 200 ms | 145–172 ms |
| Speech onset → fully stopped | — | ~720 ms (needs a real word: a cough must not stop it) |
| Gaps between chunks | none | 0.0–0.1 ms (player tap) |

## Known gaps and what Adithya needs to do

1. **No GPU numbers.** The NVIDIA driver isn't installed (`nvidia-smi` fails). Real-Haiku first audio is over 1.2 s on
   CPU mostly because of Haiku's first token (0.5–1 s, sometimes 1.9 s), which a GPU wouldn't change. To try: install the
   driver; nothing in voice mode uses CUDA yet (faster-whisper could, with `device: "cuda"`).
2. **Not tried with a real microphone, speakers, a room, Bluetooth** — the manual checklist
   (`docs/voice/manual-test-checklist.md`) covers it; echo with laptop speakers is the main risk.
3. **The voice was judged by Whisper, not by ear** (4 vs 5 denoising steps for the first chunk: same word error rate).
4. **Agent-mode cards for harmless commands.** A question that makes Claude Code run `ls` is asked by voice ("Go
   ahead?"), because Kural's Agent mode asks before any command. Kept on purpose (the rules weren't loosened); it can feel
   chatty.
5. **Synthetic speech fools Smart Turn**, so tests with the voice-made recordings sometimes see two turns where a person
   would be heard as one (the pause test uses a real recording).
6. **macOS and Windows not tried.** uv is pinned for both; the Supertonic files and the page code are the same; the
   microphone permission patches exist for Kural's webviews.
7. **ScriptProcessor** (deprecated) captures the microphone, because the chat page's CSP forbids AudioWorklet modules.
8. The two warm talker processes cost ~410 MB while voice mode is on.
9. **Haiku doesn't always delegate.** Asked "what does the build script do?", it once said it couldn't see the file
   instead of handing it to Claude Code (the prompt says to delegate; real use will show how often this happens).

## How to run it

1. Build and install: `./install.sh` (Ubuntu or Mac; about a minute). Only `extension/` changed, so `./install.sh --ext`
   is enough on top of an installed 1.3.0-beta.1.
2. Open a project, pick a **Claude** model in a chat, click the button left of the mic, **Download and start**.
3. **Kural: Voice Mode Diagnostics** prints the last turns' timings into **Kural: Show Log**.

Tests: `npm test`; `scripts/voice-mode/dev-env.sh` makes the dev Python (the Python tests skip without it);
`node test/voice-mode/e2e/run.js` (needs the installed Kural and `xvfb-run`; artifacts in `build/voice-e2e/`);
`KURAL_E2E_REAL_CLAUDE=1 node test/voice-mode/e2e/run.js R1 R2`; `KURAL_E2E_SETUP=1 … S1`;
`node test/voice-mode/env.live.js` (the real install).

## Commits

The branch's commits, oldest first (34): see `git log --oneline main..feature/voice-mode`. Stage 1 `c74f746` (contract
frozen), the three tracks merged in order A (`4454f6c`), B (`a4bf471`), C (`6dd18f6`), then integration and the
end-to-end fixes.

## What to learn from this

- **One pure state machine, everything else events.** `machine.js` decides; nothing else changes state. That made 30
  exhaustive tests possible and every end-to-end bug easy to place.
- **Every turn has an ID.** Audio still on its way from a cancelled answer carries an old turnId and is dropped; without
  that, interruptions leave ghosts.
- **Stream every stage.** Whisper re-runs while you talk, the final starts 64 ms into the silence, the first sentence is
  cut at the first comma, and its audio plays while the rest is made: that's how ~1 s happens on a CPU.
- **"Quiet at once" and "don't stop for a cough" are two different actions.** Duck instantly, stop only on evidence (a
  real word after 300 ms).
- **Remember only what was heard.** The player reports exactly how far it got (word timings), so the next answer
  doesn't build on words you never heard.
- **Test in the real thing.** The unit tests were green, yet the first end-to-end run had no sound: Chromium blocks
  audio unless it starts within seconds of a click. Only the real app showed that.
- **Measure from the user's side.** The first interruption number (2 ms) was measured from when Kural heard about the
  speech; measured from the audio it was 145–172 ms, still within the target, and honest.
- **Safety stays in one place.** Voice approvals go through the chat's own permission card; voice mode only adds asking
  aloud and never allowing in Auto.
- **A contract first, then parallel work.** Freezing the messages and interfaces before the three tracks started is why
  three branches merged with only documentation conflicts.
