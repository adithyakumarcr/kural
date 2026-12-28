"""What the voice sounds like, in numbers: nobody can listen while it is built, so Kural's choices (steps, the words about each
voice, loudness, pauses) come from here. Needs the models: KURAL_VOICE_MODELS, or build/voice-dev/models here.

    <venv>/bin/python app/host/voice/test/measure.py steps | first | voices | loud | names | pauses | speed | check <file.wav> <text>
"""
import os
import re
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "helper"))
MODELS = os.environ.get("KURAL_VOICE_MODELS") or os.path.join(HERE, "..", "..", "..", "..", "build", "voice-dev", "models")
NAMES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"]
TEXT = [
    "The tests pass now, and the build is green.",
    "I changed the parser so that empty lines are skipped, and the two failing tests pass again.",
    "Do you want me to run the tests again, or check the logs first?",
    "The gas valve opened too early, because the timer started before the pressure was stable.",
    "I found two places where the timeout is set.",
    "The panel now shows how many seconds are left, and it turns red when the pressure drops.",
    "You can see the changes on the screen.",
    "Nothing else in the project uses this function, so it is safe to remove.",
    "I have not tested it with the real controller.",
    "That is a good question, and the short answer is yes.",
]


def db(x):
    return 20 * np.log10(max(1e-9, float(x)))


def frames(x, rate, ms=40, hop=10):
    n, h = int(rate * ms / 1000), int(rate * hop / 1000)
    if len(x) < n:
        x = np.pad(x, (0, n - len(x)))
    return np.lib.stride_tricks.sliding_window_view(x, n)[::h]


def loudness(x, rate):
    """RMS of the frames that hold speech (within 30 dB of the loudest), in dBFS: how loud it seems, without the pauses."""
    e = np.sqrt((frames(x, rate) ** 2).mean(1))
    return db(np.sqrt((e[e > e.max() * 10 ** (-30 / 20)] ** 2).mean()))


def lufs(x, rate):
    """Loudness as an ear hears it (ITU-R BS.1770: K-weighting, 400 ms blocks, gates), in LUFS."""
    def bi(b, a, f):
        z = np.exp(-2j * np.pi * f / rate); return (b[0] + b[1] * z + b[2] * z * z) / (1 + a[1] * z + a[2] * z * z)
    K = np.tan(np.pi * 1681.974 / rate); Vh = 10 ** (3.99984 / 20); Vb = Vh ** 0.49966; Q = 0.70718; d = 1 + K / Q + K * K
    b1, a1 = [(Vh + Vb * K / Q + K * K) / d, 2 * (K * K - Vh) / d, (Vh - Vb * K / Q + K * K) / d], [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d]
    K = np.tan(np.pi * 38.1355 / rate); Q = 0.50033; d = 1 + K / Q + K * K; a2 = [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d]
    n = len(x) + rate // 5; f = np.fft.rfftfreq(n, 1 / rate); y = np.fft.irfft(np.fft.rfft(x, n) * bi(b1, a1, f) * bi([1, -2, 1], a2, f), n)[: len(x)]
    e = (frames(y, rate, 400, 100) ** 2).mean(1); l = -0.691 + 10 * np.log10(np.maximum(e, 1e-12)); g = e[l > -70]
    return float(-0.691 + 10 * np.log10(e[(l > -70) & (l > -0.691 + 10 * np.log10(g.mean()) - 10)].mean()))


def floor(x, rate):
    e = np.sqrt((frames(x, rate, 20) ** 2).mean(1))
    return db(np.percentile(e, 3))


def pitch(x, rate):
    """Hz of every voiced frame (normalised autocorrelation, 60 to 420 Hz)."""
    step = max(1, int(rate // 11025)); y = np.convolve(x, np.ones(step) / step, "same")[::step]; r = rate / step
    f = frames(y, r); f = f - f.mean(1, keepdims=True); e = np.sqrt((f ** 2).mean(1)); f = f[e > e.max() * 0.08] * np.hanning(f.shape[1])
    n = f.shape[1]; size = 2 ** int(np.ceil(np.log2(2 * n))); s = np.abs(np.fft.rfft(f, size, axis=1)) ** 2; a = np.fft.irfft(s, axis=1)[:, :n]
    w = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(n), size)) ** 2)[:n]; a = a / a[:, :1] / np.maximum(w / w[0], 1e-3)
    lo, hi = int(r / 420), int(r / 60); k = a[:, lo:hi]; best = k.max(1); out = []
    for row, b in zip(k, best):
        if b < 0.6:
            continue
        i = np.flatnonzero(row >= b * 0.93)[0]      # the first high peak: not an octave too low
        while i + 1 < len(row) and row[i + 1] > row[i]:
            i += 1
        out.append(r / (lo + i))
    return np.array(out) if out else np.array([0.0])


def spectrum(x, rate):
    """Mean power spectrum of the loud frames."""
    f = frames(x, rate, 46); e = np.sqrt((f ** 2).mean(1)); f = f[e > e.max() * 0.05] * np.hanning(f.shape[1])
    return np.fft.rfftfreq(f.shape[1], 1 / rate), (np.abs(np.fft.rfft(f, axis=1)) ** 2).mean(0)


def bright(x, rate):
    """Centre of the spectrum in Hz, and dB between 2-8 kHz and 0.1-1 kHz (higher = brighter)."""
    f, p = spectrum(x, rate); m = (f > 80) & (f < 12000)
    return float((f[m] * p[m]).sum() / p[m].sum()), 10 * np.log10(p[(f > 2000) & (f < 8000)].sum() / p[(f > 100) & (f < 1000)].sum())


def logmel(x, rate, n_mels=64):
    f = frames(x, rate, 23, 6) ; f = f * np.hanning(f.shape[1]); s = np.abs(np.fft.rfft(f, axis=1)) ** 2
    mel = lambda v: 2595 * np.log10(1 + v / 700); edges = 700 * (10 ** (np.linspace(mel(60), mel(rate / 2), n_mels + 2) / 2595) - 1); q = np.fft.rfftfreq(f.shape[1], 1 / rate); fb = np.zeros((n_mels, len(q)))
    for m in range(n_mels):
        a, b, c = edges[m:m + 3]; fb[m] = np.clip(np.minimum((q - a) / (b - a), (c - q) / (c - b)), 0, None)
    return 10 * np.log10(s @ fb.T + 1e-9)


def gaps(x, rate, least=0.09, under=-42):
    """Pauses inside the sound: [(start s, length s)]."""
    e = np.sqrt((frames(x, rate, 20, 5) ** 2).mean(1)); quiet = e < e.max() * 10 ** (under / 20); out, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            if i > 0 and j < len(quiet) and (j - i) * 0.005 + 0.015 >= least:
                out.append((i * 0.005, (j - i) * 0.005 + 0.015))
            i = j
        else:
            i += 1
    return out


def words(t):
    return re.sub(r"[^a-z0-9' ]", " ", t.lower()).split()


def errors(ref, hyp):
    """(wrong words, words)"""
    r, h = words(ref), words(hyp); d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev, d[j] = d[j], cur
    return d[len(h)], len(r)


def syllables(t):
    return sum(max(1, len(re.findall(r"[aeiouy]+", re.sub(r"e$", "", w)))) for w in words(t))


def to16(x, rate):
    """The same sound with 16000 samples a second."""
    n = int(len(x) * 16000 / rate); f = np.fft.rfft(x)[: n // 2 + 1]
    return (np.fft.irfft(np.pad(f, (0, max(0, n // 2 + 1 - len(f)))), n) * n / len(x)).astype(np.float32)


_ears = None


def hear(x, rate):
    global _ears
    if _ears is None:
        from kural_voice.stt import Transcriber
        _ears = Transcriber(os.path.join(MODELS, "whisper"), threads=4)
    return _ears.transcribe(to16(x, rate))[0]


def engine(voice="F1", seed=1):
    from kural_voice.supertonic import Supertonic
    return Supertonic(os.path.join(MODELS, "supertonic"), voice, 4, seed)


def steps():
    print("| Voice | Steps | time for 9 / 17 words ms | speed (sound s per s) | wrong words | to 24 steps dB | spectrum 2-8 kHz dB | floor dB | pitch Hz |\n|---|---|---|---|---|---|---|---|---|")
    for v in sys.argv[2:] or ["F1", "M1", "M3", "F5"]:
        e = engine(v); e.speak("Okay.", 1, 2); best = {}
        for n in [24] + [int(x) for x in os.environ.get("STEPS", "3 4 5 6 8 10 12").split()]:
            t9, t17, spent, sound, bad, all_, dist, sp, fl, hz = [], [], 0, 0, 0, 0, [], [], [], []
            for seed in range(2):
                for k, t in enumerate(TEXT):
                    e.rng = np.random.default_rng(100 * seed + k); a = time.monotonic(); x = e.speak(t, 1, n); ms = (time.monotonic() - a) * 1000
                    if k == 0: t9.append(ms)
                    if k == 1: t17.append(ms)
                    spent += ms / 1000; sound += len(x) / e.rate; b, c = errors(t, hear(x, e.rate)); bad += b; all_ += c
                    m = logmel(x, e.rate)
                    if n == 24: best[seed, k] = m
                    else: g = best[seed, k]; q = min(len(m), len(g)); on = g[:q].max(1) > g.max() - 45; dist.append(np.abs(m[:q][on] - g[:q][on]).mean())
                    sp.append(bright(x, e.rate)[1]); fl.append(floor(x, e.rate)); hz.append(np.median(pitch(x, e.rate)))
            print(f"| {v} | {n} | {np.median(t9):.0f} / {np.median(t17):.0f} | {sound / spent:.1f} | {bad}/{all_} | {np.mean(dist) if dist else 0:.2f} | {np.mean(sp):.1f} | {np.mean(fl):.0f} | {np.mean(hz):.0f} |", flush=True)


def voices():
    print("| Voice | pitch Hz | moves (semitones) | syllables/s | centre Hz | 2-8 kHz dB | loudness dBFS (spread) | floor | peak | wrong words |\n|---|---|---|---|---|---|---|---|---|---|")
    for v in sys.argv[2:] or NAMES:
        e = engine(v); hz, pace, c, b, lo, fl, pk, bad, all_ = [], [], [], [], [], [], [], 0, 0
        for seed in range(2):
            for k, t in enumerate(TEXT):
                e.rng = np.random.default_rng(100 * seed + k); x = e.speak(t, 1, 8); on = np.flatnonzero(np.abs(x) > 0.012); y = x[on[0]:on[-1]]
                hz.append(pitch(y, e.rate)); pace.append((syllables(t), len(y) / e.rate)); q = bright(y, e.rate); c.append(q[0]); b.append(q[1]); lo.append(loudness(y, e.rate)); fl.append(floor(x, e.rate)); pk.append(np.abs(x).max()); w = errors(t, hear(x, e.rate)); bad += w[0]; all_ += w[1]
        h = np.concatenate(hz); h = h[h > 0]; mid = np.median(h); st = 12 * np.log2(h / mid); st = st[np.abs(st) < 11]
        print(f"| {v} | {mid:.0f} | {st.std():.1f} | {sum(p[0] for p in pace) / sum(p[1] for p in pace):.2f} | {np.mean(c):.0f} | {np.mean(b):.1f} | {np.mean(lo):.1f} ({np.std(lo):.1f}) | {np.mean(fl):.0f} | {max(pk):.2f} | {bad}/{all_} |", flush=True)


def first():
    """Fewer steps for the first piece: how much sooner, and is it still the same voice? Processor time counts, not the clock: other programs run too."""
    print("| Voice | Steps | processor s per s of sound | clock ms for 9 words | wrong words | to 8 steps: 2-8 kHz dB, loudness dB, pitch semitones |\n|---|---|---|---|---|---|")
    for v in sys.argv[2:] or NAMES:
        e = engine(v); e.speak("Okay.", 1, 2); ref = {}
        for n in (8, 6, 5, 4):
            cpu, sec, bad, all_, d, ms = 0, 0, 0, 0, [], []
            for k, t in enumerate(TEXT[:8]):
                e.rng = np.random.default_rng(k); a, w = time.process_time(), time.monotonic(); x = e.speak(t, 1, n); cpu += time.process_time() - a; sec += len(x) / e.rate
                if k == 0: ms.append((time.monotonic() - w) * 1000)
                w = errors(t, hear(x, e.rate)); bad += w[0]; all_ += w[1]; m = np.array([bright(x, e.rate)[1], lufs(x, e.rate), 12 * np.log2(max(1, np.median(pitch(x, e.rate))))]); ref.setdefault(k, m); d.append(m - ref[k])
            q = np.mean(d, 0); print(f"| {v} | {n} | {cpu / sec:.2f} | {np.median(ms):.0f} | {bad}/{all_} | {q[0]:+.1f}, {q[1]:+.1f}, {q[2]:+.1f} |", flush=True)


def loud():
    """How loud each voice comes out of Kural (tts.py with its gain), piece by piece."""
    from kural_voice.tts import Speaker
    s = Speaker({"tts": {"dir": os.path.join(MODELS, "supertonic")}}); print("| Voice | LUFS | spread | quietest, loudest | highest peak |\n|---|---|---|---|---|")
    for v in sys.argv[2:] or NAMES:
        l, pk = [], 0
        for t in TEXT:
            p, r = s.synthesize(t, v); x = p.astype(np.float32) / 32768; l.append(lufs(x, r)); pk = max(pk, np.abs(x).max())
        print(f"| {v} | {np.mean(l):.2f} | {np.std(l):.2f} | {min(l):.1f}, {max(l):.1f} | {pk:.2f} |", flush=True)


def names():
    """What Whisper writes for names from code, without and with the names as hotwords. JSON lines: test/names-measure.js judges them."""
    import json
    hot = "preflow, gas valve, gas preflow, panel, robot state, Preflow, start, update, gas time, open door, Kural, Vue"
    for v in sys.argv[2:] or ["F1", "M1", "F3", "M4"]:
        e = engine(v)
        for t in ["Open preflow.", "Open gas valve and go to line twenty-eight.", "Go to gas preflow.", "Open robot state.", "Go to where the gas valve opens.", "Go to update.", "Open the panel file.", "Line twenty-eight to thirty-six.", "Why does the preflow start too late in gas valve?", "Next error.", "Show me the changes.", "Make it dark.", "Go to line one hundred and five.", "Stop.", "Scroll down.", "Go to settings.", "Two.", "Rename gas time to gas delay."]:
            x = e.speak(t, 1, 8); hear(x[:4000], e.rate); _ears.hotwords = None; a = hear(x, e.rate); _ears.hotwords = hot; b = hear(x, e.rate); print(json.dumps([v, t, a, b]), flush=True)


PHRASES = {"dark": "Dark mode", "preflow": "Open preflow", "stop": "Stop", "error": "Next error", "one": "One", "two": "Two", "three": "Three", "four": "Four", "five": "Five",
           "test": "Open test", "main": "Open main", "readme": "Open reed me", "chat": "Open the chat", "light": "Light mode", "close": "Close file", "back": "Go back", "line": "Line twenty", "again": "Again", "faster": "Faster", "down": "Scroll down", "changes": "Show changes"}


def phrases():
    """<folder>: every short phrase by every voice, for through-chrome.mjs. 0.4 s of silence before and 0.8 s behind, as when a key is held."""
    import wave
    out = sys.argv[2]; os.makedirs(out, exist_ok=True); e = engine("F1")
    for v in NAMES:
        e.use(v)
        for k, t in PHRASES.items():
            e.rng = np.random.default_rng(1); x = np.asarray(e.speak(t + ".", 1, 8), dtype=np.float32); on = np.flatnonzero(np.abs(x) > 0.004); x = x[on[0]:on[-1]]; x = np.concatenate([np.zeros(int(0.4 * e.rate)), x / np.abs(x).max() * 0.6, np.zeros(int(0.8 * e.rate))])
            with wave.open(os.path.join(out, f"{k}-{v}.wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(e.rate); w.writeframes((x * 32767).astype("<i2").tobytes())


QUESTIONS = ["What does this function do?", "Why does the arc start before the gas is on?", "How long does it wait for the gas?", "Is it safe to delete this file?", "Can you explain the second loop to me?",
             "Which test covers the parser?", "What happens when the pressure drops while it is welding?", "Do I need to restart the panel after I change the limits?", "What is the difference between these two timeouts?", "Where does the number three come from?"]


def questions():
    """<folder>: a question by each of the ten voices, as the microphone gives it to the helper (16 kHz), for latency.js."""
    import wave
    out = sys.argv[2]; os.makedirs(out, exist_ok=True); e = engine("F1")
    for i, (v, t) in enumerate(zip(["F1", "M1", "F2", "M2", "F3", "M3", "F4", "M4", "F5", "M5"], QUESTIONS)):
        e.use(v); e.rng = np.random.default_rng(i); x = to16(np.asarray(e.speak(t, 1, 8), dtype=np.float32), e.rate); on = np.flatnonzero(np.abs(x) > 0.004); x = x[on[0]:on[-1]]
        x = np.concatenate([np.zeros(16000), x / np.abs(x).max() * 0.5, np.zeros(8000)]) + np.random.default_rng(i).normal(0, 0.0008, len(x) + 24000)
        with wave.open(os.path.join(out, f"{i:02d}-{v}.wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((x * 32767).astype("<i2").tobytes())


def spelled():
    """<file with lines "text | what a person hears, regex">: every voice says it; Whisper writes what it heard."""
    for l in open(sys.argv[2]):
        t, want = [x.strip() for x in l.rstrip("\n").split("|", 1)]; r = {}
        for v in NAMES:
            e = _VOICE.get(v) or _VOICE.setdefault(v, engine(v)); e.rng = np.random.default_rng(1); r[v] = hear(e.speak(t, 1, 8), e.rate)
        bad = [f"{v} {x!r}" for v, x in r.items() if not re.search(want, x.lower())]; print(f"{10 - len(bad)}/10  {t}   {', '.join(bad)}", flush=True)


_VOICE = {}


def hints():
    """<folder of through-chrome.mjs> <file with lines "name: hotwords">: what Whisper writes for the short phrases with each of these hints, and how sure it is of it."""
    import wave
    from kural_voice.stt import Transcriber
    e = Transcriber(os.path.join(MODELS, "whisper"), threads=5); clean = lambda t: re.sub(r"[^a-z0-9 ]", "", t.lower()).strip(); same = {"one": "1 won", "two": "2 to too", "three": "3", "four": "4 for", "five": "5", "line": "line 20"}
    for l in open(sys.argv[3]):
        name, hot = l.rstrip("\n").split(":", 1); e.hotwords = hot.strip() or None; n = 0
        for k, t in PHRASES.items():
            bad = []
            for v in NAMES:
                with wave.open(os.path.join(sys.argv[2], f"{k}-{v}.wav")) as w: r = e.transcribe(np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768)
                ok = clean(r[0]) in [clean(t), clean(t).replace(" the ", " "), *(["open readme", "open read me"] if k == "readme" else [same[k]] if k == "line" else same.get(k, "").split())]; n += ok
                if not ok: bad.append(f"{v} {r[0]!r}" + f" {getattr(r[0], 'sure', 0):.2f}")
            if bad: print(f"  {name:8} {t:14} {10 - len(bad)}/10  {', '.join(bad)}", flush=True)
        print(f"{name}: {n}/{10 * len(PHRASES)}", flush=True)


def ears():
    """<folder of through-chrome.mjs>: does the listener hear the whole phrase, held and tapped? Silence, typing and a cough must stay nothing."""
    import wave
    from kural_voice.listener import Listener
    said = []; GAIN = float(sys.argv[3]) if len(sys.argv) > 3 else 1
    l = Listener({"stt": {"modelDir": os.path.join(MODELS, "whisper"), "threads": 5}, "turn": {"smartTurnPath": os.path.join(MODELS, "smart-turn", "smart-turn-v3.2-cpu.onnx")}, "sync": True}, lambda t, **f: said.append((t, f)))
    def read(f):
        with wave.open(f) as w: return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2")
    def one(x, hold):
        said.clear(); l.begin(hold=hold); x = x if hold else np.concatenate([x, np.zeros(48000, np.int16)])
        x = np.clip(x.astype(np.float32) * GAIN, -32768, 32767).astype(np.int16)
        for i in range(0, len(x), 1600): l.feed(0, x[i:i + 1600])
        if hold: l.end("m")
        return " ".join(f["text"] for t, f in said if t == "turn_end").strip()
    same = {"one": "1 won", "two": "2 to too", "three": "3", "four": "4 for", "five": "5"}; clean = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
    for hold in {"held": (True,), "tap": (False,)}.get(sys.argv[4] if len(sys.argv) > 4 else "", (True, False)):
        for k, t in PHRASES.items():
            r = {v: one(read(os.path.join(sys.argv[2], f"{k}-{v}.wav")), hold) for v in NAMES}; ok = [v for v in NAMES if clean(r[v]) in [clean(t), *same.get(k, "").split()]]
            print(f"{'held' if hold else 'tap '} {t:13} {len(ok)}/10  {', '.join(f'{v}: {r[v]!r}' for v in NAMES if v not in ok)}", flush=True)
        F = os.path.join(HERE, "..", "..", "..", "..", "test", "fixtures", "voice-mode"); rng = np.random.default_rng(1)
        for n, x in {"typing": read(f"{F}/typing.wav"), "cough": read(f"{F}/cough.wav"), "silence": np.zeros(32000, np.int16), "hiss": (rng.normal(0, 300, 32000)).astype(np.int16), "loud hiss": (rng.normal(0, 3000, 32000)).astype(np.int16)}.items(): print(f"{'held' if hold else 'tap '} ({n}): {one(x, hold)!r}", flush=True)


def pauses():
    """What the voice itself does between sentences and at commas when it reads a whole passage: Kural's joins copy that."""
    P = {"full stop": "The tests pass now. The build is green. I changed two files.", "question": "Shall I run it again? It takes a minute. Is that fine? Then I start.", "comma": "First the parser, then the panel, and then the tests.", "colon": "There is one problem: the timer starts too early.", "dash": "It works now - but only on this computer.", "exclaim": "Done! It works now! The tests pass."}
    for v in sys.argv[2:] or ["F1", "F3", "M1", "M4"]:
        e = engine(v)
        for k, t in P.items():
            l = []
            for seed in range(3):
                e.rng = np.random.default_rng(seed); x = e.speak(t, 1, 8); l.append(" ".join(f"{g[1]:.2f}" for g in gaps(x, e.rate)))
            edge = np.flatnonzero(np.abs(x) > 0.012); print(f"{v} {k}: {' | '.join(l)}   (start {edge[0] / e.rate:.2f}, end {(len(x) - edge[-1]) / e.rate:.2f})", flush=True)


def speed():
    """Kural's speeds as he hears them (tts.py), and beside them the voice hurrying by itself."""
    from kural_voice.tts import Speaker
    for v in sys.argv[2:] or ["F1", "M1"]:
        e = engine(v); k = Speaker({"tts": {"dir": os.path.join(MODELS, "supertonic"), "voice": v}})
        for s in (0.8, 1, 1.2, 1.4, 1.6, 1.8):
            for how in ("own", "kural"):
                if how == "own" and s <= 1.2: continue
                hz, d, bad, all_ = [], 0, 0, 0
                for i, t in enumerate(TEXT):
                    if how == "own": e.rng = np.random.default_rng(i); x = e.speak(t, s, 8)
                    else: x = k.synthesize(t, v, s)[0].astype(np.float32) / 32768
                    hz.append(pitch(x, e.rate)); d += len(x) / e.rate; w = errors(t, hear(x, e.rate)); bad += w[0]; all_ += w[1]
                print(f"{v} speed {s} {how}: {d:.1f} s, pitch {np.median(np.concatenate(hz)):.0f} Hz, wrong words {bad}/{all_}", flush=True)


def check():
    import wave
    with wave.open(sys.argv[2]) as w:
        rate = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
    t = hear(x, rate); print(t); print(errors(sys.argv[3], t) if len(sys.argv) > 3 else "")


def hear_files():
    import json, wave
    for f in sys.argv[2:]:
        with wave.open(f) as w:
            rate = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
        n, t = int(rate * 25), []; cut = [0]
        while len(x) - cut[-1] > n:      # at the longest quiet place, not in a word
            a = cut[-1] + n // 2; e = (frames(x[a:cut[-1] + n], rate, 60, 10) ** 2).mean(1); cut.append(a + int(e.argmin()) * int(rate * 0.01) + int(rate * 0.03))
        for a, b in zip(cut, cut[1:] + [len(x)]): t.append(hear(x[a:b], rate))
        print(json.dumps({"t": " ".join(t), "lufs": lufs(x, rate), "peak": float(np.abs(x).max())}), flush=True)


if __name__ == "__main__":
    {"steps": steps, "first": first, "loud": loud, "names": names, "hear": hear_files, "phrases": phrases, "questions": questions, "ears": ears, "hints": hints, "spelled": spelled, "voices": voices, "pauses": pauses, "speed": speed, "check": check}[sys.argv[1]]()
