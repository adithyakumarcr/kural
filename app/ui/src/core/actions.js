// Everything the page can do: each function sends the protocol's messages (app/protocol/messages.mjs) and the host answers with
// events. Nothing here changes a chat by itself.
import { usual } from "./ais.js"; import { also } from "./words.js"; import { onEnhance } from "./enhance.js"; import { onSkills } from "./skills.js"; import { onPage, offer as offerPage, known as knownPages } from "./browse.js";
import { computed, watch, nextTick } from "vue";
import { apply, newChat as blank } from "../../../protocol/chat.mjs"; import { BOARD } from "../../../protocol/messages.mjs"; import { ORDER } from "../../../protocol/efforts.mjs";
import { floats, S, project, chat, chatsOf, base, repoName, inSight, tabbed, faceOf, near, asked as asking } from "./store.js";
import * as P from "./panes.js";
import { createLink } from "./link.js";
import { createDrafts, takes } from "./drafts.js";
import { makeKept } from "./unsent.js"; import { down, forget } from "./places.js";
import { applyLook, mode as modeNow } from "./look.js";
import { notify, clearNotice } from "./notify.js";
import { run } from "./keys.js"; import { inRepo } from "./marks.js";
import { onVoice, esc as talkEsc } from "../voice/voice.js";

export let call = () => Promise.resolve({ ok: false, why: "gone" });
export const frame = () => (S.app ? window.kural.frame : null);
// A message belongs to the project it was said in. One about files (said right after an undo or redo) goes with the next of them.
let ofFiles = false;
const files = () => { if (S.toast?.files) S.toast = null; }, filesDone = (r) => { ofFiles = true; setTimeout(() => (ofFiles = false)); return r; };
export const toast = (text, undo, does) => { const n = Math.random(); S.toast = { text, undo, does /* the button's word, else "Undo" */, n, project: S.projectId, files: ofFiles }; setTimeout(() => { if (S.toast?.n === n) S.toast = null; }, undo ? 30000 : ofFiles ? 8000 : 7000); };   // a way back stays long enough to be found
/** The keyboard into the chat box. It may be in the editor or in the previewed page: a focus() in the page alone doesn't bring it. */
export async function toBox() { await frame()?.call("ui.focus"); await nextTick(); S.focusBox++; }
/** A card's button is gone once he used it: the keyboard must not be left on nothing. */
const answered = (r) => { S.focusBox++; return r; };

/** A call whose refusal he should read. "ask" is a question for the caller, "later" is something that isn't built. */
export async function act(name, args) {
  const r = await call(name, args);
  if (r && r.ok === false && !["ask", "later", "gone"].includes(r.why) && r.t) toast(r.t + (r.why === "stays" ? also(r) : ""));
  return r || { ok: false };
}

const unsent = makeKept();
export const drafts = createDrafts({ kept: unsent, send: (id, d) => call("chat.set", { id, set: { draft: d } }), num: (id) => S.open[id]?.dn || 0 });

// ---------- the host
const opening = new Map(), loads = new Map(), seqs = new Map();   // chat -> events that came while it was asked for; -> number of its last event
let link = null, first = true, again = 0, told = "";

export function boot() {
  link = createLink({ onEvent, onUp: hello, onDown: () => { S.linked = false; } });
  call = link;
  addEventListener("beforeunload", () => drafts.flushAll((id) => S.open[id]?.draft));
  addEventListener("visibilitychange", () => document.visibilityState === "hidden" && drafts.flushAll((id) => S.open[id]?.draft));
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyLook);
  // In the app the frame says whether the window is in front (win.state): the page's own blur also comes when he clicks into the editor.
  if (!S.app) { addEventListener("focus", () => { S.win.focused = true; }); addEventListener("blur", () => { S.win.focused = false; }); }
  addEventListener("keydown", () => { typed = performance.now(); }, true);
  frame()?.on(onFrame);
  watchers();
}

async function hello() {
  clearTimeout(again);
  const r = await call("app.hello");
  if (!r.ok) return void (again = setTimeout(hello, 2000));   // a slow start must not leave the window empty
  S.linked = true; S.host = "";
  const { chats, ...rest } = r.state, place = r.state.place;
  Object.assign(S, rest); S.chats = chats; applyLook();
  for (const id of Object.keys(S.open)) if (!chats[id]) delete S.open[id];
  if (S.look.zoom) frame()?.call("win.zoom", { level: S.look.zoom }); knownPages();
  seqs.clear(); opening.clear(); loads.clear();
  for (const pid of Object.keys(S.rows)) S.rows[pid] = P.tidy(S.rows[pid], mine(pid));
  const opened = first;
  if (first) {
    first = false;
    S.projectId = S.projects.some((p) => p.id === place.projectId && !p.closed) ? place.projectId : firstOpen();   // a closed project stays closed
    S.page = ["chat", "code", ...(BOARD ? ["board"] : [])].includes(place.page) ? place.page : "chat";
    const c = chats[place.chatId];
    if (c && c.project === S.projectId) P.open(rowsOf(S.projectId), c.id);
    S.hid = !!place.hid; S.gave = S.tight && !S.hid; if (S.gave) S.hid = true;      // a small window puts it away itself
  }
  // the chats that were open are read again: the page may have missed events
  sync(); if (opened) { S.right = place.right === "preview" && !S.apps[S.projectId]?.length ? null /* it was Kural's own page, and that is gone */ : place.right || null; S.wide = !!place.wide && !!S.right; }      // (after sync: another chat takes its own right side along)
  for (const id of Object.keys(S.inner)) if (!chats[id] || !chats[S.inner[id]]) delete S.inner[id];
  const seen = S.projectId ? P.panes(rowsOf(S.projectId)).flatMap((p) => [p.on, S.inner[p.on]]).filter(Boolean) : [];
  for (const id of Object.keys(S.open)) if (!seen.includes(id)) { if (drafts.isDirty(id)) seen.push(id); else delete S.open[id]; }      // words the host never took: read again with them, read() sends them
  for (const id of unsent.old) if (!chats[id]) S.faults.some((f) => f.id === "damaged") || unsent.gone(id); else if (!seen.includes(id)) seen.push(id);      // and words from the window before, not of a chat that is deleted since (one that can't be read isn't)
  if (!S.projectId && !["welcome", "settings"].includes(S.page)) S.page = "chat";      // nothing is open: the Welcome page, also when he was in Code
  if (!S.projectId) { S.spares[""] ||= blank({ ...last(), at: Date.now() }); await Promise.all(seen.map(load)); S.ready = true; return; }
  await Promise.all(seen.map(load)); if (!S.chatId || !S.chats[S.chatId]) await openProject(S.projectId, S.page);
  if (opened && S.prefs.welcome) S.page = "welcome";      // he wants to start there; the projects stay in the tabs
  S.ready = true;
}
const firstOpen = () => S.projects.find((p) => !p.closed)?.id || "";

/** The whole chat from the host. A draft he typed that never arrived stays. */
export function load(id) {
  if (!loads.has(id)) { const p = read(id).finally(() => loads.get(id) === p && loads.delete(id)); loads.set(id, p); }
  return loads.get(id);
}
async function read(id) {
  opening.set(id, []);
  const r = await call("chat.open", { id }), waiting = opening.get(id) || [];
  opening.delete(id);
  if (!r.ok) return;
  const back = unsent.back(id, r.chat), mine = S.open[id], keep = back || (mine && drafts.isDirty(id) && (mine.dn || 0) >= (r.chat.dn || 0) ? mine.draft : null);
  S.open[id] = { ...blank(), ...r.chat };
  drafts.hostHas(id, r.chat.draft);
  seqs.set(id, r.n);
  if (keep) { S.open[id].draft = keep; drafts.changed(id, () => S.open[id].draft); }
  for (const e of waiting) onEvent("chat.event", e);
}

export function onEvent(name, a) {
  if (name === "state") {
    const { chats, place, ...set } = a.set; if (looks) delete set.look;
    const had = S.projects.length;
    Object.assign(S, set);
    if (set.update?.say && set.update.say.n !== told) { told = set.update.say.n; toast(set.update.say.t); }      // a new version, or that the last one was not installed: once
    if (chats) S.chats = chats;
    if (set.look) applyLook();
    // the project he was in is gone, or the first one there ever was has arrived. On Welcome nothing pulls him away
    if (set.projects && S.ready && (S.projectId ? !S.projects.some((p) => p.id === S.projectId) : !had && firstOpen())) openProject(firstOpen(), "chat");
  } else if (name === "chat.meta") {
    const was = S.chats[a.id]?.status;
    // an agent says often what it does: only what reads that agent is drawn again, not every list of chats
    if (S.chats[a.id]?.parent) Object.assign(S.chats[a.id], a.set); else S.chats[a.id] = { ...(S.chats[a.id] || { id: a.id }), ...a.set };
    if (was === "ask" && S.chats[a.id].status !== "ask") clearNotice(a.id);   // answered, wherever: the notice goes with the question
    const c = S.open[a.id];
    if (c) { const { draft, items, notes, ...set } = a.set; Object.assign(c, set); }
    see();
  } else if (name === "chat.metas") for (const m of a.list) S.open[m.id] ? onEvent("chat.meta", { id: m.id, set: m }) : (S.chats[m.id] = m);
  else if (name === "editor") {
    // the file and the lines he has open in Code: a chip at the box, until he takes it off; something else brings it back
    const { project: pid, path, from, to } = a, lines = from ? ` L${from}${to && to !== from ? `-L${to}` : ""}` : "";
    const chip = path ? { k: "open", t: base(path) + lines, path, ...(from ? { from, to: to || from } : {}) } : null;
    const was = S.editor[pid];
    S.editor[pid] = chip && { chip, left: !!was?.left && was.chip.t === chip.t && was.chip.path === path };
  } else if (name === "changes") S.touched[a.project] = Date.now();
  else if (name === "chat.gone") {
    delete S.chats[a.id]; delete S.open[a.id]; unsent.gone(a.id); forget(a.id); clearNotice(a.id); delete S.inner[a.id]; for (const k in S.inner) if (S.inner[k] === a.id) delete S.inner[k];
    const here = S.chatId === a.id; for (const l of Object.values(S.rows)) P.remove(l, a.id);
    if (here) { sync(); if (!S.chatId) openProject(S.projectId); }
  } else if (name === "chat.event") {
    if (opening.has(a.id)) return void opening.get(a.id).push(a);
    const c = S.open[a.id]; if (!c) return;
    const n = seqs.get(a.id) ?? 0;
    if (a.n <= n) return;
    if (a.n !== n + 1) return void load(a.id);          // something was missed: ask again
    seqs.set(a.id, a.n);
    let e = a.e; if (e.k === "add" && e.item.k === "me") taken(a.id, (x) => x.t.trim() === e.item.t);
    if (e.k === "chat" && e.set.draft) {   // a draft of the host's own has a new number; without one it is our typing coming back
      if (takes(c, e.set)) drafts.newer(a.id, e.set.draft);
      else { const { draft, ...set } = e.set; e = { k: "chat", set }; }
    }
    apply(c, e);
    if (e.k === "add" && e.item.k === "files") showPage(a.id, e.item.f);
  } else if (name === "search.hits") { if (a.n === S.found.n) { S.found.hits.push(...a.hits); if (a.done) S.found.done = true; } }
  else if (name === "search.answer") { if (a.n === S.answer.n) { const { n, ...set } = a; Object.assign(S.answer, set); } }
  else if (name === "tell") notify(a);
  else if (name === "code.open") openProject(a.project, "code");
  else if (name === "do") asked(a);
  else if (name === "bridge.ui") fromEditor(a);
  else if (name === "bridge.ui.end") { const id = `bridge ${a.project} ${a.a}`; quiet.delete(id); S.asks = S.asks.filter((q) => q.id !== id); }
  else if (name === "go") goTo(a);
  else if (name.startsWith("voice.")) onVoice(name, a);
  else if (name === "enhance") onEnhance(a);
  else if (name === "skills") onSkills(a);
}

/** The editor's bridge asks for a menu, a question or a message of Kural's own (bridge/ui.js). One menu or question at a time:
    a new one closes the old one. */
function fromEditor({ project: pid, a, kind, t, items = [], at, calm }) {
  if (kind === "say") return toast(t);
  const done = (v) => call("bridge.answer", { project: pid, a, ...(v === undefined ? {} : { v }) });
  if (kind === "ask") { const id = `bridge ${pid} ${a}`; if (calm) quiet.add(id); return void (calm ? quietly : ask)({ id, project: pid, ask: { type: "question", message: t, buttons: [...items, "Cancel"], cancel: items.length, ...(calm ? { calm } : {}) }, done: (i) => done(items[i]) }); }
  answerEditor(); S.menu = null; S.fromEditor = { project: pid, t, items, at, done };
}
/** A question of an editor. It leaves S.asks only with his answer, or when nobody waits for one any more. */
function ask(q) {
  S.menu = null; S.quick = null; const i = q.ask.inputs;
  S.asks.push({ ...q, checked: !!q.ask.checkbox?.checked, values: i ? i.map((x) => x.value || "") : undefined });
}
let typed = -Infinity; const CALM = 1500, quiet = new Set();      // quiet: the questions that still wait for a calm moment
/** Nobody asked for this question now: not while he types here, in an editor or in a terminal. */
async function quietly(q) { const { ms = Infinity } = (await frame()?.call("ui.typed").catch(() => null)) || {}, left = CALM - Math.min(ms, performance.now() - typed); if (!quiet.has(q.id)) return; if (left > 0) return void setTimeout(quietly, left, q); quiet.delete(q.id); ask(q); }
export function answerAsk(q, button) {
  const i = S.asks.indexOf(q); if (i < 0) return; S.asks.splice(i, 1); S.leaving = false;
  if (q.done) q.done(button); else frame()?.call("code.answer", { id: q.id, button, ...(q.ask.checkbox ? { checked: q.checked } : {}), ...(q.values ? { values: [...q.values] } : {}) });
}
/** Esc: what VS Code takes for it. A question that has to be answered stays. */
export const shutAsk = (q) => { if (!q.ask.stay) answerAsk(q, q.ask.cancel); };
export function answerEditor(v) {
  const m = S.fromEditor; if (m) { S.fromEditor = null; m.done(v); }
}

/** Chosen in a menu of Code. */
function asked({ name, project: pid = S.projectId, repo, access }) {
  if (name === "addFolder") addFolders(pid);
  else if (name === "removeFolder") takeOut(pid, repo);
  else if (name === "access") setAccess(pid, repo, access);
  else if (name === "devices") { if (S.devices.length) S.dialog = { name: "computers", project: pid }; else settingsPage("Devices"); }      // a terminal on which one?
  else if (name === "look") settingsPage("Look");
  else if (name === "welcome") welcome();
  else if (name === "close") closeProject(pid);
}

/** A page file changed and the project has an app: the right side opens by itself. */
function showPage(id, files) {
  if (id !== S.chatId || S.page !== "chat" || S.right || S.narrow || !S.apps[S.projectId]?.length) return;
  if (files.some(([f]) => /\.(html|vue|svelte|jsx|tsx|css|scss)$/i.test(f))) S.right = "preview";
}

/** The bridge in a workbench asks: the keyboard into the chat box, or the changes of the chat, on the page he is on. */
async function goTo({ project: pid, chat: id, to, path }) {
  const page = front() === "code" ? "code" : "chat";
  if (id && S.chats[id]) await openChat(id, page); else await openProject(pid, page);
  if (to === "review") {
    S.changesAt = path ? { path, n: Date.now() } : null;
    if (page === "code") { S.hid = false; S.codeTab = "changes"; } else show("changes", true);
  } else { if (page === "code") { S.hid = false; S.codeTab = "chat"; } await toBox(); }
}

/** What the frame asks while the page still starts waits: hello() opens the last project, and that would close the question again. */
const early = [];
function onFrame(name, a) {
  if (!S.ready && (name === "open.ask" || name === "notify.click" || name === "trust.ask")) return void early.push([name, a]);
  if (name === "win.state") { S.win = { focused: a.focused, max: a.max, full: a.full }; }
  else if (name === "code.state") { S.codeState[a.project] = a.state; if (a.state === "gone") S.asks = S.asks.filter((q) => q.project !== a.project || !q.done); }      // the bridge's: the frame ends VS Code's own
  else if (name === "code.ask") { ask(a); nextTick(() => { if (asking.value?.id !== a.id || document.getElementById("ask-h")) frame().call("code.asked", { id: a.id }); }); }
  else if (name === "code.ask.end") S.asks = S.asks.filter((q) => q.id !== a.id);
  else if (name === "code.bell") { if (a.bell) S.bell = { project: a.project, ...a.bell }; else if (S.bell?.project === a.project) S.bell = null; }
  else if (name === "code.dim") S.dim[a.project] = a.on;
  else if (name === "code.bar") S.codeBar[a.project] = a;
  else if (name === "code.limits") settingsPage("AI");
  else if (name === "code.room") S.codeRoom = { ...a, at: Date.now() };
  else if (name === "code.layout") S.codeParts[a.project] = { side: a.side, panel: a.panel };
  else if (name === "preview.state" && a.page) onPage(a);
  else if (name === "preview.state") Object.assign(S.pv, { url: a.url, loading: a.loading, error: a.error || "", errors: a.errors || [], mine: a.app !== false });
  else if (name === "notify.click") { bring(a.chat, a.project).then(toBox); }
  else if (name === "key") a.name === "esc" ? talkEsc() : run(a.name);
  else if (name === "open.ask") offer(a);
  else if (name === "close.ask") askClose(a);
  else if (name === "trust.ask") openProject(a.project, "project");   // "Manage" in Restricted Mode: the answer is given in Manage project
  else if (name === "host.state") { S.host = a.ok ? "" : a.t || ""; if (!a.ok && !a.slow) link.lost(); }
}

/** A folder can hold commands that start by themselves: before anything of it runs, he says whether he trusts it. Asked once when
    the project is opened; Esc leaves it unasked (nothing of the folder runs) until he opens the project again. */
const trustAsked = new Set(), unasked = (p) => p.repos.filter((r) => !r.trust && !r.missing).map((r) => `${p.id} ${r.id} ${r.dir || ""}`);
function askTrust() {
  const p = project.value;
  if (!S.ready || p.none || S.dialog || unasked(p).every((k) => trustAsked.has(k))) return;      // a repo added later is asked about at once
  S.dialog = { name: "trust", project: p.id };      // when anything else closes it (a new project opens its first chat), it comes back
}
export const trustSeen = (id) => { const p = S.projects.find((x) => x.id === id); if (p) unasked(p).forEach((k) => trustAsked.add(k)); };
export const setTrust = (id, yes, repo) => act("project.trust", { id, yes, ...(repo ? { repo } : {}) });
/** "Allow changes" above the box: with one folder it is the one question, with several he says it on the project's page. */
export function allowChanges(pid) { const l = S.projects.find((p) => p.id === pid)?.repos || []; if (l.length === 1 && l[0].trust !== "yes" && !l[0].missing) S.dialog = { name: "trust", project: pid, repo: l[0].id }; else go("project"); }
/** What Kural may do in one folder. A folder he hasn't trusted asks for that first: without it Kural only reads there. */
export function setAccess(pid, repo, access) {
  if (S.projects.find((p) => p.id === pid)?.repos.find((r) => r.id === repo)?.trust !== "yes") S.dialog = { name: "trust", project: pid, repo, access };
  else return setProject(pid, { repos: [{ id: repo, access }] });
}

/** He closes the window while chats work. The frame waits for exactly one answer: the watcher below sends it however the box goes. */
function askClose({ chats, unsaved = false }) {
  if (S.dialog?.name === "close") Object.assign(S.dialog, { chats, unsaved });
  else S.dialog = { name: "close", chats, unsaved };
}
export function answerClose(how) {
  if (S.dialog?.name !== "close") return;
  S.dialog.how = how; S.dialog = null;
}

/** The same folder: a slash at its end doesn't count, and on Windows neither does C or c, / or \. */
export const sameFolder = (a, b) => { const l = [a, b].map((f) => { f = (f || "").replace(/(.)[\\/]+$/, "$1"); return S.os === "win" ? f.replaceAll("/", "\\").toLowerCase() : f; }); return l[0] === l[1]; };
/** A folder that VS Code or the command line wants and that is no project: offer to make one of it. */
function offer({ folders = [], files = [], workspaces = [], missing = [] }) {
  const under = (f) => f.replace(/[\\/][^\\/]*$/, "");
  if (missing.length) toast(missing.length === 1 ? `${missing[0]} isn’t there.` : `These aren’t there: ${missing.join(", ")}.`);
  // a file of a project he has: that project, with the file in Code
  const of = files.length && !folders.length && S.projects.find((p) => inRepo(files[0], p.repos, S.os));
  if (of) return void openProject(of.id).then(() => openFiles(files));
  const list = folders.length ? folders : [...workspaces, ...files].slice(0, 1).map(under);
  if (!list.length) return;
  // a folder that is a project already, or is in one, opens it without a question
  const holds = (p, f) => p.repos.some((r) => sameFolder(r.dir, f));
  const has = (list.length === 1 && S.projects.find((p) => sameFolder(p.folder || p.top, list[0]))) || S.projects.find((p) => list.every((f) => holds(p, f)))
    || (list.length === 1 && S.projects.find((p) => p.repos.length > 1 && p.repos.every((r) => sameFolder(under(r.dir), list[0]))));
  if (has) return void openProject(has.id);
  go(front() === "code" ? "code" : "chat");
  S.dialog = { name: "open", folders: list, files };
}
/** Files by their whole path, in Code of the project he is in. One that belongs to no folder of it is left out. */
export async function openFiles(files) { const pid = S.projectId, repos = S.projects.find((p) => p.id === pid)?.repos || []; for (const f of files.map((x) => inRepo(x, repos, S.os)).filter(Boolean)) if (S.projectId === pid) await openFile(f); }

// ---------- moving around. page: chat | code | board | project | settings
let came = "chat";
export function go(page) {
  if (page === "board" && !BOARD) page = "chat";
  if (page === "code" && !S.projectId) page = front() === "code" ? "chat" : front();      // Code is a project's: without one it would be an empty page
  S.menu = null; S.dialog = null; S.list = false; S.quick = null;
  if (floats(page)) { if (!floats(S.page)) S.under = S.page; }
  else if (page === "chat" || page === "code") {
    came = page; const stays = page === "code" && front() === "code";      // already in Code: the host must not open the first change
    if (S.projectId && S.ready && !stays) call("project.set", { id: S.projectId, set: { lastPage: page } });
  }
  S.page = page;
}
export const back = () => go(floats(S.page) ? S.under : came);
/** The Welcome page, any time: the projects stay in the tabs, none of them is the one shown. */
export const welcome = () => go("welcome");
/** git clone, then the new folder is a project. -> "" or the sentence why not. */
/** away: he hid the box. When he is at work in a project by then, the new one gets its tab and a line, and he is not taken away from what he types. */
export async function clone(url, into, away = () => false) {
  const r = await call("project.clone", { url, into });
  if (!r.ok) return r.why === "stopped" ? "" : r.t || "That didn’t work.";
  try { localStorage.setItem("kural.cloneInto", into); } catch { /* no store: asked again */ }
  if (!away() || !S.projectId || !/chat|code/.test(front())) await addProject([r.folder]);
  else { const p = await act("project.add", { folders: [r.folder] }); if (p.ok) toast(`${r.folder.split(/[\\/]/).filter(Boolean).at(-1)} is cloned`, () => openProject(p.id, "chat"), "Open"); }
  return "";
}
export const settingsPage = (n) => { S.settingsPage = n; go("settings"); };
/** A page of Settings, at one row of it, marked for a moment. */
/** Settings > Plugins with this one of Claude's open: a skill or a connector came with it. */
export const showPlugin = (name) => { S.showPlugin = name; settingsPage("Plugins"); };
export const settingsRow = (page, row) => { if (row === "Keyboard shortcuts") S.showKeys = true; S.settingsFind = { row, n: (S.settingsFind?.n || 0) + 1 }; settingsPage(page); };
export const quick = (o = {}) => { S.menu = null; S.quick = o; };
export function show(what, wide = false) { S.menu = null; if (S.page !== "chat") go("chat"); S.right = what; S.wide = !!what && wide; }
/** keys: he pressed Review with the keyboard: it goes into the changes, else the way there leads through every other chat on the screen. */
export const review = async (id = S.chatId, keys = false) => {
  if (id !== S.chatId) await openChat(id);
  if (front() === "code") { S.hid = false; S.codeTab = "changes"; } else show("changes", true);   // on Code he stays on Code
  for (let i = 0; keys && i < 20; i++) { await new Promise((r) => setTimeout(r, 50)); const at = document.querySelector(".chg .fl .row.on, .chg .fl .row, .chg .fh button"); if (at) return void at.focus({ focusVisible: true }); }
};

// words or chips he hasn't sent yet: the host's list hears of them a moment later, the box has them now
const holds = (d) => !!(d && (d.text?.trim() || d.chips?.some((c) => !c.in)));
// the open chats that hold something. By way of a text, so a key he types changes nothing here: the list of thousands of chats was made anew for every letter
const full = computed(() => Object.keys(S.open).filter((id) => S.open[id]?.items.length || holds(S.open[id]?.draft)).join()), filled = computed(() => new Set(full.value.split(",")));
const isEmpty = (m) => m.title === "New chat" && !m.wrote && m.status === "idle" && !m.sub && !S.going[m.id] && !filled.value.has(m.id);
export const listed = (pid) => chatsOf(pid).filter((c) => !isEmpty(c));

export async function openProject(id, page) {
  const p = S.projects.find((x) => x.id === id);
  if (!p) { S.projectId = ""; S.chatId = ""; S.right = null; S.spares[""] ||= blank({ ...last(), at: Date.now() }); if (!floats(S.page)) go("chat"); return; }
  reopen(p);
  S.projectId = id;
  const l = chatsOf(id), row = rowsOf(id), want = P.active(row).on || (l.some((c) => c.id === p.lastChat) && p.lastChat) || l.find((c) => !isEmpty(c))?.id || l[0]?.id;
  go(page || p.lastPage || "chat");      // a project opens where he was in it
  if (want) P.open(row, want); sync();
  if (want) { if (!S.open[want]) await load(want); see(); }
  else { S.spares[id] ||= blank({ ...last(), project: id, at: Date.now() }); await newChat(); }
}

/** side: "right" or "down" of the active pane, in a pane of its own. Else beside the tab he looks at, or where it is open already. */
export async function openChat(id, page, side) {
  const m = S.chats[id]; if (!m) return;
  if (m.parent) return openAgent(m.parent, id, page);
  delete S.inner[id];      // its tab, a notice, the list: always the leading chat itself
  S.projectId = m.project;
  reopen(S.projects.find((p) => p.id === m.project));
  const l = rowsOf(m.project), on = S.chats[P.active(l).on];
  if (!side || !P.split(l, l.at, side, id)) P.open(l, id, { instead: on && isEmpty(on) ? on.id : "" });
  sync(); go(page || (S.page === "code" ? "code" : "chat"));
  if (!S.open[id]) await load(id);
  see();
}

/** An agent's own chat, in the place of the chat that leads it. */
export async function openAgent(lead, id, page) {
  if (!S.chats[id] || !S.chats[lead]) return;
  if (S.chatId !== lead || (page && page !== S.page)) await openChat(lead, page);
  S.inner[lead] = id; if (!S.open[id]) await load(id); see(); await nextTick(); S.focusBox++;
}
/** Back to the leading chat. By a key: to the agent's line, where he came from. */
export async function leaveAgent(lead = S.chatId, key = false) {
  const was = S.inner[lead]; if (!was) return; delete S.inner[lead]; see(); await new Promise((r) => setTimeout(r));      // the box of the leading chat takes the keyboard first
  const row = key && document.querySelector(`.cp.act [data-agent="${CSS.escape(was)}"]`); if (row) row.focus({ preventScroll: true }); else S.focusBox++;
}
/** One of them, or without `agent` all that a chat has. What they did stays. */
export const stopAgents = (chat, agent) => act("agents.stop", { chat, ...(agent ? { agent } : {}) });
export const goAgents = (chat) => act("agents.go", { chat }).then(answered);

/** A click on a notification or on a tab with a number: the chat ends up in sight, whatever covered it, and a waiting card with it. */
export async function bring(id, pid) {
  const m = id && S.chats[id], p = m && S.projects.find((x) => x.id === m.project);
  if (m) await openChat(id, m.project === S.projectId ? undefined : p?.lastPage === "code" ? "code" : "chat");
  else if (pid) await openProject(pid);
  else return;
  if (S.page === "code") { S.hid = false; S.codeTab = "chat"; } else if (S.narrow || S.wide) { S.right = ""; S.wide = false; }
  // the talk goes back to his old place first; the card after that
  requestAnimationFrame(() => requestAnimationFrame(() => [...document.querySelectorAll(".cp.act .sbox .asks")].find((e) => e.offsetParent)?.scrollIntoView({ block: "nearest" })));
}

/** An empty chat of the project that is there already is used again, so they don't pile up. */
const making = new Map();   // project -> the chat that is being made
export function newChat(o = {}) {
  const pid = S.projectId;
  if (!pid) return Promise.resolve();
  // (one is being made this moment: it takes the role along that he chose meanwhile)
  if (making.has(pid)) return o.role ? making.get(pid).then((id) => (id && setChat(id, { role: o.role }), id)) : making.get(pid);
  const put = typedMeanwhile(); making.set(pid, make(pid, o).finally(() => making.delete(pid)).then((id) => (put(id), id), (e) => { put(); throw e; })); return making.get(pid);
}
/** Ctrl T, and he types at once: until the new chat is there (a tenth of a second, more on a busy computer) his words would go into the old one. They are kept for the new one. */
function typedMeanwhile() {
  let t = "", sent = ""; const from = S.chatId, on = new AbortController(), key = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !(e.target === document.body || e.target?.closest?.("[data-box]"))) return;      // (the body: the old box is gone, the new one not there yet)
    if (e.key.length === 1) t += e.key; else if (e.key === "Backspace" && t) t = t.slice(0, -1); else if (e.key !== "Enter") return;
    else if (e.shiftKey) t += "\n"; else if (!sent && t.trim()) { sent = t; t = ""; }      // (Enter: it goes out as soon as the chat is there. What he types after it is the next message)
    e.preventDefault(); e.stopPropagation();
  };
  addEventListener("keydown", key, { capture: true, signal: on.signal });
  return (id) => setTimeout(async () => {      // (a moment later: the keyboard is in the new box then)
    on.abort(); const c = S.open[id], to = c || S.open[from]; if (!to || !(sent + t)) return;
    if (!c || !sent) return setDraft(to, to.draft.text + sent + (sent && t ? "\n" : "") + t);
    setDraft(c, c.draft.text + sent); S.sends = id; await nextTick(); S.sends = ""; if (t) setDraft(c, c.draft.text + t);
  }, 20);
}
const chosen = () => { try { return localStorage.getItem("kural.model") || ""; } catch { return ""; } };
/** The model of the next new chat, and with it how hard it works: as he chose it last. */
export const lastModel = () => chosen() || usual() || "";
const note = (k, v) => { try { if (v) localStorage.setItem(`kural.${k}`, v); else localStorage.removeItem(`kural.${k}`); } catch { /* no store: the next chat takes the usual one */ } }, noted = (k) => { try { return localStorage.getItem(`kural.${k}`) || ""; } catch { return ""; } };
const lastMode = () => (S.prefs.mode === "auto" ? "auto" : "agent"), last = () => ({ mode: lastMode(), model: lastModel(), effort: noted("effort"), ultra: !!noted("ultra") });
/** Ultracode works with the highest usual effort; off again, the chat works as before it. */
export function setUltra(c, on, now, top) {
  if (on && ORDER.indexOf(now) < ORDER.indexOf(top)) { note("effort.was", c.effort || "none"); return setChat(c.id, { ultra: true, effort: top }); }
  const was = noted("effort.was"); note("effort.was", ""); return setChat(c.id, { ultra: on, ...(!on && was && now === top ? { effort: was === "none" ? "" : was } : {}) });
}
/** Nothing was sent in it yet; words he only typed so far don’t count. */
const unused = (c) => (S.open[c.id] ? c.status === "idle" && !S.going[c.id] && !S.open[c.id].items.length : isEmpty(c));
/** Chats that are still empty take the usual model when it becomes another one (ais.js), as long as he never chose one. Those of a role keep the role’s. */
function follow() {
  const m = usual(); if (!S.ready || m === null || chosen()) return; const other = (c) => !c.role && (c.model || "") !== m;
  for (const c of Object.values(S.chats)) if (!c.parent && unused(c) && other(c)) setChat(c.id, { model: m }, false); for (const c of Object.values(S.spares)) if (other(c)) c.model = m;
}
/** He chose Agent or Auto: the new chats that already wait, here and in other projects, start in it too. Plan stays where he chose it, and what he typed in Agent never becomes Auto by itself. */
function alike(but, mode) {
  for (const c of Object.values(S.chats)) if (c.id !== but && !c.parent && c.mode !== mode && c.mode !== "plan" && (isEmpty(c) || (mode === "agent" && unused(c)))) setChat(c.id, { mode }, false);
  for (const c of Object.values(S.spares)) if (c.mode !== "plan") c.mode = mode;
}
/** role: who answers. its: the model that goes with the role, when he chose another one than the role brings. */
async function make(pid, { mode, model, effort = noted("effort"), ultra = !!noted("ultra"), draft, folder, side, role = "", its }) {
  const as = (id) => { if (role !== (S.chats[id]?.role?.id || "")) setChat(id, { role, ...(its ? { model: its } : {}) }, false); };      // after the model: the one of the role comes with it
  model ||= lastModel(); const row = rowsOf(pid), free = (id) => { const p = P.paneOf(row, id); return !p || (!side && p === P.active(row)); };      // an empty one in another pane stays there
  const old = !draft && chatsOf(pid).find((c) => isEmpty(c) && free(c.id));
  const hard = (c = {}) => ({ ...(c.id && c.mode !== (mode || lastMode()) ? { mode: mode || lastMode() } : {}) /* an empty chat used again is a new one: Plan isn’t kept */, ...(effort !== (c.effort || "") ? { effort } : {}), ...(ultra !== !!c.ultra ? { ultra } : {}) });
  if (old) { await openChat(old.id, undefined, side); const h = hard(S.chats[old.id]); if (folder || Object.keys(h).length || (model && model !== S.chats[old.id].model)) setChat(old.id, { ...(folder ? { folder } : {}), ...(model ? { model } : {}), ...h }, false); as(old.id); return old.id; }
  const r = await act("chat.new", { project: pid, ...(mode ? { mode } : {}), ...(draft ? { draft } : {}) });
  if (!r.ok) return;
  if (!S.chats[r.id]) S.chats[r.id] = { id: r.id, project: pid, title: "New chat", status: "idle", sub: "", at: Date.now(), made: Date.now(), seen: true, folder: folder || "", pinned: false };
  if (S.projectId !== pid) return r.id;
  const on = S.chats[P.active(row).on]; if (!side || !P.split(row, row.at, side, r.id)) P.open(row, r.id, { instead: on && isEmpty(on) ? on.id : "" });
  sync(); await load(r.id);
  if (folder || model || effort || ultra) setChat(r.id, { ...(folder ? { folder } : {}), ...(model ? { model } : {}), ...hard() }, false);
  as(r.id); return r.id;
}

// ---------- the open chats: rows of tabs in panes (core/panes.js has the rules)
const kept = (pid) => `kural.chats.${pid}`, mine = (pid) => (id) => S.chats[id]?.project === pid && !S.chats[id].parent;
/** The rows of a project, as they were the last time. */
export function rowsOf(pid) {
  if (!S.rows[pid]) { let was = null; try { was = JSON.parse(localStorage.getItem(kept(pid))); } catch { /* none remembered */ } S.rows[pid] = P.tidy(was, mine(pid)); }
  return S.rows[pid];
}
/** "The chat" of the whole app is the one of the active pane. */
function sync() { S.chatId = S.projectId ? P.active(rowsOf(S.projectId)).on : ""; }
/** f changes the rows of the project he is in; the box of the pane that is active then gets the keyboard. */
function rows(f, keys = true) { if (!S.projectId) return; const r = f(rowsOf(S.projectId)); sync(); see(); if (keys) { S.focusBox++; nextTick(() => S.focusBox++); /* and once more when a box that is new or shows another chat now is there */ } return r; }
export const paneFocus = (id) => { const l = S.rows[S.projectId]; if (l && l.at !== id) rows(() => P.focus(l, id), false); };
export const stepTab = (d) => rows((l) => P.step(l, d));
/** Only off its row: what works goes on, and it is in the list of chats. Without a chat left there is a new one. */
export async function closeTab(id = S.chatId) {
  const l = rowsOf(S.projectId); if (P.tabs(l).length === 1 && S.chats[id] && isEmpty(S.chats[id])) return;
  if (P.tabs(l).length === 1) S.spares[S.projectId] ||= blank({ ...last(), project: S.projectId, at: Date.now() });
  rows(() => P.close(l, id)); if (!P.tabs(l).length) { await newChat(); S.focusBox++; }
}
export const closeOtherTabs = (id = S.chatId) => rows((l) => P.closeOthers(l, id));
export async function reopenTab() { const l = rowsOf(S.projectId), on = S.chats[S.chatId], id = P.reopen(l, (x) => !!S.chats[x]); if (!id) return; if (on && isEmpty(on) && P.paneOf(l, on.id) === P.paneOf(l, id)) P.remove(l, on.id); rows(() => {}); }
export const moveTab = (id = S.chatId) => rows((l) => P.across(l, id));
/** The chat gets a pane of its own beside the one it is in. Is it the only one there, a new chat opens beside it. */
export async function splitTab(side = "right", id = S.chatId) {
  const l = rowsOf(S.projectId), p = P.paneOf(l, id); if (!p) return; if (P.panes(l).length >= P.MAX) return toast("Four chats beside each other are the most.");
  if (p.tabs.length > 1) { rows(() => P.split(l, p.id, side, id)); S.focusBox++; return; }      // the keyboard goes with the chat: out of the search box it went back to the box that is another chat's now
  P.focus(l, p.id); sync(); await newChat({ side }); S.focusBox++;
}
/** Where he let go of it: {pane, side} | {pane, i?}. Also a chat out of the list, which may not be open yet. */
export const landTab = (id, to) => rows((l) => { if (to.side) return P.split(l, to.pane, to.side, id); if (!P.paneOf(l, id)) { P.focus(l, to.pane); P.open(l, id); } P.move(l, id, to.pane, to.i); });

/** The box of a project without a chat: the chat is made when he sends. */
async function begin(c, text, chips, o) {
  const side = S.right, id = await newChat({ mode: c.mode, model: c.before ?? c.model, effort: c.effort, ultra: c.ultra, ...(c.role ? { role: c.role.id, ...(S.roles.find((r) => r.id === c.role.id)?.model === c.model ? {} : { its: c.model }) } : {}), draft: { text, chips: chips.filter((x) => x.k !== "open") } });
  if (!id || !S.open[id]) return toast("Kural can’t start a chat here yet. Your words stay in the box.");
  delete S.spares[c.project]; if (c.device) await act("chat.set", { id, set: { device: c.device } });
  if (S.chatId === id) S.right = side;      // the box he sent from is this chat now
  return send(S.open[id], text, chips, o);
}

// ---------- in a chat
/** his: he chose it, so the next chats take this model (and effort) too. */
export function setChat(id, set, his = true) {
  if (set.model && his) try { localStorage.setItem("kural.model", set.model); } catch { /* no store: the next chat takes the default */ }
  if (his) for (const k of ["effort", "ultra"]) if (k in set) note(k, set[k] && String(set[k]));
  if (his && ["agent", "auto"].includes(set.mode)) { S.prefs.mode = set.mode; /* (the host keeps it) */ alike(id, set.mode); }
  if (id) return act("chat.set", { id, set }).then((r) => { if (!r.ok && "role" in set && r.t && ["ask", "gone"].includes(r.why)) toast(r.t); return r; });
  if (his && ["agent", "auto"].includes(set.mode)) call("prefs.set", { set: { mode: set.mode } });
  Object.assign(S.spares[S.projectId] || {}, set);   // no chat yet: it takes these along when it is made
}
export const rename = (id, title) => title.trim() && setChat(id, { title: title.trim() });
export const pinChat = (id) => setChat(id, { pinned: !S.chats[id]?.pinned });
export function moveChat(id, folder) {
  if (S.chats[id]?.pinned && folder) toast(`Moved to “${folder}”. It is no longer pinned.`);
  return setChat(id, { folder, pinned: false });
}
export function setDraft(c, text, chips) {
  c.draft = { text: text ?? c.draft.text, chips: chips ?? c.draft.chips };
  if (c.id) drafts.changed(c.id, () => S.open[c.id]?.draft || c.draft);
}
/** The same thing a second time is no second thing. */
export const addChip = (c, chip) => c.draft.chips.some((x) => JSON.stringify(x) === JSON.stringify(chip)) || setDraft(c, c.draft.text, [...c.draft.chips, chip]);
export const dropChip = (c, i) => setDraft(c, c.draft.text, c.draft.chips.filter((_, j) => j !== i));

let goes = 0; const LATE = 400, taken = (id, f) => { const l = S.going[id], n = l ? l.findIndex(f) : -1; if (n < 0) return; l.splice(n, 1); if (!l.length) delete S.going[id]; };
/** o: {by: "voice"} when he said it */
export async function send(c, text, chips = [], o = {}) {
  if (!c.id && !c.project) return openFolder();   // no folder yet: ask for it, the words stay in the box
  if (!c.id) return begin(c, text, chips, o);
  // only a message from the chat box empties it. A button that sends (Fix it, Fix them ...) says keep: what he typed stays
  const was = { text: c.draft.text, chips: c.draft.chips };
  const hangs = unsent.has(c.id); if (!o.keep) { drafts.sent(c.id); c.draft = { text: "", chips: [] }; }
  // the host hangs: the message stands in the chat as waiting. It takes its own place when the host has it (onEvent), or is in the box again
  const id = c.id, i = { id: `going${++goes}`, k: "me", t: text, chips }, at = Date.now(), late = setTimeout(() => { (S.going[id] ||= []).push(i); if (!o.keep) unsent.sent(id, { key: i.id, t: text, chips, at, dn: c.dn || 0 }); }, hangs ? 0 : LATE);
  const r = await act("chat.send", { id, text, chips, ...(o.by && !c.parent ? { by: o.by } : {}), ...(o.keep ? { keep: true } : {}) });
  clearTimeout(late); taken(id, (x) => x.id === i.id);
  if (!r.ok && !o.keep) { const n = c.draft; setDraft(c, [was.text, n.text].filter(Boolean).join("\n\n"), [...was.chips, ...n.chips]); unsent.draft(id, c.draft, c.dn); }      // (what he typed meanwhile stays)
  unsent.took(id, i.id);
  return r;
}
export const queue = (c, item, text, chips) => act("chat.queue", { id: c.id, item, ...(text ? { text } : {}), ...(chips ? { chips } : {}) });
// files that usually hold a password: they are asked about, and only their names are shown
export { mayHold } from "../../../protocol/secrets.mjs";
export const stop = (c) => (c.parent ? stopAgents(c.parent, c.id) : act("chat.stop", { id: c.id }));
export const stopCmd = (c, item) => act("chat.stopCmd", { id: c.id, item });
export const goOn = (c) => act("chat.goOn", { id: c.id }).then(answered);
export const answer = (c, item, key, words, held) => act("chat.answer", { id: c.id, item, key, ...(words ? { words } : {}), ...(held ? { held } : {}) }).then(answered);
export const pickAnswers = (c, item, answers) => act("chat.pick", { id: c.id, item, answers }).then(answered);
export const build = (c, item) => act("chat.build", { id: c.id, item }).then(answered);
/** backTo and resend: {ok: false, why: "ask", files} when the files of later answers changed. The caller asks, then calls again. */
export const backTo = (c, item, files, force) => act("chat.backTo", { id: c.id, item, ...(files ? { files } : {}), ...(force ? { force } : {}) });
export const resend = (c, item, text, files, force, chips) => act("chat.resend", { id: c.id, item, text, ...(chips ? { chips } : {}), ...(files ? { files } : {}), ...(force ? { force } : {}) });
/** item: up to there; none: the whole chat. Like backTo: {ok: false, why: "ask", files} when files changed after that point. */
export async function fork(c, item, files, force) {
  const r = await act("chat.fork", { id: c.id, ...(item ? { item } : {}), ...(files ? { files } : {}), ...(force ? { force } : {}) });
  if (r.ok && r.id) await openChat(r.id);
  return r;
}
/** Words to the clipboard; false when nothing would take them. */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no permission: the old way */ }
  const e = Object.assign(document.createElement("textarea"), { value: text, style: "position:fixed;opacity:0" }), was = document.activeElement; document.body.append(e); e.select(); let ok = false; try { ok = document.execCommand("copy"); } catch { /* neither */ } e.remove(); was?.focus?.(); return ok;
}
export async function deleteChat(id) {
  const m = S.chats[id]; if (!m) return;
  const title = m.title, l = S.rows[m.project], at = l && P.placeOf(l, id), r = await act("chat.delete", { id });
  if (r.ok) toast(`Deleted “${title}”`, async () => { await act("chat.undelete", { id }); if (l) P.putBack(l, at); openChat(id); });
}
export const setFolders = (folders, pid = S.projectId) => act("chat.folders", { project: pid, folders });
/** Every chat and chat folder of a project; the dialog has asked. What could not go stays and is said. */
export async function clearChats(pid) {
  const r = await act("chat.clear", { project: pid }); if (!r.ok) return;
  toast(r.left ? `${r.left} ${r.left === 1 ? "chat" : "chats"} could not be deleted. The chat folders stay.` : `All chats of ${S.projects.find((p) => p.id === pid)?.name || "this project"} are deleted`);
}
/** A chat folder goes, its chats stay; Undo brings both back. */
/** A folder taken out of the project: at once, and Undo puts it back as it was. */
export async function takeOut(pid, repo) {
  const name = repoName(repo, pid); if (!(await act("project.removeRepo", { id: pid, repo })).ok) return;
  toast(`Took ${name} out of the project.`, () => act("project.putBack", { id: pid, repo }));
}
export async function deleteFolder(f, pid = S.projectId) {
  const before = [...(S.projects.find((p) => p.id === pid)?.folders || [])], in_ = listed(pid).filter((c) => c.folder === f);
  await setFolders(before.filter((x) => x !== f), pid); in_.forEach((c) => setChat(c.id, { folder: "" }));
  toast(`The folder “${f}” is deleted, its chats are kept`, async () => { await setFolders(before, pid); in_.forEach((c) => setChat(c.id, { folder: f })); });
}
export const leftOf = (r) => `${r.left[0].t}${r.left.length > 1 ? ` The same in ${r.left.length - 1} more file${r.left.length > 2 ? "s" : ""}.` : ""}`;
export async function undoFiles(c, o) {
  files();
  const r = filesDone(await act("changes.undo", { id: c.id, ...o }));
  if (r.left?.length) toast(leftOf(r));   // what stayed, and why: never silently
  return r;
}
export const redoFiles = (c, o) => (files(), act("changes.redo", { id: c.id, ...o }));

// ---------- projects
export async function askFolder(title = "Open a folder") {
  const r = await frame()?.call("ask.folder", { many: false, title });
  return r?.folders?.[0] || "";
}
/** A folder that isn't where it was: he shows its new place, the host looks whether it is the same repository. Without the program: a box in Manage project. */
export async function findRepo(pid, repo, dir = "", force = false) {
  const r = S.projects.find((p) => p.id === pid)?.repos.find((x) => x.id === repo); if (!r) return false;
  if (!dir && !S.app) { S.finding = repo; if (S.page !== "project") go("project"); return false; }
  const was = repoName(repo, pid); dir ||= await askFolder(`Find ${was}`); if (!dir) return false;
  const a = await act("repo.find", { id: pid, repo, dir, ...(force ? { force } : {}) }); if (a.why === "ask") { S.dialog = { name: "find", project: pid, repo, dir, t: a.t }; return false; }      // an older copy: he decides
  if (a.ok) { S.finding = ""; toast(`${dir.split(/[\\/]/).filter(Boolean).at(-1) || was} is found. Its chats go on there`); } return !!a.ok;
}
/** The system's folder dialog at once; in a plain browser a box for the path. */
export async function openFolder() {
  S.menu = null;
  if (!S.app) return void (S.dialog = { name: "project" });
  const folder = await askFolder();
  if (folder) await addProject([folder]);
}
export async function addProject(folders, name) {
  const r = await act("project.add", { folders, ...(name ? { name } : {}) });
  if (!r.ok) return false;
  await nextTick();
  if (S.projects.some((p) => p.id === r.id)) {
    await openProject(r.id, "chat");
    const early = S.spares[""]?.draft;   // what he wrote before there was a folder goes into its first chat
    if (chat.value && (early?.text || early?.chips.length)) { setDraft(chat.value, early.text, early.chips); delete S.spares[""]; S.focusBox++; }
  }
  return true;
}
export const setProject = (id, set) => act("project.set", { id, set });
/** No editor is started for it now. */
export const foldersAway = (p, state) => !!p.repos?.length && p.repos.every((r) => r.missing) && !["starting", "ready"].includes(state);
export const setTabs = (ids) => act("project.tabs", { ids });
// ---------- closing a project, and adding folders to it
/** Opening a closed project opens it again, also one he took off the list. */
function reopen(p) { if (p?.closed) { p.closed = p.off = false; setProject(p.id, { closed: false, off: false }); } }
/** Its tab goes, its apps stop, its Code ends; chats, folders and changes stay. Unsaved text is asked about first, and Cancel keeps all as it was. */
const closing = new Set();
export async function closeProject(id = S.projectId) {
  const p = S.projects.find((x) => x.id === id); if (!p || p.closed || closing.has(id)) return;
  closing.add(id); S.menu = null;
  try {
    const unload = async () => (await frame()?.call("code.unload", { project: id })) || { ok: true };
    let r = await unload();
    if (r.why === "dirty") {
      await openProject(id, "code");
      // the editor is shown a moment after the page: the question comes on top of it
      for (let i = 0; i < 50 && r.hidden; i++) { await new Promise((done) => setTimeout(done, 100)); r = await unload(); }
    }
    if (r.ok === false) { if (r.why !== "dirty" || r.hidden) toast(r.t); return; }
    // the tab beside it takes its place, as in a browser
    const row = tabbed.value.map((p) => p.id), i = row.indexOf(id), here = S.projectId === id;
    const next = row[i + 1] || row[i - 1] || "";
    if (!(await act("project.close", { id })).ok) return;
    delete S.codeState[id]; delete S.codeParts[id]; delete S.codeBar[id];
    const now = S.projects.find((x) => x.id === id); if (now) now.closed = true;
    if (here && S.projectId === id) await openProject(next, next ? undefined : "chat");
  } finally { closing.delete(id); }
}
/** One or several folders into the project, without leaving what he does. folders: dropped or given by a test; else the system's dialog. */
export async function addFolders(pid = S.projectId, folders) {
  const p = S.projects.find((x) => x.id === pid); S.menu = null; if (!p) return openFolder();
  if (!folders && !S.app) return void (go("project"));                     // without the program: Manage project has a box for the path
  folders ||= (await frame().call("ask.folder", { many: true, title: "Add folder to project" }))?.folders || [];
  const name = (f) => f.split(/[\\/]/).filter(Boolean).pop() || f, there = [], added = [];
  for (const f of folders) {
    if (S.projects.find((x) => x.id === pid)?.repos.some((r) => sameFolder(r.dir, f)) || added.some((a) => sameFolder(a, f))) there.push(name(f));
    else if ((await act("project.addRepo", { id: pid, folder: f })).ok) added.push(f);
  }
  if (there.length) toast(there.length === 1 ? `${there[0]} is already in this project.` : `Already in this project: ${there.join(", ")}.`);
  else if (added.length) toast(added.length === 1 ? `Added ${name(added[0])} to ${p.name}` : `Added ${added.length} folders to ${p.name}`);
}
/** Folders dragged from the file manager. */
export function dropFolders(e, pid = S.projectId) {
  const files = [...(e.dataTransfer?.files || [])], of = frame()?.pathOf; if (!files.length || !of || !pid) return;
  e.preventDefault(); addFolders(pid, files.map(of).filter(Boolean));
}

export const appStart = (p, app) => act("app.start", { project: p, app });
export const appStop = (p, app) => act("app.stop", { project: p, app });
export async function openFile(path, line, to, more) { const pid = S.projectId, r = await act("files.open", { project: pid, path, ...(line ? { line } : {}), ...(line && to > line ? { to } : {}), ...more }); if (r.ok && S.projectId === pid) { S.codeRoom = { project: S.projectId, at: Date.now() }; go("code"); } }
/** A file as an answer names it: whole, from its repository, or only the end of its way ("config.py"). Several can be meant: he is asked which. None: that is said. */
const WHOLE = /^([/~]|[a-z]:)/i;
export async function openNamed(named, line, to) {
  const pid = S.projectId, repos = S.projects.find((p) => p.id === pid)?.repos || [], w = inRepo(named, repos, S.os) || named.replace(/^(\.{1,2}\/)+/, "").replace(/(.)\/$/, "$1"), open = (path) => openFile(path, line, to);
  const at = repos.some((r) => r.id === w.split("/")[0]) ? w : repos.length === 1 && !WHOLE.test(w) ? `${repos[0].id}/${w}` : w, r = await call("files.open", { project: pid, path: at, ...(line ? { line } : {}), ...(line && to > line ? { to } : {}) });
  if (S.projectId !== pid) return; if (r.ok) { S.codeRoom = { project: pid, at: Date.now() }; return go("code"); }
  const l = /^(missing|path)$/.test(r.why) && !WHOLE.test(w) ? ((await call("files.find", { project: pid, q: w.split("/").pop(), max: 200 })).list || []).filter((f) => f.endsWith("/" + w)) : [];
  if (S.projectId !== pid) return; if (l.length === 1) return open(l[0]); if (l.length) return void (S.dialog = { name: "which", t: w, l, open });
  if (r.t) toast(r.why === "missing" ? `${w.split("/").pop()} isn't there.` : r.t);
}

// ---------- settings
let looks = 0;      // answers still to come: until then an older look must not come back over what he clicked since (Bigger, pressed quickly)
export const setLook = (set) => { Object.assign(S.look, set); applyLook(); looks++; return call("look.set", { set }).finally(() => looks--); };
export const setPrefs = (set) => { Object.assign(S.prefs, set); return call("prefs.set", { set }); };
export const theme = modeNow;
/** The whole window: -3 to 5 in half steps, 1.2 ^ level as VS Code counts. 0: normal size. The frame does it (watchers below). */
export const setZoom = (level) => { const z = Math.min(5, Math.max(-3, level)); if (z !== (S.look.zoom || 0)) setLook({ zoom: z }); };

// ---------- seeing, and where he is
function see() {
  for (const m of inSight().map((id) => S.chats[id]).filter(Boolean)) { clearNotice(m.id); if (!m.seen) { m.seen = true; call("chat.set", { id: m.id, set: { seen: true } }); } }
}
/** A chat he hasn't seen for a quarter of an hour, at rest and with no words of his in its box, leaves the page: the host has it, and it is read again when he comes back, as after a
 *  new connection. Else a day's chats all stay here, with some 4 KB for each thing in them. */
const seenAt = new Map(); export function rest(now = Date.now(), ms = 9e5) {
  const l = S.projectId && S.rows[S.projectId] ? P.panes(S.rows[S.projectId]).flatMap((p) => [p.on, S.inner[p.on]]) : [], here = new Set([...l, ...inSight(), S.chatId]);
  for (const id of Object.keys(S.open)) {
    const c = S.open[id]; if (here.has(id) || !seenAt.has(id) || c.status !== "idle" || c.commit || S.going[id] || loads.has(id) || drafts.isDirty(id) || c.draft?.text || c.draft?.chips?.length || !c.items.length) seenAt.set(id, now); else if (now - seenAt.get(id) >= ms) { delete S.open[id]; seqs.delete(id); }
  }
  for (const id of seenAt.keys()) if (!S.open[id]) seenAt.delete(id);
}
/** The right side of Chat belongs to the chat: a new one starts without it, and each keeps its own. A wide review is left behind. */
const sides = new Map();
function watchers() {
  watch(() => S.chatId, (id, was) => {
    if (was && id && S.rows[S.projectId] && P.panes(S.rows[S.projectId]).some((p) => p.on === was)) return;      // only another pane: the right side stays, and shows the chat he is in now
    if (was) sides.set(was, S.wide ? null : S.right);
    S.right = sides.get(id) || null; S.wide = false; offerPage(id);
  }, { flush: "sync" });
  watch(() => S.dialog, (d, was) => { if (was?.name === "close" && d !== was) window.kural.frame.call("win.close", { how: was.how || "keep" }); }, { flush: "sync" });
  watch(() => `${S.ready} ${usual()}`, follow);
  watch(() => S.look.zoom, (z) => frame()?.call("win.zoom", { level: z || 0 }));
  watch(() => S.ready, (on) => { if (on) for (const e of early.splice(0)) onFrame(...e); });
  watch(() => Object.entries(S.apps).flatMap(([p, l]) => l.filter((a) => a.state !== "run").map((a) => p + " " + a.id)).join("\n"), (l) => { for (const k of l.split("\n")) if (k) S.pv.stale[k] = true; });   // an app that stopped: its page is loaded again
  watch(() => S.projectId, (id, was) => { for (const k of trustAsked) if (k.startsWith(was + " ")) trustAsked.delete(k); });
  const yes = (p) => (p.repos || []).filter((r) => r.trust === "yes").map((r) => r.dir), told = new Map();      // an open editor follows his answer at once, whatever page shows
  watch(() => S.projects.map((p) => p.id + "\n" + yes(p).join("\n")), () => { for (const p of S.projects) { const l = yes(p), k = l.join("\n"), was = told.get(p.id); told.set(p.id, k); if (was !== undefined && was !== k) window.kural?.frame?.call("code.trust", { project: p.id, trust: l }); } }, { immediate: true });
  watch(() => [S.ready, S.projectId, S.dialog, project.value.repos?.map((r) => r.trust).join()], askTrust);
  watch(() => inSight().join(), see); setInterval(rest, 60000).unref?.();
  // every pane shows its chat: what isn't read yet is read. And the rows are kept for the next time
  watch(() => (S.ready && S.projectId && S.rows[S.projectId] ? P.panes(S.rows[S.projectId]).flatMap((p) => [p.on, S.inner[p.on]]).filter((id) => id && !S.open[id]).join() : ""), (l) => { for (const id of l.split(",")) if (S.chats[id]) load(id); });
  let soon = 0; const keep = () => { clearTimeout(soon); soon = 0; for (const [pid, l] of Object.entries(S.rows)) try { localStorage.setItem(kept(pid), JSON.stringify(l)); } catch { /* no store: they last until the window closes */ } down(); };
  watch(() => S.rows, () => { soon ||= setTimeout(keep, 300); }, { deep: true }); addEventListener("beforeunload", () => soon && keep());
  watch(() => S.chats[S.chatId]?.status, (s) => s === "run" && files());
  watch(() => [S.ready, S.projectId, S.chatId, front(), S.right, S.wide, inSight().join(), S.tight ? null : S.hid], ([ready, projectId, chatId, page, right, wide, shown, hid]) => {   // shown: the chats he can see, for the host
    if (ready && projectId) call("place.set", { set: { projectId, chatId, page, right, wide, shown: shown ? shown.split(",") : [], ...(hid === null ? {} : { hid }) } })      // a small window hides the column by itself: that is not kept;
  });
}
const front = () => (floats(S.page) ? S.under : S.page);

// ---------- pictures
/** A copy of a picture he sees (a data: address), into a folder he chooses. */
export async function savePicture(data, name) { const folder = await askFolder("Save the picture in"); if (!folder) return; const r = await act("picture.save", { data, name, folder }); if (r.ok) toast(`Saved as ${r.path.split(/[\\/]/).pop()}`); }
