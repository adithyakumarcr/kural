// What Kural does in a chat: work, answers, questions, waiting messages, stop and go on, undo, going back. The content is in stories.js and answers.js. Owner: chat
//
// A.send(c, text, chips)     every message of a chat box and of the Ctrl P box
// A.stopJob(c), A.goOn(c), A.discard(c)     Stop keeps the work. Continue takes up the same work again
// A.work(c, steps, o)        runs steps in chat c: [[(j) => ..., ms], ...]. o: { say, hear(text) }. The helpers look, edit, test, say make the steps
// A.answer(key, c, card)     a click on an answer of an open question. A.pickAnswers(c, card, picks) for lists
// A.undoFiles(c, items), A.redoFiles(c, items), A.didState(c, items)     the line "7 files changed"
// A.backTo(c, n), A.stay(c), A.putBack(c), A.leaveFiles(c), A.resend(c, n, text), A.fork(c, n)     his own messages
// A.storyPreflow(), A.vibe(id, words)     the prepared pieces by name, for Things to try and the tests
import { markRaw, watch } from "vue";
import { S, project, chat, files, code, repoOf, base, didOf } from "./store.js";
import * as A from "./actions.js"; import { sleep, tick } from "./actions.js";
import { count, diff, mend } from "./diff.js"; import { healAll } from "./broken.js";
import { STORIES, AFTER, story, match, PRE } from "./stories.js";
import { STORY, WELD_CELL } from "../data/files.js"; import { pytest } from "./shell.js"; import * as I from "./intents.js";

const raw = (o) => markRaw(o), filesOf = (c) => S.files[c.project] || {}, now = () => new Date().toTimeString().slice(0, 5), plain = (t) => String(t).replace(/`/g, "");
// what an item needs besides its words (functions, the work it belongs to) is kept here, so an item stays plain data
const MORE = new Map(), keep = (o) => { const x = A.uid(); MORE.set(x, o); return x; }, more = (i) => MORE.get(i?.x) || {};
const add = (c, item) => { c.items.push(item); return c.items[c.items.length - 1]; };
/** the question of a chat that waits for him, or undefined */
const openAsk = (c) => c?.items.findLast((i) => i.k === "ask" && !i.done && !i.off);
export const inSight = (c) => S.chatId === c.id && (S.page === "chat" || (S.page === "code" && !S.hid)) && S.stage === "app";
/** may Kural change this file in this chat? edit | ask | context. "Allow in this chat" counts only here */
export const accessIn = (c, path) => c.allow?.[repoOf(path)] || S.projects.find((p) => p.id === c.project)?.repos.find((r) => r.id === repoOf(path))?.access || "context";

// ---------- the clock: seconds of work, without the time he was needed or the internet was away
const tock = (c) => { c.spent = seconds(c, true); c.t0 = 0; };
export const seconds = (c, ms) => { const v = (c.spent || 0) + (c.t0 ? Date.now() - c.t0 : 0); return ms ? v : Math.floor(v / 1000); };

// ---------- a job is a list of small steps. Between two steps Kural reads what he wrote meanwhile, and Stop loses nothing
const jobs = new Map(), HALT = Symbol("halt");
export const jobOf = (c) => jobs.get(c?.id);
export function work(c, steps, o = {}) { const j = { c, steps, at: 0, files: new Set(), get F() { return filesOf(c); }, has: (r) => didOf(c).some((p) => repoOf(p) === r), epoch: S.epoch, ...o }; jobs.set(c.id, j); c.spent = 0; return turn(j); }
async function turn(j) {
  const c = j.c, h = (c.halt = (c.halt || 0) + 1), on = () => c.halt === h && S.epoch === j.epoch && S.chats.some((x) => x.id === c.id);
  j.wait = async (ms) => { do { await sleep(Math.min(ms, 300)); if (!on()) throw HALT; while (A.blocked(c)) { if (c.t0) tock(c); c.held = true; await sleep(200); if (!on()) throw HALT; } if (c.held) { c.held = false; c.t0 = Date.now(); } ms -= 300; } while (ms > 0); };
  c.stopped = false; c.status = "run"; c.sub = "working"; c.t0 = Date.now(); j.on = on;
  try {
    while (j.at < j.steps.length) { listen(j); const [fn, ms = 0] = j.steps[j.at], more = await fn(j); if (!on()) throw HALT; if (Array.isArray(more)) j.steps.splice(j.at + 1, 0, ...more); j.at++; await j.wait(typeof ms === "function" ? ms(j) : ms); }
  } catch (e) { if (e !== HALT) { console.error(e); if (on()) end(j); } return; }
  end(j);
}
function end(j) {
  const c = j.c; jobs.delete(c.id); if (c.t0) tock(c); if (j.first && !j.first.secs) j.first.secs = Math.max(1, Math.round(c.spent / 1000)); c.held = false; S.usage = Math.min(100, S.usage + (j.cost ?? 1)); settle(c); if (!inSight(c)) c.seen = false;
  const a = c.items.findLast((i) => i.k === "ans"), q = openAsk(c); if (S.voice.on && a) { const l = plain(a.t).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").split(/\n/)[0]; A.kural(q ? `${l.split(". ")[0]}.`.replace("..", ".") : l, { soft: q?.t ? plain(q.t) : "", inChat: c.id }); }
  if (q && c.items.at(-1) !== q) again(c, q);
}
/** what a chat is, seen from what is in it: a question open, something to review, or nothing */
export function settle(c) { c.at = now(); if (c.status === "run") c.status = "idle"; if (c.items.some((i) => i.k === "prs")) return A.stateOf(c); const q = openAsk(c), m = c.items.findLast((i) => i.k === "robot" && i.state === "ready"), p = c.split?.state === "plan"; c.status = q || m || p ? "ask" : didOf(c).length ? "done" : "idle"; c.sub = q ? plain(q.t) : m ? `Command ready for ${m.device}` : p ? "the plan is ready" : c.status === "done" ? "ready to review" : "now"; }
/** it stopped by itself (faults.js) in the middle of a job */
const cut = (c) => !!c.cut && jobs.has(c.id);
// a waiting message goes out as soon as the chat is free, whoever worked in it
// ... but not while a job stands still that did not end by his will: it is finished first
watch(() => S.chats.filter((c) => c.queue.length && c.status !== "run" && !cut(c) && !c.parent && !/working|join/.test(c.split?.state)).map((c) => c.id).join(), (ids) => { for (const id of ids.split(",").filter(Boolean)) next(S.chats.find((c) => c.id === id)); });
async function next(c) { await sleep(300); if (c.status !== "run" && c.queue.length && !cut(c) && !A.blocked(c)) { const q = c.queue.shift(); send(c, q.text, q.chips, { late: true }); } }
// what he wrote while Kural works: read at the next step. Words that are a new piece of work wait until this one is done
function listen(j) {
  const c = j.c; if (c.items.at(-1)?.live || j.out) return;   /* the answer is written: what he says now is the next message */ for (const q of [...c.queue]) { const what = j.hear?.(q.text.toLowerCase(), j); if (!what && match(q.text, q.chips, c.project)) continue; if (!what && /\?\s*$/.test(q.text)) continue; c.queue.splice(c.queue.indexOf(q), 1); c.queue = [...c.queue]; mine(c, q.text, q.chips, { joined: true }); if (what) look(what)[0](j); else j.unheard = true; }
}
const mark = (j, it) => { j.first ||= it; return it; };

// ---------- the steps
/** he sees "Reading 6 files", later in the folded list "Read 6 files" */
export const look = (t, doing, f, ms = 900) => [(j) => void mark(j, add(j.c, { k: "step", t, now: doing || t, ...(f?.length ? { f: f.filter((p) => j.F[p]) } : {}) })), ms];
/** changes files, one after the other. make(F, j) -> {path: text}. Context only and ask first repos are left out and asked for later */
export const edit = (make) => [(j) => {
  const all = make(j.F, j), free = []; j.held = { context: [], ask: [] }; for (const p of Object.keys(all)) { if (j.F[p]?.text === all[p] || (j.F[p] === undefined && !all[p])) continue; const a = accessIn(j.c, p); a === "edit" ? free.push(p) : j.held[a].push(p); }
  for (const k of ["context", "ask"]) j.held[k] = j.held[k].map((p) => [p, all[p]]); if (free.length) beside(j, free); return free.map((p) => [() => put(j, p, make(j.F, j)[p]), 430]);
}, 0];
function put(j, p, text) {
  const c = j.c, was = j.F[p]?.text, i = (j.f = c.items.includes(j.f) && c.items.indexOf(j.f) > (c.items.findLastIndex((x) => x.k === "ask" || (x.k === "me" && !x.joined))) ? j.f : mark(j, add(c, { k: "files", f: [], was: raw({}), now: raw({}) }))); if (text === undefined || was === text) return;
  A.change(p, text, c, c.project); if (/\.(vue|html|css|jsx|tsx|svelte)$/.test(p)) preview(c); if (!(p in i.was)) i.was[p] = was; i.now[p] = text; const d = count(i.was[p] || "", text), row = i.f.find((x) => x[0] === p); row ? row.splice(1, 2, d.add, d.rem) : i.f.push([p, d.add, d.rem]);
}
// a page changed: the preview opens by itself, unless he closed it in this chat or the window is small
const preview = (c) => { if (S.page === "chat" && S.chatId === c.id && !S.narrow && !S.right && !c.shut && !S.dialog && A.appOf?.(c)) A.show("preview"); };
// two chats in one repo: the second one works in its own copy. Said once per chat
function beside(j, paths) { const c = j.c, r = new Set(paths.map(repoOf)), o = S.chats.find((x) => x.id !== c.id && x.project === c.project && x.status === "run" && !x.parent && x.id !== c.parent && didOf(x).map(repoOf).some((y) => r.has(y)))   /* reading alone is no conflict */; if (!o || c.copy) return; const k = didOf(o).map(repoOf).find((y) => r.has(y)); c.copy = true; add(c, { k: "line", t: `Works in its own copy of ${k}, because “${o.title}” is changing it.` }); }
/** runs a command and shows it: folded when it passes, open when it fails */
export const test = (repo, cmd) => [async (j) => {
  const c = j.c, it = mark(j, add(c, { k: "term", by: "kural", repo, cmd, out: [], state: "run" })), r = await A.run(cmd, { repo, pid: c.project, chatItem: { out: { push: (l) => it.off || it.out.push(l) }, set state(v) { if (!it.off) it.state = v; } } }); if (it.off) return;
  if (!r.ok) { j.failed = it; if (r.why) { it.why = r.why; it.fix = r.fix; } } }, 200];
/** writes an answer, word by word. t: text or (j) => text */
export const say = (t) => [async (j) => {
  const c = j.c, full = typeof t === "function" ? t(j) : t; if (!full) return; if (j.first) j.first.secs = Math.max(1, Math.round(seconds(c, true) / 1000));
  const it = j.out?.full === full && c.items.includes(j.out) ? j.out : (j.out = add(c, { k: "ans", t: "", full, live: true })); it.live = true; const n = Math.max(10, Math.ceil(full.length / 45));
  while (it.t.length < full.length) { let e = Math.min(full.length, it.t.length + n); while (e < full.length && !/\s/.test(full[e])) e++; it.t = full.slice(0, e); if (it.t.length < full.length) await j.wait(30); } it.live = false; delete it.full; }, 0];
const DEMO = "This demo has no AI behind it. Things to try shows what works.";
export const demo = (c) => void add(c, { k: "line", t: c.items.some((i) => i.t === DEMO) ? "No answer in this demo." : DEMO });

// ---------- his message
/** what he wrote */
export function mine(c, text, chips = [], o = {}) {
  if (c.back) { const gone = c.items.splice(c.back.n); c.items.push(...gone.filter((i) => i.k === "prs")); c.back = null; }   /* what is committed stays, and stays to be seen */ const it = add(c, { k: "me", t: text, ...(chips.length ? { chips: chips.map((x) => ({ ...x })) } : {}), ...o });
  for (const i of c.items) if (i.k === "stop") i.over = true; c.at = now(); c.when = "today"; const i = S.chats.findIndex((x) => x.id === c.id); if (i > 0 && !c.parent) S.chats.unshift(...S.chats.splice(i, 1)); return it;
}
const short = (t) => { const s = plain(t).trim().replace(/^(hey |hi )?(kural,? )?(please |can you |could you |would you )/i, "").split(/[.!?\n]/)[0].trim(); if (s.length < 42) return s && s[0].toUpperCase() + s.slice(1); const c = s.slice(0, 40), e = c.lastIndexOf(" "); return c[0].toUpperCase() + c.slice(1, e > 20 ? e : 40).replace(/,?\s+(and|the|a|an|to|of|for|with|in|on)$/i, ""); };
export function name(c, title, exact) { if (!c.isNew && c.title !== "New chat") return; c.isNew = false; c.title = (exact ? title : short(title)) || "New chat"; }

/** Every message goes through here. late: it waited, so it is no answer to an open question. here: already in the chat */
export async function send(c, text, chips = [], o = {}) {
  text = text.trim(); if (!c || (!text && !chips.length)) return; const phrase = S.voice.own.find((x) => x.say.trim().toLowerCase() === text.toLowerCase().replace(/[.!?]+$/, "")); if (phrase) text = phrase.does.trim() || text; const card = openAsk(c);
  const own = chips.filter((x) => !x.auto).length; if (!o.late && !own && !c.parent && !(card && /^(yes|no|ok|keep|fix it)\b/i.test(text)) && I.quick(text, o.by || "type", c)) return;
  if (c.parent) return A.tellAgent(c, text, chips); if (!o.late && A.splitTakes?.(c, text, chips)) return;
  if (project.value.none && c.project === "none") return A.firstJob(c, text, chips);
  if (A.blocked(c) || c.status === "run") { name(c, text); c.queue.push({ text, chips: chips.map((x) => ({ ...x })) }); return; }
  if (cut(c) && !c.back) { c.queue.push({ text, chips: chips.map((x) => ({ ...x })) }); return goOn(c); }   // it goes on, and reads this at its next step
  if (card && !o.late && !c.back && c.alone !== text && reply(c, card, text, chips)) return;
  return I.understand(c, text, chips);
}

// ---------- the pieces of work
/** a story in chat c. plan: only the plan */
export function begin(c, st, words, chips = [], o = {}) {
  const j = { t: words.toLowerCase().replace(/[.!\s]+$/, ""), st, say: "", F: filesOf(c), ...(o.with || {}) }, read = st.read && st.read[0] ? [look(st.read[0], st.read[1], typeof st.read[2] === "function" ? st.read[2](j) : st.read[2], 1100)] : [], notes = (st.notes || []).map(([t, d]) => look(t, d, null, 650));
  if (!o.quiet) { name(c, typeof st.title === "function" ? st.title(j) : st.title || words); mine(c, o.said || words, o.said ? [] : chips, { as: { t: words, chips: chips.map((x) => ({ ...x })), id: st.id } }); } else name(c, typeof st.title === "function" ? st.title(j) : st.title || words);
  if (st.needs && !story(st.needs).done(filesOf(c), j)) return work(c, [...read, say("The panel has no gas pre-flow time yet, so there is nothing to set."), [(j) => void add(c, { k: "ask", t: "Shall I build the gas pre-flow time first?", buttons: [["Build it", "first"], ["Not now", "no"]], x: keep({ first: { st, words } }) }), 0]]);
  if (c.mode === "plan" && !o.build && st.plan) return work(c, [...read, ...notes, [() => { for (const i of c.items) if (i.k === "plan" && i.state === "open") i.state = "old"; }, 0], [() => void add(c, { k: "plan", t: st.plan.t, steps: st.plan.steps.map(([repo, t]) => ({ repo, t })), state: "open", x: keep({ go: { st, words, chips } }) }), 0]]);
  const { say: s, F, ...rest } = j; if (st.id === "preflow") tick("build"); if (st.page) tick("vibe");
  const first = st.before && !o.with ? st.before(filesOf(c), j) : null; if (first && !(first.cmd && (c.mode === "auto" || A.mayRun?.(first.cmd[1])))) { const d = doneWords(st, j, c); if (d) return work(c, [...read, say(d)]); return work(c, [...read, [() => { const { about = [], no, cmd, ...q } = first; add(c, { k: "ask", ...q, x: keep({ about, no, cmd, go: { st, words, chips } }) }); }, 0]], rest); }
  return work(c, [...read, ...notes, ...(first?.cmd ? install(first.cmd, st) : body(st))], { ...rest, hear: st.hear });
}
// a command that changes files itself (npm install): what it wrote belongs to this chat, as every other change
const install = ([repo, cmd], st) => [[async (j) => {
  const was = Object.keys(j.F).filter((p) => repoOf(p) === repo && base(p) === "package.json").map((p) => [p, j.F[p].text]); await test(repo, cmd)[0](j); for (const [p, t] of was) { const now = j.F[p]?.text; if (now !== undefined && now !== t) { j.F[p].text = t; put(j, p, now); } }
}, 200], [(j) => { if (j.failed) return [say("The command failed, so nothing is changed.")]; if (!j.f?.f.length) return body(st); st.make(j.F, j); return [...(st.tests || []).map(([r, cmd2]) => test(r, cmd2)), say((x) => (x.failed ? "It is installed, but a test fails now." : st.say(x)))]; }, 0]];
const doneWords = (st, j, c) => { const F = filesOf(c), n = st.make(F, j); return Object.entries(n).some(([p, t]) => (F[p]?.text ?? "") !== t) ? "" : st.done?.(F, j) || ""; };
const body = (st) => [
  [(j) => { const w = st.done && doneWords(st, j, j.c); if (w) { j.steps.splice(j.at + 1); return [say(w), [() => { if (st.offer) j.out.offer = { t: st.offer }; }, 0]]; } }, 0], edit((F, j) => st.make(F, j)),
  ...(st.hear ? [[() => {}, 200], edit((F, j) => st.make(F, j))] : []),   // what he added while it worked
  [(j) => (st.tests || []).filter(([r]) => j.f?.f.some(([p]) => repoOf(p) === r)).map(([r, cmd]) => test(r, cmd)), 0],
  [(j) => (j.f?.f.length ? [say(j.failed ? "The change is in, but a test fails now." : (x) => st.say(x))] : []), 0],
  [(j) => { hold(j, st); if (j.unheard) demo(j.c); }, 0],
];
// repos he locked: one question for everything that is context only, then one for everything that is "ask first"
const lines = (F, l) => l.map(([p, t]) => ({ p, l: diff(F[p]?.text || "", t).filter((x) => x.t !== " ").map((x) => [x.t, x.s]) })), names = (l) => { const r = [...new Set(l.map(([p]) => repoOf(p)))]; return r.length > 1 ? `${r.slice(0, -1).join(", ")} and ${r.at(-1)}` : r[0]; };
function hold(j, st) {
  const { context = [], ask = [] } = j.held || {}, c = j.c, l = []; if (context.length) { const n = names(context), many = n.includes(" and "); l.push({ k: "ask", t: `This needs a change in ${n}. ${many ? "They are" : "It is"} context only.`, code: lines(j.F, context), buttons: [["Allow in this chat", "allow"], ["Skip", "leave"]], need: true, x: keep({ need: { st, j, l: context, n, keep: true } }) }); }
  if (ask.length) { const own = st.ask?.(j), only = own && ask.length === 1, n = names(ask), k = ask.reduce((a, [p, t]) => a + count(j.F[p]?.text || "", t).add, 0); l.push({ k: "ask", t: only ? own.t : `May I change ${n}?`, s: only ? own.s : `${ask.length} ${ask.length > 1 ? "files" : "file"}, you want to be asked first.`, code: lines(j.F, ask), buttons: own ? (only ? own.buttons : [["Change them", "deploy-yes"], ["Skip", "deploy-no"]]) : [[ask.length > 1 ? "Change them" : "Change it", "allow"], ["Skip", "leave"]], need: true, x: keep({ need: { st, j, l: ask, n, yes: only && own.yes, no: only && own.no }, about: own?.about || [] }) }); }
  if (l[1]) more(l[0]).then = l[1]; if (l[0]) add(c, l[0]);
}
// the question belongs to an answer that was undone: it goes away, and comes back with Redo
const moot = () => { for (const c of S.chats) if (c.status !== "run") for (const i of c.items) { if (i.k !== "ask" || i.done) continue; const j = more(i).need?.j, off = !!j?.f?.f.length && didState(c, [j.f]).undone; if (off !== !!i.off) { i.off = off; settle(c); } } };
watch(() => S.chats.map((c) => (c.items.some((i) => i.k === "ask" && !i.done) ? c.id + c.status + c.did.join() + c.items.map((i) => (i.gone ? Object.keys(i.gone) : "")).join() : "")).join("|"), moot);
const allow = (c, l) => (c.allow = { ...c.allow, ...Object.fromEntries(l.map(([p]) => [repoOf(p), "edit"])) });

// ---------- answers
const STARTS = { "deploy-yes": 1, allow: 1 }, KEEPS = { "deploy-no": 1, leave: 1 };
export function answer(key, c = chat.value, card) {
  const has = (i) => i.k === "ask" && !i.done && !i.off && i.buttons.some((b) => b[1] === key); card ||= c?.items.findLast(has); if (!card) { c = S.chats.find((x) => x.items.some(has)); card = c?.items.findLast(has); } if (!card || c.status === "run") return;
  card.done = card.buttons.find((b) => b[1] === key)[0]; S.line.choices = []; if (S.line.who === "kural") A.hush(); for (const i of c.items) if (i.k === "stop") i.over = true;
  const m = more(card), need = m.need, after = () => [() => { if (m.then) add(c, m.then); }, 0];
  if (need && STARTS[key]) { const was = c.allow; allow(c, need.l); return work(c, [edit((F) => merged(F, need.l)), [() => { if (!need.keep) c.allow = was; }, 0], ...after2(need, c), after()]); }
  if (need && KEEPS[key]) return work(c, [say(need.no || `Fine, ${need.n} ${need.n.includes(" and ") ? "stay as they are" : "stays as it is"}.`), after()], { cost: 0 });
  if (m.go && key === "go-yes") return work(c, body(m.go.st), { t: m.go.words.toLowerCase(), st: m.go.st }); if (m.go && key === "cmd-run") return work(c, install(m.cmd, m.go.st), { t: m.go.words.toLowerCase(), st: m.go.st }); if (key === "cmd-skip") return work(c, [say(m.no)], { cost: 0 });
  if (m.first) return key === "no" ? settle(c) : work(c, [...storyBody(c, story("preflow"), "Build the gas pre-flow time first")], { hear: story("preflow").hear, t: "" }).then(() => { if (!openAsk(c) || c.status !== "run") return begin(c, m.first.st, m.first.words, [], { quiet: true }); });
  if (AFTER[key]) return work(c, storyBody(c, AFTER[key], ""), { t: "" }); if (key === "arc-note") { add(c, { k: "line", t: "Noted in this chat. Nothing is changed." }); return settle(c); }
  card.run?.(key, c); if (c.status !== "run") settle(c);
}
const merged = (F, l) => Object.fromEntries(l.map(([p, t]) => [p, t])), storyBody = (c, st, words) => [look(st.read[0], st.read[1], st.read[2], 1000), ...body(st)];
const after2 = (need, c) => [[(j) => (need.st?.tests || []).filter(([r]) => need.l.some(([p]) => repoOf(p) === r)).map(([r, cmd]) => test(r, cmd)), 0], say((j) => (j.failed ? "The change is in, but a test fails now." : need.yes || need.st.say(Object.create(need.j, { F: { value: filesOf(c) }, has: { value: () => true } }))))];
/** the answers of a card with lists: picks = [[...], [...]], one list per question */
export function pickAnswers(c, card, picks) { card.picks = picks; card.done = picks.map((p) => p.join(", ")).join("; "); const g = more(card).go; return work(c, [look("Read your answers", "Reading your answers", null, 500), ...body(g.st)], { t: g.words.toLowerCase(), st: g.st, picks }); }
// typed while a question is open: yes and no count, own words count, a question is answered and the card stays
function reply(c, card, text, chips) {
  const t = text.toLowerCase().replace(/[.!\s]+$/, ""), b = card.buttons || [], limited = /\b(but|only|except|with|instead|not)\b/.test(t), hit = b.find(([l]) => l.toLowerCase() === t) || b.find(([l]) => t.length > 2 && (t.startsWith(l.toLowerCase()) || l.toLowerCase().startsWith(t))) || (b.length && /^(yes|yeah|yep|ok|okay|sure|do it|go ahead|fine|ja)\b/.test(t) && t.length < 24 && !limited ? b[0] : b.length && /^(no|nope|don.t|leave it|not now|nein|skip)\b/.test(t) && t.length < 24 ? b[1] : null) || b.find(([l]) => new RegExp(`\\b${l.toLowerCase().replace(/[^a-z0-9 ]/g, "")}\\b`).test(t) && !/\?$/.test(t));
  if (hit) { mine(c, text, chips); answer(hit[1], c, card); return true; }
  // a question about the card is answered here, and the card stays. Everything else he can say works as always, and the card stays, too
  const known = I.knows(c, text, chips); if (/\?\s*$|^(why|what|how|which|when|where|who|does|is|are|do|can)\b/.test(t)) { const a = (card.about || more(card).about || []).find(([re]) => re.test(t)); if (!a || (known && !/\b(this|that|it|line|needed|wait|setting)\b/.test(t))) return false; mine(c, text, chips); work(c, [look("Looked at the question again", "Looking at the question again", null, 600), say(a[1]), [() => again(c, card), 0]], { cost: 0.3 }); return true; }
  if (known && !card.qs) return false;
  if (card.qs) { card.own = text; return true; }
  mine(c, text, chips); card.done = "Your own words"; const v = t.match(/\d+/)?.[0];
  const need = more(card).need; if (need && v && /GAS_PREFLOW_MS/.test(JSON.stringify(need.l))) { const l = need.l.map(([p, x]) => [p, x.replace(/GAS_PREFLOW_MS=\d+/, "GAS_PREFLOW_MS=" + (+v < 10 ? +v * 1000 : v))]), was = c.allow; allow(c, l); work(c, [edit((F) => merged(F, l)), [() => void (c.allow = was), 0], say(`Added, with ${+v < 10 ? +v * 1000 : v} ms.`)]); return true; }
  work(c, [look("Read your answer", "Reading your answer", null, 900), [() => demo(c), 0]]); return true;
}
const again = (c, card) => { const i = c.items.indexOf(card); if (i >= 0) c.items.push(...c.items.splice(i, 1)); };   // the open question stands last, beside the box

// ---------- plan, stop, go on, discard
export function build(c, it) { if (c.status === "run") return; it.state = "built"; c.mode = "agent"; tick("plan"); const g = more(it).go; return begin(c, g.st, g.words, g.chips, { quiet: true, build: true }); }
export function stopJob(c) {
  if (!c || c.status !== "run") return; if (/working|join/.test(c.split?.state)) return A.stopSplit(c); const j = jobs.get(c.id); c.halt = (c.halt || 0) + 1; if (c.t0) tock(c); c.held = false; if (j?.first) j.first.secs = Math.max(1, Math.round(c.spent / 1000));
  for (const i of c.items) { if (i.k === "term" && i.state === "run") { i.state = "ok"; i.off = true; i.out.push("stopped"); } if (i.live) i.live = false; }
  if (c.queue.length) { const q = c.queue.splice(0); c.draft.text = [...q.map((x) => x.text), c.draft.text].filter(Boolean).join("\n"); c.draft.chips.push(...q.flatMap((x) => x.chips || [])); S.line.focus = Math.random(); }   // nothing he wrote gets lost
  add(c, { k: "stop" }); c.items = [...c.items]; settle(c); c.sub = "stopped"; tick("stop");
}
export function goOn(c) {
  if (!c || c.status === "run") return; if (!c.parent && stoppedWork(c).out) A.redoStep(c, since(c)); /* undone meanwhile: he wants it after all */ c.items = c.items.filter((i) => i.k !== "stop" && !i.off); const j = jobs.get(c.id); if (j) { if (j.first && !c.items.includes(j.first)) j.first = null; else if (j.first) delete j.first.secs; return turn(j); } if (c.parent) return A.goOnAgent?.(c);
  return settle(c);
}
export const canGoOn = (c) => jobs.has(c.id) || !!c.parent;
/** the files of the work he stopped go back. Redo brings them back, and the stopped job with them */
export function discard(c, force) { const l = since(c), r = undoFiles(c, l, force); if (r) return r; const job = jobs.get(c.id); jobs.delete(c.id); c.items = c.items.filter((i) => i.k !== "stop" || i.over); add(c, { k: "line", t: l.length ? "Discarded. The files are as they were." : "Discarded.", ...(l.length && !c.parent ? { stop: true, x: keep({ job }) } : {}) }); settle(c); return null; }
function unDiscard(c, l) {
  const n = c.items.indexOf(l.at(-1)), to = c.items.findIndex((i, k) => k > n && i.k === "me" && !i.joined), k = c.items.findIndex((i, k) => k > n && (to < 0 || k < to) && i.stop && i.k === "line"); if (n < 0 || k < 0) return;
  const { job } = more(c.items[k]), last = to < 0 && c.status !== "run"; if (last && job && !jobs.has(c.id)) jobs.set(c.id, job); c.items.splice(k, 1, { k: "stop", ...(last ? {} : { over: true }) });
}
/** the work he stopped: is there any, and is all of it undone? */
export function stoppedWork(c) { const l = since(c).filter((i) => i.f.length), d = l.length ? didState(c, l) : null; return { work: !!d && !d.undone, out: !!d && d.undone }; }
const since = (c) => { const n = c.items.findLastIndex((i) => i.k === "me" && !i.joined), m = c.items.findLastIndex((i) => i.k === "ask" && i.done); return c.items.slice(Math.max(n, m) + 1).filter((i) => i.k === "files"); };

// ---------- "7 files changed": undo takes back only what this answer did
// whose lines are whose is kept in changes.js (D1): stepState, undoStep, redoStep
/** { n: files that are still changed, add, rem, undone: all of them, gone: all committed, open: not committed, paths } */
export function didState(c, l) { const s = A.stepState(c, l), kept = (p) => l.some((i) => i.f.some((x) => x[0] === p) && (!i.was || i.done?.[p])); return { n: s.n, part: s.part, back: s.back, add: s.add, rem: s.rem, undone: s.gone, gone: s.done, copy: l.every((i) => i.copy), open: s.paths.filter((p) => !kept(p)), paths: s.paths }; }
/** takes the answer back, only its own lines. Returns a question {t, path} when somebody changed one of these lines since. null = done */
export function undoFiles(c, l, force) { const r = A.undoStep(c, l, force ? "all" : ""); if (r) return r; settle(c); tick("undo"); return null; }
export function redoFiles(c, l) { A.redoStep(c, l); unDiscard(c, l); settle(c); }

// ---------- his own messages: edit, go back, fork
const later = (c, n) => c.items.slice(n).filter((i) => i.k === "files" && i.was);
/** the files this chat changed after message n and did not commit */
export const filesAfter = (c, n) => didState(c, later(c, n)).open;
const sentIn = (c, n) => c.items.slice(n).some((i) => i.k === "prs" || (i.k === "files" && i.done && Object.keys(i.done).length));
export function backTo(c, n) { if (c.status === "run") return; const p = filesAfter(c, n); c.back = { n, ask: p.length ? p : null, sent: sentIn(c, n) }; if (!c.draft.text.trim() && !c.draft.chips.length) { c.draft.text = c.items[n].t; c.draft.chips = (c.items[n].chips || []).map((x) => ({ ...x })); c.back.draft = c.draft.text; } S.line.focus = Math.random(); tick("goback"); }
export function putBack(c) { const b = c.back; b.kept = raw({ back: A.snapshot(b.ask, c.project) }); for (const i of later(c, b.n).reverse()) A.undoStep(c, [i], "all"); b.ask = null; b.put = true; settle(c); if (b.send) return b.send(); S.line.focus = Math.random(); }
export function leaveFiles(c) { c.back.ask = null; if (c.back.send) return c.back.send(); S.line.focus = Math.random(); }
/** no, back to the end of the talk */
export function stay(c) { const b = c.back; if (!b) return; b.kept?.back(); if (b.old !== undefined) c.items[b.n].t = b.old; if (b.draft && c.draft.text === b.draft) { c.draft.text = ""; c.draft.chips = []; } c.back = null; settle(c); }
/** the changed message goes out again, everything after it is replaced */
export function resend(c, n, text) { if (c.status === "run" || !text.trim()) return; const p = filesAfter(c, n), chips = c.items[n].chips || [], go = () => { c.back.send = null; return send(c, text, chips, { late: true }); }; const old = c.items[n].t; c.items[n].t = text; c.back = { n, ask: p.length ? p : null, sent: sentIn(c, n), send: go, old }; tick("goback"); if (!p.length) go(); }
export function fork(c, n) {
  const copy = c.items.slice(0, n).filter((i) => i.k !== "ask" || i.done).map((i) => (i.k === "files" ? { k: "files", f: i.f, copy: true } : { ...i })), t = c.title.replace(/ \d+$/, ""), k = S.chats.filter((x) => x.project === c.project && x.title.replace(/ \d+$/, "") === t).length + 1, m = c.items[n], f = A.newChat(`${t} ${k}`, c.folder, c.project);
  Object.assign(f, { isNew: false, mode: c.mode, model: c.model, items: [...copy, { k: "line", t: `Forked from “${c.title}”.` }], at: now() }); f.draft = { text: m.t, chips: (m.chips || []).map((x) => ({ ...x })) }; A.openChat(f.id); S.line.focus = Math.random(); tick("fork"); return f;
}

/** Deletes a chat. how: "undo" takes its changes back first, "keep" leaves the files as they are. The note can undo all of it */
export function dropChat(c, how = "") {
  if (c.status === "run") stopJob(c); const l = didOf(c), back = l.length ? A.snapshot(l, c.project) : null; if (how === "undo") for (const p of l) A.undoFile(p, "rest", c.project, c); A.deleteChat(c.id); const t = S.toast; if (!t?.undo) return; const old = t.undo; S.toast.undo = () => { old(); if (how === "undo") back?.(); };
}

// ---------- a test failed: Kural repairs it. Without a chat item it comes from the terminal of the Code form
/** the chat a repair belongs to: the open one when it is empty or worked in this repo already, else a new one. what: files or repos */
export const homeOf = (c, what) => {
  const R = new Set(what.map((x) => repoOf(x || ""))), hit = (p) => R.has(repoOf(p || "")); if (!c) return A.newChat();
  return !c.items.length || c.did.some(hit) || c.items.some((i) => (i.k === "files" && i.f.some((x) => hit(x[0]))) || (i.k === "term" && hit(i.repo)) || (i.k === "me" && i.chips?.some((x) => (x.cmd || x.problem) && hit(x.repo)))) ? c : A.newChat();
};
export function fixIt(c = chat.value, it = null, term = false) {
  if (c && !it) c = homeOf(c, [PRE]); if (!c || c.status === "run") return; const F = S.files["weld-cell"], f = F?.[PRE]; if (c.project !== "weld-cell" || !f) { mine(c, "Fix this."); return work(c, [look("Read the output", "Reading the output", null, 900), [() => demo(c), 0]]); } if (it) it.old = true; name(c, "Fix the failing test"); tick("fails");
  const fixed = () => { const t = f.text, good = /MAX_PREFLOW_MS|def __post_init__|elapsed/.test(t) ? STORY[PRE] : WELD_CELL[PRE], max = t.match(/MAX_PREFLOW_MS = (\d+)/)?.[1], full = max && +max < 60000 ? good.replace(/(MAX_PREFLOW_MS = )\d+/, `$1${max}`) : good, soft = mend(full, t); return pytest({ ...F, [PRE]: { text: soft } }).bad.length ? full : soft; }, why = plain(it?.why?.t || pytest(F).bad[0]?.why || "");
  const repo = it?.repo || (pytest(F).bad.length ? "weld-module" : ["cell-api", "cell-panel"].find((r) => Object.keys(healAll(r, F)).length) || "weld-module");   // a file that can't be read: any repo
  if (repo !== "weld-module" && Object.keys(healAll(repo, F)).length) return work(c, [look("Read the output of the test", "Reading the output of the test", null, 700), edit((G) => healAll(repo, G)), test(repo, "npm test"), say((j) => (j.failed ? "One test still fails." : "Fixed. All tests pass again."))]);
  return work(c, [look("Read the output of the test", "Reading the output of the test", null, 700), edit((G) => ({ ...healAll("weld-module", G), [PRE]: fixed() })), [async (j) => { if (!term) return test("weld-module", "pytest -q")[0](j); j.failed = !(await A.run("pytest -q", { repo: "weld-module", pid: c.project })).ok; }, 200], say((j) => (j.failed ? "One test still fails." : `Fixed. All tests pass again.${/gas_valve/.test(why) ? "\n\nThe line that opens the gas valve is back." : ""}`))]);
}

// ---------- by name, for Things to try and the tests
const inWeld = () => { if (S.projectId !== "weld-cell") A.openProject("weld-cell"); };
export async function storyPreflow(words = "Let the operator set a gas pre-flow time, 0 to 5 seconds, default 0.5.") {
  inWeld(); const run = S.chats.find((c) => jobs.get(c.id)?.st?.id === "preflow" && c.status === "run"); if (run) { A.openChat(run.id); return new Promise((ok) => { const t = setInterval(() => run.status !== "run" && (clearInterval(t), ok()), 20); }); }
  let c = chat.value; if (c.items.length || c.parent) c = A.newChat(); if (S.page !== "code") A.go("chat"); return begin(c, story("preflow"), words);
}
export async function vibe(id, words) { inWeld(); if (S.page !== "code") A.go("chat"); return begin(chat.value, story(id), words || { handle: "Make the handles bigger, for gloves", dark: "Make the panel dark", light: "Make the panel light", text: "Make the text on the panel bigger", save: "Add a save button", warn: "Warn the operator below 0.2 seconds" }[id]); }
export const VIBES = Object.fromEntries(STORIES.filter((s) => s.page).map((s) => [s.id, s]));

// ---------- the start of the demo: "Fix login on tablet" is at work. It goes on when he looks at it, or by itself after some minutes
// the runs that stand in the sample chats give the numbers of the test files as they are
function runs() { for (const c of S.chats) for (const i of c.items) if (i.k === "term" && i.by === "kural" && i.state === "ok" && S.files[c.project]) { const n = A.testsOf(i.repo, S.files[c.project]).total; if (!n) continue; if (/^pytest/.test(i.cmd)) i.out = [".".repeat(n) + "   [100%]", `${n} passed in 0.36s`]; else if (i.out.at(-1) !== `${n} passed`) i.out = [`${n} passed`]; } }
function first() {
  const now0 = S.epoch; setTimeout(() => now0 === S.epoch && runs(), 900);
  jobs.clear(); MORE.clear(); const e = S.epoch, c = S.chats.find((x) => x.id === "tablet"); if (!c || c.status !== "run") return; const st = story("login"); c.t0 = Date.now(); c.spent = 0; let begun = Date.now(), old = false;
  const wait = async () => { while (e === S.epoch) { await new Promise((r) => setTimeout(r, 200)); if (c.status !== "run") return; old = Date.now() - begun > 150000; if (old || (S.chatId === c.id && inSight(c))) return; } };
  work(c, [[async () => { await wait(); }, 1800], ...body(st)], { t: "", st, first: c.items.find((i) => i.k === "step") });
}
watch(() => S.epoch, first); setTimeout(first, 0);          // when all files are loaded
// the right side of the Chat form belongs to the chat
watch(() => S.chatId, (n, o) => { const a = S.chats.find((c) => c.id === o), b = S.chats.find((c) => c.id === n); if (a && !S.narrow) a.side = S.right; if (S.page !== "code") { S.right = (!S.narrow && b?.side) || null; S.wide = false; } }, { flush: "sync" });
// the window gets small: the talk stays in sight, and the right side comes back when there is room again
let wide = null; watch(() => S.narrow, (v) => { if (v) { wide = S.right && { id: S.chatId, r: S.right }; if (S.page !== "code") { S.right = null; S.wide = false; S.pv.from = ""; } } else { if (wide?.id === S.chatId && !S.right && S.page !== "code") S.right = wide.r; wide = null; } }, { flush: "sync" });
watch(() => (S.page === "chat" || S.page === "code" ? S.chatId + S.stage + S.hid : ""), () => { const c = chat.value; if (c && inSight(c)) c.seen = true; });
export { project, files, code };
