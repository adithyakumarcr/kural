"""Shared by the listening tests and the benchmark: find the models, read a fixture, feed it to a Listener in real
512-sample frames and collect what it sends."""
import os
import sys
import time
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "extension", "lib", "voice-mode", "helper"))
FIXTURES = os.path.join(ROOT, "test", "fixtures", "voice-mode")
MODELS = os.environ.get("KURAL_VOICE_MODELS") or os.path.join(ROOT, "build", "voice-dev", "models")
WHISPER = os.path.join(MODELS, "whisper")
SMART_TURN = os.path.join(MODELS, "smart-turn", "smart-turn-v3.2-cpu.onnx")


def missing(model="base.en"):
    """→ why the real models can't be used here ("" when they can)."""
    try:
        import faster_whisper  # noqa: F401
        import onnxruntime  # noqa: F401
    except ImportError as e:
        return f"no {e.name} in this Python (scripts/voice-mode/dev-env.sh makes the dev environment)"
    from kural_voice.stt import resolve_model_dir

    try:
        resolve_model_dir(WHISPER, model)
    except FileNotFoundError as e:
        return f"{e} (faster-whisper's WhisperModel('{model}', download_root='{WHISPER}') fetches it)"
    if not os.path.isfile(SMART_TURN):
        return f"no Smart Turn model at {SMART_TURN}"
    return ""


def config(model="base.en", sync=True, **over):
    c = {"stt": {"model": model, "modelDir": WHISPER, "language": "en"},
         "vad": {}, "turn": {"smartTurn": True, "smartTurnPath": SMART_TURN}, "sync": sync}
    for section, values in over.items():
        c.setdefault(section, {}).update(values)
    return c


def read(name):
    w = wave.open(os.path.join(FIXTURES, name))
    assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2, name
    return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2")


class Recorder:
    """emit(type, **fields) that keeps each message with the audio time fed so far and the wall-clock time."""

    def __init__(self):
        self.events = []
        self.fed_ms = 0.0

    def __call__(self, type_, **fields):
        self.events.append((type_, dict(fields), self.fed_ms, time.monotonic()))

    def of(self, type_):
        return [f for (t, f, _a, _w) in self.events if t == type_]

    def types(self):
        return [t for (t, *_rest) in self.events if t != "log"]


def feed(listener, rec, pcm, realtime=False, frame=512):
    """Feed in 512-sample frames: as fast as possible, or paced like a microphone (realtime)."""
    t0 = time.monotonic()
    for i, at in enumerate(range(0, len(pcm) - frame + 1, frame)):
        if realtime:
            wait = t0 + i * frame / 16000.0 - time.monotonic()
            if wait > 0:
                time.sleep(wait)
        rec.fed_ms = (at + frame) * 1000.0 / 16000.0
        listener.feed(i, pcm[at:at + frame])
