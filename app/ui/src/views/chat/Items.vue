<script setup>
// What was said and done in a chat. Results first, details behind one line. The scrolling is in Stream.vue.
// The items are the protocol's (app/protocol/chat.mjs).
import { h, computed, reactive, ref, watch, onUnmounted, nextTick, provide } from "vue"; import { S, base, repoOf, repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js";
import { time, many, also, resets, plainly } from "../../core/words.js"; import { passed } from "./result.js"; import { span } from "./span.js"; import { keeps } from "./kept.js"; import { editOf, lastEdit, putEdit } from "../../core/places.js"; import { AIS, aiOf, answers, groups } from "../../core/ais.js";
import { colorOf } from "../../core/roles.js"; import Rich from "./Rich.vue"; import Robot from "./Robot.vue"; import Questions from "./Questions.vue"; import Term from "./Term.vue"; import Steps from "./Steps.vue"; import Chip from "../../core/Chip.vue"; import Mentions from "../../core/Mentions.vue"; import { mentionBox } from "../../core/mentionBox.js"; import AtList from "../../core/AtList.vue"; import ShortcutCard from "../../core/ShortcutCard.vue"; import SlashList from "../../core/SlashList.vue"; import { took, withTyped, places, plain } from "../../core/shortcuts.js"; import Prs from "../changes/Prs.vue"; import Helper from "./Helper.vue"; import PageWork from "./PageWork.vue"; import { see as seePage, pageOf, pageHere } from "../../core/browse.js"; import Agents from "./Agents.vue"; import Group from "./Group.vue"; import { inOrder, talking } from "./group.js"; import Back from "./Back.vue"; import RuleAsk from "./RuleAsk.vue"; import Menu from "../../kit/Menu.vue"; import { toRules } from "../../core/rules.js";
const p = defineProps({ c: Object, slim: Boolean, start: Function /* the block he was at when he left this chat */ }), open = reactive({}), run = computed(() => p.c.status !== "idle"), asked = computed(() => p.c.status === "ask");
provide("chat", computed(() => p.c));   // pictures in the words and in the steps are asked for in this chat's name
const WORK = (i) => i.k === "think" || i.k === "step" || i.k === "files" || (i.k === "term" && (i.state === "ok" || i.state === "run"));
const queued = computed(() => p.c.items.filter((i) => i.k === "me" && i.wait)), card = computed(() => p.c.status === "ask" && p.c.items.some((i) => i.k === "ask" && !i.qs && !i.done && !i.off));      // card: a question that only its buttons answer. What he writes meanwhile waits behind it
// What he wrote goes out by itself as soon as this is over: its AI is missing or signed out, there is no internet, or the 5 hours are used up (not the week's: then Kural asks)
const alone = computed(() => { const f = p.c.sub === "Waits" && S.faults.find((f) => (f.ai || "claude") === aiOf(p.c.model) && (/^(claude|login|codex|(codex-)?offline)$/.test(f.id) || f.self)); return !f ? "" : f.self ? `at ${resets(f.until).slice(-5)}` : /offline$/.test(f.id) ? "when the internet is back" : `when ${AIS[aiOf(p.c.model)].name} is ready`; });
// steps, commands and changed files of one stretch are one line "Worked ...", the files it changed stand after the answer
function build(L, newest) {
  L = inOrder(L);
  const out = []; let g = null, from = 0, own = null, after = false /* the agents: their time stands in their card */;
  let at = 0, part = [];   // a card carries how long the answer had worked (without waiting): the stretches of one answer are the differences
  const close = () => { if (g?.fl.length) out.push({ k: "did", key: "d" + g.key, g }); g = null; };
  let said = [], end = "";   // the parts of one answer: under its end stand Copy and Fork. end: its last step, for an answer without words
  const rules = () => { const l = [...new Set(L.flatMap((i) => i.rules || []))]; return Object.assign(l, { n: Math.max(l.length, ...L.map((i) => i.rulesN || 0)) }); };      // which rules this answer got
  const acts = () => { if (said.length) out.push({ k: "acts", key: "a" + said.at(-1).id, id: said.at(-1).id, said, rules: rules() }); else if (end) out.push({ k: "acts", key: "a" + end, id: end, said: [], rules: rules() }); said = []; end = ""; };
  for (const i of L) {
    if (i.k === "ask" && i.agent && (i.done || i.off)) continue;      // it stands in the agent's own chat. Here only what waits for him
    if (i.k === "ask" && i.spent != null) { part.forEach((x) => (x.s1 = i.spent)); part = []; at = i.spent; }
    if (i.k === "stop" && i.spent != null) { part.forEach((x) => (x.s1 = i.spent)); part = []; at = 0; }   // stopped: this part keeps its time, "Continue" counts from 0
    if (i.k === "ask" && i.off && !i.done) continue; if (i.k === "rule" && i.done === "no") continue;
    if ((i.k === "me" && !i.joined) || (i.k === "plan" && i.state === "built")) { own = i; at = 0; part = []; after = false; }   // the item an answer belongs to: the host keeps its seconds there
    if (WORK(i)) { if (!g) { out.push((g = { k: "work", key: "w" + i.id, l: [], fl: [], from, own, s0: at, after })); part.push(g); } g.l.push(i); g.to = i.at; end = i.id; if (i.k === "files" && i.f.length) g.fl.push(i); }
    else if (i.k === "ans" || i.k === "line" || (i.k === "me" && i.joined)) { out.push({ k: i.k, key: i.id, it: i }); if (g && i.k === "ans") g.to = i.at; }
    else { if (i.k === "me") from = i.at; close(); out.push({ k: i.k, key: i.id, it: i }); if (i.k === "agents" || i.k === "group") { from = i.at + (i.ms || 0); after = true; } }
    if (i.k === "ans" || (i.k === "plan" && i.text)) said.push(i);
  }
  if (!newest) { close(); acts(); return tidy(out); }
  const last = L.at(-1), tail = L.findLast((i) => !(i.k === "ask" && i.agent));
  if (run.value && !asked.value && !(last?.k === "ans" && last.live) && last?.k !== "prs" && !(last?.k === "ai" && !last.ms) && !(tail?.k === "agents" && tail.state === "run") && !(tail?.k === "group" && !tail.work && /^(run|pause)$/.test(tail.state))) { if (g) { g.live = true; out.splice(out.indexOf(g), 1); out.push(g); g = null; } else if (!talking(p.c)) /* who speaks stands there */ out.push({ k: "work", key: "live", l: [], fl: [], live: true, own }); }
  else { if (g && run.value && !asked.value && last?.k !== "prs") { g.live = true; g = null; } close(); }
  if (!run.value) acts();
  return tidy(out);
}
// tried again and stopped again (no internet): only the last "Stopped" stands there
const tidy = (l) => l.filter(counts).filter((b, i, a) => !(b.k === "stop" && b.it.over && a[i + 1]?.k === "stop"));
const counts = (b) => b.k !== "work" || b.live || b.l.some((i) => i.k !== "files");
// One message with its answer is a turn, and only the turn in which something changed is put together again: a long chat has hundreds
const turns = computed((was) => {
  const l = [[]]; for (const i of p.c.items) { const me = i.k === "me"; if (me && i.wait) continue; if (me && !i.joined && l.at(-1).length) l.push([]); l.at(-1).push(i); }
  const old = new Map((was || []).map((t) => [t.l[0], t])); return l.map((L, n) => { const newest = n === l.length - 1, t = old.get(L[0]); return t && t.newest === newest && t.l.length === L.length && t.l.every((x, i) => x === L[i]) ? t : { l: L, newest, blocks: computed(() => build(L, newest)) }; });
});
// Many agents that ask stand in a line: the one that asked first, and how many come after it. Thirty cards under each other hide what is to be answered
const queue = (l) => { const asks = l.filter((b) => b.k === "ask" && b.it.agent && !b.it.done); if (asks.length < 3) return l; const rest = new Set(asks.slice(1)), i = l.indexOf(asks[1]), out = l.filter((b) => !rest.has(b)); out.splice(i, 0, { k: "after", key: "after", n: rest.size }); return out; };
const blocks = computed(() => {
  const out = turns.value.flatMap((t) => t.blocks.value), me = out.findLastIndex((b) => b.k === "me" && !b.it.joined), did = out.findLastIndex((b) => b.k === "did");
  out.forEach((b, i) => { if (b.k === "did") b.past = i < did; /* only the newest line shows its buttons, the others when he points at them */ else if (b.k === "agents" || b.k === "group") b.past = i < me; }); return queue(out);
});
// only a part of a long chat is drawn (span.js). What waits for him and what he has open is always there
const part = span(() => blocks.value.length), index = (key) => blocks.value.findIndex((b) => b.key === key);
const needs = (b) => (b.k === "ask" && !b.it.done) || b.key === edit.value || (back.value && (b.key === back.value.id || b.key === "a" + back.value.id)) || b.key in warn;
const shown = computed(() => { const a = part.from(), z = part.to(); if (part.whole()) return blocks.value; return blocks.value.filter((b, i) => (i >= a && i < z) || needs(b)); });
const begin = () => { const i = index(p.start?.()); if (i < 0) part.tail(); else part.at(i); };
// a command that runs on after its answer: a row that stays until it ends, with the time and a way to stop it
const behind = computed(() => (p.c.status === "run" ? [] : p.c.items.filter((i) => i.k === "term" && i.state === "run" && (p.c.status !== "ask" || i.bg)))), clock = ref(Date.now()); let c2 = 0;
watch(() => behind.value.length, (n) => { clearInterval(c2); if (n) { clock.value = Date.now(); c2 = setInterval(() => (clock.value = Date.now()), 1000); } }, { immediate: true }); onUnmounted(() => clearInterval(c2));
const since = (i) => { const s = Math.max(0, Math.round((clock.value - i.at) / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`; };
// the live line: what Kural does now, with the seconds
const beat = ref(0); let t = 0; watch(run, (v) => { clearInterval(t); if (v) t = setInterval(() => beat.value++, 500); }, { immediate: true }); onUnmounted(() => clearInterval(t));
const doing = (g) => {
  if (p.c.writing) return p.c.writing; if (p.c.items.at(-1)?.live) return "Writing the answer";
  const i = g.l.findLast((x) => x.k !== "think"), sub = p.c.sub || "Working";
  if (i?.k === "term" && i.state === "run") return `Running ${i.cmd} in ${repoName(i.repo)}`.replace(/`/g, "");
  // nothing runs: what it does (thinking), or that Kural waits for it, and what it did last. Never the name of a thing that is over.
  if (sub === "Thinking") return sub; const done = i?.k === "step" ? i.t : i?.k === "term" ? `Ran ${i.cmd}` : "";
  if (sub.startsWith("Waiting for ")) return (done ? `${sub}. Last: ${done[0].toLowerCase()}${done.slice(1)}` : sub).replace(/`/g, "");
  return (!i ? sub : i.k === "step" ? i.now || i.t : i.k === "files" && i.f.length ? `Changing ${base(i.f.at(-1)[0])}` : sub).replace(/`/g, "");
};
// a command that wants something typed: said, or it looks as if it hung
const asksIt = (g) => { const i = g.l.findLast((x) => x.k === "term"); return i?.state === "run" ? i.why || "" : ""; };
// the newest it thought, under the live line: the last six lines of it (the box cuts at the top)
const thought = computed(() => { const b = blocks.value.findLast((x) => x.k === "work"); return b?.live && !p.c.items.at(-1)?.live ? (b.l.findLast((x) => x.k === "think")?.t || "").slice(-900).replace(/\*\*|^#+ /gm, "").replace(/\n\s*\n/g, "\n").trim() : ""; }), thinks = computed(() => !!thought.value);
const secs = computed(() => (beat.value, p.c.t0 && !asked.value ? Math.max(0, Math.round(((p.c.spent || 0) + Date.now() - p.c.t0) / 1000)) : 0));
// what changes many times a second reads its words itself: then only that is drawn again, not the whole chat
const Ans = (q) => h(Rich, { t: q.it.t, live: !!q.it.live }), Doing = (q) => h("span", doing(q.b)), Secs = () => (secs.value ? h("span", { class: "num", "aria-hidden": "true" }, time(secs.value)) : null), Thought = () => h("div", thought.value), Tail = () => h("div", p.c.tail), writes = computed(() => !!p.c.tail); Ans.props = ["it"]; Doing.props = ["b"];
// a role answers: its sign and name stand over the first answer to each message
const voices = computed(() => { const m = new Map(); let now = null; for (const b of blocks.value) if (b.k === "me") now = null; else if (b.k === "ans") { const a = b.it.as; if (a && a.name !== now) m.set(b.key, a); now = a?.name || ""; } return m; });
const lastOf = computed(() => { const m = new Map(); for (const b of blocks.value) if (b.k === "work") m.set(b.own, b); return m; });
function sum(g) {
  const end = g.after ? undefined : g.s1 ?? (lastOf.value.get(g.own) === g ? g.own?.spent : undefined);   // the last stretch ends with the answer's whole time
  const s = Math.max(1, Math.round((end != null ? end - g.s0 : g.from && g.to ? g.to - g.from : 1000 * g.l.length) / 1000));
  const r = new Set(g.l.flatMap((i) => (i.k === "step" ? i.f || [] : []))).size, ok = g.l.reduce((a, i) => a + (i.k === "term" ? passed(i.out) : 0), 0);
  return [`Worked ${time(s)}`, r && `${many(r, "file")} read`, ok && `${ok} tests passed`].filter(Boolean).join(", ");
}
// "7 files changed": undo asks when somebody changed a file since
function did(g) {
  const live = g.fl.filter((i) => !i.undone && !i.none), all = new Map(); for (const i of live.length ? live : g.fl) for (const [f, a, r] of i.f) { const x = all.get(f) || [0, 0]; all.set(f, [x[0] + a, x[1] + r]); }
  const sent = [...all.keys()].filter((f) => live.some((i) => i.done?.[f]) && !live.some((i) => i.f.some((x) => x[0] === f) && !i.done?.[f])).length;
  return { n: all.size, sent: !sent ? "" : sent === all.size ? ", committed" : `, ${sent} committed`, add: [...all.values()].reduce((s, x) => s + x[0], 0), rem: [...all.values()].reduce((s, x) => s + x[1], 0), undone: !live.length && g.fl.some((i) => i.undone), part: g.fl.some((i) => i.part), none: !live.length, can: live.some((i) => i.can !== false), paths: [...all.keys()] };
}
const warn = reactive({});
// the question under an answer goes when its files were undone, brought back or committed from somewhere else: it would ask about what is over
watch(() => Object.keys(warn).map((k) => { const g = blocks.value.find((b) => b.key === k)?.g; return [k, g ? JSON.stringify(g.fl.map((i) => [i.f, i.undone, i.part, i.done])) : ""]; }), (l, old) => { const was = new Map(old); for (const [k, v] of l) if (was.has(k) && was.get(k) !== v) delete warn[k]; });
const which = (g) => ({ item: g.fl.map((i) => i.id).join(" ") });   // the answers under this line
const going = reactive({}), now = async (b, t, f) => { going[b.key] = t; try { return await f(); } finally { delete going[b.key]; } };      // hundreds of files take a moment: the button says at once that it works
async function undo(b, force) { if (going[b.key]) return; delete warn[b.key]; const { c } = p, r = await now(b, "Undoing", () => A.undoFiles(c, { ...which(b.g), ...(force ? { force: true } : {}) })); if (r.why === "ask") warn[b.key] = r; else if (r.ok && r.left?.length && r.files.length) A.toast(A.leftOf(r), () => redo(b, false, c)); }      // some lines stay: the way back is there, as in Changes, and it is this chat's when another one stands here by then
async function redo(b, force, c = p.c) { if (going[b.key]) return; delete warn[b.key]; const r = await now(b, "Redoing", () => A.redoFiles(c, { ...which(b.g), ...(force ? { force: true } : {}) })); if (r.why === "ask") warn[b.key] = { ...r, redo: true }; }      // lines of his would go with it

// his own messages: change one, go back to it, fork. When files changed since, it asks what happens to them
const layer = ref(null), field = () => [box.value].flat()[0], names = mentionBox({ box: field, layer: () => (layer.value?.[0] || layer.value)?.$el, text: () => words.value, chips: () => picked.value });
const picked = ref([]), at = ref(null), atList = () => [at.value].flat()[0] /* a list of none while the box closes */;       // picked: the chips of the message he edits
const slash = ref(null), slList = () => [slash.value].flat()[0], slPicked = (r) => { picked.value = took(r, picked.value, S.shortcuts.list); if (r.own?.fill && places(r.own.text).length) short.value = r.own.name; };
// his shortcuts in it: those he typed count too, and one opens on a click
const all2 = computed(() => withTyped(words.value, picked.value, S.shortcuts.list)), short = ref(""), shortOf = computed(() => (short.value && all2.value.find((x) => x.k === "shortcut" && x.t === short.value)) || null), onCard = (x) => (picked.value = [...picked.value.filter((y) => !(y.k === "shortcut" && y.t === x.t)), x]), shutCard = (keys) => { short.value = ""; if (keys) field()?.focus(); }, press = (e) => { short.value = names.at(e)?.dataset.short || ""; };
const edit = ref(""), words = ref(""), box = ref(null), back = ref(null), grow = () => { const b = field(); if (b) { b.style.height = "auto"; b.style.height = b.scrollHeight + "px"; } };
const change = async (i, keys = true) => { const e = editOf(p.c.id, i.id), t = e?.t ?? i.t; edit.value = i.id; waits.value = i.wait ? { c: p.c.id, t: i.t } : null; words.value = t; picked.value = e ? [...(i.chips || []).filter((x) => !x.in), ...e.chips] : [...(i.chips || [])]; await nextTick(); const b = field(); if (keys) { b?.focus(); b?.setSelectionRange(t.length, t.length); } grow(); };
// What he has changed is kept like the words in the box: he may look into another chat, or close Kural, and go on with it. It goes when he sends or cancels
const names2 = (l) => (l || []).filter((x) => x.in), drop = (id, c = p.c) => putEdit(c.id, id, null), cancel = () => { drop(edit.value); edit.value = ""; S.focusBox++; };
watch([words, picked], () => { const i = edit.value && p.c.items.find((x) => x.id === edit.value); if (i) putEdit(p.c.id, i.id, words.value === i.t && JSON.stringify(names2(picked.value)) === JSON.stringify(names2(i.chips)) ? null : { t: words.value, chips: JSON.parse(JSON.stringify(names2(picked.value))), was: i.t, ...(i.wait ? { wait: true } : {}) }); });
/** Here again: the message he was changing is open as he left it. */
function resume() {
  const [id, e] = lastEdit(p.c.id) || []; if (!id) return; const i = p.c.items.find((x) => x.id === id); if (i && (i.wait || !e.wait)) return void change(i, false);
  drop(id); if (e.wait) tooLate(e.t, e.chips, e.was);      // (another one that is gone was cut off by him)
}
const tooLate = (w, chips, was) => { const his = w.trim() !== was.trim(); late(his ? w : "", chips); A.toast(`Kural has already read this.${his ? " Your new words are in the box." : ""}`); };
// Kural read a waiting message while he changes it: sent it can't be changed, and "Send" there would cut the chat. His new words go on in the chat box
const waits = ref(null), late = (w, chips, c = p.c) => { S.focusBox++; if (w.trim()) A.setDraft(c, [c.draft.text, w].filter((x) => x.trim()).join("\n\n"), [...c.draft.chips, ...chips]); };
watch(() => !!edit.value && waits.value?.c === p.c.id && !p.c.items.some((i) => i.id === edit.value && i.wait), (v) => {      // (the host takes it out and puts it under the answer: for a moment it isn't there at all)
  if (!v) return; const w = words.value, was = waits.value.t; drop(edit.value); edit.value = ""; waits.value = null; tooLate(w, JSON.parse(JSON.stringify(picked.value)), was);
});
async function goBack(id, text, files, force, chips) {
  const c = p.c, was = text === undefined && { ...c.draft }, mine = c.items.find((i) => i.id === id);
  const r = text === undefined ? await A.backTo(c, id, files, force) : await A.resend(c, id, text, files, force, chips);
  // "ask" twice: first whether the files of later answers go back too, then (with words) that his own lines are in the way
  if (p.c.id === c.id) back.value = r.why === "ask" ? { id, text, chips, files: r.files || [], how: files, t: files ? r.t + also(r) : "", commit: r.commit || "" } : null;
  if (text !== undefined && r.ok) drop(id, c); else if (text !== undefined && r.why !== "ask" && p.c.id === c.id && !edit.value && mine) change(mine);      // refused: he is in his words again
  if (!r.ok) return;
  // nothing he wrote is lost: the host puts the message into an empty box; into one that has words it goes above them
  if (was && (was.text || was.chips.length)) A.setDraft(c, [mine.t, was.text].filter(Boolean).join("\n\n"), [...(mine.chips || []).filter((x) => x.k !== "open"), ...was.chips]);
  S.focusBox++;
}
// Fork under an answer (and at his message): the second chat starts here. Files changed since: the same question as Go back to here
async function fork(id, files, force) {
  const c = p.c, r = await A.fork(c, id, files, force); if (p.c.id === c.id)
  back.value = r.why === "ask" ? { id, fork: true, files: r.files || [], how: files, t: files ? r.t + also(r) : "", commit: "" } : null;
}
const copied = ref(""); let c3 = 0; onUnmounted(() => clearTimeout(c3));
const wordsOf = (b) => b.said.map((x) => x.t ?? x.text).filter(Boolean);
async function copy(b) { if (!(await A.copy(wordsOf(b).join("\n\n")))) return; copied.value = b.key; clearTimeout(c3); c3 = setTimeout(() => (copied.value = ""), 2000); }
function send(i) { const w = words.value.trim(), c = p.c; if (!w) return; edit.value = ""; const chips = JSON.parse(JSON.stringify(all2.value)); if (i.wait) A.queue(c, i.id, w, chips).then((r) => { if (r.ok || r.why === "read") drop(i.id, c); if (r.why === "read" && w !== i.t) late(w, chips, c); else if (!r.ok && r.why !== "read" && p.c.id === c.id && !edit.value) change(i); }); else goBack(i.id, w, undefined, undefined, chips); }
// the keys of a box he edits: the @ list first, then the names, then send and leave
function editKey(e, i) {
  if (e.isComposing || atList()?.key(e) || slList()?.key(e) || names.key(e)) return;
  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); send(i); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); }
}
// a question that opens under a message or an answer takes the keyboard; Esc takes it back
const folds = keeps(), root = ref(null), ask = () => nextTick(() => root.value?.querySelector(".bk2 button, .dw2 [role=alert] button")?.focus({ preventScroll: true }));
watch(back, (v) => v && ask()); watch(() => Object.keys(warn).length, (n, o) => n > o && ask());
const again = (how, force) => (back.value.fork ? fork(back.value.id, how, force) : goBack(back.value.id, back.value.text, how, force, back.value.chips));
// Cancel: his changed words are not lost, he is in them again
const leave = (key) => { if (key) delete warn[key]; else { const b = back.value, i = b?.text !== undefined && p.c.items.find((x) => x.id === b.id); back.value = null; if (i) return void change({ ...i, t: b.text, chips: b.chips || i.chips }); } S.focusBox++; };
watch(() => p.c.id, () => { edit.value = ""; back.value = null; for (const k in warn) delete warn[k]; folds.clear(); begin(); resume(); }); begin(); resume(); defineExpose({ part, index, stray: () => shown.value.length > part.size(), root });
// what was open in Code when he sent went along by itself: it is no chip of his
const own = (i) => (i.chips || []).filter((x) => x.k !== "open" && !x.in), seen = (i) => (i.chips || []).filter((x) => x.k === "open");
const long = (t) => t.length > 900 || t.split("\n").length > 14, all = reactive({});
const STOP = { user: "Stopped.", cut: "Stopped when Kural closed.", error: "Stopped by an error.", limit: "Stopped at the usage limit.", login: "Signed out.", model: "" };
/** The way back from a model his account doesn’t have: the usual one of the same AI answers the same message. */
const instead = computed(() => { const m = groups().find((g) => g.ai === aiOf(p.c.model))?.models[0]; return m && m.id !== answers(p.c.model) ? m : null; }), useUsual = async () => { const r = await A.setChat(p.c.id, { model: instead.value.id }); if (r.ok) await A.goOn(p.c); };
const codeOf = (it) => (typeof it.code === "string" ? [{ p: "", l: it.code.split("\n").map((l) => ["", l]) }] : it.code);
const size = (it) => codeOf(it).reduce((a, x) => a + x.l.length, 0);
const cut = (it, k) => { let left = open["c" + k] ? 1e9 : 8; return codeOf(it).map((x) => { const l = x.l.slice(0, Math.max(0, left)); left -= x.l.length; return { p: x.p, l }; }).filter((x) => x.l.length); };
// what he allowed, whole: one line with "..." until he asks for the rest
const cmd = (i) => (!i.qs && typeof i.code === "string" ? plainly(i.code.trim()) : ""), head = (t) => (t.includes("\n") ? `${t.split("\n")[0]} ...` : t);
const plan = computed(() => p.c.items.findLast((i) => i.k === "plan" && i.state === "built"));
const building = computed(() => !p.c.items.slice(p.c.items.indexOf(plan.value) + 1).some((i) => i.k === "me" && !i.joined && !i.wait));   // not while a later message is answered
</script>
<template>
  <div ref="root" class="items" :class="{ slim }">
    <template v-for="b in shown" :key="b.key">
      <div v-if="b.k === 'me'" :data-b="b.key" class="mw hidhost">
        <div v-if="own(b.it).length || seen(b.it).length || b.it.by === 'lead'" class="cs"><Chip v-for="(x, j) in own(b.it)" :key="j" :c="x" /><span v-for="x in seen(b.it)" :key="x.t" class="s3 op" :title="x.path">{{ x.t }}</span><span v-if="b.it.by === 'lead'" class="s3 op">From the leading chat</span></div>
        <form v-if="edit === b.it.id" class="me ed" @submit.prevent="send(b.it)"><div class="ta"><Mentions v-if="names.list.value.length || all2.length" ref="layer" layer :t="words" :chips="all2" /><textarea ref="box" v-model="words" rows="1" aria-label="Your message" aria-autocomplete="list" @input="grow" @keydown="editKey($event, b.it)" @keyup="atList()?.look(), slList()?.look()" @click="atList()?.look(); slList()?.look(); press($event)" @blur="atList()?.blur(); slList()?.blur()" @beforeinput="names.input" @selectionchange="names.select" @pointerdown="names.pointerdown" @scroll="names.scroll" @mousemove="names.hover" /></div><AtList ref="at" :c="c" :text="words" :chips="picked" :box="field" :names="names" @chips="(l) => (picked = l)" /><SlashList ref="slash" :c="c" :text="words" :box="field" @picked="slPicked" /><ShortcutCard v-if="shortOf" :key="shortOf.t" :chip="shortOf" @change="onCard" @close="shutCard" /><div class="flex"><span class="sp" /><button type="button" class="btn q" @click="cancel">Cancel</button><button class="btn" :disabled="!words.trim()">Send</button></div></form>
        <template v-else><div v-if="b.it.t" class="me" :class="{ cut: long(b.it.t) && !all[b.it.id] }"><Mentions :t="b.it.t" :chips="b.it.chips" /></div><button v-if="b.it.t && long(b.it.t)" class="btn q sm" :aria-expanded="!!all[b.it.id]" @click="all[b.it.id] = !all[b.it.id]">{{ all[b.it.id] ? "Show less" : "Show all" }}</button>
          <div v-if="!c.parent && back?.id !== b.it.id" class="mact hid"><template v-if="!run"><button class="btn q" @click="change(b.it)">Edit</button><button class="btn q" title="Everything after this message goes away" @click="goBack(b.it.id)">Go back to here</button></template><button v-if="!slim || !b.it.t" class="btn q" title="A second chat that starts here" @click="fork(b.it.id)">Fork</button><Menu v-if="b.it.t" :name="'me' + b.key" title="More for this message" right :width="280" cls="ib" :items="[...(slim ? [{ t: 'Fork', s: 'A second chat that starts here', run: () => fork(b.it.id) }] : []), { t: 'Save as shortcut...', s: 'A /name for these words, for other messages', run: () => (S.dialog = { name: 'shortcut', text: plain(b.it.t, b.it.chips) }) }, { t: 'Make it a rule...', s: 'It then holds in every chat of this project', run: () => (S.dialog = { name: 'rule', t: plain(b.it.t, b.it.chips).slice(0, 2000), project: c.project }) }]"><Ic n="more" /></Menu></div></template>
        <Back v-if="back?.id === b.it.id" :back="back" @go="again" @leave="leave()" />
      </div>

      <Agents v-else-if="b.k === 'agents'" :data-b="b.key" :it="b.it" :c="c" :past="!!b.past" />
      <Group v-else-if="b.k === 'group'" :data-b="b.key" :it="b.it" :c="c" :past="!!b.past" />
      <div v-else-if="b.k === 'work'" :data-b="b.key" class="work"><button class="row w" :aria-label="b.live ? 'Steps so far' : null" :aria-expanded="!!open[b.key]" :disabled="!b.l.length" @click="open[b.key] = !open[b.key]; folds.forget('steps ' + b.l[0].id)"><i v-if="b.live" class="slash run" /><template v-if="b.live"><Doing :b="b" class="ell" role="status" /><Secs /></template><span v-else class="ell">{{ sum(b) }}</span><Ic v-if="b.l.length" :n="open[b.key] ? 'chevron' : 'right'" :s="12" /></button>
        <div v-if="b.live && !open[b.key] && thinks && !writes" class="thought" aria-label="What it thinks"><Thought /></div>
        <div v-if="b.live && asksIt(b)" class="s2 wt" role="status"><Txt :t="asksIt(b)" /></div>
        <Steps v-if="open[b.key] && b.l.length" :l="b.l" /><div v-if="b.live && writes" class="thought tail" aria-label="The last lines it wrote"><Tail /></div></div>

      <div v-else-if="b.k === 'ans' && voices.has(b.key)" :data-b="b.key" class="as"><span class="asn"><Ic :n="voices.get(b.key).sign" :s="14" :style="{ color: colorOf(voices.get(b.key).color) }" />{{ voices.get(b.key).name }}</span><Ans :it="b.it" /></div>
      <Ans v-else-if="b.k === 'ans'" :data-b="b.key" :it="b.it" />

      <div v-else-if="b.k === 'acts'" :data-b="b.key" class="aw"><div class="acts"><button v-if="wordsOf(b).length" class="btn q" title="Copy this answer" @click="copy(b)">{{ copied === b.key ? "Copied" : "Copy" }}</button><button v-if="!c.parent" class="btn q" title="A second chat that starts here" @click="fork(b.id)">Fork</button><Menu v-if="b.rules?.length" class="got" :name="'got' + b.key" title="The rules this answer was given" up :width="320" :items="[{ cap: 'This answer was given' }, ...b.rules.slice(0, 10).map((t) => ({ t, run: () => toRules() })), ...(b.rules.n > 10 ? [{ cap: `and ${b.rules.n - 10} more` }] : []), '-', { t: 'Rules of this project', run: () => toRules() }]">{{ many(b.rules.n, "rule") }}</Menu></div>
        <Back v-if="back?.id === b.id" :back="back" @go="again" @leave="leave()" /></div>

      <div v-else-if="b.k === 'did'" :data-b="b.key" class="dw2"><div v-for="d in [did(b.g)]" :key="0" class="did hidhost" :class="{ gone: b.past }"><span>{{ many(d.n, "file") }} changed{{ d.undone ? (d.part ? ", undone except for lines changed since" : ", undone") : d.none ? ", nothing of it is left" : d.sent }}</span><template v-if="!d.none"><span v-if="d.add" class="good">+{{ d.add }}</span><span v-if="d.rem" class="bad">−{{ d.rem }}</span></template><span class="sp" />
          <span v-if="!run && !c.parent" class="da" :class="{ hid: b.past }"><button v-if="going[b.key]" class="btn q" disabled role="status">{{ going[b.key] }}</button><button v-else-if="d.undone" class="btn q" @click="redo(b)">Redo</button><template v-else><button v-if="d.can" class="btn q" @click="undo(b)">Undo</button><button v-else-if="d.part" class="btn q" @click="redo(b)">Redo</button><button v-if="!b.past && c.did" class="btn" @click="A.review(c.id, !$event.detail)">Review</button></template></span></div>
        <div v-if="warn[b.key]" class="asks" role="alert" @keydown.esc.stop.prevent="leave(b.key)"><div>{{ warn[b.key].t + also(warn[b.key]) }}</div><div class="do"><button class="btn" @click="warn[b.key].redo ? redo(b, true) : undo(b, true)">{{ warn[b.key].redo ? "Redo anyway" : warn[b.key].sent ? "Undo" : "Undo anyway" }}</button><button v-if="warn[b.key].sent || warn[b.key].redo" class="btn q" @click="leave(b.key)">Cancel</button><button v-else class="btn" @click="A.review(c.id); delete warn[b.key]">Look first</button></div></div></div>

      <Robot v-else-if="b.k === 'ask' && !b.it.done && b.it.what === 'robot'" :data-b="b.key" :it="b.it" :c="c" />
      <template v-else-if="b.k === 'ask' && !b.it.done"><div :data-b="b.key" class="asks"><div v-if="b.it.qs && b.it.agent" class="s2">{{ b.it.agent.t }}</div><Questions v-if="b.it.qs" :it="b.it" :c="c" />
          <template v-else><div class="t14"><button v-if="b.it.agent" class="who" title="Open this agent’s chat" @click="A.openAgent(c.id, b.it.agent.chat)">{{ b.it.agent.t }}</button><Txt :t="b.it.t" /></div><div v-if="b.it.s" class="s2"><Txt :t="b.it.s" /></div>
            <div v-if="b.it.code" class="cd" :class="{ mono: b.it.what !== 'ai' }"><template v-for="(x, n) in cut(b.it, b.it.id)" :key="n"><div v-if="x.p" class="s3">{{ base(x.p) }}</div><div v-for="([s, l], j) in x.l" :key="j" :class="s === '+' ? 'good' : s === '-' ? 'bad' : ''">{{ s === "+" ? "+ " : s === "-" ? "− " : "" }}{{ plainly(l) }}</div></template><button v-if="size(b.it) > 8" class="btn q" :aria-expanded="!!open['c' + b.it.id]" @click="open['c' + b.it.id] = !open['c' + b.it.id]">{{ open["c" + b.it.id] ? "Show less" : `Show all ${size(b.it)} lines` }}</button></div>
            <div class="do"><button v-for="x in b.it.buttons" :key="x[1]" class="btn" data-voice="no" @click="A.answer(c, b.it.id, x[1])">{{ x[0] }}</button><button v-if="b.it.page === 'type' && S.app && pageOf(b.it.agent?.chat || c.id) && !(S.right === 'preview' && pageHere()?.page === (b.it.agent?.chat || c.id))" class="btn" @click="b.it.agent ? A.openAgent(c.id, b.it.agent.chat).then(() => seePage(b.it.agent.chat)) : seePage(c.id)">Show the page</button></div></template></div></template>
      <div v-else-if="b.k === 'after'" :data-b="b.key" class="s3 sm kept">{{ many(b.n, "more agent asks", "more agents ask") }} after this one</div>
      <div v-else-if="b.k === 'ask'" :data-b="b.key" class="s3 sm kept"><Txt :t="b.it.done === 'Your own words' ? b.it.t : !b.it.qs ? `${b.it.t} You chose: ${b.it.done}` : b.it.done === 'Skip' ? (b.it.qs.length > 1 ? `You skipped the ${b.it.qs.length} questions.` : `${b.it.qs[0].q} You skipped it.`): b.it.qs.length > 1 ? `Your answers: ${b.it.done}` : `${b.it.qs[0].q} Your answer: ${b.it.done}`" /><button v-if="cmd(b.it)" class="cmd" :class="{ ell: !open[b.key], mono: b.it.what !== 'ai' }" :aria-expanded="!!open[b.key]" :title="b.it.what === 'ai' ? 'Show the whole task' : 'Show the whole command'" @click="open[b.key] = !open[b.key]">{{ open[b.key] ? cmd(b.it) : head(cmd(b.it)) }}</button></div>

      <div v-else-if="b.k === 'plan'" :data-b="b.key" class="pl" :class="{ pale: b.it.state === 'old' }"><b class="t14"><Txt :t="b.it.t" /></b><ol v-if="b.it.steps?.length" :class="{ named: b.it.steps.some((x) => repoName(x.repo)) }"><li v-for="(x, j) in b.it.steps" :key="j"><span class="s3 nr">{{ j + 1 }}</span><span class="s3 rn">{{ repoName(x.repo) }}</span><span><Txt :t="x.t" /></span></li></ol><Rich v-else-if="b.it.text" :t="b.it.text" />
        <div v-if="b.it.state === 'open'" class="flex"><button class="btn p" :disabled="run && !asked" @click="A.build(c, b.it.id)">Build it</button></div><div v-else class="s3 sm">{{ b.it.state === "built" ? (run && b.it === plan && building ? "Building" : "Built") : "Replaced by a newer plan" }}</div></div>

      <template v-else-if="b.k === 'stop'"><div v-if="b.it.over" :data-b="b.key" class="s3 sm">Stopped</div><div v-else :data-b="b.key" class="st"><span class="s2">{{ STOP[b.it.why] ?? "Stopped." }} {{ b.it.t || "" }}<template v-if="c.did && b.it.why === 'user'"> The work so far is kept.</template></span><button v-if="c.cut && !run && !(b.it.why === 'limit' && S.faults?.some((f) => f.id === 'limit'))" class="btn" @click="b.it.why === 'model' && instead ? useUsual() : A.goOn(c)">{{ b.it.why === "model" && instead ? `Use ${instead.name}` : "Continue" }}</button></div></template>
      <Helper v-else-if="b.k === 'ai'" :data-b="b.key" :it="b.it" :c="c" />
      <PageWork v-else-if="b.k === 'page'" :data-b="b.key" :it="b.it" :c="c" />
      <Term v-else-if="b.k === 'term'" :data-b="b.key" :it="b.it" :c="c" />
      <div v-else-if="b.k === 'line'" :data-b="b.key" class="s3 sm ln"><span><Txt :t="b.it.t" /></span></div>
      <RuleAsk v-else-if="b.k === 'rule'" :data-b="b.key" :it="b.it" :c="c" />
      <Prs v-else-if="b.k === 'prs'" :data-b="b.key" :it="b.it" :c="c" />
    </template>
    <div v-for="i in part.end() ? behind : []" :key="'bg' + i.id" class="bgr" role="status"><i class="slash run" /><span class="ell grow" :title="i.why ? i.why + ' ' + i.cmd : i.cmd">{{ i.why ? "Waits for something to be typed" : "Runs in the background" }}: <span class="mono">{{ i.cmd }}</span></span><span class="s3 num">{{ since(i) }}</span><button class="btn q" title="Ends this command" @click="A.stopCmd(c, i.id)">Stop</button></div>
    <div v-for="i in part.end() ? [...queued, ...(S.going[c.id] || [])] : []" :key="i.id" class="mw wq">
      <div v-if="own(i).length || seen(i).length" class="cs"><Chip v-for="(x, j) in own(i)" :key="j" :c="x" /><span v-for="x in seen(i)" :key="x.t" class="s3 op" :title="x.path">{{ x.t }}</span></div>
      <form v-if="edit === i.id" class="me ed" @submit.prevent="send(i)"><div class="ta"><Mentions v-if="names.list.value.length || all2.length" ref="layer" layer :t="words" :chips="all2" /><textarea ref="box" v-model="words" rows="1" aria-label="Your waiting message" aria-autocomplete="list" @input="grow" @keydown="editKey($event, i)" @keyup="atList()?.look(), slList()?.look()" @click="atList()?.look(); slList()?.look(); press($event)" @blur="atList()?.blur(); slList()?.blur()" @beforeinput="names.input" @selectionchange="names.select" @pointerdown="names.pointerdown" @scroll="names.scroll" @mousemove="names.hover" /></div><AtList ref="at" :c="c" :text="words" :chips="picked" :box="field" :names="names" @chips="(l) => (picked = l)" /><SlashList ref="slash" :c="c" :text="words" :box="field" @picked="slPicked" /><ShortcutCard v-if="shortOf" :key="shortOf.t" :chip="shortOf" @change="onCard" @close="shutCard" /><div class="flex"><span class="sp" /><button type="button" class="btn q" @click="cancel">Cancel</button><button class="btn" :disabled="!words.trim()">Save</button></div></form>
      <template v-else><div class="me"><Mentions :t="i.t" :chips="i.chips" /></div><div class="mact"><span>{{ !i.wait ? "Waiting" : card ? "Waits until you answer the question above with its buttons" : run ? "Waiting" : alone ? `Goes out by itself ${alone}` : "Goes out with Continue or your next message" }}</span><template v-if="i.wait"><button class="btn q" @click="change(i)">Edit</button><button class="btn q" @click="A.queue(c, i.id)">Remove</button></template></div></template></div>
  </div>
</template>
<style scoped>
.items{display:flex;flex-direction:column;gap:16px;padding-bottom:24px;font-size:14px;line-height:22px;overflow-wrap:anywhere}.sm{font-size:13px;line-height:20px}.bgr{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;min-width:0;white-space:nowrap}.pale{opacity:.45;pointer-events:none}
.mw{align-self:flex-end;max-width:85%;display:flex;flex-direction:column;align-items:flex-end;gap:4px;position:relative}.slim .mw{max-width:92%}.mw:has(.ed){width:85%}.mw.wq{margin-top:-4px}
.me{unicode-bidi:plaintext;background:var(--fill);border-radius:10px;padding:8px 12px;white-space:pre-wrap;max-width:100%}.me.cut{max-height:260px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 80%,transparent)}.wq .me{color:var(--t2);background:var(--hov)}
.ed{position:relative;width:100%;display:grid;gap:8px;padding:8px 8px 8px 12px}.ed .ta{position:relative;line-height:22px}.ed textarea{unicode-bidi:plaintext;position:relative;display:block;background:transparent;width:100%;max-height:240px;overflow:auto;line-height:22px}.ed textarea:focus-visible{outline:none}
.cs{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;align-items:center}.cs :deep(.chip.pic),.cs :deep(.pic .lb),.cs :deep(.pic img){height:auto;max-width:200px;max-height:120px;border-radius:8px}.cs :deep(.pic img){min-height:40px;border:1px solid var(--line);cursor:zoom-in}.op{font-size:12px;line-height:20px}
.mact{display:flex;align-items:center;gap:0;font-size:12px;line-height:16px;color:var(--t3);white-space:nowrap}.mact .btn,.mact :deep(.ib){height:24px;font-size:12px;color:var(--t3)}.mact :deep(.menu){font-size:13px;line-height:20px;color:var(--t1);white-space:normal}.mw.hidhost:not(.wq) .mact{position:absolute;right:0;top:100%;z-index:2}.mact>span{margin:0 12px 0 4px}.mact.hid:not(:hover){pointer-events:none}.hidhost:hover .mact.hid,.hidhost:focus-within .mact.hid{pointer-events:auto}.wq .mact{min-height:24px;max-width:100%}.wq .mact>span{white-space:normal;min-width:0;text-align:right}.wq .mact .btn{flex:none}.mw.hidhost:not(.wq)::after{content:"";position:absolute;left:0;right:0;top:100%;height:24px}
.wt{margin-top:4px}.thought{max-height:120px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;margin:8px 0 0 2px;padding-left:12px;border-left:1px solid var(--line);color:var(--t2);font-size:13px;line-height:20px;white-space:pre-wrap}.thought>div{flex:none}.tail{max-height:160px;font-family:var(--code),monospace;font-size:12px;font-variant-ligatures:none;white-space:pre;tab-size:4}
.as{display:grid;gap:4px;grid-template-columns:minmax(0,1fr)}.asn{display:flex;align-items:center;gap:6px;font-size:12px;line-height:16px;color:var(--t3)}
.acts{display:flex;gap:0;margin:-8px 0 -4px -8px}.acts .btn,.acts :deep(.btn){height:24px;font-size:12px;color:var(--t3)}.acts .btn:hover{color:var(--t1)}.aw:not(:nth-last-child(1 of .aw)) .got{opacity:0;transition:opacity .12s}.aw:hover .got,.aw:focus-within .got{opacity:1!important}
.w{width:auto;max-width:calc(100% + 16px);margin:-4px -8px;color:var(--t3);font-size:13px;line-height:20px}.w:disabled{opacity:1}.w .num{white-space:nowrap}
.dw2{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}.did{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;line-height:20px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:8px 0;min-height:45px;color:var(--t2)}.did>span:not(.ell){white-space:nowrap;flex:none}.did>.sp{flex:1 1 0!important;min-width:0}.did.gone{border:0;padding:0;min-height:28px;margin:-4px 0;color:var(--t3)}.da{display:flex;gap:8px;margin-left:auto}
.kept{display:grid;gap:4px;min-width:0}.cmd{display:block;width:100%;min-width:0;text-align:left;color:var(--t2);white-space:pre-wrap;overflow-wrap:anywhere}.cmd.ell{white-space:nowrap}
.asks{font-size:14px;line-height:22px;min-width:0}.asks>*{min-width:0}.who{font-weight:500}.who::after{content:": ";white-space:pre}.who:hover{text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}.asks::before{top:4px}.cd{line-height:20px;white-space:pre-wrap;font-variant-ligatures:none}.cd .btn{font-family:var(--ui);margin-left:-8px}
.pl{display:grid;gap:8px}.pl ol{list-style:none;padding:0;display:grid}.pl li{display:grid;grid-template-columns:20px minmax(0,1fr);gap:4px;padding:8px 0;border-top:1px solid var(--line);font-size:13px;line-height:20px}.pl li:last-child{border-bottom:1px solid var(--line)}.pl .named li{grid-template-columns:20px 112px minmax(0,1fr)}.pl ol:not(.named) .rn{display:none}.pl .nr{font-variant-numeric:tabular-nums}.slim .pl .named li{grid-template-columns:20px minmax(0,1fr)}.slim .pl .named .rn~span{grid-column:2}
.st{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ln{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.ln .btn{height:24px}
.items :deep(.mono){font-size:13px}.items :deep(:is(p,li,td,th,h2,h3,.t14,.s2,.ln) :is(span,code,button).mono){line-height:1}.items :deep(.link){display:inline}
</style>
