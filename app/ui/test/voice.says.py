"""Sentences for voice.engine.mjs, said by Kural's own voice (16 kHz, mono): voice.says.py <models> <folder>. Only what is missing."""
import os
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "host", "voice", "helper"))
SAYS = {"board": "Go to the board.", "readme": "Open the read me.", "preflow": "Open pre flow.", "quiet": "Stop talking.", "commit": "Commit everything and push it.", "allow": "Yes, allow it.", "open readme": "Open readme.", "next error": "Next error.", "two": "Two."}
models, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); need = {k: t for k, t in SAYS.items() if not os.path.exists(os.path.join(out, k + ".wav"))}
if need:
    from kural_voice.supertonic import Supertonic
    e = Supertonic(os.path.join(models, "supertonic"), "M1", 4, 1)
    for k, t in need.items():
        x = np.asarray(e.speak(t, 1, 8), dtype=np.float64); n = int(len(x) * 16000 / e.rate); f = np.fft.rfft(x)[: n // 2 + 1]; y = np.fft.irfft(np.pad(f, (0, max(0, n // 2 + 1 - len(f)))), n) * n / len(x)
        y = np.concatenate([np.zeros(8000), y / max(1e-6, abs(y).max()) * 0.6, np.zeros(24000)])
        with wave.open(os.path.join(out, k + ".wav"), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((y * 32767).astype("<i2").tobytes())
