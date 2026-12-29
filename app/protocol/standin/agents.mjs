// Agents for the pretended host: "do it with 3 agents". The words of the message choose what goes wrong:
// "ask": the second one asks for a command. "fail": the last one fails. "100 agents": how many. "slow": they take long.
const NAMES = ["Panel texts", "Glossary", "Error messages of the operator panel and the API", "Docs", "Tests", "Settings page", "Status bar", "Release notes"], DOES = ["Reading settings.js", "Reading Settings.vue", "Changing texts.json", "Running npm test in cell-api", "Reading a file with a very long name that does not fit in here because it is long.vue", "Thinking"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), busy = (x) => /^(run|ask|wait)$/.test(x.state);
export function agents({ ev, add, make, meta, C, asks, speed }) {
  const teams = {};      // chat -> {c, item, list, live: {agent chat: token}, over}
  const say = (c, set) => ev(c, { k: "chat", set }), card = (T, set = {}) => ev(T.c, { k: "set", id: T.item, set }), z = (ms) => wait(ms / speed);
  function row(T, x, set) { if (x.t0 && set.state && set.state !== "run") { x.ms += Date.now() - x.t0; x.t0 = 0; } Object.assign(x, set); if (set.state === "run") x.t0 = Date.now(); if (set.state === "ok") x.tok = 12000 + T.list.indexOf(x) * 700; ev(T.c, { k: "rows", id: T.item, set: [[x.chat, { ...x }]] }); }
  async function one(T, x, i) {
    const my = (T.live[x.chat] = {}), a = C(x.chat), on = () => T.live[x.chat] === my;
    row(T, x, { state: "run", now: "Starting" }); say(a, { status: "run", t0: Date.now(), sub: "Working", sign: "", cut: false });
    for (let k = 0; k < (T.slow ? 60 : 5 + i); k++) {
      await z(500 + i * 90); if (!on()) return; const now = DOES[(k + i) % DOES.length]; row(T, x, { now }); say(a, { sub: now }); add(a, { k: "step", t: now.replace("Reading", "Read"), now, f: [] });
      if (T.ask && i === 1 && k === 1) {
        const q = { k: "ask", t: "Run `npm test` in cell-api?", s: "It starts the tests of the API.", buttons: [["Run", "yes"], ["Skip", "no"]], what: "permission" }, id = add(a, q); add(T.c, { ...q, id, agent: { chat: a.id, t: a.title } });
        row(T, x, { state: "ask", now: "" }); say(a, { status: "ask", sub: "Needs you" }); say(T.c, { status: "ask", sub: "Needs you" }); T.q = [id, a];
        await new Promise((r) => (asks[id] = r)); if (!on()) return; row(T, x, { state: "run", now: "Running npm test" }); say(a, { status: "run", sub: "Running npm test" }); say(T.c, { status: "run", sub: `${T.list.length} agents work` });
      }
    }
    if (T.fail && i === T.list.length - 1) { add(a, { k: "stop", why: "limit" }); say(a, { status: "idle", sub: "Usage limit reached", sign: "bad", cut: true }); row(T, x, { state: "err", now: "", why: "Usage limit reached" }); }
    else { const f = i % 2 ? 0 : 1 + i; if (f) add(a, { k: "files", own: true, f: [["cell-panel/src/Settings.vue", 3, 1]] }); add(a, { k: "ans", t: `**Done.** I counted 1, 2, 3 and changed what belongs to “${a.title}”.` }); say(a, { status: "idle", sub: "", sign: "done" }); row(T, x, { state: "ok", now: "", files: f }); }
    end(T);
  }
  function end(T) {
    if (T.over || T.list.some(busy)) return; T.over = true; const c = T.c;
    card(T, { state: T.list.some((x) => x.state === "stopped") ? "stopped" : "done", ms: T.ms + Date.now() - T.t0, t0: 0 }); T.ms += Date.now() - T.t0; if (T.quiet) return;
    say(c, { status: "run", sub: "Writing" }); add(c, { k: "files", turn: 1, f: [["cell-panel/src/Settings.vue", 3, 1], ["cell-api/src/settings.js", 1, 1]] }); add(c, { k: "ans", t: T.list.map((x) => `- **${x.t}**: ${x.state === "ok" ? "done" : x.state === "err" ? "not done, the usage limit is reached" : "stopped"}`).join("\n") }); say(c, { status: "idle", sub: "", sign: "done", did: 2, spent: T.ms });
  }
  return {
    async start(c, text) {
      const n = +(/(\d+) agents/.exec(text)?.[1] || 3); say(c, { status: "run", t0: Date.now(), sub: "Thinking", sign: "", title: c.title === "New chat" ? "Translate the panel" : c.title }); await z(400); add(c, { k: "step", t: "Read 2 files", now: "Reading settings.js", f: [] }); add(c, { k: "ans", t: "I split this into parts that don’t wait for each other." }); await z(300);
      const list = Array.from({ length: n }, (_, i) => NAMES[i] || `${NAMES[i % NAMES.length]} ${Math.floor(i / NAMES.length) + 1}`).map((t) => { const a = make({ project: c.project, title: t, parent: c.id, model: "haiku", at: Date.now() }); meta(a); add(a, { k: "me", by: "lead", t: `Work on ${t}. Count 1, 2, 3 and write one word a second.`, chips: [] }); return { chat: a.id, t, model: "haiku", state: "wait", now: "", ms: 0, t0: 0 }; });
      const T = (teams[c.id] = { c, list, live: {}, t0: Date.now(), ms: 0, ask: /\bask/.test(text), fail: /\bfail/.test(text), slow: /\bslow/.test(text) }); T.item = add(c, { k: "agents", state: "run", t0: T.t0, ms: 0, list: structuredClone(list) }); say(c, { sub: `${n} agents work` });
      for (const [i, x] of list.entries()) { if (T.over) return; if (x.state === "wait") one(T, x, i); if (n > 8) await z(40); }
    },
    stop(chat, agent) {
      const T = teams[chat]; if (!T || T.over) return; T.quiet = !agent; const mine = (x) => (!agent || x.chat === agent) && busy(x);
      for (const x of T.list) if (mine(x)) { delete T.live[x.chat]; const a = C(x.chat); if (T.q?.[1] === a) for (const c of [a, T.c]) ev(c, { k: "set", id: T.q[0], set: { off: true } }); add(a, { k: "stop", why: "user" }); say(a, { status: "idle", sub: "Stopped", cut: true }); row(T, x, { state: "stopped", now: "" }); }
      if (agent && T.c.status === "ask" && !T.list.some((x) => x.state === "ask")) say(T.c, { status: "run", sub: "Agents work" }); if (!agent) say(T.c, { status: "idle", sub: "Stopped" }); end(T);
    },
    go(chat, agent) { const T = teams[chat]; if (!T) return; T.over = T.quiet = T.ask = false; T.t0 = Date.now(); say(T.c, { status: "run", cut: false, sub: "Agents work" }); card(T, { state: "run", t0: T.t0, ms: T.ms }); T.list.forEach((x, i) => { if (x.state === "stopped" && (!agent || x.chat === agent)) one(T, x, i); }); },
    /** One question, two places: answering either one settles both. */
    answered(id, item, key) { const T = teams[C(id).parent || id]; if (T?.q?.[0] !== item) return false; for (const c of [T.q[1], T.c]) ev(c, { k: "set", id: item, set: { done: key === "yes" ? "Run" : "Skip" } }); asks[item](key); return true; },
  };
}
