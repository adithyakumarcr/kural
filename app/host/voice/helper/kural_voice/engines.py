"""What the helper's two engines promise, and stand-ins for tests.

Listener (listener.py): microphone audio in → events out (voice detection, partial and final transcripts,
turn ends). Speaker (tts.py): text → speech. __main__.py owns the threads around the Speaker and the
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

    def begin(self, hold=True, hotwords="", two=False):
        """The microphone opens. hold: a key is held, so silence doesn't end what he says."""

    def end(self, mark):
        """The microphone closes: finish now (turn_end, reason "ptt"), then `listened` with this mark."""

    def reset(self):
        """Forget what is being said."""

    def configure(self, config):
        self.config = config

    def models(self):
        return {}

    def close(self):
        pass


class Speaker:
    def __init__(self, config):
        self.config = config

    def synthesize(self, text, voice=None, speed=1.0, first=False, pause=0.0, wanted=lambda: True):
        """→ (np.int16 array, sample_rate). first: the first piece of an answer (a little quality for speed).
        pause: seconds of silence after its last sound. wanted(): somebody still waits for it."""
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
        self.hold = False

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
                    if self.quiet_ms >= self.silence_ms and not self.hold:
                        self._finish("silence")
            if self.speaking:
                self.frames += 1
                if self.frames % 10 == 0:
                    self.emit("transcript_partial", utt=self.utt, text="fake")

    def _finish(self, reason):
        self.speaking = False
        self.emit("vad", utt=self.utt, speaking=False, atMs=self.audio_ms, prob=0.0)
        self.emit("turn_end", utt=self.utt, text=self._text(), prob=1.0, silenceMs=self.quiet_ms, sttMs=0, reason=reason)

    def begin(self, hold=True, hotwords="", two=False):
        self.reset()
        self.hold = hold

    def end(self, mark):
        with self.lock:
            if self.speaking:
                self._finish("ptt")
        self.emit("listened", mark=mark)

    def reset(self):
        with self.lock:
            self.speaking = False
            self.loud = 0
            self.quiet_ms = 0.0

    def models(self):
        return {"vad": "fake-energy", "stt": "fake", "turn": "fake-silence"}


class FakeSpeaker(Speaker):
    """A quiet 220 Hz tone, 120 ms per word at 16 kHz; `delayMs` per call (config["fake"])."""

    RATE = 16000

    def synthesize(self, text, voice=None, speed=1.0, first=False, pause=0.0, wanted=lambda: True):
        import time

        time.sleep(float((self.config or {}).get("fake", {}).get("delayMs", 0)) / 1000.0)
        t = np.arange(int(0.12 * self.RATE / max(0.25, float(speed or 1))) * max(1, len(text.split()))) / self.RATE
        pcm = np.concatenate([np.sin(2 * math.pi * 220 * t) * 0.1 * 32767, np.zeros(int(pause * self.RATE))])
        return pcm.astype(np.int16), self.RATE

    def models(self):
        return {"tts": "fake-tone"}
