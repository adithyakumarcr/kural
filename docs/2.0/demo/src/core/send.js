// From the files of a chat to pull requests: check, commit, push, open, and what the pipeline says. Every step works on the same Git as Source Control (git.js). Owner: changes
import { watch } from "vue";
import { S, didOf, repoOf, base } from "./store.js";
import * as A from "./actions.js"; import { checkOf, runCheck, CHECK, testsOf } from "./checks.js"; import { messageFor, reposIn, sayWhy, ownDiff, baseOf, settled, unmark } from "./changes.js"; import { takeBack, leans } from "./diff.js";
import { git, ownLog, own as noServer, branchOf, others, pull, record, tipOf, log, unrecord, pathsOf } from "./git.js";
const ownP = (pid) => !!S.projects.find((p) => p.id === pid)?.own, plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const prsOf = (c) => c.items.filter((i) => i.k === "prs");
// ---------- one commit of a chat: only its own lines, on its own branch (git.js: record). His files keep all lines
const patch = (d, onto) => (onto === null ? d.to : d.from === onto ? d.to : takeBack(d.from, onto, d.to, true).text);
function commitOwn(c, repo, paths, msg, branch, onto) {
  const pid = c.project, F = S.files[pid], k = S.code[pid], [head, ...rest] = String(msg).trim().split("\n"), changes = {}, prev = { base: {}, gone: [] }, work = {}; const g0 = git(repo, pid); if (!ownLog(repo, branch, pid).length) delete g0.at[branch]; if (onto) { const g = g0; if (!g.at[branch]) { if (!g.branches.includes(branch)) g.branches.push(branch); g.at[branch] = { branch: onto, id: log(repo, onto, pid)[0]?.id }; } }
  for (const p of paths) { const f = F[p], d = ownDiff(c, p), old = baseOf(f), neu = patch(d, old); changes[p] = [old, neu]; prev.base[p] = f.base; work[p] = { ...c.work[p] }; f.base = neu; f.isNew = false; }
  const x = record(repo, branch, changes, { pid, msg: head, body: rest.join("\n").trim(), chat: c.id, prev, work }); for (const p of paths) { settled(c, p, x.hash); if (F[p].text === F[p].base) { delete S.pending[p]; if (k?.dirty) delete k.dirty[p]; } if (k?.staged && k.staged[p] !== undefined && F[p].text === F[p].base) delete k.staged[p]; }
  (S.branch ||= {})[repo] = g0.auto = branch; A.tick("commit"); return x;
}
/** Everything that changed in a repo, on the branch he is on: "git commit -a". Used by words like "commit" without a chat */
export function commit(repo, msg, o = {}) {
  const pid = o.pid || S.projectId, F = S.files[pid] || {}, l = (o.paths || Object.keys(F)).filter((p) => repoOf(p) === repo && F[p] && F[p].text !== F[p].base); if (!l.length) return 0; const [head, ...rest] = String(msg).trim().split("\n"), prev = { base: Object.fromEntries(l.map((p) => [p, F[p].base])), gone: [] }, changes = Object.fromEntries(l.map((p) => [p, [baseOf(F[p]), F[p].text]]));
  for (const p of l) { F[p].base = F[p].text; F[p].isNew = false; delete S.pending[p]; if (S.code[pid]?.staged) delete S.code[pid].staged[p]; if (S.code[pid]?.dirty) delete S.code[pid].dirty[p]; } record(repo, branchOf(repo), changes, { pid, msg: head, body: rest.join("\n").trim(), prev }); A.tick("commit"); return l.length;
}
// A commit that did not come from a chat (Source Control, terminal): are lines of a chat in it? Then they are committed, and the chat with nothing left is done
function settle(pid, x) {
  const F = S.files[pid]; x.took = []; for (const c of S.chats) if (c.project === pid && !c.parent && c.work) { for (const p of Object.keys(c.work)) { if (repoOf(p) !== x.repo || !F[p]) continue; const d = ownDiff(c, p), b = x.set ? (x.set[p] ? x.set[p].to : undefined) : baseOf(F[p]); if (b === undefined || b === null || d.from === d.to || patch(d, b) !== b) continue; x.took.push({ chat: c.id, path: p, work: { ...c.work[p] } }); settled(c, p, x.hash || "now"); } const mine = x.took.filter((t) => t.chat === c.id); if (mine.length && x.branch === c.branch && !noServer(pid)) ofChat(c, x, mine.length); if (mine.length && !didOf(c).length && !/run|ask/.test(c.status)) { c.status = "done"; c.sub = "committed"; } }
}
// a commit by hand on the branch of the chat stands in the chat like its own ones: "cell-api  2 files, not pushed", so the pull request is one click away
function ofChat(c, x, n) {
  let it = prsOf(c).findLast((i) => i.branch === c.branch); if (!it) { c.items.push({ k: "prs", id: A.uid(), branch: c.branch, what: "commit", list: [] }); it = c.items.at(-1); }
  const r = it.list.find((y) => y.repo === x.repo), all = (r?.hand || 0) + n; if (r?.n || r?.state === "busy" || r?.todo) return; if (r) Object.assign(r, { id: x.id, hand: all, state: "committed", why: "", text: `${plural(all, "file")}, not pushed` }); else it.list.push({ repo: x.repo, id: x.id, hand: n, state: "committed", text: `${plural(n, "file")}, not pushed` });
}
// ---------- one truth for the branch: a repo with open work of a chat stands on the branch of that chat, from the first change on (git.js, "ONE TRUTH")
const openIn = (pid, repo) => S.chats.filter((c) => c.project === pid && !c.parent && c.branch && didOf(c).some((p) => repoOf(p) === repo)).sort((a, b) => first(a, repo) - first(b, repo)), first = (c, repo) => Math.min(...Object.entries(c.work || {}).filter(([p]) => repoOf(p) === repo).map(([, w]) => w.n));
function stand(repo, pid) {
  if (noServer(pid) || A.gitMissing?.()) return; const g = git(repo, pid), cur = branchOf(repo), l = openIn(pid, repo), auto = cur === "main" || cur === g.auto || S.chats.some((c) => c.project === pid && c.branch === cur); if (g.merge || !auto || l.some((c) => c.branch === cur)) return;
  if (l.length) (S.branch ||= {})[repo] = g.auto = l[0].branch; else if (cur !== "main" && cur === g.auto && !ownLog(repo, cur, pid).length) { S.branch[repo] = "main"; g.auto = ""; g.branches = g.branches.filter((b) => b !== cur); }
}
const stood = {}; let day0 = null; watch(() => { const pid = S.projectId; return [S.epoch, pid, ...(S.projects.find((p) => p.id === pid)?.repos || []).map((r) => r.id + "=" + openIn(pid, r.id).map((c) => c.branch).join())]; }, ([ep, pid, ...l]) => { if (ep !== day0) { day0 = ep; for (const k in stood) delete stood[k]; } for (const x of l) { const repo = x.split("=")[0], k = pid + "/" + repo; if (stood[k] === x || (stood[k] === undefined && x.endsWith("="))) { stood[k] = x; continue; } stood[k] = x; stand(repo, pid); } }, { flush: "sync" });
/** the text of a file without the lines of chats that stand on another branch: what a commit by hand takes */
export function onlyHere(path, text, pid = S.projectId) {
  const b = branchOf(repoOf(path)); if (!S.chats.some((c) => c.project === pid && c.branch === b)) return text;
  for (const c of S.chats.filter((x) => x.project === pid && !x.parent && x.work?.[path] && x.branch && x.branch !== b).sort((a, d) => d.work[path].n - a.work[path].n)) { const w = c.work[path]; text = w.after === text ? w.before : takeBack(w.after, text, w.before, false).text; } return text;
}
// pushed from Source Control or the terminal, or undone there: the row in the chat says so
watch(() => S.chats.flatMap((c) => prsOf(c).flatMap((it) => it.list.filter((x) => x.state === "committed" && x.id).map((x) => [x.id, S.commits[c.project]?.find((y) => y.id === x.id)?.sent]))).join(), () => {
  if (S.rev.run?.busy) return; for (const c of S.chats) for (const it of prsOf(c)) { for (const x of [...it.list]) if (x.state === "committed" && x.id) { const y = (S.commits[c.project] || []).find((k) => k.id === x.id); if (!y) it.list = it.list.filter((k) => k !== x); else if (y.sent) Object.assign(x, { state: "pushed", text: "pushed" }); } if (!it.list.length) c.items = c.items.filter((k) => k !== it); }
});
watch(() => [S.projectId, S.commits[S.projectId]?.[0]], ([pid, x], [was] = []) => { if (x && !x.old && !x.theirs && x.at === "now" && !x.chat && !x.took && !x.merge && pid === was) settle(pid, x); }, { flush: "sync" });
// an undone commit gives the lines back to their chat
let last = []; watch(() => [...(S.commits[S.projectId] || [])], (l) => { const pid = S.projectId; for (const { pid: q, x } of last) if (q === pid && !l.includes(x) && !x.sent) for (const [id, p, w] of x.chat ? Object.entries(x.work || {}).map(([p, w]) => [x.chat, p, w]) : (x.took || []).map((t) => [t.chat, t.path, t.work])) { const c = S.chats.find((k) => k.id === id); if (!c || !S.files[pid]?.[p]) continue; (c.work ||= {})[p] = w; if (!c.did.includes(p)) c.did.push(p); unmark(c, p, x.hash); } last = l.filter((x) => x.chat || x.took?.length).map((x) => ({ pid, x })); }, { flush: "sync" });

// ---------- how and where
export const howOf = (pid = S.projectId) => ownP(pid) ? { what: "commit", check: false } : (S.rev.how[pid] || { what: "pr", check: true });
export const setHow = (o, pid = S.projectId) => { S.rev.how[pid] = { ...howOf(pid), ...o }; };
// the name says what the change is about, in a few words, and does not follow the title of the chat
const KNOWN = [[/pre-?flow/i, "feature/gas-preflow"], [/handle|glove/i, "feature/bigger-handles"], [/log ?in|tablet/i, "fix/login-on-tablet"], [/\bdark|night/i, "feature/dark-panel"], [/panel.*\blight\b|\blight\b.*panel|too dark/i, "feature/light-panel"], [/(bigger|larger) (text|letters|numbers)|(text|letters|numbers).*(bigger|larger)/i, "feature/bigger-text"], [/save button/i, "feature/save-button"], [/\bwarn/i, "feature/short-gas-warning"], [/arc\b.*(late|slow)|300 ms/i, "fix/slow-arc-start"], [/translat|german|deutsch/i, "feature/german-texts"], [/\bunits?\b/i, "feature/units"], [/\btests? for/i, "test/more-tests"]], STOP = /^(a|an|the|to|of|for|in|on|at|and|or|so|is|are|be|it|its|this|that|these|my|our|your|me|us|we|i|you|please|can|could|should|let|make|do|does|have|has|get|add|change|put|with|from|as|every|all|new|now|then|there|when|kural|operator|also|just|want|need|fix|repair|solve|too|down|what|which|how|says?|needs?|does|should)$/, DOES = /^(please )?(show|add|make|write|explain|say|tell|put|use|remove|change|set|let|hide|move|send|check|keep|open|close|turn|switch|build|create|warn|rename|call|fix|repair|update|record|translate|give|i (need|want)|we (need|want))\b/i;
/** the name of a piece of work, in a few words, from what he wrote: "make the handles bigger" -> "bigger handles" */
export const workName = (t = "") => { const hit = KNOWN.find(([re]) => re.test(t)); return hit ? hit[1].split("/")[1].replace(/-/g, " ").replace("preflow", "pre-flow") : t.split(/[\n.!?]/)[0].replace(/^(please|can you|could you)\s+/i, "").trim().slice(0, 60); };
export function nameBranch(c) {
  if (ownP(c.project) || A.gitMissing?.()) return ""; const me = c.items.findLast((i) => i.k === "me" && i.t?.trim().split(/\s+/).length > 2)?.t || "", said = c.split && /working|join|done|plan/.test(c.split.state) ? c.split.title : me || c.title || "", hit = KNOWN.find(([re]) => re.test(said)) || (me ? null : KNOWN.find(([re]) => re.test(c.title)));
  const sl = said.toLowerCase().match(/\bslider (?:for|to set) (?:the |a )?([a-z][a-z-]+)/) || said.toLowerCase().match(/\b(?:add|make|build|need|want) (?:an? |the |new )*([a-z][a-z -]*?) slider/); if (sl && !hit) return free(c, `feature/${sl[1].trim().replace(/ /g, "-")}-slider`);
  const from = me && said === me && !DOES.test(me) && c.title && !/^New chat/.test(c.title) ? c.title : said, w = from.split(/[.!?\n]/)[0].toLowerCase().replace(/[^a-z0-9 -]/g, " ").split(/\s+/).filter((x) => x.length > 1 && !STOP.test(x) && !/^\d+$/.test(x)).slice(0, 4).join("-").slice(0, 32).replace(/-$/, ""), name = hit?.[1] || (/\b(fix|repair|solve|bug|broken|wrong|fails?)\b/i.test(said) ? "fix/" : "feature/") + (w || "changes"); return free(c, name);
}
function free(c, name) { let n = name, i = 2; while (S.chats.some((x) => x !== c && x.project === c.project && x.branch === n) || (S.commits[c.project] || []).some((x) => x.branch === n && x.chat !== c.id)) n = `${name}-${i++}`; return n; }
export const branchFor = (c) => c.branch || nameBranch(c) || branchOf(reposIn(didOf(c), c.project)[0]);
/** Another chat has lines that this one is built on. {chat, path, open: true} = they are not committed yet, that one goes first. {branch} = its branch, this one is made from there */
export function builtOn(c, repo) {
  const pid = c.project, b = c.branch, others = S.chats.filter((x) => x !== c && x.project === pid && !x.parent), minus = (t, q) => takeBack(q.after, t, q.before ?? "", true).text;
  for (const p of didOf(c)) { const w = c.work?.[p]; if (repoOf(p) !== repo || !w) continue; const d = ownDiff(c, p), t = tipOf(repo, b && git(repo, pid).at?.[b] ? b : "main", p, pid); if (t === null ? w.isNew || !d.from : t === d.from || !leans(d.from, t, d.to)) continue;
    const o = others.find((x) => x.work?.[p] && leans(w.before, minus(w.before, x.work[p]), w.after)); if (o) return { chat: o, path: p, open: true };
    const k = (S.commits[pid] || []).find((x) => x.repo === repo && x.chat && x.chat !== c.id && x.branch !== b && x.set?.[p] && (t === null || leans(d.from, minus(d.from, { before: x.set[p].from, after: x.set[p].to }), d.to))); if (k) return { chat: S.chats.find((x) => x.id === k.chat), path: p, branch: k.branch }; }
  return null;
}
export const badBranch = (b, pid = S.projectId) => (!b.trim() ? "The branch needs a name." : b.trim() === "main" && !ownP(pid) ? "main is protected. Choose another name." : /[~^:?*[\\\s]|\.\.|\/$|^[/.-]/.test(b.trim()) ? "Git does not allow this name." : "");
// what stops a commit or a push in the middle: "git" | "disk" | "folder" | "offline" | "". The row waits, and goes on by itself when it is gone
const offline = () => S.fault === "offline" || S.faults?.some((f) => f.id === "offline"), stops = (repo, pid, net) => (A.gitMissing?.() ? "git" : A.diskFull?.() ? "disk" : A.folderGone?.(repo, pid) ? "folder" : net && offline() ? "offline" : "");
const WAITS = { git: "Git is missing", disk: "the disk is full", folder: "the folder is not there", offline: "no internet" }, held = (x, why, w) => Object.assign(x, { state: "refused", why, text: `${w}, ${WAITS[why]}` });
/** The open pull request of this chat for a repo and a branch. */
export const prOf = (c, repo, branch) => prsOf(c).filter((i) => i.branch === branch).flatMap((i) => i.list).filter((r) => r.repo === repo && r.n).at(-1);
const FIRST = { "weld-module": 412, "cell-api": 87, "cell-panel": 231, "cell-deploy": 19 }, nextNr = (repo) => (S.rev.nums[repo] = (S.rev.nums[repo] || (FIRST[repo] ?? 30) - 1) + 1);

// ---------- commit, push, pull requests for the files of one chat
// opts: {branch, msgs: {repo: text}, repos: [only these], push, pr, check}. What is missing comes from his last choice.
export async function commitChat(c = S.chats.find((x) => x.id === S.chatId), o = {}) {
  c &&= S.chats.find((x) => x.id === c.parent) || c; if (!c || S.rev.run?.busy || A.gitMissing?.() || A.diskFull?.()) return null; const pid = c.project, how = howOf(pid), what = o.pr ? "pr" : o.push ? "push" : o.pr === false || o.push === false ? "commit" : how.what, check = o.check ?? how.check, paths = didOf(c).filter((p) => !o.repos || o.repos.includes(repoOf(p))), repos = reposIn(paths, pid), day = S.epoch, branch = (o.branch || branchFor(c)).trim(); if (!repos.length || badBranch(branch, pid)) return null;
  S.rev.run = { chat: c.id, busy: true, failed: [], list: repos.map((r) => ({ repo: r, state: "wait", text: "" })) }; const run = S.rev.run, rows = run.list, mine = (r) => paths.filter((p) => repoOf(p) === r);
  if (check) { const res = await Promise.all(rows.map(async (x) => { if (!/none|err/.test(checkOf(x.repo, pid).state)) return true; x.state = "busy"; x.text = "checking"; const ok = await runCheck(x.repo, pid); x.state = "wait"; x.text = checkOf(x.repo, pid).text; if (ok === false) x.state = "failed"; return ok !== false; })); if (res.includes(false)) { Object.assign(run, { busy: false, failed: rows.filter((x) => x.state === "failed").map((x) => x.repo) }); return { failed: run.failed }; } }
  if (repos.some((r) => builtOn(c, r)?.open)) return Object.assign(run, { busy: false }), null; const onto = Object.fromEntries(repos.map((r) => [r, builtOn(c, r)?.branch])), count = Object.fromEntries(repos.map((r) => [r, mine(r).length])), msgs = Object.fromEntries(repos.map((r) => [r, o.msgs?.[r]?.trim() || messageFor(r, paths, c, pid)])); c.branch = branch;
  for (const x of rows) { await A.sleep(220); if (S.epoch !== day) return null; const why = stops(x.repo, pid); if (why) { held(x, why, "not committed").todo = { msg: msgs[x.repo], onto: onto[x.repo] }; continue; }
    x.id = commitOwn(c, x.repo, mine(x.repo).filter((p) => c.work?.[p] && S.files[pid][p]), msgs[x.repo], branch, onto[x.repo]).id; if (onto[x.repo]) x.onto = onto[x.repo]; x.state = "committed"; x.text = "committed"; }
  if (!rows.some((x) => x.id)) return (S.rev.run = null);   // nothing went in: the commit page says why
  if (what !== "commit") for (const x of rows) if (x.id) await send(c, x, branch, what); if (S.epoch !== day) return null;
  await A.sleep(500); const olds = what === "commit" ? [] : prsOf(c).filter((i) => i.branch === branch), now = rows.map((x) => ({ ...x })), was = olds.flatMap((i) => i.list).filter((x, i, l) => !now.some((y) => y.repo === x.repo) && l.findLastIndex((y) => y.repo === x.repo) === i), it = { k: "prs", id: A.uid(), branch, what, list: [...was, ...now] }; if (olds.length) c.items = c.items.filter((i) => !olds.includes(i)); if (what === "commit") for (const x of now) if (x.id) Object.assign(x, { text: `${plural(count[x.repo], "file")}, not pushed` });
  c.items.push(it); if (what !== "commit") for (const x of c.items.at(-1).list) if (x.state === "committed" && !now.some((y) => y.repo === x.repo)) { await send(c, x, branch, what); if (x.state === "running") pipe(c, x); } S.rev.run = null; if (S.rev.commit === c.id) S.rev.commit = ""; stateOf(c); if (S.chatId === c.id && S.page === "chat" && S.right === "changes" && !didOf(c).length) { S.right = null; S.wide = false; }
  for (const x of c.items.at(-1).list) if (x.state === "running" && now.some((y) => y.run === x.run)) pipe(c, x); const made = c.items.at(-1); goOnAll(); return made;
}
// one repo goes to the server. A pull request needs what is new on main first
async function send(c, x, branch, what) {
  const pid = c.project, g = git(x.repo, pid); x.state = "busy"; x.text = "pushing"; await A.sleep(420);
  const stop = stops(x.repo, pid, true); if (stop) return held(x, stop, "not pushed");
  if (what === "pr" && g.theirs.length && !prOf(c, x.repo, branch)) { g.known = true; return Object.assign(x, { state: "refused", why: "behind", text: `not sent, main has ${plural(g.theirs.length, "newer commit")}` }); }
  sentAll(pid, x.repo, branch); g.pub[branch] = true; g.note = null; Object.assign(x, { state: "pushed", text: "pushed", why: "" }); const old = prOf(c, x.repo, branch); if (what !== "pr" && !old) return;
  if (!old && A.azureOut?.()) return Object.assign(x, { state: "refused", why: "signin", text: "pushed, no pull request without Azure DevOps" });
  if (!old) { x.text = "opening the pull request"; x.state = "busy"; await A.sleep(380); } x.n = old?.n || nextNr(x.repo); start(x);
}
const sentAll = (pid, repo, branch) => { for (const k of S.commits[pid]) if (k.repo === repo && k.branch === branch && k.at === "now") k.sent = true; };
const start = (x) => Object.assign(x, CHECK[x.repo] ? { state: "running", text: "pipeline running", run: A.uid() } : { state: "review", text: "waits for review" });
export const stateText = { running: "pipeline running", passed: "waits for review", review: "waits for review", failed: "pipeline failed", refused: "not sent", committed: "not pushed", pushed: "pushed" };

// ---------- the pipeline of a pull request. It says yes after some seconds, or no when somebody asked for it
export const redNext = (repo = "cell-api") => { S.rev.next[repo] = "red"; };
export const refuseNext = (repo = "cell-panel") => others(repo, NEWER[repo] || NEWER.any(repo));
const text = (re, to) => (t) => t.replace(re, to), NEWER = {
  "cell-panel": [{ msg: "fix: the slider has a name for screen readers", who: "Mira", at: "today", set: { "cell-panel/src/components/SettingSlider.vue": text('<input type="range"', '<input type="range" :aria-label="$t(label)"') } }, { msg: "chore: version 1.9.1", who: "Jonas", at: "today", set: { "cell-panel/package.json": text('"version": "1.9.0"', '"version": "1.9.1"') } }],
  "cell-api": [{ msg: "fix: close the server cleanly", who: "Jonas", at: "today", set: { "cell-api/src/server.js": text(/$/, 'process.on("SIGTERM", () => process.exit(0));\n') } }, { msg: "chore: version 2.4.2", who: "Mira", at: "today", set: { "cell-api/package.json": text('"version": "2.4.1"', '"version": "2.4.2"') } }],
  "weld-module": [{ msg: "docs: how to run one test", who: "Jonas", at: "today", set: { "weld-module/README.md": text(/$/, "    pytest -q -k gas\n") } }, { msg: "chore: version 3.2.1", who: "Mira", at: "today", set: { "weld-module/pyproject.toml": text('version = "3.2.0"', 'version = "3.2.1"') } }],
  any: (repo) => { const p = Object.keys(S.files[S.projectId]).find((x) => repoOf(x) === repo && /readme/i.test(x)) || Object.keys(S.files[S.projectId]).find((x) => repoOf(x) === repo); return [{ msg: "docs: one more line", who: "Mira", at: "today", set: { [p]: text(/$/, "\n") } }]; },
};
const API = "cell-api/src/routes/settings.js", LOOSE = /if \(ms < limits\.gasPreflow\.min \|\| ms > limits\.gasPreflow\.max\)/, TIGHT = "if (!(ms >= limits.gasPreflow.min && ms <= limits.gasPreflow.max))";
// the files of a repo as they are on a branch
const onBranch = (pid, repo, branch) => { const F = {}; for (const p of pathsOf(repo, pid)) { const t = tipOf(repo, branch, p, pid); if (t !== null) F[p] = { text: t, base: t }; } return F; };
export const gasBug = (pid = S.projectId) => LOOSE.test(S.files[pid]?.[API]?.text || ""), gasFix = (t) => t.replace(LOOSE, TIGHT);
async function pipe(c, x) {
  const id = x.run, pid = c.project; await A.sleep(5200 + Math.random() * 3600); if (x.run !== id || !S.chats.includes(c)) return; const cmd = CHECK[x.repo], branch = prsOf(c).find((i) => i.list.includes(x))?.branch || c.branch, F = onBranch(pid, x.repo, branch), r = testsOf(x.repo, F), prep = /npm/.test(cmd) ? ["$ npm ci", "added 214 packages in 9s"] : ["$ pip install -e .", "Successfully installed weld-module"];
  if (r.bad.length) Object.assign(x, { state: "failed", why: "code", text: `${r.bad.length} of ${r.total} tests ${r.bad.length > 1 ? "fail" : "fails"} in the pipeline`, log: [...prep, `$ ${cmd}`, ...r.bad.flatMap((b) => [`✖ ${b.t}`, ...b.e.map((l) => "    " + l)]), "", `${r.bad.length} failed, ${r.total - r.bad.length} passed`] });
  else if (S.rev.next[x.repo] !== "red") Object.assign(x, { state: "review", text: "waits for review", log: [...prep, `$ ${cmd}`, `${r.total} passed`] });
  else { delete S.rev.next[x.repo]; const bug = x.repo === "cell-api" && LOOSE.test(F[API]?.text || "");
    if (bug) Object.assign(x, { state: "failed", why: "test", text: `1 of ${r.total + 1} tests fails in the pipeline`, log: [...prep, "$ npm test", `✔ settings routes (${r.total})`, "✖ contract with the panel (1)", "", "  PUT /settings/gas-preflow with a text instead of a number", "    expected 422, got 200", "    src/routes/settings.js", "", `1 failed, ${r.total} passed`] });
    else Object.assign(x, { state: "failed", why: "runner", text: "pipeline stopped, no disk space", log: [prep[0], /npm/.test(cmd) ? "npm error code ENOSPC" : "ERROR: [Errno 28] No space left on device", "", "The runner has no disk space left. Your code did not run."] }); }
  stateOf(c); if (x.state === "failed") A.tick("pipeline");
}
/** What the chat says about itself, from its pull requests and questions. */
export function stateOf(c) {
  if (c.status === "run" || !prsOf(c).length) return; const rows = prsOf(c).flatMap((i) => i.list), of = (s) => rows.filter((x) => x.state === s); if (A.openAsk(c)) { c.status = "ask"; return; } const bad = of("failed")[0], no = of("refused")[0];
  if (bad || no) { c.status = "ask"; c.sub = bad ? `pipeline failed in ${bad.repo}` : no.why === "signin" ? "sign in to Azure DevOps" : WAITS[no.why] || `${no.repo} is not sent`; return; } if (didOf(c).length) { c.status = "done"; c.sub = "ready to review"; return; }
  c.status = "done"; c.sub = of("busy").length ? "sending" : of("running").length ? "pipeline running" : of("review").length || of("passed").length ? "waits for review" : of("pushed").length ? "pushed" : "committed, not pushed";
}
/** What stops the pull requests of a chat, for the Board: {t, repo, buttons: [[label, run]]} or null. */
export function prTrouble(c) {
  for (const it of prsOf(c)) for (const x of it.list) if (x.state === "failed" || x.state === "refused") return { repo: x.repo, t: `${x.repo}, ${x.text}.`, it, row: x, buttons: actionsOf(c, it, x) }; return null;
}
export function actionsOf(c, it, x) {
  if (x.state === "failed") return [x.why === "runner" ? ["Run again", () => again(c, x)] : ["Fix it", () => fixPipeline(c, it, x)], ...(x.log ? [["Open log", () => (S.dialog = { name: "log", repo: x.repo, n: x.n, lines: [...x.log] })]] : [])];
  if (x.state === "refused" && x.why === "signin") return [["Sign in", () => (A.lineOf?.("azure")?.run ? A.lineOf("azure").run() : A.signIn("azure"))]]; if (x.state === "refused" && WAITS[x.why]) { const f = x.why === "offline" ? null : A.lineOf?.(x.why); return x.why === "offline" ? [["Try again", () => goOn(c, it, x)]] : f?.button ? [[f.button, f.run]] : []; } if (x.state === "refused") return x.why === "clash" ? [["Open the conflict", () => { if (S.projectId !== c.project) A.openProject(c.project); (S.code[c.project] ||= { open: [], active: "", closed: [] }).side = "git"; A.go("code"); }], ["Try again", () => getThem(c, it, x)]] : [["Get them and try again", () => getThem(c, it, x)]];
  return [];
}
function again(c, x) { start(x); stateOf(c); pipe(c, x); }
async function getThem(c, it, x) {
  const pid = c.project, g = git(x.repo, pid); if (x.state === "busy") return; if (S.projectId !== pid) A.openProject(pid, S.page); const why = x.why; Object.assign(x, { state: "busy", text: `getting ${plural(g.theirs.length, "commit")}` });
  if (g.theirs.length || g.merge) { if (!g.merge) (S.branch ||= {})[x.repo] = it.branch; const r = await pull(x.repo); if (!r.ok) { Object.assign(x, r.clash || r.merging ? { state: "refused", why: "clash", text: `${base((r.clash || Object.keys(g.merge.files))[0])} has a conflict with main` } : r.dirty ? { state: "refused", why, text: `${base(r.dirty[0])} has changes that are not committed` } : { state: "refused", why: "offline", text: "not pushed, no internet" }); return stateOf(c); } }
  await send(c, x, it.branch, "pr"); stateOf(c); if (x.state === "running") pipe(c, x);
}
// the internet, Git or the disk is there again: the repos that waited go on, one after the other, from the step where they stopped
async function goOn(c, it, x) {
  if (x.state !== "refused" || !WAITS[x.why]) return; const pid = c.project, day = S.epoch; x.state = "busy"; x.text = x.todo ? "committing" : "pushing"; x.why = "";
  if (x.todo) { await A.sleep(300); if (S.epoch !== day) return; const l = didOf(c).filter((p) => repoOf(p) === x.repo && c.work?.[p] && S.files[pid]?.[p]), t = x.todo; if (!l.length) { it.list = it.list.filter((y) => y.repo !== x.repo); return stateOf(c); } const no = stops(x.repo, pid); if (no) return void held(x, no, "not committed");
    x.id = commitOwn(c, x.repo, l, t.msg, it.branch, t.onto).id; if (t.onto) x.onto = t.onto; delete x.todo; Object.assign(x, { state: "committed", text: `${plural(l.length, "file")}, not pushed` }); }
  if (it.what !== "commit") await send(c, x, it.branch, it.what || "pr"); if (S.epoch !== day) return; stateOf(c); if (x.state === "running") pipe(c, x);
}
let going = false; async function goOnAll() {
  if (going) return; going = true; try { for (let k = 0; k < 99; k++) { const n = S.chats.flatMap((c) => prsOf(c).flatMap((it) => it.list.map((x) => [c, it, x]))).find(([c, , x]) => x.state === "refused" && WAITS[x.why] && !(x.todo && c.status === "run") && !stops(x.repo, c.project, !x.todo)); if (!n) break; await goOn(...n); } } finally { going = false; }
}
watch(() => [A.gitMissing?.(), A.diskFull?.(), offline(), S.faults?.some((f) => f.id === "folder"), S.chats.filter((c) => c.status === "run").length].join(), () => goOnAll());
// signed in again: the pull requests that waited for it are opened by themselves
watch(() => !!A.azureOut?.(), (out) => { if (!out) for (const c of S.chats) for (const it of prsOf(c)) for (const x of it.list) if (x.why === "signin" && x.state === "refused") getThem(c, it, x); });
/** "Fix it" on a red pipeline: a new commit on the same branch, and the pipeline runs again. Stop keeps the work, the row is red again until he goes on. */
export function fixPipeline(c, it, x) {
  if (c.status === "run") return; const pid = c.project, b = x.why === "code" ? testsOf(x.repo, onBranch(pid, x.repo, it.branch)).bad.find((k) => k.fix) : null; x.was = x.text; x.fixing = true; Object.assign(x, { state: "busy", text: "Kural fixes it" }); A.tick("pipeline-fix"); if (!c.branch) c.branch = it.branch;
  const fixed = b ? Object.keys(b.fix(S.files[pid])) : [API], send = (msg) => [() => { const l = didOf(c).filter((p) => fixed.includes(p)); if (l.length) commitOwn(c, x.repo, l, msg, it.branch); }, 0], bug = [A.edit((F) => ({ [API]: gasFix(F[API].text) })), [() => sayWhy(API, "Refuses a gas time that is not a number", pid, c), 0], A.test("cell-api", CHECK["cell-api"]), send("fix: refuse a gas time that is not a number"),
    A.say("The panel can send a text instead of a number, and `cell-api` let it through: a text is neither below 0 nor above 5000. It answers 422 now. The fix is a new commit in the same pull request.")];
  return A.work(c, [A.look(`Read the log of pull request ${x.n}`, "Reading the log of the pipeline", null, 1200), [() => (b ? [A.edit((F) => b.fix(F)), A.test(x.repo, CHECK[x.repo]), send(`fix: ${b.why.replace(/^./, (k) => k.toLowerCase()).replace(/\.$/, "")}`), A.say(`${b.why} The line is back. The fix is a new commit in the same pull request.`)] : gasBug(pid) ? bug : [A.say("The code is right now. I run the pipeline again.")]), 200],
    [() => { x.fixing = false; sentAll(pid, x.repo, it.branch); again(c, x); }, 0]], { cost: 0.6 });
}
// The chat team decides what a chat is after each piece of work. With pull requests there is more to say, so this looks again
watch(() => S.chats.filter((c) => c.items.some((i) => i.k === "prs")).map((c) => c.id + c.status + c.sub + didOf(c).length + prsOf(c).flatMap((i) => i.list).map((x) => x.state + (x.fixing || "")).join()).join("|"), () => {
  for (const c of S.chats) if (c.items.some((i) => i.k === "prs")) { if (c.status !== "run") for (const x of prsOf(c).flatMap((i) => i.list)) if (x.fixing) { x.fixing = false; Object.assign(x, { state: "failed", text: x.was }); } stateOf(c); }
});

// ---------- commits that are still here only: undo them, or send them on
export const canUndo = (c, it) => it.list.length > 0 && it.list.every((x) => x.state === "committed" && S.commits[c.project]?.some((y) => y.id === x.id && !y.sent) && ownLog(x.repo, it.branch, c.project).filter((y) => !y.sent).length === 1);
export function undoCommits(c, it) {
  const pid = c.project, l = S.commits[pid].filter((x) => it.list.some((y) => y.id === x.id) && !x.sent); if (!l.length) return;
  for (const x of l) { unrecord(x.repo, x, pid); for (const [p, w] of Object.entries(x.work || {})) if (S.files[pid][p]) { (c.work ||= {})[p] = w; if (!c.did.includes(p)) c.did.push(p); unmark(c, p, x.hash); } if (!ownLog(x.repo, it.branch, pid).length) { if (branchOf(x.repo) === it.branch) git(x.repo, pid).auto = it.branch; stand(x.repo, pid); } }
  c.items.splice(c.items.indexOf(it), 1); A.settle(c); stateOf(c);
}
export async function sendOn(c, it) { if (it.list.some((x) => x.state === "busy")) return; it.what = "pr"; for (const x of it.list) if (x.state === "committed" || x.state === "pushed") await send(c, x, it.branch, "pr"); stateOf(c); for (const x of it.list) if (x.state === "running") pipe(c, x); }

// ---------- the text of a pull request, as the team writes it. No line about who wrote it
export function prText(c, it, x) {
  const pid = c.project, com = (S.commits[pid] || []).filter((k) => k.repo === x.repo && k.branch === it.branch && !k.merge), first = com.at(-1), rest = it.list.filter((y) => y.n && y.repo !== x.repo), order = it.list.filter((y) => y.n).map((y) => y.repo), ask = c.items.findLast((i, n) => i.k === "me" && c.items.slice(n).some((y) => y.k === "files"))?.t, tests = x.log?.findLast((l) => /passed|failed/.test(l));
  return { title: first?.msg || c.title, from: it.branch, to: x.onto || "main", url: `dev.azure.com/weldcell/tools/_git/${x.repo}/pullrequest/${x.n}`, parts: [["What", com.flatMap((k) => [k.msg.replace(/^\w+(\([^)]*\))?: /, "").replace(/^./, (s) => s.toUpperCase()), ...(k.body ? k.body.split("\n") : [])]).reverse().reverse()], ask && ["Why", ask.split("\n").slice(0, 4)], tests && ["Tests", [`${CHECK[x.repo]}: ${tests.replace(/^(\d+) passed/, "$1 tests passed")}`]], rest.length && ["Goes together with", [...rest.map((y) => `${y.repo}, pull request ${y.n}`), `Merge in this order: ${order.join(", ")}.`]]].filter(Boolean) };
}
/** Opens the commit form of a chat. */
export function openCommit(id = S.chatId) { A.review(id); S.rev.commit = id; }
