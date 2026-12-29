"""The helper's half of ../../protocol.js, which is the spec. A test checks that the two lists agree."""
import time

PROTOCOL_VERSION = 2

TO_HELPER = {"hello", "config", "audio", "begin", "hint", "end", "reset", "speak", "openers", "cancel", "ping", "shutdown"}
FROM_HELPER = {"ready", "vad", "stir", "transcript_partial", "turn_end", "utterance_dropped", "listened", "audio", "speak_error", "pong", "log", "error"}

_t0 = time.monotonic()


def now_ms():
    return round((time.monotonic() - _t0) * 1000, 1)


def msg(type_, **fields):
    assert type_ in FROM_HELPER, type_
    return {"type": type_, "v": PROTOCOL_VERSION, "ts": now_ms(), **fields}


def check(header):
    """→ "" when a message from Kural is usable, else why not."""
    if header.get("v") != PROTOCOL_VERSION:
        return f"protocol version {header.get('v')!r}, expected {PROTOCOL_VERSION}"
    if header.get("type") not in TO_HELPER:
        return f"unknown type {header.get('type')!r}"
    return ""
