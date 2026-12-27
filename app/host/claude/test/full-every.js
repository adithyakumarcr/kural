// The disk refuses the 1st, 2nd, 3rd ... write of an answer in turn (from then on, or that one only).
const fs = require("fs"), path = require("path"), assert = require("node:assert/strict"), { make, until, wait } = require("./help");
/** nth write below dir fails (once: only that one). Returns {n: how many there were, at: what failed, go(): there is room again} */
function nth(dir, n, once, code = "ENOSPC") {
  const was = {}, open = new Map(), r = { n: 0, at: "", over: false }, no = (f, how) => { if (r.over || !f?.startsWith(dir)) return; r.n++; if (once ? r.n === n : r.n >= n) { r.at ||= `${how} ${path.relative(dir, f)}`; throw Object.assign(new Error(`${code}: no space left on device, ${how}`), { code, syscall: how, ...(how === "write" ? {} : { path: f }) }); } };
  const of = (f) => (typeof f === "number" ? open.get(f) : String(f)), wrap = (k, g) => { was[k] = fs[k]; fs[k] = g(was[k]); };
  wrap("openSync", (f) => (p, fl = "r", ...a) => { if (/[wa]/.test(String(fl))) no(String(p), "open"); const h = f(p, fl, ...a); open.set(h, /[wa+]/.test(String(fl)) ? String(p) : ""); return h; });
  for (const k of ["writeFileSync", "writeSync", "appendFileSync"]) wrap(k, (f) => (p, ...a) => { no(of(p), "write"); r.in = true; return f(p, ...a); });
  wrap("copyFileSync", (f) => (a, b, ...c) => { no(String(b), "copyfile"); return f(a, b, ...c); }); wrap("mkdirSync", (f) => (p, ...a) => { if (!fs.existsSync(p)) no(String(p), "mkdir"); return f(p, ...a); }); wrap("mkdtempSync", (f) => (p, ...a) => { no(String(p), "mkdir"); return f(p, ...a); });
  r.go = () => { r.over = true; }; r.end = () => { Object.assign(fs, was); }; return r;
}
module.exports = nth;
if (require.main === module) (async () => {
  const [, , what, from, to, step, mode] = process.argv, once = mode === "once"; let bad = 0;
  const TELL = { plain: "edit a/x.txt one>two;;run echo hi > made.txt;;write new.txt hello;;say The end.", agents: "agents: write a/n1.txt A & run echo q > n2.txt & say A done, write b/n3.txt B & say B done" };
  for (let n = +from; n <= +to; n += +step) {
    const ends = [], t = { after: (f) => ends.unshift(f) }; let f, m; const say = (x) => { bad++; console.log(`BAD ${what} ${mode} ${n} (${f?.at}): ${String(x).slice(0, 4000)}`); };
    try {
      m = await make(t, { real: true }); const { k } = m; await m.call("chat.set", { id: k.id, set: { mode: "auto" } }); f = nth(m.w.data, n, once); let refused = ""; const text = TELL[what].replace(/a\/|b\//g, (x) => `${path.join(m.w.base, x)}`);
      try { await k.send(text); } catch (e) { refused = e.t || e.why ? `${e.why}: ${e.t}` : `RAW ${e.stack}`; if (e.why !== "disk") say(refused); }
      if (n > 5000) { await k.idle(); console.log(`${what}: ${f.n} writes`); f.end(); for (const e of ends) await e(); continue; }
      const idle = () => until(() => m.ctx.chats.all().every((c) => c.status === "idle"), `idle ${JSON.stringify(m.ctx.chats.all().map((c) => [c.status, c.sub, m.ctx.chats.get(c.id).items.slice(-2)]))}`, 12000);
      await wait(20); await idle(); const stop = k.last("stop"); f.go(); await until(() => !m.ctx.S.faults.some((x) => x.id === "disk"), "no fault", 4000); await wait(60); await idle(); await until(() => { const s = k.last("stop"); return !s || s.over || !s.held; }, "going on", 6000).catch((e) => say(`${e.message} ${JSON.stringify(k.last("stop"))}`)); await idle();
      if (stop && !/disk/i.test(stop.t)) say(`words: ${JSON.stringify(stop)}`);
      if (refused && k.items("me").length) say("refused, yet it is there");
      if (refused) { await k.send(text); await idle(); }
      const s = k.last("stop"); if (s && !s.over) say(`left stopped: ${JSON.stringify(s)}`);
      const l = await k.say("say after"); if (l.t !== "after") say(`next: ${JSON.stringify(l)}`);
      if (m.logs.some((x) => /TypeError|ReferenceError|unhandled/.test(x))) say(m.logs.filter((x) => /TypeError|ReferenceError/.test(x)).join("\n"));
      // what is on the disk is what is in memory
      const { newChat, apply } = await import("../../../protocol/chat.mjs"), wrong = () => { for (const { id } of m.ctx.chats.all()) { let c = newChat({ id }); for (const x of fs.readFileSync(path.join(m.w.data, "chats", id, "events.jsonl"), "utf8").trim().split("\n")) { let e; try { e = JSON.parse(x); } catch { return `half a line: ${x.slice(0, 200)}`; } if (e.k === "all") c = newChat(e.chat); else apply(c, e); } const j = JSON.stringify(m.ctx.chats.get(id)); if (JSON.stringify(c) !== j) return `the disk is not the memory: ${j.slice(-300)} | ${JSON.stringify(c).slice(-300)}`; } return ""; };
      await until(() => !wrong(), "", 5000).catch(() => say(wrong()));      // what waited in memory is written within 3 s
      const ch = await m.call("changes.of", { id: k.id }).catch((e) => ({ files: [], e })); if (ch.e) say(`changes.of ${ch.e.stack}`); const got = ch.files.map((x) => x.path).sort().join(" "); if (process.env.V || !got) console.log(`${what} ${mode} ${n} ${f.at} -> stop ${stop?.t?.slice(0, 40) || "-"} files ${got}`);
      if (process.env.WANT && got !== process.env.WANT) say(`files: ${got}`);
    } catch (e) { say(`${e.stack}\n${m?.logs.slice(-6).join("\n")}`); } finally { f?.end(); for (const e of ends) try { await e(); } catch (x) { say(`end: ${x.stack}`); } }
  }
  console.log(`${what} ${mode} ${from}-${to}: ${bad} bad`); process.exit(0);
})();
process.on("unhandledRejection", (e) => console.log(`BAD unhandled ${e?.stack}`));
