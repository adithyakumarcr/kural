// What Kural changed: show it, take it back. Checks are in checks.js, commit and pull requests in send.js, notes in notes.js. Owner: changes
//
// D1, THE CONTRACT. A chat owns its changes, and nobody else's:
// 1 c.work[path] = {before, after, isNew, why, viewed}: what THIS chat did to a file and has not committed. before = the text without its lines, after = with them. didOf(c) = its paths. statOf(c, path) = its {add, rem}
// 2 A.change(path, text, c): chat c writes a file, text null = c deletes it. Writing the text without its lines ends the work. The first change gives c.branch its name. A.ownDiff(c, path) = {from, to}, its lines only, as in its pull request
// 3 A.undoFile(path, how, pid, c) takes only c's lines away. how "": asks when somebody changed one of them (returns false, S.rev.ask[path]), then "rest" or "all". A.undoChat(c) = all its files. The question of a feature that is gone goes away (ask.off)
// 4 A.commitChat(c, o): only c's lines go on c.branch, made from main (git.js: record). Every {k: "files"} item gets item.done[path] = hash, for ever. A file he took back: item.gone[path] = true. Neither can be undone from there again
// 5 For the line "7 files changed": A.stepState(c, items) = {n, add, rem, done, gone, can, part, back} (done: all committed, gone: all taken back, can: Undo works, part: so many are committed and n speaks of the others, back: so many undone, the rest is committed). A.undoStep(c, items, how) = null or {path, line, by, t} when it asks. A.redoStep(c, items)
import { S, project, files, chat, didOf, repoOf, base } from "./store.js";
import * as A from "./actions.js"; import { takeBack, count, diff } from "./diff.js"; import { STORY, WELD_CELL } from "../data/files.js";
export * from "./checks.js"; export * from "./send.js"; export * from "./notes.js"; export { branchOf } from "./git.js";

/** what is committed for a file he sees, null = Git does not know it yet */
export const baseOf = (f) => (!f || (f.base === "" && (f.text !== "" || f.isNew)) ? null : f.base);
// ---------- whose lines are whose. The chat of one agent has no work of its own: it belongs to the chat of the job
export const ownerOf = (c) => (c?.parent && S.chats.find((x) => x.id === c.parent)) || c;
const F_ = (pid) => S.files[pid] || {}, others = (c, path) => S.chats.filter((x) => x !== c && x.project === c.project && !x.parent && x.work?.[path]).sort((a, b) => b.work[path].n - a.work[path].n);
export const workOf = (c, path) => ownerOf(c)?.work?.[path] || null;
const without = (w, text) => (!w ? text : w.after === text ? w.before : takeBack(w.after, text, w.before, true).text);
/** the text of a file without and with the lines of this chat, and without what other chats are still working on */
export function ownDiff(c, path) {
  c = ownerOf(c); const f = F_(c?.project)[path], w = c?.work?.[path]; if (!w) return { from: f?.base ?? "", to: f?.text ?? "" }; if (!f) return { from: w.before, to: "" };
  let to = f.text, from = to, mixed = false; const cut = (o, t) => (o.after === t ? { text: o.before, clash: [] } : takeBack(o.after, t, o.before, o === w || o.n > w.n));
  for (const o of [w, ...others(c, path).map((d) => d.work[path])].sort((x, y) => y.n - x.n)) { from = cut(o, from).text; if (o !== w) { const r = cut(o, to); to = r.text; mixed ||= !!r.clash.length; } }   // the newest work goes first, then every step is exact
  return { from: mixed ? without(w, to) : from, to };   // mixed: it changed a line of another chat, that line stays on both sides
}
export const statOf = (c, path) => { const d = ownDiff(c, path); return count(d.from, d.to); };

let n = 0; const end = (c, path) => { if (c.work) delete c.work[path]; for (const k of S.chats) if (k === c || k.parent === c.id) if (k.did?.includes(path)) k.did = k.did.filter((x) => x !== path); };
// The text of a file changes from a to b because of Kural. What waits for Keep in the editor, and the lines of the other chats, move along
function moved(path, a, b, c, pid) {
  const q = S.pending[path], step = (w) => { const from = takeBack(a, without(w, a), b, true).text; return from === b ? null : { before: from, after: b }; };
  if (q) { const r = step(q); r ? Object.assign(q, r) : delete S.pending[path]; } if (b === a) return; if (diff(a, b).some((l) => l.t === "+")) return;   // new lines are left to takeBack
  for (const d of S.chats) if (d !== c && d.project === pid && d.work?.[path]) { const r = step(d.work[path]); if (r) Object.assign(d.work[path], r); }
}
const drop = (path, pid) => { delete F_(pid)[path]; delete S.pending[path]; const c = S.code[pid]; if (!c?.open) return; c.open = c.open.filter((x) => x !== path); if (c.active === path) c.active = c.open[0] || ""; };

// c: the chat that does it. A job belongs to its chat and project, also when he looks at something else
export function change(path, text, c = chat.value, pid = c?.project || S.projectId) {
  const F = (S.files[pid] ||= {}), k = c?.items ? ownerOf(c) : null; delete S.rev.ask[path]; let f = F[path];
  if (!f && text === null) return; if (!f) { const g = S.code[pid]?.gone, i = (g || []).findIndex((x) => x.path === path), was = i >= 0 ? g.splice(i, 1)[0].base : ""; f = F[path] = { text: "", base: was, isNew: !was }; }
  const now = f.text, w = k?.work?.[path], isNew = w ? w.isNew : baseOf(f) === null && now === "", q = S.pending[path]; if (now === text && !isNew) return;
  const before = without(w, now), waits = q ? without(q, now) : now; if (text === null) { if (k) end(k, path); if (baseOf(f) !== null) (S.code[pid] ||= { open: [], active: "", closed: [] }).gone = [...(S.code[pid].gone || []), { path, base: f.base }]; return drop(path, pid); }
  f.text = text; if (waits === text) delete S.pending[path]; else S.pending[path] = { before: waits, after: text, chat: k?.id, isNew: !!(q ? q.isNew : isNew) };
  if (!k) return; if (before === text && !isNew) return end(k, path); (k.work ||= {})[path] = { before, after: text, isNew, why: w?.why, n: ++n, at: repoOf(path) }; for (const x of new Set([k, c])) if (!(x.did ||= []).includes(path)) x.did.push(path); if (!k.branch) k.branch = A.nameBranch(k);
}
/** One short sentence for the line of a file in Changes. */
export function sayWhy(path, text, pid = S.projectId, c = null) { for (const k of c ? [ownerOf(c)] : S.chats) if (k.project === pid && k.work?.[path]) k.work[path].why = text; }

// ---------- Keep belongs to the bar in the editor. S.pending[path] = {before, after, chat, isNew}: what Kural did there since the last Keep, whoever did it
const here = () => Object.keys(S.pending).filter((p) => files.value[p]);
export function keep(path) { for (const p of path ? [path] : here()) { delete S.pending[p]; delete S.rev.ask[p]; } }
/** Takes back what Kural did since the last Keep; without a path everywhere. His own lines stay. false = it asks */
export function undo(path, how = "") { return (path ? [path] : here()).map((p) => take(p, S.pending[p], how, S.projectId, null)).every(Boolean); }
/** Takes back what a chat did in a file and has not committed. */
export function undoFile(path, how = "", pid = S.projectId, c = null) { c = c ? ownerOf(c) : S.chats.filter((x) => x.project === pid && !x.parent && x.work?.[path]).sort((a, b) => b.work[path].n - a.work[path].n)[0]; return !c?.work?.[path] || take(path, c.work[path], how, c.project, c); }

// who changed this line after Kural: he himself, or another chat
const byWhom = (path, line, c) => { const d = c && others(c, path).find((x) => { const t = F_(c.project)[path].text, w = x.work[path]; return diff(without(w, t), t).some((l) => l.t === "+" && l.b === line); }); return d ? d.title : ""; };
function take(path, q, how, pid, c) {
  const f = F_(pid)[path]; if (!q || !f) return true; const now = f.text, r = takeBack(q.after, now, q.before, how === "all"), lines = r.clash.map((x) => x.line), wrote = q.isNew && now !== q.after;
  if (!how && (lines.length || wrote)) { S.rev.ask[path] = { lines, isNew: !!q.isNew, whole: !!c, chat: c?.id || "", by: lines.length ? byWhom(path, lines[0], c) : "" }; return false; }
  delete S.rev.ask[path]; if (q.isNew) { for (const x of S.chats) if (x.project === pid && x.work?.[path]) { end(x, path); mark(x, [path], "gone"); } drop(path, pid); unask(c, pid); return true; }
  f.text = r.text; moved(path, now, r.text, c, pid); if (c) { end(c, path); mark(c, [path], "gone"); } else for (const x of S.chats) if (x.project === pid && x.work?.[path]) { const w = x.work[path]; if (without(w, r.text) === r.text) { end(x, path); mark(x, [path], "gone"); } } unask(c, pid); return true;
}
// the files of the answers of a chat: which are committed (done), which he took back (gone)
export function mark(c, paths, what, as = true) { for (const k of S.chats) if (k === c || k.parent === c.id) for (const i of k.items) if (i.k === "files") for (const [p] of i.f) if (paths.includes(p) && !i.done?.[p] && !i.gone?.[p]) (i[what] ||= {})[p] = as; }
/** a commit took the lines of this chat in this file: over, for ever */
export function settled(c, path, hash) { end(c, path); mark(c, [path], "done", hash); }
/** that commit was undone: the file belongs to the chat again */
export function unmark(c, path, hash) { for (const k of S.chats) if (k === c || k.parent === c.id) for (const i of k.items) if (i.k === "files" && i.done?.[path] === hash) delete i.done[path]; }
// nothing of a feature is left: its question ("May I add this line to cell-deploy?") has no sense any more
function unask(c, pid) { for (const k of c ? [c] : S.chats.filter((x) => x.project === pid)) if (k.items && !didOf(k).length) { for (const i of k.items) if (i.k === "ask" && !i.done && i.need) i.off = true; } }   // the branch keeps its name: Redo and the next change stand on the same one

/** The state of some files, to go back to it: const back = snapshot([...]); back(); */
export function snapshot(paths, pid = S.projectId) {
  const F = F_(pid), k = S.code[pid], own = S.chats.filter((x) => x.project === pid), was = paths.map((p) => [p, F[p] && { ...F[p] }, S.pending[p] && { ...S.pending[p] }]), all = own.map((x) => [x, [...(x.did || [])], paths.map((p) => [p, x.work?.[p] && { ...x.work[p] }]), x.status, x.sub, x.branch, x.items.filter((i) => i.k === "files" || i.k === "ask").map((i) => [i, i.gone && { ...i.gone }, i.off])]), open = k?.open && [...k.open], act = k?.active;
  return () => { for (const [p, f, q] of was) { if (!f) delete F[p]; else if (F[p]) Object.assign(F[p], f); else F[p] = f; if (q) S.pending[p] = q; else delete S.pending[p]; delete S.rev.ask[p]; } for (const [x, d, w, st, su, br, it] of all) { x.did = d; if (br) x.branch = br; for (const [p, o] of w) if (o) (x.work ||= {})[p] = o; else if (x.work) delete x.work[p]; if (x.status !== "run") { x.status = st; x.sub = su; } for (const [i, g, off] of it) { i.gone = g; i.off = off; } } if (open) { k.open = open; k.active = act; } };
}
/** Undo for all files of a chat. Where somebody changed its lines, it asks in Changes. */
export function undoChat(c = chat.value, how = "") {
  c = ownerOf(c); const l = didOf(c), pid = c.project, back = snapshot(l, pid), left = l.filter((p) => !undoFile(p, how, pid, c)), m = l.length - left.length; if (!l.length) return;
  if (m) { if (c.status !== "run") A.settle(c); A.toast(`${m} ${m > 1 ? "files are" : "file is"} as before`, back); } if (left.length) { S.rev.at = { path: left[0], n: Math.random() }; S.rev.commit = ""; if (S.right !== "changes" || S.page !== "chat") A.show("changes"); }
}

// ---------- one answer of a chat: "7 files changed". items = its {k: "files"} items, each with was and now: the texts before and after this answer
const sides = (l) => { const m = new Map(); for (const i of l) for (const [p] of i.f) { const o = m.get(p); if (o) { o.now = i.now?.[p]; o.i.push(i); } else m.set(p, { was: i.was?.[p], now: i.now?.[p], i: [i] }); } return m; };
export function stepState(c, items) {
  const m = sides(items), P = [...m.keys()], old = (o) => o.i.some((i) => !i.was), done = P.filter((p) => old(m.get(p)) || m.get(p).i.some((i) => i.done?.[p])), back = P.filter((p) => !done.includes(p) && (m.get(p).i.every((i) => i.gone?.[p]))), rest = P.filter((p) => !back.includes(p));
  const left = rest.filter((p) => !done.includes(p)), part = left.length ? done.length : 0, show = part ? left : rest, rows = items.flatMap((i) => i.f).filter(([p]) => show.includes(p) || !show.length);   // part: some are committed, the line speaks of the others, as Changes does
  return { n: show.length || P.length, add: rows.reduce((a, x) => a + x[1], 0), rem: rows.reduce((a, x) => a + x[2], 0), done: rest.length > 0 && !left.length, gone: P.length > 0 && !rest.length, can: left.length > 0, paths: rest, part, back: rest.length && !left.length && items.some((i) => i.undid) ? back.length : 0 };   // back: he pressed Undo when a part was committed
}
/** the files of all agents of a split, for stepState and redoStep */
export const splitItems = (c, it = c.split) => S.chats.filter((k) => k === c ? false : k.parent === c.id && it?.parts?.some((p) => p.chat === k.id)).flatMap((k) => k.items.filter((i) => i.k === "files" && i.f.length));
export function undoStep(c, items, how = "") {
  const k = ownerOf(c), pid = c.project, F = F_(pid), l = [...sides(items)].filter(([p, o]) => o.i.every((i) => i.was) && !o.i.some((i) => i.done?.[p] || i.gone?.[p]) && F[p]).map(([p, o]) => [p, o, takeBack(o.now, F[p].text, o.was ?? "", how === "all")]);
  if (!how) { const x = l.find(([p, o, r]) => r.clash.length || (o.was === undefined && F[p].text !== o.now)); if (x) { const line = x[2].clash[0]?.line || 0, by = line ? byWhom(x[0], line, k) : "", more = l.filter(([p, o, r]) => r.clash.length || (o.was === undefined && F[p].text !== o.now)).length - 1; return { path: x[0], line, by, t: `${by ? `“${by}”` : LATER(k, items, x[0]) ? "Kural" : "You"} changed ${line ? `line ${line} of ${base(x[0])}` : base(x[0])}${more ? ` and ${more} more ${more > 1 ? "files" : "file"}` : ""} after this.` }; } }
  for (const [p, o, r] of l) { change(p, o.was === undefined ? null : r.text, c, pid); for (const i of o.i) (i.gone ||= {})[p] = true; } if (l.length) for (const i of items) i.undid = true; unask(k, pid); if (c.status !== "run") A.settle(c); return null;
}
const LATER = (c, items, p) => c.items.slice(c.items.indexOf(items.at(-1)) + 1).some((i) => i.k === "files" && !i.gone?.[p] && i.f.some((x) => x[0] === p));
export function redoStep(c, items) { const F = F_(c.project); for (const [p, o] of sides(items)) if (o.i.every((i) => i.gone?.[p] && i.was)) { const t = F[p]?.text; change(p, t === undefined ? o.now : takeBack(o.was ?? "", t, o.now, true).text, c, c.project); for (const i of o.i) delete i.gone[p]; } for (const i of items) delete i.undid; for (const i of ownerOf(c).items) if (i.k === "ask" && i.off && i.need) i.off = false; if (c.status !== "run") A.settle(c); }

// ---------- lists and numbers
export const stat = (path, pid = S.projectId) => { const f = F_(pid)[path]; return f ? count(f.base, f.text) : { add: 0, rem: 0 }; };
export const total = (l, c) => l.reduce((a, p) => { const s = c ? statOf(c, p) : stat(p); return { add: a.add + s.add, rem: a.rem + s.rem }; }, { add: 0, rem: 0 });
export const reposIn = (l, pid = S.projectId) => { const has = new Set(l.map(repoOf)), all = (S.projects.find((p) => p.id === pid)?.repos || []).map((r) => r.id); return [...all.filter((r) => has.has(r)), ...[...has].filter((r) => !all.includes(r))]; };
/** The question of a chat that waits for an answer. */
export const openAsk = (c) => c?.items.findLast((i) => i.k === "ask" && !i.done && !i.off);
/** the file as it would be without what any chat is working on: what is left there is his own */
export const hisText = (path, pid = S.projectId) => { let t = F_(pid)[path]?.text ?? ""; for (const d of S.chats.filter((x) => x.project === pid && !x.parent && x.work?.[path]).sort((a, b) => b.work[path].n - a.work[path].n)) t = without(d.work[path], t); return t; };
/** Files that he changed himself. */
export const byHim = (pid = S.projectId) => Object.keys(F_(pid)).filter((p) => { const f = F_(pid)[p]; return f.text !== f.base && !S.chats.some((c) => c.project === pid && !c.parent && c.work?.[p]?.isNew) && hisText(p, pid) !== f.base; });
/** The parts of a split, when this chat is one with several agents and more than one of them changed files. */
export function partsOf(c) { const s = c?.split, did = didOf(c), l = (s?.parts || []).map((p) => ({ n: p.n, files: (p.files || []).filter((x) => did.includes(x)) })).filter((p) => p.files.length); return l.length > 1 ? l : []; }
export const clashOf = (path) => { const x = S.split?.clash; return x && !x.done && x.path === path && (!x.pid || x.pid === S.projectId) && x.line && files.value[path] ? x : null; };

// ---------- why look at this file first? Plain rules, no AI
const RUNS = [[/(^|\/)(azure-pipelines|\.gitlab-ci)[^/]*\.ya?ml$|(^|\/)\.(github|azuredevops)\//, "changes the pipeline"], [/(^|\/)(dockerfile[^/]*|(docker-)?compose[^/]*\.ya?ml)$/i, "starts the containers"], [/\.(sh|bash|ps1|bat|cmd)$|(^|\/)scripts\//, "a script that runs later"]];
const agentsOn = (p) => Math.max(0, ...S.chats.filter((c) => c.split && c.project === S.projectId && c.did?.includes(p)).map((c) => c.split.parts.filter((x) => x.files?.includes(p)).length));
export function lookFirst(p, c = chat.value) {
  const f = files.value[p]; if (!f) return ""; if (clashOf(p)) return "two versions of one line"; const r = project.value.repos.find((x) => x.id === repoOf(p))?.access; if (r === "ask") return "ask first"; if (r === "context") return "context only, but changed";
  if (agentsOn(p) > 1) return "two agents changed it"; const w = workOf(c, p); if (w && !w.isNew && hisText(p) !== f.base) return "you changed this too"; if (w && takeBack(w.after, f.text, w.before).clash.length) return byWhom(p, takeBack(w.after, f.text, w.before).clash[0].line, ownerOf(c)) ? "another chat changed it too" : "you changed this too";
  const s = statOf(c, p); if (s.rem > 9 && s.rem > s.add * 2) return `${s.rem} lines are gone`; return RUNS.find((x) => x[0].test(p))?.[1] || "";
}

// ---------- what a chat did in a file, in one short sentence. Read from its own lines and the numbers that stand there now, so it is always true
const V = "cell-panel/src/WeldSettings.vue", P = "weld-module/weld/preflow.py", LIM = "cell-api/src/limits.js", API = "cell-api/src/routes/settings.js", ENV = "cell-deploy/.env.example", TEXT = { [P]: "Waits for the set time before the arc starts", [API]: "The panel can set the gas time" };
const LANG = { de: "German", en: "English", fr: "French", es: "Spanish", it: "Italian" }, plus = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`, num = (t, re) => t?.match(re)?.[1], both = (c, p, pid) => (c && (c = ownerOf(c)).work?.[p] ? ownDiff(c, p) : { from: F_(pid)[p]?.base ?? "", to: F_(pid)[p]?.text ?? "" });
const gasMs = (t) => num(t, /gasPreflow:.*?max: (\d+)/), gasS = (t) => num(t, /settings\.gasPreflow"[^\n]*?:max="([\d.]+)"/);
const slidersOf = (t) => [...t.matchAll(/<SettingSlider[^>]*?\blabel="([^"]+)"([^>]*)\/>/g)].map((m) => ({ key: m[1], at: (n) => num(m[2], new RegExp(`\\b${n}="([^"]*)"`)) })), nameOf = (key, pid) => { try { return JSON.parse(F_(pid)["cell-panel/src/i18n/en.json"].text)[key].toLowerCase(); } catch { return key.split(".").pop().replace(/[A-Z]/g, (x) => " " + x.toLowerCase()).replace("gas preflow", "gas pre-flow"); } };
const freshSliders = (d) => slidersOf(d.to).filter((x) => !slidersOf(d.from).some((y) => y.key === x.key)), routes = (t) => [...t.matchAll(/settings\.put\("([^"]+)"/g)].map((m) => m[1]);
export function panelWords(d, pid = S.projectId) { // what is new on the operator panel
  const css = (n) => { const g = (t) => t.match(new RegExp(`--${n}:\\s*([^;\\n]+)`))?.[1]; return g(d.from) !== g(d.to) && g(d.to) !== undefined; }, has = (re) => re.test(d.to) && !re.test(d.from), px = (t, n) => parseFloat(num(t, new RegExp(`--${n}:\\s*([\\d.]+)`)) || 0), size = (n, w) => css(n) && `${px(d.to, n) < px(d.from, n) ? "smaller" : "bigger"} ${w}`, warn = num(d.to, /warn="([\d.]+)"/);
  return [...freshSliders(d).map((x) => nameOf(x.key, pid) + " slider"), size("handle", "handles"), css("background") && ((a, b) => (b < 0.35 && a >= 0.35 ? "dark panel" : a < 0.35 && b >= 0.35 ? "light panel" : "new colours"))(...[d.from, d.to].map((t) => LUM(t.match(/--background:\s*([^;\n]+)/)?.[1]))), size("text-size", "text"), has(/class="save"/) && "save button", has(/warn=/) && !freshSliders(d).some((x) => x.at("warn")) && `a warning below ${warn} seconds`].filter(Boolean);
}
export function aboutFile(p, pid = S.projectId, c = chat.value) {
  const f = F_(pid)[p], w = workOf(c, p); if (!f) return ""; if (w?.why) return w.why; const d = both(c, p, pid), add = diff(d.from, d.to).filter((l) => l.t === "+").map((l) => l.s);
  if (TEXT[p] && d.to === STORY[p]) return TEXT[p]; if (p === LIM) { const all = add.map((l) => l.match(/^\s*(\w+): \{ min: ([\d.]+), max: ([\d.]+)(?:, step: ([\d.]+))?/)).filter(Boolean), m = all[0]; if (all.length > 1) return `Limits for ${all.map((x) => (x[1] === "gasPreflow" ? "gas pre-flow" : nameOf("settings." + x[1], pid))).join(" and ")}`; if (m) return `${m[1] === "gasPreflow" ? "" : nameOf("settings." + m[1], pid).replace(/^./, (x) => x.toUpperCase()) + ": "}${m[2]} to ${m[3]}${m[1] === "gasPreflow" ? " ms" : ""}${m[4] ? `, in steps of ${m[4]}` : ""}`; } if (p === API) { const x = routes(d.to).filter((y) => !routes(d.from).includes(y)); if (x.length) return `The panel can set the ${x.map((y) => (/gas-preflow/.test(y) ? "gas time" : y.split("/").pop().replace(/-/g, " "))).join(" and the ")}`; } if (p === ENV && add.some((l) => /GAS_PREFLOW_MS/.test(l))) return `${num(d.to, /GAS_PREFLOW_MS=(\d+)/)} ms for new controllers`;
  if (p === V) { const w = panelWords(d, pid); if (w.length) return (w.length > 1 ? w.slice(0, -1).join(", ") + " and " + w.at(-1) : w[0]).replace(/^./, (x) => x.toUpperCase()); }
  if (/(^|\/)(tests?|__tests__)\/|\.(test|spec)\.|(^|\/)test_/.test(p)) { const n = add.filter((l) => /^\s*(def test_|(it|test)\()/.test(l)).length; if (n) return plus(n, "new test"); }
  if (/\.json$/.test(p)) try { const a = JSON.parse(d.from || "{}"), b = JSON.parse(d.to), ks = Object.keys(b), str = ks.length && ks.every((x) => typeof b[x] === "string"), n = ks.filter((x) => !(x in a)).length, m = ks.filter((x) => x in a && a[x] !== b[x]).length, l = LANG[base(p).split(".")[0]]; if (str && (n || m)) return n ? plus(n, `new${l ? " " + l : ""} text`) : plus(m, `${l ? l + " " : ""}text`) + " changed"; } catch { return "This is not valid JSON"; }
  return w ? (w.isNew ? "New file" : "") : baseOf(f) === null ? "New file" : "";
}

// ---------- a commit message that fits to what the chat really changed. First line, then the body
const lower = (t) => t.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());
// what one change of a file means, read from its lines: "fix: ..." or "feat: ...", "" when the lines alone don't say it. An own word for every job that Kural can do here
const LUM = (h) => { const m = h?.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i); return m ? m.slice(1).reduce((a, x) => a + parseInt(x, 16), 0) / 765 : 1; }, valsOf = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } }, sameWords = (t) => t.replace(/["“”]/g, "");
function ruleFor(p, d, pid) {
  const is = (re) => re.test(d.to) && !re.test(d.from), went = (re) => re.test(d.from) && !re.test(d.to), f = base(p), L = diff(d.from, d.to), add = L.filter((l) => l.t === "+").map((l) => l.s), rem = L.filter((l) => l.t === "-").map((l) => l.s); let m;
  if (f === "cell.js" && went(/wait\(300\)/)) return "fix: send the start as soon as the last setting is there\nIt waited 300 ms every time.";
  if (f === "LoginForm.vue") { if (is(/visualViewport/)) return "fix: keep the login button above the keyboard"; if (is(/autocomplete="off"/)) return "fix: the browser does not offer to save the PIN"; }
  if (f === "SettingSlider.vue") { if (is(/aria-valuetext/)) return "feat: screen readers say the value with its unit"; if (is(/aria-label/)) return "feat: every slider has a name for screen readers"; }
  if (p === V) { if (is(/class="stop"/)) return "feat: stop button on the panel, switched off"; if ((m = d.to.match(/const stopButton = (\w+)/)) && m[1] !== d.from.match(/const stopButton = (\w+)/)?.[1]) return m[1] === "true" ? "feat: show the stop button" : "feat: hide the stop button"; if (is(/@media/)) return "feat: smaller text on a phone"; const a = num(d.from, /settings\.gasPreflow"[^\n]*?:start="([\d.]+)"/), b = num(d.to, /settings\.gasPreflow"[^\n]*?:start="([\d.]+)"/); if (a && b && a !== b) return `feat: gas pre-flow slider starts at ${b} s`; }
  if (p === P && /elapsed/.test(d.from)) { const a = num(d.from, /gas_preflow_ms: int = (\d+)/), b = num(d.to, /gas_preflow_ms: int = (\d+)/); if (a && b && a !== b) return `feat: default gas pre-flow time is ${b} ms\nIt was ${a} ms.`; }
  if (p === ENV) { const a = num(d.from, /GAS_PREFLOW_MS=(\d+)/), b = num(d.to, /GAS_PREFLOW_MS=(\d+)/); if (a && b && a !== b) return `chore: GAS_PREFLOW_MS is ${b} for new controllers`; }
  if (p === LIM) { const R = (t) => Object.fromEntries([...t.matchAll(/^\s*(\w+): \{ min: ([\d.]+), max: ([\d.]+)/gm)].map((x) => [x[1], [x[2], x[3]]])), a = R(d.from), b = R(d.to), k = Object.keys(b).find((x) => x !== "gasPreflow" && a[x] && a[x].join() !== b[x].join()); if (k) { const n = k.replace(/[A-Z]/g, (x) => " " + x.toLowerCase()), up = a[k][0] === b[k][0]; return `feat: ${n} ${up ? `up to ${b[k][1]}` : `from ${b[k][0]} to ${b[k][1]}`}\nIt was ${a[k][0]} to ${a[k][1]}.`; } }
  if (f === "package.json") { const a = valsOf(d.from), b = valsOf(d.to); for (const g of ["dependencies", "devDependencies"]) for (const [n, v] of Object.entries(b[g] || {})) if (a[g]?.[n] !== v) return a[g]?.[n] ? `chore: update ${n} to ${v.replace(/^[\^~]/, "")}` : `chore: add the package ${n}`; if (a.version !== b.version && b.version) return `chore: version ${b.version}`; }
  if (/i18n\/\w+\.json$/.test(p)) { const a = valsOf(d.from), b = valsOf(d.to), k = Object.keys(b).filter((x) => x in a && a[x] !== b[x]); if (k.length) return k.length === 1 ? `feat: rename “${sameWords(a[k[0]])}” to “${sameWords(b[k[0]])}”` : `feat: change ${k.length} texts of the panel`; }
  if (/\.js$/.test(p) && p !== API) { const R = (t) => [...t.matchAll(/\.(get|post|put|delete)\("(\/[^"]*)"/g)].map((x) => `${x[1].toUpperCase()} ${x[2]}`), n = R(d.to).filter((x) => !R(d.from).includes(x)); if (n.length) return `feat: add ${n.join(" and ")}`; }
  if (f === "record.py" && !d.from) return "feat: write down every weld"; if (/^readme/i.test(f)) { const h = add.find((x) => /^##? /.test(x))?.replace(/^#+ /, ""); return !d.from ? `docs: read me for ${repoOf(p)}` : h ? `docs: add “${h}” to the read me` : "docs: change the read me"; }
  if (/\.py$/.test(p) && add.length && !rem.length && add.every((x) => !x.trim() || /^\s*("""|#)/.test(x))) return `docs: explain ${f}`; return "";
}
const testFile = (p) => /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.|(^|\/)test_/.test(p), head = (t) => t.split("\n")[0], bare = (t) => head(t).replace(/^\w+(\([^)]*\))?: /, "");
const FIXES = /\b(fix|repair|solve|wrong|broken|late|slow|too (big|small|long|short)|should not|shouldn.t|does not|doesn.t|can.t|missing)\b/i, DOES = { test: (w) => /^[a-z]+,? \S/i.test(w) && !/^(the|an?|this|that|these|it|there|we|i|you|he|she|they|my|our|your|on|in|at|for|with|when|while|if|why|what|how|where|who|which|is|are|does|do|can|could|will|no|not|yes|ok|okay|every|all|some|nothing|somebody|nobody|now|here|please)\b/i.test(w) };   // he says what to do: "greet the person", not "the chart is too small"
/** The commit text for the files of a chat in one repo: names all that this chat did there, the first thing first. Never the title of the chat */
export function messageFor(repo, l, c = null, pid = c?.project || S.projectId) {
  c = c && ownerOf(c); const mine = l.filter((p) => repoOf(p) === repo && F_(pid)[p]); if (!mine.length) return ""; const D = Object.fromEntries(mine.map((p) => [p, both(c, p, pid)])), G = [P, API, LIM, V, ENV];
  // his messages with what was changed after each of them
  const B = []; let me = ""; for (const i of c?.items || []) { if (i.k === "me" && i.t) me = i.t; if (i.k === "ans" && i.t && B.length && B.at(-1).me === me) B.at(-1).say ||= i.t.split(/\n|\. |\.$/)[0].replace(/`/g, "").replace(/ now\b/, "").trim(); if (i.k !== "files" || !i.f?.length) continue; let b = B.find((x) => x.me === me); if (!b) B.push((b = { me, d: [] })); if (i.was) for (const [p] of i.f) if (mine.includes(p) && !i.done?.[p] && !i.gone?.[p]) b.d.push([p, { from: i.was[p] ?? "", to: i.now?.[p] ?? "" }]); }
  const at = (ps) => { const n = B.findIndex((b) => b.d.some(([p]) => ps.includes(p))); return n < 0 ? 99 : n; }, out = [], put = (m, ps) => { if (m && !out.some((x) => bare(x.m) === bare(m))) out.push({ m, n: at(ps) }); };
  const agents = c?.split?.files?.filter((p) => mine.includes(p)) || [], split = agents.length ? A.splitMessage?.(c, repo, mine) || "" : ""; if (split) put(split, agents);
  if (!split || mine.some((p) => G.includes(p) && !agents.includes(p))) put(byLines(repo, D, mine, c, pid), mine.filter((p) => G.includes(p) || /i18n\//.test(p))); for (const p of mine) if (!agents.includes(p)) put(ruleFor(p, D[p], pid), [p]);
  const plain = ([p, d]) => agents.includes(p) || !!ruleFor(p, d, pid) || (p === V && (panelWords(d, pid).length || gasS(d.from) !== gasS(d.to))) || ([P, API, LIM, ENV].includes(p) && /gas_?pre_?flow|settings\.put|: \{ min/i.test(diff(d.from, d.to).filter((x) => x.t !== " ").map((x) => x.s).join("\n")));
  for (const b of B) { const w = b.me.replace(/^(please|can you|could you)[ ,]+/i, "").split(/[\n!?]|\. |\.$/)[0].trim(), t = DOES.test(w) ? w.replace(/,? too$/, "") : b.say?.length < 80 ? b.say : ""; if (b.d.length && !b.d.some(plain) && !/, line \d+: /.test(b.me) && t && !b.d.every(([p]) => testFile(p))) put(`${FIXES.test(b.me) ? "fix" : "feat"}: ${lower(t).slice(0, 80)}`, b.d.map((x) => x[0])); }
  if (out.length) { out.sort((a, b) => a.n - b.n); const [a, ...rest] = out.map((x) => x.m), more = rest.flatMap((m) => [bare(m), ...[...m.matchAll(/\nAlso: (.*?)\.(?=\n|$)/g)].map((x) => x[1])]); if (!more.length) return a; return /\nAlso: /.test(a) ? a.replace(/\nAlso: (.*?)\.(?=\n|$)/, (_, x) => `\nAlso: ${[x, ...more].join(", ")}.`) : `${a}\nAlso: ${more.join(", ")}.`; }
  // nothing plain to read: tests, new texts, a new file, or what it says about itself
  const isNew = (p) => (c && workOf(c, p) ? workOf(c, p).isNew : baseOf(F_(pid)[p]) === null), T = mine.filter(testFile), tests = T.reduce((n, p) => n + diff(D[p].from, D[p].to).filter((x) => x.t === "+" && /^\s*(def test_|(it|test)\()/.test(x.s)).length, 0); if (T.length === mine.length && tests) return `test: ${plus(tests, "new test")} in ${T.map(base).join(" and ")}`;
  const texts = mine.filter((p) => /i18n\/\w+\.json$/.test(p)); if (texts.length === mine.length) { const n = Math.max(...texts.map((p) => { const a = valsOf(D[p].from); return Object.keys(valsOf(D[p].to)).filter((k) => !(k in a)).length; })); if (n) return `feat: ${plus(n, "new text")} on the panel, ${texts.map((p) => LANG[base(p).split(".")[0]]).filter(Boolean).join(" and ")}`; }
  const about = mine.map((p) => [p, aboutFile(p, pid, c)]).filter((x) => x[1] && x[1] !== "New file"), kind = FIXES.test(B.map((b) => b.me).join(" ")) ? "fix" : "feat"; const w = me.split(/[\n!?]|\. |\.$/)[0].trim(); if (!B.length && DOES.test(w)) return `${FIXES.test(me) ? "fix" : "feat"}: ${lower(w).slice(0, 80)}`; if (about.length === 1) return `${kind}: ${lower(about[0][1])}`; const body = about.slice(0, 5).map(([p, t]) => `${base(p)}: ${lower(t)}`).join("\n");
  if (mine.length === 1) return `${isNew(mine[0]) ? "feat: add" : kind === "fix" ? "fix: correct" : "chore: change"} ${base(mine[0])}`; return `${kind === "fix" ? "fix: correct" : "chore: change"} ${mine.length} files${body ? "\n" + body : ""}`;
}
function byLines(repo, D, mine, c, pid) {
  const has = (p, re) => D[p] && re.test(D[p].to) && !re.test(D[p].from);
  if (D[P]) { const re = /MAX_PREFLOW_MS = ([\d_]+)/, max = num(D[P].to, re), was = num(D[P].from, re), d = num(D[P].to, /gas_preflow_ms: int = ([\d_]+)/); if (has(P, /elapsed >= self\.settings\.gas_preflow_ms/)) return `feat: wait for the gas pre-flow time before ignition\n${max ? `0 to ${max} ms, default ${d}. Out of range raises ValueError.` : `Default ${d} ms.`}`; if (max && was && max !== was) return `fix: longest gas pre-flow time is ${max} ms\nIt was ${was} ms.`; }
  const news = D[API] ? routes(D[API].to).filter((y) => !routes(D[API].from).includes(y)) : [], range = (x) => (D[LIM]?.to || F_(pid)[LIM]?.text || "").match(new RegExp(`\\b${x.split("/").pop().replace(/-(\w)/g, (_, y) => y.toUpperCase())}: \\{ min: ([\\d.]+), max: ([\\d.]+)`));
  if (news.length > 1 || (news[0] && !/gas-preflow/.test(news[0]))) return `feat: add PUT ${news.join(" and ")}\n${news.map((x) => [x, range(x)]).filter((x) => x[1]).map(([x, m]) => (news.length > 1 ? `${x.split("/").pop().replace(/-/g, " ").replace(/^./, (y) => y.toUpperCase())}: ${m[1]} to ${m[2]}.` : `Answers 422 outside ${m[1]} to ${m[2]}.`)).join("\n")}`.trim();
  if (has(API, /gas-preflow/)) { const max = gasMs(D[LIM]?.to || F_(pid)[LIM]?.text); return `feat: add PUT /settings/gas-preflow${max ? `\nAnswers 422 outside 0 to ${max}.` : ""}`; } if (D[LIM] && gasMs(D[LIM].to) && gasMs(D[LIM].from) && gasMs(D[LIM].to) !== gasMs(D[LIM].from)) return `fix: longest gas pre-flow time is ${gasMs(D[LIM].to)} ms\nIt was ${gasMs(D[LIM].from)} ms.`;
  if (has(ENV, /GAS_PREFLOW_MS/)) return `chore: set GAS_PREFLOW_MS for new controllers\n${num(D[ENV].to, /GAS_PREFLOW_MS=(\d+)/)} ms.`;
  if (D[V]) { const w = panelWords(D[V], pid), one = freshSliders(D[V])[0], g = ["en", "de"].filter((x) => D[`cell-panel/src/i18n/${x}.json`]).map((x) => LANG[x]), a = gasS(D[V].to), b = gasS(D[V].from); if (w.length) return `feat: ${w[0]}${one && g.length ? ", " + g.join(" and ") : ""}` + (w.length > 1 ? `\nAlso: ${w.slice(1).join(", ")}.` : one && one.at("max") ? `\n${one.at("min") || 0} to ${one.at("max")} ${one.at("unit") || ""} in steps of ${one.at("step") || 1}.` : ""); if (a && b && a !== b) return `fix: gas pre-flow slider goes to ${a} s\nIt was ${b} s.`; }
  return "";
}
