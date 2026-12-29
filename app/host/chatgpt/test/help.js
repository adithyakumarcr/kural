// A host whose chat runs on the stand-in of codex (../../ai/test/fake-codex.js).
const fs = require("fs"), path = require("path"), { make, place, until, wait, ends, fork } = require("../../claude/test/help"), F = require("../../ai/test/fakes");
const MODEL = "codex:gpt-6-luna", AT = path.join(__dirname, "../../ai/test");
async function start(t, o = {}) {
  for (const k of Object.keys(process.env)) if (/^(KURAL_TEST_|FAKE_AI)/.test(k)) delete process.env[k]; const w = o.w || place(t); Object.assign(process.env, { FAKE_AI: path.join(w.base, "ai"), KURAL_TEST_CODEX: path.join(w.base, "codex.js"), KURAL_TEST_AGY: path.join(w.base, "agy"), ...o.env }); const f = F("codex");
  if (o.have !== false) { fs.copyFileSync(path.join(AT, "fake-codex.js"), path.join(w.base, "codex.js")); fs.chmodSync(path.join(w.base, "codex.js"), 0o755); fs.copyFileSync(path.join(AT, "fakes.js"), path.join(w.base, "fakes.js")); fs.copyFileSync(path.join(__dirname, "../../claude/test/fake-talk.js"), path.join(w.base, "fake-talk.js")); } if (o.in !== false) f.flag("in"); for (const x of o.flags || []) f.flag(x);
  const m = await make(t, { w, ...o.make }); await until(() => m.ctx.S.ais.codex.state !== "look", "codex"); if (o.model !== false) await m.k.do("set", { set: { model: o.model || MODEL, ...(o.mode ? { mode: o.mode } : {}) } });
  const tells = () => { try { return fs.readFileSync(path.join(f.dir, "log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)); } catch { return []; } };
  return { ...m, w, f, tells, tools: () => tells().filter((l) => l.tool), got: () => tells().filter((l) => l.got).map((l) => l.got.map((x) => x.text || `[${x.type}]`).join("\n")), chats: () => tells().filter((l) => l.chat).map((l) => l.chat), said: () => m.k.items("ans").map((i) => i.t), yes: async (key = "yes") => { const c = await m.k.card(); await m.k.do("answer", { item: c.id, key }); return c; } };
}
module.exports = { ends, fork, start, MODEL, until, wait, place, fs, path };
