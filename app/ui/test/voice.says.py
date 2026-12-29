"""One conversation as a recording for voice.app.sh --engine: what a person says, with the pauses in which Kural answers (16 kHz, mono): voice.says.py <models> <file>."""
import json
import os
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "host", "voice", "helper"))
from kural_voice.supertonic import Supertonic  # noqa: E402

SAYS = [("Is half a second enough for the gas?", 9), ("Open pre flow.", 6), ("Please add a test for the timer.", 12), ("What is the chat doing now?", 8), ("Run node version two.", 16), ("Yes, do it.", 9), ("Run node version three.", 16), ("No.", 8)]
SAYS = json.loads(os.environ.get("KURAL_SAYS") or "null") or SAYS      # [["words", seconds of silence behind them], ...]
models, out = sys.argv[1:3]
e = Supertonic(os.path.join(models, "supertonic"), "M1", 4, 1)
parts = [np.zeros(16000 * 3)]
for t, quiet in SAYS:
    x = np.asarray(e.speak(t, 1, 8), dtype=np.float64)
    n = int(len(x) * 16000 / e.rate)
    y = np.fft.irfft(np.fft.rfft(x)[: n // 2 + 1], n) * n / len(x)
    parts += [y / max(1e-6, abs(y).max()) * 0.6, np.zeros(16000 * quiet)]
with wave.open(out, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    w.writeframes((np.concatenate(parts) * 32767).astype("<i2").tobytes())
