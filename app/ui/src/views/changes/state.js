// What the review remembers while he moves around: the files of the chat (from the host), which are folded, the file he is at, a note
// he has not finished, a commit he has begun.
import { reactive, shallowReactive, computed, watch } from "vue";
import { S, base } from "../../core/store.js";
import * as A from "../../core/actions.js";
export { base };
export const V = reactive({
  id: "", files: [], own: [], left: [], ready: false, part: 0, n: 0,                    // changes.of of chat `id`. own: files he changed himself. left: files with lines of chats he deleted. part: how many files there are, while only some of them were looked at. n counts the answers
  open: {}, now: "", mine: false, draft: null, gaps: {},             // draft: {chat, path, k, line, code, old, t, id?}
  going: {},                                                         // chat -> "Undoing" or "Redoing": from his click until the host has done it
  err: "", busy: {},                                                 // err: why the host has no answer. busy: chat -> its commit was just sent off
  ask: null,                                                         // an undo that asks first: {path ("" = all), at, t, more}
  commit: "", form: {},                                              // commit: the chat whose commit page is open. form: chat -> {msg, off, branch, typed, ask}
});
// What he wrote on the commit page lives in the host with its chat, like the words in the chat box: a restart loses nothing. A branch only when it is his own choice
const begun = (f) => ({ msg: { ...f.msg }, branch: f.branch && f.branch !== f.auto ? f.branch : "" }), saved = new Map(), NONE = JSON.stringify({ msg: {}, branch: "" }); let keeps = 0;
export const formOf = (c) => { if (!V.form[c.id]) { const f = { msg: { ...c.commit?.msg }, off: {}, branch: c.commit?.branch || "", typed: "", ask: null, said: "" }; saved.set(c.id, JSON.stringify(begun(f))); V.form[c.id] = f; } return V.form[c.id]; };
/** It is committed, or nothing is left to commit: the next one begins empty. */
export const formDone = (id) => { const c = S.open[id], had = c?.commit || (saved.get(id) ?? NONE) !== NONE; if (c) c.commit = null; delete V.form[id]; saved.delete(id); if (had) A.call("chat.set", { id, set: { commit: {} } }); };
export function keepForms() {
  clearTimeout(keeps); keeps = 0; for (const [id, f] of Object.entries(V.form)) { const t = JSON.stringify(begun(f)); if (V.busy[id] || t === saved.get(id)) continue; saved.set(id, t); A.call("chat.set", { id, set: { commit: begun(f) } }).then((r) => { if (r?.ok !== false || r.why === "gone" || saved.get(id) !== t) return; saved.set(id, ""); keeps ||= setTimeout(keepForms, 3000); }); }
}
watch(() => V.form, () => { keeps ||= setTimeout(keepForms, 300); }, { deep: true }); globalThis.addEventListener?.("beforeunload", keepForms);
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const repoOf = (p) => p.split("/")[0], folder = (p) => p.split("/").slice(1, -1).join("/");
export const listed = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0] || "");
/** A question that only reads. When the host starts again under it the next one answers: "Kural is starting again" is never kept as an answer. */
export async function ask(name, args) { for (;;) { const r = await A.call(name, args); if (!r.down) return r; } }
/** What the host said about the lines of a file: "path" or "path mine" -> {v, first, before, after, ...}. Asked again only when the file is another. */
export const D = shallowReactive({}); const wants = new Map();
export async function read(path, v, mine = false) {
  const key = path + (mine ? " mine" : ""), id = V.id, tag = `${id} ${v}`; if (D[key]?.tag === tag || wants.get(key) === tag) return; wants.set(key, tag); const r = await ask("changes.diff", { id, path, ...(mine ? { mine: true } : {}) });
  if (wants.get(key) !== tag) return; wants.delete(key); if (id !== V.id) return; D[key] = r.ok ? { ...r, tag } : { tag, err: r.t || "Kural can’t read this file now." };
}
const blank = () => ({ open: {}, now: "", mine: false, draft: null, gaps: {}, ask: null });
watch(() => S.chatId, () => { Object.assign(V, blank()); for (const k of Object.keys(D)) delete D[k]; });

let asking = false, once = false;
/** Asks the host again. Two at the same time never: the second one waits for the first. */
export async function load(id = V.id) {
  if (!id) return; if (V.id !== id) Object.assign(V, { id, files: [], own: [], left: [], ready: false, part: 0 }); if (asking) { once = true; return; } asking = true;
  try { do { once = false; const at = V.id, first = !V.ready, r = await ask("changes.of", { id: at, ...(first ? { soon: true } : {}) }); if (at !== V.id) { once = true; continue; }
    // hundreds of files: those the host has looked at are here at once, the others follow
    if (r.ok && r.part !== undefined) { V.part = r.part; if (r.files.length >= V.files.length) V.files = r.files; once = true; continue; } if (first && r.soon) once = true;
    if (r.ok) { const was = new Map(V.files.map((f) => [f.path, f.v])); for (const x of Object.keys(V.open)) if (V.open[x] === false && !r.files.some((f) => f.path === x && (f.viewed || f.v === was.get(x)))) delete V.open[x];      // folded, and other lines are in it now: he has not seen those
    if (V.ask?.path && !r.files.some((f) => f.path === V.ask.path && !f.undone)) V.ask = null;      // undone in the chat meanwhile
    V.files = r.files; V.own = r.mine || []; V.left = r.left || []; V.err = ""; V.part = 0; V.ready = true; V.n++; } else V.err = r.t || ""; } while (once); } finally { asking = false; }
}
/** The files with open changes of this chat. */
export const did = computed(() => V.files.filter((f) => !f.undone)), able = (l) => l.filter((f) => !f.out && !f.wait);   // out: why it never goes into a commit here. wait: why not yet
export const fileOf = (p) => V.files.find((f) => f.path === p && !f.undone);

// ---------- why look at this file first? Plain rules, no AI
const RUNS = [[/(^|\/)(azure-pipelines|\.gitlab-ci)[^/]*\.ya?ml$|(^|\/)\.(github|azuredevops)\//, "changes the pipeline"], [/(^|\/)(dockerfile[^/]*|(docker-)?compose[^/]*\.ya?ml)$/i, "starts the containers"], [/\.(sh|bash|ps1|bat|cmd)$|(^|\/)scripts\//, "a script that runs later"]];
export function lookFirst(f, project) {
  if (f.why) return "not sure that all of it is from this chat"; const a = project?.repos.find((r) => r.id === repoOf(f.path))?.access; if (a === "ask") return "ask first"; if (a === "context") return "context only, but changed";
  const his = f.his || V.own.includes(f.path); if (f.also?.length) return his ? "you and another chat changed this too" : "another chat changed it too"; if (his) return "you changed this too"; if (f.rem > 9 && f.rem > f.add * 2) return `${f.rem} lines are gone`; return RUNS.find((x) => x[0].test(f.path))?.[1] || "";
}
/** Files in the order they are shown: "Look first" with a reason, then repo by repo, then what stays out of every commit. */
export function groups(files, project) {
  if (V.part) return { look: [], wait: [], out: [], repos: [...new Set(files.map((f) => repoOf(f.path)))].map((r) => ({ r, l: files.filter((f) => repoOf(f.path) === r) })) };      // in the order they come, so that nothing moves under the mouse
  const l = able(files), out = files.filter((f) => f.out), wait = files.filter((f) => f.wait);
  const look = l.map((f) => ({ f, t: lookFirst(f, project) })).filter((x) => x.t), first = new Set(look.map((x) => x.f)); return { look, wait, out, repos: [...new Set(l.map((f) => repoOf(f.path)))].map((r) => ({ r, l: l.filter((f) => repoOf(f.path) === r && !first.has(f)) })).filter((g) => g.l.length) };
}
export const orderOf = (g) => [...g.look.map((x) => x.f), ...g.repos.flatMap((x) => x.l), ...g.wait, ...g.out];
export const about = (f) => (f.gone ? "Deleted" : f.isNew ? "New file" : folder(f.path));

// ---------- undo. When somebody changed the same lines since, nothing is written and it asks at the file
async function now(c, t, f) { V.going[c.id] = t; try { return await f(); } finally { delete V.going[c.id]; } }
export async function undo(c, path = "", force = false) {
  const args = { ...(path ? { paths: [path] } : {}), ...(force ? { force: true } : {}) }, f = path && fileOf(path), mixed = f && (V.own.includes(path) || f.also.length), n = did.value.length; V.ask = null; const r = await now(c, "Undoing", () => A.undoFiles(c, args));
  if (r.why === "ask") { V.ask = { path, at: r.path, t: r.t, more: (r.paths?.length || 1) - 1 }; if (path) V.open[path] = true; return; } if (!r.ok) return; const back = path ? { paths: [path] } : {};
  if (r.left?.length) { if (r.files.length) A.toast(A.leftOf(r), () => redo(c, back)); return load(); }      // some lines stay: that is what he must read
  A.toast(path ? `${base(path)} is ${mixed || force ? "without these lines" : "as before"}` : `${plural(n, "file")} ${n > 1 ? "are" : "is"} ${force ? "without Kural’s lines" : "as before"}`, () => redo(c, back)); load();
}
/** Takes an undo back. It asks when lines of his would go with it. The file may not be in the list now, so the question stands above it. */
export async function redo(c, back, force = false) { V.ask = null; const r = await now(c, "Redoing", () => A.redoFiles(c, { ...back, ...(force ? { force: true } : {}) })); if (r.why === "ask") V.ask = { path: "", at: r.path, t: r.t, more: (r.paths?.length || 1) - 1, redo: back }; load(); }
/** The chat that has to be committed first: its Changes. */
export const goesFirst = (id) => A.review(id);
export const titleOf = (id) => S.chats[id]?.title || "";
/** A pull request opens in the browser of the system. */
export const web = (url) => (S.app ? window.kural.frame.call("os.open", { url }) : window.open(url, "_blank", "noreferrer"));
