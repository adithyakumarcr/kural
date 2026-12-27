// Voice mode's microphone capture (extension/media/voice-mode/capture.js). With fake media objects: the constraints (echo
// cancellation on), the audio graph, frames of exactly 512 samples sequenced across odd ScriptProcessor buffer sizes,
// float → PCM16 clipping, resampling 48/44.1 kHz → 16 kHz when the context can't run at 16 kHz (a 1 kHz tone stays
// 1 kHz, a 12 kHz tone is filtered out), close() stops every track, muted() stops frames, the level meter, errors, a
// lost device and a close() while opening. Then, if Chrome is here (KURAL_CHROME or the usual places), the real capture
// once in headless Chrome under the chat page's CSP with Chromium's fake microphone playing question.wav.
const assert = require("assert");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const make = require("../extension/media/voice-mode/capture.js");

const ROOT = path.join(__dirname, "..");
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

// ---- fake media ----
function fakeMedia({ rate = 16000, noRate = false, deny = null, missingDevice = false, devices = null } = {}) {
  const m = { calls: [], ctxs: [], tracks: [], logs: [], devices: devices || [{ kind: "audioinput", deviceId: "mic-1" }], change: null };
  const node = (name) => ({ name, out: [], connect(n) { this.out.push(n); }, disconnect() { this.out = []; this.disconnected = true; } });
  m.getUserMedia = async (c) => {
    m.calls.push(JSON.parse(JSON.stringify(c)));
    if (deny) { const e = new Error("Permission denied by the test"); e.name = deny; throw e; }
    if (missingDevice && c.audio.deviceId) { const e = new Error("no such device"); e.name = "OverconstrainedError"; throw e; }
    const t = { label: c.audio.deviceId ? "USB Mic" : "Default Mic", stopped: 0, listeners: {}, stop() { this.stopped++; },
      getSettings: () => ({ sampleRate: 48000, echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }),
      addEventListener(type, fn) { this.listeners[type] = fn; } };
    m.tracks.push(t);
    return { getTracks: () => [t], getAudioTracks: () => [t] };
  };
  m.AudioContext = class {
    constructor(opts) {
      if (noRate && opts && opts.sampleRate) { const e = new Error("sample rate not supported"); e.name = "NotSupportedError"; throw e; }
      this.opts = opts; this.sampleRate = noRate ? rate : (opts && opts.sampleRate) || rate; this.state = "running";
      this.destination = { name: "destination" }; m.ctxs.push(this);
    }
    createMediaStreamSource(s) { this.source = node("source"); this.source.stream = s; return this.source; }
    createScriptProcessor(size, inCh, outCh) { this.proc = node("proc"); Object.assign(this.proc, { size, inCh, outCh }); return this.proc; }
    createGain() { this.gain = node("gain"); this.gain.gain = { value: 1 }; return this.gain; }
    close() { this.closed = true; return Promise.resolve(); }
    resume() { this.state = "running"; return Promise.resolve(); }
  };
  m.enumerateDevices = async () => m.devices;
  m.onDeviceChange = (fn) => { m.change = fn; return () => { m.change = null; m.unsubscribed = true; }; };
  return m;
}

function setup(over = {}) {
  const media = fakeMedia(over), sent = [];
  const cap = make({ getUserMedia: media.getUserMedia, AudioContext: media.AudioContext, enumerateDevices: media.enumerateDevices,
    onDeviceChange: media.onDeviceChange, send: (type, fields) => sent.push({ type, ...fields }), now: () => 0, log: (s) => media.logs.push(s) });
  const ctx = () => media.ctxs[media.ctxs.length - 1];
  const feed = (block) => ctx().proc.onaudioprocess({ inputBuffer: { getChannelData: () => block } });
  const frames = () => sent.filter((s) => s.type === "audio_frame");
  return { cap, media, sent, ctx, feed, frames };
}
const tick = () => new Promise((r) => setImmediate(r));
const tone = (hz, rate, seconds, amp = 0.5) => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / rate));
const rms = (x, from = 0) => { let s = 0, n = 0; for (let i = from; i < x.length; i++) { s += x[i] * x[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
// The strength of one frequency (Goertzel), as an amplitude.
const at = (x, hz, rate) => { let re = 0, im = 0; for (let i = 0; i < x.length; i++) { re += x[i] * Math.cos(2 * Math.PI * hz * i / rate); im -= x[i] * Math.sin(2 * Math.PI * hz * i / rate); } return 2 * Math.sqrt(re * re + im * im) / x.length; };
const upward = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n; };
// Feeds `x` in blocks of `size`, returns the frames' samples joined back as floats.
const pushAll = (feed, x, size) => { for (let i = 0; i < x.length; i += size) feed(x.subarray(i, i + size)); };
const joined = (frames) => { const out = new Float32Array(frames.length * 512); frames.forEach((f, k) => { for (let i = 0; i < 512; i++) out[k * 512 + i] = f.pcm[i] / 32768; }); return out; };

(async () => {
  await check("open() asks for one channel with echo cancellation, noise suppression and gain control on", async () => {
    const { cap, media } = setup();
    await cap.open({});
    assert.deepStrictEqual(media.calls[0], { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    cap.close();
    await cap.open({ deviceId: "mic-1" });
    assert.deepStrictEqual(media.calls[1].audio.deviceId, { exact: "mic-1" });
    assert.strictEqual(media.calls[1].audio.echoCancellation, true);
  });

  await check("the graph: a 16 kHz context, source → ScriptProcessor (mono) → muted gain → destination; mic_ready", async () => {
    const { cap, ctx, sent } = setup();
    const r = await cap.open({});
    const c = ctx();
    assert.deepStrictEqual(c.opts, { sampleRate: 16000 });
    assert.deepStrictEqual([c.proc.size, c.proc.inCh, c.proc.outCh], [1024, 1, 1]);
    assert.deepStrictEqual(c.source.out, [c.proc]); assert.deepStrictEqual(c.proc.out, [c.gain]); assert.deepStrictEqual(c.gain.out, [c.destination]);
    assert.strictEqual(c.gain.gain.value, 0);
    assert.deepStrictEqual(sent, [{ type: "mic_ready", sampleRate: 48000, device: "Default Mic",
      processing: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 } }]);
    assert.deepStrictEqual(r, { sampleRate: 16000, device: "Default Mic", resampling: false });
    assert.strictEqual(cap.active(), true);
    assert.strictEqual(cap.settings().echoCancellation, true);
  });

  await check("ScriptProcessor buffer sizes: ~40 ms or more, a power of two", () => {
    assert.deepStrictEqual([8000, 16000, 22050, 44100, 48000, 96000].map(make.bufferSizeFor), [512, 1024, 1024, 2048, 2048, 4096]);
  });

  await check("frames are exactly 512 samples, sequenced from 0, continuous across odd buffer sizes", async () => {
    const { cap, feed, frames } = setup();
    await cap.open({});
    const ramp = Float32Array.from({ length: 6000 }, (_, i) => ((i % 997) - 498) / 1000);
    let i = 0;
    for (const size of [1000, 333, 1, 4096, 7, 563]) { feed(ramp.subarray(i, i + size)); i += size; }
    const f = frames();
    assert.strictEqual(f.length, Math.floor(i / 512));
    assert.deepStrictEqual(f.map((x) => x.seq), f.map((_, k) => k));
    for (const x of f) { assert.ok(x.pcm instanceof Int16Array); assert.strictEqual(x.pcm.length, 512); }
    const back = joined(f);
    for (let k = 0; k < back.length; k++) assert.ok(Math.abs(back[k] - ramp[k]) < 1e-4, `sample ${k}`);
  });

  await check("float → PCM16: clipped at ±1, NaN is 0", () => {
    assert.deepStrictEqual(Array.from(make.toInt16(Float32Array.from([1.5, -2, 1, -1, 0.5, -0.5, 0, NaN]))), [32767, -32768, 32767, -32768, 16384, -16384, 0, 0]);
  });

  await check("a context that can't run at 16 kHz: the default rate, resampled on the page (48 kHz: a 1 kHz tone stays 1 kHz)", async () => {
    const { cap, feed, frames, media, ctx } = setup({ noRate: true, rate: 48000 });
    const r = await cap.open({});
    assert.strictEqual(r.resampling, true); assert.strictEqual(ctx().sampleRate, 48000);
    assert.strictEqual(ctx().proc.size, 2048);
    assert.ok(media.logs.some((l) => /resampling on the page/.test(l)));
    pushAll(feed, tone(1000, 48000, 1), 2048);
    const y = joined(frames()).subarray(512);   // (past the filter's start)
    assert.ok(Math.abs(frames().length - 16000 / 512) <= 1, `${frames().length} frames`);
    const crossings = upward(y) * 16000 / y.length;
    assert.ok(Math.abs(crossings - 1000) < 5, `${crossings} Hz`);
    const a = at(y, 1000, 16000);
    assert.ok(a > 0.47 && a < 0.53, `1 kHz amplitude ${a}`);
    for (const hz of [500, 2000, 3000]) assert.ok(at(y, hz, 16000) < 0.005, `${hz} Hz: ${at(y, hz, 16000)}`);
  });

  await check("resampling filters out what 16 kHz can't hold: a 12 kHz tone (would fold to 4 kHz) is gone", async () => {
    const { cap, feed, frames } = setup({ noRate: true, rate: 48000 });
    await cap.open({});
    pushAll(feed, tone(12000, 48000, 1), 1500);
    const y = joined(frames()).subarray(512);
    assert.ok(rms(y) < 0.005, `rms ${rms(y)} (input 0.354)`);
    assert.ok(at(y, 4000, 16000) < 0.002, `4 kHz alias ${at(y, 4000, 16000)}`);
  });

  await check("the resampler at 44.1 kHz and 8 kHz: tones keep their frequency and level, the edge of the band is cut", () => {
    for (const [rate, hz] of [[44100, 1000], [44100, 3000], [8000, 1000], [22050, 6000]]) {
      const r = new make.Resampler(rate);
      const x = tone(hz, rate, 1);
      let out = [];
      for (let i = 0; i < x.length; i += 777) out = out.concat(Array.from(r.push(x.subarray(i, i + 777))));
      const y = Float32Array.from(out).subarray(200);
      assert.ok(Math.abs(out.length - 16000) <= 40, `${rate}: ${out.length} samples`);
      const a = at(y, hz, 16000);
      assert.ok(a > 0.45 && a < 0.55, `${rate} Hz, ${hz} Hz tone: amplitude ${a}`);
    }
    const r = new make.Resampler(44100);
    const y = r.push(tone(9500, 44100, 1)).subarray(200);
    assert.ok(rms(y) < 0.01, `9.5 kHz at 44.1 kHz: rms ${rms(y)}`);
  });

  await check("close() stops every track, closes the context, unhooks the processor; nothing is sent after", async () => {
    const { cap, feed, frames, media, ctx } = setup();
    await cap.open({ deviceId: "mic-1" });
    const c = ctx();
    const handler = c.proc.onaudioprocess;
    feed(new Float32Array(512));
    cap.close();
    assert.strictEqual(media.tracks[0].stopped, 1);
    assert.ok(c.closed && c.source.disconnected && c.proc.disconnected && c.gain.disconnected);
    assert.strictEqual(c.proc.onaudioprocess, null);
    assert.ok(media.unsubscribed, "devicechange listener removed");
    assert.strictEqual(cap.active(), false); assert.strictEqual(cap.level(), 0); assert.strictEqual(cap.settings(), null);
    handler({ inputBuffer: { getChannelData: () => new Float32Array(2048) } });
    assert.strictEqual(frames().length, 1);
    cap.close();   // twice is fine
  });

  await check("a new open() starts again at seq 0 and stops the old tracks", async () => {
    const { cap, feed, frames, media } = setup();
    await cap.open({});
    feed(new Float32Array(1024));
    await cap.open({});
    assert.strictEqual(media.tracks[0].stopped, 1);
    feed(new Float32Array(512));
    assert.deepStrictEqual(frames().map((f) => f.seq), [0, 1, 0]);
  });

  await check("muted(true) stops frames (push-to-talk up) and the level falls; unmuted, seq goes on without a gap", async () => {
    const { cap, feed, frames } = setup();
    await cap.open({});
    const loud = tone(440, 16000, 0.064, 0.5);
    feed(loud);
    assert.strictEqual(frames().length, 2);
    const up = cap.level();
    assert.ok(up > 0.5, `level ${up}`);
    cap.muted(true);
    feed(tone(440, 16000, 0.5, 0.5));
    assert.strictEqual(frames().length, 2);
    assert.strictEqual(cap.level(), 0);
    cap.muted(false);
    feed(loud);
    assert.deepStrictEqual(frames().map((f) => f.seq), [0, 1, 2, 3]);
  });

  await check("open({ptt: true}) starts muted: nothing is sent until muted(false)", async () => {
    const { cap, feed, frames } = setup();
    await cap.open({ ptt: true });
    feed(new Float32Array(2048));
    assert.strictEqual(frames().length, 0);
    cap.muted(false);
    feed(new Float32Array(1024));
    assert.deepStrictEqual(frames().map((f) => f.seq), [0, 1]);
  });

  await check("level(): smoothed RMS between 0 and 1, quick up, slow down", async () => {
    const { cap, feed } = setup();
    await cap.open({});
    assert.strictEqual(cap.level(), 0);
    feed(tone(300, 16000, 0.032, 0.05));
    const l1 = cap.level();
    assert.ok(l1 > 0.05 && l1 < 0.2, String(l1));
    feed(tone(300, 16000, 0.032, 1.0));
    assert.ok(cap.level() > 0.5 && cap.level() <= 1, String(cap.level()));
    const high = cap.level();
    feed(new Float32Array(512));
    assert.ok(cap.level() < high && cap.level() > high * 0.7, `falls slowly: ${high} → ${cap.level()}`);
  });

  await check("a refused microphone: mic_error with the browser's name for it, and open() rejects", async () => {
    for (const name of ["NotAllowedError", "NotFoundError", "NotReadableError"]) {
      const { cap, sent } = setup({ deny: name });
      await assert.rejects(cap.open({}), (e) => e.name === name);
      assert.deepStrictEqual(sent, [{ type: "mic_error", code: name, message: "Permission denied by the test" }]);
      assert.strictEqual(cap.active(), false);
    }
  });

  await check("a chosen microphone that isn't there: the default one, said in the log; mic_ready names it", async () => {
    const { cap, sent, media } = setup({ missingDevice: true });
    await cap.open({ deviceId: "gone" });
    assert.strictEqual(media.calls.length, 2);
    assert.strictEqual(media.calls[1].audio.deviceId, undefined);
    assert.ok(media.logs.some((l) => /gone not found/.test(l)));
    assert.deepStrictEqual(sent, [{ type: "mic_ready", sampleRate: 48000, device: "Default Mic",
      processing: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 } }]);
  });

  await check("devicechange with the chosen microphone gone: mic_error DeviceLost, closed; still there: nothing", async () => {
    const { cap, sent, media } = setup();
    await cap.open({ deviceId: "mic-1" });
    await media.change(); await tick();
    assert.strictEqual(cap.active(), true);
    media.devices = [{ kind: "audioinput", deviceId: "other" }, { kind: "audiooutput", deviceId: "mic-1" }];
    await media.change(); await tick();
    assert.deepStrictEqual(sent.slice(1).map((s) => [s.type, s.code]), [["mic_error", "DeviceLost"]]);
    assert.strictEqual(cap.active(), false);
    assert.strictEqual(media.tracks[0].stopped, 1);
  });

  await check("the track ending (unplugged) is a DeviceLost too, reported once", async () => {
    const { cap, sent, media } = setup();
    await cap.open({});
    media.tracks[0].listeners.ended();
    media.tracks[0].listeners.ended();
    assert.deepStrictEqual(sent.filter((s) => s.type === "mic_error").map((s) => s.code), ["DeviceLost"]);
    assert.strictEqual(cap.active(), false);
  });

  await check("close() while the microphone is still opening: its tracks stop when they arrive, nothing is sent", async () => {
    const { cap, sent, media } = setup();
    const p = cap.open({});
    cap.close();
    assert.deepStrictEqual(await p, { cancelled: true });
    assert.strictEqual(media.tracks[0].stopped, 1);
    assert.deepStrictEqual(sent, []);
    assert.strictEqual(cap.active(), false);
  });

  await chromeCheck();
  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  console.log("voice-mode-capture: ALL PASS");
})();

// ---- the real thing, in headless Chrome ----
const CHROME = [process.env.KURAL_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome",
  "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && fs.existsSync(p));

function pipe(child) {
  const out = child.stdio[3], inp = child.stdio[4];
  let buf = "", onMsg = () => {}, onClose = () => {};
  inp.setEncoding("utf8");
  inp.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\0")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); onMsg(m); } });
  inp.on("close", () => onClose());
  return { send: (o) => out.write(JSON.stringify(o) + "\0"), onMessage: (f) => { onMsg = f; }, onClose: (f) => { onClose = f; }, close: () => child.kill() };
}

async function chromeCheck() {
  if (!CHROME) { console.log("skip: no Chrome here (set KURAL_CHROME) for the real capture"); return; }
  if (process.platform === "darwin" && process.env.CI) { console.log("skip: GitHub's Macs give Chrome no steady sound, so the frames' timing says nothing"); return; }
  const { Cdp } = require("../extension/lib/browser/cdp");
  const chatHost = fs.readFileSync(path.join(ROOT, "extension", "lib", "chat", "index.js"), "utf8");
  const wav = path.join(ROOT, "test", "fixtures", "voice-mode", "question.wav");
  const nonce = "kuralVoiceNonce1";
  const server = http.createServer((req, res) => {
    const origin = `http://127.0.0.1:${server.address().port}`;
    if (req.url === "/capture.js") { res.setHeader("Content-Type", "text/javascript"); return res.end(fs.readFileSync(path.join(ROOT, "extension", "media", "voice-mode", "capture.js"))); }
    // The chat page's own CSP (lib/chat/index.js), with this server as the webview's source.
    const csp = /content="(default-src 'none'; style-src \$\{webview\.cspSource\};[^"]*)"/.exec(chatHost)[1]
      .replace(/\$\{webview\.cspSource\}/g, origin).replace(/\$\{nonce\}/g, nonce);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"></head><body>
<script nonce="${nonce}" src="/capture.js"></script>
<script nonce="${nonce}">
  window.got = { frames: [], ready: null, errors: [] };
  window.cap = KURAL_VM_CAPTURE({ getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c), AudioContext: window.AudioContext,
    enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
    onDeviceChange: (fn) => { navigator.mediaDevices.addEventListener("devicechange", fn); return () => navigator.mediaDevices.removeEventListener("devicechange", fn); },
    now: () => performance.now(),
    send: (type, f) => {
      if (type === "audio_frame") { let s = 0; for (const v of f.pcm) s += (v / 32768) ** 2; got.frames.push({ seq: f.seq, n: f.pcm.length, int16: f.pcm instanceof Int16Array, rms: Math.sqrt(s / f.pcm.length), at: performance.now() }); }
      else if (type === "mic_ready") got.ready = f; else got.errors.push({ type, ...f });
    } });
</script></body></html>`);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "kural-chrome-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`,
    "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const cdp = new Cdp(pipe(chrome));
  try {
    const s = await cdp.attach();
    const js = async (expression) => {
      const r = await s.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
      return r.result.value;
    };
    await s.send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
    for (let i = 0; i < 50 && !(await js("!!window.cap")); i++) await new Promise((r) => setTimeout(r, 100));
    await check("Chrome: the real capture with the fake microphone (question.wav) sends 512-sample frames at 16 kHz with real audio, echo cancellation on", async () => {
      const opened = await js("cap.open({}).then((r) => r, (e) => ({ error: e.name + ': ' + e.message }))");
      assert.ok(!opened.error, JSON.stringify(opened));
      await new Promise((r) => setTimeout(r, 3000));
      const r = await js(`(() => { const f = got.frames; const st = cap.settings();
        return { ready: got.ready, errors: got.errors, n: f.length, allLen: f.every((x) => x.n === 512 && x.int16), seqOk: f.every((x, i) => x.seq === i),
          maxRms: Math.max(0, ...f.map((x) => x.rms)), loud: f.filter((x) => x.rms > 0.02).length, span: f.length > 1 ? f[f.length - 1].at - f[0].at : 0,
          settings: st && { echoCancellation: st.echoCancellation, noiseSuppression: st.noiseSuppression, autoGainControl: st.autoGainControl, channelCount: st.channelCount } }; })()`);
      assert.deepStrictEqual(r.errors, []);
      assert.ok(r.ready && typeof r.ready.sampleRate === "number", JSON.stringify(r.ready));
      assert.strictEqual(opened.sampleRate, 16000, `the context runs at ${opened.sampleRate} (resampling: ${opened.resampling})`);
      assert.ok(r.n >= 60, `${r.n} frames in 3 s`);
      assert.ok(r.allLen, "every frame is an Int16Array of 512"); assert.ok(r.seqOk, "seq 0, 1, 2, …");
      // 512 samples at 16 kHz are 32 ms: frames arrive at that rate (the processor delivers them in bursts of 2).
      const msPerFrame = r.span / (r.n - 1);
      assert.ok(msPerFrame > 26 && msPerFrame < 38, `${msPerFrame.toFixed(1)} ms a frame`);
      assert.ok(r.maxRms > 0.05 && r.loud >= 10, `real audio: max rms ${r.maxRms.toFixed(3)}, ${r.loud} loud frames`);
      assert.strictEqual(r.settings.echoCancellation, true, JSON.stringify(r.settings));
      console.log(`     (Chrome: ${r.n} frames in 3 s, ${msPerFrame.toFixed(1)} ms each, max rms ${r.maxRms.toFixed(3)}, settings ${JSON.stringify(r.settings)})`);
      const closed = await js("(() => { const st = cap.settings(); cap.close(); const n = got.frames.length; return new Promise((ok) => setTimeout(() => ok({ more: got.frames.length - n, active: cap.active() }), 300)); })()");
      assert.deepStrictEqual(closed, { more: 0, active: false });
    });
    await check("Chrome: with the context at the device's own rate, the page's resampler gives the same 16 kHz frames", async () => {
      const r = await js(`(async () => {
        const frames = [];
        // An AudioContext that won't take a sample rate (as some systems refuse 16 kHz).
        class NoRate extends AudioContext { constructor(o) { if (o && o.sampleRate) throw new DOMException("no 16 kHz here", "NotSupportedError"); super(); } }
        const c = KURAL_VM_CAPTURE({ getUserMedia: (x) => navigator.mediaDevices.getUserMedia(x), AudioContext: NoRate, now: () => performance.now(),
          send: (type, f) => { if (type === "audio_frame") { let s = 0; for (const v of f.pcm) s += (v / 32768) ** 2; frames.push({ n: f.pcm.length, rms: Math.sqrt(s / f.pcm.length), at: performance.now() }); } } });
        const opened = await c.open({});
        await new Promise((ok) => setTimeout(ok, 2500));
        c.close();
        return { opened, n: frames.length, allLen: frames.every((x) => x.n === 512), span: frames[frames.length - 1].at - frames[0].at, maxRms: Math.max(...frames.map((x) => x.rms)) };
      })()`);
      assert.strictEqual(r.opened.resampling, true, JSON.stringify(r.opened));
      assert.ok(r.n >= 50 && r.allLen, `${r.n} frames`);
      const msPerFrame = r.span / (r.n - 1);
      assert.ok(msPerFrame > 26 && msPerFrame < 38, `${msPerFrame.toFixed(1)} ms a frame`);
      assert.ok(r.maxRms > 0.05, `max rms ${r.maxRms}`);
      console.log(`     (Chrome, resampled from ${r.opened.sampleRate} Hz: ${r.n} frames, ${msPerFrame.toFixed(1)} ms each, max rms ${r.maxRms.toFixed(3)})`);
    });
  } finally {
    chrome.kill();
    server.close();
    await new Promise((r) => chrome.once("exit", r).once("error", r));
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {}
  }
}
