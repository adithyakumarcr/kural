"""Voice mode's voice, measured (Track B): how long Supertonic takes per chunk, and what fewer denoising steps cost.

    build/voice-dev/venv/bin/python test/voice-mode/bench-speak.py [--dir build/voice-dev/models/supertonic]
        [--out build/voice-dev/tts-samples] [--runs 3] [--quick] [--no-quality]

1. Load time and memory (RSS) of the four ONNX sessions.
2. Synthesis time (median of --runs, after a warm-up) for 3/5/8/15-word chunks, steps 2-5, threads 2/4/8.
3. Quality by steps (1, 2, 3, 4, 5, 8) with a fixed seed: Whisper small.en transcribes each WAV (word error rate against
   the text: is it still understandable?) and the log-mel distance to the 8-step version of the same noise (how far
   from the best this voice does). WAVs go to --out so they can be listened to.
Prints Markdown tables (for docs/voice/PROGRESS.md).
"""
import argparse
import os
import re
import resource
import statistics
import sys
import time
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "extension", "lib", "voice-mode", "helper"))

from kural_voice import tts  # noqa: E402
from kural_voice.supertonic import Supertonic  # noqa: E402

CHUNKS = {
    3: "Sure, done that.",
    5: "I've started that job now.",
    8: "The tests pass now, and the build is green.",
    15: "I changed the parser so that empty lines are skipped, and the two failing tests pass again.",
}
QUALITY = [
    "Okay, I'll look at the login page.",
    "The build failed because a test timed out.",
    "I renamed the function and updated every caller in the project.",
    "Do you want me to run the tests again, or check the logs first?",
    "Sure, I've started that.",
    "The job finished, and three files changed.",
    "It stopped after editing the config file.",
    "I'm not sure what you meant. Can you say it again?",
    "Yes, that should work.",
    "The parser now skips empty lines before it counts the tokens.",
    "I found two places where the timeout is set.",
    "That's done. The details are in the chat.",
]


def rss_mb():
    with open("/proc/self/status") as f:
        for line in f:
            if line.startswith("VmRSS:"):
                return int(line.split()[1]) / 1024
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def write_wav(path, pcm, rate):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(np.ascontiguousarray(pcm, dtype="<i2").tobytes())


def words(t):
    return re.sub(r"[^a-z0-9' ]", " ", t.lower()).split()


def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev, d[j] = d[j], cur
    return d[len(h)] / max(1, len(r))


def logmel(x, rate, n_fft=1024, hop=256, n_mels=64):
    if len(x) < n_fft:
        x = np.pad(x, (0, n_fft - len(x)))
    frames = np.lib.stride_tricks.sliding_window_view(x, n_fft)[::hop] * np.hanning(n_fft)
    spec = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    mel = lambda f: 2595 * np.log10(1 + f / 700)  # noqa: E731
    edges = 700 * (10 ** (np.linspace(mel(0), mel(rate / 2), n_mels + 2) / 2595) - 1)
    bins = np.floor((n_fft + 1) * edges / rate).astype(int)
    fb = np.zeros((n_mels, spec.shape[1]))
    for m in range(1, n_mels + 1):
        a, b, c = bins[m - 1], bins[m], bins[m + 1]
        for k in range(a, b):
            fb[m - 1, k] = (k - a) / max(1, b - a)
        for k in range(b, c):
            fb[m - 1, k] = (c - k) / max(1, c - b)
    return np.log10(spec @ fb.T + 1e-8)


def mel_distance(a, b, rate):
    """Mean absolute log-mel difference (dB/10) over the shorter of the two (same seed: same length within a frame)."""
    A, B = logmel(a, rate), logmel(b, rate)
    n = min(len(A), len(B))
    return float(np.mean(np.abs(A[:n] - B[:n])))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=os.path.join(ROOT, "build", "voice-dev", "models", "supertonic"))
    ap.add_argument("--out", default=os.path.join(ROOT, "build", "voice-dev", "tts-samples"))
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--quick", action="store_true", help="threads 4 only, steps 2 and 5")
    ap.add_argument("--no-quality", action="store_true")
    ap.add_argument("--seeds", type=int, default=3, help="noise seeds per sentence in the quality part")
    args = ap.parse_args()

    print(f"CPU: {os.cpu_count()} threads; onnxruntime CPU provider\n")
    base = rss_mb()
    t = time.monotonic()
    eng = Supertonic(args.dir, "F1", 4)
    load_ms = (time.monotonic() - t) * 1000
    loaded = rss_mb()
    t = time.monotonic()
    eng.speak("Okay.", 1.0, 1)
    warm_ms = (time.monotonic() - t) * 1000
    print("| Load (4 sessions) | First tiny synthesis (warm-up) | RSS before | RSS after load | RSS after warm-up |")
    print("|---|---|---|---|---|")
    print(f"| {load_ms:.0f} ms | {warm_ms:.0f} ms | {base:.0f} MB | {loaded:.0f} MB | {rss_mb():.0f} MB |\n")

    threads = [4] if args.quick else [2, 4, 8]
    steps_list = [2, 5] if args.quick else [2, 3, 4, 5]
    print("Synthesis time in ms (median of %d; audio length in brackets), trimmed output as the helper sends it:\n" % args.runs)
    print("| Threads | Steps | " + " | ".join(f"{n} words" for n in CHUNKS) + " |")
    print("|---|---|" + "---|" * len(CHUNKS))
    engines_by_threads = {4: eng}
    for th in threads:
        e = engines_by_threads.get(th) or Supertonic(args.dir, "F1", th)
        e.speak("Okay.", 1.0, 1)
        for st in steps_list:
            cells = []
            for n, text in CHUNKS.items():
                times, dur = [], 0
                for _ in range(args.runs):
                    t = time.monotonic()
                    wav = e.speak(text, 1.0, st)
                    out, _, _ = tts.trim(wav, e.rate, text)
                    times.append((time.monotonic() - t) * 1000)
                    dur = len(out) / e.rate
                cells.append(f"{statistics.median(times):.0f} ({dur:.1f} s)")
            print(f"| {th} | {st} | " + " | ".join(cells) + " |")
        if th != 4:
            del e
    print()

    if args.no_quality:
        return
    from faster_whisper import WhisperModel

    judge = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=8,
                         download_root=os.path.join(ROOT, "build", "voice-dev", "models", "whisper"))
    print("Quality by steps (%d sentences x %d noise seeds, the same seeds for every step count; WAVs in %s):\n" % (len(QUALITY), args.seeds, os.path.relpath(args.out, ROOT)))
    print("| Steps | Whisper small.en word error rate | Clips with any error | log-mel distance to 8 steps (lower = closer) | RMS (dBFS) |")
    print("|---|---|---|---|---|")
    ref = {}
    rows = {}
    for st in [8, 1, 2, 3, 4, 5]:
        errs, dists, rmss = [], [], []
        for i, text, seed in [(i, t, s) for i, t in enumerate(QUALITY) for s in range(args.seeds)]:
            eng.rng = np.random.default_rng(1000 * seed + 7 + i)
            wav = eng.speak(text, 1.0, st)
            out, _, _ = tts.trim(wav, eng.rate, text)
            pcm = tts.to_int16(out)
            write_wav(os.path.join(args.out, f"q{i + 1}-seed{seed}-steps{st}.wav"), pcm, eng.rate)
            if st == 8:
                ref[(i, seed)] = wav
            dists.append(mel_distance(wav, ref[(i, seed)], eng.rate))
            x16 = np.interp(np.arange(0, len(out), eng.rate / 16000), np.arange(len(out)), out).astype(np.float32)
            segs, _ = judge.transcribe(x16, language="en", beam_size=1, without_timestamps=True, condition_on_previous_text=False)
            hyp = " ".join(s.text for s in segs)
            errs.append(wer(text, hyp))
            rmss.append(20 * np.log10(np.sqrt(np.mean(out ** 2)) + 1e-9))
            if errs[-1] > 0:
                print(f"  (steps {st}, sentence {i + 1}, seed {seed}: heard {hyp.strip()!r})", file=sys.stderr)
        rows[st] = (statistics.mean(errs), sum(1 for e in errs if e > 0), len(errs), statistics.mean(dists), statistics.mean(rmss))
    for st in [1, 2, 3, 4, 5, 8]:
        e, bad, n, d, r = rows[st]
        print(f"| {st} | {e * 100:.1f} % | {bad} of {n} | {d:.3f} | {r:.1f} |")

    # Word timings, as the bookmark would use them (one example).
    text = CHUNKS[15]
    eng.rng = np.random.default_rng(3)
    wav = eng.speak(text, 1.0, 5)
    out, a, b = tts.trim(wav, eng.rate, text)
    tm = tts.word_timings(text, a, b, eng.rate)
    print("\nEstimated word timings for the 15-word chunk (ms): " + ", ".join(f"{w['word']} {w['startMs']:.0f}" for w in tm))
    write_wav(os.path.join(args.out, "timings-15.wav"), tts.to_int16(out), eng.rate)


if __name__ == "__main__":
    main()
