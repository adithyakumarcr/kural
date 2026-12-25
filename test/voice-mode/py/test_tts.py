"""The helper's voice (kural_voice/tts.py + supertonic.py).

    build/voice-dev/venv/bin/python -m unittest test/voice-mode/py/test_tts.py      (or via test/voice-mode-player.test.js)

The trimming and word timings run anywhere (numpy only). With Supertonic's files (KURAL_VOICE_TTS_DIR, else
build/voice-dev/models/supertonic) and onnxruntime, the real voice too: a chunk, the first-chunk steps, and the helper
process (python -m kural_voice) answering speak with trimmed audio.
"""
import json
import os
import struct
import subprocess
import sys
import time
import unittest

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
HELPER = os.path.join(ROOT, "extension", "lib", "voice-mode", "helper")
sys.path.insert(0, HELPER)

from kural_voice import tts  # noqa: E402

DIR = os.environ.get("KURAL_VOICE_TTS_DIR") or os.path.join(ROOT, "build", "voice-dev", "models", "supertonic")
try:
    import onnxruntime  # noqa: F401

    HAVE_ORT = True
except ImportError:
    HAVE_ORT = False
HAVE_VOICE = HAVE_ORT and os.path.exists(os.path.join(DIR, "vector_estimator.onnx"))
RATE = 44100


def tone(seconds, rate=RATE, amp=0.3):
    t = np.arange(int(seconds * rate)) / rate
    return (np.sin(2 * np.pi * 220 * t) * amp).astype(np.float32)


class Trim(unittest.TestCase):
    def test_ending(self):
        self.assertEqual(tts.ending("Done."), "sentence")
        self.assertEqual(tts.ending('He said "go."'), "sentence")
        self.assertEqual(tts.ending("Is it?"), "sentence")
        self.assertEqual(tts.ending("First,"), "clause")
        self.assertEqual(tts.ending("and then -"), "clause")
        self.assertEqual(tts.ending("no mark"), "none")
        self.assertEqual(tts.ending(""), "none")

    def test_trim_keeps_a_lead_in_the_decay_and_a_tail_that_fits_the_ending(self):
        wav = np.concatenate([np.zeros(int(0.4 * RATE), np.float32), tone(1.0), np.zeros(int(0.5 * RATE), np.float32)])
        for text, tail in (("Done.", tts.TAIL["sentence"]), ("First,", tts.TAIL["clause"]), ("so", tts.TAIL["none"])):
            out, a, b = tts.trim(wav, RATE, text)
            self.assertAlmostEqual(a / RATE, tts.LEAD_IN, delta=0.002)
            self.assertAlmostEqual((b - a) / RATE, 1.0, delta=0.002)
            self.assertAlmostEqual(len(out) / RATE, tts.LEAD_IN + 1.0 + tail, delta=0.003, msg=text)
            self.assertTrue(np.all(out[b + int(tts.DECAY * RATE) + 2:] == 0))
        self.assertGreater(tts.TAIL["sentence"], tts.TAIL["clause"])

    def test_trim_fades_the_cut_edges(self):
        out, a, b = tts.trim(np.concatenate([np.zeros(1000, np.float32), np.full(RATE, 0.5, np.float32)]), RATE, "x")
        self.assertLess(abs(out[0]), 0.01 + 0.5 / int(tts.FADE * RATE))
        self.assertAlmostEqual(float(out[len(out) // 2]), 0.5, places=4)

    def test_silence_is_nothing(self):
        out, a, b = tts.trim(np.zeros(RATE, np.float32), RATE, "Hi.")
        self.assertEqual(len(out), 0)
        self.assertEqual(tts.word_timings("Hi.", a, b, RATE), [])

    def test_word_timings_cover_the_voiced_part_in_order_with_pauses_after_punctuation(self):
        text = "Okay, the tests pass now."
        a, b = int(0.03 * RATE), int(1.83 * RATE)
        tm = tts.word_timings(text, a, b, RATE)
        self.assertEqual([w["word"] for w in tm], text.split())
        self.assertAlmostEqual(tm[0]["startMs"], 30, delta=0.2)
        self.assertLessEqual(tm[-1]["endMs"], 1830 + 0.5)
        for x, y in zip(tm, tm[1:]):
            self.assertLessEqual(x["endMs"], y["startMs"] + 1e-6)
        self.assertGreater(tm[1]["startMs"] - tm[0]["endMs"], tm[2]["startMs"] - tm[1]["endMs"])  # the comma's pause
        self.assertGreater(tm[2]["endMs"] - tm[2]["startMs"], tm[1]["endMs"] - tm[1]["startMs"])  # "tests" > "the"

    def test_int16(self):
        self.assertEqual(tts.to_int16(np.array([0, 1.5, -2.0], np.float32)).tolist(), [0, 32767, -32767])

    def test_config_and_errors(self):
        s = tts.Speaker({"tts": {"dir": "/nonexistent/voice"}})
        self.assertEqual(s.models(), {"tts": "supertonic-3 F1"})
        with self.assertRaises(FileNotFoundError):
            s.synthesize("Hello.")
        with self.assertRaises(ValueError):
            tts.Speaker({"tts": {"engine": "other", "dir": "/x"}}).synthesize("Hello.")

    def test_first_uses_first_steps(self):
        class Eng:
            rate = RATE

            def __init__(self):
                self.calls = []

            def speak(self, text, speed, steps):
                self.calls.append((speed, steps))
                return tone(0.5)

        s = tts.Speaker({"tts": {"dir": "/x", "steps": 5, "firstSteps": 4}})
        s.engine, s.loaded_key = Eng(), ("/x", "F1", 4)
        s.synthesize("One.", 1.0, first=True)
        s.synthesize("Two.", 1.2, first=False)
        self.assertEqual(s.engine.calls, [(1.0, 4), (1.2, 5)])


@unittest.skipUnless(HAVE_VOICE, f"no Supertonic files in {DIR} (or no onnxruntime)")
class RealVoice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = tts.Speaker({"tts": {"dir": DIR, "seed": 1}})
        t = time.monotonic()
        cls.s.warm()
        cls.warm_ms = (time.monotonic() - t) * 1000

    def test_a_chunk(self):
        t = time.monotonic()
        pcm, rate, tm = self.s.synthesize("I've started that job now.", 1.0, first=True)
        ms = (time.monotonic() - t) * 1000
        self.assertEqual(rate, 44100)
        self.assertEqual(pcm.dtype, np.int16)
        self.assertGreater(len(pcm) / rate, 0.6)
        self.assertLess(len(pcm) / rate, 3.0)
        self.assertEqual([w["word"] for w in tm], ["I've", "started", "that", "job", "now."])
        # Trimmed: speech within the first 60 ms, and the end is the sentence's pause (silence), not 0.5 s of it.
        loud = np.flatnonzero(np.abs(pcm) > 400)
        self.assertLess(loud[0] / rate, 0.06)
        self.assertLess((len(pcm) - loud[-1]) / rate, tts.TAIL["sentence"] + 0.01)
        self.assertLess(ms, 3000, f"{ms:.0f} ms for 5 words")
        print(f"\n     (warm-up {self.warm_ms:.0f} ms; 5 words, first chunk: {ms:.0f} ms for {len(pcm) / rate:.2f} s)", file=sys.stderr)

    def test_nothing_to_say(self):
        pcm, rate, tm = self.s.synthesize("   ")
        self.assertEqual(len(pcm), 0)
        self.assertEqual(tm, [])


def frame(header, binary=b""):
    h = json.dumps(header).encode()
    return struct.pack("<II", len(h), len(binary)) + h + binary


def read(stream):
    head = stream.read(8)
    if len(head) < 8:
        return None
    hl, bl = struct.unpack("<II", head)
    h = json.loads(stream.read(hl))
    return h, stream.read(bl) if bl else b""


@unittest.skipUnless(HAVE_VOICE, f"no Supertonic files in {DIR} (or no onnxruntime)")
class Helper(unittest.TestCase):
    def test_the_helper_speaks_with_the_real_voice(self):
        env = dict(os.environ, PYTHONPATH=HELPER)
        p = subprocess.Popen([sys.executable, "-m", "kural_voice"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env)
        try:
            p.stdin.write(frame({"type": "hello", "v": 1, "ts": 0, "config": {"tts": {"dir": DIR, "seed": 2}, "stt": {}, "turn": {}}}))
            p.stdin.flush()
            got = {}
            while "ready" not in got:
                h, _ = read(p.stdout)
                got[h["type"]] = h
            self.assertEqual(got["ready"]["models"].get("tts"), "supertonic-3 F1")
            for i, text in enumerate(["Sure, I can do that.", "It takes a minute."]):
                p.stdin.write(frame({"type": "speak", "v": 1, "ts": 0, "turnId": 7, "chunkId": i, "text": text, "first": i == 0}))
            p.stdin.flush()
            audio = []
            while len(audio) < 2:
                h, b = read(p.stdout)
                if h["type"] == "audio":
                    audio.append((h, np.frombuffer(b, "<i2")))
                self.assertNotEqual(h["type"], "speak_error", h)
            self.assertEqual([a[0]["chunkId"] for a in audio], [0, 1])
            self.assertEqual(audio[0][0]["sampleRate"], 44100)
            self.assertEqual(audio[0][0]["wordTimings"][0]["word"], "Sure,")
            self.assertGreater(len(audio[1][1]), 44100 * 0.5)
            print(f"\n     (helper: {audio[0][0]['ms']:.0f} ms and {audio[1][0]['ms']:.0f} ms for the two chunks)", file=sys.stderr)
            p.stdin.write(frame({"type": "shutdown", "v": 1, "ts": 0}))
            p.stdin.flush()
            self.assertEqual(p.wait(timeout=10), 0)
        finally:
            if p.poll() is None:
                p.kill()
                p.wait()
            p.stdin.close()
            p.stdout.close()


if __name__ == "__main__":
    unittest.main()
