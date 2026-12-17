// Voice mode's contract (extension/lib/voice-mode/interfaces.js): every stand-in in test/voice-mode/fakes.js has its
// interface's methods; the helper's Python message lists match protocol.js; and the real HelperClient drives the real
// Python helper with its stand-in engines (engines: "fake") end to end: speech → vad → turn_end, speak → audio,
// cancel drops a turn, ping, a clean stop, and a crash reported as an unexpected exit. Real parts are added to the
// conformance list as the tracks land them.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { missing, INTERFACES } = require("../extension/lib/voice-mode/interfaces");
const { SPECS } = require("../extension/lib/voice-mode/protocol");
const { HelperClient } = require("../extension/lib/voice-mode/helper-client");
const F = require("./voice-mode/fakes");
const { testPython } = require("./voice-mode/python");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error("timed out"); await sleep(10); } };

// Real parts, once they exist (a track adds its own here when it lands): [interface, () => instance]
const REAL = [];
const tryReal = (iface, file, make) => { const p = path.join(__dirname, "../extension/lib/voice-mode", file); if (fs.existsSync(p)) REAL.push([iface, () => make(require(p))]); };
tryReal("chunker", "chunker.js", (m) => new m.Chunker());
tryReal("barge", "barge.js", (m) => new m.BargePolicy());
tryReal("history", "history.js", (m) => new m.History());
tryReal("talker", "talker.js", (m) => new m.Talker({ claude: () => null }));
tryReal("bridge", "bridge.js", (m) => new m.Bridge({ chat: null, tab: null }));

(async () => {
  await check("every stand-in conforms to its interface", () => {
    const pairs = [["helper", new F.FakeHelper()], ["talker", new F.FakeTalker()], ["bridge", new F.FakeBridge()],
      ["chunker", new F.FakeChunker()], ["barge", new F.FakeBarge()], ["history", new F.FakeHistory()]];
    for (const [name, obj] of pairs) assert.deepStrictEqual(missing(obj, name), [], name);
    assert.deepStrictEqual(Object.keys(INTERFACES).sort(), pairs.map((p) => p[0]).sort());
  });

  await check(`every real part that exists conforms (${REAL.map((r) => r[0]).join(", ") || "none yet"})`, () => {
    for (const [name, make] of REAL) assert.deepStrictEqual(missing(make(), name), [], name);
    assert.deepStrictEqual(missing(new HelperClient({ python: "x" }), "helper"), []);
  });

  await check("the helper's protocol.py lists the same message types as protocol.js", () => {
    const py = fs.readFileSync(path.join(__dirname, "../extension/lib/voice-mode/helper/kural_voice/protocol.py"), "utf8");
    const set = (name) => new Set([...new RegExp(`${name} = \\{([^}]*)\\}`).exec(py)[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]));
    assert.deepStrictEqual([...set("TO_HELPER")].sort(), Object.keys(SPECS.toHelper).sort());
    assert.deepStrictEqual([...set("FROM_HELPER")].sort(), Object.keys(SPECS.fromHelper).sort());
  });

  const py = testPython();
  if (!py) console.log("     (skipping the helper runs: no Python with numpy; see test/voice-mode/python.js)");
  const config = (over = {}) => ({ engines: "fake", turn: { silenceMs: 200 }, fake: { transcripts: ["hello there"], delayMs: 20 }, ...over });
  const loud = () => Int16Array.from({ length: 512 }, (_, i) => Math.round(Math.sin(i / 3) * 8000));
  const quiet = () => new Int16Array(512);

  if (py) await check("the helper with stand-in engines: speech → vad on/off → turn_end with the transcript", async () => {
    const h = new HelperClient({ python: py }), got = [];
    for (const e of ["vad", "partial", "turn_end"]) h.on(e, (p) => got.push([e, p]));
    const ready = await h.start(config());
    assert.deepStrictEqual(ready.models, { vad: "fake-energy", stt: "fake", turn: "fake-silence", tts: "fake-tone" });
    let seq = 0;
    for (let i = 0; i < 15; i++) h.audio(seq++, loud());
    for (let i = 0; i < 10; i++) h.audio(seq++, quiet());
    await until(() => got.some((g) => g[0] === "turn_end"));
    assert.deepStrictEqual(got.filter((g) => g[0] === "vad").map((g) => g[1].speaking), [true, false]);
    const te = got.find((g) => g[0] === "turn_end")[1];
    assert.strictEqual(te.text, "hello there"); assert.strictEqual(te.reason, "silence"); assert.strictEqual(te.utt, 1);
    await h.stop();
  });

  if (py) await check("the helper with stand-in engines: speak → audio with word timings; cancel drops the turn", async () => {
    const h = new HelperClient({ python: py }), audio = [];
    h.on("audio", (a) => audio.push(a));
    await h.start(config());
    h.speak({ turnId: 1, chunkId: 0, text: "one two three", first: true });
    h.speak({ turnId: 2, chunkId: 0, text: "dropped words" });
    h.speak({ turnId: 2, chunkId: 1, text: "also dropped" });
    h.cancel(2);
    h.speak({ turnId: 3, chunkId: 0, text: "kept" });
    await until(() => audio.some((a) => a.turnId === 3));
    assert.deepStrictEqual(audio.map((a) => a.turnId), [1, 3]);
    assert.strictEqual(audio[0].pcm.length, 3 * 1920); assert.strictEqual(audio[0].sampleRate, 16000);
    assert.deepStrictEqual(audio[0].wordTimings.map((w) => w.word), ["one", "two", "three"]);
    assert.ok(await h.ping());
    await h.stop();
    assert.strictEqual(h.alive(), false);
  });

  if (py) await check("a killed helper is reported as an unexpected exit; a stopped one as expected", async () => {
    const h = new HelperClient({ python: py }), exits = [];
    h.on("exit", (e) => exits.push(e));
    await h.start(config());
    h.kill();
    await until(() => exits.length === 1);
    assert.strictEqual(exits[0].expected, false);
    await h.start(config());
    await h.stop();
    await until(() => exits.length === 2);
    assert.strictEqual(exits[1].expected, true);
  });

  if (py) await check("a helper that can't start rejects start() with the reason", async () => {
    const h = new HelperClient({ python: path.join(__dirname, "no-such-python") });
    await assert.rejects(h.start(config()), /stopped while starting/);
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
