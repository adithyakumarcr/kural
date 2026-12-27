// Several agents on one job, and commands for machines. Owner: agents
// A split is an item in its chat: { k: "split", state, title, agree, parts, agents, t: minutes, used: % of the 5 hours, clash }. c.split = the newest one of a chat, S.split = the newest one of all.
//   state: "plan" waits for Start | "later" starts when the limit is free | "working" | "stop" stopped, the work is kept | "join" the parts are put together | "done" | "off" not now | "gone" discarded
// A part: { n, repo, state, step, chat: id of the agent's own chat, files: [paths] }
//   state: "wait" | "run" | "ask" wants to run something | "fail" its check fails | "dead" no sign of life | "stopped" | "done"
// The work is real: every step changes the files of the sample project (data/splits.js), for the chat of the split.
import { computed, markRaw, watch } from "vue";
import { S, didOf, base } from "./store.js";
import * as A from "./actions.js";
import { count, takeBack } from "./diff.js"; import { mayRun, allowCommand } from "./prefs.js"; import { runCommand } from "./shell.js"; import { runDevice } from "./device.js"; import { checkOf, runCheck, CHECK } from "./checks.js"; import { match } from "./stories.js";
import { JOBS, REPOS } from "../data/splits.js"; import { WELD_CELL, STORY } from "../data/files.js"; export { fullBoard } from "../data/busy.js";

export const NO_SPLIT = { state: "none", agents: 3, parts: [], t: 0, clash: null };
S.split = computed(() => { const l = S.chats.map((c) => c.split).filter(Boolean).sort((a, b) => b.nr - a.nr); return l.find((x) => x.clash && !x.clash.done) || l[0] || NO_SPLIT; });   // only to read. Better: c.split
const TICK = 900, MIN = 0.5, PER_MIN = 0.42;                              // one step of the clock is half a minute of work. One agent uses about 0.42 % of the 5 hours a minute (measured in October)
let nr = 0;
const F = (c) => S.files[c.project] || {}, proj = (c) => S.projects.find((p) => p.id === c.project), real = (c) => S.chats.find((x) => x.id === c?.id), kid = (p) => S.chats.find((x) => x.id === p.chat), low = (t) => t.replace(/^./, (x) => x.toLowerCase());
const NUM = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"], num = (w) => (NUM.includes(w) ? NUM.indexOf(w) : +w), many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, list = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0] || "");
const put = (c, i) => c.items[c.items.push(i) - 1], ans = (c, t) => put(c, { k: "ans", t }), mine = (c, text, chips = []) => A.mine(c, text, chips);
const demoLine = (c) => { if (!c.told) A.demo(c); };
const DOING = { Read: "Reading", Changed: "Changing", Wrote: "Writing", Compared: "Comparing", Listed: "Listing", Looked: "Looking", Chose: "Choosing", Needs: "Needs", Tries: "Trying" }, doing = (t) => t.replace(/^\w+/, (w) => DOING[w] || w);

// ---------- the plan
const writes = (p, F_) => p.steps.some(([, path, fn]) => path && (F_[path] || fn.neu) && fn(F_[path]?.text, F_) !== F_[path]?.text);
const free = (l) => l.filter((p) => !p.last && !(p.after && l.some((x) => x.n === p.after))).length;                    // how many can work at the same time
// the same work that Kural would do alone (stories.js): every repo it changes is a part, so nothing is forgotten
function storyJob(c, text) {
  const m = match(text, [], c.project), st = m?.st; if (!st?.make) return null; const j = { c, t: m.t, get F() { return F(c); }, has: () => true }, made = st.make(F(c), j), files = Object.keys(made).filter((p) => made[p] && made[p] !== F(c)[p]?.text), rank = (p) => (/limits\.js$|\.json$/.test(p) ? 0 : /test/.test(p) ? 2 : 1), use = proj(c).repos.map((r) => r.id).filter((r) => files.some((p) => p.startsWith(r + "/"))); if (use.length < 2) return null;
  const step = (p) => { const fn = (old, F_) => st.make(F_, j)[p]; fn.neu = !F(c)[p]; return [`${fn.neu ? "Wrote" : "Changed"} \`${base(p)}\``, p, fn]; };
  return { id: "story", title: typeof st.title === "function" ? st.title(j) : st.title, page: files.some((p) => p.startsWith("cell-panel/")) ? "/settings" : "", agree: ["The same names in every repo"], extra: [], parts: use.map((r, i) => { const l = files.filter((p) => p.startsWith(r + "/")).sort((a, b) => rank(a) - rank(b)), old = l.filter((p) => F(c)[p]).map((p) => `\`${base(p)}\``); return { n: REPOS[r]?.[0] || r, repo: r, min: Math.min(9, 3 + 2 * l.length) - (i % 2), need: CHECK[r] === "npm test" ? "npm ci" : "", check: CHECK[r] || "", task: `“${text.trim().replace(/[.!]+$/, "")}”, the part in ${r}.`, steps: [...(old.length ? [[`Read ${list(old)}`]] : []), ...l.map(step)] }; }) };
}
function jobFor(c, text) {
  const repos = proj(c).repos, ok = repos.filter((r) => r.access !== "context"), hit = (JOBS[c.project] || []).find((j) => j.re.test(text) && (j.id !== "tests" || /write|add|missing|every|all|none/i.test(text)));
  if (hit) return hit; if (proj(c).own && ok.length < 2) return null; const one = storyJob(c, text); if (one) return one;
  const named = ok.filter((r) => REPOS[r.id]?.[1].test(text) || text.includes(r.id)), big = /\b(every|all|whole|everywhere|everything|each|entire|across|both|complete(ly)?|repos?)\b/i.test(text) || text.length > 120, use = named.length > 1 ? named : ok.filter((r) => r.access === "edit");
  if (use.length < 2 || (named.length < 2 && !big)) return null;
  const t = text.trim().replace(/[.!]+$/, ""), title = t.length > 64 ? t.slice(0, 62).replace(/\s+\S*$/, "") + "..." : t, inRepo = (r) => Object.keys(F(c)).filter((p) => p.startsWith(r + "/") && F(c)[p].text);
  return { id: "own", title: title.replace(/^./, (x) => x.toUpperCase()), agree: ["The same names in every repo"], extra: [], parts: use.map((r, i) => { const l = inRepo(r.id).slice(0, 4), min = [9, 7, 6, 5][i % 4]; return { n: REPOS[r.id]?.[0] || r.id, repo: r.id, min, check: "", task: `“${t}”, the part in ${r.id}.`, steps: l.length ? l.map((p) => [`Read \`${base(p)}\``]) : [["Looked at the folder"]] }; }) };
}
// which parts, for this many agents. More agents get more parts, as long as there is something to share
function choose(c, it) {
  const job = it.job, acc = (r) => proj(c).repos.find((x) => x.id === r)?.access || "context", on = (p) => !it.out.includes(p.n) && acc(p.repo) !== "context" && (job.id === "own" || writes(p, F(c)));
  const last = (p) => ({ ...p, last: acc(p.repo) === "ask" }), l = job.parts.filter(on).map(last), more = (job.extra || []).filter(on).map(last); it.max = Math.max(1, free([...l, ...more])); it.agents = Math.min(it.max, Math.max(1, it.agents));
  for (const p of more) if (it.more.includes(p.n) || free(l) < it.agents) l.push(p);
  it.parts = l.map((p) => ({ n: p.n, repo: p.repo, min: p.min, last: p.last, after: l.some((x) => x.n === p.after) ? p.after : "", need: p.need || "", check: p.check, task: p.task, steps: markRaw(p.steps), state: "wait", step: 0, at: 0, files: [], words: [], chat: "", why: "" }));
  const no = job.parts.filter((p) => acc(p.repo) === "context").map((p) => p.repo); it.note = no.length ? `${list([...new Set(no)])} ${new Set(no).size > 1 ? "are" : "is"} context only and stays as it is.` : "";
}
// how long and how much, as a range: the parts one after the other on so many agents, and two minutes to put them together
export function estimate(it) {
  const l = it.parts, end = {}, lanes = Array(it.agents).fill(0), todo = [...l].sort((a, b) => a.last - b.last);
  while (todo.length) { lanes.sort((a, b) => a - b); const i = Math.max(0, todo.findIndex((p) => !p.after || (end[p.after] ?? 1e9) <= lanes[0])), p = todo.splice(i, 1)[0], t = Math.max(lanes[0], p.after ? end[p.after] || 0 : 0, p.last ? Math.max(0, ...Object.values(end)) : 0); lanes[0] = end[p.n] = t + p.min; }
  const min = Math.max(...lanes) + 2, work = l.reduce((a, p) => a + p.min, 0) + 3 + (it.agents - 1), r = (x) => (x < 9.5 ? Math.max(1, Math.round(x)) : Math.round(x / 5) * 5), two = (a, b) => [r(a), Math.max(r(b), r(a) + (r(a) < 9 ? 1 : 5))];
  return { time: two(min * 0.8, min * 1.2), use: two(work * 0.32, work * 0.6), left: Math.max(0, Math.round(100 - S.usage)) };
}
export const tight = (it) => { const e = estimate(it); return e.left < e.use[1]; };                                       // is there enough left of the 5 hours?
export const fileList = (it, p) => { const l = [...new Set(p.steps.map((s) => s[1]).filter(Boolean))].map((x) => x.replace(p.repo + "/", "")); return l; };

/** The button "Split into agents": his words become a plan in this chat, or Kural says that it is one piece of work and does it alone. */
export function split(c, text = "", chips = []) {
  c = real(c) || A.newChat(); if (A.needs && !A.needs("git")) return false; const said = text.trim(); A.tick("split");
  if (!said && c.split?.state === "plan") return true; text = said || c.items.findLast((i) => i.k === "me")?.t || ""; if (!text) return false;       // an empty box: what the chat is about
  if (c.split?.state === "plan") drop(c, c.split);
  // "Build it": it is what the chat is about
  const about = said && said.length < 48 && /\b(it|this|that)\b/i.test(said) ? c.items.findLast((i) => i.k === "me")?.t : "", job = (about && jobFor(c, about)) || jobFor(c, text), it = job && { k: "split", nr: ++nr, state: "plan", chat: c.id, job: markRaw(job), title: job.title, agree: [...job.agree], out: [], more: [], agents: S.agents || 3, parts: [], t: 0, used: 0, model: c.model || S.model, clash: null, checks: "", note: "", details: false };
  if (it) choose(c, it); const i = c.items.findLastIndex((x) => x.k === "me");
  if (!said && c.items.slice(i + 1).some((x) => /files|prs|split/.test(x.k))) { ans(c, "This is done already. Write what comes next, then I split that."); return true; }
  if (!job || (it.parts.length < 2 && job.id === "own")) { if (said) alone(c, text, chips); else ans(c, "This is one piece of work, there is nothing to share."); return true; }
  if (c.isNew) { c.title = job.title; c.isNew = false; } if (said) mine(c, said, chips);
  if (it.parts.length < 2) { ans(c, it.note ? `Nothing to share here. ${it.note}` : "This is done already, there is nothing left to share."); c.status = "idle"; return true; }
  c.split = put(c, it); c.status = "ask"; c.sub = "the plan is ready"; return true;
}
async function alone(c, text, chips) {
  const n = c.items.length, line = { k: "ans", t: "This is one piece of work, I do it alone." };
  c.alone = text; A.send(c, text, chips); for (let i = 0; i < 40; i++) { const me = c.items.findIndex((x, j) => j >= n && x.k === "me"); if (me >= 0) { c.items.splice(me + 1, 0, line); break; } await A.sleep(30); }
  c.alone = "";
}
// a plan waits for him, also when he does something else in the chat meanwhile
// and so does a conflict
export const conflict = (c) => !!(c?.split?.state === "done" && c.split.clash && !c.split.clash.done);
watch(() => S.chats.filter((c) => (c.split?.state === "plan" || conflict(c)) && !/run|ask/.test(c.status)).map((c) => c.id).join(), (ids) => ids && ids.split(",").forEach((id) => { const c = S.chats.find((x) => x.id === id); c.status = "ask"; c.sub = conflict(c) ? "1 conflict" : "the plan is ready"; }));
const drop = (c, it) => { const i = c.items.findIndex((x) => x.nr === it.nr); if (i >= 0) c.items.splice(i, 1); if (c.split?.nr === it.nr) c.split = null; };
export function setAgents(c, n) { const it = c.split; if (it?.state !== "plan" && it?.state !== "later") return; it.agents = n; choose(c, it); S.agents = it.agents; }
export function notNow(c) { const it = c.split; if (!it || !/^(plan|later)$/.test(it.state)) return; it.state = "off"; c.status = "idle"; c.sub = "now"; }

/** What he writes in a chat with a split. true = the split took the words. jobs.js asks here first. */
export function splitTakes(c, text, chips = []) {
  c = real(c); const it = c?.split; if (!it) return false; const t = text.trim().toLowerCase().replace(/[.!?]+$/, "");
  if (it.state === "working" || it.state === "join") { c.queue.push({ text, chips }); return true; }                         // read at the next step of the clock
  if (it.state === "stop") { if (/^(go on|continue|carry on|start)( again)?$/.test(t)) { mine(c, text); goOnSplit(c); return true; } if (/^(discard|throw)/.test(t)) { mine(c, text); discardSplit(c); return true; } return false; }
  if (!/^(plan|later)$/.test(it.state) || /^(\$|git |npm |pytest|open |go to|run |find |explain |show |what needs)/.test(t)) return false;
  if (/^(start|go|go ahead|yes|ok|okay|do it|start now)$/.test(t)) { mine(c, text); startSplit(c); return true; }
  if (/^(no|not now|cancel|forget it|leave it)$/.test(t)) { mine(c, text); notNow(c); return true; }
  const say = [], all = [...it.job.parts, ...(it.job.extra || [])], known = (p) => t.includes(p.n.toLowerCase()) || t.includes(p.n.toLowerCase().replace(/s$/, "")) || p.n.toLowerCase().split(" ").some((w) => w.length > 5 && t.includes(w.replace(/s$/, "")));
  const n = t.match(/\b(\d+|one|two|three|four|five|six|seven|eight) agents?\b/), was = it.agents, before = it.parts.map((p) => p.n), less = t.match(/(?:leave out|without|skip|drop|remove|not) (?!only)(.*)/), also = /\b(also|add|include|and the|plus|with)\b/.test(t);
  const out = less ? all.filter((p) => less[1].includes(p.n.toLowerCase()) || known({ n: p.n }) && before.includes(p.n)) : [], add = !less && also ? all.filter((p) => known(p) && !before.includes(p.n)) : [];
  const take = () => { for (const p of out) { it.out.push(p.n); it.more = it.more.filter((x) => x !== p.n); } for (const p of add) { it.out = it.out.filter((x) => x !== p.n); it.more.push(p.n); } };
  const m = t.match(/\b(opus|sonnet|haiku)\b/);
  const wish = !n && !m && !out.length && !add.length && !/(more|fewer|less) agents/.test(t); if (wish && (/\?\s*$/.test(text) || /^(what|why|how|when|where|which|who)\b/.test(t) || match(text, chips, c.project))) return false;   // a question, or other work
  if (n) it.agents = num(n[1]); else if (/one more agent|more agents/.test(t)) it.agents++; else if (/fewer agents|less agents/.test(t)) it.agents--; if (m) it.model = { opus: "Opus 5.6", sonnet: "Sonnet 5.6", haiku: "Haiku 5.5" }[m[1]]; if (wish && /\binformal\b/.test(t) && it.agree.some((a) => /^formal German/i.test(a))) it.agree = it.agree.map((a) => a.replace(/^formal German/i, "Informal German")); else if (wish) it.agree.push(text.trim().replace(/[.!]+$/, ""));
  take(); const want = it.agents; choose(c, it); S.agents = it.agents; const now = it.parts.map((p) => p.n);
  if (it.agents !== was) say.push(`${many(it.agents, "agent")} and ${many(now.length, "part")}.`); if (want > it.agents) say.push(`More than ${it.max} have nothing to do at the same time.`);
  if (out.length) say.push(`Without ${list(out.map((p) => p.n))}.`); if (add.length) say.push(`${list(add.map((p) => p.n))} ${add.length > 1 ? "are" : "is"} in.`); if (m) say.push(`All agents use ${it.model}.`); if (wish) say.push("All agents get that.");
  mine(c, text, chips); const i = c.items.findIndex((x) => x.nr === it.nr); if (i >= 0) c.items.splice(i, 1);
  if (!now.length) { ans(c, "That leaves nothing to do."); it.state = "off"; c.split = null; c.status = "idle"; return true; }
  ans(c, say.join(" ") || "The plan stays as it is."); c.split = put(c, it); return true;                                  // the plan always stands under his last words
}

// ---------- the work
export async function startSplit(c, later = false) {
  c = c?.id ? real(c) : S.chats.find((x) => x.split && x.split.nr === S.split.nr); const it = c?.split; if (!it || !/^(plan|later)$/.test(it.state)) return;
  if (later) { it.state = "later"; c.status = "idle"; c.sub = "starts at " + S.resets; while (it.state === "later") { await A.sleep(TICK); if (it.state === "later" && !A.blocked(c) && !tight(it)) break; } if (it.state !== "later") return; }
  if (c.mode === "plan") c.mode = "agent"; it.state = "working"; it.details = false; it.halt = c.halt || 0; for (const p of it.parts) born(c, it, p); fill(c, it); sync(c, it); A.tick("split"); return work(c, it);
}
// every agent has a chat of its own. It is not in the list, he opens it from here
function born(c, it, p) {
  const k = { id: A.uid(), project: c.project, title: p.n, folder: "", pinned: false, when: "today", at: "now", status: "idle", sub: "", seen: true, draft: { text: "", chips: [] }, mode: c.mode, model: it.model, queue: [], did: [], items: [{ k: "line", t: `${p.task}${it.agree.length ? ` For all agents: ${low(it.agree.join(". "))}.` : ""}`.replace(/`/g, "") }], parent: c.id, part: p.n };
  S.chats.push(k); p.chat = k.id; const app = it.job.page && A.apps(c.project).find((a) => a.repo === "cell-panel"); if (app) for (const x of [c, k]) if (!S.pv.at[x.id]) A.setPage(x, app, it.job.page); if (it.job.lang) S.pv.lang = it.job.lang;   // what he sees in the preview
}
const open_ = (it, p) => { const d = p.after && it.parts.find((x) => x.n === p.after), rest = it.parts.filter((x) => x !== p && !x.last); return (!d || d.state === "done") && (!p.last || rest.every((x) => x.state === "done")); };
function fill(c, it) { for (const p of it.parts) if (p.state === "wait" && open_(it, p) && it.parts.filter((x) => /run|ask/.test(x.state)).length < it.agents) p.state = "run"; }
const stuck = (c) => A.blocked(c) || !!A.gitMissing?.();                                                                         // the agents work in copies: without Git nobody can go on
const allowed = (c, cmd) => c.mode === "auto" || mayRun(cmd, c.project);
/** this agent stopped by itself (faults.js: agent) */
export const cut = (p) => p.state === "stopped" && kid(p)?.cut === "agent";
export const needsHim = (it) => it.state === "working" && it.parts.some((p) => /ask|fail|dead/.test(p.state) || (p.state === "stopped" && (cut(p) || !it.parts.some((x) => x.state === "run"))));
function sync(c, it) {
  const done = it.parts.filter((p) => p.state === "done").length; it.held = it.state === "working" && stuck(c);
  for (const p of it.parts) { const k = kid(p); if (k) k.status = p.state === "run" && !it.held ? "run" : p.state === "done" ? "done" : "idle"; }
  if (it.state === "working") { c.status = needsHim(it) ? "ask" : "run"; c.sub = `${done} of ${it.parts.length} done`; }
}
async function work(c, it) {
  const me = (it.turn = (it.turn || 0) + 1); let gone = 0;
  for (;;) {
    await A.sleep(TICK / (it.fast || 1)); if (it.turn !== me || it.state !== "working") return;
    if (!S.chats.some((x) => x.id === c.id)) { if (++gone > 12) { S.chats = S.chats.filter((x) => x.parent !== c.id); return; } continue; } if ((c.halt || 0) !== it.halt) return stopSplit(c);   // he pressed Stop in the chat box
    for (const p of it.parts) { const k = kid(p); if (k && (k.halt || 0) !== (p.halt || 0)) { p.halt = k.halt; if (p.state === "run") stopPart(c, p, true); } answered(c, it, p); }
    if (stuck(c)) { sync(c, it); continue; } while (c.queue.length && it.state === "working") lead(c, it, c.queue.shift()); if (it.state !== "working") return;
    const busy = it.parts.filter((p) => p.state === "run"); if (busy.length) { it.t += MIN; const u = busy.length * MIN * PER_MIN + MIN * 0.2; it.used += u; S.usage = Math.max(S.usage, Math.min(78, S.usage + u)); }
    for (const p of busy) step(c, it, p); fill(c, it); sync(c, it); if (it.parts.every((p) => p.state === "done")) return join(c, it);
    if (it.play === "limit" && it.t >= 4) { it.play = ""; (A.raise || A.setFault)("limit"); }
  }
}
function step(c, it, p) {
  const k = kid(p); if (!k || p.busy) return; if (p.last && !p.may) return wants(c, it, p, `The ${p.n} agent wants to change ${many(fileList(it, p).length, "file")} in ${p.repo}.`, [["Allow", "ag-allow"], ["Leave it out", "ag-out"]]);
  if (it.play === "dead" && p.n === it.parts[1].n && p.step >= 2) { p.quiet = (p.quiet || 0) + MIN * 2; if (p.quiet >= 6) { it.play = ""; bad(c, it, p, "dead", "No answer for 6 minutes."); } return; }
  p.at += MIN; const n = p.steps.length + 1;
  if (p.need && !p.sure && !p.nocheck && p.step === 1) { if (allowed(c, p.need)) p.sure = true; else return wants(c, it, p, `The ${p.n} agent wants to run \`${p.need}\`.`, [["Allow", "ag-allow"], [`Always allow ${p.need}`, "ag-always"], ["No", "ag-no"]]); }
  if (p.at < p.min * ((p.step + 0.5) / n)) return; drain(c, it, p, k); if (p.state !== "run") return;
  if (p.step < p.steps.length) { act(c, it, p, k, p.steps[p.step++]); return; } check(c, it, p, k);
}
const drain = (c, it, p, k) => { while (k.queue.length) heard(c, it, p, k, k.queue.shift()); };
const say = (p, t) => p.words.reduce((x, [a, b]) => x.replaceAll(a, b), t);
function act(c, it, p, k, [t, path, fn]) {
  const read = /^Read/.test(t) ? [...t.matchAll(/`([^`]+)`/g)].map((m) => Object.keys(F(c)).find((x) => x.startsWith(p.repo + "/") && x.endsWith("/" + m[1])) || "").filter(Boolean) : []; put(k, { k: "step", i: path ? "edit" : "eye", t, now: doing(t), ...(read.length ? { f: read } : {}) }); if (!path) return; const f = F(c)[path], old = f?.text; if (!f && !fn.neu) return; const text = say(p, fn(old, F(c)) ?? ""); if (!text || text === old) return;
  A.change(path, text, c, c.project); mark(p, k, path, old, text);
}
function mark(p, k, path, old, text) {
  if (!p.files.includes(path)) p.files.push(path); if (!k.did.includes(path)) k.did.push(path); const last = k.items.at(-1), g = last?.k === "files" ? last : put(k, { k: "files", f: [], was: markRaw({}), now: markRaw({}) }); if (!(path in g.was)) g.was[path] = old; g.now[path] = text;
  const n = count(g.was[path] || "", text), row = g.f.find((x) => x[0] === path); row ? row.splice(1, 2, n.add, n.rem) : g.f.push([path, n.add, n.rem]);
}
// the copy the agents work in: what is committed and what this job did. Another chat is in it only when this job rewrote a line of it, and then with all its files, because half of its work can't stand alone.
// The same goes for what he wrote himself. Whoever works beside it without touching the same lines is not in it
function own(c, repo) {
  const all = F(c), who = [c], rest = S.chats.filter((x) => x !== c && x.project === c.project && !x.parent && x.work), paths = Object.keys(all), nr = (x, path) => x.work?.[path]?.n || 0, his = new Set(A.byHim(c.project)); let him = false, out;
  const text = (path) => {
    if (!who.some((x) => nr(x, path))) return him && his.has(path) ? A.hisText(path, c.project) : A.baseOf(all[path]); let t = all[path].text; const last = Math.max(...who.map((x) => nr(x, path))); him ||= his.has(path);
    for (const o of rest.filter((x) => nr(x, path) && !who.includes(x)).sort((a, b) => nr(b, path) - nr(a, path))) { const w = o.work[path], r = w.after === t ? { text: w.before, clash: [] } : takeBack(w.after, t, w.before, w.n > last); if (r.clash.length && w.n < last) who.push(o); else t = r.text; } return t;
  };
  for (let was = ""; was !== who.length + "" + him; ) { was = who.length + "" + him; out = {}; for (const x of paths) { const t = text(x); if (t !== null && x.startsWith(repo + "/")) out[x] = { text: t, base: all[x].base }; } } return out;
}
async function check(c, it, p, k) {
  p.busy = true; const over = (t) => { p.busy = false; if (p.state !== "run") return; p.state = "done"; const first = k.items.find((i) => i.k === "step"); if (first) first.secs = Math.max(1, Math.round(p.at)) * 60; ans(k, t); k.status = "done"; drain(c, it, p, k); fill(c, it); sync(c, it); };
  if (it.job.id === "own") { over("I read what is there. Nothing is changed."); demoLine(k); return; } if (!p.check) return over("Done."); if (p.nocheck) return over(`Done. The checks did not run, because \`${p.need}\` was not allowed.`);
  const item = put(k, { k: "term", repo: p.repo, cmd: p.check, out: [], state: "run" }); let r;
  if (it.play === "fail" && p.n === it.bad && !p.good) {                                                                 // the prepared failure: it repairs it once by itself, and that does not help
    await A.sleep(900); item.made = true; item.out.push("✔ settings routes (16)", "✖ refuses a wire speed of 19", "✖ answers in German", "2 failed, 16 passed"); item.state = "err"; p.busy = false; if (p.state !== "run") return;
    if (!p.tried) { p.tried = true; p.at -= 1; put(k, { k: "step", i: "edit", t: "Two tests fail, repairs them" }); return; } p.good = true; return bad(c, it, p, "fail", "2 of 18 tests fail.");
  }
  // it tests its own copy, so it says nothing about the files of now
  item.made = true; r = await runCommand(p.check, { dir: p.repo, pid: c.project, on: { id: "", files: own(c, p.repo) }, sink: (l) => item.out.push(l?.s ?? l) }); item.state = r.ok ? "ok" : "err"; const l = item.out.map((x) => x?.s ?? x).join("\n"), f = +(l.match(/(\d+) failed/) || [])[1] || 0, ok = +(l.match(/(\d+) passed/) || [])[1] || 0; p.busy = false;
  if (p.state !== "run") return; if (!r?.ok) return bad(c, it, p, "fail", f ? `${f} of ${f + ok} tests fail.` : "The tests can’t start.");
  over(ok ? `Done, ${ok} tests passed.` : "Done.");
}

// ---------- when an agent needs him. The question stands in the agent's chat too; it does not matter where he answers
function wants(c, it, p, t, buttons) { p.state = "ask"; p.why = t; const k = kid(p); put(k, { k: "ask", t, buttons, agent: true }); sync(c, it); tellHim(c, p, t); }
function bad(c, it, p, state, why) { p.state = state; p.why = why; put(kid(p), { k: "ask", t: why, buttons: [["Try again", "ag-again"], ["Leave it out", "ag-out"]], agent: true }); fill(c, it); sync(c, it); tellHim(c, p, why); }
const tellHim = (c, p, t) => A.sleep(80).then(() => A.tell?.({ title: c.title, text: !p || t.includes(p.n) ? t.replace(/`/g, "") : `${p.n}: ${t}`, chat: c.id }));   // a notification of the system, when he looks elsewhere
const asked = (p) => kid(p)?.items.findLast((i) => i.k === "ask" && i.agent && !i.over);
function close(p, word) { const q = asked(p); if (q) { q.done ||= word; q.over = true; } p.why = ""; }
function answered(c, it, p) {
  if (p.state === "stopped" && it.state === "working") { const k = kid(p); if (k && p.put && !k.items.some((i) => i.k === "stop")) leaveOut(c, p); return; }                          // he pressed Discard in its chat
  if (!/ask|fail|dead/.test(p.state)) return; const q = asked(p); if (q?.done) answerPart(c, p, q.buttons.find((b) => b[0] === q.done)?.[1]); }
watch(() => S.chats.map((k) => (k.parent && k.items.findLast((i) => i.k === "ask" && i.agent && !i.over)?.done ? k.id : "")).join(""), () => { for (const c of S.chats) if (c.split) for (const p of c.split.parts) answered(c, c.split, p); });
const goPart = (c, it, p) => { p.state = "run"; p.quiet = 0; fill(c, it); sync(c, it); };
export function answerPart(c, p, key) {
  c = real(c); const it = c?.split; if (!it) return; p = it.parts.find((x) => x.n === p.n); if (!p) return; const k = kid(p);
  if (key === "ag-allow" || key === "ag-always") {
    const cmd = p.last && !p.may ? "" : p.need; close(p, key === "ag-allow" ? "Allow" : `Always allow ${cmd}`); if (key === "ag-always") allowCommand(cmd, c.project); if (cmd) p.sure = true; else p.may = true; goPart(c, it, p);
    if (cmd) { const t = put(k, { k: "term", repo: p.repo, cmd, out: [], state: "run" }); A.run(cmd, { repo: p.repo, chatItem: t, pid: c.project }); }
    if (key === "ag-always") for (const x of S.chats) if (x.split?.state === "working" && x.project === c.project) for (const y of x.split.parts) if (y.state === "ask" && y.need === cmd) answerPart(x, y, "ag-allow");
  } else if (key === "ag-no") { close(p, "No"); p.nocheck = true; ans(k, `Then I continue without \`${p.need}\`. The checks of ${p.repo} can’t run here.`); goPart(c, it, p); }
  else if (key === "ag-again") { close(p, "Try again"); put(k, { k: "step", i: "edit", t: "Tries again" }); p.at = Math.min(p.at, p.min * ((p.step - 0.5) / (p.steps.length + 1))); goPart(c, it, p); }
  else if (key === "ag-on") { const f = k.cut && A.fault(k); if (f?.id === "cut") return void f.run(); k.items = k.items.filter((i) => i.k !== "stop"); goPart(c, it, p); }
  else if (key === "ag-out") leaveOut(c, p);
}
/** Leave a part out: what only this part changed is taken back, and nobody waits for it any more. */
export function leaveOut(c, p) {
  const it = c.split; p = it.parts.find((x) => x.n === p.n); close(p, "Leave it out"); const k = kid(p); for (const x of p.files) if (!it.parts.some((y) => y !== p && y.files.includes(x))) A.undoFile(x, "rest", c.project, c);
  if (k) k.items = k.items.filter((i) => i.k !== "stop"); p.state = "out"; it.parts = it.parts.filter((x) => x.n !== p.n); it.left = [...(it.left || []), p.n]; for (const x of it.parts) if (x.after === p.n) x.after = ""; if (k) { ans(k, "Left out. My changes are taken back."); k.status = "idle"; }
  if (!it.parts.length) { it.state = "off"; c.status = "idle"; return; } if (it.state === "working") { fill(c, it); sync(c, it); }
}

// ---------- stop keeps the work
export function stopPart(c, p, quiet) { c = real(c); const it = c.split; p = it.parts.find((x) => x.n === p.n); if (!/run|ask|wait/.test(p.state)) return; if (p.state === "ask") close(p, "Stop"); p.state = "stopped"; p.why = ""; const k = kid(p); if (k.cut) p.put = false; else { p.put = true; if (!quiet || !k.items.some((i) => i.k === "stop" && !i.over)) put(k, { k: "stop" }); } k.status = "idle";   // stopped by itself: faults.js says so in its chat
  if (it.state === "working") { fill(c, it); sync(c, it); } }
export function stopSplit(c) { c = real(c); const it = c?.split; if (!it || it.state !== "working") return; it.state = "stop"; it.turn++; it.held = false; it.app = !!c.stopped; for (const p of it.parts) { const k = kid(p); if (k) k.status = p.state === "done" ? "done" : "idle"; } c.status = "idle"; c.sub = "stopped"; c.items = c.items.filter((i, n) => !(n === c.items.length - 1 && i.k === "ans" && /^Stopped\./.test(i.t))); }
export function goOnSplit(c) { c = real(c); const it = c?.split; if (it?.state !== "stop") return; it.state = "working"; it.halt = c.halt || 0; for (const p of it.parts) p.halt = kid(p)?.halt || 0; fill(c, it); sync(c, it); work(c, it); }
export function discardSplit(c) {
  c = real(c); const it = c?.split; if (it?.state !== "stop") return; const paths = [...new Set(it.parts.flatMap((p) => p.files))], back = A.snapshot(paths, c.project);
  for (const p of paths) A.undoFile(p, "rest", c.project, c); it.state = "gone"; c.status = "idle"; c.sub = "now"; A.toast(`The work of ${many(it.parts.length, "agent")} is discarded`, () => { back(); it.state = "stop"; c.sub = "stopped"; });
}
watch(() => S.chats.filter((c) => c.split?.state === "stop" && c.split.app && !c.stopped).map((c) => c.id).join(), (ids) => ids && ids.split(",").forEach((id) => { const c = S.chats.find((x) => x.id === id); c.split.app = false; goOnSplit(c); }));   // Kural was closed or crashed, and he said "Go on"
/** "Go on" in the chat of an agent, called by goOn in jobs.js */
export function goOnAgent(k) { const c = S.chats.find((x) => x.id === k.parent), p = c?.split?.parts.find((x) => x.chat === k.id); if (!p) return; if (c.split.state === "stop") goOnSplit(c); if (p.state === "stopped") answerPart(c, p, "ag-on"); }
/** The Board: everything stops, and everything is kept. */
export function stopAll(fits = () => true) { for (const c of [...S.chats]) { if (c.parent || !fits(c)) continue; if (c.split?.state === "working") stopSplit(c); else if (c.status === "run") A.stopJob(c); } }

// ---------- words to an agent, and to all of them
/** The box in an agent's own chat. While it works, it reads the message at its next step. */
export function tellAgent(k, text, chips = []) {
  const c = S.chats.find((x) => x.id === k.parent), it = c?.split, p = it?.parts.find((x) => x.chat === k.id);
  if (p?.state === "run" && it.state === "working") { k.queue.push({ text, chips }); return; }
  if (p && (it.state !== "done" || /\?\s*$/.test(text))) { heard(c, it, p, k, { text, chips }); if (p.state === "stopped" && p.put) { k.items = k.items.filter((i) => i.k !== "stop"); put(k, { k: "stop" }); } return; }   // Continue stands under his last words again
  mine(k, text, chips); ans(k, "This part is finished. Tell the chat of the job.");
}
function heard(c, it, p, k, m) {
  mine(k, m.text, m.chips); const t = m.text.trim(), l = t.toLowerCase().replace(/[.!?]+$/, ""), r = t.match(/["“„']?([\p{L}\d][\p{L}\d .-]*?)["”']?,? (?:instead of|and not|not|rather than) ["“„']?([\p{L}\d][\p{L}\d .-]*?)["”']?[.!]?$/u), q = asked(p);
  if (/^(stop|wait|halt|pause)$/.test(l) && p.state === "run") return stopPart(c, p); if (/^(go on|continue)$/.test(l) && p.state === "stopped") return answerPart(c, p, "ag-on"); if (/^(go on|continue|yes|try again|ok|allow)$/.test(l) && q) return answerPart(c, p, q.buttons[0][1]); if (/^(no|leave it out)$/.test(l) && q) return answerPart(c, p, q.buttons.at(-1)[1]);
  if (/how far|status|what are you doing|progress/.test(l) || /\?\s*$/.test(t)) return void ans(k, p.state === "done" ? "My part is done." : p.state === "wait" ? `I wait for ${p.after || "a free agent"}.` : `Step ${Math.min(p.step + 1, p.steps.length + 1)} of ${p.steps.length + 1}.`);
  if (r) { const to = r[1].replace(/^(please |use |say |write |call it |take )+/i, "").trim(), from = r[2].trim(); p.words.push([from, to]); let n = 0; for (const path of p.files) { const f = F(c)[path], x = f?.text.replaceAll(from, to); if (f && x !== f.text) { const old = f.text; A.change(path, x, c, c.project); mark(p, k, path, old, x); n++; } } return void ans(k, n ? `Done. \`${to}\` instead of \`${from}\` in ${many(n, "file")}.` : `I use \`${to}\` instead of \`${from}\` from here on.`); }
  if (p.state === "done") return void ans(k, "This part is finished. Tell the chat of the job."); ans(k, p.state === "stopped" ? "I use that when I continue." : "I use that from here on."); demoLine(k);
}
// he writes in the chat of the job while its agents work
function lead(c, it, m) {
  mine(c, m.text, m.chips); const l = m.text.trim().toLowerCase().replace(/[.!?]+$/, ""), hit = it.parts.filter((p) => l.includes(p.n.toLowerCase()));
  if (/^(stop|halt|pause)( all| everything)?$/.test(l)) return stopSplit(c); if (/how far|status|progress/.test(l)) return void ans(c, `${it.parts.filter((p) => p.state === "done").length} of ${it.parts.length} parts are done.`);
  if (hit.length && /^stop/.test(l)) { hit.forEach((p) => stopPart(c, p)); return void ans(c, `${list(hit.map((p) => p.n))} ${hit.length > 1 ? "are" : "is"} stopped. The others keep working.`); } if (hit.length && /leave out|without|skip/.test(l)) { hit.forEach((p) => leaveOut(c, p)); return void ans(c, `Without ${list(hit.map((p) => p.n))}.`); }
  if (/how (long|much longer)|^when\b/.test(l)) return void ans(c, `About ${Math.max(1, Math.round(estimate(it).time[1] - it.t))} min more.`); if (/\?\s*$/.test(m.text)) { ans(c, "The agents keep working."); return demoLine(c); }
  const to = (hit.length ? hit : it.parts).filter((p) => p.state !== "done"); for (const p of to) put(kid(p), { k: "line", t: `From the chat of the job: ${m.text}` }); ans(c, to.length ? `${to.length === 1 ? to[0].n + " knows" : `All ${to.length} agents know`} it now.` : "All parts are done already.");
}

// ---------- one result
async function join(c, it) {
  it.state = "join"; c.status = "run"; c.sub = "putting the parts together"; S.usage = Math.max(S.usage, Math.min(78, S.usage + 1.5)); it.used += 1.5; it.t += 1; await A.sleep(1500 / (it.fast || 1)); clash(c, it); it.files = [...new Set(it.parts.flatMap((p) => p.files))];
  if (!it.clash) await allChecks(c, it); it.t += 1; it.state = "done"; it.used = Math.round(it.used); c.queue.splice(0).forEach((m) => { mine(c, m.text, m.chips); ans(c, "The agents are finished. Say what to change and I do it."); });
  if (it.files.length) { c.status = "done"; c.sub = "ready to review"; } else { c.status = "idle"; c.sub = "now"; demoLine(c); } if (conflict(c)) { c.status = "ask"; c.sub = "1 conflict"; tellHim(c, null, resultLine(c, it)); } c.seen = A.inSight(c); if (S.voice.on) A.kural(resultLine(c, it));
}
// two agents want the same line and mean different things. The file holds a, he decides: S.split.clash = {path, line, a: {name, text}, b: {name, text}}
const lineIn = (x) => { const i = (S.files[x.pid]?.[x.path]?.text || "").split("\n").indexOf(x.a.text); return i + 1; };
function clash(c, it) {
  const j = it.job.clash; if (!j || !it.parts.some((p) => p.n === j.b)) return; const f = F(c)[j.path], line = f?.text.split("\n").find((l) => j.re.test(l)); if (!line) return;
  const A_ = it.parts.find((p) => p.n === j.a), other = line.replace(j.re, (m, v) => m.replace(`"${v}"`, `"${say(it.parts.find((p) => p.n === j.b), j.to)}"`)); if (other === line) return;
  const p = it.parts.find((x) => x.n === j.b); if (!A_ || !A_.files.includes(j.path)) { A.change(j.path, f.text.replace(line, other), c, c.project); mark(p, kid(p), j.path, line, other); return; }
  let at = f.text.split("\n").indexOf(line) + 1; it.clash = { path: j.path, pid: c.project, chat: c.id, done: "", get line() { at = lineIn(this) || at; return at; }, a: { name: j.a, text: line }, b: { name: j.b, text: other } };
}
// A.solveClash(which) is in notes.js, beside the two versions. When a clash is solved, there or by hand, the checks over all parts run. Not before
watch(() => S.chats.filter((c) => c.split?.clash?.done && c.split.state === "done" && !c.split.solved).map((c) => c.id).join(), (ids) => { for (const id of ids.split(",").filter(Boolean)) { const c = S.chats.find((x) => x.id === id); c.split.solved = [c.split.clash.path]; if (c.status === "ask" && !A.openAsk(c)) { c.status = didOf(c).length ? "done" : "idle"; c.sub = didOf(c).length ? "ready to review" : "now"; } allChecks(c, c.split); } });
watch(() => S.chats.filter((c) => c.split?.clash && !c.split.clash.done && !lineIn(c.split.clash)).map((c) => c.id).join(), (ids) => { for (const id of ids.split(",").filter(Boolean)) { const c = S.chats.find((x) => x.id === id); c.split.clash.done = "hand"; } });   // he changed the line himself
export const splitRepos = (it) => [...new Set((it.files || it.parts.flatMap((p) => p.files)).map((p) => p.split("/")[0]))];
async function allChecks(c, it) { it.checking = true; for (const r of splitRepos(it)) if (!it.parts.some((p) => p.repo === r && p.nocheck)) await runCheck(r, c.project); it.checking = false; }
/** What stands on a finished split and on its card: only what is true right now. */
export function resultLine(c, it = c.split) {
  const n = it.parts.length, s = `${many(n, "part")} merged`; if (!it.files?.length) return `${many(n, "part")} read, nothing is changed`; if (it.clash && !it.clash.done) return `${s}, 1 conflict`; if (it.checking) return `${s}, testing`; if (!didOf(c).length) { const x = A.stepState(c, A.splitItems(c, it)); return x.gone ? `${s}, undone` : x.done ? `${s}, committed` : s; }
  const l = splitRepos(it).map((r) => [r, checkOf(r, c.project)]), none = l.filter(([, x]) => x.state === "none").map(([r]) => r), err = l.filter(([, x]) => x.state === "err"), sum = l.reduce((a, [, x]) => a + (x.state === "ok" ? x.n : 0), 0);
  return err.length ? `${s}, ${err.map(([r, x]) => `${r}: ${x.text}`).join(", ")}` : none.length ? `${s}, ${list(none)} not checked` : sum ? `${s}, ${sum} tests passed` : s;
}
/** The commit text for the files of a split in one repo: what every agent did there. "" = no agent of this chat did anything there. changes.js asks here first. */
export function splitMessage(c, repo, paths = didOf(c)) {
  const l = [...(c?.split?.parts || [])].filter((p) => p.repo === repo && p.files.some((f) => paths.includes(f))).map((p) => c.split.job.parts.concat(c.split.job.extra || []).find((x) => x.n === p.n)?.msg).filter(Boolean); if (!l.length) return "";
  const main = l.find((m) => /^feat|^fix/.test(m)) || l[0]; return [main, ...l.filter((m) => m !== main).map((m) => m.replace(/^\w+: /, "").replace(/^./, (x) => x.toUpperCase()) + ".")].join("\n");
}

// ---------- a command for a machine. Kural prepares it, only his own key sends it: never by itself, by voice, from the Board, by Auto or a queue
export function prepareRobot(c, device = "cell-robot", cmd = "docker compose restart weld", what = `Restart the program on ${device}`) {
  c = real(c) || A.newChat(); if (c.isNew) { c.title = what; c.isNew = false; } const it = put(c, { k: "robot", device, cmd, what, state: "ready", at: "", out: [] }); c.status = "ask"; c.sub = `Command ready for ${device}`; A.tick("robot"); old(it); return it;
}
async function old(it) { const n = (it.n = (it.n || 0) + 1); await A.sleep(120000); if (it.n === n && it.state === "ready") it.state = "old"; }
const owner = (it) => S.chats.find((c) => c.items.some((x) => x.k === "robot" && x === it)), clock = () => new Date().toTimeString().slice(0, 5);
export function robotAgain(it) { const c = owner(it); it.state = "ready"; it.out = []; if (c) { c.status = "ask"; c.sub = `Command ready for ${it.device}`; } old(it); }
export function robotNo(it) { const c = owner(it); it.state = it.state === "silent" ? "over" : "no"; if (c) { c.status = "idle"; c.sub = "now"; } }
// key: the event of his own key. Without one nothing is sent
export async function sendRobot(it, key) {
  if (it.state !== "ready" || !(key instanceof KeyboardEvent) || !key.isTrusted) return; const c = owner(it), n = ++it.n, off = S.devices.find((d) => d.id === it.device)?.state !== "reachable" || S.mute === it.device; it.state = "sent"; it.at = clock(); if (c) { c.status = "idle"; c.sub = "sent to " + it.device; }
  const d = S.devices.find((x) => x.id === it.device), out = []; if (off) await A.sleep(10000); else { await A.sleep(700); await runDevice(d, it.cmd, { dir: "", sink: (l) => out.push(l?.s ?? l), pid: c?.project }); if (!out.length) await runDevice(d, "journalctl -u weld -n 4", { dir: "", sink: (l) => out.push((l?.s ?? l).replace(/^.*?\]: /, "")), pid: c?.project }); out.splice(2); }
  if (it.n !== n) return; S.mute = ""; it.state = off ? "silent" : "ok"; it.out = out.map((l) => l.trim()); if (c) { c.status = off ? "ask" : "idle"; c.sub = off ? "no answer from " + it.device : "now"; }
}

// ---------- to try the hard cases: "fail" | "dead" | "limit" | "clash" | "". go: false = only the plan
export async function playSplit(kind = "", { text = "Translate the log in page, the error messages and the state names to German", go = true, fast = kind ? 2 : 1 } = {}) {
  if (S.projectId !== "weld-cell") A.openProject("weld-cell"); if (S.page !== "chat" && S.page !== "code") A.go("chat"); again(text); const c = A.newChat(); split(c, text); const it = c.split; if (!it || !go) return c;
  Object.assign(it, { play: kind, bad: it.parts.find((p) => p.n === "Error messages")?.n || it.parts[1].n, fast }); if (kind) for (const p of it.parts) p.sure = true; startSplit(c); return c;
}
// he tried this job before: its files are as they were at the start, so there is something to do again
function again(text) {
  const job = JOBS["weld-cell"].find((j) => j.re.test(text)), f = S.files["weld-cell"]; if (!job || job.parts.every((p) => writes(p, f)) || S.chats.some((c) => /working|join/.test(c.split?.state) && c.split.job.id === job.id)) return;
  const gas = /gasPreflow/.test(f["cell-panel/src/WeldSettings.vue"]?.text || ""); for (const p of [...job.parts, ...job.extra]) for (const [, path] of p.steps) if (path) { const was = (gas && STORY[path]) || WELD_CELL[path]; delete S.pending[path]; if (was === undefined) delete f[path]; else if (f[path]) { Object.assign(f[path], { text: was, base: was }); } else f[path] = { text: was, base: was }; for (const c of S.chats) { if (c.work?.[path]) delete c.work[path]; if (c.did?.includes(path)) c.did = c.did.filter((x) => x !== path); } }
}
