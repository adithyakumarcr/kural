"""The helper's voice: one sentence → PCM16, on Supertonic (supertonic.py).

Config (the hello/config message's "tts" object): {"dir": <folder with the voice files>, "voice": "F1"}.
Every number here was measured (test/measure.py), nobody could listen while it was built:
- STEPS: how often the sound is refined. More than 8 takes longer and Whisper understands it no better; under 6 it gets brighter
  and louder. FIRST for the first piece of an answer: a fifth sooner, and the numbers of 6 steps are those of 8. HURRY for it
  where that takes over SLOW seconds. (4 steps: 2.3 dB brighter; 3: every fifth word is not understood.)
- A first piece can't be made shorter to save time: 0.2 s less for it, and Whisper misses four times as many words.
- The voice leaves 0.3-0.7 s of silence at both ends of what it makes, a different length each time. All of it goes, and
  exactly the pause the host asked for comes behind it: pauses follow the punctuation, and pieces join without a click.
- GAIN: the ten voices are not equally loud. Each has one fixed gain (the sentences of one voice differ by under 1 dB), so
  changing the voice does not change the volume, and nothing pumps up and down.
- Its big models run with 8-bit weights (smaller.py): half the time, and up to four threads help.
- What an answer often begins with ("Yes.", "Not yet.") is made ahead while nobody talks and is there at once (openers).
- The same words in the same voice always sound the same (the noise it starts from comes from the text).
"""
import os
import threading
import time
import zlib

import numpy as np

from . import engines

STEPS, FIRST, HURRY, SLOW = 8, 6, 5, 0.25
OWN = 1.15  # how fast the voice itself may speak; what is faster than that is done by faster(), see there
# dB, by voice: from its loudness as an ear hears it (measure.py loud: -24.7 to -25.8 LUFS) to -20 LUFS
GAIN = {"F1": 5.8, "F2": 5.5, "F3": 5.5, "F4": 5.0, "F5": 4.7, "M1": 5.8, "M2": 4.7, "M3": 5.1, "M4": 5.1, "M5": 5.1}
CEILING = 0.89  # -1 dBFS: peaks above are turned down smoothly, never cut off
SOUND = 0.0016  # -56 dBFS: the voice's own silence lies at -109, so soft consonants and breaths stay in
LEAD_IN, DECAY, FADE = 0.02, 0.05, 0.008  # seconds kept before the first and after the last sound, and faded at the edges


def level(wav, rate):
    """RMS of every 5 ms."""
    n = max(1, int(rate * 0.005))
    k = len(wav) // n
    return np.sqrt((wav[: k * n].reshape(k, n) ** 2).mean(1)) if k else np.zeros(0), n


def trim(wav, rate, pause=0.0):
    """Only the sound, faded in and out, and `pause` seconds of silence behind it."""
    e, n = level(wav, rate)
    loud = np.flatnonzero(e > SOUND)
    if not len(loud):
        return np.zeros(0, dtype=np.float32)
    a = max(0, int(loud[0]) * n - int(rate * LEAD_IN))
    b = min(len(wav), (int(loud[-1]) + 1) * n + int(rate * DECAY))
    body = wav[a:b].astype(np.float32).copy()
    f = min(int(rate * FADE), len(body) // 4)
    if f:
        ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(f, dtype=np.float32) / f)
        body[:f] *= ramp
        body[-f:] *= ramp[::-1]
    return np.concatenate([body, np.zeros(int(rate * max(0.0, min(3.0, pause))), dtype=np.float32)])


def limit(wav):
    """Peaks above CEILING turned down over about 10 ms around them."""
    if not len(wav) or np.abs(wav).max() <= CEILING:
        return wav
    n = 64
    k = -(-len(wav) // n)
    peak = np.abs(np.pad(wav, (0, k * n - len(wav)))).reshape(k, n).max(1)
    want = np.minimum(1.0, CEILING / np.maximum(peak, 1e-9))
    w = 4  # blocks on each side
    p = np.pad(want, 2 * w, mode="edge")
    low = np.lib.stride_tricks.sliding_window_view(p, 2 * w + 1).min(1)
    win = np.hanning(2 * w + 3)[1:-1]
    smooth = np.convolve(low, win / win.sum(), "valid")
    gain = np.interp(np.arange(len(wav)), np.arange(k) * n + n / 2, smooth)
    return np.clip(wav * gain, -CEILING, CEILING).astype(np.float32)


def faster(wav, rate, by):
    """The same sound `by` times as fast at the same pitch (WSOLA: short overlapping pieces, each taken where it fits the last one best)."""
    n = int(rate * 0.03) // 2 * 2
    hop, look, d = n // 2, int(rate * 0.009), 4
    if by <= 1.01 or len(wav) < 4 * n:
        return wav
    x = np.pad(wav, (look, n + 2 * look))
    small = np.convolve(x, np.ones(d) / d, "same")[::d]
    win = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n)
    out = np.zeros(int(len(wav) / by) + 2 * n)
    k, at = 0, look
    while True:
        out[k * hop:k * hop + n] += x[at:at + n] * (win if k else np.where(np.arange(n) < hop, 1, win))
        k += 1
        want = look + int(k * hop * by)      # where the next piece should come from, give or take `look`
        if want - look >= len(wav):
            break
        goal = small[(at + hop) // d:(at + hop + n) // d]      # how the last piece goes on
        lo = (want - look) // d
        near = small[lo:lo + len(goal) + 2 * look // d]
        c = np.correlate(near, goal, "valid")
        e = np.cumsum(np.concatenate([[0], near ** 2]))
        at = (lo + int(np.argmax(c / np.sqrt(e[len(goal):] - e[:-len(goal)] + 1e-6)[: len(c)]))) * d
    return out[: k * hop].astype(np.float32)


def to_int16(wav):
    return (np.clip(wav, -1.0, 1.0) * 32767.0).round().astype(np.int16)


def plain(text):
    """"don’t" and "don't" are the same to whoever hears it."""
    return text.replace("’", "'")


class Speaker(engines.Speaker):
    def __init__(self, config, log=lambda t: None):
        super().__init__(config)
        self.log = log
        self.engine = None
        self.lock = threading.Lock()
        self.pace = 0.0  # seconds a step takes for one letter of a first piece
        self.made, self.todo = {}, []  # openers: what is there, by voice, speed and words; what is still to be made

    def _cfg(self):
        return {"dir": os.environ.get("KURAL_VOICE_TTS_DIR", ""), "voice": "F1", "threads": max(2, min(4, (os.cpu_count() or 4) // 4)), **((self.config or {}).get("tts") or {})}

    def _load(self):
        c = self._cfg()
        with self.lock:
            if self.engine is None:
                if not c["dir"]:
                    raise ValueError("no folder for the voice (tts.dir)")
                from .supertonic import Supertonic

                self.engine = Supertonic(c["dir"], c["voice"], int(c["threads"]), log=self.log)
            return self.engine

    def warm(self):
        """Load everything and make one sentence, so that the first real one doesn't pay ONNX Runtime's first-run cost."""
        self.synthesize("Okay, I'm listening now.", first=True)

    def configure(self, config):
        self.config = config

    def openers(self, texts, voice=None, speed=1.0):
        """What an answer may begin with. Another voice or speed: the old ones go."""
        voice, own = voice or self._cfg()["voice"], min(speed, OWN)
        self.made = {k: v for k, v in self.made.items() if k[:2] == (voice, own)}
        self.todo = [(voice, own, t) for t in map(plain, texts) if (voice, own, t) not in self.made]

    def ahead(self, wanted):
        """Makes the next opener. → False: there is none left."""
        if not self.todo:
            return False
        key = self.todo[0]
        self.made[key] = self._make(*key, STEPS, wanted)
        self.todo = [k for k in self.todo if k != key]
        return True

    def _make(self, voice, own, text, steps, wanted):
        eng = self._load()
        eng.use(voice)
        eng.rng = np.random.default_rng(zlib.crc32(f"{voice} {text}".encode("utf8")))
        return eng.speak(text, own, steps, wanted)

    def synthesize(self, text, voice=None, speed=1.0, first=False, pause=0.0, wanted=lambda: True):
        """→ (PCM16, rate). wanted(): somebody still waits for it; no: supertonic.Unwanted."""
        eng, text, voice, own = self._load(), plain(text), voice or self._cfg()["voice"], min(speed, OWN)
        made = self.made.get((voice, own, text))
        if made is None:
            steps = (HURRY if self.pace * len(text) * FIRST > SLOW else FIRST) if first else STEPS
            t = time.monotonic()
            made = self._make(voice, own, text, steps, wanted)
            if first and len(text) > 5:
                self.pace = (time.monotonic() - t) / steps / len(text)
        wav = trim(faster(made, eng.rate, speed / own), eng.rate, pause)
        return to_int16(limit(wav * np.float32(10 ** (GAIN.get(voice, 0.0) / 20)))), eng.rate

    def models(self):
        return {"tts": "supertonic-3"}

    def close(self):
        with self.lock:
            self.engine = None
