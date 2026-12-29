// The real helper through the real host, with recordings instead of a microphone: how fast, how right. Needs the voice files:
//   KURAL_VOICE_PYTHON=… KURAL_VOICE_MODELS=… node app/host/voice/test/bench.js [file.wav …]
// No sound is played. With --out <folder> what Kural says is written there.
const fs = require("fs"), os = require("os"), path = require("path"), { createHost } = require("../../host");
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), REPO = path.join(__dirname, "..", "..", "..", "..");
/** A mono PCM16 file -> {rate, pcm}. */
function wav(file) { const b = fs.readFileSync(file); let i = 12, rate = 0; while (i < b.length) { const id = b.toString("latin1", i, i + 4), n = b.readUInt32LE(i + 4); if (id === "fmt ") rate = b.readUInt32LE(i + 12); if (id === "data") return { rate, pcm: new Int16Array(b.buffer.slice(b.byteOffset + i + 8, b.byteOffset + i + 8 + (Math.min(n, b.length - i - 8) & ~1))) }; i += 8 + n + (n & 1); } throw new Error(file); }
function save(file, pcm, rate) { const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length * 2, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length * 2, 40); fs.writeFileSync(file, Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)])); }
async function real({ options = {}, data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-voice-")), areas = ["voice"], voice = {} } = {}) {
  const events = [], logs = [], h = await createHost({ data, areas, log: (t) => logs.push(t), options: { voice, ...options } }), t0 = performance.now(); const wire = { on() {}, send(m) { if (m.ev) events.push([m.ev, m.args, performance.now()]); } }; h.connect(wire);
  const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(5)) { const v = f(); if (v) return v; } throw new Error(`waited too long: ${f}\n${logs.slice(-8).join("\n")}`); };
  // As a page would: one conversation, 32 ms at a time as fast as they talk, silence between the sentences, what was "played" is reported
  let id = "", n = 0, q = [], from = 0, sent = 0, timer = null, seen = 0; const PIECE = 512;
  const tick = () => { for (; sent * 32 < performance.now() - from; sent++) { const p = q.shift(), two = new Int16Array(PIECE * 2); if (p) { for (let k = 0; k < p.pcm.length; k++) two[k * 2] = p.pcm[k]; if (p.end) p.end(performance.now()); } h.handlers["voice.sound"]({ id, n: n++, pcm: two }); }
    for (; seen < events.length; seen++) { const [name, a] = events[seen]; if (name === "voice.do" && a.r) h.handlers["voice.done"]({ r: a.r, ok: true, v: a.name === "list" ? [] : {} }); if (name === "voice.speak") setTimeout(() => h.handlers["voice.played"]({ say: a.say, n: a.n }), (a.pcm.length / a.rate) * 1000); } };
  async function open(more = {}) { id = `b-${Math.random()}`; await h.handlers["voice.start"]({ id, ...more }); from = performance.now(); sent = n = 0; q = []; clearInterval(timer); timer = setInterval(tick, 8); return id; }
  async function end() { clearInterval(timer); if (id) await h.handlers["voice.end"]({ id }); id = ""; }
  /** Says it. -> {t, what, say, stop: when his last sound went out, ms: his last sound -> the words are final, sound: his last sound -> Kural's first (with voice: true, or so many ms at most, waits for it), partials}. */
  async function hear(pcm, { voice = false, more } = {}) {
    if (!id) await open(more); const at = events.length; let last = pcm.length - 1; while (last > 0 && Math.abs(pcm[last]) < 500) last--;
    const stop = await new Promise((r) => { for (let i = 0; i < pcm.length; i += PIECE) q.push({ pcm: pcm.subarray(i, i + PIECE), ...(i <= last && last < i + PIECE ? { end: r } : {}) }); });
    const words = await until(() => events.slice(at).find((e) => e[0] === "voice.words" && e[1].id === id && e[1].done)), sound = voice && (await until(() => events.slice(at).find((e) => e[0] === "voice.speak"), voice === true ? 60000 : voice)); return { ...words[1], stop, ms: Math.round(words[2] - stop), ...(sound ? { sound: Math.round(sound[2] - stop), first: sound[1].t } : {}), partials: events.slice(at).filter((e) => e[0] === "voice.words" && !e[1].done).length };
  }
  /** Sound in which nobody says anything. */
  const play = (pcm) => new Promise((r) => { for (let i = 0; i < pcm.length; i += PIECE) q.push({ pcm: pcm.subarray(i, i + PIECE), ...(i + PIECE >= pcm.length ? { end: r } : {}) }); });
  return { h, events, logs, until, hear, play, open, end, t0, data };
}
module.exports = { wav, save, real, wait };
if (require.main === module) (async () => {
  const x = await real(), l = process.argv.slice(2); const files = l.length ? l : [path.join(REPO, "test/fixtures/voice/jfk.wav"), ...fs.readdirSync(path.join(REPO, "test/fixtures/voice-mode")).filter((f) => f.endsWith(".wav")).map((f) => path.join(REPO, "test/fixtures/voice-mode", f))];
  await x.h.handlers["voice.set"]({ set: { on: true } }); await x.until(() => x.h.ctx.S.voice.state === "ready"); console.log(`helper ready after ${Math.round(performance.now() - x.t0)} ms`);
  for (const f of files) { const { rate, pcm } = wav(f); if (rate !== 16000) continue; const r = await x.hear(pcm); if (r.what === "talk") await wait(1500); console.log(`${path.basename(f).padEnd(34)} ${(pcm.length / 16000).toFixed(1)} s | last sound -> text ${r.ms} ms | ${r.partials} partial | ${r.what} | ${r.t.slice(0, 100)}`); }
  await x.end(); for (let i = 0; i < 5; i++) { const at = x.events.length, t = performance.now(); await x.h.handlers["voice.sample"]({ name: ["F1", "M1", "F3", "M4", "F1"][i] }); const e = await x.until(() => x.events.slice(at).find((e) => e[0] === "voice.speak")); console.log(`sample ${i}: first sound after ${Math.round(e[2] - t)} ms, ${(e[1].pcm.length / e[1].rate).toFixed(2)} s`); x.h.handlers["voice.hush"]({}); }
  await x.h.close(); fs.rmSync(x.data, { recursive: true, force: true }); console.log(x.logs.filter((t) => !/ready in/.test(t)).slice(0, 10).join("\n"));
})().catch((e) => { console.error(e); process.exit(1); });
