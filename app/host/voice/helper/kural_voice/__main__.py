"""The helper's main loop: frames in on stdin, frames out on stdout (python -m kural_voice).

The first message is hello {config}; the engines load then, and `ready` answers. Audio goes to the Listener; speak
requests are made one at a time on their own thread, and cancel {turnId} drops that turn's requests (one already being
made ends at its next step). Logs go to stderr; nothing is written to disk.
"""
import os
import queue
import sys
import threading
import time
import traceback

import numpy as np

from . import framing, protocol
from .supertonic import Unwanted

QUIET = 3.0      # seconds without a word before something is made ahead

out = framing.Writer(sys.stdout.buffer)


def emit(type_, binary=b"", **fields):
    out.send(protocol.msg(type_, **fields), binary)


def log(level, text):
    emit("log", level=level, msg=str(text)[:2000])


def make_engines(config):
    kind = (config.get("engines") or "real")
    if kind == "fake":
        from .engines import FakeListener, FakeSpeaker

        return FakeListener(config, lambda t, **f: emit(t, **f)), FakeSpeaker(config)
    listener = speaker = None
    errors = []
    try:
        from .listener import Listener

        listener = Listener(config, lambda t, **f: emit(t, **f))
    except Exception as e:  # noqa: BLE001 (any import or model error is reported, not fatal for the other half)
        errors.append(f"listening: {e}")
        traceback.print_exc(file=sys.stderr)
    try:
        from .tts import Speaker

        speaker = Speaker(config, lambda t: log("info", t))
    except Exception as e:  # noqa: BLE001
        errors.append(f"speaking: {e}")
        traceback.print_exc(file=sys.stderr)
    return listener, speaker, errors


class Voice:
    def __init__(self):
        self.listener = None
        self.speaker = None
        self.jobs = queue.Queue()
        self.cancelled = set()
        self.lock = threading.Lock()
        self.busy = 0.0            # when somebody was last heard, or spoke
        threading.Thread(target=self._speak_loop, name="speak", daemon=True).start()

    def hello(self, config):
        made = make_engines(config)
        self.listener, self.speaker = made[0], made[1]
        errors = made[2] if len(made) > 2 else []
        if errors:
            emit("error", code="engine_failed", message="; ".join(errors), fatal=self.listener is None and self.speaker is None)
        if self.speaker:
            try:
                self.speaker.warm()
            except Exception as e:  # noqa: BLE001
                log("warn", f"voice warm-up failed: {e}")
        models = {}
        for part in (self.listener, self.speaker):
            if part:
                models.update(part.models())
        emit("ready", models=models, threads=os.cpu_count() or 1)

    def speak(self, h):
        with self.lock:
            if h["turnId"] in self.cancelled:
                return
        self.jobs.put(h)

    def cancel(self, turn_id):
        with self.lock:
            self.cancelled.add(turn_id)
            if len(self.cancelled) > 1000:
                self.cancelled = set(sorted(self.cancelled)[-200:])

    def _next(self):
        """The next thing to say. While there is none and nobody talks, the openers are made: a question that comes meanwhile
        waits for one step of one at most, and none is made while it is recognised or answered."""
        while True:
            left = getattr(self.speaker, "todo", None)
            try:
                return self.jobs.get(timeout=0.2) if left else self.jobs.get()
            except queue.Empty:
                pass
            if getattr(self.listener, "open", False):
                self.busy = time.monotonic()
            elif time.monotonic() - self.busy > QUIET:
                try:
                    self.speaker.ahead(lambda: self.jobs.empty() and not getattr(self.listener, "open", False))
                except Unwanted:
                    self.busy = time.monotonic()
                except Exception as e:  # noqa: BLE001 (then they are made when they are said)
                    self.speaker.todo = []
                    log("warn", f"openers: {e}")

    def _gone(self, turn_id):
        with self.lock:
            return turn_id in self.cancelled

    def _speak_loop(self):
        while True:
            h = self._next()
            self.busy = time.monotonic()
            if h is None:
                return
            if h["type"] == "openers":
                if self.speaker:
                    self.speaker.openers([str(t) for t in h["texts"]][:40], h.get("voice"), float(h.get("speed") or 1.0))
                continue
            with self.lock:
                if h["turnId"] in self.cancelled:
                    continue
            if not self.speaker:
                emit("speak_error", turnId=h["turnId"], chunkId=h["chunkId"], message="The voice isn't available.")
                continue
            t = time.monotonic()
            try:
                pcm, rate = self.speaker.synthesize(h.get("text", ""), h.get("voice"), float(h.get("speed") or 1.0), bool(h.get("first")), float(h.get("pause") or 0.0),
                                                      lambda: not self._gone(h["turnId"]))
            except Unwanted:
                continue
            except Exception as e:  # noqa: BLE001
                traceback.print_exc(file=sys.stderr)
                emit("speak_error", turnId=h["turnId"], chunkId=h["chunkId"], message=str(e)[:500])
                continue
            ms = round((time.monotonic() - t) * 1000, 1)
            with self.lock:
                if h["turnId"] in self.cancelled:
                    continue
            pcm = np.ascontiguousarray(pcm, dtype="<i2")
            emit("audio", pcm.tobytes(), turnId=h["turnId"], chunkId=h["chunkId"], sampleRate=float(rate), ms=ms)

    def handle(self, h, binary):
        t = h["type"]
        if t == "hello":
            self.hello(h.get("config") or {})
        elif t == "audio":
            if self.listener:
                self.listener.feed(h.get("seq", 0), np.frombuffer(binary, dtype="<i2"))
        elif t == "speak":
            self.speak(h)
        elif t == "openers":
            self.jobs.put(h)
        elif t == "cancel":
            self.cancel(h.get("turnId"))
        elif t == "begin":
            if self.listener:
                self.listener.begin(bool(h.get("hold")), str(h.get("hotwords") or ""), bool(h.get("two")))
        elif t == "hint":
            if self.listener:
                self.listener.hint(str(h.get("hotwords") or ""))
        elif t == "reset":
            if self.listener:
                self.listener.reset()
        elif t == "end":
            if self.listener:
                self.listener.end(h.get("mark"))
            else:
                emit("listened", mark=h.get("mark"))
        elif t == "config":
            for part in (self.listener, self.speaker):
                if part:
                    part.configure(h.get("config") or {})
        elif t == "ping":
            emit("pong", id=h.get("id", 0))
        elif t == "shutdown":
            return False
        return True

    def close(self):
        self.jobs.put(None)
        for part in (self.listener, self.speaker):
            if part:
                try:
                    part.close()
                except Exception:  # noqa: BLE001
                    pass


def main():
    v = Voice()
    try:
        while True:
            try:
                frame = framing.read_frame(sys.stdin.buffer)
            except framing.FrameError as e:
                emit("error", code="bad_frame", message=str(e), fatal=True)
                return 2
            if frame is None:
                return 0
            header, binary = frame
            why = protocol.check(header)
            if why:
                log("warn", f"dropped a message: {why}")
                continue
            try:
                if not v.handle(header, binary):
                    return 0
            except Exception as e:  # noqa: BLE001 (one bad message never ends the helper)
                traceback.print_exc(file=sys.stderr)
                emit("error", code="handler_failed", message=f"{header.get('type')}: {e}"[:500])
    finally:
        v.close()


if __name__ == "__main__":
    sys.exit(main())
