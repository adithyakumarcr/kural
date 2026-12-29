"""The voice's big models with weights of 8 bits instead of 32: made once from the files that were fetched, on this computer.

Nearly all the time of Supertonic goes into 78 multiplications (convolutions over one place, "Conv" with a kernel of 1) with
half a million to a million weights each. ONNX Runtime does them with 32-bit numbers and gains little from more threads.
Two ways to do them with whole numbers (one step for 1.4 s of sound, at 1.2 GHz and a load of 12, on 2 / 4 threads):
- fast, "DynamicQuantizeMatMul": one scale for each column of weights and one for the sound that goes through. 53 / 47 ms, the
  original 98 / 84. It differs from the original by -33 dB, which the next step mostly takes back: for the vector estimator.
  The weights have 7 bits of the 8: processors without VNNI add two products in 16 bits, and more would overflow.
- fine, "MatMulNBits": a scale for each 64 weights and for each moment of the sound. 85 / 65 ms, -40 dB. For the vocoder, whose
  result is what one hears.

There is no package for ONNX files in the helper's Python, and one for this alone would be 15 MB more to fetch: the files are
protocol buffers, and the few parts that matter are read and written here.
"""
import os
import time

import numpy as np

BLOCK, LEAST = 64, 65536      # weights that share a scale; smaller tables stay as they are
FLOAT, BYTE, SIGNED = 1, 2, 3  # ONNX's numbers for the kinds of data
WRONG = 0.1                   # a result further from the original than this (-20 dB): this computer can't do it, the original is used


def _varint(b, i):
    n = s = 0
    while True:
        c = b[i]
        i += 1
        n |= (c & 127) << s
        if c < 128:
            return n, i
        s += 7


def _fields(b):
    """→ (number, value) of each field: a number, or the bytes of it."""
    i = 0
    while i < len(b):
        k, i = _varint(b, i)
        kind = k & 7
        if kind == 0:
            v, i = _varint(b, i)
        elif kind == 2:
            n, i = _varint(b, i)
            v, i = b[i:i + n], i + n
        elif kind in (1, 5):
            n = 8 if kind == 1 else 4
            v, i = b[i:i + n], i + n
        else:
            raise ValueError("not an ONNX file")
        yield k >> 3, v


def _numbers(v):
    """A list of numbers, written one by one or packed."""
    if isinstance(v, int):
        return [v]
    out, i = [], 0
    while i < len(v):
        n, i = _varint(v, i)
        out.append(n)
    return out


def _num(n):
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    out.append(n)
    return bytes(out)


def _put(f, v):
    if isinstance(v, int):
        return _num(f << 3) + _num(v)
    v = v.encode() if isinstance(v, str) else v
    return _num(f << 3 | 2) + _num(len(v)) + bytes(v)


def _table(name, kind, a):
    return b"".join(_put(1, int(d)) for d in a.shape) + _put(2, kind) + _put(8, name) + _put(9, a.tobytes())


def _node(op, i, o, name, attrs=b"", domain=""):
    return b"".join(_put(1, x) for x in i) + b"".join(_put(2, x) for x in o) + _put(3, name) + _put(4, op) + attrs + (_put(7, domain) if domain else b"")


def _int(name, n):
    return _put(5, _put(1, name) + _put(3, n) + _put(20, 2))


_TURN = _put(5, _put(1, "perm") + b"".join(_put(8, x) for x in (0, 2, 1)) + _put(20, 7))
_text = lambda v: bytes(v).decode()  # noqa: E731


def _conv(node, tables):
    """→ (inputs, outputs, the table's number, its shape, its data) when this node is one of those multiplications, else None."""
    i, o, op, group = [], [], "", 1
    for f, v in _fields(node):
        if f == 1:
            i.append(_text(v))
        elif f == 2:
            o.append(_text(v))
        elif f == 4:
            op = _text(v)
        elif f == 5:
            a = list(_fields(v))
            name = _text(next(x for k, x in a if k == 1))
            many = [n for k, x in a if k == 8 for n in _numbers(x)]
            if name == "group":
                group = next((x for k, x in a if k == 3), 0)
            elif (name == "pads" and any(many)) or (name in ("strides", "dilations") and any(n != 1 for n in many)):
                return None
    t = tables.get(i[1]) if op == "Conv" and group == 1 and len(i) > 1 else None
    if not t:
        return None
    k, shape, kind, data = t
    if kind != FLOAT or data is None or len(shape) != 3 or shape[2] != 1 or shape[0] * shape[1] < LEAST or shape[1] % BLOCK:
        return None
    return i, o, k, shape, data


def smaller(src, dst, fine=True):
    """Writes dst. → how many multiplications have become smaller."""
    with open(src, "rb") as f:
        model = list(_fields(memoryview(f.read())))
    graph = list(_fields(next(v for f, v in model if f == 7)))
    tables, uses = {}, {}
    for k, (f, v) in enumerate(graph):
        if f == 5:
            shape, kind, name, data = [], 0, "", None
            for a, x in _fields(v):
                if a == 1:
                    shape += _numbers(x)
                elif a == 2:
                    kind = x
                elif a == 8:
                    name = _text(x)
                elif a == 9:
                    data = x
            tables[name] = (k, shape, kind, data)
        elif f == 1:
            for a, x in _fields(v):
                if a == 1:
                    uses[_text(x)] = uses.get(_text(x), 0) + 1
    out, new, gone, n = [], [], set(), 0
    for k, (f, v) in enumerate(graph):
        c = _conv(v, tables) if f == 1 else None
        if not c:
            out.append((k, f, v))
            continue
        i, o, table, (rows, cols, _one), data = c
        n += 1
        p, more = f"smaller_{n}", list(i[2:])
        ins = [f"{p}_in", f"{p}_w", f"{p}_s"]
        if fine:
            a = np.frombuffer(data, "<f4").reshape(rows, cols // BLOCK, BLOCK)
            scale = np.abs(a).max(2) / 127
            scale[scale == 0] = 1
            q, kind = (np.round(a / scale[..., None]) + 128).clip(0, 255).astype(np.uint8), BYTE
            size = _int("K", cols) + _int("N", rows) + _int("bits", 8) + _int("block_size", BLOCK) + _int("accuracy_level", 4)
            node = _node("MatMulNBits", ins + (["", ""] + more if more else []), [f"{p}_out"], p, size, "com.microsoft")
        else:
            a = np.frombuffer(data, "<f4").reshape(rows, cols).T
            scale = np.abs(a).max(0) / 63
            scale[scale == 0] = 1
            q, kind = np.ascontiguousarray(np.round(a / scale).astype(np.int8)), SIGNED
            node = _node("DynamicQuantizeMatMul", ins + ([""] + more if more else []), [f"{p}_out"], p, b"", "com.microsoft")
        new += [_table(f"{p}_w", kind, q), _table(f"{p}_s", FLOAT, scale.astype("<f4").reshape(-1))]
        if uses[i[1]] == 1:
            gone.add(table)
        out += [(-1, 1, _node("Transpose", [i[0]], [f"{p}_in"], f"{p}_a", _TURN)),
                (-1, 1, node),
                (-1, 1, _node("Transpose", [f"{p}_out"], o, f"{p}_b", _TURN))]
    body = b"".join([_put(f, v) for k, f, v in out if k not in gone] + [_put(5, t) for t in new])
    domains = [_text(x) for f, v in model if f == 8 for a, x in _fields(v) if a == 1]
    part = f"{dst}.part"      # (one that was left behind is written over)
    try:
        with open(part, "wb") as h:
            for f, v in model:
                h.write(_put(7, body) if f == 7 else _put(f, v))
            if "com.microsoft" not in domains:
                h.write(_put(8, _put(1, "com.microsoft") + _put(2, 1)))
        os.replace(part, dst)
    finally:
        if os.path.exists(part):
            os.remove(part)
    return n


def _try(sess, feeds):
    """→ (seconds, what comes out)."""
    l, out = [], None
    for _ in range(4):
        t = time.monotonic()
        out = sess.run(None, feeds)[0]
        l.append(time.monotonic() - t)
    return min(l), out


def quicker(path, load, feeds, fine=True, log=lambda t: None):
    """The model of `path` as this computer runs it best → its session. load(path) → a session; feeds: something to try it with.
    The first time both are tried; which one won stands beside them (a computer without the instructions for 8 bits may be
    faster with the original, and must not come to another result). Nothing can be written there, or it fails: the original."""
    box = os.path.join(os.path.dirname(path), "smaller")
    name = os.path.splitext(os.path.basename(path))[0]
    dst, no = os.path.join(box, f"{name}.onnx"), os.path.join(box, f"{name}.original")
    fresh = lambda f: os.path.isfile(f) and os.path.getmtime(f) >= os.path.getmtime(path)  # noqa: E731
    try:
        if fresh(no):
            return load(path)
        if fresh(dst):
            return load(dst)
        os.makedirs(box, mode=0o700, exist_ok=True)
        smaller(path, dst, fine)
        a, b = load(path), load(dst)
        (was, right), (now, got) = _try(a, feeds), _try(b, feeds)
        off = float(np.sqrt(((got - right) ** 2).mean() / max(1e-12, (right ** 2).mean())))
        log(f"{name}: {was * 1000:.0f} ms, smaller {now * 1000:.0f} ms, {off:.3f} off")
        if now < was * 0.95 and off < WRONG:
            return b
        with open(no, "w", encoding="utf8"):
            pass
        os.remove(dst)
        return a
    except Exception as e:  # noqa: BLE001 (a full disk, a damaged file: the original speaks as well)
        log(f"{name}: the original is used: {e}")
        return load(path)
