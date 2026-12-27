# Track B — Speaking (voice mode, Stage 2)

You build the mouth: the talker (Haiku, streaming), the sentence chunker and normaliser, the voice in the Python helper,
and the page's gapless player with its playback bookmark. Work only in your worktree/branch
(`feature/voice-mode-track-b`) and only on the files under "Track B" in `docs/voice/OWNERSHIP.md`. **Contract: protocol
v1, frozen at the commit in PROGRESS.md.** Don't change contract files; write requests into
`docs/voice/CONTRACT-CHANGES.md` and adapt on your side. Nobody can answer questions: decide, and write why.

Read first: `CLAUDE.md` (house style; no emoji; Codicons only; tests are plain Node scripts `test/*.test.js`),
`docs/voice/00-discovery.md`, `docs/voice/DECISIONS.md` (D1, D3, D10), `extension/lib/voice-mode/{protocol,
interfaces}.js` (`talker`, `chunker`), `extension/lib/voice-mode/helper/kural_voice/{engines,__main__}.py`
(subclass `engines.Speaker`; see `FakeSpeaker`), `test/voice-mode/fakes.js` (FakeTalker shows the events),
`extension/lib/ai/claude.js` (`ClaudeProcess`, `ClaudeSession`: how Kural runs Claude Code), `extension/lib/listen/`
(Listen: the existing Supertonic voice in Node, `engines/supertonic.js`, its files in `assets.js`, the page player
`extension/media/listen.js`), the build spec's §7 Phase 2 and §8 (quoted at the end of this brief).

## 1. The voice — `helper/kural_voice/tts.py` (+ `supertonic.py`)

`class Speaker(engines.Speaker)`: `synthesize(text, speed, first)` → `(np.int16 array, sample_rate, word_timings)`.
Port `extension/lib/listen/engines/supertonic.js` to Python on `onnxruntime` (same files, same names as Listen's
download: `duration_predictor.onnx, text_encoder.onnx, vector_estimator.onnx, vocoder.onnx, tts.json,
unicode_indexer.json, F1.json`; Supertone's own Python example is MIT and does the same). Config:
`tts: {engine: "supertonic", dir: <folder with those files>, voice: "F1", steps: 5, firstSteps: <decide>, threads: 4}`.
Dev copy of the files: `build/voice-dev/models/supertonic/`. **Measure**: 3/5/8/15-word chunks, steps 2–5, threads
2/4/8; pick `firstSteps` for the first chunk of a reply (speed vs. quality: listen to WAVs you write into
`build/voice-dev/` and compare RMS/spectra if you can't listen; say what you chose and why). Word timings: Supertonic
predicts one duration per utterance; estimate per word by its share of characters (+ a share for punctuation pauses),
scaled to the real output length — good enough for a bookmark, say so. `warm()` loads the sessions. `models()` →
`{"tts": "supertonic-3 F1"}`. Write `test/voice-mode/bench-speak.py` and put its table in PROGRESS.md.

## 2. The chunker and normaliser — `chunker.js`, `normalize.js` (no vscode)

`class Chunker` (interface `chunker`): `push(text)` → `[{text, spoken}]` for every piece completed so far; `end()` →
the rest; `reset()`. Rules (spec §7 Phase 2): split at `. ? !` (followed by space/end); also at `, ; :` once a piece
passes ~20 words; **the first piece of a reply may end at the first clause boundary (comma/colon/dash) once it has ≥ 4
words**, so the first audio comes sooner; never split inside numbers (3.14, 1,000), versions (v1.2.3), file paths,
URLs, `inline code`, abbreviations (e.g. i.e. Mr. Dr. vs. etc.), or a fenced code block. `spoken` = `normalize(text)`:
markdown stripped (`*_#>` list markers, links → their words), numbers and units to words ("10 kN" → "ten
kilonewtons", "3.5 GB" → "three point five gigabytes", "42%" → "forty-two percent", years read as years), file paths →
"the file app dot ts" (just the last name), URLs → "the link on your screen", code (fenced blocks, long inline code)
→ skipped; the first skipped block in a reply becomes "I've put the code on screen." Pieces that normalise to nothing
are dropped. Table-driven tests: `test/voice-mode-chunker.test.js`, `test/voice-mode-normalize.test.js`.

## 3. The talker — `talker.js` (+ `talker-prompt.md`) (no vscode)

`class Talker extends EventEmitter` (interface `talker`). Constructor `{ model: () => "haiku"|"sonnet", log,
cwd: () => folder, makeProcess: (opts, handlers) => ClaudeProcess-like }` (default `makeProcess` = `new ClaudeProcess`
from `../ai/claude`; tests pass a fake). It runs Claude Code headless like `ClaudeSession` does: `systemPrompt` =
`talker-prompt.md` (the §8 prompt below, refined; it must mention "voice assistant" — the end-to-end fake Claude
recognises the talker by that), `tools: []`, `safeMode: true`, `partial: true`, `noThinking: true`, model from
`model()`. Keep **two** warm processes so a turn never waits for a cancelled one to finish being interrupted; after each
turn send `/clear` (as `ClaudeSession` `clearEach` does) so the CLI keeps no memory of its own — Kural sends the
conversation every turn.

`start({turnId, kind, text, history, context})` builds one user message: the conversation so far (`history`: `[{role:
"user"|"assistant", text}]`, what was actually heard), the job status (`context.job`: `{running, step, changed}` or
null) and the new input. `kind`: `user` (the user said `text`), `progress` (say one short sentence about `text`, a
job step), `job_done` / `job_failed` / `job_stopped` (sum up the result in `text` in one or two sentences, point to
the chat for details; for stopped, say what was already changed). Events: `text {turnId, text}` — the spoken words
streaming, **with the tags removed even when a tag is split across deltas**; `delegate {turnId, task}` for
`<delegate>…</delegate>`; `stop_job {turnId}` for `<stop_job/>`; `done {turnId, text, firstTokenMs}`; `failed {turnId,
message}` (not logged in, rate limited, process died, 20 s with no first token). `cancel(turnId)`: interrupt that
turn's process (`cp.interrupt()`), emit nothing more for it. `warm()` starts the processes (only when Claude is set up:
`ClaudeProcess.start()` returns false otherwise → `failed`). `stop()` kills them. Tag protocol, in the prompt:
"to hand work to Claude Code write `<delegate>a clear, self-contained task</delegate>` and say one short sentence that
you started it; to stop the running job write `<stop_job/>`". Tests (`test/voice-mode-talker.test.js`) with a fake
process: streaming, tags split across deltas, cancel mid-stream (no events after), `/clear` between turns, two
processes, failures, the prompt content.

## 4. The player — `extension/media/voice-mode/player.js` (the chat page)

A plain script like `extension/media/listen.js` (no modules: `window.KURAL_VM_PLAYER = make`, and `module.exports =
make` under Node for tests). `make(d)`, `d = {AudioContext, send(type, fields), now(), every(fn, ms), stopEvery(id),
tap: bool}`; `send` posts a page→host message (`protocol.js` SPECS.page; the page shell adds `v`/`ts`). Returns:

- `enqueue({turnId, chunkId, pcm: Int16Array, sampleRate, text, wordTimings})` — schedules gaplessly after the
  previous chunk (one `AudioContext`, `AudioBufferSourceNode`s started at exact times, all through one `GainNode`);
  chunks of an older turn than the newest seen or of a stopped turn are dropped; chunk ids may arrive out of order
  (play in id order, wait for a missing id briefly).
- `endOfTurn(turnId, lastChunkId)` — after the last chunk has played: `send("playback_finished", {turnId})`
  (`lastChunkId -1`: nothing was made → finished at once).
- `duck(turnId, level, rampMs)` / `unduck(turnId, rampMs)` — gain ramps (`linearRampToValueAtTime`), playing on;
  `send("ducked", …)` once the ramp is scheduled.
- `stop(turnId, fadeMs, reason)` — fade out over `fadeMs` (~80 ms, no click), then stop every source and drop the
  queue, and `send("playback_stopped", {turnId, heardUpToChunk, heardUpToMs, reason})`: the chunk being heard and how
  far into it (ms), using **audible time** = `ctx.currentTime − outputLatency` (use `getOutputTimestamp()`/
  `outputLatency` when available; Bluetooth adds latency), at the moment the fade started.
- `playback_started {turnId, chunkId, outputLatencyMs}` when each chunk becomes audible; `playback_mark {turnId, chunkId,
  playedMs}` about every 100 ms while playing; `reset()`; `setSink(deviceId)` (`ctx.setSinkId` when supported);
  `playing()`; `bookmark()`.
- With `d.tap`, `send("tap", {events})` batches of `{kind: "chunk_start"|"chunk_end"|"gap"|"duck"|"unduck"|"fade_start"|
  "fade_end"|"stop", turnId, chunkId, at, gain}` (`at` in page ms; `gap` when a chunk starts later than the previous
  ended, with `ms`) — the end-to-end tests read these to prove gaplessness and fade timing.

Test `test/voice-mode-player.test.js` with a fake AudioContext whose clock you advance (schedule times, gapless,
ducking, stop + bookmark maths, out-of-order chunks, stale turns, finished). If headless Chrome is around (see
`test/mermaid-page.test.js` for how the repo finds it), also run it once in a real AudioContext.

## Acceptance (evidence in `docs/voice/PROGRESS.md` under "Track B")

- First chunk timing: Haiku first token (measured in a live script against the real `claude`, if logged in:
  `test/voice-mode/talker.live.js`), first chunk text ready, first audio made (TTS ms for the first chunk) — report CPU
  numbers; target end-of-speech → first audio ≤ 1.2 s with a GPU (there is none here: report CPU).
- No gaps between chunks (player tests); chunker/normaliser tables pass; talker tests pass.
- `npm test` passes, including `test/voice-mode-contract.test.js` (your real `Chunker` and `Talker` are checked
  against their interfaces there automatically once the files exist; `new Talker({claude: () => null})` must construct
  without throwing).
- Commit often on your branch; end each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  Don't push; don't touch other tracks' files.

## The spec's talker prompt (§8, a draft you may refine)

```
You are Kural's voice assistant, speaking with a developer inside the Kural code editor.
Everything you write is converted to speech. Write the way people talk.

Style
- Short sentences. One idea per sentence. Start with the answer.
- No lists, headings, tables, markdown, emojis or code in your spoken reply.
- Never read code, file contents, diffs, logs, long paths or URLs aloud. Say what they are
  and that they are on screen.
- Keep replies brief: usually 1–4 sentences. Offer to go deeper instead of going long.
- If you are unsure what the user meant, ask one short question.

Work
- For anything that needs reading or changing files, running commands, searching the repo,
  or more than a quick answer, call delegate_to_claude_code with a clear, self-contained task
  description. Then tell the user in one short sentence that you've started it.
- While a job runs, keep talking normally. Give a short update only when something
  meaningful happens or when asked.
- When a job needs approval, describe the action in one plain sentence and ask yes or no.
  Treat anything other than a clear yes as no.
- When a job finishes, summarise the outcome in one or two sentences and point to the
  chat view for details.

Honesty
- Only describe what actually happened. If a job failed or was stopped, say so plainly.
```

(In Kural, "call delegate_to_claude_code" becomes the `<delegate>` tag; approvals are asked by Kural itself with a
fixed sentence, so the talker never needs to ask them.)
