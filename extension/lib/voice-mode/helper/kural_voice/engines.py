"""What the helper's two engines promise, and stand-ins for tests.

Listener (Track A, listener.py): microphone audio in → events out (voice detection, partial and final transcripts,
turn ends). Speaker (Track B, tts.py): text → speech. __main__.py owns the threads around the Speaker and the
cancellation by turnId; the Listener runs its own work (feed() must return at once).
"""
import math
import threading

import numpy as np

RATE = 16000  # microphone audio: 16 kHz mono PCM16, normally 512 samples (32 ms) per frame


class Listener:
    """emit(type, **fields) sends a fromHelper message: vad, transcript_partial, turn_end, utterance_dropped, log, error."""

    def __init__(self, config, emit):
        self.config = config
        self.emit = emit

    def feed(self, seq, pcm):
        """One frame (np.int16 array). Called on the reader thread: queue the work, never block."""
        raise NotImplementedError

    def set_speaking(self, speaking):
        """Kural is talking (True) or quiet. While talking: report speech starts fast and keep transcribing, so Kural can
        tell an interruption from a backchannel; turn ends still come (Kural decides what they mean)."""

    def reset(self):
        """Forget the utterance in progress (voice turned off, push-to-talk cancelled)."""

    def end_utterance(self):
        """Push-to-talk released: finish the utterance now (turn_end reason "ptt")."""

    def configure(self, config):
        self.config = config

    def models(self):
        return {}

    def close(self):
        pass


class Speaker:
    def __init__(self, config):
        self.config = config

    def synthesize(self, text, speed=1.0, first=False):
        """→ (np.int16 array, sample_rate, word_timings or None). word_timings: [{"word", "startMs", "endMs"}].
        first: the first chunk of a reply (the engine may trade a little quality for speed)."""
        raise NotImplementedError

    def warm(self):
        pass

    def configure(self, config):
        self.config = config

    def models(self):
        return {}

    def close(self):
        pass


# ── stand-ins ─────────────────────────────────────────────────────────────────────────────────────────────


class FakeListener(Listener):
    """Energy-based: speech when a frame's RMS is over `threshold` for 3 frames; a turn ends after `silenceMs` of quiet.
    The transcripts come from config["fake"]["transcripts"] in order (then "fake words")."""

    def __init__(self, config, emit):
        super().__init__(config, emit)
        fake = (config or {}).get("fake", {})
        self.transcripts = list(fake.get("transcripts", []))
        self.threshold = float(fake.get("threshold", 0.02))
        self.silence_ms = float((config or {}).get("turn", {}).get("silenceMs", 600))
        self.lock = threading.Lock()
        self.utt = 0
        self.loud = 0
        self.quiet_ms = 0.0
        self.speaking = False
        self.frames = 0
        self.audio_ms = 0.0

    def _text(self):
        return self.transcripts.pop(0) if self.transcripts else "fake words"

    def feed(self, seq, pcm):
        with self.lock:
            ms = len(pcm) * 1000.0 / RATE
            self.audio_ms += ms
            rms = math.sqrt(float(np.mean((pcm.astype(np.float32) / 32768.0) ** 2))) if len(pcm) else 0.0
            if rms > self.threshold:
                self.loud += 1
                self.quiet_ms = 0.0
                if not self.speaking and self.loud >= 3:
                    self.speaking = True
                    self.utt += 1
                    self.frames = 0
                    self.emit("vad", utt=self.utt, speaking=True, atMs=self.audio_ms, prob=1.0)
            else:
                self.loud = 0
                if self.speaking:
                    self.quiet_ms += ms
                    if self.quiet_ms >= self.silence_ms:
                        self._finish("silence")
            if self.speaking:
                self.frames += 1
                if self.frames % 10 == 0:
                    self.emit("transcript_partial", utt=self.utt, text="fake")

    def _finish(self, reason):
        self.speaking = False
        self.emit("vad", utt=self.utt, speaking=False, atMs=self.audio_ms, prob=0.0)
        self.emit("turn_end", utt=self.utt, text=self._text(), prob=1.0, silenceMs=self.quiet_ms, sttMs=0, reason=reason)

    def end_utterance(self):
        with self.lock:
            if self.speaking:
                self._finish("ptt")

    def reset(self):
        with self.lock:
            self.speaking = False
            self.loud = 0
            self.quiet_ms = 0.0

    def models(self):
        return {"vad": "fake-energy", "stt": "fake", "turn": "fake-silence"}


class FakeSpeaker(Speaker):
    """A quiet 220 Hz tone, 120 ms per word at 16 kHz, with even word timings; `delayMs` per call (config["fake"])."""

    RATE = 16000

    def synthesize(self, text, speed=1.0, first=False):
        import time

        delay = float((self.config or {}).get("fake", {}).get("delayMs", 0))
        if delay:
            time.sleep(delay / 1000.0)
        words = text.split() or [""]
        per = int(0.12 * self.RATE / max(0.25, float(speed or 1)))
        n = per * len(words)
        t = np.arange(n) / self.RATE
        pcm = (np.sin(2 * math.pi * 220 * t) * 0.1 * 32767).astype(np.int16)
        timings = [{"word": w, "startMs": i * per * 1000.0 / self.RATE, "endMs": (i + 1) * per * 1000.0 / self.RATE} for i, w in enumerate(words)]
        return pcm, self.RATE, timings

    def models(self):
        return {"tts": "fake-tone"}
