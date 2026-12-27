"""He talks while Kural speaks out of an open loudspeaker: how soon is Kural silent, and what is heard of his words?
    python app/host/voice/test/loud.py [folder with recordings of the browser's own cancellation]      (the environment of build/voice-dev/env.sh)
Mixes Kural's voice as the microphone hears it (late, through a small loudspeaker that distorts, with the walls of a room, a hiss) with sentences,
coughs and typing at several levels, and gives it to the real listener. The way through the real browser and sound system is in room/ (loud.sh)."""
import glob, os, sys, wave
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "helper"))
from kural_voice.listener import Listener  # noqa: E402
from kural_voice.echo import Echo  # noqa: E402
from kural_voice.stt import norm  # noqa: E402
B = os.path.dirname(os.path.dirname(os.environ["KURAL_VOICE_MODELS"].rstrip("/"))); M = os.environ["KURAL_VOICE_MODELS"]; FIX = os.path.join(HERE, "../../../../test/fixtures/voice-mode"); R = np.random.default_rng(3); RATE = 16000


def load(f):
    w = wave.open(f); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32768; r = w.getframerate()
    if r != RATE:
        X = np.fft.rfft(x); n = int(len(x) * RATE / r); x = np.fft.irfft(X[:n // 2 + 1], n) * n / len(x)
    return x


def loudness(x):
    p = np.array([np.mean(x[i:i + 320] ** 2) for i in range(0, len(x) - 320, 320)]); return float(np.sqrt(p[p > p.max() * 0.01].mean()))


ROOMS = {}


def room(late, tail):      # one desk, one room, the whole time
    return ROOMS.setdefault((late, tail), _room(late, tail))


def _room(late, tail):
    n = int(RATE * 0.25); h = R.standard_normal(n) * np.exp(-np.arange(n) / RATE * 6.9 / 0.35) * tail; h[0] = 1
    for ms, g in ((3.1, .45), (5.7, -.3), (8.9, .25), (13.3, -.2)): h[int(RATE * ms / 1000)] += g
    return np.concatenate([np.zeros(int(late * RATE)), h / np.sqrt((h ** 2).sum())])


def mix(kural, his, at, level, late=0.08, tail=0.02, bad=0.3, echo=0.06):
    """level: his words against Kural's in the microphone, dB. bad: how much the loudspeaker distorts."""
    n = len(kural); s = np.tanh(kural * bad * 3) / (bad * 3); h = room(late, tail); e = np.fft.irfft(np.fft.rfft(s, 2 * n) * np.fft.rfft(h, 2 * n))[:n]; e *= echo / loudness(e)
    m = e + R.standard_normal(n) * 0.0006
    if his is not None: m[at:at + len(his)] += (his * echo * 10 ** (level / 20) / loudness(his))[:n - at]
    return np.clip(m, -1, 1), kural


out = []; now = [0.0]
L = Listener({"sync": True, "stt": {"modelDir": os.path.join(M, "whisper")}, "turn": {"smartTurnPath": os.path.join(M, "smart-turn", "smart-turn-v3.2-cpu.onnx")}}, lambda t, **k: out.append((now[0], t, k)))


def hear(m, r, fresh=False):
    if fresh: L.echo = Echo(); L.known = False; L.waits = 0; L.leaks.clear()
    x = np.zeros(2 * len(m) + 160000, "<i2"); x[0:2 * len(m):2] = m * 32767; x[1:2 * len(m):2] = r * 32767; L.begin(False, "", True); out.clear()
    for i in range(0, len(x), 1024): now[0] = (i / 2 + 512) / RATE; L.feed(0, x[i:i + 1024])
    return list(out)


def onset(x): return next(i for i in range(0, len(x), 80) if np.sqrt(np.mean(x[i:i + 160] ** 2)) > 0.1 * loudness(x)) / RATE


def first(voices, words):
    """His yes to the first thing Kural says at all, while the echo is still being learned."""
    for bad in (0.3, 0.8):
        for level in (0, -6):
            row = []
            for at in (0.2, 0.5, 0.8, 1.2, 1.6, 2.2, 3.0, 5.0):
                n = 0
                for v in voices: e = hear(*mix(v, words, int(RATE * at) + next(i for i in range(len(v)) if abs(v[i]) > 0.01), level, bad=bad), fresh=True); n += any(t == "turn_end" and "yes" in norm(a["text"]) for _, t, a in e)
                row.append(f"{at}: {n}")
            print(f"yes, {level:+d} dB, distorts {bad}: heard, of {len(voices)}, so many seconds into Kural's first words: ", ", ".join(row), flush=True)


if __name__ == "__main__" and len(sys.argv) > 1:
    first([load(f) for f in sorted(glob.glob(os.path.join(B, "voice-dev/../voice-samples/*-long.wav")))][:3], load(sys.argv[1]))
elif __name__ == "__main__":
    voices = [load(f) for f in sorted(glob.glob(os.path.join(B, "voice-dev/../voice-samples/*-long.wav")))]; says = {}
    for w, want in (("stop", "stop"), ("again", "again"), ("preflow", None), ("line", None)): says.update({f"{w} {v}": (load(os.path.join(B, f"voice-dev/phrases/{w}-{v}.wav")), want) for v in ("F1", "M2")})
    says["wait stop"] = (load(os.path.join(FIX, "interrupt.wav")), "wait stop"); alone = {}
    for k, (x, _) in says.items(): e = hear(x, np.zeros(len(x), np.float32)); alone[k] = " ".join(" ".join(norm(a["text"])) for _, t, a in e if t == "turn_end")
    hear(*mix(voices[0], None, 0, 0), fresh=True)
    print("his level | silent after ms: median, worst | not noticed | same words as without Kural | loudspeaker")
    for bad, name in ((0.3, "clean"), (0.8, "distorts")):
        hear(*mix(voices[0], None, 0, 0, bad=bad), fresh=True)
        for level in (6, 0, -6, -12):
            t, lost, same = [], 0, 0
            for i, (k, (x, _)) in enumerate(says.items()):
                v = voices[i % len(voices)]; at = int(RATE * (5 + (i % 7) * 0.7)); e = hear(*mix(v, x, at, level, bad=bad)); on = at / RATE + onset(x); s = [a for a, t_, b in e if t_ == "vad" and b["speaking"] and a > on - 0.1]
                if s and s[0] < on + len(x) / RATE: t.append((s[0] - on) * 1000)
                else: lost += 1
                got = " ".join(" ".join(norm(a["text"])) for a_, t_, a in e if t_ == "turn_end" and a_ > on); same += got == alone[k]
            print(f"{level:+4d} dB | {np.median(t):4.0f} {max(t):5.0f} | {lost} of {len(says)} | {same} of {len(says)} | {name}")
    for name, x in [("only Kural", None), ("a cough", load(os.path.join(FIX, "cough.wav"))), ("typing", load(os.path.join(FIX, "typing.wav"))), ("mm-hmm", load(os.path.join(FIX, "mmhmm.wav")))]:
        stop = words = n = 0
        for v in voices:
            for bad in (0.3, 0.8):
                for level in (0,) if x is None else (0, -6): e = hear(*mix(v, x, RATE * 6, level, bad=bad)); n += 1; stop += sum(t == "vad" and a["speaking"] for _, t, a in e) > 0; words += [a["text"] for _, t, a in e if t == "turn_end"] != []
        print(f"{name}: Kural stops for a moment in {stop} of {n}, takes it for words in {words}")
    e = hear(*mix(voices[0], None, 0, 0), fresh=True); print("the very first words, nothing learned yet: ", [(round(a, 2), t) for a, t, _ in e if t in ("vad", "turn_end")])
