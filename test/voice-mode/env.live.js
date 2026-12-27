// Voice mode's first-time setup for real (extension/lib/voice-mode/env.js): into a throwaway folder it downloads the
// pinned uv, installs its own Python and the helper's hashed packages, downloads the listening models (and the voice,
// unless a folder with Listen's files is given), then starts the real helper on exactly that and checks it hears
// test/fixtures/voice-mode/question.wav. Needs the network; takes a few minutes. Not part of npm test.
//   node test/voice-mode/env.live.js [<folder with Listen's voice files>]
const fs = require("fs");
const os = require("os");
const path = require("path");
const { VoiceEnv } = require("../../extension/lib/voice-mode/env");
const { HelperClient } = require("../../extension/lib/voice-mode/helper-client");

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-voice-env-"));
  const listenDir = process.argv[2] || path.join(dir, "listen");
  const env = new VoiceEnv({ dir: path.join(dir, "voice-mode"), listenDir, env: { ...process.env, KURAL_VOICE_PYTHON: "" } });
  const t0 = Date.now();
  console.log("status before:", JSON.stringify(await env.status("base.en")));
  let last = "";
  await env.install("base.en", { onProgress: (p) => { const s = `${p.phase} ${p.pct}% ${p.what || ""}`; if (s !== last) { last = s; console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`); } } });
  const st = await env.status("base.en");
  console.log(`installed in ${((Date.now() - t0) / 1000).toFixed(0)} s; status after:`, JSON.stringify(st));
  if (!st.ready) throw new Error("not ready after install");
  const du = (p) => { let n = 0; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); if (f.isDirectory()) walk(q); else if (f.isFile()) n += fs.statSync(q).size; } }; if (fs.existsSync(p)) walk(p); return Math.round(n / 1048576); };
  console.log(`disk: voice-mode folder ${du(path.join(dir, "voice-mode"))} MB, voice ${du(listenDir)} MB`);
  const p = env.paths("base.en");
  const h = new HelperClient({ python: p.python, log: (l) => /error|Traceback/i.test(l) && console.log(l) });
  const got = [];
  h.on("turn_end", (e) => got.push(e));
  const ready = await h.start({ engines: "real", stt: { model: "base.en", modelDir: p.whisper, threads: 4 }, turn: { smartTurnPath: p.smartTurn },
    tts: { engine: "supertonic", dir: p.supertonic, threads: 4 } });
  console.log("helper ready:", JSON.stringify(ready.models));
  const b = fs.readFileSync(path.join(__dirname, "../fixtures/voice-mode/question.wav"));
  const pcm = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length));
  for (let i = 0; i < pcm.length; i += 512) { const f = new Int16Array(512); f.set(pcm.subarray(i, i + 512)); h.audio(i / 512, f); await new Promise((r) => setTimeout(r, 32)); }
  for (let i = 0; i < 40 && !got.length; i++) { h.audio(9999 + i, new Int16Array(512)); await new Promise((r) => setTimeout(r, 32)); }
  const audio = await new Promise((resolve) => { h.once("audio", resolve); h.speak({ turnId: 1, chunkId: 0, text: "Setup works.", first: true }); });
  await h.stop();
  console.log("heard:", JSON.stringify(got.map((g) => g.text)), "| voice:", audio.pcm.length, "samples at", audio.sampleRate);
  if (!got.length || !/build script/i.test(got[0].text)) throw new Error("the installed helper didn't hear the question");
  console.log(`PASS (left in ${dir}; delete it when done)`);
})().catch((e) => { console.error("FAIL", e.stack || e); process.exit(1); });
