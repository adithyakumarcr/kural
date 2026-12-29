"""Is the user done talking? Smart Turn v3.2 on the sound, plus a look at the words.

Smart Turn (pipecat-ai, BSD-2) hears intonation: "finished" vs "mid-sentence". It takes the last 8 s of audio,
normalised to zero mean and unit variance, padded on the right to 128 000 samples, as 80 Whisper log-mel bins x 800
frames, and answers a probability (the sigmoid is inside the model), as in pipecat's inference.py.
The words catch what the sound can miss: a transcript that ends in a filler, a conjunction or a comma isn't finished.
"""
import os
import re

import numpy as np

from .vad import session

RATE = 16000
WINDOW = 8 * RATE  # 128 000 samples

# Last words that mean "more is coming". The brief's list, plus the other spellings Whisper uses for the same sounds and
# the articles (nobody ends a request on "the" or "your").
UNFINISHED_WORDS = {"um", "umm", "uh", "uhm", "er", "erm", "and", "so", "but", "because", "cause", "or", "the", "a", "an", "my", "your", "our", "their", "if", "than", "whether"}


def unfinished_text(text):
    """True when the transcript plainly isn't the end of a thought: ends with a comma, a dash, "..." or one of
    UNFINISHED_WORDS (after dropping the final full stop or question mark Whisper adds anyway)."""
    t = (text or "").strip()
    if not t:
        return False
    if t.endswith((",", "-", "—", "...", "…")):
        return True
    words = re.findall(r"[a-z']+", t.lower())
    return bool(words) and words[-1] in UNFINISHED_WORDS


class SmartTurn:
    def __init__(self, path, threads=2):
        if not path or not os.path.isfile(path):
            raise FileNotFoundError(f"Smart Turn model not found: {path}")
        from faster_whisper.feature_extractor import FeatureExtractor

        self.path = path
        self.sess = session(path, threads)
        self.features = FeatureExtractor(feature_size=80, chunk_length=8)

    def prob(self, audio):
        """audio: float32 samples at 16 kHz (the utterance so far) → probability that the turn is finished."""
        a = np.asarray(audio, dtype=np.float32)[-WINDOW:]
        if len(a) == 0:
            return 0.0
        a = (a - a.mean()) / np.sqrt(a.var() + 1e-7)
        a = np.pad(a, (0, WINDOW - len(a)))
        f = self.features(a, padding=0)[:, :800].astype(np.float32)[None]
        out = self.sess.run(None, {"input_features": f})[0]
        return float(np.asarray(out).reshape(-1)[0])
