"""The helper's own decisions, without a model: what it hears, thinks and says is made up here. quick.test.js runs it; prints what happened as JSON."""
import json
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "helper"))
from kural_voice import listener, smaller, stt, tts  # noqa: E402
from kural_voice.supertonic import Unwanted  # noqa: E402


class Ears:
    """Whisper: the words of so much speech. words: [(ms of speech, text)]"""
    hotwords = None

    def __init__(self, *a, **k):
        self.n = 0

    def warm(self):
        pass

    def transcribe(self, audio):
        self.n += 1
        ms = np.count_nonzero(np.abs(audio) > 0.01) / 16
        return next(t for m, t in reversed(Ears.words) if ms >= m), 100.0


class Turn:
    """Smart Turn: sure(ms of silence at the end) → how sure it is."""

    def __init__(self, *a):
        self.asked = []

    def prob(self, audio):
        loud = np.flatnonzero(np.abs(audio) > 0.01)
        if not len(loud):
            return 0.0
        self.asked.append(round((len(audio) - loud[-1]) / 16))
        return Turn.sure(self.asked[-1])


class Vad:
    def __init__(self, *a):
        pass

    def reset(self):
        pass

    def prob(self, f):
        return 0.99 if np.abs(f).max() > 0.01 else 0.01


listener.Transcriber, listener.SmartTurn, listener.SileroVAD = Ears, Turn, Vad


def talk(pieces, words, sure):
    """pieces: ms of speech and silence in turn, after half a second of nothing → what it told, each with the ms since his last sound."""
    out, now = [], [0, 0]
    Ears.words, Turn.sure = words, staticmethod(sure)
    ear = listener.Listener({"sync": True}, lambda t, **f: out.append([t, now[0] - now[1], f]))
    ear.begin(hold=False, two=True)
    for k, ms in enumerate([500] + pieces):
        for _ in range(round(ms / 32)):
            now[0] += 32
            if k % 2:
                now[1] = now[0]
            x = np.zeros(1024, dtype=np.int16)
            x[::2] = np.sin(np.arange(512) * 0.1) * 3000 if k % 2 else 0
            ear.feed(0, x)
    told = [[("early" if f.get("early") else t), at, f.get("text", ""), f.get("reason", "")] for t, at, f in out if t == "turn_end" or f.get("early")]
    return {"told": told, "asked": ear.smart.asked, "passes": ear.stt.n}


def model():
    """A small ONNX file with one multiplication in it → how far the smaller one's result is from the original's, and both sizes."""
    import onnxruntime as ort
    r, put = np.random.default_rng(1), smaller._put
    shape = lambda *d: put(1, put(1, smaller.FLOAT) + put(2, b"".join(put(1, put(1, n) if isinstance(n, int) else put(2, n)) for n in d)))  # noqa: E731
    info = lambda name, *d: put(1, name) + put(2, shape(*d))  # noqa: E731
    w, b = r.standard_normal((256, 512, 1)).astype("<f4"), r.standard_normal(256).astype("<f4")
    graph = put(1, smaller._node("Conv", ["x", "w", "b"], ["y"], "c")) + put(2, "g") + put(5, smaller._table("w", smaller.FLOAT, w)) + put(5, smaller._table("b", smaller.FLOAT, b)) + put(11, info("x", 1, 512, "n")) + put(12, info("y", 1, 256, "n"))
    folder = tempfile.mkdtemp()
    a = os.path.join(folder, "m.onnx")
    with open(a, "wb") as f:
        f.write(put(1, 8) + put(7, graph) + put(8, put(1, "") + put(2, 17)))
    load = lambda p: ort.InferenceSession(p, providers=["CPUExecutionProvider"])  # noqa: E731
    x, small = {"x": r.standard_normal((1, 512, 9)).astype(np.float32)}, os.path.join(folder, "s.onnx")
    n = smaller.smaller(a, small)
    y, z = load(a).run(None, x)[0], load(small).run(None, x)[0]
    fast = os.path.join(folder, "f.onnx")
    smaller.smaller(a, fast, False)
    y2 = load(fast).run(None, x)[0]
    said = []
    smaller.quicker(a, load, x, True, said.append)
    made = sorted(os.listdir(os.path.join(folder, "smaller")))
    with open(os.path.join(folder, "bad.onnx"), "wb") as f:
        f.write(b"\x0a\xff")
    return {"n": n, "off": float(np.sqrt(((y - z) ** 2).mean() / (y ** 2).mean())), "offFast": float(np.sqrt(((y - y2) ** 2).mean() / (y ** 2).mean())), "sizes": [os.path.getsize(a), os.path.getsize(small)], "made": made, "said": len(said),
            "bad": smaller.quicker(os.path.join(folder, "bad.onnx"), lambda p: p, x) == os.path.join(folder, "bad.onnx"), "left": [f for f in os.listdir(os.path.join(folder, "smaller")) if "part" in f]}


def openers():
    """Which words the engine had to make, and when."""
    made = []

    class Engine:
        rate = 16000

        def use(self, v):
            self.v = v

        def speak(self, text, speed, steps, wanted):
            if not wanted():
                raise Unwanted
            made.append([self.v, text, steps])
            return np.sin(np.arange(4000) * 0.1).astype(np.float32) * 0.1

    s = tts.Speaker({"tts": {"voice": "F1"}})
    s.engine = Engine()
    s.openers(["Yes.", "I don’t know."], "F1", 1.0)
    try:
        s.ahead(lambda: False)
    except Unwanted:
        made.append("not now")
    while s.ahead(lambda: True):
        pass
    a = s.synthesize("Yes.", "F1", 1.0, first=True)[0]
    s.synthesize("I don't know.", "F1", 1.0, first=True)
    s.synthesize("Yes.", "M1", 1.0, first=True)
    s.openers(["Yes."], "M1", 1.0)
    return {"made": made, "sound": len(a) > 0, "todo": len(s.todo), "kept": len(s.made)}


WORDS = [(0, ""), (200, "Is that right"), (1200, "Is that right for aluminium?")]
print(json.dumps({
    "sure": talk([1000, 3000], WORDS, lambda ms: 0.95),
    "on": talk([1000, 160, 800, 3000], WORDS, lambda ms: 0.95),
    "minds": talk([1000, 3000], WORDS, lambda ms: 0.7),
    "later": talk([1000, 3000], WORDS, lambda ms: 0.95 if ms > 400 else 0.3),
    "open": talk([1000, 3000], WORDS, lambda ms: 0.6),
    "trails": talk([1000, 3000], [(0, ""), (200, "I want to change the")], lambda ms: 0.95),
    "model": model(), "openers": openers(), "once": {t: stt.once(t) for t in json.loads(sys.argv[1])} if len(sys.argv) > 1 else {},
}))
