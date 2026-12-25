// What stands on the Board: every chat that needs him, works, waits for review or was committed today. Only reading, no state of its own except the filter. Owner: agents
// A card: { id, c, col: "ask"|"run"|"review"|"done", title, slashes: ["run"|"ask"|...], text, tone: ""|"bad", more: a second grey line, acts: [[label, run]], split, stop, open() }
import { computed, reactive, ref } from "vue"; import { S, didOf, repoOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { checkOf } from "../../core/checks.js"; import { needsHim, conflict } from "../../core/agents.js"; import { fault } from "../../core/faults.js";
export const pick = ref("all");
const plain = (t) => String(t || "").replace(/`/g, ""), n = (x, w) => `${x} ${w}${x === 1 ? "" : "s"}`, list = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0] || ""), first = (t) => t.replace(/^./, (x) => x.toUpperCase());
export const filter = computed(() => (S.projects.some((p) => p.id === pick.value) ? pick.value : "all"));

// a chat opens in the form he came from
const form = () => S.projects.find((p) => p.id === S.projectId)?.lastPage || "chat";
export const openChat = (c) => { const f = form(); A.openChat(c.id, f); };
export const openReview = (c) => { openChat(c); A.review(c.id); };

const passed = (c, repos) => { const l = repos.map((r) => [r, checkOf(r, c.project)]), sum = l.reduce((a, [, x]) => a + (x.state === "ok" ? x.n : 0), 0); return { ok: sum ? `${sum} tests passed` : "", none: l.filter(([, x]) => x.state === "none").map(([r]) => r), bad: l.filter(([, x]) => x.state === "err").map(([r, x]) => `${r}: ${x.text}`) }; };
const beside = (c, repo) => S.chats.some((x) => x !== c && x.project === c.project && /working|join/.test(x.split?.state) && x.split.parts.some((p) => p.repo === repo && p.files.length));   // a split writes there now, and tests everything at its end
// what he would review: "7 files, 3 repos, 41 passed", and what is not checked
function work(c) {
  const f = didOf(c), repos = [...new Set(f.map(repoOf))], s = passed(c, repos), ck = s.none.length;
  return { text: [n(f.length, "file"), repos.length > 1 ? n(repos.length, "repo") : repos[0], s.ok].filter(Boolean).join(", "), more: ck ? (s.none.every((r) => beside(c, r)) ? "Its tests run again after the agents" : s.none.length === repos.length ? "Not checked" : `${list(s.none)} not checked`) : "", bad: s.bad.join(", ") };
}
const step = (c) => { const i = c.items.findLast((x) => /^(step|term|files)$/.test(x.k)); return plain(i ? (i.k === "term" ? "Running " + i.cmd : i.k === "files" ? "Changing " + (i.f.at(-1)?.[0].split("/").pop() || "files") : i.now || i.t) : first(c.sub || "Working")); };
const robot = (c) => c.items.findLast((i) => i.k === "robot" && /ready|old|silent|sent/.test(i.state));
const base = (c) => ({ id: c.id, c, title: c.title, slashes: [], text: "", tone: "", more: "", acts: [], open: () => openChat(c) });

function card(c) {
  const it = c.split, b = base(c), done = it?.parts.filter((p) => p.state === "done").length, all = it?.parts.length, r = robot(c), q = A.openAsk(c), prs = c.items.findLast((i) => i.k === "prs");
  if (it && /working|join/.test(it.state)) {
    const slashes = it.parts.map((p) => ({ run: it.held ? "" : "run", ask: "ask", fail: "bad", dead: "bad", done: "done" })[p.state] || (A.cut(p) ? "ask" : "")), text = it.state === "join" ? "Merging the parts" : `${done} of ${all} done`;
    return needsHim(it) ? { ...b, col: "ask", slashes, text, split: it } : { ...b, col: "run", slashes, text, stop: () => A.stopSplit(c) };
  }
  if (c.cut && c.status !== "run") { const f = fault(c); if (f?.button) return { ...b, col: "ask", slashes: [c.cut === "agent" ? "bad" : "ask"], text: first(f.text.replace(/^(The .*? agent|“.*?”) /, (x) => (c.parent ? x : ""))), acts: [[f.button, () => f.run?.()]] }; }
  if (conflict(c)) return { ...b, col: "ask", slashes: ["ask"], text: A.resultLine(c), acts: [["Review", () => openReview(c)]], open: () => openReview(c) };
  if (it?.state === "plan") return { ...b, col: "ask", slashes: ["ask"], text: `The plan is ready: ${n(all, "part")}, ${n(it.agents, "agent")}.`, acts: [["Start", () => A.startSplit(c)], ["Open", b.open]] };
  if (it?.state === "later") return { ...b, col: "run", slashes: [""], text: `Starts at ${S.resets}` };
  if (r?.state === "sent") return { ...b, col: "run", slashes: ["run"], text: `Sent to ${r.device}, waits for an answer` };
  if (r) return { ...b, col: "ask", slashes: ["ask"], text: r.state === "silent" ? `No answer from ${r.device}. Look at the cell.` : `Command ready for ${r.device}`, acts: [["Open", b.open]] };
  if (c.status === "run") return { ...b, col: "run", slashes: [A.blocked(c) ? "" : "run"], text: A.blocked(c) ? "Waits" : step(c), stop: () => A.stopJob(c) };
  const bad = A.prTrouble?.(c); if (bad) return { ...b, col: "ask", slashes: ["bad"], text: bad.t, acts: bad.buttons };
  if (c.status === "ask" || q) { const short = q?.buttons?.length && !q.qs && q.buttons.length < 4; return { ...b, col: "ask", slashes: ["ask"], text: q ? q.t : first(c.sub || "Needs you"), key: q?.same || "", acts: short ? q.buttons.map(([t, k]) => [t, () => A.answer(k, c, q)]) : [["Answer", () => { b.open(); S.line.focus = Math.random(); }]] }; }
  if (it?.state === "stop") return { ...b, col: "review", text: `Stopped, ${done} of ${all} done`, acts: [["Continue", () => A.goOnSplit(c)]] };
  const w = didOf(c).length ? work(c) : null, stopped = c.items.some((i) => i.k === "stop" && !i.over);
  if (c.closed && c.closedAt === c.items.length) return { ...b, col: "done", text: c.closed };
  if (stopped) return { ...b, col: "review", text: w ? "Stopped, " + w.text : "Stopped", more: w?.more, acts: [["Continue", () => A.goOn(c)]] };
  if (w) return { ...b, col: "review", slashes: c.seen ? [] : ["new"], text: w.text, more: w.more, tone: w.bad, open: () => openReview(c) };
  if (c.status === "done" && !prs && c.sub !== "committed" && !c.seen) return { ...b, col: "review", slashes: ["new"], text: "New answer" };
  if (prs || c.sub === "committed") return { ...b, col: "done", text: prs ? first(prText(prs.list)) : "Committed" };
  return null;
}
function prText(l) { const prs = l.filter((x) => x.n).length, of = (s) => l.filter((x) => x.state === s).length; return (prs ? `${n(prs, "pull request")}, ` : "") + (of("busy") ? "sending" : of("running") ? (prs > 1 ? "pipelines running" : "pipeline running") : of("review") || of("passed") ? "waiting for review" : of("pushed") ? "pushed" : "committed, not pushed"); }

const cards = computed(() => S.chats.filter((c) => !c.parent && (filter.value === "all" || c.project === filter.value) && S.projects.some((p) => p.id === c.project)).map(card).filter(Boolean));
// the same question in several chats of a project is one card
const same = (l) => { const out = []; for (const x of l) { const o = x.key && out.find((y) => y.key === x.key && y.c.project === x.c.project); if (o) o.all.push(x); else out.push({ ...x, all: [x] }); } return out.map((x) => (x.all.length < 2 ? x : { ...x, title: `${x.all.length} agents`, names: x.all.map((y) => y.title), slashes: x.all.map(() => "ask"), text: x.key, acts: x.acts.map(([t], i) => [t, () => x.all.forEach((y) => y.acts[i][1]())]) })); };
// a card he answered stays where it is for a moment and says what he chose. So the second click of a double click never hits the next card
const held = reactive({});
export function hold(x, word) { const i = cols.value[x.col].findIndex((y) => y.id === x.id); held[x.id] = { i, ids: (x.all || [x]).map((y) => y.id), card: { ...x, acts: [], split: null, stop: null, slashes: [], text: word, more: "", tone: "", held: true } }; A.sleep(1400).then(() => delete held[x.id]); }
export const cols = computed(() => {
  const off = new Set(Object.values(held).flatMap((h) => h.ids)), of = (k) => cards.value.filter((x) => x.col === k && !off.has(x.id)), out = { ask: same(of("ask")), run: of("run"), review: of("review"), done: of("done").slice(0, 8) };
  for (const h of Object.values(held).sort((a, b) => a.i - b.i)) out[h.card.col].splice(Math.max(0, h.i), 0, h.card); return out;
});
export const busy = computed(() => cols.value.run.some((x) => x.stop) || cols.value.ask.some((x) => x.split));
export const count = (id) => S.chats.filter((c) => !c.parent && (id === "all" || c.project === id)).map(card).filter(Boolean).length;
