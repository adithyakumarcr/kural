// What stands on the Board: every chat that needs him, works, waits for review or was committed today. Nothing here is kept
// except the filter; what he put in Done himself is `closed` of the chat. A card: {id, c, col: "ask" | "run" | "review" | "done", title, slashes, text, more, acts: [[label, run]], stop, open()}
import { computed, reactive, ref, watch } from "vue"; import { S, group, stateOf, planOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { plural } from "./state.js";
export const pick = ref("all"), filter = computed(() => (S.projects.some((p) => p.id === pick.value) ? pick.value : "all"));
const first = (t) => String(t || "").replace(/^./, (x) => x.toUpperCase()), list = computed(() => Object.values(S.chats).filter((c) => !c.parent && S.projects.some((p) => p.id === c.project)).sort((a, b) => b.at - a.at));

// a chat opens in the form he came from
const form = () => (S.projects.find((p) => p.id === S.projectId)?.lastPage === "code" ? "code" : "chat"), openChat = (c) => A.openChat(c.id, form());
// the question itself is in the chat, so the chats that ask are read
export const watchAsks = () => watch(() => list.value.filter((c) => c.status === "ask" && !S.open[c.id]).map((c) => c.id), (l) => { for (const id of l) A.load(id); }, { immediate: true });
const askOf = (c) => S.open[c.id]?.items.findLast((i) => i.k === "ask" && !i.done && !i.off);

const base = (c, more) => ({ id: c.id, c, title: c.title, slashes: [], text: "", more: "", key: "", acts: [], stop: null, open: () => openChat(c), ...more });
function card(c) {
  const files = c.did ? plural(c.did, "file") + (c.repos > 1 ? `, ${plural(c.repos, "repo")}` : "") : "", review = () => A.review(c.id), on = ["Continue", () => A.goOn(c)];
  if (c.status === "ask") {
    const q = askOf(c), own = q?.qs && !(q.qs.length === 1 && !q.qs[0].many), short = q && !q.code && q.what !== "robot" && !own && q.buttons?.length && q.buttons.length < 5;   // lines or a long command he should read first: only in the chat
    return base(c, { col: "ask", slashes: ["ask"], text: q ? (q.agent ? `${q.agent.t}: ` : "") + (q.qs?.length === 1 ? q.qs[0].q : q.t) : first(c.sub || "Needs you"), more: q?.s || "", key: short ? JSON.stringify([q.t, q.s, q.buttons]) : "", acts: short ? q.buttons.map(([t, k]) => [t, () => A.answer(c, q.id, k)]) : [["Answer", () => { openChat(c); S.focusBox++; }]] });
  }
  const behind = c.behind;
  if (c.status === "run") return base(c, { col: "run", slashes: ["run"], text: first(c.sub || "Working"), stop: () => A.stop(c) });
  if (behind) return base(c, { col: "run", slashes: ["run"], text: behind === 1 ? "1 command runs" : `${behind} commands run`, stop: () => A.stop(c) });
  if (c.cut && c.sub === "Waits") return base(c, { col: "run", slashes: [""], text: "Waits" });
  if (stateOf(c) === "bad" && c.cut) return base(c, { col: "ask", slashes: ["bad"], text: first(c.sub || "Stopped by itself"), more: files && `${files} changed`, acts: [on] });
  if (stateOf(c) === "bad" && / is not (sent|committed)$/.test(c.sub)) return base(c, { col: "ask", slashes: ["bad"], text: c.sub, acts: [["Open", () => openChat(c)]] });
  if (planOf(c)) return base(c, { col: "ask", slashes: ["ask"], text: c.sub, more: files && `${files} changed`, acts: [["Open", () => openChat(c)]] });
  // he put it in Done. back: there is a place in To review where it can go again
  if (c.closed) { const was = card({ ...c, closed: false }); return base(c, { col: "done", text: was?.text || first(c.sub), back: was?.col === "review", ...(files ? { open: review } : {}) }); }
  if (c.cut) return base(c, { col: "review", text: files ? `Stopped, ${files}` : "Stopped", acts: [on], ...(files ? { open: review } : {}) });
  if (files) return base(c, { col: "review", slashes: c.seen ? [] : ["new"], text: files, open: review });
  if (!c.seen && c.sign === "done") return base(c, { col: "review", slashes: ["new"], text: "New answer" });
  if (/^(pushed|waits for review|committed, not pushed)$/.test(c.sub) && group(c.at) === "today") return base(c, { col: "done", text: first(c.sub) });
  return null;
}
const all = computed(() => list.value.map(card).filter(Boolean)), cards = computed(() => all.value.filter((x) => filter.value === "all" || x.c.project === filter.value));
export const needs = computed(() => same(all.value.filter((x) => x.col === "ask")).length);   // the number at "Board": the cards of "Needs you"
export const count = (id) => all.value.filter((x) => id === "all" || x.c.project === id).length;
// the same question in several chats of a project is one card, and one answer
const same = (l) => { const out = []; for (const x of l) { const o = x.key && out.find((y) => y.key === x.key && y.c.project === x.c.project); if (o) o.all.push(x); else out.push({ ...x, all: [x] }); } return out.map((x) => (x.all.length < 2 ? x : { ...x, title: `${x.all.length} chats`, names: x.all.map((y) => y.title), slashes: x.all.map(() => "ask"), acts: x.acts.map(([t], i) => [t, () => x.all.forEach((y) => y.acts[i][1]())]) })); };
// a card he answered stays where it is for a moment and says what he chose. So the second click of a double click never hits the next card
const held = reactive({});
export function hold(x, word) { const i = cols.value[x.col].findIndex((y) => y.id === x.id); held[x.id] = { i, ids: (x.all || [x]).map((y) => y.id), card: { ...x, acts: [], stop: null, slashes: [], text: word, more: "", held: true } }; setTimeout(() => delete held[x.id], 1400); }
export const cols = computed(() => {
  const off = new Set(Object.values(held).flatMap((h) => h.ids)), of = (k) => cards.value.filter((x) => x.col === k && !off.has(x.id)), out = { ask: same(of("ask")), run: of("run"), review: of("review"), done: of("done").filter((x, i) => i < 8 || x.back) };
  for (const h of Object.values(held).sort((a, b) => a.i - b.i)) out[h.card.col].splice(Math.max(0, h.i), 0, h.card); return out;
});
export const close = (c, closed = true) => A.setChat(c.id, { closed });
export const busy = computed(() => cols.value.run.some((x) => x.stop)), stopAll = () => cols.value.run.forEach((x) => x.stop?.());
