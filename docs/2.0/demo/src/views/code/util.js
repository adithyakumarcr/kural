// Small helpers for the Code form. The state itself lives in S (core/store.js); S.code[project] remembers where he was. Owner: code-edit, used by code-side too.
// An editor tab is a path, or "@preview" / "@changes" (no file). Use activeFile (a path or "") when you need a file, never code.value.active alone.
import { ref, reactive, computed, watch, toRaw } from "vue";
import { S, files, project, code, chat, changed, repoOf, base, access, didOf } from "../../core/store.js";
import * as A from "../../core/actions.js";
import { pytest } from "../../core/shell.js"; import { broken } from "../../core/broken.js";
import { ahead } from "./log.js";

// what the Code form remembers per project, next to open/active/closed/side from the store
// views: which sections are there. pane: which of them are open. staged: path -> the text as it was when he staged it (null = the file is deleted). dirs: empty folders
const DEF = () => ({ sideOpen: true, chatOpen: true, drawer: null, sideW: 262, chatW: 350, termH: 200, max: false, tab: "term", temp: "", diff: "", split: "", dirty: {}, langs: {}, tabs: {}, enc: {}, gone: [], dirs: [], staged: {}, clip: null, hist: [], msg: {}, terms: null, term: 0, at: "", stops: {},
  views: { editors: false, folders: true, outline: true, timeline: true, repos: true, changes: true, graph: true }, pane: { editors: true, folders: true, outline: false, timeline: false, repos: true, changes: true, graph: true, inst: true, rec: true }, shutRepos: [], shutGroups: [], only: null, branches: {}, pub: {}, find: { q: "", rep: "", more: false, cs: false, ww: false, re: false, det: false, inc: "", exc: "", opened: false, tree: false } });
export const rowH = computed(() => 22);
export const special = (p) => (p || "")[0] === "@", activeFile = computed(() => (files.value[code.value.active] ? code.value.active : ""));   // the file in front, "" when a page like @preview is there
// keys as VS Code writes them: ⇧⌘E on a Mac, Ctrl+Shift+E elsewhere
export const kb = (s) => { const a = s.split(" "), mac = S.os === "mac", N = mac ? { ctrl: "⌃", shift: "⇧", alt: "⌥", mod: "⌘", Del: "⌘⌫" } : { ctrl: "Ctrl", mod: "Ctrl", shift: "Shift", alt: "Alt", Del: "Delete" }, m = ["ctrl", ...(mac ? [] : ["mod"]), "shift", "alt", ...(mac ? ["mod"] : [])]; return [...m.filter((k) => a.includes(k)), ...a.filter((k) => !m.includes(k))].map((k) => N[k] || k).join(mac ? "" : "+"); };
// Room for the parts. From 1080 px on (a window of 1100) the side bar and the chat both stand beside the editor, from 740 px on ONE of them (the editor keeps its 420 px), below that they lie over it. view.w is measured by Code.vue
export const ROOM = { both: 1080, one: 740 }, view = reactive({ w: 0 }), room = computed(() => { const w = view.w || (S.narrow ? 700 : 1200); return w >= ROOM.both ? "both" : w >= ROOM.one ? "one" : "over"; });
export const sideFloats = computed(() => room.value === "over"), chatFloats = sideFloats;
// c.drawer: which one of the two is there when there is no room for both: "side", "chat", "" = he closed it, null = nothing chosen yet
const oneOf = () => { const c = code.value; return room.value === "over" ? c.drawer || "" : c.drawer ?? (c.sideOpen !== false ? "side" : c.chatOpen !== false ? "chat" : ""); };
export const sideOn = computed(() => (room.value === "both" ? code.value.sideOpen !== false : oneOf() === "side")), chatOn = computed(() => (room.value === "both" ? code.value.chatOpen !== false : oneOf() === "chat"));
watch(room, (v, o) => { const c = code.value; if (c && (v === "over" || o === "over")) c.drawer = null; });
// the three parts that the title bar can hide: layout.side() switches it, layout.side(true) opens it
export const layout = {
  side(v) { const c = ensure(), to = v ?? !sideOn.value; if (room.value === "both") c.sideOpen = to; else if (to) c.drawer = "side"; else if (sideOn.value) c.drawer = ""; }, panel() { S.termOpen = !S.termOpen; },
  chat(v) { const c = ensure(), to = v ?? !chatOn.value; if (room.value === "both") c.chatOpen = to; else if (to) c.drawer = "chat"; else if (chatOn.value) c.drawer = ""; },
};
export function ensure() {
  const c = code.value, d = DEF(); for (const k in d) if (c[k] === undefined) c[k] = d[k];
  if (project.value?.own && !c.seen) { c.seen = true; const up = parents(c.active), all = new Set(Object.keys(files.value).flatMap(parents)); if (all.size > 30) c.closed = [...all].filter((d) => !up.includes(d)); }
  return c;
}
export const parents = (p) => { const a = (p || "").split("/").slice(0, -1); return a.map((_, i) => a.slice(0, i + 1).join("/")); };
export const dirOf = (p) => p.split("/").slice(0, -1).join("/");
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// px on screen per CSS px of this element (the app is scaled with CSS zoom)
export const scaleOf = (el) => el.getBoundingClientRect().width / el.offsetWidth || 1;
export const inBox = (e, el) => { const r = el.getBoundingClientRect(), k = scaleOf(el); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, w: r.width / k, h: r.height / k }; };

// ---------- Git letters like in VS Code: M modified, U untracked, A added to the index
const isNew = (f) => f.base === "" && (f.text !== "" || f.isNew);
export const letter = (p) => { const f = files.value[p]; if (!f) return ""; const s = code.value.staged?.[p], t = onDisk(p); /* saved text, as in VS Code */ if (isNew(f)) return s === undefined ? "U" : s === t ? "A" : "M"; return t !== f.base || (s !== undefined && s !== f.base) ? "M" : ""; };
export const newOnes = computed(() => Object.keys(files.value).filter((p) => files.value[p].isNew && letter(p) === "U" && files.value[p].text === ""));
export const allChanged = computed(() => [...new Set([...changed.value, ...newOnes.value, ...Object.keys(code.value.staged || {}).filter((p) => files.value[p] && letter(p))])]);
const RANK = { M: 3, A: 2, U: 1 };
export const folderMark = computed(() => { const m = {}; for (const p of allChanged.value) { const l = letter(p); for (const d of parents(p)) if (!m[d] || RANK[l] > RANK[m[d]]) m[d] = l; } for (const g of code.value.gone || []) for (const d of parents(g.path)) m[d] = "M"; return m; });
/** What the Source Control view shows for one repo: index = Staged Changes, work = Changes. [{p, l, gone}] */
export function scm(repo) {
  return status(repo);   // core/git.js, one truth for the terminal and Source Control (code-side)
}
export const scmCount = computed(() => project.value.repos.reduce((n, r) => { const x = scm(r.id); return n + x.index.length + x.work.length; }, 0));
export { branchOf, published, syncing, onDisk } from "../../core/git.js"; import { branchOf, record, unrecord, log, status, onDisk, checkout as gitCheckout, sync as gitSync, push as gitPush, pull as gitPull, fetch as gitFetch } from "../../core/git.js";   // Git itself: core/git.js (code-side)
// The repo that the status bar, push and pull mean: the one of the file in front, or the one he chose in Source Control after that
export const activeRepo = computed(() => { const c = code.value, l = project.value.repos.map((r) => r.id); return l.includes(c.at) ? c.at : repoOf(activeFile.value) || l[0] || ""; });
watch(() => [S.projectId, activeFile.value], ([, p]) => { if (p) code.value.at = repoOf(p); }, { immediate: true }); watch(() => [S.projectId, code.value.gitRepo], ([p, r], [q]) => { if (r && p === q) code.value.at = r; });
// The file in front is gone (another branch, deleted in the terminal): its neighbour comes to the front. The tab is there again when the file is
watch(() => { const c = code.value; return Object.keys(files.value).length && c.active && !special(c.active) && !files.value[c.active] ? c.active : ""; }, (p) => { if (!p) return; const c = code.value; c.active = lastUsed(p) || c.open.find(here) || ""; }, { flush: "post" });
export const headOf = (repo) => { const x = scm(repo); return branchOf(repo) + (x.work.length ? "*" : "") + (x.index.length ? "+" : ""); };
export const stage = (l) => { const c = ensure(); for (const x of l) c.staged[x.p] = x.gone ? null : onDisk(x.p); };
export const unstage = (l) => { const c = ensure(); for (const x of l) delete c.staged[x.p]; };
export function discard(l) {   // back to what is staged, or to the last commit. New files go away, deleted ones come back
  const c = code.value, f = files.value, kept = [], open = [...c.open], act = c.active, gone = [...c.gone];
  for (const x of l) { if (x.gone) { const i = c.gone.findIndex((g) => g.path === x.p); if (i >= 0) { const [g] = c.gone.splice(i, 1); f[x.p] = { text: g.base, base: g.base }; kept.push([x.p, null]); } continue; } const o = f[x.p]; kept.push([x.p, toRaw(o), o.text, S.pending[x.p]]); delete S.pending[x.p]; delete c.dirty[x.p]; if (x.l === "U") { delete f[x.p]; c.open = c.open.filter((p) => p !== x.p); if (c.active === x.p) c.active = c.open[0] || ""; } else o.text = c.staged[x.p] ?? o.base; }
  if (l.some((x) => x.p === c.diff)) c.diff = "";
  A.toast(l.length === 1 ? (l[0].gone ? `${base(l[0].p)} is back` : `Discarded the changes in ${base(l[0].p)}`) : `Discarded ${plural(l.length, "change")}`, () => { for (const [p, o, t, q] of kept) { if (!o) { delete f[p]; continue; } f[p] = o; f[p].text = t; if (q) S.pending[p] = q; } Object.assign(c, { open, active: act, gone }); });
}
/** Sync, push or pull from a button. What it says stands in Source Control: a refused push, a conflict (git(repo).note, git(repo).merge) */
export async function sync(repo, how = "sync") { const r = await { sync: gitSync, push: gitPush, pull: (r) => gitPull(r, { own: true }), fetch: gitFetch }[how](repo); if (!r.ok && !r.busy) showGit(repo); return r; }
export function showGit(repo) { const c = code.value; c.gitRepo = repo; if (S.page === "code") { c.side = "git"; layout.side(true); } }

// ---------- languages
const EXT = { py: ["python", "Python"], js: ["javascript", "JavaScript"], mjs: ["javascript", "JavaScript"], cjs: ["javascript", "JavaScript"], jsx: ["javascript", "JavaScript"], ts: ["typescript", "TypeScript"], tsx: ["typescript", "TypeScript"], vue: ["html", "Vue"], html: ["html", "HTML"], htm: ["html", "HTML"], css: ["css", "CSS"], scss: ["css", "SCSS"], json: ["json", "JSON"], jsonc: ["json", "JSON"], md: ["markdown", "Markdown"], yaml: ["yaml", "YAML"], yml: ["yaml", "YAML"], toml: ["ini", "TOML"], ini: ["ini", "INI"], cfg: ["ini", "INI"], conf: ["ini", "INI"], env: ["ini", "Settings"], sh: ["shell", "Shell"], bash: ["shell", "Shell"], c: ["cpp", "C"], h: ["cpp", "C++"], cpp: ["cpp", "C++"], cc: ["cpp", "C++"], hpp: ["cpp", "C++"], cs: ["csharp", "C#"], java: ["java", "Java"], rs: ["rust", "Rust"], go: ["go", "Go"], sql: ["sql", "SQL"], xml: ["xml", "XML"], xaml: ["xml", "XML"], svg: ["xml", "SVG"], urdf: ["xml", "URDF"], xacro: ["xml", "Xacro"], launch: ["xml", "Launch file"], ps1: ["powershell", "PowerShell"], bat: ["bat", "Batch"], cmd: ["bat", "Batch"], dockerfile: ["dockerfile", "Dockerfile"] };
export const LANGS = [...new Map(Object.values(EXT).map((x) => [x[1], x])).values(), ["plaintext", "Plain text"]].sort((a, b) => a[1].localeCompare(b[1]));
export function langOf(path) { const own = S.code[S.projectId]?.langs?.[path]; if (own) return LANGS.find((x) => x[1] === own) || ["plaintext", own]; const n = base(path).toLowerCase(); if (/^dockerfile/.test(n)) return EXT.dockerfile; if (/^\.env/.test(n)) return EXT.env; if (/^cmakelists/.test(n)) return ["plaintext", "CMake"]; return EXT[n.split(".").pop()] || ["plaintext", "Plain text"]; }

import { fromDiff } from "./message.js";
export { EXTS } from "./exts.js"; import { EXTS } from "./exts.js";   // the list of extensions (code-side)
export const extOn = (id) => { const e = EXTS.find((x) => x.id === id); return !!e?.inn && e.on; };

// ---------- open, make, rename, delete
export const locked = (p) => access(p) === "context";
const refuse = (p) => locked(p) && (A.toast(`${repoOf(p)} is context only. Right click on the folder to change that.`), true);
/** A comparison in the editor. side: {a: text on the left, b: text on the right (without it: the file itself, he can type), t: what stands behind the name of the tab}. Without side: the last commit against the file (code-side) */
export function openDiff(path, side) { const c = code.value; if (!files.value[path]) return; openTab(path); c.versus = side ? { p: path, ...side } : null; c.diff = path; }
/** A row of Source Control: staged against the last commit, or the file against what is staged */
export function diffOf(f, g) { const c = code.value, o = files.value[f.p], st = c.staged[f.p]; openDiff(f.p, g === "index" ? { a: o.base, b: st, t: "Index" } : { a: st ?? o.base, t: "Working Tree" }); }
watch(() => code.value.diff, (v) => { if (!v) code.value.versus = null; });
// one click opens a tab that the next click may replace (italic, like VS Code); a double click or an edit keeps it
// The second editor has the cursor: a click in the Explorer, Ctrl S, Ctrl W and Keep mean the file there. Split.vue and Code.vue set it
export const second = ref(false), inSecond = computed(() => second.value && !!files.value[code.value.split]), front = computed(() => (inSecond.value ? code.value.split : activeFile.value));
watch(() => [S.projectId, code.value.split], ([, p]) => { if (!p) second.value = false; });
export function openTab(path, stay = false) {
  const c = code.value, open = c.open.includes(path); if (inSecond.value && files.value[path]) return void (c.split = path);
  if (!open && !stay && c.temp && c.open.includes(c.temp)) c.open.splice(c.open.indexOf(c.temp), 1, path);
  if (!open) c.temp = stay ? "" : path; else if (stay && c.temp === path) c.temp = ""; if (c.diff === path) c.diff = "";
  A.openFile(path);
}
// the tab he used before: closing a tab goes back to it, Ctrl Tab too
const used = []; watch(() => S.projectId + "\n" + code.value.active, (k) => { const i = used.indexOf(k); if (i >= 0) used.splice(i, 1); used.push(k); if (used.length > 80) used.shift(); }, { immediate: true });
export const here = (p) => !!files.value[p] || special(p);
export const lastUsed = (not) => { const c = code.value, pid = S.projectId + "\n"; return used.findLast((k) => k.startsWith(pid) && k !== pid + not && c.open.includes(k.slice(pid.length)) && here(k.slice(pid.length)))?.slice(pid.length) || ""; };
// A file with text that is not saved asks first (dialogs/Unsaved.vue). sure: it asked already
export function closeTab(path, sure) { const c = code.value; if (!c.open.includes(path)) return; if (!sure && c.dirty[path] && files.value[path]) return closeTabs([path]); const next = c.active === path ? lastUsed(path) : ""; A.closeFile(path); if (next) c.active = next; if (special(path)) return; if (c.temp === path) c.temp = ""; if (c.diff === path) c.diff = ""; delete c.dirty[path]; const i = closed.indexOf(path); if (i >= 0) closed.splice(i, 1); closed.push(path); }
export function closeTabs(list) { const c = code.value, l = [...list], d = l.filter((p) => c.dirty[p] && files.value[p]), go = (how) => { if (how === "drop") for (const p of d) A.setText(p, c.dirty[p].was); for (const p of d) delete c.dirty[p]; for (const p of l) closeTab(p, true); }; if (d.length) S.dialog = { name: "unsaved", files: d, go }; else go(); }
// Alt Left and Alt Right: another file, or a jump of ten lines, is a new place
const trail = []; let ti = -1, goal = null, spot = null, wait, far = false;
export const jumped = () => { far = true; };            // F12, Go to Line, a click on a name: always a new place, also when it is near
export function place(p, line, col) { spot = { pid: S.projectId, p, line, col }; clearTimeout(wait); wait = setTimeout(() => { const x = trail[ti], n = spot, f = far; far = false; if (goal) { if (n.p === goal.p && n.line === goal.line) goal = null; else if (performance.now() - goal.t < 900) return; goal = null; } if (x && x.p === n.p && x.pid === n.pid && (x.line === n.line || (!f && Math.abs(x.line - n.line) < 10))) return void Object.assign(x, n); trail.splice(ti + 1); trail.push(n); if (trail.length > 80) trail.shift(); ti = trail.length - 1; }, 0); }
export function travel(d) { let i = ti + d; while (trail[i] && (trail[i].pid !== S.projectId || !files.value[trail[i].p])) i += d; const x = trail[i]; if (!x) return; ti = i; goal = { ...x, t: performance.now() }; second.value = false; A.openFile(x.p, x.line); if (S.mark) S.mark.col = x.col; }
export const many = { l: [] };                            // renames over many files, the newest last: {before: {path: text}, after}. Ctrl Z in one of them takes it back in all (Editor.vue)
const closed = []; export function reopen() { let p; while ((p = closed.pop())) if (files.value[p] && !code.value.open.includes(p)) return openTab(p, true); }
const taken = (path) => `A file or folder ${base(path)} already exists at this location. Please choose a different name.`;
const there = (path) => files.value[path] || code.value.dirs.includes(path) || Object.keys(files.value).some((p) => p.startsWith(path + "/"));
export function newFolder(path) { if (refuse(path)) return "This folder is context only."; if (there(path)) return taken(path); code.value.dirs.push(path); return ""; }
export function newFile(path, text = "") {
  if (refuse(path)) return "This folder is context only."; const f = files.value, c = code.value; if (there(path)) return taken(path);
  const g = c.gone.findIndex((x) => x.path === path), back = g >= 0 ? c.gone.splice(g, 1)[0].base : ""; f[path] = { text, base: back, isNew: !back }; openTab(path, true); return "";
}
export function rename(from, to, isDir) {
  if (refuse(from)) return "This folder is context only."; const f = files.value, c = code.value, list = Object.keys(f).filter((p) => (isDir ? p.startsWith(from + "/") : p === from)), map = {}; for (const p of list) map[p] = to + p.slice(from.length);
  if (Object.values(map).some((p) => f[p]) || Object.keys(f).some((p) => p.startsWith(to + "/") && !list.includes(p)) || (isDir && from !== to && c.dirs.includes(to))) return taken(to); c.dirs = c.dirs.map((d) => (d === from || d.startsWith(from + "/") ? to + d.slice(from.length) : d));
  for (const [a, b] of Object.entries(map)) {
    const old = f[a], was = letter(a) === "U" || !old.base, g = c.gone.findIndex((x) => x.path === b), back = g >= 0 ? c.gone.splice(g, 1)[0].base : "";
    if (!was) c.gone.push({ path: a, base: old.base }); delete c.staged[a]; f[b] = { text: old.text, base: back, isNew: !back }; moved.get(toRaw(old)) && moved.set(toRaw(f[b]), moved.get(toRaw(old)));
    if (S.pending[a]) { S.pending[b] = S.pending[a]; delete S.pending[a]; } delete f[a]; if (c.dirty[a]) { delete c.dirty[a]; c.dirty[b] = true; } if (c.temp === a) c.temp = b; if (c.diff === a) c.diff = "";
  }
  c.open = c.open.map((p) => map[p] || p); c.active = map[c.active] || c.active; c.closed = c.closed.map((d) => (d === from || d.startsWith(from + "/") ? to + d.slice(from.length) : d)); return "";
}
/** path: one or a list. Gives the way back, for Ctrl Z in the Explorer */
export function remove(path) {
  const l = [].concat(path), hit = (p) => l.some((d) => p === d || p.startsWith(d + "/")); if (l.some(refuse)) return; const f = files.value, c = code.value, list = Object.keys(f).filter(hit), kept = list.map((p) => [p, toRaw(f[p]), S.pending[p]]), was = { open: [...c.open], active: c.active, gone: [...c.gone], dirs: [...c.dirs], staged: { ...c.staged } }; c.dirs = c.dirs.filter((d) => !hit(d));
  for (const p of list) { if (letter(p) !== "U") c.gone.push({ path: p, base: f[p].base }); delete f[p]; delete S.pending[p]; delete c.staged[p]; }
  const i = c.open.indexOf(c.active); c.open = c.open.filter((p) => f[p]); if (!f[c.active]) c.active = c.open[Math.min(Math.max(0, i - 1), c.open.length - 1)] || "";
  const back = () => { for (const [p, o, q] of kept) { f[p] = o; if (q) S.pending[p] = q; } Object.assign(c, was); }; A.toast(l.length > 1 ? `${l.length} are deleted` : list.length > 1 ? `“${base(l[0])}” and its ${plural(list.length, "file")} are deleted` : `“${base(l[0])}” is deleted`, back); return back;
}
// copy, cut and paste in the explorer
export function paste(dir) {
  const c = code.value, k = c.clip, f = files.value; if (!k || refuse(dir)) return; const isDir = !f[k.path], list = isDir ? Object.keys(f).filter((p) => p.startsWith(k.path + "/")) : [k.path]; if (!list.length) return A.toast("The file to paste is not here any more.");
  if (isDir && (dir + "/").startsWith(k.path + "/")) return A.toast("A folder can’t be pasted into itself."); const n = base(k.path), dot = isDir ? -1 : n.lastIndexOf("."), a = dot > 0 ? n.slice(0, dot) : n, z = dot > 0 ? n.slice(dot) : ""; let to = `${dir}/${n}`; if (k.cut && to === k.path) return (c.clip = null);
  for (let i = 1; there(to); i++) to = `${dir}/${a} copy${i > 1 ? " " + i : ""}${z}`; if (k.cut) { const e = rename(k.path, to, isDir); c.clip = null; return e ? A.toast(e) : to; }
  for (const p of list) f[to + p.slice(k.path.length)] = { text: f[p].text, base: "", isNew: true }; if (!isDir) openTab(to, true); return to;
}
/** What a commit takes: what is staged; when nothing is staged, everything (VS Code calls this smart commit). Without the lines of a chat that stands on another branch: they stay open. [{p, gone, old, neu}] */
export function toCommit(repo) {
  const c = ensure(), x = scm(repo), staged = x.index.length > 0; return (staged ? x.index : x.work).map(({ p, gone }) => { if (gone) return { p, gone, old: c.gone.find((y) => y.path === p)?.base ?? "", neu: null }; const f = files.value[p], all = staged ? c.staged[p] : onDisk(p); return { p, old: isNew(f) ? null : f.base, neu: A.onlyHere(p, all), all }; }).filter((l) => l.gone || l.neu === l.all || l.neu !== (l.old ?? ""));
}
/** Source Control and "git commit": on the branch the repo stands on. When that is the branch of a chat, it counts for the chat (core/send.js) */
export function commitRepo(repo, text) {
  const pid = S.projectId, had = S.chats.filter((x) => x.project === pid && didOf(x).length), c = ensure(), l = toCommit(repo), [msg, ...rest] = text.trim().split("\n"); if (!l.length) return 0;
  const prev = { base: {}, gone: [] }, set = {}; for (const { p, gone, old, neu } of l) { if (gone) prev.gone.push(c.gone.find((y) => y.path === p)); else prev.base[p] = files.value[p].base; set[p] = [old, neu]; }
  for (const { p, gone } of l) { if (gone) c.gone = c.gone.filter((g) => g.path !== p); }
  record(repo, branchOf(repo), set, { msg, body: rest.join("\n").trim(), prev }); for (const { p, gone } of l) { if (!gone) { const f = files.value[p]; f.base = set[p][1]; f.isNew = false; if (f.text === f.base) { delete S.pending[p]; delete c.dirty[p]; } } delete c.staged[p]; }
  A.tick("commit"); for (const k of had) if (!didOf(k).length && /done|idle/.test(k.status)) { k.status = "done"; k.sub = "committed"; } return l.length;
}
/** The text for this commit: what the chat did, or read from the changed lines */
export function messageOf(repo) {
  const l = toCommit(repo), b = branchOf(repo), k = S.chats.find((x) => x.project === S.projectId && !x.parent && x.branch === b), on = l.filter((x) => !x.gone && x.p), his = k && on.some((x) => k.work?.[x.p]) ? k : null, t = (on.length && A.messageFor?.(repo, on.map((x) => x.p), his)) || "";
  return !t || (!his && /^(chore: change|feat: add) (\d+ files|[\w.-]+)(\n|$)/.test(t)) ? fromDiff(l.map((x) => ({ p: x.p, a: x.old, b: x.neu }))) || t : t;
}
/** Undo Last Commit: the files stay as they are and are staged again. */
export function undoCommit(repo) { const x = log(repo)[0], c = code.value; if (!x?.set || x.sent || x.theirs || x.merge || (x.branch || "main") !== branchOf(repo)) return A.toast("Only a commit that you made here, and did not push, can be undone."), null; unrecord(repo, x); for (const [p, s] of Object.entries(x.set)) if (!(p in c.staged)) c.staged[p] = s.to; /* what he staged after it stays, for "amend" */ return x; }
/** Another branch. When open lines are in the way, Source Control says so */
export function checkout(repo, name) { const r = gitCheckout(repo, name); if (!r.ok) showGit(repo); return r; }
// a commit from Review or from the terminal takes everything, so nothing of this repo is staged any more
let was = []; watch(allChanged, (v) => (was = [...v]), { immediate: true });
watch(() => (S.commits[S.projectId] || [])[0], (n) => { const c = S.code[S.projectId]; if (!n || n.part || n.old || n.at !== "now") return; n.who ||= "You"; n.paths ||= was.filter((p) => repoOf(p) === n.repo && !changed.value.includes(p)); if (c?.staged) for (const p of Object.keys(c.staged)) if (repoOf(p) === n.repo && c.staged[p] !== null) delete c.staged[p]; }, { flush: "sync" });
export async function copy(text, say) {
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); } A.toast(say || `Copied: ${text}`);
}
export const moved = new WeakMap();                      // raw file -> editor model and view; the Editor fills it
export const askLine = (words = "") => { S.line.pop = false; S.line.typed = words; S.line.focus = Math.random(); };   // the cursor goes into the chat box

// Ctrl Enter (keep) and Ctrl Shift Backspace (undo Kural's change) mean "this file" (or this message) in the Code form. This listener is there before the shared one.
// Ctrl Backspace alone is never touched: it deletes a word.
export const first = { editor: null, split: null, git: null, box: null };   // box: the Ctrl K box, it hears its keys before all others (Ctrl L, and the second key of Ctrl K Ctrl C)
addEventListener("keydown", (e) => { if (S.page !== "code" || S.dialog || S.stage !== "app" || !(e.ctrlKey || e.metaKey) || e.altKey) return; const mine = e.key === "Enter" || (e.key === "Backspace" && e.shiftKey); if ((!mine && first.box?.(e)) || (mine && (first.git?.(e) || first.split?.(e) || first.editor?.(e)))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

// ---------- saving. Kural and the tests read the disk: when he sends a message, all open files are saved
export const saveAll = () => { for (const p of Object.keys(code.value.dirty || {})) delete code.value.dirty[p]; };
watch(() => { const c = chat.value; return c ? [c.id, c.items.reduce((n, i) => n + (i.k === "me"), 0) + c.queue.length] : []; }, ([a, n], [b, m]) => { if (a === b && n > m) saveAll(); });
// files that hold secrets: Kural sends nothing of them, and there is no Tab Completion
export const secret = (p) => { const n = base(p || "").toLowerCase(); return (/^\.env(\.|$)/.test(n) && !/\.(example|sample|template|dist)$/.test(n)) || /\.(pem|key|pfx|p12|jks|keystore)$/.test(n) || /^id_(rsa|ed25519|ecdsa|dsa)$/.test(n) || /^(credentials|secrets?)(\.\w+)?$/.test(n); };
// Tab Completion here: why it is off, or "" when it is on. S.tabc.not: languages where he does not want it
export const tabOff = (p) => (secret(p) ? "Off in this file, it can hold passwords" : !S.tabc.on ? "Off" : (S.tabc.not || []).includes(langOf(p)[1]) ? `Off for ${langOf(p)[1]}` : A.blocked?.() && S.tabc.engine === "Claude" ? "Claude can’t be reached" : "");
// what waits for him, the same list as on the Board: [{c, t, s}]
export const waiting = computed(() => S.chats.filter((c) => c.status === "ask" && !c.parent).map((c) => { const i = c.items.findLast((x) => x.k === "ask" && !x.done); return { c, t: c.title, p: S.projects.find((x) => x.id === c.project)?.name || "", s: (i?.t || c.sub || "").replace(/`/g, "") }; }));

// ---------- problems: what the tests would say, and broken JSON
const PRE = "weld-module/weld/preflow.py";
function look() {
  const f = files.value, out = []; if (!f || !project.value) return [];
  if (S.projectId === "weld-cell" && f[PRE]) { const r = pytest(); if (!r.syntax) for (const b of r.bad) { const p = f[b.path] ? b.path : PRE; out.push({ path: p, line: Math.min(f[p].text.split("\n").length, Math.max(1, b.line || 1)), text: b.why, from: b.t }); } }
  for (const p of project.value.own ? changed.value : Object.keys(f)) { const b = broken(p, f[p].text); if (b) out.push({ path: p, line: b.line, text: b.why, from: langOf(p)[1], syntax: true }); }
  return out;
}
// The tests really run for this, so not at every key: a moment after the last one. A problem that he solves goes away sooner than a new one comes
let later; export const problems = ref([]);
watch(() => [S.projectId, S.epoch, ...(project.value?.own ? changed.value.flatMap((p) => [p, files.value[p].text]) : Object.entries(files.value || {}).flatMap(([p, x]) => [p, x.text]))], (n, o) => { clearTimeout(later); later = setTimeout(() => (problems.value = look()), o && n[0] === o[0] && n[1] === o[1] ? (problems.value.length ? 250 : 600) : 0); }, { immediate: true });
// the same three parts for the title bar: is the part open, and switch it
export const layoutButtons = () => { const s = sideOn.value, k = chatOn.value; return [
  { t: "Side bar", i: s ? "layLeft" : "layLeftOff", on: s, run: () => layout.side() }, { t: "Panel", i: S.termOpen ? "layPanel" : "layPanelOff", on: S.termOpen, run: layout.panel }, { t: "Chat", i: k ? "layRight" : "layRightOff", on: k, run: () => layout.chat() }]; };
