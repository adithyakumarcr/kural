// Git of the demo: branches, staging, commits, push, pull, a merge conflict. Side bar, terminal and status bar all use this one model. Owner: code-side
// S.branch[repo] = the branch he is on. S.git["project/repo"] = everything else, made by git() when it is needed
//
// Agreed with "changes" (D1, D2):
//   A commit in S.commits[pid]: {id, repo, branch, msg, body, at, who, hash, sent, paths, files, set: {path: {from, to}}, chat?}. set = the texts of the file ON THAT BRANCH before and after (null: not there)
//   tipOf(repo, branch, path) = the text of a file on a branch. A branch is made from main: main + its own commits (only when it needs lines of another branch: git(repo).onto[branch] = that one, then its log goes on there). git(repo).main[path] = the text on main, kept as soon as a commit touches the file
//   record(repo, branch, {path: [old, neu]}, {msg, ...}) = EVERY commit goes through it (a chat, Source Control, git commit): old = file.base before, neu = file.base after. It puts only this difference on the branch
//   file.base = what is committed for the files he sees: main + all commits of his chats, on whatever branch they went. So his files keep everything, git status is clean after a commit, and each branch holds only its own
//   pull on main: also put the new text into git(repo).main[path]. Undo a commit: take it out of the list, main[path] = set[path].from when it was on main, file.base = the text before
//   After the commit of a chat the repo stands on c.branch. checkout(repo, name): only when status() is clean; then file.text = file.base = tipOf(...), files that are null there go away
//   ONE TRUTH FOR THE BRANCH (25 Dec 03:50, from changes; it is built, in core/send.js: stand). With the first change of a chat in a repo that is on main, S.branch[repo] = c.branch. So branchOf(repo), the status bar, git status and Source Control say feature/gas-preflow by themselves.
//     When nothing of the chat is left and the branch has no commit, the repo is on main again. A branch he made himself stays. Two chats in one repo: the first one, after its commit the next one.
//     A commit from Source Control or git commit on that branch counts for the chat: its line says "committed" for these files, and its chat gets the row "2 files, not pushed" with "Open a pull request".
//     For code-side: 1 the button "Commit to {branchOf(repo)}" (Git.vue). 2 commitRepo (util.js) commits A.onlyHere(path, text) instead of the plain text: without the lines of a chat that has another branch, they stay open (done by changes in commitRepo). 3 "on main it asks once"
// More, for everybody (pid = the project, default the open one):
//   log(repo, branch)             commits of a branch, the newest first: its own ones, then main as it was when the branch was made. ownLog(repo, branch) = only its own: what a pull request holds
//   compare(repo, A, B)           [{p, l: "A"|"M"|"D", a, b}] between two points. point(repo, "main" | "feature/x" | "HEAD~2" | "3fa21c0") gives such a point
//   checkout(repo, name)          {ok} or {ok: false, dirty: [paths]}. A new name makes a branch from here and changes no file
//   push(repo)                    the branch he is on. main is protected: {ok: false, policy: true}. pull(repo) = also brings a newer main into his branch. unrecord(repo, commit) takes the last commit of a branch away again
//   moveToBranch(repo, name)      his commits on main go onto a branch
//   onDisk(path)                  the saved text of a file: what he typed and did not save does not count. forward(repo, from) = a merge without a merge commit
//   newer(repo)                   how many commits main has on the server that are not here. worktrees(repo) = the copies in which other chats work
import { watch, ref } from "vue";
import { S } from "./store.js";
import * as A from "./actions.js";
import { diff, takeBack } from "./diff.js";
import { OLDER, seed } from "../views/code/log.js";

const NEW = () => ({ branches: ["main"], pub: {}, main: {}, at: {}, theirs: [], known: false, note: null, merge: null, stash: [] });
/** main: texts on main. at: branch -> {branch, id} where it was made. theirs: commits on the server that he does not have yet ([{msg, who, at, set: {path: (text) => text}}]). known: Git has seen them. note: one line in Source Control {id, ...}. merge: a conflict that is open */
export const git = (repo, pid = S.projectId) => { S.git ||= {}; return (S.git[`${pid}/${repo}`] ||= NEW()); };
export const branchOf = (repo) => S.branch?.[repo] || "main";
export const branchesOf = (repo, pid = S.projectId) => [...new Set(["main", ...git(repo, pid).branches, branchOf(repo)])];
export const published = (repo, branch = branchOf(repo)) => branch === "main" || !!git(repo).pub[branch];
export const own = (pid = S.projectId) => !!S.projects.find((p) => p.id === pid)?.own;

/** the text that is saved. What he typed and did not save does not count for Git (Auto Save is off, as in VS Code) */
export const onDisk = (p, pid = S.projectId) => S.code[pid]?.dirty?.[p]?.was ?? S.files[pid]?.[p]?.text;
/** files of a repo with text that he typed and did not save. Nothing in Git may write over them */
export const unsaved = (repo, pid = S.projectId) => Object.entries(S.code[pid]?.dirty || {}).filter(([p, d]) => p.startsWith(repo + "/") && S.files[pid]?.[p] && d?.was !== undefined && d.was !== S.files[pid][p].text).map(([p]) => p);
// ---------- what changed in a repo. index = staged, work = not staged, merge = conflicts. l: M changed, A added, U untracked, D deleted
export function status(repo, pid = S.projectId) {
  const f = S.files[pid] || {}, c = S.code[pid] || {}, st = c.staged || {}, m = git(repo, pid).merge, index = [], work = [], merge = [], isNew = (o) => o.base === "" && (o.text !== "" || o.isNew);
  for (const p in f) { if (!p.startsWith(repo + "/")) continue; const o = f[p], s = st[p], n = isNew(o), t = onDisk(p, pid);
    if (m?.files[p] && (!m.files[p].done || marks(o.text))) { merge.push({ p, l: "!" }); continue; }
    if (s !== undefined && (n || s !== o.base)) index.push({ p, l: n ? "A" : "M" }); if (s === undefined ? n || t !== o.base : t !== s) work.push({ p, l: s === undefined && n ? "U" : "M" }); }
  for (const g of c.gone || []) if (g.path.startsWith(repo + "/")) (st[g.path] === null ? index : work).push({ p: g.path, l: "D", gone: true });
  const by = (a, b) => a.p.localeCompare(b.p); return { repo, index: index.sort(by), work: work.sort(by), merge: merge.sort(by) };
}
export const hash = (t) => { let h = 2166136261, k = 5381; for (const x of t) { h = Math.imul(h ^ x.charCodeAt(0), 16777619); k = (Math.imul(k, 33) ^ x.charCodeAt(0)) >>> 0; } return (h >>> 0).toString(16).padStart(8, "0") + k.toString(16).padStart(8, "0"); };
/** the 40 letters of a commit. The first 7 are the same as c.hash */
export const sha = (c, n = 40) => ((c.hash || hash(c.repo + c.msg).slice(0, 7)) + hash(c.msg + c.repo) + hash(c.repo + c.at) + hash(c.msg)).slice(0, n);

// ---------- history
const FIRST = { id: "first", msg: "chore: first version", at: "last week", who: "Jonas", first: true, old: true, sent: true }, idOf = (c) => c.id || hash(c.repo + c.msg), onMain = (c) => !c.branch || c.branch === "main", mine = (c) => c.at === "now" && !c.sent && !c.theirs && !c.old, waits = (c, b) => mine(c) && !(c.via && (c.branch || "main") !== b);   // via: the server has it, but on another branch than its own
/** the commit is not on the server yet, seen from this branch */
export const waiting = waits;
export const ownLog = (repo, branch = branchOf(repo), pid = S.projectId) => (S.commits[pid] || []).filter((c) => c.repo === repo && (branch === "main" ? onMain(c) : c.branch === branch));
// a merge brings the commits of the other branch along: they stand below it, as in git log. side: they changed another branch, so they say nothing about the text of this one
const joined = (l) => l.flatMap((c) => (c.merged ? [c, ...c.merged.map((x) => ({ ...x, side: true, branch: c.branch, sent: c.sent, via: c.via }))] : [c]));
/** is everything of this branch in the other one? */
export const mergedIn = (repo, name, branch, pid = S.projectId) => { const ids = new Set(log(repo, branch, pid).map(idOf)); return ownLog(repo, name, pid).every((c) => ids.has(idOf(c))); };
export function log(repo, branch = branchOf(repo), pid = S.projectId) {
  seed(pid); const l = joined(ownLog(repo, branch, pid)); if (branch === "main") return own(pid) ? l : [...l, { ...FIRST, repo }]; const a = git(repo, pid).at?.[branch], rest = log(repo, a?.branch && a.branch !== branch ? a.branch : "main", pid), i = a?.id ? rest.findIndex((c) => idOf(c) === a.id) : 0; return [...l, ...rest.slice(Math.max(0, i))];
}
/** commits of this branch that are not on the server */
export const ahead = (repo, pid = S.projectId) => log(repo, branchOf(repo), pid).filter((c) => waits(c, branchOf(repo))).length;
export const newer = (repo, pid = S.projectId) => git(repo, pid).theirs.length;
/** commits on the server that belong to the branch he is on, as far as Git has seen them */
export const behind = (repo, pid = S.projectId) => { const g = git(repo, pid); return g.known && branchOf(repo) === "main" ? g.theirs.length : 0; };
const untracked = (o) => o.base === "" && (o.text !== "" || o.isNew || o.kural !== undefined), F_ = (pid) => S.files[pid] || {}, goneOf = (pid) => S.code[pid]?.gone || [];
const mainText = (repo, path, pid) => { const m = git(repo, pid).main || {}, o = F_(pid)[path]; if (path in m) return m[path]; if (o) return untracked(o) ? null : o.base; return goneOf(pid).find((x) => x.path === path)?.base ?? null; };
/** the text of a file on a branch, null = it is not there */
export function tipOf(repo, branch, path, pid = S.projectId) {
  if (branch === "main") return mainText(repo, path, pid); const x = ownLog(repo, branch, pid).find((c) => c.set?.[path]); if (x) return x.set[path].to;
  const a = git(repo, pid).at?.[branch], from = a?.branch && a.branch !== branch ? a.branch : "main", l = log(repo, from, pid), i = a?.id ? l.findIndex((c) => idOf(c) === a.id) : 0; return textAt(l, Math.max(0, i), path, tipOf(repo, from, path, pid));
}
// one file through a list of commits, from the newest to the oldest: [text after commit 0, after commit 1, ...]
function walk(l, path, tip) { let cur = tip; return l.map((c) => { if (c.side) { const s = c.set?.[path]; return s ? [s.to, s.from] : [cur, cur]; } const s = c.set?.[path], f = !s && c.old && OLDER[c.msg]?.[path], t = s ? s.to : cur; cur = s ? s.from : f ? (cur === null ? null : f(cur)) : c.first ? null : cur; return [t, cur]; }); }
const textAt = (l, i, path, tip) => { if (l[i]?.side && l[i].set?.[path]) return l[i].set[path].to; const w = l.slice(0, i).filter((c) => !c.side); return w.length ? walk(w, path, tip).at(-1)[1] : tip; };
/** what one commit did to a file: {from, to} */
export const setOf = (repo, l, i, path, tip) => { const [to, from] = walk(l.slice(0, i + 1).filter((c, k) => !c.side || k === i), path, tip).at(-1); return { from, to }; };
export const pathsOf = (repo, pid = S.projectId) => [...new Set([...Object.keys(F_(pid)), ...goneOf(pid).map((x) => x.path), ...Object.keys(git(repo, pid).main || {}), ...(S.commits[pid] || []).flatMap((c) => Object.keys(c.set || {}))])].filter((p) => p.startsWith(repo + "/")).sort();
/** "main", "feature/x", "HEAD", "HEAD~2", "origin/main" or the first letters of a hash -> {branch, i, l} or null */
export function point(repo, ref = "HEAD", pid = S.projectId) {
  const m = ref.match(/^(.*?)((?:[~^]\d*)*)$/), name = (m[1] === "HEAD" || m[1] === "@" || !m[1] ? branchOf(repo) : m[1]), back = [...m[2].matchAll(/([~^])(\d*)/g)].reduce((n, x) => n + (x[1] === "~" && x[2] ? +x[2] : 1), 0); let branch = name, i = 0, l;
  const o = name.match(/^(?:remotes\/)?origin\/(.+)$/); if (o && (o[1] === "main" || git(repo, pid).pub[o[1]])) { branch = o[1]; l = log(repo, branch, pid); i = Math.max(0, l.findIndex((c) => !waits(c, branch))); }
  else if (branchesOf(repo, pid).includes(name)) l = log(repo, name, pid);
  else if (/^[0-9a-f]{4,40}$/.test(name)) { for (const b of branchesOf(repo, pid)) { const t = log(repo, b, pid), k = t.findIndex((c) => sha(c).startsWith(name)); if (k >= 0) { branch = b; l = t; i = k; break; } } }
  if (!l) return null; for (let k = back; k > 0; k--) { const main_ = !l[i]?.side; i++; while (main_ && l[i]?.side) i++; } return i < l.length || !l.length ? { branch, i, l } : null;
}
export const textIn = (repo, pt, path, pid = S.projectId) => textAt(pt.l, pt.i, path, tipOf(repo, pt.branch, path, pid));
const letter = (a, b) => (a === null ? "A" : b === null ? "D" : "M");
export const compare = (repo, x, y, pid = S.projectId) => pathsOf(repo, pid).map((p) => ({ p, a: textIn(repo, x, p, pid), b: textIn(repo, y, p, pid) })).filter((d) => d.a !== d.b).map((d) => ({ ...d, l: letter(d.a, d.b) }));
/** what one commit changed */
export const changesOf = (repo, pt, pid = S.projectId) => pathsOf(repo, pid).map((p) => ({ p, ...setOf(repo, pt.l, pt.i, p, tipOf(repo, pt.branch, p, pid)) })).filter((d) => d.from !== d.to).map((d) => ({ p: d.p, a: d.from, b: d.to, l: letter(d.from, d.to) }));
/** the point where a branch left main, for "main...feature" */
export const forkOf = (repo, a, b) => { const ids = new Set(a.l.slice(a.i).map(idOf)), i = b.l.findIndex((c, k) => k >= b.i && ids.has(idOf(c))); return i < 0 ? b : { ...b, i }; };

// ---------- one commit on one branch
/** changes: {path: [old, neu]}, texts of file.base before and after, null = no file. Returns the commit. needs: files with lines that are not on this branch, they went along */
export function record(repo, branch, changes, o = {}) {
  const pid = o.pid || S.projectId, g = git(repo, pid), set = {}, needs = []; g.main ||= {}; grow(repo, branch, "main", pid);
  for (const [p, [old, neu]] of Object.entries(changes)) {
    if (!(p in g.main)) g.main[p] = old; const from = tipOf(repo, branch, p, pid), r = neu === null || old === null || from === null || from === old ? { text: neu, clash: [] } : takeBack(old, from, neu, true); set[p] = { from, to: r.text }; if (r.clash.length || (from === null && old !== null)) needs.push(p);
    if (branch === "main") g.main[p] = r.text;
  }
  const paths = Object.keys(set), { pid: _, ...more } = o, x = { id: A.uid(), repo, branch, at: "now", time: Date.now(), who: "You", body: "", ...more, paths, files: paths.length, set, part: true, needs }; x.hash = hash(repo + branch + x.msg + JSON.stringify(set)).slice(0, 7); (S.commits[pid] ||= []).unshift(x); return S.commits[pid][0];
}
function grow(repo, name, from, pid) { const g = git(repo, pid); g.at ||= {}; if (!g.branches.includes(name)) g.branches.push(name); if (name !== "main" && !g.at[name]) { const top = log(repo, from, pid)[0]; g.at[name] = { branch: from, id: top ? idOf(top) : "" }; } }
/** Takes a commit away again. The files on the screen keep their texts, so the lines are "changed" once more */
export function unrecord(repo, x, pid = S.projectId) {
  const l = S.commits[pid] || [], i = l.findIndex((c) => c === x || (x.id && c.id === x.id)), F = F_(pid), g = git(repo, pid); if (i < 0) return null; const c = l[i], home = c.branch || "main", heir = Object.keys(g.at).find((n) => n !== home && (g.at[n].branch || "main") === home && g.at[n].id === idOf(c));
  if (heir) { const t = log(repo, home, pid), next = t[t.indexOf(c) + 1]; c.branch = heir; g.at[heir] = { branch: home, id: next ? idOf(next) : "" }; if (c.via) { c.sent = true; c.via = false; } } else l.splice(i, 1);   // another branch was made from this commit: it stays there
  for (const [p, s] of Object.entries(c.set || {})) { if (home === "main") g.main[p] = s.from; const o = F[p], back = c.prev?.base && p in c.prev.base ? c.prev.base[p] : undefined; if (s.to === null) { if (!o && !goneOf(pid).some((z) => z.path === p)) (S.code[pid].gone ||= []).push({ path: p, base: s.from }); } else if (o) { o.base = back !== undefined ? back ?? "" : o.base === s.to ? s.from ?? "" : s.from === null ? "" : takeBack(s.to, o.base, s.from, true).text; if (s.from === null) o.isNew = true; } }
  return c;
}

// ---------- branches
const put = (pid, p, t) => { const F = F_(pid), c = S.code[pid], o = F[p]; if (t === null) { if (!o) return; delete F[p]; if (c?.open) { const k = c.open.indexOf(p); if (k >= 0) c.open.splice(k, 1); if (c.active === p) c.active = c.open[Math.max(0, k - 1)] || ""; if (c.split === p) c.split = ""; if (c.diff === p) c.diff = ""; } } else if (o) { o.text = o.base = t; o.isNew = false; delete o.kural; } else F[p] = { text: t, base: t }; delete S.pending[p]; if (S.rev?.ask) delete S.rev.ask[p]; if (c?.staged) delete c.staged[p]; if (c?.dirty) delete c.dirty[p]; };
export function checkout(repo, name, pid = S.projectId) {
  const g = git(repo, pid), cur = branchOf(repo), F = F_(pid); if (name === cur) return { ok: true, same: true }; if (g.merge) return { ok: false, merging: true };
  if (!branchesOf(repo, pid).includes(name)) { grow(repo, name, cur, pid); (S.branch ||= {})[repo] = name; g.note = null; return { ok: true, fresh: true }; }
  const st = status(repo, pid), loose = unsaved(repo, pid), open = new Set([...[...st.index, ...st.work].map((x) => x.p), ...loose]), next = pathsOf(repo, pid).map((p) => [p, tipOf(repo, name, p, pid), F[p] ? (untracked(F[p]) ? null : F[p].base) : goneOf(pid).find((x) => x.path === p)?.base ?? null]).filter(([, a, b]) => a !== b), dirty = next.map((x) => x[0]).filter((p) => open.has(p));
  if (dirty.length) { const typed = dirty.filter((p) => loose.includes(p)); g.note = { id: "switch", to: name, files: dirty, unsaved: typed }; return { ok: false, dirty, unsaved: typed }; } for (const [p, t] of next) put(pid, p, t); (S.branch ||= {})[repo] = name; g.note = null; return { ok: true, files: next.length };
}
/** his commits on main that are not on the server go onto a branch; main is as on the server again */
export function moveToBranch(repo, name, pid = S.projectId) { const g = git(repo, pid), l = ownLog(repo, "main", pid).filter(mine); for (const c of l) { for (const [p, s] of Object.entries(c.set || {})) g.main[p] = s.from; c.branch = name; } g.at[name] = { branch: "main", id: idOf(log(repo, "main", pid)[0] || {}) }; if (!g.branches.includes(name)) g.branches.push(name); if (branchOf(repo) === "main") (S.branch ||= {})[repo] = name; g.note = null; return l.length; }
/** git merge without a merge commit: this branch has nothing that the other one lacks, so it only moves on */
export function forward(repo, from, pid = S.projectId) {
  const g = git(repo, pid), b = branchOf(repo), a = g.at[from], top = log(repo, b, pid)[0], l = ownLog(repo, from, pid); if (!l.length || !top || (a?.branch || "main") !== b || a.id !== idOf(top)) return false;
  for (const c of l) { c.branch = b; if (c.sent) { c.sent = false; c.via = true; } if (b === "main") for (const [p, s] of Object.entries(c.set || {})) g.main[p] = l.find((x) => x.set?.[p]).set[p].to; } g.at[from] = { branch: b, id: idOf(l[0]) }; return true;
}
/** the copies in which other chats and agents work: [{at, branch}] */
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
export const worktrees = (repo, pid = S.projectId) => S.chats.filter((c) => c.project === pid).flatMap((c) => [...(/working|join/.test(c.split?.state) ? c.split.parts.filter((p) => p.repo === repo && !/wait|kept|gone/.test(p.state)).map((p) => ({ chat: c, branch: "kural/" + slug(p.n), at: `~/.kural/copies/${repo}-${slug(p.n)}` })) : []), ...(c.status === "run" && c.copy && (c.did || []).some((p) => p.startsWith(repo + "/")) ? [{ chat: c, branch: c.branch || "kural/" + slug(c.title), at: `~/.kural/copies/${repo}-${slug(c.title)}` }] : [])]);

// ---------- the server. push: refused when somebody was faster, and on main always (Azure DevOps wants a pull request). pull: takes their commits, or ends in a conflict
export const syncing = ref("");
const slow = async (repo, fn) => { if (syncing.value) return { ok: false, busy: true }; syncing.value = repo; await A.sleep(800); syncing.value = ""; return fn(); }, away = (g) => { g.note = { id: "offline" }; return { ok: false, offline: true }; };
export const push = (repo) => slow(repo, () => {
  const g = git(repo), b = branchOf(repo), n = ahead(repo); if (S.fault === "offline") return away(g); if (b === "main" && g.theirs.length) { g.known = true; g.note = { id: "refused" }; return { ok: false, refused: g.theirs.length }; } if (b === "main" && n) { g.note = { id: "policy" }; return { ok: false, policy: true }; }
  for (const x of log(repo, b)) if (mine(x)) x[(x.branch || "main") === b ? "sent" : "via"] = true; const fresh = !published(repo); g.pub[b] = true; g.note = null; return { ok: true, n, fresh };
});
export const fetch = (repo) => slow(repo, () => { const g = git(repo); if (S.fault === "offline") return away(g); g.known = true; return { ok: true, n: g.theirs.length }; });
// o.own: only what belongs to the branch he is on, as "git pull" does it. Without it a newer main comes into his branch, too: that is what a pull request needs
export const pull = (repo, o = {}) => slow(repo, () => {
  const pid = S.projectId, g = git(repo), F = S.files[pid], c = S.code[pid], b = branchOf(repo); if (S.fault === "offline") return away(g); if (g.merge) return { ok: false, merging: true };
  const n = b === "main" || !o.own ? g.theirs.length : 0; if (!n) { if (b !== "main") g.known = true; g.note = null; return { ok: true, n: 0 }; }
  const paths = [...new Set(g.theirs.flatMap((x) => Object.keys(x.set)))], st = status(repo), loose = unsaved(repo), open = paths.filter((p) => loose.includes(p) || [...st.work, ...st.index].some((x) => x.p === p)); if (open.length) { g.known = true; g.note = { id: "dirty", files: open }; return { ok: false, dirty: open }; }   // Git never writes over lines that are not committed
  const l = log(repo, "main"), k = Math.max(0, l.findIndex((x) => !mine(x))), old = Object.fromEntries(paths.map((p) => [p, textAt(l, k, p, tipOf(repo, "main", p))])), his = { ...old }, land = [];
  for (const x of g.theirs) { const set = {}; for (const [p, fn] of Object.entries(x.set)) { const to = fn(his[p] ?? ""); set[p] = { from: his[p], to }; his[p] = to; } const y = { repo, branch: "main", msg: x.msg, who: x.who, at: x.at, set, paths: Object.keys(set), files: Object.keys(set).length, theirs: true, sent: true, id: A.uid() }; y.hash = hash(repo + x.msg + x.who).slice(0, 7); land.unshift(y); }
  const ours = Object.fromEntries(paths.map((p) => [p, tipOf(repo, b, p)])), plainly = b === "main" && !k, both = {}, clash = {};
  for (const p of paths) { if (plainly || ours[p] === old[p]) continue; const r = three(old[p] ?? "", ours[p] ?? "", his[p]); if (r.clash) clash[p] = { ours: ours[p] ?? "", theirs: his[p], base: old[p] ?? "", text: r.text, done: false }; else both[p] = r.text; }
  const msg = `Merge branch 'main' of ssh.dev.azure.com:v3/weldcell/tools/${repo}`, m = { msg: b === "main" ? msg : `Merge branch 'main' into ${b}`, files: clash, land, his, old, both, branch: b, theirs: land, back: { theirs: g.theirs, before: {} } }, seen = (p) => (F[p] ? F[p].base : old[p] ?? "");
  for (const p of paths) { const o = F[p], now = seen(p); m.back.before[p] = o ? { text: o.text, base: o.base } : null; if (clash[p]) { F[p].text = clash[p].text; continue; } const t = now === (old[p] ?? "") ? his[p] : (both[p] !== undefined && now === ours[p]) ? both[p] : three(old[p] ?? "", now, his[p]).text; if (o) { o.text = o.base = t; o.isNew = false; } else F[p] = { text: t, base: t }; }
  Object.assign(g, { theirs: [], known: false, note: null }); if (Object.keys(clash).length) { g.merge = m; if (c) (c.msg ||= {})[repo] = m.msg; return { ok: false, clash: Object.keys(clash), n }; }
  join(repo, m, plainly); return { ok: true, n, files: paths.length, merged: !plainly };
});
// their commits go into the list, below the ones he has not sent. Then the merge commit, when there is something to merge
function join(repo, m, plainly, done = {}, msg = m.msg) {
  const pid = S.projectId, g = git(repo), l = S.commits[pid]; let at = l.findIndex((x) => x.repo === repo && onMain(x) && !mine(x)); if (at < 0) at = l.length; l.splice(at, 0, ...m.land); const all = { ...m.both, ...done };
  if (m.branch !== "main") { for (const p in m.his) g.main[p] = m.his[p]; g.at[m.branch] = { branch: "main", id: m.land[0].id }; }
  else for (const p in m.his) if (!(p in all)) g.main[p] = m.his[p]; if (plainly) return null;
  const set = Object.fromEntries(Object.entries(all).map(([p, to]) => [p, { from: m.files[p]?.ours ?? tipOf(repo, m.branch, p), to }])), x = { id: A.uid(), repo, branch: m.branch, msg: msg.trim().split("\n")[0] || m.msg, body: "", at: "now", time: Date.now(), who: "You", merge: true, part: true, set, paths: Object.keys(m.his), files: Object.keys(m.his).length }; x.hash = hash(repo + x.msg + m.land[0].id).slice(0, 7); if (m.branch === "main") for (const p in all) g.main[p] = all[p]; l.unshift(x); return x;
}
/** Pull what others did, then push. This is VS Code's Sync. */
export async function sync(repo) { const a = await pull(repo, { own: true }); return a.ok ? { ...(await push(repo)), pulled: a.n } : a; }

// three versions into one. Lines that both changed get Git's marks
export function three(base, ours, theirs) {
  const L = (t) => (t === "" ? [] : t.replace(/\n$/, "").split("\n")), ops = (b) => { const out = []; let i = 0, o = null; for (const l of diff(base, b)) { if (l.t === " ") { i++; o = null; continue; } if (!o) out.push((o = { at: i, del: 0, add: [] })); if (l.t === "-") { o.del++; i++; } else o.add.push(l.s); } return out; };
  const x = L(base), a = ops(ours), b = ops(theirs), hit = (o, q) => (o.at < q.at + Math.max(1, q.del) && q.at < o.at + Math.max(1, o.del)), out = [], done = new Set(); let pos = 0, clash = false;
  for (const o of [...a.map((z) => [z, 0]), ...b.map((z) => [z, 1])].sort((p, q) => p[0].at - q[0].at || p[1] - q[1])) {
    const [k, side] = o; if (done.has(k)) continue; const q = (side ? a : b).find((z) => !done.has(z) && hit(k, z)); out.push(...x.slice(pos, Math.max(pos, k.at)));
    if (q) { const m = side ? q : k, h = side ? k : q, from = Math.min(m.at, h.at), to = Math.max(m.at + m.del, h.at + h.del); done.add(q); if (m.add.join("\n") === h.add.join("\n")) out.push(...m.add); else { clash = true; const fill = (z) => [...x.slice(from, z.at), ...z.add, ...x.slice(z.at + z.del, to)]; out.push("<<<<<<< HEAD", ...fill(m), "=======", ...fill(h), ">>>>>>> origin/main"); } pos = Math.max(pos, to); }
    else { out.push(...k.add); pos = Math.max(pos, k.at + k.del); } done.add(k);
  }
  out.push(...x.slice(pos)); return { text: out.length ? out.join("\n") + "\n" : "", clash };
}
export const marks = (t) => /^(<{7}|={7}|>{7})/m.test(t || "");
/** A file of the merge is settled: it goes into Staged Changes. false: the marks are still in it */
export function settleFile(repo, p) { const m = git(repo).merge, c = S.code[S.projectId], o = S.files[S.projectId][p]; if (!m?.files[p]) return true; if (marks(o.text)) return false; m.files[p].done = true; (c.staged ||= {})[p] = o.text; return true; }
/** The merge commit. false: a file still has a conflict */
export function commitMerge(repo, msg) {
  const g = git(repo), m = g.merge, f = S.files[S.projectId], c = S.code[S.projectId]; if (!m || Object.entries(m.files).some(([p, x]) => !x.done || marks(f[p]?.text))) return false; const done = {};
  for (const p in m.files) { done[p] = f[p].base = c.staged?.[p] ?? f[p].text; if (c.staged) delete c.staged[p]; delete S.pending[p]; delete f[p].kural; } join(repo, m, false, done, msg || m.msg); g.merge = null; g.note = null; return true;
}
export function abortMerge(repo) { const g = git(repo), c = S.code[S.projectId], f = S.files[S.projectId], b = g.merge?.back; if (!b) return; for (const [p, o] of Object.entries(b.before)) { if (o) Object.assign(f[p], o); else delete f[p]; if (c.staged) delete c.staged[p]; delete S.pending[p]; } if (c.msg?.[repo] === g.merge.msg) delete c.msg[repo]; Object.assign(g, { merge: null, theirs: b.theirs, known: true }); }

/** Somebody else was faster: for "Things to try". list: [{msg, who, at, set: {path: (text) => text}}], the oldest first */
export function others(repo, list, pid = S.projectId) { const g = git(repo, pid); g.theirs = list; g.known = false; g.note = null; }
watch(() => S.epoch, () => (syncing.value = ""));
