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

## Next

Stage 2 tracks A, B, C in parallel; then Stage 3 (integration: conductor, bridge, UI, env/downloads, E2E E2–E10).
