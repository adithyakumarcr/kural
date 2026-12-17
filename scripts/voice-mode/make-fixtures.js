// Makes the voice mode test recordings (test/fixtures/voice-mode/*.wav, 16 kHz mono 16-bit) from text with Listen's
// voice (Supertonic 3, lib/listen/engines/supertonic.js), plus a synthetic cough and keyboard clicks. Run once; the WAVs
// are checked in, so tests never need the voice.
//   ELECTRON_RUN_AS_NODE=1 /usr/share/kural/kural scripts/voice-mode/make-fixtures.js <supertonic folder> [name.wav …]
// (Names: make only those, leaving the others as they are; the voice is a little different every run.)
// (The folder holds Listen's downloaded files: lib/listen/assets.js names them.)
const fs = require("fs");
const path = require("path");
const { load } = require("../../extension/lib/listen/engines/supertonic");

const dir = process.argv[2];
const OUT = path.join(__dirname, "../../test/fixtures/voice-mode");
const RATE = 16000;
const names = { ort: "ort-node.js", binding: "onnxruntime_binding.node", lib: "libonnxruntime.so.1", dp: "duration_predictor.onnx",
  te: "text_encoder.onnx", ve: "vector_estimator.onnx", voc: "vocoder.onnx", cfg: "tts.json", indexer: "unicode_indexer.json", voice: "F1.json" };
const paths = Object.fromEntries(Object.entries(names).map(([k, f]) => [k, path.join(dir, f)]));

// 44.1 kHz Int16 → 16 kHz Float32 (linear interpolation after a 3-tap average: speech has little above 8 kHz)
function down(pcm, from) {
  const f = Float32Array.from(pcm, (v) => v / 32768);
  const n = Math.floor(f.length * RATE / from), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * from / RATE, j = Math.floor(x), t = x - j;
    const a = (f[j - 1] ?? f[j]) * 0.25 + f[j] * 0.5 + (f[j + 1] ?? f[j]) * 0.25;
    const b = f[j + 1] === undefined ? a : (f[j] * 0.25 + f[j + 1] * 0.5 + (f[j + 2] ?? f[j + 1]) * 0.25);
    out[i] = a + (b - a) * t;
  }
  return out;
}
const silence = (s) => new Float32Array(Math.round(s * RATE));
const join = (parts) => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Float32Array(n); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
// A cough: a 60 ms burst of shaped noise, then 200 ms decaying.
const cough = () => { const n = Math.round(0.26 * RATE), o = new Float32Array(n); let lp = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE, env = t < 0.06 ? t / 0.06 : Math.exp(-(t - 0.06) * 14); lp = lp * 0.6 + rand() * 0.4; o[i] = lp * env * 0.6; } return o; };
// Keyboard typing: a click (2 ms transient + 15 ms ring) every 90-200 ms for `s` seconds.
const typing = (s) => { const o = new Float32Array(Math.round(s * RATE)); let at = 0;
  while (at < o.length) { for (let i = 0; i < 0.017 * RATE && at + i < o.length; i++) { const t = i / RATE; o[at + i] += rand() * (t < 0.002 ? 0.5 : 0.25 * Math.exp(-t * 300)); }
    at += Math.round((0.09 + Math.abs(rand()) * 0.11) * RATE); } return o; };

function readWav(file) {
  const b = fs.readFileSync(file);
  let at = 12;
  while (b.toString("ascii", at, at + 4) !== "data") at += 8 + b.readUInt32LE(at + 4);
  const n = b.readUInt32LE(at + 4) / 2, f = new Float32Array(n);
  for (let i = 0; i < n; i++) f[i] = b.readInt16LE(at + 8 + i * 2) / 32768;
  return f;
}

function wav(file, f) {
  const b = Buffer.alloc(44 + f.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + f.length * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(f.length * 2, 40);
  for (let i = 0; i < f.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(path.join(OUT, file), b);
}

(async () => {
  const v = await load(paths, 4);
  const say = async (t) => down(await v.speak(t, 1), v.rate);
  const S = {
    "question.wav": [silence(0.6), await say("What does the build script do?"), silence(1.6)],
    "um.wav": [silence(0.6), await say("Can you, um,"), silence(0.9), await say("look at the failing test?"), silence(1.6)],
    "mmhmm.wav": [silence(0.3), await say("Mm-hmm."), silence(1.0)],
    "cough.wav": [silence(0.3), cough(), silence(1.0)],
    "typing.wav": [silence(0.4), typing(4), silence(1.0)],
    "interrupt.wav": [silence(0.2), await say("Wait, stop. Tell me about the tests instead."), silence(1.6)],
    "yes.wav": [silence(0.4), await say("Yes, go ahead."), silence(1.4)],
    "no.wav": [silence(0.4), await say("No, don't do that."), silence(1.4)],
    "refactor.wav": [silence(0.6), await say("Please refactor the parse function in the tokenizer."), silence(1.6)],
    "followup.wav": [silence(0.6), await say("While that runs, what is a tokenizer?"), silence(1.6)],
    "delete.wav": [silence(0.6), await say("Please delete the old notes file."), silence(1.6)],
  };
  // A real thinking pause: the voice's sentences always end in a falling, finished tone, so the pause is cut into a real
  // recording (test/fixtures/voice/jfk.wav, public domain): "And so my fellow Americans," then the recording's own pause
  // made 2.2 s long (0.35 s added), then the rest.
  const jfk = readWav(path.join(__dirname, "../../test/fixtures/voice/jfk.wav"));
  S["pause.wav"] = [silence(0.4), jfk.subarray(0, Math.round(2.2 * RATE)), silence(0.35), jfk.subarray(Math.round(2.2 * RATE)), silence(1.4)];
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = {};
  const only = process.argv.slice(3);
  for (const [file, parts] of Object.entries(S)) {
    if (only.length && !only.includes(file)) continue;
    const f = join(parts); wav(file, f); manifest[file] = { seconds: +(f.length / RATE).toFixed(2) }; console.log(file, manifest[file].seconds);
  }
})().catch((e) => { console.error(e); process.exit(1); });
