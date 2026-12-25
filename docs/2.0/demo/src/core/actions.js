// Everything the app can DO, for buttons, keys, typed and spoken words. Owner: lead. The areas have their own files, all reachable as A.something:
//   jobs.js (chat), changes.js (keep, undo, commit, pull requests), agents.js (several agents, robot), memory.js (rules, memory), faults.js (when Kural can't go on)
import { S, fresh, save, load, project, files, chat, code, changed, repoOf, base } from "./store.js";
import { applyTokens } from "./colors.js";
import { runCommand } from "./shell.js"; import { runTerm } from "./terminals.js";
export * from "./jobs.js"; export * from "./changes.js"; export * from "./agents.js"; export * from "./memory.js"; export * from "./faults.js"; export * from "./draft.js"; export * from "./apps.js"; export * from "./terminals.js"; export * from "./touch.js"; export * from "./repair.js"; export * as Git from "./git.js"; export { default as TRY_SIDE } from "../data/try/code-side.js";

export const FAST = { v: 1 };                            // tests set FAST.v = 0.02
export const sleep = (ms) => { const e = S.epoch; return new Promise((r) => setTimeout(() => e === S.epoch && r(), ms * FAST.v)); };   // after a restart nobody wakes up any more
export const READ = { n: 0 };                            // Kural reads code aloud, line by line: a new number stops it
export const uid = () => Math.random().toString(36).slice(2, 8);
export const tick = (id) => { if (!S.tried[id]) { S.tried[id] = true; save(); } };
export const toast = (text, undo) => { S.toast = { text, undo, n: uid() }; const n = S.toast.n; setTimeout(() => { if (S.toast?.n === n) S.toast = null; }, 5000); };

// ---------- look
export function setLook(o) { Object.assign(S.look, o); if (o.accent) S.look.hue = null; applyLook(); save(); if (Object.keys(o).some((k) => k === "accent" || k === "hue")) tick("colour"); if (o.ui || o.code || o.size) tick("font"); if (o.mode) tick("mode"); }
export const mode = () => (S.look.mode === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : S.look.mode);
export function applyLook() {
  const r = document.documentElement, m = mode(); r.dataset.theme = m;
  applyTokens(r, S.look.hue ?? S.look.accent, m);
  r.style.setProperty("--ui", `"${S.look.ui}"`); r.style.setProperty("--code", `"${S.look.code}"`); r.style.setProperty("--z", S.look.size / 13);
}

// ---------- moving around. page: chat | code | board | project | settings
let from = "chat";                                       // where the work is: board, project and settings go back to it
export function go(page) {
  if (!["chat", "code", "board", "project", "settings"].includes(page)) page = page === "rules" || page === "memory" ? "project" : "chat";
  S.menu = null; S.dialog = null; S.list = false;
  if (page === "chat" || page === "code") { project.value.lastPage = from = page; }
  if (page === "settings" && S.page !== "settings") S.under = S.page;   // settings float over the page he is on
  S.page = page; if (page === "code") tick("code"); if (page === "board") tick("board");
}
export const back = () => go(S.page === "settings" ? S.under : from);
export const settingsPage = (n) => { S.settingsPage = n; go("settings"); };            // Look | AI | Connections | Voice | General
export const quick = (words = "", first = "") => { S.line.typed = words; S.line.first = first; S.line.pop = true; S.line.focus = Math.random(); };   // the Ctrl P box. first: "chats" puts chats on top
// the right side of Chat: "preview" | "changes" | null. In Code the same things are editor tabs: "@preview" and "@changes"
export function show(what, wide = false) { S.menu = null; if (S.page === "code") return what && openTab("@" + what); if (S.page !== "chat") go("chat"); S.right = what; S.wide = !!what && wide; }
export const review = (chatId = S.chatId) => { S.rev.commit = ""; if (chatId !== S.chatId) openChat(chatId); show("changes", true); };
export function openTab(path) { const c = code.value; if (!c.open.includes(path)) c.open.push(path); c.active = path; }
export function voice(v) { S.voice.on = v; S.toast = null; S.line.listening = false; if (!v) hush(); if (v) tick("voice"); }
export function openProject(id, page) {
  const p = S.projects.find((x) => x.id === id); if (!p) return;
  if (project.value) project.value.lastChat = S.chatId;
  S.projectId = id; S.chatId = S.chats.find((c) => c.id === p.lastChat && c.project === id)?.id || S.chats.find((c) => c.project === id)?.id || ""; S.terms[id] ||= []; S.cwd[id] ||= p.repos[0]?.id || ""; S.commits[id] ||= []; S.files[id] ||= {};
  if (!S.chatId) newChat(); go(page || (S.page === "board" ? p.lastPage : S.page === "code" ? "code" : p.lastPage) || "chat"); if (id !== "weld-cell") tick("switch");
}
export const pinProject = (id) => { const i = S.pins.indexOf(id); i < 0 ? S.pins.push(id) : S.pins.splice(i, 1); };   // a tab on top
export function openFile(path, from, to) {
  if (!files.value[path]) return false;
  const c = code.value; if (!c.open.includes(path)) c.open.push(path); c.active = path; c.closed = c.closed.filter((r) => r !== repoOf(path));
  go("code"); if (from) S.mark = { path, from, to: to || from, n: uid() }; else S.mark = null; return true;
}
export function closeFile(path) { const c = code.value, i = c.open.indexOf(path); if (i < 0) return; c.open.splice(i, 1); if (c.active === path) c.active = c.open[Math.max(0, i - 1)] || ""; }
export function setText(path, text) { const f = files.value[path]; if (f) f.text = text; }

// ---------- chats. A chat keeps its own draft, mode, model and waiting messages
export function newChat(title = "", folder = "", project_ = S.projectId) {
  const old = S.chats.find((c) => c.project === project_ && c.isNew && !c.items.length); if (old && !title) { S.chatId = old.id; return old; }   // never two empty ones
  S.chats.unshift({ id: uid(), project: project_, title: title || "New chat", folder, pinned: false, when: "today", at: "now", status: "idle", sub: "now", seen: true, draft: { text: "", chips: [] }, mode: "agent", model: "", queue: [], did: [], items: [], isNew: true }); S.chatId = S.chats[0].id; return S.chats[0];
}
export function openChat(id, page) { const c = S.chats.find((x) => x.id === id); if (!c) return; if (c.project !== S.projectId) openProject(c.project); S.chatId = id; c.seen = true; project.value.lastChat = id; if (S.wide) { S.right = null; S.wide = false; } go(page || (S.page === "code" ? "code" : "chat")); }
export const moveChat = (id, folder) => { const c = S.chats.find((x) => x.id === id); if (c) { c.folder = folder; c.pinned = false; tick("organise"); } };
export const pinChat = (id) => { const c = S.chats.find((x) => x.id === id); if (c) { c.pinned = !c.pinned; tick("organise"); } };
export const renameChat = (id, title) => { const c = S.chats.find((x) => x.id === id); if (c && title.trim()) c.title = title.trim(); };
export function deleteChat(id) { const i = S.chats.findIndex((x) => x.id === id), [c] = S.chats.splice(i, 1); if (S.chatId === id) { S.chatId = S.chats.find((x) => x.project === c.project)?.id || ""; if (!S.chatId) newChat(); } toast(`“${c.title}” is deleted`, () => { S.chats.splice(i, 0, c); if (c.project === S.projectId) S.chatId = c.id; }); }
export const addFolder = (name) => { const l = (S.chatFolders[S.projectId] ||= []); if (name.trim() && !l.includes(name.trim())) l.push(name.trim()); };

// ---------- terminal. where: "term" (Code form) or a chat item. Both use the same small shell.
export async function run(cmd, { repo, chatItem, pid = S.projectId } = {}) {
  if (!chatItem) { tick("terminal"); return runTerm(cmd, pid); }   // the terminals: terminals.js
  const dir = repo || S.cwd[pid] || "", sink = (l) => chatItem.out.push(l.s ?? l);
  const r = await runCommand(cmd, { dir, sink, pid }); if (chatItem) chatItem.state = r.running ? "run" : r.ok ? "ok" : "err"; tick("terminal"); return r;
}
export async function runInChat(cmd, repo) {
  const c = chat.value || newChat("Terminal"); if (S.page !== "chat" && S.page !== "code") go("chat");
  c.items.push({ k: "term", repo: repo || S.cwd[S.projectId], cmd, out: [], state: "run" }); const it = c.items[c.items.length - 1]; const r = await run(cmd, { repo: it.repo, chatItem: it, pid: c.project });
  if (!r.ok && r.why) { it.why = r.why; it.fix = r.fix; tick("fails"); kural(r.why.say, { inChat: c.id }); } return r;
}
export function stop(repo, cmd) { delete S.running[repo]; for (const c of S.chats) for (const i of c.items) if (i.k === "term" && i.repo === repo && i.state === "run" && (!cmd || i.cmd === cmd)) { i.state = "ok"; i.out.push("stopped"); } S.terms[S.projectId]?.push({ c: "dim", s: "stopped" }); }

// ---------- the Kural line speaks. The browser's own voice is used when sound is on.
let talk = 0, quiet = 0;
export function hush() { talk++; quiet++; READ.n++; try { speechSynthesis.cancel(); } catch {} if (S.line.who !== "idle" && !S.line.listening) Object.assign(S.line, { who: "idle", text: "", soft: "", chips: [] }); }
// o.inChat: the same words stand in the chat already, so without voice they are not shown twice
export async function kural(text, o = {}) {
  if (o.inChat && !S.voice.on && S.chatId === o.inChat && !S.dialog && (S.page === "chat" || S.page === "code")) { if (S.line.who !== "you") { hush(); Object.assign(S.line, { who: "idle", text: "", soft: "", chips: [], choices: [] }); } return; }
  const me = ++talk; S.line.listening = false; try { speechSynthesis.cancel(); } catch {}
  Object.assign(S.line, { who: "kural", text, soft: o.soft || "", chips: o.chips || [], choices: o.choices || [] });
  if (S.voice.on && S.line.sound && FAST.v === 1) try { const u = new SpeechSynthesisUtterance([text, o.soft].filter(Boolean).join(" ")); u.lang = "en-GB"; u.rate = S.voice.speed; const v = speechSynthesis.getVoices().find((x) => x.localService && /^en/.test(x.lang)); if (v) u.voice = v; speechSynthesis.speak(u); } catch {}
  await sleep(o.ms || Math.min(9000, 1400 + (text.length + (o.soft || "").length) * 52));
  if (me === talk && !o.stay && !S.line.choices.length) Object.assign(S.line, { who: "idle", text: "", soft: "", chips: [] });
}
// words appear one by one, as if the microphone heard them
export async function hear(text) { hush(); talk++; const me = quiet; Object.assign(S.line, { who: "you", listening: false, text: "", soft: "", chips: [], choices: [] }); const w = text.split(" "); for (let i = 0; i < w.length; i++) { await sleep(130); if (me !== quiet) return false; talk++; Object.assign(S.line, { who: "you", soft: "", chips: [], text: w.slice(0, i + 1).join(" ") }); } await sleep(380); setTimeout(() => { if (S.line.who === "you" && S.line.text === text) Object.assign(S.line, { who: "idle", text: "" }); }, 1200 * FAST.v); return me === quiet; }

// ---------- your own folder. Files stay in this page: nothing is saved, nothing is sent.
export const SKIP = /(^|\/)(node_modules|\.git|dist|build|out|target|__pycache__|\.venv|venv|\.next|coverage)(\/|$)/, BIN = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|7z|exe|dll|so|dylib|bin|woff2?|ttf|otf|mp[34]|wav|mov|jar|pyc|class|o|a|step|stl)$/i;
export async function importFolder(list) {   // list: File[] with webkitRelativePath
  const all = [...list].filter((f) => !SKIP.test(f.webkitRelativePath || f.name)), root = (all[0]?.webkitRelativePath || "folder").split("/")[0] || "folder", out = {}; let left = 0;
  const pick = all.filter((f) => !BIN.test(f.name) && f.size < 400000).slice(0, 1500); left = all.length - pick.length;
  for (const f of pick) { const t = await f.text(); if (!t.includes("\u0000")) out[f.webkitRelativePath || `${root}/${f.name}`] = { text: t, base: t }; }
  if (!Object.keys(out).length) { toast("Kural found no text files in that folder."); return null; }
  const id = "own-" + uid(); S.files[id] = out; S.projects.push({ id, name: root, color: (S.projects.length % 4) + 1, about: `${Object.keys(out).length} files from your computer. They stay in this page.`, shared: [], own: true, lastPage: "code", lastChat: "", repos: [{ id: root, kind: "Your folder", access: "edit" }] });
  const first = Object.keys(out).find((p) => /readme|main\.|index\.|app\./i.test(p)) || Object.keys(out)[0]; S.code[id] = { open: [first], active: first, closed: [], side: "files" }; S.chatFolders[id] = []; openProject(id, "code"); tick("own"); kural(`${root} is open.`, { soft: `${Object.keys(out).length} files.` }); return { id, left };
}
export function restart(stage = "app", how = "app") {     // how: "app" straight in | "old" update from 1.3 | "first" first start, no project yet
  const stay = JSON.parse(JSON.stringify({ look: S.look, os: S.os, tried: S.tried, narrow: S.narrow, guide: S.guide })); hush(); Object.assign(S, fresh(), stay, { epoch: S.epoch + 1, stage, first: how === "first", came: false });
  if (how === "first") { S.projects = [{ id: "none", none: true, name: "", color: 1, shared: [], lastChat: "", lastPage: "chat", repos: [] }]; S.chats = []; S.files.none = {}; S.chatFolders.none = []; S.projectId = "none"; newChat(); S.page = "chat"; }
}
export function boot() { load(); applyLook(); try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyLook); } catch {} }
export function addScanner() { openProject("line-scanner", "code"); }
