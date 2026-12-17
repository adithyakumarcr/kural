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

### Track C — Barge-in (branch `feature/voice-mode-track-c`) — done, 17 Dec 2026

**What, and why.**
- `extension/lib/voice-mode/barge.js` — `BargePolicy` (pure, no timers). Options (defaults): `minSpeechMs` 300,
  `duckLevel` 0.2, `duckRampMs` 60, `unduckRampMs` 200, `graceMs` 250, `longSpeechMs` 1200, plus **`lateMs` 1500** (mine:
  Whisper's partials come every ~0.3-0.4 s, so the transcript of a short "stop it" can arrive after the grace time
  already restored the voice; it may still interrupt for 1.5 s after that speech ended). Methods `speaking(turnId|null)`,
  `vad({speaking, atMs}, now)`, `partial(text, now)`, `tick(now)`, `reset()`, each → `[{type: "duck", turnId, level,
  rampMs} | {type: "unduck", turnId, rampMs} | {type: "interrupt", turnId}]`. Decisions: all durations on the caller's
  `now` (atMs is the helper's audio clock, which partial/tick don't have); a duck is returned by the very vad call that
  says speech started (and by `speaking(turnId)` itself when you are already talking as Kural starts); a gap shorter than
  the grace time is the same stretch of speech ("wait … stop"); a transcript that is only backchannels, once the speech
  has ended, unducks at once instead of waiting for the grace time; the 1.2 s rule fires only when the transcript has no
  words at all (Whisper's notes such as "[cough]" don't count as words), so a long "yeah yeah right" never interrupts;
  after an interrupt nothing more for that turn; one duck per stretch, never an unduck without a duck. Exports also
  `realWords(text)` and `words(text)`.
- **The backchannel list** (`BACKCHANNEL_WORDS`, `BACKCHANNEL_PHRASES`, drawn-out spellings): mhm, mm, hmm, hm, uh, um,
  er, erm, ah, oh, ooh, aha, huh, yeah, yea, yep, yup, yes, ya, okay, ok, kay, alright, right, sure, cool, nice, great,
  wow, gotcha, true, exactly, indeed, totally, interesting, thanks, you; phrases mm hmm, uh huh, got it, i see, all right,
  thank you, makes sense, fair enough, sounds good, of course; stretched mmm, mmhmm, hmmm, ummm, uhhh, ahh, ohh, erm.
  Hyphens split ("mm-hmm" = "mm hmm"); "[…]", "(…)", "*…*" are removed first. "yes" is a backchannel while Kural speaks
  (it asks approvals while LISTENING). "you" alone is there because it is Whisper's usual guess for a cough or breath.
  Real words: anything else, e.g. no, wait, stop, hold on, but, actually, numbers.
- `extension/lib/voice-mode/history.js` — `History({maxTurns = 40, maxChars = 12000})`. Interface methods `addUser`,
  `retractUser` (→ the text taken back), `addChunk(turnId, chunkId, text, wordTimings?)`, `heardAll(turnId)` → text,
  `truncate(turnId, heardUpToChunk, heardUpToMs)` → `{text, exact}` (text WITHOUT the marker), `messages()` →
  `[{role, text}]` (plus `cut: true` on a cut-off turn, `note: true` on a note), `clear()`. Extras: `addNote(text)`
  (stored as an assistant turn in parentheses with `note: true`: in order, never mistaken for spoken words), `drop(turnId)`
  (forget a turn's chunks, store nothing), `pending(turnId)` → `[{chunkId, text, timed}]`, `size()`. Rules: chunks in
  chunkId order whatever order they came in; a stored turn's late chunks are ignored; a word counts only when `endMs ≤
  heardUpToMs`; the chunk's own words are used when their count matches the timings (punctuation kept), else the timings'
  words; without timings the cut chunk is left out (`exact: false`) unless `heardUpToMs` is 0 (nothing of it heard: exact);
  a cut turn is stored as text + " —" with `cut: true`; an empty heard text stores nothing; caps drop oldest first, the
  newest always stays (cut from its start with "…" when it alone is over `maxChars`).
- `extension/media/voice-mode/capture.js` — `make(d)`, `d = {getUserMedia, AudioContext, enumerateDevices?,
  onDeviceChange?(fn) → unsubscribe, send(type, fields), now(), log?}` (`onDeviceChange` is mine: the page passes
  `navigator.mediaDevices` add/removeEventListener("devicechange")). Returns `open({deviceId, ptt})` → Promise
  `{sampleRate, device, resampling}` (or `{cancelled: true}` when `close()` came first), `close()`, `muted(bool)`,
  `level()`, `active()`, and extra `settings()` (the track's applied settings: echoCancellation etc.). Sends
  `mic_ready {sampleRate: the track's own rate (else the context's), device: track label | deviceId | "default"}`,
  `audio_frame {seq, pcm: Int16Array(512)}` (seq from 0 per open, contiguous over the frames SENT: muted frames are
  dropped without using a number, so the helper sees an unbroken stream), `mic_error {code: e.name, message}` (and open()
  rejects), `mic_error {code: "DeviceLost"}` on devicechange without the chosen device OR the track's `ended` event (then
  the capture closes itself). Decisions: constraints `{channelCount: 1, echoCancellation, noiseSuppression,
  autoGainControl: true}`, `deviceId: {exact}`; a chosen device that is gone (Overconstrained/NotFound) falls back to the
  default one, logged, and mic_ready names it; `AudioContext({sampleRate: 16000})`, else the default rate and a streaming
  windowed-sinc resampler (Blackman, cutoff 7.2 kHz, tabled kernel, 1 ms delay); ScriptProcessor buffer = the power of
  two ≥ 40 ms (1024 at 16 kHz, 2048 at 44.1/48 kHz) through a gain of 0 to the destination; `open({ptt: true})` starts
  muted; level = RMS × 4 clipped to 1, quick up (0.6) slow down (0.15), 0 while muted.

**Tests** (all pass; `npm test`: all 164 files pass).
- `test/voice-mode-barge.test.js` 27/27: defaults; duck on the first event; cough (vad 150 ms, no words) ducks then
  unducks at 400 ms; "[cough]"/"you"/"[BLANK_AUDIO]" never interrupt; "mm-hmm" ducks, never interrupts, unducks at vad off;
  the word list; "wait stop" ≥ 300 ms interrupts once and nothing after; a word before 300 ms interrupts at the next tick
  (300 ms) or the next partial; a short real word (< 300 ms of speech) doesn't; a late transcript still interrupts, a
  very late one doesn't; long speech without a transcript interrupts at exactly 1200 ms; long backchannels don't; the
  short-gap rule; events before Kural talks and after `speaking(null)` do nothing; a new turn resets; Kural starting
  while you talk ducks at once; `reset()`; robust to junk input; 2000 random event streams (one duck before an
  unduck/interrupt, never two interrupts, never an action without a turn). Plus E4/E5 below.
- `test/voice-mode-history.test.js` 18/18: truncation with timings (exact), mid-word not counted / counted exactly at its
  end, without timings (exact false), at 0 ms, the chunk's own words vs the timings' words, out-of-order chunks, a missing
  chunk, replaced chunk, empty heard → nothing stored, `heardUpToChunk` past the end, late chunks ignored, retract (also
  with a note after it), empty user turns, notes, 40-turn and 12 000-character caps, one huge turn, clear, bad input.
- `test/voice-mode-capture.test.js` 20/20: constraints with echo cancellation on; the graph (16 kHz context, mono
  ScriptProcessor, gain 0 → destination); buffer sizes; 512-sample frames sequenced and sample-exact across buffers of
  1000, 333, 1, 4096, 7, 563; clipping/NaN; 48 kHz → 16 kHz (1 kHz tone: 1000 Hz ± 5 by zero crossings, amplitude
  0.47-0.53, nothing at 0.5/2/3 kHz); 12 kHz tone filtered (rms < 0.005 of 0.354, 4 kHz alias < 0.002); 44.1/22.05/8 kHz;
  close stops tracks and unhooks everything; reopen restarts seq; muted/ptt; level; NotAllowed/NotFound/NotReadable →
  mic_error + reject; missing device falls back; devicechange DeviceLost; track ended DeviceLost once; close while opening.
  **Headless Chrome** (`/usr/bin/google-chrome`, the chat page's real CSP, `--use-fake-device-for-media-stream
  --use-file-for-fake-audio-capture=test/fixtures/voice-mode/question.wav`): 86-88 frames in 3 s, every one an Int16Array
  of 512, seq 0..n, 31.5 ms a frame (16 kHz), max frame RMS ~0.5 (real speech), applied settings `echoCancellation: true,
  noiseSuppression: true, autoGainControl: true, channelCount: 1`, nothing after close; and with a context refused at
  16 kHz, the page's resampler from 48 kHz: ~77 frames in 2.5 s, 32 ms each, real audio. (Skips without Chrome.)
- `test/voice-mode-contract.test.js` 7/7: "every real part that exists conforms (barge, history)".

**E4 and E5 in miniature** (end of `test/voice-mode-barge.test.js`, `miniLoop`): the machine (`step`) + the real
`BargePolicy` + the real `History` + `FakeHelper`, wired as the conductor should be:
- helper `vad` → machine `user_speech {speaking}`, then `barge.vad(ev, now)`; helper `partial` → `barge.partial(text,
  now)`; helper `turn_end` → `barge.partial(text, now)` (it's the final transcript) and then machine `turn_end`;
  helper `audio` → `history.addChunk(turnId, chunkId, text, wordTimings)` + page `audio_chunk`, the turn's first →
  machine `first_audio_ready`; a ~50 ms tick → `barge.tick(now)`.
- barge `duck`/`unduck` → page `duck`/`unduck` at once; barge `interrupt` → machine `interrupt {turnId}`.
- machine entering SPEAKING → `barge.speaking(turnId)` (apply what it returns) + `helper.setSpeaking(true)`; leaving
  SPEAKING → `barge.speaking(null)` + `helper.setSpeaking(false)`.
- effects `history_user` → `addUser`, `history_retract_user` → `retractUser`, `history_assistant {heard: "all"}` →
  `heardAll`, `history_truncate` → `truncate(turnId, heardUpToChunk, heardUpToMs)`, `talker_cancel`/`tts_cancel` →
  `helper.cancel`, `playback_stop` → page `stop_playback {fadeMs: 80}`.
- E4: turn 1 with chunks 0-2 → vad on at 1000 → the page gets `duck` at 1000 (same event); "wait" at 1100 waits; "wait,
  stop" at 1320 → `interrupt` → INTERRUPTED, `stop_playback`, helper cancel, setSpeaking false → `playback_stopped
  {heardUpToChunk: 1, heardUpToMs: 65}` → history `[user "explain the build", assistant "First, it fetches the source.
  Then it —" (cut)]`, no unduck after the stop, the next turn_end is a new user turn. Variant: the turn_end comes before
  the bookmark → it waits (pendingTurn) and history stays user / cut assistant / user.
- E5: "mm-hmm" → duck at 1000, unduck at vad off (1400), no interrupt, its turn_end is a `dropped_turn`;
  `playback_finished` → the whole turn stored. A cough with no transcript: duck at 1000, unduck at 1400 (vad off 1150 +
  250), the turn plays on.

**Known gaps.**
- Real Whisper partial timing isn't exercised here (FakeHelper, hand-timed events); the "duck within 200 ms" end to end
  (frame → helper VAD → host → page) is Stage 3's E4 measurement. The policy adds 0 ms; the capture adds up to one
  ScriptProcessor buffer (64 ms at 16 kHz, ~43 ms at 48 kHz) plus a 32 ms frame.
- The backchannel list is English only and a judgement call; "great", "exactly", "true", "you" could hide a real
  interruption that is just that word (they never interrupt alone; with any other word they do).
- `history_assistant {heard: "partial"}` (voice off / helper lost while speaking) has no bookmark in the machine's effect:
  the conductor should call `truncate(turnId, lastMark.chunkId, lastMark.playedMs)` with the page's last
  `playback_mark` (the mini loop stores nothing for it).
- Capture: echo cancellation is whatever Chromium gives (on, as checked in Chrome); whether it removes Kural's voice on a
  real laptop speaker isn't tested here. Capture uses the deprecated ScriptProcessorNode (the CSP rules out AudioWorklet);
  it runs on the page's main thread, so a long blocking redraw can delay frames or make Chromium skip a buffer (a gap
  in the audio; seq stays contiguous, so the helper can't see it). The real-Chrome check doesn't cover devicechange (no way to unplug a fake device).
- Not checked inside Kural's webview itself (Stage 3: the microphone patches in rebrand.py let Kural's webviews use it).

**Contract change requests.** One, minor: row 1 in CONTRACT-CHANGES.md (an optional field on `mic_ready` saying what the
browser applied). Nothing else in the contract needed changing.

## Next

Stage 2 tracks A, B, C in parallel; then Stage 3 (integration: conductor, bridge, UI, env/downloads, E2E E2–E10).
