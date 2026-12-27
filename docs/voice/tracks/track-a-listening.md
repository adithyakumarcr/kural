# Track A — Listening (voice mode, Stage 2)

You build the helper's ears: voice detection, streaming speech-to-text and turn detection, in Python, inside Kural's
voice helper. Work only in your own worktree/branch (`feature/voice-mode-track-a`) and only on the files listed under
"Track A" in `docs/voice/OWNERSHIP.md`. **Contract version: protocol v1, frozen at the commit in PROGRESS.md.** Don't
change contract files; if the contract is wrong, add a row to `docs/voice/CONTRACT-CHANGES.md` and adapt on your side.
Nobody can answer questions: decide, and write why in your PROGRESS.md section.

Read first: `CLAUDE.md` (house style: plain short comments, the "why"; no emoji; tests are `test/*.test.js` plain Node
scripts printing `ok`/`FAIL`), `docs/voice/00-discovery.md`, `docs/voice/DECISIONS.md` (D1, D5, D8, D11),
`extension/lib/voice-mode/protocol.js` (fromHelper: `vad`, `transcript_partial`, `turn_end`, `utterance_dropped`,
`log`, `error`), `extension/lib/voice-mode/helper/kural_voice/{engines,__main__}.py` (your class is a subclass of
`engines.Listener`; see `FakeListener` for the shape), `test/voice-mode-contract.test.js` (how the helper is driven).

## What to build

`extension/lib/voice-mode/helper/kural_voice/listener.py` with `class Listener(engines.Listener)`, plus `vad.py`,
`stt.py`, `turn.py` as you see fit. `__main__.py` imports `from .listener import Listener` and calls
`Listener(config, emit)`; `emit(type, **fields)` sends a message (thread-safe). `feed(seq, pcm)` gets np.int16 frames of
512 samples (16 kHz, 32 ms) on the reader thread: **queue and return at once**.

Config you receive (`config` dict; Stage 3 fills it from settings; use these defaults when keys are missing):

```
stt:  {model: "base.en", modelDir: <folder holding the CTranslate2 model files>, language: "en", threads: 4..8, computeType: "int8"}
vad:  {threshold: 0.5, minSpeechMs: 96, endSilenceMs: 250, sileroPath: <optional; default: faster_whisper's bundled silero_vad_v6.onnx>}
turn: {smartTurn: true, smartTurnPath: <smart-turn-v3.2-cpu.onnx>, quickMs: 300, silenceMs: 2400, threshold: 0.8}
```

Never download anything from Python. Kural downloads the models (pinned) and passes paths. For development/tests,
fetch the files into the git-ignored `build/voice-dev/models/` yourself (faster-whisper's `WhisperModel(name,
download_root=...)` already cached `base.en`/`tiny.en`/`small.en` there under `models/whisper/`; Smart Turn is at
`build/voice-dev/models/smart-turn/smart-turn-v3.2-cpu.onnx`). Dev venv: `build/voice-dev/venv` (faster-whisper 1.2.1,
onnxruntime 1.32.0, numpy 2.5.5; `scripts/voice-mode/dev-env.sh`).

Behaviour:

1. **VAD**: Silero v6 streaming (input `[1, 576]` = 64 context + 512 new samples, carry `h`/`c`; faster-whisper's
   `vad.py` `SileroVADModel` shows the shapes but runs batched and stateless — write a stateful per-frame one).
   `vad {utt, speaking: true, atMs}` when speech probability ≥ threshold for `minSpeechMs` (atMs = audio time of the
   first speech frame, ms since the first frame fed); `vad {speaking: false}` after `endSilenceMs` of non-speech.
   A new `utt` number starts with speech when no utterance is open; speech resuming before the turn ended keeps the
   same `utt` (send `vad speaking: true` again with it).
2. **Streaming STT**: keep the utterance's audio with ~300 ms of pre-roll before onset. While an utterance is open,
   re-transcribe the growing buffer about every 400 ms (every ~250 ms while `set_speaking(True)`, so Kural can tell an
   interruption quickly) → `transcript_partial {utt, text, ms}`. Partials are latest-wins (skip a pass if the previous
   one is still running). One STT thread; faster-whisper `WhisperModel(...).transcribe(np.float32, language="en",
   beam_size=1, without_timestamps=True, condition_on_previous_text=False)`.
3. **Turn end**: at VAD end, **start the final transcription at once** (so it's ready when the turn ends) and run
   Smart Turn on the last 8 s (see `docs/voice/00-discovery.md` §5 and pipecat's `inference.py`: zero-mean/unit-variance
   normalise, pad right to 128 000 samples, faster_whisper `FeatureExtractor(feature_size=80, chunk_length=8)(x,
   padding=0)[:, :800]`, input `input_features [1,80,800]`, output is already a probability). If p ≥ threshold and the
   transcript doesn't end in a filler/conjunction/comma ("um", "uh", "and", "so", "but", "because", ",") → `turn_end`
   once silence reaches `quickMs`; otherwise when silence reaches `silenceMs`. Speech resuming cancels the pending end.
   `turn_end {utt, text, prob, silenceMs, sttMs, reason: "smart"|"silence"|"ptt"|"max"}` — `sttMs` = how long the
   final transcript took after VAD end (or 0 if it was ready). Cap an utterance at 60 s (`reason: "max"`).
4. **Dropped utterances**: an utterance whose final text is empty or only Whisper's noise words ("you", "Thank you.",
   "[BLANK_AUDIO]", "(music)", a lone "." … when the speech was short or quiet) → `utterance_dropped {utt, why}`, no
   `turn_end`. Speech under 200 ms with no words → dropped.
5. `end_utterance()` (push-to-talk released) → finish now (`reason: "ptt"`); `reset()` → drop the open utterance;
   `set_speaking(b)` → faster partials as above (turn ends still come; Kural decides what they mean); `close()`.
6. `models()` → `{"vad": "silero-v6", "stt": "faster-whisper <model>", "turn": "smart-turn-v3.2"}`.

Also write `extension/lib/voice-mode/listen-files.js` (no vscode): the files Kural must download for listening, each
`{name, file, url, size, sha256}`, pinned to a Hugging Face commit (Systran/faster-whisper-tiny.en|base.en|small.en:
`config.json`, `model.bin`, `tokenizer.json`, `vocabulary.txt`; pipecat-ai/smart-turn-v3 at
`f766f81d3cfdf7737ac64aad813d91bbfd56bf93`, `smart-turn-v3.2-cpu.onnx`, sha256
`2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f`, 8679182 bytes). Get the real sizes/hashes from
the Hub API (`huggingface_hub.HfApi().model_info(repo, files_metadata=True)` gives `lfs.sha256`; small non-LFS files:
hash after download). Export `filesFor(sttModel)` → list.

## Tests (yours)

- `test/voice-mode/py/test_listen.py` (unittest; runs with the dev venv; **skip** with a clear reason when a model file
  is missing): on the fixtures `test/fixtures/voice-mode/*.wav` fed in real 512-sample frames (as fast as possible, but
  the listener must not depend on wall-clock time — drive time from the audio itself; turn ends are measured in audio
  silence), assert: `question.wav` → one turn_end, text ≈ "What does the build script do?"; `pause.wav` (a real
  2.2 s mid-sentence pause) → **one** turn, not two (the build spec's E3; if the default thresholds can't do it, keep the
  test, report the numbers); `um.wav` → one turn; `typing.wav` → no vad, no turn (E6); `cough.wav` → no turn_end
  (dropped or no speech); `mmhmm.wav` → a turn_end "Mm-hmm" (Kural decides it's a backchannel); partials appear before
  the turn end. **Important:** turn timing comes from audio time, so tests can feed faster than real time; but make sure
  the listener's internal ordering is deterministic in tests (e.g. a `sync` option where STT runs inline, or wait for the
  STT thread before advancing silence decisions).
- `test/voice-mode-listen.test.js` (Node): runs the Python tests with the found Python (`test/voice-mode/python.js`
  `testPython({need: ["numpy", "faster_whisper", "onnxruntime"]})`), skips without one; and one run through the real
  `HelperClient` with `engines: "real"` (TTS missing is fine: the helper reports `engine_failed` for speaking and keeps
  listening) feeding `question.wav` in real time order and checking `vad`/`turn_end` arrive.
- `test/voice-mode/bench-listen.py`: per fixture, VAD end → final transcript ms, turn_end delay after speech end, and
  partial pass time; CPU numbers for tiny/base/small. Put the table in your PROGRESS.md section.

## Acceptance (record evidence in `docs/voice/PROGRESS.md` under "Track A")

- Partials appear while speaking; final text ≤ 500 ms after turn end on this CPU (report per model).
- The 2.2 s pause in `pause.wav` doesn't end the turn (or a known gap with numbers).
- Typing alone doesn't trigger a turn; a cough doesn't produce a turn_end.
- `node test/run.js` still passes (`npm test`), including `test/voice-mode-contract.test.js`.
- Commit often on your branch with clear messages (end each commit message with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`). Don't push, don't touch other tracks' files.
