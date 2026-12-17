"""Track A, listening: the real Listener (Silero + faster-whisper + Smart Turn) on the voice mode recordings.

Run with the dev environment (scripts/voice-mode/dev-env.sh):
  build/voice-dev/venv/bin/python -m unittest discover -s test/voice-mode/py -p "test_listen*.py"
Skips, saying why, when a model or package is missing. The recordings are fed in real 512-sample frames as fast as the
listener takes them: turn ends are decided in audio time, so the result is the same as at the microphone's pace
(the "sync" listener runs Whisper inline, so the order of events doesn't depend on how fast this computer is).
KURAL_LISTEN_MODEL=tiny.en|base.en|small.en picks the Whisper model (default base.en).
"""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import listen_util as U  # noqa: E402

MODEL = os.environ.get("KURAL_LISTEN_MODEL", "base.en")
WHY = U.missing(MODEL)


def words(text):
    return " ".join(re.findall(r"[a-z']+", (text or "").lower()))


class Shared:
    """One loaded Listener per config (loading takes ~1.5 s), a fresh recorder per recording."""

    cache = {}

    @classmethod
    def get(cls, **over):
        from kural_voice.listener import Listener

        key = repr(sorted((k, sorted(v.items())) for k, v in over.items()))
        if key not in cls.cache:
            cls.cache[key] = Listener(U.config(MODEL, **over), lambda *a, **k: None)
        return cls.cache[key]


def run(name, upto=None, after=None, **over):
    """Feed a recording (optionally only its first `upto` seconds, then call after(listener)) → the recorder."""
    L = Shared.get(**over)
    L.reset()
    L.fast = False
    rec = U.Recorder()
    L.emit = rec
    pcm = U.read(name)
    if upto is not None:
        U.feed(L, rec, pcm[: int(upto * 16000)])
        after(L)
    else:
        U.feed(L, rec, pcm)
    L.drain()
    return rec


@unittest.skipIf(WHY, WHY)
class TestListen(unittest.TestCase):
    def assertOrdered(self, rec):
        """vad on → (partials) → vad off → turn_end, per utterance, never a turn_end before its speech."""
        seen = {}
        for t, f, _a, _w in rec.events:
            if t == "vad":
                seen.setdefault(f["utt"], []).append("on" if f["speaking"] else "off")
            elif t in ("turn_end", "utterance_dropped"):
                self.assertIn(f["utt"], seen, t)
                self.assertEqual(seen[f["utt"]][-1], "off", f"{t} while still speaking")

    def test_question_one_turn(self):
        rec = run("question.wav")
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, rec.types())
        self.assertEqual(words(ends[0]["text"]), "what does the build script do")
        self.assertEqual(ends[0]["reason"], "smart")
        self.assertGreaterEqual(ends[0]["prob"], 0.8)
        self.assertLess(ends[0]["silenceMs"], 600)
        self.assertEqual(rec.of("utterance_dropped"), [])
        self.assertOrdered(rec)

    def test_partials_before_turn_end(self):
        for name in ("question.wav", "refactor.wav"):
            rec = run(name)
            types = rec.types()
            self.assertIn("transcript_partial", types, name)
            self.assertLess(types.index("transcript_partial"), types.index("turn_end"), name)
            on = [a for (t, f, a, _w) in rec.events if t == "vad" and f["speaking"]]
            off = [a for (t, f, a, _w) in rec.events if t == "vad" and not f["speaking"]]
            partial_at = [a for (t, _f, a, _w) in rec.events if t == "transcript_partial"]
            self.assertTrue(on[0] < partial_at[0] < off[0], f"{name}: a partial while still speaking")

    @unittest.expectedFailure
    def test_pause_one_turn_default_thresholds(self):
        """E3 with the defaults. Known gap (docs/voice/PROGRESS.md, Track A; CONTRACT-CHANGES.md): the fixture's pause is
        2.85 s of silence by the VAD (2.59 s → 5.44 s; "2.2 s" of JFK plus 1.0 s inserted), longer than turn.silenceMs
        2400. Smart Turn does call it unfinished (p 0.24), so the turn ends on silence, not early. If this starts
        passing (the fixture or the default changed), drop the expectedFailure."""
        rec = run("pause.wav")
        self.assertEqual(len(rec.of("turn_end")), 1, [f["text"] for f in rec.of("turn_end")])

    def test_pause_waits_for_silence_not_smart(self):
        """With the defaults the pause can't be bridged (above), but it isn't cut short either: Smart Turn says
        "unfinished", so the first turn ends at turn.silenceMs, not at quickMs."""
        rec = run("pause.wav")
        first = rec.of("turn_end")[0]
        self.assertIn("fellow americ", words(first["text"]))
        self.assertEqual(first["reason"], "silence")
        self.assertLess(first["prob"], 0.8)
        self.assertGreaterEqual(first["silenceMs"], 2400)

    def test_pause_one_turn_with_longer_silence(self):
        """The same recording with turn.silenceMs 3000 (longer than its 2.85 s pause): one turn, the whole sentence."""
        rec = run("pause.wav", turn={"silenceMs": 3000})
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, [f["text"] for f in ends])
        w = words(ends[0]["text"])
        self.assertIn("fellow americ", w)  # (tiny.en hears "american")
        self.assertIn("not what your country can do for you", w)
        self.assertIn("for your country", w)
        self.assertEqual(ends[0]["reason"], "smart")
        utts = {f["utt"] for f in rec.of("vad")}
        self.assertEqual(utts, {ends[0]["utt"]}, "speech after the pause continues the same utterance")
        self.assertGreater(sum(1 for f in rec.of("vad") if f["speaking"]), 1, "vad speaking:true again after the pause")
        self.assertOrdered(rec)

    def test_um_one_turn(self):
        rec = run("um.wav")
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, [f["text"] for f in ends])
        self.assertIn("look at the failing test", words(ends[0]["text"]))
        self.assertTrue(words(ends[0]["text"]).startswith("can you"))
        self.assertOrdered(rec)

    def test_typing_is_not_speech(self):
        rec = run("typing.wav")
        self.assertEqual(rec.types(), [], "typing alone: no vad, no transcript, no turn")

    def test_cough_is_not_a_turn(self):
        rec = run("cough.wav")
        self.assertEqual(rec.of("turn_end"), [])
        self.assertEqual(rec.of("transcript_partial"), [])

    def test_mmhmm_is_a_turn(self):
        """Kural, not the listener, decides it's a backchannel: the listener reports it."""
        rec = run("mmhmm.wav")
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, rec.types())
        self.assertIn(words(ends[0]["text"]), ("mm hmm", "mhm", "mm hm", "mmhmm", "hmm"))

    def test_push_to_talk_release_ends_now(self):
        rec = run("question.wav", upto=2.4, after=lambda L: L.end_utterance())
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, rec.types())
        self.assertEqual(ends[0]["reason"], "ptt")
        self.assertEqual(words(ends[0]["text"]), "what does the build script do")
        self.assertOrdered(rec)

    def test_push_to_talk_mid_speech(self):
        rec = run("refactor.wav", upto=2.6, after=lambda L: L.end_utterance())
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1, rec.types())
        self.assertEqual(ends[0]["reason"], "ptt")
        self.assertTrue(words(ends[0]["text"]).startswith("please refactor"), ends[0]["text"])
        self.assertNotIn("tokenizer", words(ends[0]["text"]))
        self.assertOrdered(rec)

    def test_reset_drops_the_utterance(self):
        rec = run("question.wav", upto=1.8, after=lambda L: L.reset())
        self.assertEqual(rec.of("turn_end"), [])
        self.assertEqual(len(rec.of("vad")), 1)

    def test_max_length(self):
        rec = run("refactor.wav", turn={"maxMs": 1500})
        ends = rec.of("turn_end")
        self.assertGreaterEqual(len(ends), 1)
        self.assertEqual(ends[0]["reason"], "max")
        self.assertTrue(words(ends[0]["text"]).startswith("please"), ends[0]["text"])

    def test_faster_partials_while_kural_speaks(self):
        slow = len(run("refactor.wav").of("transcript_partial"))
        L = Shared.get()
        L.reset()
        rec = U.Recorder()
        L.emit = rec
        L.set_speaking(True)
        U.feed(L, rec, U.read("refactor.wav"))
        L.drain()
        L.set_speaking(False)
        fast = len(rec.of("transcript_partial"))
        self.assertGreater(fast, slow, (slow, fast))
        self.assertEqual(len(rec.of("turn_end")), 1, "turn ends still come while Kural talks")

    def test_models(self):
        self.assertEqual(Shared.get().models(), {"vad": "silero-v6", "stt": f"faster-whisper {MODEL}", "turn": "smart-turn-v3.2"})

    def test_threaded_fast_feed(self):
        """Without sync (the helper's real mode): the reader thread only queues, the worker and the STT thread do the
        rest. Fed faster than real time, the question is still one turn with the right words."""
        from kural_voice.listener import Listener

        rec = U.Recorder()
        L = Listener(U.config(MODEL, sync=False), rec)
        try:
            U.feed(L, rec, U.read("question.wav"))
            self.assertTrue(L.drain(60))
            ends = rec.of("turn_end")
            self.assertEqual(len(ends), 1, rec.types())
            self.assertEqual(words(ends[0]["text"]), "what does the build script do")
            self.assertOrdered(rec)
        finally:
            L.close()

    def test_silence_only_without_smart_turn(self):
        """turn.smartTurn false: v1's rule, silence only (the recording has 2.1 s of silence after the words)."""
        rec = run("question.wav", turn={"smartTurn": False, "silenceMs": 1500})
        ends = rec.of("turn_end")
        self.assertEqual(len(ends), 1)
        self.assertEqual(ends[0]["reason"], "silence")
        self.assertGreaterEqual(ends[0]["silenceMs"], 1500)
        self.assertNotIn("prob", ends[0])
        self.assertEqual(Shared.get(turn={"smartTurn": False, "silenceMs": 1500}).models()["turn"], "silence")


class TestRules(unittest.TestCase):
    """The word rules, no models needed."""

    def setUp(self):
        sys.path.insert(0, os.path.join(U.ROOT, "extension", "lib", "voice-mode", "helper"))

    def test_unfinished_text(self):
        from kural_voice.turn import unfinished_text

        for t in ("Can you um", "Can you, um,", "I want to refactor and", "So", "because", "look at the",
                  "Can you um...", "it goes like this -", "and uh."):
            self.assertTrue(unfinished_text(t), t)
        for t in ("What does the build script do?", "Mm-hmm.", "Yes, go ahead.", "", "Ask what you can do for your country."):
            self.assertFalse(unfinished_text(t), t)

    def test_model_dir_layouts(self):
        """stt.modelDir: the model's own folder, Kural's download folder (listen-files.js puts each model in
        faster-whisper-<model>/), or a faster-whisper download_root (development)."""
        import tempfile

        from kural_voice.stt import resolve_model_dir

        with tempfile.TemporaryDirectory() as d:
            own = os.path.join(d, "faster-whisper-base.en")
            os.makedirs(own)
            open(os.path.join(own, "model.bin"), "w").close()
            self.assertEqual(resolve_model_dir(own, "base.en"), own)
            self.assertEqual(resolve_model_dir(d, "base.en"), own)
            snap = os.path.join(d, "cache", "models--Systran--faster-whisper-tiny.en", "snapshots", "abc")
            os.makedirs(snap)
            open(os.path.join(snap, "model.bin"), "w").close()
            self.assertEqual(resolve_model_dir(os.path.join(d, "cache"), "tiny.en"), snap)
            with self.assertRaises(FileNotFoundError):
                resolve_model_dir(d, "small.en")
            with self.assertRaises(FileNotFoundError):
                resolve_model_dir(None, "base.en")

    def test_noise_kind(self):
        try:
            from kural_voice.stt import noise_kind
        except ImportError as e:
            self.skipTest(f"no {e.name}")
        for t in ("", "  ", ".", "[BLANK_AUDIO]", "(music)", "[Music] [Music]", "*coughs*", "♪♪", "..."):
            self.assertEqual(noise_kind(t), "empty", t)
        for t in ("you", "You.", "Thank you.", "thank you", "Thanks for watching!", "Bye."):
            self.assertEqual(noise_kind(t), "noise", t)
        for t in ("Mm-hmm.", "Okay.", "Yes, go ahead.", "Thank you, now run the tests.", "No."):
            self.assertEqual(noise_kind(t), "", t)


@unittest.skipIf(WHY, WHY)
class TestDropRule(unittest.TestCase):
    """What the listener does with an utterance whose words are noise (fed through its turn-end step directly, since the
    recordings Whisper hallucinates on are hard to make on purpose)."""

    def end(self, text, speech_ms, peak):
        L = Shared.get()
        rec = U.Recorder()
        L.emit = rec
        L._end({"utt": 7, "reason": "smart", "silence": 300.0, "speech_ms": speech_ms, "peak": peak, "prob": 0.9}, text, 0.0)
        return rec

    def test_drops(self):
        self.assertEqual(self.end("", 150, 0.2).of("utterance_dropped")[0]["utt"], 7)
        self.assertEqual(len(self.end("[BLANK_AUDIO]", 2000, 0.2).of("utterance_dropped")), 1)
        self.assertEqual(len(self.end("Thank you.", 300, 0.2).of("utterance_dropped")), 1, "short")
        self.assertEqual(len(self.end("you", 1500, 0.005).of("utterance_dropped")), 1, "quiet")

    def test_keeps(self):
        self.assertEqual(len(self.end("Thank you.", 800, 0.2).of("turn_end")), 1, "a real thank you")
        r = self.end("Mm-hmm.", 300, 0.2)
        self.assertEqual(r.of("turn_end")[0]["text"], "Mm-hmm.")
        self.assertEqual(r.of("utterance_dropped"), [])


if __name__ == "__main__":
    unittest.main()
