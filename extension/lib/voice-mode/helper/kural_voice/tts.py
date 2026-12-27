"""The helper's voice (Track B): text → PCM16 with estimated word timings, on Supertonic (supertonic.py).

Config (the hello/config message's "tts" object):
    {"engine": "supertonic", "dir": <folder with Listen's voice files>, "voice": "F1", "steps": 5, "firstSteps": 4,
     "threads": 4, "seed": null}
- steps: denoising steps for every chunk; firstSteps: for the first chunk of a reply (`first`), so the first audio comes
  sooner. Measured in test/voice-mode/bench-speak.py; the choice and why are in docs/voice/PROGRESS.md (Track B).
- The audio comes back trimmed: the voice leaves 0.3-0.6 s of silence at both ends of what it makes, and chunks played
  back to back would stop after each one (Listen trims the same on its page). Here Kural keeps a short lead-in and a
  pause that fits how the chunk ends (a sentence end longer than a comma), so the page can play chunks without gaps.
- Word timings: Supertonic predicts one duration per utterance, not per word. Each word gets its share of the voiced
  part by its characters (+ a share for the pause after punctuation), scaled to the real length. Good enough for a
  playback bookmark (which word you had heard when you interrupted), not for lip sync.
"""
import os
import re
import threading

import numpy as np

from . import engines

QUIET = 400 / 32768.0  # below this is silence (Listen's QUIET)
LEAD_IN = 0.03  # seconds of silence kept before the first sound
FADE = 0.006  # seconds faded in/out at the cut edges (no click)
DECAY = 0.04  # seconds of the voice's own sound kept after the last loud sample (its natural decay)
TAIL = {"sentence": 0.20, "clause": 0.10, "none": 0.06}  # silence after the last sound, by how the chunk ends
PUNCT_WEIGHT = {".": 4.0, "!": 4.0, "?": 4.0, ",": 2.0, ";": 2.5, ":": 2.5, "-": 1.5}  # extra "characters" of pause

# firstSteps 4: as understandable as 5 (Whisper small.en: 0.8 % word errors for 4, 5 and 8 steps; 18 % at 3), 50-120 ms
# sooner. threads 4: 2 is as fast for short chunks, 8 is 2-3x SLOWER on this 16-thread CPU (bench-speak.py, PROGRESS.md).
DEFAULTS = {"engine": "supertonic", "dir": "", "voice": "F1", "steps": 5, "firstSteps": 4, "threads": 4, "seed": None}


def ending(text):
    t = str(text or "").rstrip().rstrip("\"')]}")
    if not t:
        return "none"
    if t[-1] in ".!?…":
        return "sentence"
    if t[-1] in ",;:-–—":
        return "clause"
    return "none"


def voiced(wav, rate):
    """[start, end) of the sound in samples, or (0, 0) for silence."""
    loud = np.flatnonzero(np.abs(wav) > QUIET)
    if not len(loud):
        return 0, 0
    return int(loud[0]), int(loud[-1]) + 1


def trim(wav, rate, text):
    """The voiced part with LEAD_IN before and a TAIL that fits the chunk's ending → (float32 audio, voiced start, voiced end)."""
    a, b = voiced(wav, rate)
    if b <= a:
        return np.zeros(0, dtype=np.float32), 0, 0
    lead = int(round(rate * LEAD_IN))
    tail = int(round(rate * TAIL[ending(text)]))
    start = max(0, a - lead)
    end = min(len(wav), b + int(round(rate * DECAY)))  # the voice's own fade below QUIET, then silence
    body = wav[start:end].astype(np.float32).copy()
    tail = max(0, tail - (end - b))
    fade = min(int(round(rate * FADE)), len(body) // 4)
    if fade > 0:
        ramp = np.linspace(0.0, 1.0, fade, endpoint=False, dtype=np.float32) + 1.0 / fade
        body[:fade] *= np.minimum(ramp, 1.0)
        body[-fade:] *= np.minimum(ramp[::-1], 1.0)
    out = np.concatenate([body, np.zeros(tail, dtype=np.float32)])
    return out, a - start, b - start


def word_timings(text, voiced_start, voiced_end, rate):
    """Estimated [{word, startMs, endMs}] over the voiced part (see the module notes)."""
    words = str(text or "").split()
    if not words or voiced_end <= voiced_start:
        return []
    weights = []
    for w in words:
        core = re.sub(r"[^\w']", "", w)
        pause = PUNCT_WEIGHT.get(w.rstrip("\"')]}")[-1:] if w.rstrip("\"')]}") else "", 0.0)
        weights.append((max(1, len(core)) + 1.0, pause))  # +1: the space/transition every word has
    total = sum(s + p for s, p in weights)
    span = (voiced_end - voiced_start) * 1000.0 / rate
    t = voiced_start * 1000.0 / rate
    out = []
    for w, (speech, pause) in zip(words, weights):
        dur = span * speech / total
        out.append({"word": w, "startMs": round(t, 1), "endMs": round(t + dur, 1)})
        t += dur + span * pause / total
    return out


def to_int16(wav):
    return (np.clip(wav, -1.0, 1.0) * 32767.0).round().astype(np.int16)


class Speaker(engines.Speaker):
    def __init__(self, config):
        super().__init__(config)
        self.engine = None
        self.lock = threading.Lock()
        self.loaded_key = None

    def _cfg(self):
        tts = dict(DEFAULTS)
        tts.update(((self.config or {}).get("tts") or {}))
        return tts

    def _load(self):
        cfg = self._cfg()
        if cfg["engine"] != "supertonic":
            raise ValueError(f"unknown voice engine {cfg['engine']!r}")
        folder = cfg["dir"] or os.environ.get("KURAL_VOICE_TTS_DIR", "")
        if not folder:
            raise ValueError("no folder for the voice (tts.dir)")
        key = (folder, cfg["voice"], int(cfg["threads"]))
        with self.lock:
            if self.engine is None or self.loaded_key != key:
                from .supertonic import Supertonic

                self.engine = Supertonic(folder, cfg["voice"], int(cfg["threads"]), cfg.get("seed"))
                self.loaded_key = key
            return self.engine

    def warm(self):
        """Load the sessions and make one sentence of a first chunk's size at its steps, so the first real chunk doesn't
        pay ONNX Runtime's first-run cost (a one-word warm-up left the first chunk ~120 ms slower)."""
        eng = self._load()
        cfg = self._cfg()
        eng.speak("Okay, I'm listening now.", 1.0, int(cfg.get("firstSteps") or cfg["steps"]))

    def configure(self, config):
        self.config = config  # the next synthesize() reloads only if the folder, voice or threads changed

    def synthesize(self, text, speed=1.0, first=False):
        eng = self._load()
        cfg = self._cfg()
        steps = int(cfg["firstSteps"] if first and cfg.get("firstSteps") else cfg["steps"])
        steps = max(1, min(12, steps))
        wav = eng.speak(text, speed, steps)
        out, a, b = trim(wav, eng.rate, text)
        return to_int16(out), eng.rate, word_timings(text, a, b, eng.rate)

    def models(self):
        return {"tts": f"supertonic-3 {self._cfg()['voice']}"}

    def close(self):
        with self.lock:
            self.engine = None
