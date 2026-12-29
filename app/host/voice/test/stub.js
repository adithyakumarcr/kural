// A host with voice and no Python: the helper is a small object that a test speaks for. Everything else is the real host with the fake Claude.
const Module = require("module"), { EventEmitter } = require("events"), path = require("path"), H = require("../../claude/test/help");
class Fake extends EventEmitter {
  constructor(o) { super(); Fake.last = this; Fake.all.push(this); this.sent = []; this.o = o; this.auto = true; }
  async start(config) { this.config = config; if (Fake.broken) throw new Error("no"); return {}; }
  send(type, a = {}, pcm) { this.sent.push([type, a, pcm]);
    if (type === "speak") this.heard = Date.now(); if (type === "speak" && this.auto) setImmediate(() => this.emit("audio", { turnId: a.turnId, chunkId: a.chunkId, sampleRate: 1000, ms: 1, pcm: new Int16Array(Fake.samples).fill(9) })); return true; }
  kill() { this.emit("exit", { expected: false }); } async stop() { this.gone = true; }
}
Fake.all = []; Fake.samples = 60;
const file = require.resolve("../helper"), m = new Module(file); m.exports = { Helper: Fake }; m.loaded = true; m.filename = file; require.cache[file] = m;
/** A yes in these tests starts nothing: one of them allows "npm install left-pad", which really installed it, in whatever project lies above the temp folder.
 *  make(t) like the engine's, with voice on. hear(words) -> what the page is told. said() -> the sentences Kural spoke. */
async function talk(t, o = {}) {
  // the quick model: model.say (prompt) -> its words, or {error}; {wait: ms, think: true} on top. model.asked: what it was given
  const model = { asked: [], cut: 0, wait: 0, think: false, say: () => "" }; const quick = async (p, system, { signal, more, thinks }) => { model.asked.push(p); signal.addEventListener("abort", () => model.cut++); if (model.think) thinks(); await H.wait(model.wait); if (signal.aborted) return { cancelled: true }; const r = await model.say(p); if (typeof r !== "string") return r; for (const w of r.match(/\S+\s*|\s+/g) || []) { if (signal.aborted) return { cancelled: true }; more(w); await null; } return { text: r }; };
  const env = { KURAL_VOICE_PYTHON: "/none", KURAL_VOICE_MODELS: "/none", FAKE_DRY: "1" }, was = {}; for (const k in env) { was[k] = process.env[k]; process.env[k] = env[k]; } t.after(() => { for (const k in env) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; });
  const x = await H.make(t, o); x.ctx.areas.quick = { ...x.ctx.areas.quick, talk: quick, ready() {}, choose: async (p) => model.choose?.(p) || "" }; await x.call("voice.set", { set: { on: true } }); await H.until(() => x.ctx.S.voice.state === "ready", "voice"); let n = 0;
  // a page with nothing on it; page.list: what he could click
  const page = { list: [], did: [] }, seen = new Set(), look = setInterval(() => { for (const e of x.events) if (e[0] === "voice.do" && e[1].r && !seen.has(e[1].r)) { seen.add(e[1].r); page.did.push([e[1].name, e[1].args]); if (e[1].name === "job") { if (typeof page.job === "string") { x.call("voice.done", { r: e[1].r, ok: true, v: { no: page.job } }); continue; } const id = e[1].args.id || x.k.id; x.call("chat.send", { id, text: e[1].args.t, by: "voice", keep: true }).then(() => x.call("voice.done", { r: e[1].r, ok: page.job !== false, v: { id } })); continue; } x.call("voice.done", { r: e[1].r, ok: true, v: e[1].name === "list" ? page.list : e[1].args?.name === "sees" && page.sees?.() ? { t: "yes" } : undefined }).catch(() => {}); } }, 3); t.after(() => clearInterval(look));
  /** A conversation: say(text) into the open microphone -> what became of it. early: the helper thinks that this is all, before the silence says so. */
  const free = async (chat = x.k.id) => {
    const id = `f-${++n}`, k = () => x.events.filter((e) => e[0] === "voice.words" && e[1].id === id && e[1].done).map((e) => e[1]), begins = () => Fake.all.reduce((m, f) => m + f.sent.filter((s) => s[0] === "begin").length, 0), was = begins(); await x.call("voice.start", { id, ...(chat ? { chat } : {}), project: x.project }); await H.until(() => begins() > was, "a conversation"); const h = Fake.last;
    return { id, h, shown: () => x.events.filter((e) => e[0] === "voice.hears" && e[1].id === id).map((e) => e[1].on), start() { h.emit("stir", { on: true }); h.emit("vad", { speaking: true }); }, done: k, end: () => x.call("voice.end", { id }), thinks: () => x.events.filter((e) => e[0] === "voice.thinks").map((e) => e[1].on),
      async say(text, { drop = false, sure, early } = {}) { const m = k().length; this.start(); if (!drop) h.emit("transcript_partial", { utt: 1, text, sure, ...(early ? { early } : {}) }); h.emit("vad", { speaking: false }); if (drop) return h.emit("utterance_dropped", {}); if (early) await H.wait(early); h.emit("turn_end", { utt: 1, text, sure, silenceMs: 250, reason: "smart" }); return H.until(() => k()[m], `the words of "${text}"`); } };
  };
  // (what Kural says is over: said into its voice, its own words count as an echo)
  const quietly = async () => { for (;;) { const e = Fake.last?.heard || 0, left = 700 - (Date.now() - e); if (left <= 0) return; await H.wait(left); } };
  let f = null; const hear = async (text) => (await quietly(), f && x.ctx.S.voice.state === "ready" ? f : (f = await free())).say(text);
  return { ...x, hear, free, page, model, helper: () => Fake.last, spoken: () => Fake.last.sent.filter((s) => s[0] === "speak").map((s) => s[1].text), did: () => x.events.filter((e) => e[0] === "voice.do").map((e) => e[1]), speak: () => x.events.filter((e) => e[0] === "voice.speak").map((e) => e[1]) };
}
module.exports = { Fake, talk, until: H.until, wait: H.wait };
