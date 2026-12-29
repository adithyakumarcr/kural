"""The helper's ears: voice detection (Silero), streaming speech-to-text (faster-whisper) and turn ends (Smart Turn +
silence). Moved from 1.x; new: a held key (begin, end), hotwords, and a conversation (`two`): the microphone stays open while
Kural speaks, every piece of sound holds what the loudspeaker plays too, and echo.py takes that out.

Threads: feed() only queues the frame (it runs on the helper's reader thread). One worker thread owns all the state and
sends every message, so their order is the audio's order; Whisper runs on two lanes (threads), one for partials and one
for finals, and hands the text back to the worker. Every decision is made in audio time (ms since the first frame),
never wall-clock time, so a test can feed a recording faster than real time and get the same turns. With config
{"sync": true} (tests) there are no threads at all: feed() does the work, Whisper included, before it returns.

An utterance: speech starts (Silero over `vad.threshold` for `vad.minSpeechMs`) → `vad speaking:true` with ~300 ms of
audio before it kept → partial transcripts every ~400 ms → silence: with its first frame (`stt.earlyFinalMs`) a
speculative final pass starts, and beside it Smart Turn listens to the utterance; when both think that this was all, the
words go out as `early`, long before the silence says so (whoever answers begins to think then, and takes it back when the
speech goes on) → `vad speaking:false` after `vad.endSilenceMs` → `turn_end` at `turn.quickMs` of silence when Smart Turn
says finished and the words don't trail off; when it is in two minds it is asked again with more silence (ASK) and `turn.midMs`
is enough; else at `turn.silenceMs`. Speech that comes back first continues the same utterance.
"""
import collections
import math
import queue
import threading
import time
import traceback

import numpy as np

from . import engines
from .echo import B, Echo
from .stt import Transcriber, default_threads, noise_kind
from .turn import SmartTurn, unfinished_text
from .vad import FRAME, SileroVAD

RATE = engines.RATE
FRAME_MS = FRAME * 1000.0 / RATE  # 32 ms
SHORT_MS = 500         # "short" speech for the noise-word rule
QUIET_RMS = 0.01       # "quiet" speech (about -40 dBFS at its loudest frame) for the noise-word rule
HELD_MS = 20000        # a held key: so much before the start Silero sees is kept (Whisper looks at 30 s at once)
MAYBE = 0.15           # a held key: a frame Silero finds this likely, or one this loud beside the loudest, may be a soft word
SOME = 0.25            # a held key: one frame this likely, and what he said is written down although Silero never saw a start
SOFT, SOFT_FRAMES = 0.3, 5   # much too loud a microphone makes Silero unsure of every word: so likely on average, it is speech too (typing, a cough, hiss: at most 0.2)
LEVEL, MOST = 0.06, 12.0      # a conversation: how loud his words should come (the browser's automatic gain is off), and at most so many times louder
LEAK, OVER, FADE = 0.04, 3.0, 0.92      # while Kural speaks: speech is his when it is this much of the echo of the last moments, and so many times what mostly stays of it
ROUGH, CUT = 0.3, 0.98        # a microphone set too loud cuts Kural's sound off, and what is cut off can't be taken out: then he must be this loud beside it
LEARN, KNOWN, FIT, FRESH = 60, 0.1, 16, 0.05    # Kural's first words: until the echo is known (so little of it stays; at most 60 frames, 1.9 s) what he says waits, then it is heard as if it came now
STAY = 8                      # frames
ASK, HALF = (250, 480, 864), 0.65  # ms of silence at which Smart Turn, not sure yet, is asked again; from HALF on it is in two minds
NEG_GAP = 0.15         # Silero's own hysteresis: once speaking, a frame counts as speech down to threshold - 0.15


def _num(d, key, default):
    try:
        v = d.get(key, default)
        return default if v is None else float(v)
    except (TypeError, ValueError, AttributeError):
        return default


class Settings:
    """The config Kural sends (defaults when a key is missing; Stage 3 fills it from kural.voiceMode.* settings)."""

    def __init__(self, config):
        c = config or {}
        stt, vad, turn = c.get("stt") or {}, c.get("vad") or {}, c.get("turn") or {}
        self.model = str(stt.get("model") or "base.en")
        self.model_dir = stt.get("modelDir")
        self.language = str(stt.get("language") or "en")
        self.threads = int(_num(stt, "threads", default_threads()))
        self.compute_type = str(stt.get("computeType") or "int8")
        self.partial_ms = _num(stt, "partialMs", 400.0)
        self.early_ms = _num(stt, "earlyFinalMs", 32.0)
        self.lanes = 2 if int(_num(stt, "lanes", 2)) >= 2 else 1
        self.vad_threshold = _num(vad, "threshold", 0.5)
        self.min_speech_ms = _num(vad, "minSpeechMs", 96.0)
        self.end_silence_ms = _num(vad, "endSilenceMs", 250.0)
        self.pre_roll_ms = _num(vad, "preRollMs", 1000.0)
        self.silero_path = vad.get("sileroPath")
        self.smart_turn = bool(turn.get("smartTurn", True))
        self.smart_turn_path = turn.get("smartTurnPath")
        self.smart_threads = int(_num(turn, "threads", 2))
        self.quick_ms = _num(turn, "quickMs", 300.0)
        self.mid_ms = _num(turn, "midMs", 1500.0)
        self.silence_ms = _num(turn, "silenceMs", 2400.0)
        self.turn_threshold = _num(turn, "threshold", 0.8)
        self.max_ms = _num(turn, "maxMs", 60000.0)
        self.long_ms = _num(turn, "longMs", 14000.0)      # while a key is held: a part ends at a pause only when it is this long
        self.pause_ms = _num(turn, "pauseMs", 600.0)
        self.sync = bool(c.get("sync"))


class _Job:
    __slots__ = ("kind", "utt", "audio", "end_ms", "text", "ms", "done", "started", "finish", "p", "told")

    def __init__(self, kind, utt, audio, end_ms):
        self.kind, self.utt, self.audio, self.end_ms = kind, utt, audio, end_ms
        self.text, self.ms, self.done, self.started, self.finish = None, 0.0, None, time.monotonic(), None
        self.p, self.told = None, False


class _Lane:
    """One thread running Whisper passes (or Smart Turn's) one after another, holding at most one waiting job (a newer one replaces it).
    Two lanes by default, partials and finals, on two CTranslate2 workers: a final never waits behind a partial that
    started just before the speech ended (that wait was ~half a pass, often 150 ms, of the delay after you stop)."""

    def __init__(self, name, run, out, says="stt"):
        self.cv = threading.Condition()
        self.next = None
        self.running = False
        self.stopped = False
        self.run, self.out, self.says = run, out, says
        threading.Thread(target=self._loop, name=f"listen-{name}", daemon=True).start()

    def put(self, job):
        """→ True when it replaced a waiting job (which then never runs)."""
        with self.cv:
            dropped, self.next = self.next, job
            self.cv.notify()
        return dropped is not None

    def idle(self):
        with self.cv:
            return self.next is None and not self.running

    def stop(self):
        with self.cv:
            self.stopped = True
            self.cv.notify()

    def _loop(self):
        while True:
            with self.cv:
                while self.next is None and not self.stopped:
                    self.cv.wait()
                if self.stopped:
                    return
                job, self.next = self.next, None
                self.running = True
            self.run(job)
            with self.cv:
                self.running = False
            self.out.put((self.says, job))


class Listener(engines.Listener):
    def __init__(self, config, emit):
        super().__init__(config, emit)
        t0 = time.monotonic()
        self.s = Settings(config)
        self.vad = SileroVAD(self.s.silero_path)
        # stt.threads is listening's whole budget: with two lanes (partials, finals) each pass gets half,
        # and three at least: with fewer it takes a fifth longer, more than four gain nothing on a sentence
        lanes = 1 if self.s.sync else self.s.lanes
        per = self.s.threads if lanes == 1 else max(3, self.s.threads // 2)
        self.stt = Transcriber(self.s.model_dir, self.s.model, per, self.s.compute_type, self.s.language, workers=lanes)
        self.smart = None
        if self.s.smart_turn:
            try:
                self.smart = SmartTurn(self.s.smart_turn_path, self.s.smart_threads)
            except Exception as e:  # noqa: BLE001 (no Smart Turn: turns end on silence alone, as in v1)
                self.emit("log", level="warn", msg=f"Smart Turn unavailable, turns end on silence only: {e}")
        self.stt.warm()
        if self.smart:
            self.smart.prob(np.zeros(RATE, dtype=np.float32))
        self.load_ms = round((time.monotonic() - t0) * 1000)
        self.emit("log", level="info", msg=f"listening ready in {self.load_ms} ms: faster-whisper {self.s.model} "
                  f"({lanes} x {per} threads, {self.s.compute_type}), Silero v6, "
                  f"{'Smart Turn v3.2' if self.smart else 'silence only'}")
        self.hold = False            # a key is held: only letting go ends it (or a pause in something long)
        self.marks = []              # "end" asked for: answered with "listened" when every text before it is out
        self.audio_ms = 0.0
        self.rest = np.zeros(0, dtype=np.float32)   # samples waiting for a whole 512-sample frame
        self.two = False                             # a conversation: microphone and loudspeaker in turn
        self.echo = Echo()                           # it stays: the room and the desk are the same the next time
        self.rough = 0
        self.leaks = collections.deque(maxlen=200)   # what stayed of the echo lately, as a part of it
        self.known, self.waits = False, 0            # the echo is learned; frames that wait until it is
        self.told, self.level, self.stirred, self.mine = 0.0, LEVEL / 2, 0, 0
        self.next_utt = 1
        self.pending = []                            # finished utterances (push-to-talk, max) waiting for their text
        self.took = 0.0            # how long the last pass for words in between took, ms
        self.inflight = 0                            # Whisper passes launched and not handled yet
        self._close_utterance()
        self.q = None
        self.lanes = {}
        if not self.s.sync:
            self.q = queue.Queue()
            run = lambda job: self._run_job(job)  # noqa: E731 (late-bound: the benchmark wraps _run_job)
            final = _Lane("final", run, self.q)
            self.lanes = {"final": final, "partial": _Lane("partial", run, self.q) if lanes > 1 else final}
            if self.smart:
                self.lanes["turn"] = _Lane("turn", self._run_turn, self.q, "turn")
            self.worker = threading.Thread(target=self._work, name="listen", daemon=True)
            self.worker.start()

    # ── the interface (called on the helper's reader thread) ───────────────────────────────────────────────

    def feed(self, seq, pcm):
        self._post(("audio", np.asarray(pcm, dtype=np.int16).copy()))

    def reset(self):
        self._post(("cmd", self._reset))

    def hint(self, hotwords):
        self._post(("cmd", lambda: setattr(self.stt, "hotwords", hotwords or None)))

    def begin(self, hold=True, hotwords="", two=False):
        """The microphone opens: nothing from before counts. hotwords: names Whisper should expect (stt.py)."""

        def start():
            self.hold, self.two, self.stirred = bool(hold), bool(two), 0
            self._reset()
            self.vad.reset()
            self.rest = np.zeros(0, dtype=np.float32)
            self.stt.hotwords = hotwords or None

        self._post(("cmd", start))

    def end(self, mark):
        """The microphone closes: the text of what was said, then `listened` with this mark, also when nothing was said."""

        def stop():
            if len(self.rest) and not self.two:      # the last few milliseconds too
                self._frame(np.concatenate([self.rest, np.zeros(FRAME - len(self.rest), dtype=np.float32)]))
                self.rest = self.rest[:0]
            if self.hold and not self.open:
                self._unseen()
            self._finish_now("ptt")
            self.marks.append(mark)
            self._told()

        self._post(("cmd", stop))

    def _unseen(self):
        """A held key went up and Silero saw no start: a loud beginning and a very short word escape it. When any of it may be
        speech, all of it is one utterance; what Whisper makes of a noise is dropped as always (_end)."""
        some = [r for (_t, _f, p, r) in self.ring if p >= SOME]
        if some:
            self.run_start, self.run_ms, self.run_peak = self.ring[0][0], len(some) * FRAME_MS, max(some)
            self._start(SOME)

    def _told(self):
        if not self.pending:
            for m in self.marks:
                self.emit("listened", mark=m)
            self.marks = []

    def configure(self, config):
        def apply():
            old = self.s
            new = Settings(config)
            if (new.model, new.model_dir, new.threads, new.compute_type) != (old.model, old.model_dir, old.threads, old.compute_type):
                self.emit("log", level="info", msg="listening: the speech-to-text model changes when voice mode starts again")
            new.sync = old.sync
            self.s = new
            self.config = config

        self._post(("cmd", apply))

    def models(self):
        return {"vad": "silero-v6", "stt": f"faster-whisper {self.s.model}", "turn": "smart-turn-v3.2" if self.smart else "silence"}

    def close(self):
        if self.q is not None:
            self.q.put(None)
            for lane in set(self.lanes.values()):
                lane.stop()

    def drain(self, timeout=30.0):
        """Tests: wait until every queued frame and Whisper pass has been handled."""
        if self.q is None:
            return True
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            done = threading.Event()
            self.q.put(("cmd", done.set))
            if not done.wait(max(0.0, end - time.monotonic())):
                return False
            idle = all(lane.idle() for lane in self.lanes.values())
            if idle and self.q.empty() and self.inflight == 0:
                return True
            time.sleep(0.005)
        return False

    # ── threads ────────────────────────────────────────────────────────────────────────────────────────────

    def _post(self, item):
        if self.q is None:
            self._handle(item)
        else:
            self.q.put(item)

    def _work(self):
        while True:
            item = self.q.get()
            if item is None:
                return
            try:
                self._handle(item)
            except Exception as e:  # noqa: BLE001 (one bad frame never stops listening)
                traceback.print_exc()
                self.emit("error", code="listen_failed", message=str(e)[:500])

    def _run_job(self, job):
        try:
            job.text, job.ms = self.stt.transcribe(job.audio)
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            self.emit("error", code="stt_failed", message=str(e)[:500])
            job.text, job.ms = "", 0.0
        job.done = time.monotonic()
        job.audio = None

    def _launch(self, job):
        """Start a Whisper pass on its lane (see _Lane); a newer job replaces one still waiting there."""
        self.inflight += 1
        if self.q is None:
            self._run_job(job)
            self._on_stt(job)
            return
        lane = self.lanes[job.kind]
        if job.kind == "final" and not lane.idle() and self.lanes["partial"].idle():
            lane = self.lanes["partial"]  # (the final lane is busy with a pass the speech outran: don't wait for it)
        if lane.put(job):
            self.inflight -= 1

    def _partial_busy(self):
        """Partials are latest-wins: skip one while the previous is still running (or waiting)."""
        if self.q is None:
            return False
        return not self.lanes["partial"].idle()

    def _handle(self, item):
        kind = item[0]
        if kind == "audio":
            self._audio(item[1])
        elif kind == "cmd":
            item[1]()
        elif kind == "stt":
            self._on_stt(item[1])
        elif kind == "turn":
            self._on_turn(item[1])

    # ── state ──────────────────────────────────────────────────────────────────────────────────────────────

    def _close_utterance(self):
        self.open = False
        self.utt = 0
        self.buf = []
        self.speaking = False
        self.onset_ms = 0.0
        self.last_speech_ms = 0.0     # audio time at the end of the last speech frame
        self.speech_ms = 0.0
        self.peak = 0.0
        self.run_ms = 0.0             # speech frames in a row (to start, or to resume after the VAD end)
        self.run_start = 0.0
        self.run_peak = 0.0
        self.next_partial = 0.0
        self.maybe_ms = 0.0           # audio time at the end of the last frame that may be speech (a held key)
        self.last_partial = ""
        self.final = None             # the newest final-candidate pass of this utterance
        self.turned = None            # the newest question to Smart Turn about this utterance
        self.vad_end_wall = None
        before = HELD_MS if self.hold else self.s.pre_roll_ms
        self.ring = collections.deque(maxlen=int(math.ceil((before + self.s.min_speech_ms) / FRAME_MS)) + 2)

    def _reset(self):
        self.pending = []
        self._told()
        self._close_utterance()

    def _snapshot(self):
        return np.concatenate(self.buf) if self.buf else np.zeros(0, dtype=np.float32)

    def _audio(self, pcm):
        x = pcm.astype(np.float32) / 32768.0
        if len(self.rest):
            x = np.concatenate([self.rest, x])
        if self.two:
            n = len(x) // (2 * FRAME) * 2 * FRAME
            self.rest = x[n:]
            for i in range(0, n, 2 * FRAME):
                self._both(x[i:i + 2 * FRAME:2], x[i + 1:i + 2 * FRAME:2])
            return
        n = len(x) // FRAME * FRAME
        self.rest = x[n:]
        for i in range(0, n, FRAME):
            self._frame(x[i:i + FRAME])

    def _both(self, mic, played):
        """A frame of a conversation: his voice without Kural's, as loud as Silero and Whisper like it."""
        e, left, told, parts = self.echo, 0.0, 0.0, []
        for i in range(0, FRAME, B):
            parts.append(e.block(mic[i:i + B], played[i:i + B]))
            left, told = left + e.left, told + e.told
        f = np.concatenate(parts)
        speaks = e.active < 20                       # Kural, or what the walls still send back of it
        if not speaks:
            self.level = max(float(np.sqrt(np.mean(f * f))), self.level * 0.9985, LEVEL / MOST)
        his = True
        if e.changed:                                # the sound takes another way (a headset, another loudspeaker): learned anew
            self.known, e.changed = False, False
            self.leaks.clear()
        if not self.known and (speaks or self.waits):
            self.waits += 1
            if self.waits < LEARN and (speaks or self.waits < 8) and not self._learned():
                return
            return self._caught_up()
        if speaks:
            self.told = max(told, FADE * self.told)
            self.rough = 30 if float(np.abs(mic).max()) >= CUT and told > 1e-4 else max(0, self.rough - 1)      # for a second
            if e.found and self.told > 1e-8:         # (headphones: there is never an echo to find)
                part = left / self.told
                self.leaks.append(part)
                his = part > max(ROUGH if self.rough else LEAK, OVER * sorted(self.leaks)[len(self.leaks) * 4 // 5])
        self._frame(f * min(MOST, LEVEL / self.level), his)

    def _learned(self):
        """Half of the last quarter of a second was explained by the echo: from here on it is taken out as it comes."""
        if self.waits < 28 or not self.echo.found:
            return False
        out, told = self.echo.again(16)
        return float(np.median(np.mean(out.reshape(16, B) ** 2, axis=1) / (told + 1e-9))) < KNOWN

    def _caught_up(self):
        """What came in while the echo was learned, now without it. It takes a few milliseconds."""
        n, self.waits, self.known = self.waits, 0, True
        out, told = self.echo.again(n * FRAME // B, FIT)
        left, told = np.mean(out.reshape(n, FRAME) ** 2, axis=1), told.reshape(n, -1).mean(axis=1)
        part = left / (told + 1e-9)
        usual = float(np.median(part[told > 1e-7])) if (told > 1e-7).any() else 0.0
        self.level = max(self.level, LEVEL / MOST)
        for i in range(n):
            was, t = float(told[max(0, i - 8):i + 1].max()), 0.0
            if was > 1e-7:
                t = left[i] / was
                self.leaks.append(FRESH)             # what was just learned is not trusted fully yet
            self._frame(out[i * FRAME:(i + 1) * FRAME] * min(MOST, LEVEL / self.level), was <= 1e-7 or t > max(LEAK, OVER * usual))

    def _stir(self, on):
        """The first sign of speech, 60 ms before it is certain, so that Kural gets quieter already; or that it was none."""
        if on and not self.stirred:
            self.emit("stir", on=True)
        if on:
            self.stirred = 8
        elif self.stirred:
            self.stirred -= 1
            if not self.stirred and not self.open:
                self.emit("stir", on=False)

    def _frame(self, f, his=True):
        start = self.audio_ms
        self.audio_ms += FRAME_MS
        p = self.vad.prob(f)
        self.mine = STAY if his else max(0, self.mine - 1)
        if not his and (not self.open or not self.mine):      # (between two of his words Kural's rest may be all there is, for a moment)
            p = min(p, 0.1)
        if self.two:
            self._stir(p >= self.s.vad_threshold)
        rms = float(np.sqrt(np.mean(f * f)))
        s = self.s
        if not self.open:
            self.ring.append((start, f, p, rms))
            if p >= s.vad_threshold:
                if self.run_ms == 0:
                    self.run_start, self.run_peak = start, 0.0
                self.run_ms += FRAME_MS
                self.run_peak = max(self.run_peak, rms)
                if self.run_ms >= s.min_speech_ms:
                    self._start(p)
            else:
                self.run_ms = 0.0
            if not self.open and len(self.ring) >= SOFT_FRAMES:
                last = [self.ring[i] for i in range(-SOFT_FRAMES, 0)]
                if sum(x[2] for x in last) >= SOFT * SOFT_FRAMES:
                    self.run_start, self.run_ms, self.run_peak = last[0][0], SOFT_FRAMES * FRAME_MS, max(x[3] for x in last)
                    self._start(p)
                    self.low = MAYBE
            return
        self.buf.append(f)
        if p >= MAYBE or rms >= max(QUIET_RMS, 0.15 * self.peak):
            self.maybe_ms = self.audio_ms
        if self.speaking:
            if p >= self.low:
                self.last_speech_ms = self.audio_ms
                self.speech_ms += FRAME_MS
                self.peak = max(self.peak, rms)
            silence = self.audio_ms - self.last_speech_ms
            if silence == 0:
                if self.audio_ms >= self.next_partial and not self._partial_busy():
                    self._partial()
            elif silence >= s.end_silence_ms:
                self._vad_end()
            elif self._still() >= s.early_ms and not self._candidate():
                self._launch_final()
        else:
            # after the VAD end: does speech come back (for minSpeechMs, like a start), or does the turn end?
            if p >= s.vad_threshold:
                if self.run_ms == 0:
                    self.run_start, self.run_peak = start, 0.0
                self.run_ms += FRAME_MS
                self.run_peak = max(self.run_peak, rms)
                if self.run_ms >= s.min_speech_ms:
                    self._resume(p)
                    return
            else:
                self.run_ms = 0.0
            self._decide()
        if self.open and self.audio_ms - self.onset_ms >= s.max_ms:
            self._finish_now("max")

    def _start(self, p):
        self.open = True
        self.utt = self.next_utt
        self.next_utt += 1
        self.onset_ms = self.run_start
        # nothing of a held key is cut off: Silero says that he speaks, not where it begins
        self.buf = [f for (t, f, _p, _r) in self.ring if self.hold or t >= self.run_start - self.s.pre_roll_ms]
        self.ring.clear()
        self.speaking = True
        self.low = self.s.vad_threshold - NEG_GAP     # what goes on counting as speech
        self.last_speech_ms = self.maybe_ms = self.audio_ms
        self.speech_ms = self.run_ms
        self.peak = self.run_peak
        self.run_ms = 0.0
        self.next_partial = self.audio_ms + self._interval()
        self.emit("vad", utt=self.utt, speaking=True, atMs=round(self.onset_ms, 1), prob=round(p, 3))

    def _resume(self, p):
        self.speaking = True
        self.last_speech_ms = self.audio_ms
        self.speech_ms += self.run_ms
        self.peak = max(self.peak, self.run_peak)
        self.run_ms = 0.0
        self.vad_end_wall = None
        self.next_partial = self.audio_ms + self._interval()
        self.emit("vad", utt=self.utt, speaking=True, atMs=round(self.run_start, 1), prob=round(p, 3))

    def _interval(self):
        """At most half of the time goes into words in between, a third on a slow or busy computer: the last pass, for which
        he waits, should have it to itself."""
        return max(self.s.partial_ms, self.took * (3 if self.took > 600 else 2))

    def _vad_end(self):
        self.speaking = False
        self.run_ms = 0.0
        self.vad_end_wall = time.monotonic()
        self.emit("vad", utt=self.utt, speaking=False, atMs=round(self.last_speech_ms, 1), prob=0.0)
        self._decide()

    # ── Smart Turn, beside Whisper ─────────────────────────────────────────────────────────────────────────

    def _ask(self, audio=None):
        if not self.smart or self.hold:
            return
        job = _Job("turn", self.utt, self._snapshot() if audio is None else audio, self.audio_ms)
        self.turned = job
        self.inflight += 1
        if self.q is None:
            self._run_turn(job)
            self._on_turn(job)
        elif self.lanes["turn"].put(job):
            self.inflight -= 1

    def _run_turn(self, job):
        try:
            job.p = self.smart.prob(job.audio)
        except Exception as e:  # noqa: BLE001 (then the silence decides)
            self.emit("log", level="warn", msg=f"Smart Turn failed: {e}")
        job.audio, job.done = None, time.monotonic()

    def _on_turn(self, job):
        self.inflight -= 1
        if job is not self.turned or not self.open or job.utt != self.utt:
            return
        self._early()
        if self.open and not self.speaking:
            self._decide()

    def _finished(self):
        """How sure Smart Turn is that he has finished, or None: not known (yet) for what he has said by now."""
        t = self.turned
        return t.p if t is not None and t.utt == self.utt and t.done is not None and t.end_ms >= self.last_speech_ms else None

    def _early(self):
        """The words so far sound like all of it, though the silence is still too short to be sure: whoever answers can
        begin to think. In a conversation only; when the speech goes on, the next words take it back."""
        c, p = self._candidate(), self._finished()
        if not self.two or c is None or c.done is None or c.told or not c.text or p is None or p < self.s.turn_threshold or unfinished_text(self._whole(c.text)):
            return
        c.told, self.last_partial = True, c.text
        self.emit("transcript_partial", utt=self.utt, text=c.text, ms=c.ms, sure=getattr(c.text, "sure", 0.0), early=True)

    # ── Whisper passes ─────────────────────────────────────────────────────────────────────────────────────

    def _partial(self):
        self.next_partial = self.audio_ms + self._interval()
        self._launch(_Job("partial", self.utt, self._snapshot(), self.audio_ms))

    def _launch_final(self):
        job = _Job("final", self.utt, self._snapshot(), self.audio_ms)
        self.final = job
        self._ask(job.audio)
        self._launch(job)

    def _candidate(self):
        """The final pass that covers all of this utterance's speech so far (done or running), or None."""
        f = self.final
        return f if f is not None and f.utt == self.utt and f.end_ms >= (self.maybe_ms if self.hold else self.last_speech_ms) else None

    def _still(self):
        """How long it has been quiet. While a key is held every sound counts that may be a soft last word."""
        return self.audio_ms - (max(self.maybe_ms, self.last_speech_ms) if self.hold else self.last_speech_ms)

    def _on_stt(self, job):
        self.inflight -= 1
        if job.finish is not None:          # an utterance already closed (push-to-talk, max) waiting for this text
            self._complete(job.finish, job)
            return
        if not self.open or job.utt != self.utt:
            return
        if job.kind == "partial":
            self.took = job.ms
        text = job.text or ""
        if job.kind == "final":
            self._early()
        if text and text != self.last_partial:
            self.last_partial = text
            self.emit("transcript_partial", utt=self.utt, text=text, ms=job.ms, sure=getattr(job.text, "sure", 0.0))
        if self.open and not self.speaking:
            self._decide()

    # ── turn ends ──────────────────────────────────────────────────────────────────────────────────────────

    def _decide(self):
        """After the VAD end: end the turn when the silence is long enough for what Smart Turn and the words say."""
        if not self.open or self.speaking:
            return
        s, silence = self.s, self.audio_ms - self.last_speech_ms
        cand, p = self._candidate(), self._finished()
        if p is not None and p < s.turn_threshold and any(self.turned.end_ms - self.last_speech_ms < ms <= silence for ms in ASK):
            self._ask()
        if cand is None:
            if self._still() >= min(s.early_ms, silence):
                self._launch_final()
            return
        if cand.done is None:
            return  # its text decides; _on_stt calls back
        text = cand.text or ""
        if self.hold:
            if self.audio_ms - self.onset_ms >= s.long_ms and silence >= s.pause_ms:
                self._end(self._record("silence", silence), text, 0.0)
            return
        if p is not None and p >= HALF and not unfinished_text(self._whole(text)) and silence >= (s.quick_ms if p >= s.turn_threshold else s.mid_ms):
            reason = "smart"
        elif silence >= self.s.silence_ms:
            reason = "silence"
        else:
            return
        stt_ms = max(0.0, (cand.done - self.vad_end_wall) * 1000) if self.vad_end_wall else 0.0
        self._end(self._record(reason, silence), text, stt_ms)

    def _whole(self, text):
        """The hints are a list, so Whisper ends a short command like one: "Next error,". That comma is no sign that more comes."""
        return text.strip().rstrip(",") if self.stt.hotwords and len(text.split()) <= 5 else text

    def _record(self, reason, silence):
        return {"utt": self.utt, "reason": reason, "silence": silence, "speech_ms": self.speech_ms, "peak": self.peak,
                "prob": self._finished(), "asked": time.monotonic()}

    def _finish_now(self, reason):
        """Push-to-talk released, or the 60 s cap: the utterance ends here, whatever the silence. Its audio is closed now
        (what comes next can start the next utterance) and the turn ends when its text is ready."""
        if not self.open:
            return
        if self.speaking:
            self.emit("vad", utt=self.utt, speaking=False, atMs=round(self.audio_ms, 1), prob=0.0)
        rec = self._record(reason, self.audio_ms - self.last_speech_ms)
        cand = self._candidate()
        audio = None if cand is not None else self._snapshot()
        end_ms = self.audio_ms
        self._close_utterance()
        if cand is not None and cand.done is not None:
            rec["asked"] = cand.done  # it was ready: sttMs 0
            self._end(rec, cand.text or "", 0.0)
            return
        self.pending.append(rec)
        if cand is not None:
            cand.finish = rec       # running: its result ends the turn
            return
        job = _Job("final", rec["utt"], audio, end_ms)
        job.finish = rec
        self._launch(job)

    def _complete(self, rec, job):
        if rec not in self.pending:
            return  # reset meanwhile
        self.pending.remove(rec)
        self._end(rec, job.text or "", max(0.0, (job.done - rec["asked"]) * 1000))
        self._told()

    def _end(self, rec, text, stt_ms):
        utt = rec["utt"]
        if self.open and self.utt == utt:
            self._close_utterance()
        kind = noise_kind(text)
        if kind == "empty":
            self.emit("utterance_dropped", utt=utt, why="no words")
            return
        if kind == "noise" and (rec["speech_ms"] < SHORT_MS or rec["peak"] < QUIET_RMS):
            self.emit("utterance_dropped", utt=utt, why="noise")
            return
        fields = {"utt": utt, "text": text, "silenceMs": round(rec["silence"], 1), "sttMs": round(stt_ms, 1), "reason": rec["reason"],
                  "sure": getattr(text, "sure", 0.0)}
        if rec["prob"] is not None:
            fields["prob"] = round(rec["prob"], 3)
        self.emit("turn_end", **fields)


__all__ = ["Listener", "Settings"]
