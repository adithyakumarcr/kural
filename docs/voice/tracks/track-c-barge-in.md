# Track C — Barge-in reflex (voice mode, Stage 2)

You build what lets the user talk over Kural: the barge-in policy, the history that only keeps what was heard, and the
page's microphone capture that streams frames. Work only in your worktree/branch (`feature/voice-mode-track-c`) and only
on the files under "Track C" in `docs/voice/OWNERSHIP.md`. **Contract: protocol v1, frozen at the commit in
PROGRESS.md.** Don't change contract files; write requests into `docs/voice/CONTRACT-CHANGES.md` and adapt on your side.
Nobody can answer questions: decide, and write why.

Read first: `CLAUDE.md` (house style; no emoji; tests are plain Node scripts `test/*.test.js`),
`docs/voice/00-discovery.md`, `docs/voice/DECISIONS.md` (D5, D10), `extension/lib/voice-mode/{protocol,interfaces,
machine}.js` (the machine's `interrupt` and `playback_stopped` events, `history_truncate`), `test/voice-mode/fakes.js`
(`FakeBarge`, `FakeHistory` show the shape; yours replace them), `extension/media/voice.js` (how the existing voice input
opens the microphone in the chat page, and how it is tested with stand-ins: `test/voice-page.test.js`).

## 1. Barge-in policy — `extension/lib/voice-mode/barge.js` (pure, no vscode, no timers)

`class BargePolicy` (interface `barge`), constructor `{minSpeechMs = 300, duckLevel = 0.2, duckRampMs = 60,
unduckRampMs = 200, graceMs = 250, longSpeechMs = 1200}`. Every method returns a list of actions
`{type: "duck", turnId, level, rampMs}` · `{type: "unduck", turnId, rampMs}` · `{type: "interrupt", turnId}`.

- `speaking(turnId | null)` — Kural started talking for `turnId` (or stopped): resets the policy for that turn.
- `vad({speaking, atMs}, now)` — the helper's voice detector (arrival time `now`, ms). Speech start while Kural speaks →
  `duck` at once (that is the "quiet within 200 ms" reflex). Speech end → remember it.
- `partial(text, now)` — a partial transcript of the current utterance. **Interrupt** when speech has lasted ≥
  `minSpeechMs` AND the text has at least one word that isn't a backchannel/filler (mm-hmm, mhm, uh-huh, hmm, yeah,
  yep, yes, okay, ok, right, sure, uh, um, oh, ah, wow, cool, nice, got it, I see — decide the list; note "yes" may be
  an answer, but Kural asks approvals itself in LISTENING, so during SPEAKING it's a backchannel).
- `tick(now)` — called ~every 50 ms: if speech has continued ≥ `longSpeechMs` with no partial yet → `interrupt` (the
  transcript is late, but someone is clearly talking); if speech ended ≥ `graceMs` ago without an interrupt → `unduck`.
- An utterance that ends as only backchannel words → `unduck`. After an `interrupt`, nothing more for that turn.
- `reset()`.

Exhaustive tests `test/voice-mode-barge.test.js`: a cough (vad on 150 ms, off, no words) ducks then unducks; "mm-hmm"
ducks, never interrupts; "wait stop" ≥ 300 ms interrupts; a word before 300 ms waits until 300 ms (next partial or tick);
long speech without partials interrupts at 1.2 s; events after `speaking(null)` do nothing; a new turn resets.

## 2. History — `extension/lib/voice-mode/history.js` (pure, no vscode)

`class History` (interface `history`): your turns as text; Kural's turns **only as far as you heard them**.
`addUser(text)`; `retractUser()` (the last user turn, when Kural dropped its reply because you kept talking — the
machine merges it into the next turn); `addChunk(turnId, chunkId, text, wordTimings?)` — what one audio chunk says
(`text` = the spoken text that went to the voice; `wordTimings` `[{word, startMs, endMs}]` relative to the chunk);
`heardAll(turnId)` → the assistant turn's full text, stored; `truncate(turnId, heardUpToChunk, heardUpToMs)` →
`{text, exact}`: chunks before `heardUpToChunk` whole, then the words of `heardUpToChunk` whose `endMs ≤ heardUpToMs`
(**exact** when timings exist); without timings, only the whole chunks before it (`exact: false`, note the
approximation). A truncated turn is stored with a marker so the talker knows it was cut off (e.g. text + " —" and
`cut: true`); an empty heard text stores nothing. `messages()` → `[{role, text}]` (with a sane cap: the last ~40 turns /
~12 000 characters, oldest dropped first). `clear()`. Also allow a note: `addNote(text)` for things like "(Claude Code
job started: …)" as role "assistant"? — decide; if you add methods beyond the interface, they are optional extras.
Tests `test/voice-mode-history.test.js`: truncation with/without timings, mid-word (not counted), out-of-order chunk
ids, empty heard, caps, retract.

## 3. Microphone capture — `extension/media/voice-mode/capture.js` (the chat page)

A plain script (`window.KURAL_VM_CAPTURE = make`; `module.exports = make` under Node for tests). `make(d)`, `d =
{getUserMedia, AudioContext, enumerateDevices?, send(type, fields), now(), log?}`. Returns:

- `open({deviceId, ptt})` → Promise: `getUserMedia({audio: {deviceId?, channelCount: 1, echoCancellation: true,
  noiseSuppression: true, autoGainControl: true}})`; an `AudioContext({sampleRate: 16000})` (Chromium resamples the
  microphone itself; if construction with that rate fails, use the default rate and resample in JS with a proper
  low-pass, test it); a `ScriptProcessorNode` (the page's CSP forbids AudioWorklet modules: `script-src 'nonce-…'`)
  connected through a muted gain to the destination (a ScriptProcessor that isn't connected doesn't run); frames of
  exactly **512 samples** → `send("audio_frame", {seq, pcm: Int16Array})` with `seq` counting from 0;
  `send("mic_ready", {sampleRate, device})`. Errors → `send("mic_error", {code: e.name, message})` and reject.
- `close()` (stops every track: the OS's mic light goes off), `muted(bool)` (push-to-talk up: frames stop being sent),
  `level()` (0..1, smoothed RMS for the listening indicator), `active()`.
- A `devicechange` while open with `deviceId` gone → `send("mic_error", {code: "DeviceLost", …})`.

Tests `test/voice-mode-capture.test.js` with fake media objects: frames are 512 long and sequenced across odd
ScriptProcessor buffer sizes; Float32 → Int16 clipping; resampling 48 kHz → 16 kHz (a 1 kHz tone stays 1 kHz, a 12 kHz
tone is filtered); close stops tracks; muted stops sending; errors. If headless Chrome is around (see
`test/mermaid-page.test.js`), also run the real capture once with `--use-fake-device-for-media-stream
--use-file-for-fake-audio-capture=test/fixtures/voice-mode/question.wav` and check frames arrive with real audio
(skip without Chrome).

## 4. With the fakes: E4 and E5 in miniature

`test/voice-mode-barge.test.js` (or a separate `test/voice-mode-bargein-flow.test.js` you own) runs the machine
(`machine.js` `step`) + your `BargePolicy` + your `History` with `FakeHelper` events in a small loop of your own
(not the conductor — Stage 3 writes that): Kural speaking turn 1 with chunks 0–2 → user speech + "wait, stop" partial →
duck, interrupt → `playback_stopped {heardUpToChunk: 1, heardUpToMs: …}` → history holds only chunk 0 and the heard
words of chunk 1 (E4); "mm-hmm" → duck, unduck, no interrupt, history gets the whole turn after
`playback_finished` (E5).

## Acceptance (evidence in `docs/voice/PROGRESS.md` under "Track C")

- The duck action is produced on the first speech event (no delay in the policy); interrupt only with real words after
  ≥ 300 ms, or 1.2 s of speech; cough and mm-hmm never interrupt.
- After an interruption, the stored turn holds only the heard text.
- Capture sends 512-sample frames at 16 kHz with the browser's echo cancellation on.
- `npm test` passes, including `test/voice-mode-contract.test.js` (your real `BargePolicy` and `History` are checked
  there automatically once the files exist).
- Commit often on your branch; end each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  Don't push; don't touch other tracks' files.
