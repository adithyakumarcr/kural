// What only the Chat form needs: which folders are folded, how wide the preview is, what was picked. Never chats or files: those live in S.
import { reactive, watch, computed } from "vue";
import { S, project, files, chat, changed, panel, base, repoOf } from "../../core/store.js";
import * as A from "../../core/actions.js";
import { matchFiles } from "../../core/intents.js";
import { WELD_CELL } from "../../data/files.js";

export const VUE = "cell-panel/src/WeldSettings.vue";
const clone = (o) => JSON.parse(JSON.stringify(o));
const clean = () => ({ tab: "preview", lang: "en", vals: {}, picking: false, picked: null, folded: {}, others: {}, shut: false, beside: true, seen: clone(panel.value) });
export const ui = reactive({ w: null, ...clean() });
export const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;

// ---------- chats
export const STAT = { ask: ["question", "st-ask", "Needs you"], run: ["sync", "st-run", "Working"], done: ["check", "st-done", "Ready to review"], idle: ["comment", "mut", "Nothing open"] };
const WHEN = [[/^(2 days ago|tuesday)$/i, 2, "Tuesday"], [/^monday$/i, 3, "Monday"], [/last week/i, 10, "Last week"], [/december|november|last month/i, 20, "Earlier"]];
export const dayOf = (c) => { const w = /run|ask/.test(c.status) ? null : WHEN.find(([r]) => r.test(c.sub)); return w ? { n: w[1], t: w[2] } : { n: 0, t: "Today" }; };
export const changedIn = (c) => [...new Set(c.items.filter((i) => i.k === "files").flatMap((i) => i.f.map((x) => x[0])))];
export const folders = computed(() => (S.chatFolders[S.projectId] ||= []));
export const mine = computed(() => S.chats.filter((c) => c.project === S.projectId));

export function startChat(folder = "") {   // an empty chat that is still there is used again, so they don't pile up
  const e = S.chats.find((c) => c.project === S.projectId && c.isNew && !c.items.length); if (e) { e.folder = folder; e.pinned = false; S.chatId = e.id; } else A.newChat("New chat", folder);
  if (folder) delete ui.folded[S.projectId + "/" + folder]; A.go("chat"); S.line.typed = ""; S.line.focus = Math.random();
}
export function moveTo(id, folder) { A.moveChat(id, folder); if (folder) delete ui.folded[S.projectId + "/" + folder]; }
export function duplicate(c) {
  const d = clone(c); Object.assign(d, { id: Math.random().toString(36).slice(2, 8), title: c.title + " (copy)", pinned: false, status: c.status === "run" ? "idle" : c.status, sub: c.status === "run" ? "now" : c.sub });
  for (const i of d.items) if (i.k === "term" && i.state === "run") { i.state = "ok"; i.out.push("stopped"); }
  S.chats.splice(S.chats.indexOf(c) + 1, 0, d); A.toast(`“${d.title}” is next to the first one.`, () => { const i = S.chats.findIndex((x) => x.id === d.id); if (i >= 0) S.chats.splice(i, 1); });
}
export function renameFolder(old, name) {
  name = (name || "").trim(); const l = folders.value; if (!name || name === old) return; if (l.includes(name)) return A.toast(`There is already a folder “${name}”.`);
  l[l.indexOf(old)] = name; for (const c of mine.value) if (c.folder === old) c.folder = name;
}
export function deleteFolder(name) {
  const l = folders.value, i = l.indexOf(name), pid = S.projectId, in_ = mine.value.filter((c) => c.folder === name); l.splice(i, 1); in_.forEach((c) => (c.folder = ""));
  A.toast(`The folder “${name}” is deleted.${in_.length ? ` Its ${in_.length === 1 ? "chat is" : in_.length + " chats are"} still here.` : ""}`, () => { S.chatFolders[pid].splice(i, 0, name); in_.forEach((c) => (c.folder = name)); });
}

// ---------- access of a repo, as this chat sees it. The chat "Arc start is slow" says cell-api is only context for it, so the chip says the same.
const arcCard = (c) => c?.items.find((i) => i.k === "card" && i.buttons.some((b) => b[1] === "arc-allow") && i.done !== i.buttons[0][0]);
export const accessOf = (c, r) => (r.id === "cell-api" && c && !c.ownAccess && arcCard(c) ? "context" : r.access);
export function setAccess(c, r, v) { const k = r.id === "cell-api" && arcCard(c); if (k) c.ownAccess = true; r.access = v; if (k && v === "edit" && !k.done) A.answer("arc-allow", c); }

// ---------- files a chat has read. The sample chats only say how many, so the names stand here.
const P = "cell-panel/src/", W = "weld-module/weld/", N = "cell-api/src/";
const READS = {
  "Read 6 files in cell-panel and cell-api": ["cell-panel/package.json", P + "i18n/en.json", P + "i18n/de.json", N + "limits.js", N + "routes/settings.js", N + "cell.js"],
  "Read 9 files in 3 repos": [W + "states.py", W + "cycle.py", W + "preflow.py", W + "signals.py", N + "server.js", N + "cell.js", N + "limits.js", N + "routes/settings.js", P + "WeldSettings.vue"],
  "Read 6 files in 3 repos": [W + "preflow.py", W + "cycle.py", N + "limits.js", N + "routes/settings.js", P + "WeldSettings.vue", P + "i18n/en.json"],
};
export const readBy = (step) => READS[step.t] || [];
export const readIn = (c) => [...new Set((c?.items || []).flatMap((i) => (i.k === "step" ? readBy(i) : [])))];
export const openPath = (p, line) => { if (!A.openFile(p, line)) A.toast(`${base(p)} is not in this project any more.`); };
export const oneFile = (word) => { if (!/\.\w+$/.test(word)) return ""; const h = matchFiles(word); return h.length === 1 ? h[0] : ""; };
// changes that wait, short: "7 files in 3 repos"
export const sumUp = (l) => { const r = new Set(l.map(repoOf)); return `${many(l.length, "file")} in ${r.size === 1 ? [...r][0] : r.size + " repos"}`; };

// ---------- save points. `texts` = the files before the change (from the core). `after` = the files as they were at this point, noted here at once.
watch(() => S.chats.flatMap((c) => c.items.filter((i) => i.k === "save" && i.texts && !i.after).map((i) => [c.project, i])), (l) => { for (const [pid, i] of l) i.after = Object.fromEntries(Object.keys(i.texts).map((p) => [p, S.files[pid]?.[p]?.text ?? ""])); }, { flush: "sync" });
const same = (m, F) => Object.entries(m).every(([p, t]) => F[p]?.text === t);
export function savePoint(c, i) {   // -> [button text, what it does] ; no action = you are here
  const F = S.files[c.project] || {}, after = i.after || (i.t === "First version of the panel" ? { [VUE]: WELD_CELL[VUE] } : null);
  if (!after) return ["Go back to this", () => A.toast("This save point came without its files, so there is nothing to go back to.")];
  if (!same(after, F)) return ["Go back to this", () => restore(c, after, `Went back to “${i.t}”`)];
  return i.texts ? ["Undo this", () => restore(c, i.texts, `Undid “${i.t}”`)] : ["You are here", null];
}
function restore(c, map, words) {
  const F = S.files[c.project], old = Object.fromEntries(Object.keys(map).map((p) => [p, F[p]?.text]));
  for (const [p, t] of Object.entries(map)) { if (F[p]) F[p].text = t; delete S.pending[p]; }
  c.items.push({ k: "step", i: "undo", t: words }); const it = c.items[c.items.length - 1]; c.sub = "now";
  A.toast(words + ".", () => { for (const [p, t] of Object.entries(old)) if (F[p] && t !== undefined) F[p].text = t; const n = c.items.indexOf(it); if (n >= 0) c.items.splice(n, 1); });
}

// ---------- what is new in the preview, in words
export const label = (key, words = panel.value.words, l = ui.lang) => words[l]?.[key] ?? key;
export function news(a, b) {
  const o = [], n = (s) => label(s.key, b.words), old = Object.fromEntries((a?.sliders || []).map((s) => [s.key, s])); if (!a || b.broken) return o;
  for (const s of b.sliders) { const q = old[s.key]; if (!q) o.push(["s:" + s.key, `New: ${n(s)}`]); else if (s.warn !== q.warn) o.push(["s:" + s.key, s.warn === null ? "The warning is gone" : `New: a warning below ${s.warn} ${s.unit}. Move the slider there`]); else if (s.start !== q.start) o.push(["s:" + s.key, `${n(s)} starts at ${s.start} ${s.unit}`]); else if (["min", "max", "step", "unit"].some((k) => s[k] !== q[k])) o.push(["s:" + s.key, `${n(s)}: ${s.min} to ${s.max} ${s.unit}`]); delete old[s.key]; }
  for (const k in old) o.push(["app", `${label(k, a.words)} is gone`]);
  if (a.handle !== b.handle) o.push(["handle", `Handles: ${a.handle} to ${b.handle} px`]); if (a.size !== b.size) o.push(["app", `Text: ${a.size} to ${b.size} px`]);
  if (["background", "text", "bar", "slider"].some((k) => a[k] !== b[k])) o.push(["app", "New colours"]); if (a.save !== b.save) o.push([b.save ? "save" : "app", b.save ? "New: a save button" : "The save button is gone"]);
  for (const l of ["en", "de"]) for (const k in b.words[l] || {}) if (a.words[l]?.[k] !== undefined && a.words[l][k] !== b.words[l][k]) o.push(["s:" + k, `“${a.words[l][k]}” is now “${b.words[l][k]}”`]);
  return o;
}
export const unseen = computed(() => S.projectId === "weld-cell" && news(ui.seen, panel.value).length > 0);
export const markSeen = () => { ui.seen = clone(panel.value); };

// ---------- a little colour for code lines
const KW = /^(from|import|class|def|return|if|not|raise|with|assert|is|const|export|async|await|new|elif|else|for|in|let|function|while|try|default)$/;
export const hl = (s = "") => (/^\s*(#|\/\/)/.test(s) ? [["cm", s]] : s.split(/("[^"]*"|\b\d[\d_.]*\b|[A-Za-z_]\w*)/).filter(Boolean).map((x) => [x[0] === '"' ? "sr" : /^\d/.test(x) ? "nm" : KW.test(x) ? "kw" : "", x]));

// ---------- the window may be zoomed (his font size): screen pixels to pixels inside `root`
export const inside = (root, el) => { const r = root.getBoundingClientRect(), e = el.getBoundingClientRect(), z = r.width / root.offsetWidth || 1; return { x: (e.left - r.left) / z, y: (e.top - r.top) / z, w: e.width / z, h: e.height / z, z }; };

// ---------- three small guards
watch(() => S.chats, () => Object.assign(ui, clean()));                                       // "Start again" in the strip above
watch(() => S.chats.map((c) => c.isNew && c.items.length), () => { for (const c of S.chats) if (c.isNew && c.items.length) { const f = c.items[0]; c.isNew = false; if (c.title === "New chat") { const t = String(f.k === "term" ? f.cmd : f.t || "").replace(/[.!?]+$/, ""); c.title = t ? t[0].toUpperCase() + t.slice(1, 44) : "New chat"; } } }, { flush: "sync" });   // a new chat gets its name from the first sentence
watch(() => !!chat.value && chat.value.project === S.projectId, (ok) => { if (ok || !project.value) return; const c = S.chats.find((x) => x.project === S.projectId); if (c) S.chatId = c.id; else A.newChat(); }, { flush: "sync" });   // there is always a chat that fits the project
export { S, project, files, chat, changed, panel, base, repoOf };
