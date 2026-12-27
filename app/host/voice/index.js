// Voice: he talks to Kural and hears what it answers. Off until he turns it on; then the files are fetched once (fetch.js), and a small
// Python process on this computer listens and speaks (helper/, faster-whisper and Supertonic). It starts when he first uses it, ends
// after ten idle minutes and with the host. Sound never leaves the computer and never touches the disk or the log.
//   ear.js      his sentence, from the microphone to its words        act.js, commands.js, names.js   what the words do in the app
//   follow.js   which part of an answer is spoken                     mouth.js, prose.js, normalize.js   how it is spoken
//   choose.js   Claude's quick model, for a sentence that is no command
// Commits, permissions and everything that deletes or runs ask back and want a spoken yes; a card for a machine wants his key (test/safety.test.js).
const fs = require("fs"), path = require("path");
const fetcher = require("./fetch"), { Prose } = require("./prose"), { NAMES } = require("./files"), { expect } = require("./names"), { Helper } = require("./helper"), files = require("../core/files"), { killTree } = require("../claude/killtree");
const makeEar = require("./ear"), makeMouth = require("./mouth"), makeFollow = require("./follow"), makeAct = require("./act"), testsOf = require("./tests"), { SYSTEM } = require("./choose");
// What he can always say. Whisper is told, with the names of his files: without it "Open test" became "and test"
const STEER = "Open, Open test, Next error, Stop, Dark mode, Light mode, Scroll down, Go back, Close file, Go to line, Show changes, Open README";
const IDLE = 10 * 60e3, SLOWEST = 0.8, FASTEST = 1.8, SAMPLE = "This is how I sound when I tell you what changed, and that all the tests pass.";
const FIELDS = { how: (v) => v === "hold" || v === "tap", mic: (v) => typeof v === "string" && v.length < 300, aloud: (v) => typeof v === "boolean", name: (v) => NAMES.some((n) => n.id === v), speed: (v) => Number.isFinite(v) && v >= 0.5 && v <= 2 };

module.exports = (ctx) => {
  const emit = (name, args) => ctx.emit(name, args), opt = ctx.options.voice || {}, file = path.join(ctx.data, "voice.json"), S = ctx.S, had = files.readJson(file) || {}, env = opt.env || process.env;
  const store = fetcher({ dir: path.join(ctx.data, "voice"), log: ctx.log, env, ...opt.fetch }), P = () => ctx.areas.projects;
  let helper = null, waking = null, idle = null, crashes = [], closed = false, stopLoad = null, told = 0, soon = null;
  const save = files.later(() => files.writeJson(file, Object.fromEntries(["on", ...Object.keys(FIELDS)].map((k) => [k, S.voice[k]]))), 200);
  const put = (o) => { if (!closed) ctx.set("voice", { ...S.voice, ...o }); };
  Object.assign(S.voice, { names: NAMES, name: NAMES[0].id, total: store.total }, Object.fromEntries(Object.entries(FIELDS).filter(([k, ok]) => ok(had[k])).map(([k]) => [k, had[k]])));
  S.voice.have = store.have(); const left = () => ({ total: store.missing() || store.total, got: 0 }); Object.assign(S.voice, left()); S.voice.on = had.on === true && S.voice.have; S.voice.state = S.voice.on ? "ready" : "off";

  // ---------- the helper
  const used = () => { clearTimeout(idle); if (!closed) (idle = setTimeout(() => (ear.on || mouth.busy ? used() : rest()), opt.idle || IDLE)).unref?.(); };
  const rest = () => { clearTimeout(idle); const h = helper; helper = null; waking = null; return h?.stop() || Promise.resolve(); };
  function wake() {
    used(); if (waking) return waking; if (closed || !S.voice.on) return Promise.reject(ctx.no("off", "Voice is off."));
    const w = store.where(), h = (helper = new Helper({ python: w.python, log: ctx.log, ...opt.helper })), config = opt.config || { stt: { modelDir: w.whisper }, turn: { smartTurnPath: w.smartTurn }, tts: { dir: w.supertonic, voice: S.voice.name } };
    h.on("transcript_partial", (m) => ear.partial(m)); h.on("stir", (m) => ear.stir(m)); h.on("vad", (m) => ear.vad(m)); h.on("utterance_dropped", () => ear.dropped()); h.on("turn_end", (m) => ear.turn(m)); h.on("listened", (m) => ear.listened(m)); h.on("audio", (m) => mouth.got(m)); h.on("speak_error", (m) => { ctx.log(`voice: ${m.message}`); mouth.got(m); }); h.on("fault", (m) => m.fatal && h.kill());
    h.on("exit", ({ expected }) => { if (helper !== h) return; helper = null; if (waking === mine) waking = null; if (!expected && ready) crashed(); }); let ready = false;
    const mine = (waking = h.start(config).then(() => { ready = true; if (S.voice.state !== "ready" && S.voice.on) put({ state: "ready", t: "" }); return h; }, (e) => { if (waking === mine) waking = null; if (helper === h) { helper = null; h.kill(); } ctx.log(`voice: ${e.message}`); mouth.stop(); if (S.voice.on && !closed) put({ state: "bad", t: "Voice did not start. Try again." }); throw ctx.no("voice", "Voice did not start."); }));
    return mine;
  }
  /** It ended by itself: once more, and a third time within five minutes he reads that it does not work. While Kural speaks nothing is
   *  said about it: what was made goes on sounding, and the sentence that was lost is made again ("start" would make the page quiet). */
  function crashed() {
    ctx.log("voice: the helper ended by itself"); crashes = [...crashes.filter((t) => Date.now() - t < 3e5), Date.now()]; const speaks = mouth.busy && !ear.on, last = crashes.length > 2; if (last || !S.voice.on || closed) mouth.stop(); ear.stop(); if (!S.voice.on || closed) return;
    if (last) { crashes = []; return put({ state: "bad", t: "Voice stopped again and again. Try again." }); } if (!speaks) put({ state: "start", t: "" }); wake().catch(() => {}); mouth.back();
  }

  // ---------- hearing, speaking, doing
  const mouth = makeMouth({ emit, log: ctx.log, look: () => ({ name: S.voice.name, speed: S.voice.speed }), speech: { make: (a) => wake().then((h) => { if (!h.send("speak", a)) throw new Error("gone"); }).catch(() => mouth.got({ ...a, pcm: null })), cancel: (turnId) => helper?.send("cancel", { turnId }) } });
  const aloud = () => S.voice.on && S.voice.aloud, follow = makeFollow({ mouth, on: aloud, item: (chat, id) => ctx.chats.get(chat)?.items.find((i) => i.id === id) });
  const cards = (chat) => (ctx.chats.get(chat)?.items || []).filter((i) => i.k === "ask" && !i.done && !i.off).map((i) => ({ id: i.id, what: i.what, t: [i.t, i.s].filter(Boolean).join(" "), code: i.code || "", at: ctx.chats.get(chat).at || 0, buttons: i.buttons || [], qs: i.qs || null }));
  /** The page does it and says how it went. No answer (no window): {ok: false}. */
  let asks = 0; const waits = new Map(), page = (name, args = {}) => new Promise((done) => { const r = ++asks, end = (v) => { clearTimeout(t); waits.delete(r); done(v); }, t = setTimeout(end, name === "list" ? 1500 : 6000, { ok: false }); waits.set(r, end); emit("voice.do", { name, args, r }); });
  const act = makeAct({
    /** Counted when he opened the microphone, else on the disk. */
    async lines(project, p) { if (seen.project === project && seen.path === p) return seen.lines; try { const f = P().abs(project, p); return fs.statSync(f).size > 5e6 ? 0 : fs.readFileSync(f, "utf8").split("\n").length; } catch { return 0; } },
    /** Claude's last answer ends with a question. */
    asked: (chat) => /\?\W*$/.test(ctx.chats.get(chat)?.items.findLast((i) => i.k === "ans" || i.k === "me")?.t || "") && ctx.chats.get(chat).items.findLast((i) => i.k === "ans" || i.k === "me").k === "ans",
    tests: async (project) => testsOf(paths(await P().index(project)), (p) => { try { return fs.readFileSync(P().abs(project, p), "utf8").slice(0, 1e6); } catch { return ""; } }),
    empty: (chat) => !ctx.chats.get(chat)?.items.some((i) => i.k === "me" || i.k === "ans"),
    files: (project) => P().index(project).then((l) => paths(l)), editor: (project) => P().bridge.editor(project), coded: (project) => P().bridge.connected(project), opens: true, ask: (project, name, args) => P().bridge.ask(project, name, args, name === "names" && !args.q ? 1500 : 5000), recent: (project) => P().recent(project),
    open(project, p, line, to) { ctx.areas.projects.handlers["files.open"]({ project, path: p, ...(line ? { line } : {}) }); if (line && to) P().bridge.send(project, "open", { path: p, line, to }); },
    page: () => S.place.page, projects: () => S.projects.map((p) => ({ t: p.name, id: p.id, about: p.about })), cards, go: (name, args) => emit("voice.do", { name, ...(args ? { args } : {}) }), page_: page, screen: async () => { const r = await page("list"); return r.ok && Array.isArray(r.v) ? r.v : []; },
    // (no `held` here and none in act.js: that is what a card for a machine wants)
    answer: (id, item, key) => ctx.areas.claude.handlers["chat.answer"]({ id, item, key }), picks: (id, item, answers) => ctx.areas.claude.handlers["chat.pick"]({ id, item, answers }),
    plan: (id) => ctx.areas.changes.handlers["commit.plan"]({ id }), commit: (id, p, repos, what) => ctx.areas.changes.handlers["commit.run"]({ id, branch: p.branch, what, msgs: Object.fromEntries(p.repos.map((r) => [r.repo, r.msg])), repos }),
    commands: async (project, q) => { if (!P().bridge.connected(project)) return []; const r = await P().bridge.ask(project, "commands", { q }, 800); return r?.ok && Array.isArray(r.v) ? r.v : []; }, quick: ctx.areas.quick?.choose && ((p, system, signal) => ctx.areas.quick.choose(p, system, signal)),
    hush() { mouth.hush(); follow.mute(); }, again: () => mouth.again(),
    /** The newest answer of the chat from its beginning, all of it. */
    read(chat) { const i = ctx.chats.get(chat)?.items.findLast((x) => x.k === "ans" && x.t); if (!i) return false; const p = new Prose(), pieces = [...p.push(i.t), ...p.end()]; if (!pieces.length) return false; follow.mute(); mouth.say({ at: "now", chat, pieces, done: true }); return true; },
    faster(by) { const was = S.voice.speed, speed = Math.round(Math.min(FASTEST, Math.max(SLOWEST, was + by * 0.2)) * 10) / 10; if (speed === was) return by > 0 ? "This is as fast as I speak." : "This is as slow as I speak."; put({ speed }); save(); if (aloud()) mouth.again("cut"); return by > 0 ? "Faster." : "Slower."; },
  });
  const lists = new WeakMap(), paths = (l) => { let x = lists.get(l); if (!x) lists.set(l, (x = l.map((f) => f.p))); return x; };
  /** What it did, for the page; what he must hear is said too. */
  const say = ({ tell, ...r }) => { if (tell && aloud()) mouth.line(r.say); return r; };
  /** Words to expect: the open file and what is in it, nearest first. */
  let seen = {}; const called = (p) => p.split("/").pop().replace(/\.\w+$/, ""), near = (project) => ((project && P()?.recent(project)) || []).slice(0, 5).map(called), hint = (l) => [...[...new Set(l)].filter((x) => x.length > 2 && x.length < 40).slice(0, 30), STEER].join(", ");
  const others = async (project, now) => expect(paths(await P().index(project).catch(() => [])), now);
  async function names({ project }) {
    seen = {}; if (!project) return hint([]); if (!P().bridge.connected(project)) return hint([...near(project), ...(await others(project))]); const e = P().bridge.editor(project), l = near(project); if (e && !P().secret(project, e.path)) { const r = await P().bridge.ask(project, "names", {}, 400); if (r.ok && r.v?.lines && r.v.path === e.path) seen = { project, path: e.path, lines: r.v.lines }; if (r.ok) l.push(...[...(r.v?.list || [])].sort((a, b) => Math.abs(a.line - e.line) - Math.abs(b.line - e.line)).map((x) => x.t.replace(/\(.*$/s, "")).slice(0, 12)); }
    return hint([...l, ...(await others(project, e?.path))]);
  }
  const ear = makeEar({ wake, names, emit, how: () => S.voice.how, log: ctx.log, speech: mouth, asks: () => act.asks, open: (on) => mouth.mic(on), steer: ({ project }) => hint(near(project)), finish: async (s, text, sure) => { used(); return say(await act.meaning(s, text, sure)); } });
  ctx.on("chat:event", (id, e) => follow.event(id, e));

  // ---------- on, off, the files
  async function turnOn() {
    if (stopLoad || (S.voice.on && ["ready", "start"].includes(S.voice.state))) return;
    if (!store.have()) {
      const c = (stopLoad = new AbortController()); const here = store.total - store.missing(); put({ state: "load", load: Math.floor((here / store.total) * 100), got: here, total: store.total, t: "" });
      try { await store.get({ signal: c.signal, onProgress(n, total) { const got = Math.max(here, n), now = Date.now(), show = () => { told = Date.now(); soon = null; if (stopLoad === c) put({ got, total, load: Math.floor((got / total) * 100) }); }; clearTimeout(soon); if (now - told > 250) show(); else soon = setTimeout(show, 250); } }); }
      catch (e) { clearTimeout(soon); if (stopLoad === c) stopLoad = null; if (!closed) put({ on: false, have: store.have(), ...left(), state: e.stopped ? "off" : "bad", t: e.stopped ? "" : e.message }); return; }
      clearTimeout(soon); if (stopLoad !== c || closed) return; stopLoad = null;
    }
    crashes = []; put({ on: true, have: true, state: "start", load: 100, got: store.total, total: store.total, t: "" }); save(); wake().catch(() => {});
  }
  async function turnOff() { stopLoad?.abort(); ear.stop(); mouth.hush(); follow.off(); put({ on: false, state: "off", t: "" }); save(); await rest(); }
  const need = () => { if (!S.voice.on) throw ctx.no("off", "Voice is off."); };

  return {
    handlers: {
      "voice.set": async ({ set }) => {
        const own = Object.fromEntries(Object.entries(set).filter(([k, v]) => FIELDS[k]?.(v))); if (Object.keys(own).length) { put(own); save(); if (own.aloud === false) { mouth.hush(); follow.off(); } }
        if (set.on === true) turnOn().catch((e) => { ctx.log(`voice: ${e.stack}`); put({ on: false, state: "bad", t: "Voice did not start. Try again." }); }); else if (set.on === false) await turnOff(); return {};
      },
      "voice.cancel": () => { stopLoad?.abort(); return {}; },
      "voice.remove": async () => { await turnOff(); await killTree.over(); /* what it was just fetching with */ store.remove(); put({ have: false, ...left(), load: 0 }); return {}; },
      "voice.start": (a) => { need(); ear.start(a); if (a.free) ctx.areas.quick?.ready?.(SYSTEM); return {}; }, "voice.at": (a) => { ear.at(a); return {}; }, "voice.done": ({ r, ok, v }) => { waits.get(r)?.({ ok, v }); return {}; }, "voice.sound": (a) => { ear.sound(a); return {}; }, "voice.end": (a) => { ear.end(a); return {}; },
      "voice.pick": async ({ id, n }) => { if (n) need(); const r = n || id !== "late" ? await act.pick(n) : await act.late(); emit("voice.words", { id, t: "", done: true, ...say(r) }); return {}; },
      "voice.sample": async ({ name, speed }) => { need(); if (name && !FIELDS.name(name)) throw ctx.no("name", "This voice is not there."); mouth.line(SAMPLE, { voice: name || S.voice.name, speed: FIELDS.speed(speed) ? speed : S.voice.speed }); return {}; },
      "voice.hush": () => { mouth.hush(); return {}; }, "voice.played": (a) => { mouth.played(a); return {}; },
    },
    async stop() { stopLoad?.abort(); save.now(); closed = true; clearTimeout(soon); ear.stop(); mouth.stop(); await rest(); },
  };
};
