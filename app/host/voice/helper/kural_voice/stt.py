"""Speech-to-text with faster-whisper (CTranslate2, int8 on the CPU). Never downloads: Kural passes the model's folder.

One pass transcribes the whole utterance so far (Whisper encodes a window of at least 16 s, so a pass costs about the same
whatever the length: base.en ~0.3 s on 8 threads). The listener calls it again and again for partials and once more
for the final text.
"""
import glob
import os
import re
import threading
import time

import numpy as np

LEAST, BEHIND = 700, 250      # hundredths of a second a sentence is shown at least, and of silence behind it
SENTENCE = 2.1                # s of sound, 1 s of it from before the first word: from here on that little is enough

# What Whisper writes for noise, breath or nothing at all. Dropped when the "speech" was short or quiet (a real
# "Thank you." to Kural is louder and longer than the bursts Whisper hallucinates it from).
NOISE_WORDS = {"you", "thank you", "thanks", "thank you very much", "thank you so much", "thanks for watching",
               "thank you for watching", "bye", "bye bye", "oh", "ah", "huh", "the"}
BRACKETED = re.compile(r"^\s*(\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+|\s)+\s*$")


def norm(text):
    """Its words. Digits are words: "Two" often comes as "2"."""
    return re.sub(r"[^a-z0-9' ]+", " ", (text or "").lower()).split()


def noise_kind(text):
    """→ "empty" (nothing, or only punctuation/brackets such as [BLANK_AUDIO], (music), *cough*), "noise" (one of
    NOISE_WORDS: only noise when the speech was short or quiet), or "" (real words)."""
    if not (text or "").strip() or BRACKETED.match(text) or not norm(text):
        return "empty"
    return "noise" if " ".join(norm(text)) in NOISE_WORDS else ""


def resolve_model_dir(model_dir, model="base.en"):
    """The folder holding model.bin. Accepts the folder itself (what Kural passes) or a faster-whisper download_root
    (development: build/voice-dev/models/whisper), where the files sit under models--Systran--…/snapshots/<commit>/."""
    if not model_dir:
        raise FileNotFoundError("stt.modelDir is missing: Kural passes the speech-to-text model's folder")
    if os.path.isfile(os.path.join(model_dir, "model.bin")):
        return model_dir
    for repo in (f"faster-whisper-{model}", f"faster-distil-whisper-{model}"):
        hits = sorted(glob.glob(os.path.join(model_dir, f"models--Systran--{repo}", "snapshots", "*", "model.bin")))
        if hits:
            return os.path.dirname(hits[-1])
        if os.path.isfile(os.path.join(model_dir, repo, "model.bin")):
            return os.path.join(model_dir, repo)
    raise FileNotFoundError(f"no faster-whisper {model} model in {model_dir}")


class Heard(str):
    """What Whisper wrote, and how sure it was of it: the mean log probability of its words (0: certain, below -0.8: guessed)."""

    def __new__(cls, text, sure=0.0):
        self = super().__new__(cls, text)
        self.sure = sure
        return self


class Transcriber:
    def __init__(self, model_dir, model="base.en", threads=None, compute_type="int8", language="en", workers=1):
        from faster_whisper import WhisperModel

        class Short(WhisperModel):
            """Whisper always looks at 30 s, mostly silence behind a sentence. Shown 16 s it is more than twice as fast and hears the
            same (25 of 25 short phrases). A sentence needs only itself and a little silence, which is twice as fast again; a
            word or two shown so little is said again and again. So: `wide` 0 for the least, 1 for 16 s, 2 for all of it."""
            how = threading.local()

            def encode(self, features):
                wide = getattr(self.how, "wide", 1)
                if wide < 2:
                    heard = np.flatnonzero(np.abs(features).max(axis=tuple(range(features.ndim - 1))))
                    end = int(heard[-1]) if len(heard) else 0
                    n = max(1600, end + 400) if wide else max(LEAST, end + BEHIND)
                    features = features[..., : n + n % 2]
                return super().encode(np.ascontiguousarray(features))

        self.model_name = model
        self.dir = resolve_model_dir(model_dir, model)
        self.threads = int(threads or default_threads())
        self.language = language or "en"
        self.workers = max(1, int(workers))
        self.hotwords = None  # names he may say (the open file, its functions): Whisper writes "gas valve" more often than "gas well"
        # (workers: passes that may run at the same time, each on `threads` threads; CTranslate2 keeps one replica each)
        self.model = Short(self.dir, device="cpu", compute_type=compute_type or "int8", cpu_threads=self.threads,
                                  num_workers=self.workers, local_files_only=True)

    def warm(self):
        """The first pass is slower (memory, caches): pay for it at start, on every worker, not on the first sentence."""
        # a soft hiss and hints, so that the whole way is walked once: hints, sound, words
        quiet = np.random.default_rng(1).normal(0, 0.01, RATE_WARM).astype(np.float32)
        self.hotwords = "Open, Next error, Stop"
        runs = [threading.Thread(target=self.transcribe, args=(quiet,)) for _ in range(self.workers)]
        for t in runs:
            t.start()
        for t in runs:
            t.join()
        self.hotwords = None

    def transcribe(self, audio):
        """audio: float32 at 16 kHz → (text, ms). Greedy, no timestamps, no previous text, temperature 0 only (the
        default fallback to higher temperatures can run the decoder several times: a latency spike for little gain on
        short requests)."""
        t = time.monotonic()
        wide = 0 if len(audio) >= SENTENCE * RATE_WARM else 1
        parts = self._parts(audio, wide)
        while wide < 2 and (again_and_again(" ".join(p[0] for p in parts)) or (not wide and twice(" ".join(p[0] for p in parts)))):
            wide += 1
            parts = self._parts(audio, wide)
        return Heard(once(" ".join(p[0] for p in parts).strip()), round(min([p[1] for p in parts], default=0.0), 3)), round((time.monotonic() - t) * 1000, 1)

    def _parts(self, audio, wide=1):
        self.model.how.wide = wide
        # nobody says more than eight words a second: Whisper caught in a loop is stopped soon
        most = int(20 + 12 * len(audio) / RATE_WARM)
        segments, _info = self.model.transcribe(
            np.asarray(audio, dtype=np.float32), language=self.language, beam_size=1, without_timestamps=True,
            condition_on_previous_text=False, temperature=0.0, vad_filter=False, hotwords=self.hotwords, max_new_tokens=most)
        return [(s.text.strip(), s.avg_logprob) for s in segments]


RATE_WARM = 16000


def again_and_again(text):
    """One to three words more than four times in a row, or a whole sentence twice: nobody said that, Whisper got caught."""
    return bool(re.search(r"\b(\w+(?:\W+\w+){0,2}?)(?:\W+\1\b){4}|\b(\w+(?:\W+\w+){4,20}?)\W+\2\b", text.lower()))


def once(text):
    """Still caught after the longest look: what it said again and again is what he said, once ("Open preflow, Open pre…")."""
    m = again_and_again(text) and re.match(r"\W*(\w+(?:\W+\w+){0,5}?)(?:\W+\1\b){4}", text, re.I)
    if m:
        said, more = m.group(1), text[m.end():]
        a, b = norm(said), norm(more)
        cut = all(w == a[i % len(a)] or (i == len(b) - 1 and a[i % len(a)].startswith(w)) for i, w in enumerate(b))
        return said if cut else said + more      # "No, no, no, no, no, stop the tests": what comes after it is his
    m = AGAIN.match(text)      # caught for a moment only: "Open preflow, Open preflow, Open"
    return m.group(1) if m and text[m.end(1):].strip(" ,.!?") and _same(m.group(1), text[m.end(1):]) else text


AGAIN = re.compile(r"\W*(\w+(?:(?:\.|[^\w,.!?]+)\w+){1,5})(?=[,.!?]\s)")


def _same(said, rest):
    """The rest is nothing but the same words, again and again, the last time perhaps not to the end."""
    a, b = norm(said), norm(rest)
    return len(set(a)) > 1 and all(w == a[i % len(a)] for i, w in enumerate(b))


def twice(text):
    """All of it said two times: perhaps he did, perhaps Whisper saw too little. A longer look tells."""
    w = re.findall(r"\w+", text.lower())
    return len(w) > 1 and w[: len(w) // 2] == w[len(w) // 2:]


def default_threads():
    """4..8: Whisper gains little past 8 threads on this kind of CPU, and Kural and the voice need the rest."""
    return max(4, min(8, (os.cpu_count() or 4) // 2))
