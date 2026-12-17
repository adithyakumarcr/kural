"""The helper's ears: voice detection (Silero), streaming speech-to-text (faster-whisper) and turn ends (Smart Turn +
silence). Track A of voice mode; the brief is docs/voice/tracks/track-a-listening.md.

Threads: feed() only queues the frame (it runs on the helper's reader thread). One worker thread owns all the state and
sends every message, so their order is the audio's order; one STT thread runs Whisper, one pass at a time, and hands the
text back to the worker. Every decision is made in audio time (ms since the first frame), never wall-clock time, so a
test can feed a recording faster than real time and get the same turns. With config {"sync": true} (tests and the
benchmark) there are no threads at all: feed() does the work, Whisper included, before it returns.

An utterance: speech starts (Silero over `vad.threshold` for `vad.minSpeechMs`) → `vad speaking:true` with ~300 ms of
audio before it kept → partial transcripts every ~400 ms (~250 ms while Kural talks) → silence: a speculative final pass
starts after 96 ms (often done by the time it's needed), `vad speaking:false` after `vad.endSilenceMs` and Smart Turn
listens to the utterance → `turn_end` at `turn.quickMs` of silence when Smart Turn says finished and the words don't
trail off, else at `turn.silenceMs`. Speech that comes back first continues the same utterance.
"""
import collections
import math
import queue
import threading
import time
import traceback

import numpy as np

from . import engines
from .stt import Transcriber, default_threads, noise_kind
from .turn import SmartTurn, unfinished_text
from .vad import FRAME, SileroVAD

RATE = engines.RATE
FRAME_MS = FRAME * 1000.0 / RATE  # 32 ms
EARLY_MS = 96          # silence after which the speculative final pass starts (3 frames: past most gaps between words)
SHORT_MS = 500         # "short" speech for the noise-word rule
QUIET_RMS = 0.01       # "quiet" speech (about -40 dBFS at its loudest frame) for the noise-word rule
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
        self.partial_fast_ms = _num(stt, "partialFastMs", 250.0)
        self.vad_threshold = _num(vad, "threshold", 0.5)
        self.min_speech_ms = _num(vad, "minSpeechMs", 96.0)
        self.end_silence_ms = _num(vad, "endSilenceMs", 250.0)
        self.pre_roll_ms = _num(vad, "preRollMs", 300.0)
        self.silero_path = vad.get("sileroPath")
        self.smart_turn = bool(turn.get("smartTurn", True))
        self.smart_turn_path = turn.get("smartTurnPath")
        self.smart_threads = int(_num(turn, "threads", 2))
        self.quick_ms = _num(turn, "quickMs", 300.0)
        self.silence_ms = _num(turn, "silenceMs", 2400.0)
        self.turn_threshold = _num(turn, "threshold", 0.8)
        self.max_ms = _num(turn, "maxMs", 60000.0)
        self.sync = bool(c.get("sync"))


class _Job:
    __slots__ = ("kind", "utt", "audio", "end_ms", "text", "ms", "done", "started", "finish")

    def __init__(self, kind, utt, audio, end_ms):
        self.kind, self.utt, self.audio, self.end_ms = kind, utt, audio, end_ms
        self.text, self.ms, self.done, self.started, self.finish = None, 0.0, None, time.monotonic(), None


class Listener(engines.Listener):
    def __init__(self, config, emit):
        super().__init__(config, emit)
        t0 = time.monotonic()
        self.s = Settings(config)
        self.vad = SileroVAD(self.s.silero_path)
        self.stt = Transcriber(self.s.model_dir, self.s.model, self.s.threads, self.s.compute_type, self.s.language)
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
                  f"({self.s.threads} threads, {self.s.compute_type}), Silero v6, "
                  f"{'Smart Turn v3.2' if self.smart else 'silence only'}")
        self.fast = False
        self.audio_ms = 0.0
        self.rest = np.zeros(0, dtype=np.float32)   # samples waiting for a whole 512-sample frame
        self.next_utt = 1
        self.pending = []                            # finished utterances (push-to-talk, max) waiting for their text
        self.inflight = 0                            # Whisper passes launched and not handled yet
        self.stt_running = False
        self._close_utterance()
        self.q = None
        if not self.s.sync:
            self.q = queue.Queue()
            self.stt_cv = threading.Condition()
            self.stt_next = None
            self.stt_stop = False
            self.worker = threading.Thread(target=self._work, name="listen", daemon=True)
            self.stt_thread = threading.Thread(target=self._stt_loop, name="listen-stt", daemon=True)
            self.worker.start()
            self.stt_thread.start()

    # ── the interface (called on the helper's reader thread) ───────────────────────────────────────────────

    def feed(self, seq, pcm):
        self._post(("audio", np.asarray(pcm, dtype=np.int16).copy()))

    def set_speaking(self, speaking):
        self._post(("cmd", lambda: setattr(self, "fast", bool(speaking))))

    def reset(self):
        self._post(("cmd", self._reset))

    def end_utterance(self):
        self._post(("cmd", lambda: self._finish_now("ptt")))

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
            with self.stt_cv:
                self.stt_stop = True
                self.stt_cv.notify()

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
            with self.stt_cv:
                idle = self.stt_next is None and not self.stt_running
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

    def _stt_loop(self):
        while True:
            with self.stt_cv:
                while self.stt_next is None and not self.stt_stop:
                    self.stt_cv.wait()
                if self.stt_stop:
                    return
                job, self.stt_next = self.stt_next, None
                self.stt_running = True
            self._run_job(job)
            with self.stt_cv:
                self.stt_running = False
            self.q.put(("stt", job))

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
        """Start a Whisper pass. One runs at a time: a final replaces a partial that hasn't started yet."""
        self.inflight += 1
        if self.q is None:
            self._run_job(job)
            self._on_stt(job)
            return
        with self.stt_cv:
            dropped, self.stt_next = self.stt_next, job
            self.stt_cv.notify()
        if dropped is not None:
            self.inflight -= 1

    def _stt_busy(self):
        return self.inflight > 0

    def _handle(self, item):
        kind = item[0]
        if kind == "audio":
            self._audio(item[1])
        elif kind == "cmd":
            item[1]()
        elif kind == "stt":
            self._on_stt(item[1])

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
        self.last_partial = ""
        self.final = None             # the newest final-candidate pass of this utterance
        self.smart_p = None
        self.vad_end_wall = None
        self.ring = collections.deque(maxlen=int(math.ceil((self.s.pre_roll_ms + self.s.min_speech_ms) / FRAME_MS)) + 2)

    def _reset(self):
        self.pending = []
        self._close_utterance()

    def _snapshot(self):
        return np.concatenate(self.buf) if self.buf else np.zeros(0, dtype=np.float32)

    def _audio(self, pcm):
        x = pcm.astype(np.float32) / 32768.0
        if len(self.rest):
            x = np.concatenate([self.rest, x])
        n = len(x) // FRAME * FRAME
        self.rest = x[n:]
        for i in range(0, n, FRAME):
            self._frame(x[i:i + FRAME])

    def _frame(self, f):
        start = self.audio_ms
        self.audio_ms += FRAME_MS
        p = self.vad.prob(f)
        rms = float(np.sqrt(np.mean(f * f)))
        s = self.s
        if not self.open:
            self.ring.append((start, f))
            if p >= s.vad_threshold:
                if self.run_ms == 0:
                    self.run_start, self.run_peak = start, 0.0
                self.run_ms += FRAME_MS
                self.run_peak = max(self.run_peak, rms)
                if self.run_ms >= s.min_speech_ms:
                    self._start(p)
            else:
                self.run_ms = 0.0
            return
        self.buf.append(f)
        if self.speaking:
            if p >= s.vad_threshold - NEG_GAP:
                self.last_speech_ms = self.audio_ms
                self.speech_ms += FRAME_MS
                self.peak = max(self.peak, rms)
            silence = self.audio_ms - self.last_speech_ms
            if silence == 0:
                if self.audio_ms >= self.next_partial and not self._stt_busy():
                    self._partial()
            elif silence >= s.end_silence_ms:
                self._vad_end()
            elif silence >= EARLY_MS and not self._candidate():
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
        self.buf = [f for (t, f) in self.ring if t >= self.run_start - self.s.pre_roll_ms]
        self.ring.clear()
        self.speaking = True
        self.last_speech_ms = self.audio_ms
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
        self.smart_p = None
        self.vad_end_wall = None
        self.next_partial = self.audio_ms + self._interval()
        self.emit("vad", utt=self.utt, speaking=True, atMs=round(self.run_start, 1), prob=round(p, 3))

    def _interval(self):
        return self.s.partial_fast_ms if self.fast else self.s.partial_ms

    def _vad_end(self):
        self.speaking = False
        self.run_ms = 0.0
        self.vad_end_wall = time.monotonic()
        self.emit("vad", utt=self.utt, speaking=False, atMs=round(self.last_speech_ms, 1), prob=0.0)
        if self.smart:
            try:
                self.smart_p = self.smart.prob(self._snapshot())
            except Exception as e:  # noqa: BLE001
                self.emit("log", level="warn", msg=f"Smart Turn failed: {e}")
                self.smart_p = None
        self._decide()

    # ── Whisper passes ─────────────────────────────────────────────────────────────────────────────────────

    def _partial(self):
        self.next_partial = self.audio_ms + self._interval()
        self._launch(_Job("partial", self.utt, self._snapshot(), self.audio_ms))

    def _launch_final(self):
        job = _Job("final", self.utt, self._snapshot(), self.audio_ms)
        self.final = job
        self._launch(job)

    def _candidate(self):
        """The final pass that covers all of this utterance's speech so far (done or running), or None."""
        f = self.final
        return f if f is not None and f.utt == self.utt and f.end_ms >= self.last_speech_ms else None

    def _on_stt(self, job):
        self.inflight -= 1
        if job.finish is not None:          # an utterance already closed (push-to-talk, max) waiting for this text
            self._complete(job.finish, job)
            return
        if not self.open or job.utt != self.utt:
            return
        text = job.text or ""
        if text and text != self.last_partial:
            self.last_partial = text
            self.emit("transcript_partial", utt=self.utt, text=text, ms=job.ms)
        if not self.speaking:
            self._decide()

    # ── turn ends ──────────────────────────────────────────────────────────────────────────────────────────

    def _decide(self):
        """After the VAD end: end the turn when the silence is long enough for what Smart Turn and the words say."""
        if not self.open or self.speaking:
            return
        silence = self.audio_ms - self.last_speech_ms
        cand = self._candidate()
        if cand is None:
            self._launch_final()
            return
        if cand.done is None:
            return  # its text decides; _on_stt calls back
        text = cand.text or ""
        quick = self.smart_p is not None and self.smart_p >= self.s.turn_threshold and not unfinished_text(text)
        if quick and silence >= self.s.quick_ms:
            reason = "smart"
        elif silence >= self.s.silence_ms:
            reason = "silence"
        else:
            return
        stt_ms = max(0.0, (cand.done - self.vad_end_wall) * 1000) if self.vad_end_wall else 0.0
        self._end(self._record(reason, silence), text, stt_ms)

    def _record(self, reason, silence):
        return {"utt": self.utt, "reason": reason, "silence": silence, "speech_ms": self.speech_ms, "peak": self.peak,
                "prob": self.smart_p, "asked": time.monotonic()}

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

    def _end(self, rec, text, stt_ms):
        utt = rec["utt"]
        if self.open and self.utt == utt:
            self._close_utterance()
        kind = noise_kind(text)
        if kind == "empty":
            self.emit("utterance_dropped", utt=utt, why="no words" if not text.strip() else f"no words ({text.strip()[:60]})")
            return
        if kind == "noise" and (rec["speech_ms"] < SHORT_MS or rec["peak"] < QUIET_RMS):
            self.emit("utterance_dropped", utt=utt, why=f"noise ({text.strip()[:60]})")
            return
        fields = {"utt": utt, "text": text, "silenceMs": round(rec["silence"], 1), "sttMs": round(stt_ms, 1), "reason": rec["reason"]}
        if rec["prob"] is not None:
            fields["prob"] = round(rec["prob"], 3)
        self.emit("turn_end", **fields)


__all__ = ["Listener", "Settings"]
