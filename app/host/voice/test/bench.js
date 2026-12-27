// The real helper through the real host, with recordings instead of a microphone: how fast, how right. Needs the voice files:
//   KURAL_VOICE_PYTHON=… KURAL_VOICE_MODELS=… node app/host/voice/test/bench.js [file.wav …]
// No sound is played. With --out <folder> what Kural says is written there.
const fs = require("fs"), os = require("os"), path = require("path"), { createHost } = require("../../host");
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), REPO = path.join(__dirname, "..", "..", "..", "..");
/** A mono PCM16 file -> {rate, pcm}. */
function wav(file) { const b = fs.readFileSync(file); let i = 12, rate = 0; while (i < b.length) { const id = b.toString("latin1", i, i + 4), n = b.readUInt32LE(i + 4); if (id === "fmt ") rate = b.readUInt32LE(i + 12); if (id === "data") return { rate, pcm: new Int16Array(b.buffer.slice(b.byteOffset + i + 8, b.byteOffset + i + 8 + (Math.min(n, b.length - i - 8) & ~1))) }; i += 8 + n + (n & 1); } throw new Error(file); }
function save(file, pcm, rate) { const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length * 2, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length * 2, 40); fs.writeFileSync(file, Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)])); }
async function real({ data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-voice-")), areas = ["voice"], voice = {} } = {}) {
  const events = [], logs = [], h = await createHost({ data, areas, log: (t) => logs.push(t), options: { voice } }), t0 = performance.now(); const wire = { on() {}, send(m) { if (m.ev) events.push([m.ev, m.args, performance.now()]); } }; h.connect(wire);
  const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(5)) { const v = f(); if (v) return v; } throw new Error(`waited too long: ${f}\n${logs.slice(-8).join("\n")}`); };
  /** As a page would: a held key, sound in pieces of 100 ms as fast as he talks, then the key goes up. */
  async function hear(pcm, id, more = {}, speed = 1) { let first = 0; const at = events.length; await h.handlers["voice.start"]({ id, ...more }); for (let i = 0, n = 0; i < pcm.length; i += 1600) { h.handlers["voice.sound"]({ id, n: n++, pcm: pcm.slice(i, i + 1600) }); await wait(100 / speed); } const up = performance.now(); h.handlers["voice.end"]({ id }); const r = await until(() => events.slice(at).find((e) => e[0] === "voice.words" && e[1].id === id && e[1].done)), w = events.slice(at).filter((e) => e[0] === "voice.words" && !e[1].done); first = w[0]?.[2]; return { ...r[1], ms: Math.round(r[2] - up), partials: w.length, first: first && Math.round(first - up) }; }
  return { h, events, logs, until, hear, t0, data };
}
module.exports = { wav, save, real, wait };
if (require.main === module) (async () => {
  const x = await real(), l = process.argv.slice(2); const files = l.length ? l : [path.join(REPO, "test/fixtures/voice/jfk.wav"), ...fs.readdirSync(path.join(REPO, "test/fixtures/voice-mode")).filter((f) => f.endsWith(".wav")).map((f) => path.join(REPO, "test/fixtures/voice-mode", f))];
  await x.h.handlers["voice.set"]({ set: { on: true } }); await x.until(() => x.h.ctx.S.voice.state === "ready"); console.log(`helper ready after ${Math.round(performance.now() - x.t0)} ms`);
  for (const f of files) { const { rate, pcm } = wav(f); if (rate !== 16000) continue; const r = await x.hear(pcm, `b-${path.basename(f)}`); console.log(`${path.basename(f).padEnd(34)} ${(pcm.length / 16000).toFixed(1)} s | key up -> text ${r.ms} ms | ${r.partials} partial | ${r.what} | ${r.t.slice(0, 100)}`); }
  for (let i = 0; i < 5; i++) { const at = x.events.length, t = performance.now(); await x.h.handlers["voice.sample"]({ name: ["F1", "M1", "F3", "M4", "F1"][i] }); const e = await x.until(() => x.events.slice(at).find((e) => e[0] === "voice.speak")); console.log(`sample ${i}: first sound after ${Math.round(e[2] - t)} ms, ${(e[1].pcm.length / e[1].rate).toFixed(2)} s`); x.h.handlers["voice.hush"]({}); }
  await x.h.close(); fs.rmSync(x.data, { recursive: true, force: true }); console.log(x.logs.filter((t) => !/ready in/.test(t)).slice(0, 10).join("\n"));
})().catch((e) => { console.error(e); process.exit(1); });
