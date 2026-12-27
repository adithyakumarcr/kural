"""The helper's half of lib/voice-mode/protocol.js (toHelper / fromHelper). Kept small on purpose: the JS file is the
spec; tests check the two lists agree (test/voice-mode-contract.test.js)."""
import time

PROTOCOL_VERSION = 1

TO_HELPER = {"hello", "config", "audio", "mode", "reset", "end_utterance", "speak", "cancel", "ping", "shutdown"}
FROM_HELPER = {"ready", "vad", "transcript_partial", "turn_end", "utterance_dropped", "audio", "speak_error", "pong", "log", "error"}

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
