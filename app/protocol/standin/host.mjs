// A host that pretends, for building pages without the real one: three projects, some chats, and a scripted answer to whatever
// is sent (a step, a question, a change, an answer). Runs in the page itself: `const wire = standin()`. Never shipped in the app.
import { ACTIONS, EVENTS, STATE } from "../messages.mjs";
import { serve, pair, no } from "../link.mjs";
import { newChat, apply, metaOf } from "../chat.mjs";
import { agents } from "./agents.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export function standin({ speed = 1 } = {}) {
  const [page, wire] = pair(), S = STATE(), chats = {}, n = {}, asks = {}, stop = {}; let id = 0; const uid = (p) => `${p}-${++id}`, now = Date.now();
  const repo = (id, kind, o = {}) => ({ id, dir: `/work/${id}`, kind, access: "edit", git: true, branch: "main", ahead: 0, behind: 0, remote: true, changed: 0, missing: false, trust: "yes", ...o });
  S.projects = [
    { id: "p-weld", name: "Weld cell", color: 1, about: "State machine, API and operator panel.", workspace: "", folders: ["Ideas", "Bugs"], lastChat: "", lastPage: "chat", repos: [repo("weld-module", "Python"), repo("cell-api", "Node"), repo("cell-panel", "Vue")] },
    { id: "p-scan", name: "Line scanner", color: 2, about: "Reads height profiles.", workspace: "", folders: [], lastChat: "", lastPage: "chat", repos: [repo("scanner-core", "Python")] },
    { id: "p-timer", name: "Weld timer", color: 3, about: "", workspace: "", folders: [], lastChat: "", lastPage: "chat", repos: [repo("weld-timer", "One page", { git: false })] },
  ];
  S.tabs = ["p-weld", "p-scan"]; S.claude = { state: "ok", version: "2.1.0", who: "", plan: "Team", models: ["Opus", "Sonnet", "Haiku"].map((name, i) => ({ id: name.toLowerCase(), name, efforts: ["low", "medium", "high", "xhigh", "max"], usual: "medium", ...(i ? {} : { def: true }) })), more: [{ id: "claude-opus-4-8", name: "Opus 4.8", efforts: ["low", "medium", "high", "xhigh", "max"], usual: "high" }], t: "" };
  S.usage = { session: { used: 24, resets: now + 5e6 }, week: { used: 40, resets: now + 2e8 } };
  const ai = { state: "ok", who: "sam@example.com", plan: "", version: "", t: "", limits: {}, full: null, job: null }; S.ais = { codex: { ...ai, plan: "Plus", version: "0.171.0", limits: { session: { used: 34, resets: now + 5e6 }, week: { used: 12, resets: now + 2e8 } } }, agy: { ...ai, state: "missing", who: "" } }; S.apps = { "p-weld": [{ id: "cell-panel", repo: "cell-panel", cmd: "npm run dev", url: "http://localhost:5173", state: "off", out: [], note: "" }] };
  const F = { "cell-panel/src/Settings.vue": ["<label>Gas</label>\n<input v-model=\"gas\">\n", "<label>Gas pre-flow</label>\n<input v-model=\"gas\" min=\"0\" max=\"5\">\n<span>s</span>\n"], "cell-api/src/settings.js": ["export const gas = 0;\n", "export const gas = { min: 0, max: 5 };\n"] };
  const H = {}, { emit } = serve(wire, { actions: ACTIONS, events: EVENTS, handlers: H });
  const ev = (c, e) => { apply(c, structuredClone(e)); emit("chat.event", { id: c.id, n: ++n[c.id], e }); if (e.k === "chat") meta(c); };
  const meta = (c) => { S.chats[c.id] = metaOf(c); emit("chat.meta", { id: c.id, set: S.chats[c.id] }); };
  const add = (c, item) => { item = { id: uid("i"), at: Date.now(), ...item }; ev(c, { k: "add", item }); return item.id; };
  const make = (o) => { const c = newChat({ id: uid("c"), made: now, at: now, ...o }); chats[c.id] = c; n[c.id] = 0; S.chats[c.id] = metaOf(c); return c; };
  const ago = (h) => now - h * 36e5;
  make({ project: "p-weld", title: "Gas pre-flow slider", at: ago(1), did: 2, branch: "feature/gas-preflow", items: [
    { k: "me", id: "a1", at: ago(1), t: "Add a slider for the gas pre-flow, 0 to 5 seconds.", chips: [] }, { k: "step", id: "a2", at: ago(1), t: "Read 4 files", now: "Reading Settings.vue", f: ["cell-panel/src/Settings.vue"] },
    { k: "files", id: "a3", at: ago(1), turn: 1, f: [["cell-panel/src/Settings.vue", 3, 2], ["cell-api/src/settings.js", 1, 1]] }, { k: "ans", id: "a4", at: ago(1), t: "**Done.** The panel has a slider from 0 to 5 s, and the API refuses other values.\n\n- `Settings.vue` shows it\n- `settings.js` checks it" }] });
  make({ project: "p-weld", title: "Why does the arc start late?", at: ago(3), seen: false, sign: "done", items: [{ k: "me", id: "b1", at: ago(3), t: "Why does the arc start 300 ms late?", chips: [] }, { k: "ans", id: "b2", at: ago(3), t: "The state machine waits for the gas first. See `preflow.py`, line 12." }] });
  make({ project: "p-scan", title: "Profile has gaps", at: ago(20), status: "ask", sub: "Waits for you", items: [{ k: "me", id: "d1", at: ago(20), t: "The profile has gaps.", chips: [] }, { k: "ask", id: "d2", at: ago(20), t: "Run `pytest -q` in scanner-core?", buttons: [["Run", "yes"], ["Skip", "no"]], what: "permission" }] });
  const C = (id) => chats[id] || (() => { throw no("gone", "This chat is not there any more."); })();
  const team = agents({ ev, add, make, meta, C, asks, speed });
  async function run(c, text) {
    if (/\bagents\b/.test(text)) return team.start(c, text);
    const t0 = Date.now(), my = (stop[c.id] = {}); const on = () => stop[c.id] === my, z = (ms) => wait(ms / speed);
    ev(c, { k: "chat", set: { status: "run", t0, sub: "Reading", sign: "", at: t0, title: c.title === "New chat" ? text.slice(0, 40) : c.title } }); await z(700); if (!on()) return;
    add(c, { k: "step", t: "Read 2 files", now: "Reading settings.js", f: Object.keys(F) }); await z(700); if (!on()) return;
    const q = add(c, { k: "ask", t: "Run `npm test` in cell-api?", s: "It starts the tests of the API.", buttons: [["Run", "yes"], ["Skip", "no"]], what: "permission" }); ev(c, { k: "chat", set: { status: "ask", sub: "Waits for you" } });
    const a = await new Promise((r) => (asks[q] = r)); if (!on()) return; ev(c, { k: "chat", set: { status: "run", sub: "Running tests" } });
    if (a === "yes") { const t = add(c, { k: "term", repo: "cell-api", cmd: "npm test", out: [], state: "run" }); for (const l of ["> node --test", "41 passed"]) { await z(300); ev(c, { k: "out", id: t, add: [l] }); } ev(c, { k: "set", id: t, set: { state: "ok" } }); }
    add(c, { k: "files", turn: 1, f: [["cell-api/src/settings.js", 1, 1]] }); const m = add(c, { k: "ans", t: "", live: true });
    for (const w of `**Done.** You wrote: "${text}". This is the stand-in, so nothing really changed.`.split(/(?<= )/)) { await z(40); if (!on()) return; ev(c, { k: "text", id: m, add: w }); }
    ev(c, { k: "set", id: m, set: { live: false } }); ev(c, { k: "chat", set: { status: "idle", sub: "", sign: "done", spent: Date.now() - t0, did: 1, seen: S.place.chatId === c.id } });
    const next = c.items.find((i) => i.k === "me" && i.wait); if (next) { ev(c, { k: "set", id: next.id, set: { wait: false } }); run(c, next.t); }
  }
  const halt = (c) => { delete stop[c.id]; for (const i of c.items) if (i.k === "ask" && !i.done && !i.off) ev(c, { k: "set", id: i.id, set: { off: true } }); };
  const set = (k, v) => { S[k] = v; emit("state", { set: { [k]: v } }); }, P = (id, f) => set("projects", S.projects.map((p) => (p.id === id ? { ...p, ...f(p) } : p)));
  const list = (c) => (c.did ? Object.entries(F).slice(0, c.did).map(([path]) => ({ path, add: 2, rem: 1, isNew: false, gone: false, viewed: false, undone: false, also: [] })) : []);
  Object.assign(H, {
    "app.hello": () => ({ state: structuredClone(S) }), "look.set": ({ set: s }) => set("look", { ...S.look, ...s }), "prefs.set": ({ set: s }) => set("prefs", { ...S.prefs, ...s }), "place.set": ({ set: s }) => { Object.assign(S.place, s); }, "notice.close": ({ id }) => set("notices", S.notices.filter((x) => x.id !== id)), "claude.check": () => ({}),
    "project.trust": ({ id, yes }) => { set("projects", S.projects.map((p) => (p.id === id ? { ...p, repos: p.repos.map((r) => ({ ...r, trust: yes ? "yes" : "no" })) } : p))); return { ok: true }; },
    "project.clone": ({ url, into }) => ({ folder: `${into}/${url.split("/").pop().replace(/\.git$/, "")}` }),
    "project.add": ({ folders, name }) => { const id = uid("p"); set("projects", [...S.projects, { id, name: name || folders[0].split("/").pop(), color: (S.projects.length % 8) + 1, about: "", workspace: "", folders: [], lastChat: "", lastPage: "chat", repos: folders.map((f) => repo(f.split("/").pop(), "")) }]); return { id }; },
    "project.set": ({ id, set: s }) => P(id, () => s), "project.tabs": ({ ids }) => set("tabs", ids),
    "chat.new": ({ project, mode, draft }) => { const c = make({ project, mode: mode || (S.prefs.mode === "auto" ? "auto" : "agent"), at: Date.now(), ...(draft ? { draft } : {}) }); meta(c); return { id: c.id }; }, "chat.open": ({ id }) => ({ chat: structuredClone(C(id)), n: n[id] }), "chat.set": ({ id, set: s }) => (["agent", "auto"].includes(s.mode) && set("prefs", { ...S.prefs, mode: s.mode }), ev(C(id), { k: "chat", set: s })),
    "agents.stop": ({ chat, agent }) => team.stop(chat, agent), "agents.go": ({ chat }) => team.go(chat),
    "chat.send": ({ id, text, chips = [] }) => { const c = C(id), busy = c.status !== "idle"; add(c, { k: "me", t: text, chips, ...(busy ? { wait: true } : {}) }); ev(c, { k: "chat", set: { draft: { text: "", chips: [] }, cut: false } }); if (!busy) run(c, text); },
    "chat.queue": ({ id, item, text }) => ev(C(id), text ? { k: "set", id: item, set: { t: text } } : { k: "drop", id: item }), "chat.stop": ({ id }) => { const c = C(id); team.stop(id); halt(c); add(c, { k: "stop", why: "user" }); ev(c, { k: "chat", set: { status: "idle", sub: "Stopped", cut: true } }); }, "chat.goOn": ({ id }) => { const c = C(id), s = c.items.findLast((i) => i.k === "stop"); if (s) ev(c, { k: "set", id: s.id, set: { over: true } }); ev(c, { k: "chat", set: { cut: false } }); if (c.parent) team.go(c.parent, id); else run(c, "Go on"); },
    "chat.answer": ({ id, item, key, words }) => { const c = C(id), i = c.items.find((x) => x.id === item); if (team.answered(id, item, key)) return; ev(c, { k: "set", id: item, set: { done: words || i.buttons.find((b) => b[1] === key)?.[0] || key } }); if (asks[item]) asks[item](key); else ev(c, { k: "chat", set: { status: "idle", sub: "" } }); }, "chat.delete": ({ id }) => { delete S.chats[id]; emit("chat.gone", { id }); }, "chat.undelete": ({ id }) => meta(C(id)), "chat.clear": ({ project }) => { for (const c of Object.values(S.chats)) if (c.project === project) { delete S.chats[c.id]; emit("chat.gone", { id: c.id }); } P(project, () => ({ folders: [] })); return { left: 0 }; }, "chat.folders": ({ project, folders }) => P(project, () => ({ folders })), "chat.find": ({ q }) => ({ list: Object.values(chats).filter((c) => c.title.toLowerCase().includes(q.toLowerCase())).map((c) => ({ id: c.id, project: c.project, title: c.title, line: "" })) }),
    "chat.backTo": ({ id, item }) => ev(C(id), { k: "cut", id: item }), "chat.resend": ({ id, item, text }) => { const c = C(id); ev(c, { k: "cut", id: item }); add(c, { k: "me", t: text, chips: [] }); run(c, text); }, "chat.fork": ({ id, item }) => { const o = C(id), at = item ? o.items.findIndex((i) => i.id === item) : o.items.length, c = make({ project: o.project, title: o.title + " (copy)", items: structuredClone(o.items.slice(0, at)) }); meta(c); return { id: c.id }; },
    "changes.of": ({ id }) => ({ files: list(C(id)), mine: [] }), "changes.diff": ({ path }) => ({ path, before: F[path]?.[0] ?? "", after: F[path]?.[1] ?? "", isNew: false, gone: false, binary: false }), "changes.undo": ({ id }) => ev(C(id), { k: "chat", set: { did: 0 } }), "changes.redo": ({ id }) => ev(C(id), { k: "chat", set: { did: 1 } }), "changes.viewed": () => ({}), "changes.note": ({ id, note }) => { const c = C(id), l = c.notes.filter((x) => x.id !== note.id); ev(c, { k: "chat", set: { notes: note.t ? [...l, note] : l } }); },
    "commit.plan": ({ id }) => ({ branch: C(id).branch || "feature/new", what: "push", repos: [...new Set(list(C(id)).map((f) => f.path.split("/")[0]))].map((r) => ({ repo: r, files: list(C(id)).filter((f) => f.path.startsWith(r + "/")).map((f) => f.path), msg: "feat: gas pre-flow from 0 to 5 s", base: "main", behind: 0, remote: true, why: "" })) }),
    "commit.run": async ({ id, branch, what }) => { const c = C(id), rows = [...new Set(list(c).map((f) => f.path.split("/")[0]))].map((r) => ({ repo: r, state: "wait", text: "" })), i = add(c, { k: "prs", branch, what, list: rows }); for (const r of rows) { r.state = "busy"; r.text = "pushing"; ev(c, { k: "set", id: i, set: { list: structuredClone(rows) } }); await wait(400 / speed); Object.assign(r, what === "commit" ? { state: "committed", text: "not pushed" } : { state: "pushed", text: "pushed" }); ev(c, { k: "set", id: i, set: { list: structuredClone(rows) } }); } ev(c, { k: "chat", set: { did: 0 } }); return { item: i }; },
    "app.start": async ({ project, app }) => { const up = (s) => set("apps", { ...S.apps, [project]: S.apps[project].map((a) => (a.id === app ? { ...a, ...s } : a)) }); up({ state: "start", out: ["> vite"] }); await wait(500 / speed); up({ state: "run" }); }, "app.stop": ({ project, app }) => set("apps", { ...S.apps, [project]: S.apps[project].map((a) => (a.id === app ? { ...a, state: "off" } : a)) }),
    "files.find": ({ q }) => ({ list: Object.keys(F).filter((p) => p.toLowerCase().includes(q.toLowerCase())) }), "files.read": ({ path }) => ({ text: F[path]?.[1] ?? "" }), "files.open": () => ({}),
  });
  return page;
}
