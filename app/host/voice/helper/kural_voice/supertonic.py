"""Supertonic 3 (Supertone; weights OpenRAIL-M) on ONNX Runtime for Python: text → 44.1 kHz float audio.

Moved from 1.x, adapted from Supertone's own examples (supertone-oss-archive/supertonic, MIT): characters (no phonemizer) →
duration predictor → text encoder → N denoising steps of the vector estimator → vocoder. A voice is only a small style
file: the big models are the same for all ten, so another voice costs nothing. tts.py turns this into the helper's Speaker.
"""
import json
import os
import re
import unicodedata

import numpy as np

from .smaller import quicker

FILES = {
    "dp": "duration_predictor.onnx",
    "te": "text_encoder.onnx",
    "ve": "vector_estimator.onnx",
    "voc": "vocoder.onnx",
    "cfg": "tts.json",
    "indexer": "unicode_indexer.json",
}
SPEED = 1.05  # Supertone's own pace; `speed` multiplies it
MAX_CHARS = 300  # the model reads at most this much at once; longer text is made in parts, at sentence ends
REPLACE = [
    ("–", "-"), ("‑", "-"), ("—", "-"), ("_", " "), ("“", '"'), ("”", '"'), ("‘", "'"), ("’", "'"), ("´", "'"),
    ("`", "'"), ("[", " "), ("]", " "), ("|", " "), ("/", " "), ("#", " "), ("→", " "), ("←", " "), ("@", " at "),
    ("e.g.,", "for example, "), ("i.e.,", "that is, "),
]
_EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿️‍]")


def prepare(text):
    """What the model reads: Supertone's clean-up, a closing mark, then the language tag ('' for nothing to say)."""
    t = unicodedata.normalize("NFKD", str(text or ""))
    t = _EMOJI.sub("", t)
    for a, b in REPLACE:
        t = t.replace(a, b)
    t = re.sub(r"[♥☆♡©\\]", "", t)
    t = re.sub(r"\s+([,.!?;:'])", r"\1", t)
    t = re.sub(r"\s+", " ", t).strip()
    if not t:
        return ""
    if not re.search(r"[.!?;:,'\")\]}…]$", t):
        t += "."
    return f"<en>{t}</en>"


def parts(text):
    """Text in parts of at most MAX_CHARS, at sentence ends; a sentence longer than that at a comma or a space."""
    out, cur = [], ""
    for s in re.split(r"(?<=[.!?])\s+", str(text)):
        if cur and len(cur) + len(s) + 1 > MAX_CHARS:
            out.append(cur)
            cur = ""
        cur = f"{cur} {s}" if cur else s
        while len(cur) > MAX_CHARS:
            cut = max(cur.rfind(", ", 80, MAX_CHARS) + 1, 0) or max(cur.rfind(" ", 80, MAX_CHARS), 0) or MAX_CHARS
            out.append(cur[:cut])
            cur = cur[cut:].lstrip()
    if cur.strip():
        out.append(cur)
    return out


class Unwanted(Exception):
    """Nobody waits for this any more: whoever is next need not wait for its end."""


class Supertonic:
    def __init__(self, folder, voice="F1", threads=4, seed=None, small=True, log=lambda t: None):
        # (The files first: a missing voice says so even where ONNX Runtime isn't installed yet.)
        self.folder = folder
        missing = [f for f in list(FILES.values()) + [f"{voice}.json"] if not os.path.exists(os.path.join(folder, f))]
        if missing:
            raise FileNotFoundError(f"the voice's files are missing in {folder}: {', '.join(missing)}")
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = max(1, int(threads))
        opts.inter_op_num_threads = 1
        opts.add_session_config_entry("session.intra_op.allow_spinning", "0")  # waiting threads sleep: steadier when other programs run
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        opts.log_severity_level = 3
        load = lambda path: ort.InferenceSession(path, sess_options=opts, providers=["CPUExecutionProvider"])  # noqa: E731
        at = lambda key: os.path.join(folder, FILES[key])  # noqa: E731
        with open(os.path.join(folder, FILES["cfg"]), encoding="utf8") as f:
            cfg = json.load(f)
        with open(os.path.join(folder, FILES["indexer"]), encoding="utf8") as f:
            self.indexer = json.load(f)
        self.styles = {}
        self.use(voice)
        self.rate = int(cfg["ae"]["sample_rate"])
        self.chunk = int(cfg["ae"]["base_chunk_size"]) * int(cfg["ttl"]["chunk_compress_factor"])
        self.dim = int(cfg["ttl"]["latent_dim"]) * int(cfg["ttl"]["chunk_compress_factor"])
        self.rng = np.random.default_rng(seed)
        self.dp, self.te = load(at("dp")), load(at("te"))
        n, ones, some = 20, np.ones((1, 1, 24), dtype=np.float32), np.random.default_rng(0).standard_normal((1, self.dim, 20)).astype(np.float32)
        tries = {"ve": self._step(some, np.zeros((1, self.ttl.shape[2], 24), dtype=np.float32), np.ones((1, 1, n), dtype=np.float32), ones, 0, 4), "voc": {"latent": some}}
        self.ve, self.voc = [quicker(at(k), load, tries[k], k == "voc", log) if small else load(at(k)) for k in ("ve", "voc")]

    def _step(self, latent, emb, lat_mask, mask, step, total):
        return {"noisy_latent": latent, "text_emb": emb, "style_ttl": self.ttl, "latent_mask": lat_mask, "text_mask": mask,
                "current_step": np.array([float(step)], dtype=np.float32), "total_step": np.array([float(total)], dtype=np.float32)}

    def use(self, voice):
        """Another voice from the next sentence on. Each is read once and kept."""
        if voice not in self.styles:
            if not re.fullmatch(r"[A-Za-z0-9]{1,16}", voice):
                raise ValueError("no such voice")
            with open(os.path.join(self.folder, f"{voice}.json"), encoding="utf8") as f:
                style = json.load(f)
            self.styles[voice] = [np.array(style[k]["data"], dtype=np.float32).reshape(style[k]["dims"]) for k in ("style_ttl", "style_dp")]
        self.ttl, self.sdp = self.styles[voice]
        self.voice = voice

    def _ids(self, t):
        """The characters' ids; characters the model doesn't know (-1) are left out rather than read as something else."""
        n = len(self.indexer)
        return [int(self.indexer[ord(c)]) for c in t if ord(c) < n and self.indexer[ord(c)] is not None and self.indexer[ord(c)] >= 0]

    def one(self, text, speed=1.0, steps=5, wanted=lambda: True):
        t = prepare(text)
        if not t:
            return np.zeros(0, dtype=np.float32)
        ids = np.array([self._ids(t)], dtype=np.int64)
        mask = np.ones((1, 1, ids.shape[1]), dtype=np.float32)
        seconds = float(self.dp.run(None, {"text_ids": ids, "style_dp": self.sdp, "text_mask": mask})[0].reshape(-1)[0]) / (SPEED * speed)
        emb = self.te.run(None, {"text_ids": ids, "style_ttl": self.ttl, "text_mask": mask})[0]
        wav_len = max(1, int(seconds * self.rate))
        lat_len = max(1, -(-wav_len // self.chunk))
        latent = self.rng.standard_normal((1, self.dim, lat_len)).astype(np.float32)
        lat_mask = np.ones((1, 1, lat_len), dtype=np.float32)
        for step in range(int(steps)):
            if not wanted():
                raise Unwanted
            latent = self.ve.run(None, self._step(latent, emb, lat_mask, mask, step, steps))[0]
        wav = self.voc.run(None, {"latent": latent})[0].reshape(-1)
        return wav[: min(len(wav), wav_len)].astype(np.float32)

    def speak(self, text, speed=1.0, steps=5, wanted=lambda: True):
        """→ float32 audio at self.rate (parts joined with 0.15 s of silence). wanted(): asked before each step; no: Unwanted."""
        pace = min(2.0, max(0.5, float(speed or 1.0)))
        pieces = [self.one(p, pace, steps, wanted) for p in parts(text)]
        pieces = [p for p in pieces if len(p)]
        if not pieces:
            return np.zeros(0, dtype=np.float32)
        gap = np.zeros(int(self.rate * 0.15), dtype=np.float32)
        out = [pieces[0]]
        for p in pieces[1:]:
            out += [gap, p]
        return np.concatenate(out)
