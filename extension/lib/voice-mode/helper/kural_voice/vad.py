"""Silero VAD v6, streaming: one 512-sample frame (32 ms at 16 kHz) at a time.

faster-whisper's SileroVADModel runs a whole recording in one batch and starts from zero state each call; a live
microphone needs the model's memory (h, c) and the last 64 samples carried from frame to frame, so this is a small
stateful wrapper around the same ONNX file. Input [1, 576] = 64 samples of context + 512 new ones.
"""
import os

import numpy as np

FRAME = 512
CONTEXT = 64


def bundled_path():
    """faster-whisper ships silero_vad_v6.onnx in its package: no download needed."""
    from faster_whisper.utils import get_assets_path

    return os.path.join(get_assets_path(), "silero_vad_v6.onnx")


def session(path, threads=1):
    """An onnxruntime session that doesn't spin: idle spinning threads steal CPU from Whisper (measured: a pass went from
    ~0.3 s to ~0.6 s with Smart Turn's default session alive next to it)."""
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = int(threads)
    opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False
    opts.log_severity_level = 3
    opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
    opts.add_session_config_entry("session.inter_op.allow_spinning", "0")
    return ort.InferenceSession(path, sess_options=opts, providers=["CPUExecutionProvider"])


class SileroVAD:
    def __init__(self, path=None):
        self.path = path or bundled_path()
        if not os.path.isfile(self.path):
            raise FileNotFoundError(f"Silero VAD model not found: {self.path}")
        self.sess = session(self.path, 1)
        self.reset()

    def reset(self):
        self.h = np.zeros((1, 1, 128), dtype=np.float32)
        self.c = np.zeros((1, 1, 128), dtype=np.float32)
        self.context = np.zeros(CONTEXT, dtype=np.float32)

    def prob(self, frame):
        """frame: 512 float32 samples in [-1, 1] → speech probability of that frame."""
        x = np.concatenate([self.context, frame]).reshape(1, CONTEXT + FRAME).astype(np.float32, copy=False)
        out, self.h, self.c = self.sess.run(None, {"input": x, "h": self.h, "c": self.c})
        self.context = frame[-CONTEXT:].copy()
        return float(np.asarray(out).reshape(-1)[0])
