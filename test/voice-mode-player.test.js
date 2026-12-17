// Voice mode's player (extension/media/voice-mode/player.js) on a stand-in AudioContext whose clock the test moves:
// gapless schedule times, out-of-order and stale chunks, ducking, stop with the fade and the bookmark (audible time =
// context time minus output latency), playback_finished, the tap events. Then, when Chrome is around, the same player in
// a real AudioContext (headless Chrome), and the helper's voice tests (test/voice-mode/py/test_tts.py) when the dev
// Python is there.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync, spawn } = require("child_process");
const make = require("../extension/media/voice-mode/player");
const { validate, PROTOCOL_VERSION } = require("../extension/lib/voice-mode/protocol");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

// ---------- a stand-in AudioContext ----------
class Param {
  constructor(v) { this.value = v; this.events = []; }
  setValueAtTime(v, t) { this.events.push(["set", v, t]); this.value = v; }
  linearRampToValueAtTime(v, t) { this.events.push(["ramp", v, t]); this.target = v; }
  cancelScheduledValues(t) { this.events.push(["cancel", t]); }
}
class FakeCtx {
  constructor(clock, opts) { this.clock = clock; this.opts = opts; this.outputLatency = clock.latency; this.state = "running"; this.sources = []; this.destination = {}; clock.ctxs.push(this); }
  get currentTime() { return this.clock.t; }
  createGain() { this.gainNode = { gain: new Param(1), connect: () => {} }; return this.gainNode; }
  createBuffer(ch, n, rate) { const data = new Float32Array(n); return { duration: n / rate, sampleRate: rate, length: n, getChannelData: () => data }; }
  createBufferSource() { const s = { buffer: null, connect: (to) => { s.to = to; }, start: (when) => { s.when = when; }, stop: (when) => { s.stopAt = when === undefined ? this.clock.t : when; } }; this.sources.push(s); return s; }
  setSinkId(id) { this.sink = id; return Promise.resolve(); }
}
function rig({ latency = 0, tap = true } = {}) {
  const clock = { t: 0, ms: 1000, latency, ctxs: [], timers: new Map(), id: 0 };
  const sent = [];
  const d = {
    AudioContext: function (opts) { return new FakeCtx(clock, opts); },
    send: (type, fields) => sent.push({ type, ...fields }),
    now: () => clock.ms,
    every: (fn, ms) => { const id = ++clock.id; clock.timers.set(id, { fn, ms, next: clock.ms + ms }); return id; },
    stopEvery: (id) => clock.timers.delete(id),
    tap,
  };
  const p = make(d);
  // Move both clocks forward, running the timers on the way (in 10 ms steps).
  const advance = (ms) => {
    for (let left = ms; left > 1e-9;) {
      const step = Math.min(10, left);
      clock.t += step / 1000; clock.ms += step; left -= step;
      for (const [id, tm] of [...clock.timers]) if (clock.timers.has(id) && clock.ms + 1e-9 >= tm.next) { tm.next += tm.ms; tm.fn(); }
    }
  };
  const ctx = () => clock.ctxs[0];
  return { p, d, sent, clock, advance, ctx, of: (type) => sent.filter((m) => m.type === type) };
}
const pcmOf = (seconds, rate = 16000) => new Int16Array(Math.round(seconds * rate)).fill(1000);
const chunk = (turnId, chunkId, seconds, extra = {}) => ({ turnId, chunkId, pcm: pcmOf(seconds), sampleRate: 16000, text: `c${chunkId}`, ...extra });
// Every message the player sends must pass protocol.js (page → host), with the shell's v/ts added.
const valid = (sent) => { for (const m of sent) { const why = validate("page", { ...m, v: PROTOCOL_VERSION, ts: 1 }); assert.strictEqual(why, "", `${m.type}: ${why}`); } };

(async () => {
  await check("chunks play back to back: each starts exactly where the last ended, one gain node for all", () => {
    const r = rig();
    r.p.enqueue(chunk(1, 0, 0.5));
    r.p.enqueue(chunk(1, 1, 0.25));
    r.advance(100);
    r.p.enqueue(chunk(1, 2, 1.0));   // arrives while 0 is still playing
    const s = r.ctx().sources;
    assert.strictEqual(s.length, 3);
    assert.ok(Math.abs(s[0].when - 0.05) < 1e-9, String(s[0].when));   // a short lead the first time
    assert.ok(Math.abs(s[1].when - (s[0].when + 0.5)) < 1e-9);
    assert.ok(Math.abs(s[2].when - (s[1].when + 0.25)) < 1e-9);
    assert.ok(s.every((x) => x.to === r.ctx().gainNode));
    r.advance(1900);
    assert.strictEqual(r.of("tap").flatMap((m) => m.events).filter((e) => e.kind === "gap").length, 0);
    assert.deepStrictEqual(r.of("playback_started").map((m) => m.chunkId), [0, 1, 2]);
    valid(r.sent);
  });

  await check("the tap shows no gap: each chunk_end is the next chunk_start; a voice that ran dry is a gap with its ms", () => {
    const r = rig();
    r.p.enqueue(chunk(2, 0, 0.3)); r.p.enqueue(chunk(2, 1, 0.3));
    r.advance(700);
    let ev = r.of("tap").flatMap((m) => m.events);
    const starts = ev.filter((e) => e.kind === "chunk_start"), ends = ev.filter((e) => e.kind === "chunk_end");
    assert.deepStrictEqual(starts.map((e) => e.chunkId), [0, 1]);
    assert.ok(Math.abs(ends[0].at - starts[1].at) < 0.2, `${ends[0].at} vs ${starts[1].at}`);
    assert.ok(Math.abs(starts[1].at - starts[0].at - 300) < 0.2);
    r.advance(200);                       // nothing queued: the voice runs dry
    r.p.enqueue(chunk(2, 2, 0.2));
    r.advance(100);
    ev = r.of("tap").flatMap((m) => m.events);
    const gap = ev.find((e) => e.kind === "gap");
    assert.ok(gap && gap.chunkId === 2 && Math.abs(gap.ms - 255) <= 1, JSON.stringify(gap));   // (ended at 0.65 s, restarted at 0.905 s)
  });

  await check("out-of-order chunk ids play in id order; a missing id is waited for, then skipped", () => {
    const r = rig();
    r.p.enqueue(chunk(3, 1, 0.2));
    assert.strictEqual(r.ctx() ? r.ctx().sources.length : 0, 0, "1 waits for 0");
    r.p.enqueue(chunk(3, 0, 0.2));
    assert.deepStrictEqual(r.ctx().sources.map((s) => s.buffer.duration), [0.2, 0.2]);
    assert.ok(r.ctx().sources[1].when > r.ctx().sources[0].when);
    r.p.enqueue(chunk(3, 3, 0.2));        // 2 never comes
    r.advance(1000);
    assert.strictEqual(r.ctx().sources.length, 2);
    r.advance(700);                       // 1.5 s after 3 arrived: 2 is skipped
    assert.strictEqual(r.ctx().sources.length, 3);
    r.p.enqueue(chunk(3, 2, 0.2));        // too late now
    assert.strictEqual(r.ctx().sources.length, 3);
  });

  await check("stale chunks are dropped: an older turn than the newest seen, and a stopped turn", () => {
    const r = rig();
    r.p.enqueue(chunk(5, 0, 0.2));
    assert.strictEqual(r.p.enqueue(chunk(4, 0, 0.2)), false);
    r.p.stop(5, 0, "interrupt");
    assert.strictEqual(r.p.enqueue(chunk(5, 1, 0.2)), false);
    assert.strictEqual(r.p.enqueue(chunk(6, 0, 0.2)), true);
    assert.strictEqual(r.p.enqueue(chunk(6, 0, 0.2)), false, "a repeat");
  });

  await check("endOfTurn: playback_finished once the last chunk has been heard; -1 = at once", () => {
    const r = rig({ latency: 0.05 });
    r.p.enqueue(chunk(7, 0, 0.4)); r.p.enqueue(chunk(7, 1, 0.4));
    r.p.endOfTurn(7, 1);
    r.advance(800);                        // played by the context (0.05 + 0.8) but not heard yet (latency)
    assert.strictEqual(r.of("playback_finished").length, 0);
    r.advance(150);
    assert.deepStrictEqual(r.of("playback_finished").map((m) => m.turnId), [7]);
    r.advance(500);
    assert.strictEqual(r.of("playback_finished").length, 1);
    assert.strictEqual(r.p.playing(), false);
    r.p.endOfTurn(8, -1);
    assert.deepStrictEqual(r.of("playback_finished").map((m) => m.turnId), [7, 8]);
    // end_of_turn before its last chunk arrived: finished only after that chunk played
    r.p.enqueue(chunk(9, 0, 0.2)); r.p.endOfTurn(9, 1);
    r.advance(600);
    assert.strictEqual(r.of("playback_finished").length, 2);
    r.p.enqueue(chunk(9, 1, 0.2));
    r.advance(400);
    assert.deepStrictEqual(r.of("playback_finished").map((m) => m.turnId), [7, 8, 9]);
    valid(r.sent);
  });

  await check("playback_started carries the output latency; playback_mark about every 100 ms", () => {
    const r = rig({ latency: 0.12 });
    r.p.enqueue(chunk(10, 0, 1.0));
    r.advance(1300);
    const st = r.of("playback_started");
    assert.strictEqual(st.length, 1); assert.strictEqual(st[0].outputLatencyMs, 120);
    const marks = r.of("playback_mark");
    assert.ok(marks.length >= 8 && marks.length <= 11, String(marks.length));
    for (let i = 1; i < marks.length; i++) assert.ok(marks[i].playedMs > marks[i - 1].playedMs);
    assert.ok(marks[0].playedMs < 100 && marks[marks.length - 1].playedMs <= 1000);
    valid(r.sent);
  });

  await check("duck/unduck: gain ramps while playing on, `ducked` once scheduled, tap duck/unduck", () => {
    const r = rig();
    r.p.enqueue(chunk(11, 0, 1.0));
    r.advance(200);
    r.p.duck(11, 0.2, 60);
    const g = r.ctx().gainNode.gain;
    const ramp = g.events.filter((e) => e[0] === "ramp").pop();
    assert.ok(ramp[1] === 0.2 && Math.abs(ramp[2] - (r.clock.t + 0.06)) < 1e-9, JSON.stringify(ramp));
    assert.deepStrictEqual(r.of("ducked").map(({ turnId, level, rampMs }) => [turnId, level, rampMs]), [[11, 0.2, 60]]);
    assert.ok(r.ctx().sources.every((s) => s.stopAt === undefined), "still playing");
    r.p.unduck(11, 150);
    const back = g.events.filter((e) => e[0] === "ramp").pop();
    assert.ok(back[1] === 1 && Math.abs(back[2] - (r.clock.t + 0.15)) < 1e-9);
    r.advance(100);
    const kinds = r.of("tap").flatMap((m) => m.events).map((e) => e.kind);
    assert.ok(kinds.includes("duck") && kinds.includes("unduck"));
    valid(r.sent);
  });

  await check("stop: fades out over fadeMs, then stops every source, drops the queue, answers with the bookmark", () => {
    const r = rig({ latency: 0.1 });
    r.p.enqueue(chunk(12, 0, 0.5)); r.p.enqueue(chunk(12, 1, 0.5)); r.p.enqueue(chunk(12, 3, 0.5));   // (3 waits for 2)
    r.advance(800);   // context at 0.8; heard (−0.1 latency) 0.7 → chunk 1 (0.55–1.05) at 150 ms
    r.p.stop(12, 80, "interrupt");
    const g = r.ctx().gainNode.gain, ramp = g.events.filter((e) => e[0] === "ramp").pop();
    assert.ok(ramp[1] === 0 && Math.abs(ramp[2] - (r.clock.t + 0.08)) < 1e-9);
    for (const s of r.ctx().sources) assert.ok(Math.abs(s.stopAt - Math.max(r.clock.t + 0.08, s.when)) < 1e-9);
    assert.strictEqual(r.of("playback_stopped").length, 0, "answers after the fade");
    r.advance(100);
    const st = r.of("playback_stopped");
    assert.strictEqual(st.length, 1);
    assert.deepStrictEqual({ ...st[0], heardUpToMs: Math.round(st[0].heardUpToMs) }, { type: "playback_stopped", turnId: 12, heardUpToChunk: 1, heardUpToMs: 150, reason: "interrupt" });
    r.p.enqueue(chunk(12, 2, 0.5));
    assert.strictEqual(r.ctx().sources.length, 2, "the queue is gone");
    const ev = r.of("tap").flatMap((m) => m.events);
    const fs0 = ev.find((e) => e.kind === "fade_start"), fe = ev.find((e) => e.kind === "fade_end");
    assert.ok(fs0 && fe && fe.at - fs0.at >= 80 && fe.at - fs0.at <= 100, `${fs0 && fs0.at} → ${fe && fe.at}`);
    assert.ok(ev.some((e) => e.kind === "stop"));
    // The gain comes back after the fade, and the next turn starts after it.
    assert.ok(g.events.some((e) => e[0] === "set" && e[1] === 1 && e[2] > ramp[2]));
    r.p.enqueue(chunk(13, 0, 0.3));
    assert.ok(r.ctx().sources[2].when >= ramp[2] + 0.01);
    valid(r.sent);
  });

  await check("the bookmark uses getOutputTimestamp() when the browser has it", () => {
    const r = rig({ latency: 0 });
    r.p.enqueue(chunk(14, 0, 1.0));
    r.advance(500);
    // The speaker is 0.25 s behind the context: what's heard is 0.25 s into the chunk (0.05 + 0.25), measured 10 ms ago.
    r.ctx().getOutputTimestamp = () => ({ contextTime: 0.29, performanceTime: r.clock.ms - 10 });
    const b = r.p.bookmark(14);
    assert.strictEqual(b.chunkId, 0); assert.strictEqual(b.ms, 250);
    r.p.stop(14, 0, "stop");
    assert.deepStrictEqual(r.of("playback_stopped").map((m) => [m.heardUpToChunk, m.heardUpToMs, m.reason]), [[0, 250, "stop"]]);
  });

  await check("stop before anything was heard (or of a turn never seen) still answers, at chunk 0, 0 ms", () => {
    const r = rig();
    r.p.enqueue(chunk(15, 0, 0.5));
    r.p.stop(15, 80, "disable");
    r.advance(100);
    assert.deepStrictEqual(r.of("playback_stopped").map((m) => [m.turnId, m.heardUpToChunk, m.heardUpToMs]), [[15, 0, 0]]);
    r.p.stop(40, 80, "stop");
    assert.deepStrictEqual(r.of("playback_stopped").map((m) => m.turnId), [15, 40]);
    valid(r.sent);
  });

  await check("reset, setSink, playing, and a turn that follows another without a stop", async () => {
    const r = rig();
    assert.strictEqual(r.p.playing(), false);
    r.p.enqueue(chunk(20, 0, 0.5));
    assert.strictEqual(r.p.playing(), true);
    await r.p.setSink("usb-headset");
    assert.strictEqual(r.ctx().sink, "usb-headset");
    r.p.enqueue(chunk(21, 0, 0.5));   // the next turn queues after the old one's audio
    const s = r.ctx().sources;
    assert.ok(Math.abs(s[1].when - (s[0].when + 0.5)) < 1e-9);
    r.p.reset();
    assert.ok(s.every((x) => x.stopAt !== undefined));
    assert.strictEqual(r.p.playing(), false);
    assert.strictEqual(r.p.enqueue(chunk(1, 0, 0.2)), true, "after reset any turn is new");
    // A player made after setSink opens its context on that device.
    const r2 = rig(); await r2.p.setSink("bt"); r2.p.enqueue(chunk(1, 0, 0.1));
    assert.deepStrictEqual(r2.ctx().opts, { sinkId: "bt" });
  });

  await check("no tap without d.tap; samples in other shapes still play", () => {
    const r = rig({ tap: false });
    r.p.enqueue({ ...chunk(30, 0, 0.1), pcm: Array.from(pcmOf(0.1)) });
    r.p.enqueue({ ...chunk(30, 1, 0.1), pcm: pcmOf(0.1).buffer });
    r.advance(400);
    assert.strictEqual(r.of("tap").length, 0);
    assert.deepStrictEqual(r.ctx().sources.map((s) => Math.round(s.buffer.duration * 10) / 10), [0.1, 0.1]);
    assert.strictEqual(r.ctx().sources[0].buffer.getChannelData(0)[5], 1000 / 32768);
  });

  // ---------- a real AudioContext (headless Chrome), when there is one ----------
  const chrome = findChrome();
  if (!chrome) console.log("     (skipping the real AudioContext run: no Chrome/Chromium found; set KURAL_CHROME)");
  else await check(`in a real AudioContext (${path.basename(chrome)}): gapless schedule, stop + bookmark, finished`, async () => {
    const res = await inChrome(chrome);
    assert.ok(res && !res.error, JSON.stringify(res));
    assert.deepStrictEqual(res.started, [0, 1, 2]);
    assert.ok(res.maxGapMs < 1, `gap ${res.maxGapMs} ms`);
    assert.deepStrictEqual(res.finished, [1]);
    assert.strictEqual(res.stopped.turnId, 2);
    assert.ok(res.stopped.heardUpToChunk >= 0 && res.stopped.heardUpToMs >= 0, JSON.stringify(res.stopped));
    assert.ok(res.gaps === 0, `tap gaps: ${res.gaps}`);
    console.log(`     (real: largest gap ${res.maxGapMs.toFixed(3)} ms, context ${res.sampleRate} Hz, outputLatency ${res.outputLatency}, stopped at chunk ${res.stopped.heardUpToChunk} + ${res.stopped.heardUpToMs} ms)`);
  });

  // ---------- the helper's voice (Python), when the dev environment is there ----------
  const { testPython } = require("./voice-mode/python");
  const py = testPython({ need: ["numpy"] });
  if (!py) console.log("     (skipping the helper's voice tests: no Python with numpy; see test/voice-mode/python.js)");
  else await check("the helper's voice: test/voice-mode/py/test_tts.py (the real Supertonic when its files are there)", () => {
    const r = spawnSync(py, [path.join(__dirname, "voice-mode/py/test_tts.py")], { encoding: "utf8", timeout: 180000 });
    if (r.status !== 0) throw new Error(`${r.stdout}\n${r.stderr}`);
    const skipped = /skipped=(\d+)/.exec(r.stderr);
    if (skipped) console.log(`     (${skipped[1]} skipped: ${/skipped '([^']*)'/.exec(r.stderr)?.[1] || "no voice files"})`);
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();

function findChrome() {
  const c = [process.env.KURAL_CHROME, process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/snap/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].filter(Boolean);
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

// Runs the real player in headless Chrome with a real AudioContext (muted; no sound device needed), driven over CDP like
// test/mermaid-page.test.js. → the page's result object.
async function inChrome(chrome) {
  const { Cdp } = require("../extension/lib/browser/cdp");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-vm-player-"));
  const page = path.join(dir, "page.html");
  const script = fs.readFileSync(path.join(__dirname, "../extension/media/voice-mode/player.js"), "utf8");
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script>${script}</script><script>
window.runTest = async () => {
  const sent = [];
  const p = window.KURAL_VM_PLAYER({ AudioContext: window.AudioContext, send: (type, f) => sent.push({ type, ...f }), now: () => performance.now(),
    every: (fn, ms) => setInterval(fn, ms), stopEvery: (id) => clearInterval(id), tap: true });
  const tone = (s, rate) => { const a = new Int16Array(Math.round(s * rate)); for (let i = 0; i < a.length; i++) a[i] = Math.round(Math.sin(i / 8) * 3000); return a; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  p.enqueue({ turnId: 1, chunkId: 0, pcm: tone(0.3, 44100), sampleRate: 44100, text: "a" });
  p.enqueue({ turnId: 1, chunkId: 2, pcm: tone(0.2, 44100), sampleRate: 44100, text: "c" });
  p.enqueue({ turnId: 1, chunkId: 1, pcm: tone(0.25, 16000), sampleRate: 16000, text: "b" });
  p.endOfTurn(1, 2);
  await wait(1300);
  p.enqueue({ turnId: 2, chunkId: 0, pcm: tone(1.0, 44100), sampleRate: 44100, text: "d" });
  await wait(500);
  p.stop(2, 80, "interrupt");
  await wait(300);
  const taps = sent.filter((m) => m.type === "tap").flatMap((m) => m.events);
  const s = taps.filter((e) => e.kind === "chunk_start" && e.turnId === 1), e = taps.filter((x) => x.kind === "chunk_end" && x.turnId === 1);
  let maxGap = 0; for (let i = 1; i < s.length; i++) maxGap = Math.max(maxGap, s[i].at - e[i - 1].at);
  const ctx = p._debug().ctx;
  return { started: sent.filter((m) => m.type === "playback_started" && m.turnId === 1).map((m) => m.chunkId),
    finished: sent.filter((m) => m.type === "playback_finished").map((m) => m.turnId), stopped: sent.find((m) => m.type === "playback_stopped"),
    maxGapMs: maxGap, gaps: taps.filter((x) => x.kind === "gap").length, state: ctx.state, outputLatency: ctx.outputLatency, sampleRate: ctx.sampleRate };
};
</script>`);
  const profile = path.join(dir, "profile");
  const child = spawn(chrome, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const out = child.stdio[3], inp = child.stdio[4];
  let buf = "", onMsg = () => {}, onClose = () => {};
  inp.setEncoding("utf8");
  inp.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\0")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); onMsg(m); } });
  inp.on("close", () => onClose());
  const cdp = new Cdp({ send: (o) => out.write(JSON.stringify(o) + "\0"), onMessage: (f) => { onMsg = f; }, onClose: (f) => { onClose = f; }, close: () => child.kill() });
  try {
    const s = await cdp.attach();
    const js = async (expression) => { const r = await s.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? { error: JSON.stringify(r.exceptionDetails).slice(0, 400) } : r.result.value; };
    await s.send("Page.navigate", { url: `file://${page}` });
    for (let i = 0; i < 50 && !(await js("typeof window.runTest === 'function'")); i++) await new Promise((r) => setTimeout(r, 100));
    return await js("window.runTest()");
  } finally {
    child.kill();
    await new Promise((r) => child.once("exit", r).once("error", r));
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still write while quitting */ }
  }
}
