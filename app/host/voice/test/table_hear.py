"""For table.live.js: sentences on stdin (JSON: {hot, list: [[voice, text], ...]}), what Whisper hears of each on stdout, one JSON line each.
Spoken by Kural's voices, quiet and with a hiss, heard by the real listener of a conversation."""
import json, os, sys
import numpy as np
from loud import L, M, R, RATE, loudness, out  # noqa: E402  (its folder is this one)
from kural_voice.supertonic import Supertonic  # noqa: E402

ask = json.load(sys.stdin); E = {}; L.s.partial_ms = 1e9
for voice, text in ask["list"]:
    e = E.get(voice) or E.setdefault(voice, Supertonic(os.path.join(M, "supertonic"), voice, 4, 1))
    x = np.asarray(e.speak(text, 1.05, 8), dtype=np.float64); n = int(len(x) * RATE / e.rate); F = np.fft.rfft(x)[:n // 2 + 1]; y = np.fft.irfft(F, n) * n / len(x)
    y = np.concatenate([np.zeros(RATE // 2), y * 0.03 / loudness(y), np.zeros(RATE * 3 // 2)]); y += R.standard_normal(len(y)) * 0.0006
    two = np.zeros(2 * len(y), "<i2"); two[::2] = np.clip(y, -1, 1) * 32767; L.begin(False, ask["hot"], True); out.clear()
    for i in range(0, len(two), 1024): L.feed(0, two[i:i + 1024])
    print(json.dumps(" ".join(a["text"] for _, t, a in out if t == "turn_end")), flush=True)
