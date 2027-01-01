"""says.py <models> <folder>: reads lines "voice|speed|text" from a fifo in the folder, writes <md5>.wav (16 kHz mono)."""
import hashlib, os, sys, wave
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../app/host/voice/helper"))
from kural_voice.supertonic import Supertonic
models, out = sys.argv[1:3]; es = {}
def one(line):
    f = os.path.join(out, hashlib.md5(line.encode()).hexdigest() + ".wav")
    if os.path.exists(f): return
    v, sp, t = line.split("|", 2); e = es.get(v) or es.setdefault(v, Supertonic(os.path.join(models, "supertonic"), v, 4, 1)); parts = [np.zeros(1600)]
    for p in t.split("~"):                       # "~800~": a pause of so many ms
        if p.strip().isdigit(): parts.append(np.zeros(int(p) * 16)); continue
        if not p.strip(): continue
        x = np.asarray(e.speak(p.strip(), float(sp), 8), dtype=np.float64)
        k = np.flatnonzero(np.abs(x) > 0.01 * np.abs(x).max()); x = x[max(0, k[0] - 400): k[-1] + 2000]; n = int(len(x) * 16000 / e.rate)
        y = np.fft.irfft(np.fft.rfft(x)[: n // 2 + 1], n) * n / len(x); parts.append(y / max(1e-6, abs(y).max()) * 0.6)
    with wave.open(f + ".new", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.concatenate(parts) * 32767).astype("<i2").tobytes())
    os.rename(f + ".new", f)
fifo = os.path.join(out, "q")
if not os.path.exists(fifo): os.mkfifo(fifo)
while True:
    with open(fifo) as q:
        for l in q:
            l = l.rstrip("\n")
            if l == "bye": sys.exit()
            try: one(l)
            except Exception as e: print("says:", l, e, flush=True)
