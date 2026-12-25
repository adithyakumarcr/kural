"""Frames on stdio, the same layout as lib/voice-mode/framing.js:
[u32 LE header length][u32 LE binary length][header: UTF-8 JSON][binary: PCM16 or empty]."""
import json
import struct
import threading

MAX_HEADER = 1 << 20
MAX_BINARY = 64 << 20


class FrameError(Exception):
    pass


def _read_exact(stream, n):
    out = bytearray()
    while len(out) < n:
        chunk = stream.read(n - len(out))
        if not chunk:
            return None
        out += chunk
    return bytes(out)


def read_frame(stream):
    """→ (header dict, binary bytes), or None at the end of the stream. Raises FrameError on garbage."""
    head = _read_exact(stream, 8)
    if head is None:
        return None
    hl, bl = struct.unpack("<II", head)
    if hl > MAX_HEADER or bl > MAX_BINARY:
        raise FrameError(f"frame too big ({hl} + {bl} bytes)")
    h = _read_exact(stream, hl)
    b = _read_exact(stream, bl) if bl else b""
    if h is None or b is None:
        return None
    try:
        header = json.loads(h.decode("utf-8"))
    except ValueError as e:
        raise FrameError(f"frame header isn't JSON: {e}") from e
    if not isinstance(header, dict):
        raise FrameError("frame header isn't an object")
    return header, b


def encode(header, binary=b""):
    h = json.dumps(header, separators=(",", ":")).encode("utf-8")
    return struct.pack("<II", len(h), len(binary)) + h + binary


class Writer:
    """Thread-safe frame writer (several threads answer at once)."""

    def __init__(self, stream):
        self.stream = stream
        self.lock = threading.Lock()

    def send(self, header, binary=b""):
        data = encode(header, binary)
        with self.lock:
            try:
                self.stream.write(data)
                self.stream.flush()
            except (BrokenPipeError, ValueError):
                pass  # Kural went away: the reader sees the end of stdin and the helper exits
