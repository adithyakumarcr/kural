// Voice mode's messages and frames (extension/lib/voice-mode/protocol.js, framing.js): every message kind validates,
// bad ones are refused with a reason (never thrown at a receiver), pcm survives postMessage's shapes, and frames
// round-trip — also through the Python helper's own framing.py when a Python with numpy is around.
const assert = require("assert");
const path = require("path");
const { spawnSync } = require("child_process");
const P = require("../extension/lib/voice-mode/protocol");
const { encode, Decoder, pcmOf } = require("../extension/lib/voice-mode/framing");
const { testPython } = require("./voice-mode/python");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

// A valid sample for every field kind.
const SAMPLE = { s: "x", n: 1.5, i: 3, b: true, o: {}, a: [], pcm: new Int16Array(4) };
const sample = (kind) => kind.startsWith("e:") ? kind.slice(2).split("|")[0] : SAMPLE[kind];
const full = (dir, type) => {
  const m = { type, v: P.PROTOCOL_VERSION, ts: 1 };
  for (const [k, raw] of Object.entries(P.SPECS[dir][type])) m[k] = sample(raw.replace(/\?$/, ""));
  return m;
};

(async () => {
  await check("every message kind in every direction validates with all its fields", () => {
    for (const dir of P.DIRS) for (const type of Object.keys(P.SPECS[dir])) assert.strictEqual(P.validate(dir, full(dir, type)), "", `${dir}/${type}`);
  });

  await check("a missing required field, a wrong kind, an unknown type and a wrong version are refused with a reason", () => {
    const m = full("host", "audio_chunk");
    assert.match(P.validate("host", { ...m, pcm: undefined }), /pcm missing/);
    assert.match(P.validate("host", { ...m, sampleRate: "fast" }), /sampleRate should be n/);
    assert.match(P.validate("host", { ...m, type: "nope" }), /unknown type/);
    assert.match(P.validate("host", { ...m, v: 99 }), /protocol version/);
    assert.match(P.validate("host", { ...m, ts: undefined }), /no ts/);
    assert.match(P.validate("page", null), /not an object/);
    assert.match(P.validate("page", { ...full("page", "control"), action: "explode" }), /action should be/);
  });

  await check("optional fields may be left out; end_of_turn allows lastChunkId -1", () => {
    assert.strictEqual(P.validate("host", { type: "state", v: 1, ts: 0, state: "IDLE", working: false, turnId: 0, mic: false }), "");
    assert.strictEqual(P.validate("host", { type: "end_of_turn", v: 1, ts: 0, turnId: 2, lastChunkId: -1 }), "");
  });

  await check("make() stamps version and time and throws on a bad message (a bug in Kural, not input)", () => {
    const m = P.make("toHelper", "speak", { turnId: 1, chunkId: 0, text: "hi" }, () => 42);
    assert.deepStrictEqual(m, { type: "speak", v: 1, ts: 42, turnId: 1, chunkId: 0, text: "hi" });
    assert.throws(() => P.make("toHelper", "speak", { turnId: -1 }), /bad toHelper message/);
  });

  await check("fromPage turns pcm back into an Int16Array from an ArrayBuffer, a view, an array or an indexed object", () => {
    const base = { type: "audio_frame", v: 1, ts: 0, seq: 1 };
    const src = Int16Array.from([1, -2, 3]);
    for (const pcm of [src, src.buffer.slice(0), new Uint8Array(src.buffer.slice(0)), [1, -2, 3], { 0: 1, 1: -2, 2: 3 }]) {
      const r = P.fromPage({ ...base, pcm });
      assert.ok(r.msg, r.why);
      assert.deepStrictEqual(Array.from(r.msg.pcm), [1, -2, 3]);
    }
    assert.match(P.fromPage({ ...base, pcm: "loud" }).why, /not audio/);
  });

  await check("frames round-trip in pieces of any size, with and without audio", () => {
    const pcm = Int16Array.from({ length: 512 }, (_, i) => i - 256);
    const bytes = Buffer.concat([encode({ type: "a", n: 1 }, pcm), encode({ type: "b", text: "héllo" }), encode({ type: "c" }, new Int16Array(0))]);
    for (const size of [1, 3, 7, 100, bytes.length]) {
      const got = [];
      const d = new Decoder((h, bin) => got.push([h, pcmOf(bin)]));
      for (let i = 0; i < bytes.length; i += size) d.push(bytes.subarray(i, i + size));
      assert.strictEqual(got.length, 3, `size ${size}`);
      assert.deepStrictEqual(got[0][0], { type: "a", n: 1 });
      assert.deepStrictEqual(Array.from(got[0][1]), Array.from(pcm));
      assert.strictEqual(got[1][0].text, "héllo");
      assert.strictEqual(got[2][1].length, 0);
    }
  });

  await check("a header that isn't JSON or a huge length breaks the decoder once (no throw)", () => {
    const errs = [];
    const bad = Buffer.alloc(12); bad.writeUInt32LE(4, 0); bad.writeUInt32LE(0, 4); bad.write("nope", 8);
    const d = new Decoder(() => assert.fail("no frame"), (e) => errs.push(e.message));
    d.push(bad); d.push(encode({ type: "x" }));
    assert.strictEqual(errs.length, 1); assert.match(errs[0], /isn't JSON/);
    const big = Buffer.alloc(8); big.writeUInt32LE(0xffffffff, 0);
    const d2 = new Decoder(() => {}, (e) => errs.push(e.message)); d2.push(big);
    assert.match(errs[1], /too big/);
  });

  await check("frames round-trip through the helper's framing.py (skips without a Python with numpy)", () => {
    const py = testPython({ need: [] });
    if (!py) return console.log("     (skipped: no Python for the voice helper; see test/voice-mode/python.js)");
    const pcm = Int16Array.from([7, -7, 300]);
    const input = Buffer.concat([encode({ type: "a", x: "ü" }, pcm), encode({ type: "b" })]);
    const code = "import sys; from kural_voice import framing\nw=framing.Writer(sys.stdout.buffer)\nwhile True:\n f=framing.read_frame(sys.stdin.buffer)\n if f is None: break\n h,b=f; h['seen']=True; w.send(h,b)";
    const r = spawnSync(py, ["-c", code], { input, env: { ...process.env, PYTHONPATH: path.join(__dirname, "../extension/lib/voice-mode/helper") } });
    assert.strictEqual(r.status, 0, String(r.stderr));
    const got = [];
    new Decoder((h, b) => got.push([h, pcmOf(b)])).push(r.stdout);
    assert.deepStrictEqual(got.map((g) => g[0]), [{ type: "a", x: "ü", seen: true }, { type: "b", seen: true }]);
    assert.deepStrictEqual(Array.from(got[0][1]), [7, -7, 300]);
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
