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
  - `npm test`: all files pass (the chat's wiring was ordered to match two existing tests' expectations)
  - CI: `build.yml`'s test job makes the helper's Python (numpy only) so the contract tests run there too.
- Measurements (CPU, Intel Core Ultra 7 255H): faster-whisper base.en 265–295 ms a pass (tiny 202–220, small 731–814);
  Smart Turn v3.2 31–66 ms; Haiku first token through the `claude` CLI 549–697 ms.

## Stage 2 — tracks

Contract frozen at commit `c74f746` (protocol v1).

Fanned out to three agents in their own worktrees (A listening, B speaking, C barge-in). Each writes its section below.

### Track A — Listening (branch `feature/voice-mode-track-a`, 17 Dec 2026)

**What was built.**
- `helper/kural_voice/vad.py`: Silero v6 streaming, one 512-sample frame at a time, carrying `h`/`c` and the 64-sample
  context (faster-whisper's bundled `silero_vad_v6.onnx`, nothing downloaded). Onset = `vad.threshold` (0.5) for
  `vad.minSpeechMs` (96); once speaking a frame counts as speech down to threshold − 0.15 (Silero's own hysteresis).
- `stt.py`: faster-whisper from a local folder only (`local_files_only`, `stt.modelDir` = the model's folder, Kural's
  download folder holding `faster-whisper-<model>/`, or a faster-whisper download_root), greedy, no timestamps,
  **temperature 0 only** (the default fallback can re-run the decoder: a spike for nothing on short requests); the
  noise-word rule (`[BLANK_AUDIO]`, `(music)`, `*cough*`, "." → always dropped; "you", "Thank you.", "bye"… dropped only
  when the speech was < 500 ms or its loudest frame under ~-40 dBFS, so a real "Thank you." still reaches Kural).
- `turn.py`: Smart Turn v3.2 exactly as pipecat's inference (8 s, zero mean/unit variance, right-padded, 80×800
  features) on **the utterance's own audio** (from its pre-roll), plus `unfinished_text` (ends in ",", "-", "...",
  um/uh/er/erm, and/so/but/because/or, the/a/an).
- `listener.py`: the `Listener`. feed() only queues; one worker thread owns the state and sends every message (so they
  are in audio order); Whisper on two lanes. All decisions in **audio time**; `config.sync: true` (tests) runs
  everything inline. Per utterance: `vad on` (atMs = first speech frame) with 300 ms pre-roll kept → partials every
  400 ms of audio (250 ms after `mode speaking:true`), skipped while the previous partial still runs → after 64 ms of
  silence a speculative final pass (if the speech goes on it was just a partial) → `vad off` after 250 ms (atMs = end
  of the last speech frame) and Smart Turn → `turn_end` at 300 ms of silence if p ≥ 0.8 and the words don't trail off,
  else at 2400 ms; speech back for ≥ 96 ms first → `vad on` again, same `utt`. Push-to-talk (`end_utterance`) and the
  60 s cap close the utterance's audio at once (a new one can start) and send `turn_end` when its text is ready.
- `listen-files.js`: `filesFor(model)` → Whisper tiny.en/base.en/small.en (config, model.bin, tokenizer, vocabulary) at
  their Systran commits + Smart Turn at `f766f81`, each `{name, file, url, size, sha256}` (Hub API `lfs.sha256` for
  model.bin; the small files hashed after download; both agree with the cached copies). Names `sttConfig`, `sttModel`,
  `sttTokenizer`, `sttVocabulary`, `smartTurn`; files under `faster-whisper-<model>/` and `smart-turn/`.
- No new Python packages (requirements.txt unchanged).

**Decisions (and why).**
- **Two Whisper lanes instead of the brief's one STT thread.** A final waited behind a partial that had started just
  before the speech ended (half a pass on average). Now partials and finals run on two CTranslate2 workers that share
  `stt.threads` (half each: 4 + 4 when Kural passes 8), and a final takes the partial lane if its own is busy with a
  pass the speech outran. Measured, base.en: speech end → turn_end median 417 ms (one lane, 8 threads) → 369–392 ms.
  `stt.lanes: 1` brings back the single thread. (4 threads per pass ≈ 8 on this CPU: 6 P-cores + 10 E-cores; 12 is
  slower.)
- **The speculative final starts after 64 ms of silence** (`stt.earlyFinalMs`), not at the VAD end: the final text is
  usually ready before the 300 ms quick end (sttMs 0–250 ms below). If speech resumes, its text is shown as a partial.
- **Smart Turn listens to the utterance, not the whole stream**: on pause.wav "And so my fellow Americans" scores 0.79
  with 0.4 s of leading silence in the window but 0.24–0.63 on the utterance's own audio; true ends score ≥ 0.9 either way.
- **Smart Turn's onnxruntime sessions don't spin** (`allow_spinning 0`, 2 threads; Silero 1): with a default session
  alive next to it a base.en pass went from ~0.3 s to ~0.6 s.
- **A missing Smart Turn file isn't fatal**: a `log warn`, turns end on silence (`models().turn` = "silence").

**Tests.** `test/voice-mode/py/test_listen.py` (22 tests; skip without the models) and `test/voice-mode-listen.test.js`
(the pins, the Python tests, and one real-helper run through `HelperClient` with `engines: "real"`): all pass with
base.en (default), and with `KURAL_LISTEN_MODEL=tiny.en` and `small.en`. question.wav → one turn "What does the build
script do?" (smart, p 0.98); um.wav → one turn ("Can you um... look at the failing test?"; the filler holds the first
pause, 1.6 s); mmhmm.wav → one turn "Mm-hmm."; **typing.wav → no vad at all; cough.wav → no vad, no turn** (Silero
max p 0.02 / 0.03); partials arrive while speaking; push-to-talk mid-sentence; reset; the 60 s cap (tested at 1.5 s);
faster partials while Kural speaks; silence-only mode; the noise/filler rules; the threaded mode fed faster than real
time. Real helper: ready in 0.7–0.9 s, `turn_end` 382–405 ms after the speech ended (wall clock, over stdio).
**pause.wav with the defaults → two turns** (known gap below; kept as an `expectedFailure` test); with
`turn.silenceMs` 3000 → one turn with the whole sentence (passes).

**Latency** (`test/voice-mode/bench-listen.py`, each recording fed in real time to the threaded Listener; CPU only;
load average ~3 from the other tracks during the run; all in ms):

| model | speech end → final text (median / max) | speech end → turn_end, smart (median / max) | VAD end → final (sttMs, median) | partial pass (median) | load + warm-up | memory (RSS after load / peak) |
|---|---|---|---|---|---|---|
| tiny.en | 208 / 252 | 289 / 335 (the 300 ms quick end) | 0–27 | 166 | 0.4 s | 292 / 473 MB |
| base.en | 402 / 474 | 392 / 474 | 155 | 285 | 0.6–0.7 s | 345 / 567 MB |
| small.en | 1270 / 1738 | 1271 / 1738 | 1044 | 1152 | 1.7–1.9 s | 895 / 1131 MB |

Under heavier load (load average 5–8 while other tracks benchmarked) base.en was 455–512 ms median, up to 760 ms, and
passes took 400–550 ms: these numbers move with whatever else the computer does. Smart Turn: 31–120 ms per check.

**Acceptance.** Partials while speaking: yes. Final text ≤ 500 ms after the speech ends: **tiny.en yes, base.en yes at
normal load** (max 474 ms; over 500 when the machine is busy), **small.en no** (~1.3 s: not usable for a live
conversation on this CPU; keep it out of the menu or label it slow). The 2.2 s pause: **known gap** (A1). Typing: no
turn (no vad). Cough: no turn_end. `npm test`: **all 162 test files pass** (incl. `voice-mode-contract` and
`voice-mode-listen`; real helper there: ready in 876 ms, turn_end 380 ms after the speech ended).

**Known gaps.**
1. **pause.wav splits into two turns with the defaults.** Its pause is 2.85 s by the VAD (2.59 → 5.44 s), not 2.2 s,
   and `turn.silenceMs` is 2400; Smart Turn does say "unfinished" (p 0.24), so the turn ends on silence at 2400 ms,
   not early. One turn with `silenceMs` ≥ 2900. Request **A1** in CONTRACT-CHANGES.md (remake the fixture or default
   3000). Also: after a split, the later JFK fragments are short, sound finished to Smart Turn (0.94–0.98) and become
   turns of their own; in one utterance (silenceMs 3000) they score 0.01–0.03 and don't.
2. **Synthetic voice always sounds finished** to Smart Turn (0.98–0.99 even mid-sentence, as found in Stage 1), so the
   fixtures can't show Smart Turn holding a turn except pause.wav; a 0.35 s gap in interrupt.wav ("Wait, stop. Tell
   me…") is sometimes one turn, sometimes two, depending on how fast the final pass is (the turn needs its text).
3. **small.en is too slow** for live use here (above). distil-small.en isn't pinned (its pass time was the same).
4. **The real microphone wasn't tried** (Chromium's echo cancellation, room noise, a real cough or keyboard): only the
   fixtures. A noise-word hallucination on real noise is caught only by the short/quiet rule.
5. Latency numbers were taken while the other tracks were running benchmarks on the same CPU.

**For Stage 3 (integrating the Listener).**
- Config keys read (defaults when missing): `stt.{model: "base.en", modelDir, language: "en", threads: 4..8 (cpu/2),
  computeType: "int8", partialMs: 400, partialFastMs: 250, earlyFinalMs: 64, lanes: 2}`,
  `vad.{threshold: 0.5, minSpeechMs: 96, endSilenceMs: 250, preRollMs: 300, sileroPath}`,
  `turn.{smartTurn: true, smartTurnPath, quickMs: 300, silenceMs: 2400, threshold: 0.8, threads: 2, maxMs: 60000}`,
  `sync` (tests only). Your `helperConfig()` fits as is: `modelDir` = `<models>/listen` works (the helper finds
  `faster-whisper-<model>/` inside), and `Assets.paths().smartTurn` is the Smart Turn path. `stt.threads` is
  listening's whole budget (two lanes × half); Smart Turn adds 2 threads for ~50 ms at each VAD end, Silero 1.
- `configure()` applies timing/threshold changes at once; a different model/threads needs a helper restart (it logs so).
- The constructor loads and warms everything (Whisper on both workers, Smart Turn), so `ready` means ready: about
  0.7–0.9 s for the whole helper with base.en. Memory ~350 MB resident with base.en (two CTranslate2 replicas), peak
  ~570 MB while warming.
- `vad speaking:false` `atMs` is where the speech stopped (end of the last speech frame), not when it was detected.
- `turn_end.prob` is present only when Smart Turn ran; `sttMs` is the wait after the VAD end (0 = ready).
- A push-to-talk release with no utterance open sends nothing.
### Track B — Speaking (branch `feature/voice-mode-track-b`) — done, 17 Dec 2026

All numbers are CPU only (Intel Core Ultra 7 255H, 16 threads, no GPU driver), measured while the Track A and Track C
agents were running on the same machine, so expect some noise.

**Built (and why)**

- `helper/kural_voice/supertonic.py`: Listen's Supertonic engine (`lib/listen/engines/supertonic.js`) ported to Python on
  onnxruntime, same files and names as Listen's download. Characters the model doesn't know are left out (Listen passed
  them as -1).
- `helper/kural_voice/tts.py` `Speaker`: config `tts: {engine: "supertonic", dir, voice: "F1", steps: 5, firstSteps: 4,
  threads: 4, seed: null}` (`dir` falls back to `$KURAL_VOICE_TTS_DIR`). The voice leaves 0.3-0.6 s of silence at both
  ends of every clip (Listen trims it on its page); the Speaker trims in the helper instead (30 ms lead-in, 40 ms of the
  voice's own decay, then a pause by the chunk's ending: 200 ms after a sentence, 100 ms after a clause, 60 ms otherwise;
  6 ms fades), so the page plays chunks back to back. Word timings are estimated (one duration per utterance from the
  model; each word's share by its characters plus a share for the pause after punctuation, scaled to the voiced part):
  fine for a bookmark, not for lip sync. `warm()` loads the four sessions and makes one first-chunk-sized sentence (a
  one-word warm-up left the first real chunk ~120 ms slower). `models()` → `{"tts": "supertonic-3 F1"}`.
- `normalize.js` + `chunker.js` (no vscode). Pieces end at `. ? ! …` + space/new line, at new lines, around fenced code
  (one piece, held until it closes); at `, ; :` or a dash past 20 words; **the first piece of a reply already at its first
  comma/colon/semicolon/dash once it has 4 words**; anywhere past 45 words. Never inside numbers, versions, paths, URLs,
  inline code, after abbreviations (e.g. i.e. Mr. Dr. vs., etc. before a small letter) or a list's "1.". A mark at the end
  of what has arrived waits for the next character. The normaliser strips Markdown, reads numbers/units/money/percent/
  ordinals/times/ISO dates/decades/years, files as "the file app dot T S", URLs as "the link on your screen", short inline
  names as words (`parse()` → "parse", camelCase → words), long inline code as "the command/code on screen", and the
  first fenced block of a reply as "I've put the code on screen." (later ones silent). A code piece counts as the reply's
  first piece (its sentence is already the first audio).
- `talker.js` + `talker-prompt.md` (no vscode; `require("../ai/claude")` only inside the default `makeProcess`, because
  claude.js needs vscode). Constructor `{model: () => "haiku"|"sonnet", log, cwd: () => folder|null, makeProcess(opts,
  handlers), firstTokenMs: 20000, pool: 2, restartAfter: 40}`; unknown keys are ignored (`new Talker({claude: () =>
  null})` constructs). `ClaudeProcess` options: `{name: "voice-talker", model, systemPrompt: talker-prompt.md, tools: [],
  safeMode: true, partial: true, noThinking: true, cwd}`. Two warm processes; a turn goes to a free one; if both are busy
  (one answering, one still stopping a cancelled turn) a third starts at once and is retired after its turn. After every
  turn `/clear`. Each turn's message:
  `<conversation>` "User: …" / "You: …" lines (or "(This is the start of the conversation.)") `</conversation>`,
  `<job>` "No job is running." or "A job is running. Its current step: … Files changed so far: …" `</job>`,
  `<now>` per kind: user "The user just said:\n…"; progress "…Say one short sentence about it, or nothing at all…";
  job_done "…Sum it up in one or two sentences and say the details are in the chat."; job_failed "…Say so plainly…";
  job_stopped "…Say that it stopped and what it had already changed…" `</now>`. Text from elsewhere can't open or close
  those sections or write a tag (`<` of those names becomes `‹`). Tags are stripped from the stream by a small streaming
  parser (`TagStream`) even when split across deltas; a reply ending inside `<delegate>` still delegates; a half tag at the
  very end isn't spoken. `failed` messages: not set up, not logged in, usage limit, process died, no first word in 20 s
  (that process is replaced). `warm()` returns false when Claude isn't set up (no event: `failed` needs a turnId, so the
  next `start()` answers `failed`).
- `media/voice-mode/player.js` (`window.KURAL_VM_PLAYER = make`, `module.exports` under Node). `make(d)` with
  `d = {AudioContext, send(type, fields), now(), every(fn, ms), stopEvery(id), tap}` returns
  `{enqueue({turnId, chunkId, pcm, sampleRate, text, wordTimings}) → bool, endOfTurn(turnId, lastChunkId), duck(turnId,
  level = 0.2, rampMs = 60), unduck(turnId, rampMs = 150), stop(turnId, fadeMs = 80, reason = "interrupt"), reset(),
  setSink(deviceId) → Promise, playing() → bool, bookmark(turnId?) → {turnId, chunkId, ms, heard}, tick()}`. Messages
  sent: `playback_started {turnId, chunkId, outputLatencyMs}`, `playback_mark {turnId, chunkId, playedMs}` (every 100 ms
  while playing), `playback_finished {turnId}`, `ducked {turnId, level, rampMs}`, `playback_stopped {turnId,
  heardUpToChunk, heardUpToMs, reason}` (sent after the fade ends; nothing heard yet → chunk 0, 0 ms), `tap {events}` with
  `chunk_start/chunk_end/gap/duck/unduck/fade_start/fade_end/stop`. Audible time = `getOutputTimestamp()` when it has a
  real reading, else `currentTime − outputLatency` (or `baseLatency`). A missing chunk id is waited for 1.5 s once a later
  one is here, then skipped; with nothing later queued it waits for the conductor (TTS may simply be slow). A new turn
  without a stop queues after the old turn's audio. After a stop the gain returns to 1 10 ms after the fade, and nothing
  new starts before then.

**Tests** (all pass; `npm test`: all 165 files pass, including `voice-mode-contract.test.js` with the real Chunker and
Talker)

- `test/voice-mode-normalize.test.js` 91-row table + code-sentence/number/file checks (5 ok).
- `test/voice-mode-chunker.test.js` 28-row table, each fed all at once, a character at a time and two random splits;
  first piece timing, waiting on a trailing mark, reset, the 45-word cut, options (7 ok).
- `test/voice-mode-talker.test.js` stand-in process: streaming, tags across deltas (+200 random splits), cancel
  mid-stream (no events after, next turn on the other process at once), a third process when both are busy, `/clear`,
  messages for every kind, set_model, every failure, stop (13 ok).
- `test/voice-mode-player.test.js` stand-in AudioContext with a movable clock (12 ok), plus **a real AudioContext in
  headless Chrome** (largest gap between chunks 0.0-0.1 ms, which is the tap's rounding; context 48 kHz, outputLatency
  0.04 s; stop + bookmark + finished), plus it runs `test/voice-mode/py/test_tts.py` (11 ok: trimming, timings, config,
  firstSteps, the real voice, and the real helper process answering `speak` with trimmed audio). Without the dev Python or
  Chrome those parts say "skipping".
- Live: `node test/voice-mode/talker.live.js` (real `claude` + Chunker + helper voice; 15 Haiku requests over three runs).

**The voice: time per chunk** (`test/voice-mode/bench-speak.py`, median of 3, trimmed output; audio length in brackets)

| Threads | Steps | 3 words | 5 words | 8 words | 15 words |
|---|---|---|---|---|---|
| 2 | 2 | 124 ms (1.2 s) | 146 (1.6 s) | 215 (2.3 s) | 410 (5.5 s) |
| 2 | 3 | 167 (1.0 s) | 201 (1.5 s) | 289 (2.3 s) | 551 (5.2 s) |
| 2 | 4 | 210 (0.9 s) | 251 (1.4 s) | 361 (2.3 s) | 700 (5.2 s) |
| 2 | 5 | 259 (0.9 s) | 306 (1.3 s) | 436 (2.3 s) | 844 (5.2 s) |
| 4 | 2 | 147 (1.0 s) | 177 (1.5 s) | 254 (2.5 s) | 404 (5.4 s) |
| 4 | 3 | 172 (0.9 s) | 204 (1.4 s) | 297 (2.3 s) | 539 (5.1 s) |
| **4** | **4** | **206 (1.0 s)** | **249 (1.5 s)** | **347 (2.3 s)** | **600 (5.3 s)** |
| **4** | **5** | **256 (0.9 s)** | **300 (1.4 s)** | **415 (2.1 s)** | **720 (5.2 s)** |
| 8 | 2 | 550 (1.1 s) | 483 (1.6 s) | 596 (2.2 s) | 910 (5.2 s) |
| 8 | 5 | 617 (0.9 s) | 780 (1.4 s) | 1045 (2.2 s) | 1395 (5.3 s) |

Every chunk is made 3-12x faster than it plays, so only the first chunk's time is ever waited for. 8 threads is 2-3x
slower than 4 on this CPU (oversubscription across its P/E cores); 2 is as fast as 4 for short chunks.

**Quality by steps** (12 talker-like sentences x 3 noise seeds; Whisper small.en transcribes each WAV; WAVs in
`build/voice-dev/tts-samples/`)

| Steps | Word error rate | Clips with any error | log-mel distance to 8 steps |
|---|---|---|---|
| 1 | 93.0 % | 36 of 36 | 1.337 |
| 2 | 26.6 % | 27 of 36 | 1.360 |
| 3 | 18.3 % | 18 of 36 | 1.085 |
| 4 | 0.8 % | 3 of 36 | 0.703 |
| 5 | 0.8 % | 3 of 36 | 0.476 |
| 8 | 0.8 % | 3 of 36 | 0.000 |

(The 3 errors at 4, 5 and 8 steps are the same one: "meant" heard as "mean".) **firstSteps = 4**: as understandable as
5, 50-120 ms sooner for a first chunk of 5-15 words. 3 steps saves another ~50 ms but mangles words in half the clips
("login page" → "noggin pod"); 2 is worse. Later chunks keep 5 (closer to the 8-step sound, and their time is hidden
behind playback). I couldn't listen; the choice rests on the Whisper check and the spectral distance.

**Talker and the first audio** (`talker.live.js`, real Haiku through `claude`, warm processes)

| Run / turn | First token | First chunk text ready | First audio made (TTS) |
|---|---|---|---|
| 3/1 user, a question | 810 ms | 915 ms | 1345 ms (428) |
| 3/2 user, delegates | 663 ms | 691 ms | 985 ms (294) |
| 3/3 user, stop_job | 482 ms | 584 ms | 899 ms (313) |
| 3/4 job_done | 1903 ms | 1921 ms | 2180 ms (257) |
| 3/5 user | 1166 ms | 1206 ms | 1504 ms (298) |

Over all 15 requests: Haiku's first token median **697 ms** (482-1903 ms; Stage 1 measured 549-697). The first chunk's
text is ready 20-110 ms after the first token (run 3, after the prompt fix below; the 4-word clause rule; a sentence like "Both let and const make variables
block-scoped." has no clause to cut at). The first audio is made 260-560 ms after that (5-12 words at 4 steps, slower
than the bench while the talker's process and the other agents run). From the start of a turn (= end of speech plus
speech-to-text, Track A) to the first audio made: median **~1.3 s on CPU** (0.9-2.2 s), plus ~50 ms for the page to
start playing. The 1.2 s target assumes a GPU; here the talker's first token alone is ~0.7 s.

The live run found two things, fixed: the talker wrote `<delegate>…</delegate>` before its spoken sentence (the first
audio waited ~0.6 s for the task's words), and the task named the talker's empty temp folder as "the project". The prompt
now says the sentence first, then the tag, and never to name a folder (Stage 3 should also pass `cwd: () => <project>`).

**Memory and startup**: the helper with only the voice: ready in 0.87-0.92 s (Python start, the four sessions ~0.5 s,
the warm-up sentence); the voice's four sessions take ~490 MB RSS (measured in the bench process). The two warm talker processes: ~205 MB each (411 MB), ready 1-3 s
after `warm()`.

**Known gaps**

- The voice was judged by Whisper and a spectral distance, not by ear.
- Word timings are estimates (characters + punctuation), not from the model.
- CPU sharing: in the helper, speech-to-text (Track A) and the voice run on the same cores; with faster-whisper's threads
  busy the first chunk will be slower than measured here. Not measured together (Track A's listener isn't on this branch).
- The helper makes speech one request at a time, in order, across turns: the conductor must `cancel(oldTurnId)` when a
  new turn starts, or the new turn's first chunk waits behind the old turn's (seen in the live run before the script did
  that).
- The first chunk can still be a long sentence (no clause to cut at): 12 words took ~430-550 ms to make.
- The two talker processes cost ~410 MB; `pool: 1` halves it at the cost of a new turn waiting for an interrupted one.
- The player's real-AudioContext check ran in headless Chrome, not in the chat webview with a real device; Bluetooth
  latency and `setSinkId` weren't tried with real hardware.
- `macOS`-style mixed names and other spoken edge cases are read as written; abbreviations outside the list are spelled
  by the voice.

**Contract change requests**: none. Notes for Stage 3: cancel old turns in the helper (above); `warm()` returns false
instead of an event when Claude isn't set up; a code piece's `text` is the code itself (use `spoken` for captions, or
show code captions differently); the Python voice tests are run from `test/voice-mode-player.test.js` because no
Track B file was meant to be a Python runner (move them to a dedicated runner if you prefer).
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

## Stage 3 — integration (lead) — done, 17 Dec 2026

- Merged A → B → C (only PROGRESS.md / CONTRACT-CHANGES.md conflicted: both kept). Contract changes: A1 accepted as a
  fixture fix (pause.wav remade with a real 2.2 s pause; default stays 2400), C1 accepted (`mic_ready.processing`): D13,
  D14. Voice jobs never run in Auto: D15.
- Built here: `conductor.js` (effect runner, latency record, helper restarts with back-off), `bridge.js` + the chat's
  `observeTab`/`tabEvent`/`answerPermission`, `env.js` (pinned uv → own Python → `requirements.lock` with hashes →
  models), `index.js` (session, consent, settings, test hooks), the page's `ui.js` (button, bar, Turn on sound), CSS, the
  command and keybinding, the guide, the wiki page, release notes, CLAUDE.md.
- Bugs the end-to-end runs found and fixed: no chat page in headless tests (the test opens it); **sound blocked by
  Chromium's autoplay rule** unless started within ~5 s of a click (the player unlocks in the button's click; "Turn on
  sound" otherwise; tests click the real button); **the barge-in policy didn't hear speech ending while Kural was quiet**,
  so the next answer was cut off at once (it hears every vad event now); the first spoken progress update came right
  after "On it" (now 25 s later); the fake Claude matched the wrong part of the talker's message, and a title helper's
  request looked like a refused card (fake fixed); the model files' subfolders weren't created on first install.
- With real Claude: Haiku asked "which file?" instead of delegating "the old notes file" (prompt: delegate loosely named
  project items); an approval read a raw command aloud ("cat the file notes old dot text; ls src; git …") because Claude
  Code gave no description (now only the programs: "a command that uses cat, ls and git").
- Results: `npm test` 171/171; E1–E10 + E2b pass in the installed app; R1/R2 (real Claude) and S1 (first start) pass;
  the real install (`env.live.js`) passes. Final report: `docs/voice/FINAL-REPORT.md`.

## Next

For Adithya: the manual checklist (`docs/voice/manual-test-checklist.md`), and a review of the pull request.
