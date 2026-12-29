<script setup>
// The talk of one chat with its scrolling: it follows the last line only when he is at the end, else a "Latest" button.
// Ctrl F finds words in it. Of a long talk only a part is drawn (span.js): what he comes near to is added, what is far away goes.
import { ref, watch, nextTick, onMounted, onUnmounted, provide } from "vue"; import { S } from "../../core/store.js"; import { Ic } from "../../parts/index.js"; import Items from "./Items.vue"; import { FAR } from "./span.js"; import { placeOf, putPlace } from "../../core/places.js"; import Find from "./FindIn.vue"; import { talking } from "./group.js";
const p = defineProps({ c: Object, slim: Boolean, side: Boolean /* beside the code */, on: { type: Boolean, default: true } }), box = ref(null), col = ref(null), items = ref(null), far = ref(false), find = ref(false); let stick = true, low = false /* he went to the end himself: it stays there */, top = 0, tall = 0, hand = 0, still = null /* the place he came back to, for its first two seconds */, ro;
async function down(smooth) { let b = box.value; if (!b) return; if (!part().end()) { await jump(() => part().tail()); b = box.value; if (!b) return; if (smooth) b.scrollTop = b.scrollHeight - 3 * b.clientHeight; } b.scrollTo({ top: b.scrollHeight, behavior: smooth ? "smooth" : "instant" }); stick = true; low = !!smooth; far.value = false; }
// Only his own hand lets go of the end. When a row folds away and another comes, the list moves up by itself: not him.
const touch = (e) => { still = null; if ((e.type === "pointerdown" || /^(Enter| )$/.test(e.key)) && e.target?.closest?.("button")) return; /* a button (Run) doesn't scroll: what folds away after it isn't him */ hand = e.type === "pointerdown" ? Infinity : performance.now() + 600; }, lift = () => { if (hand === Infinity) hand = performance.now() + 600; }; addEventListener("pointerup", lift); onUnmounted(() => removeEventListener("pointerup", lift));
// while Kural writes a long answer, its first line stays in sight: he reads from the top, not after the last word
function follow() {
  const b = box.value; if (!b || !col.value) return; const a = !low && p.c.items.at(-1)?.k === "ans" ? [...col.value.querySelectorAll(".rich")].at(-1) : null, end = b.scrollHeight - b.clientHeight; let to = end;
  if (a) { const z = b.getBoundingClientRect().height / b.offsetHeight || 1; to = Math.min(end, b.scrollTop + (a.getBoundingClientRect().top - b.getBoundingClientRect().top) / z - 60); } b.scrollTop = Math.max(0, to); top = b.scrollTop; tall = b.scrollHeight; far.value = end - top > 48;
}
// ---------- the part that is drawn
const part = () => items.value.part, drawn = () => items.value.root.children; let mark = null;   // mark: {e: a block he sees, y: its place, t: the scroll place} while blocks come or go
/** The first child of the talk that ends below `y`. */
function childAt(y) { const l = drawn(), o = box.value.offsetTop; let a = 0, z = l.length; while (a < z) { const m = (a + z) >> 1; if (l[m].offsetTop - o + l[m].offsetHeight > y) z = m; else a = m + 1; } return l[a]; }
const keyed = (e, back) => { while (e && !e.dataset.b) e = back ? e.previousElementSibling : e.nextElementSibling; return e; };
/** Old messages that are drawn again aren't news: a screen reader doesn't read them out. */
let loud = 0; const hush = () => { col.value.setAttribute("aria-live", "off"); clearTimeout(loud); loud = setTimeout(() => col.value?.removeAttribute("aria-live"), 500); }; onUnmounted(() => clearTimeout(loud));
/** Other blocks are drawn, and what he sees stays where it is: the browser holds it, settle() does where it can't (at the very top). */
function change(f, e = childAt(box.value.scrollTop)) { hush(); const m = (mark = e && { e, y: e.offsetTop, t: box.value.scrollTop }); f(); requestAnimationFrame(() => requestAnimationFrame(() => m && mark === m && settle())); }
function settle() { const b = box.value, { e, y, t } = mark; mark = null; if (!b || !e.isConnected) return; const d = e.offsetTop - y, moved = b.scrollTop - t; if (Math.abs(moved - d) > Math.abs(moved)) b.scrollTop += d; top = b.scrollTop; tall = b.scrollHeight; }
function fill() {
  const b = box.value, s = items.value && part(), h = b?.clientHeight; if (!h || mark || !s) return; const t = b.scrollTop, gap = b.scrollHeight - t - h; if (stick && low && gap > 48) return;   // on its way to the end
  if (items.value.stray()) { const e = [childAt(t), keyed(childAt(t + h), true)].find((x) => { const i = x?.dataset.b ? items.value.index(x.dataset.b) : -1; return i >= 0 && (i < s.from() || i >= s.to()); }); if (e) return change(() => s.at(items.value.index(e.dataset.b)), e); }      // a question that waits, drawn beside a part that isn't: now its surroundings
  if (s.from() && t < 1.5 * h) return change(() => s.up()); if (!s.end() && gap < 1.5 * h) return change(() => s.down());
  // far away: it goes, unless he has marked words, is in it with the keyboard, or searches
  if (s.size() < FAR || find.value || !getSelection().isCollapsed || col.value.contains(document.activeElement)) return;
  const a = items.value.index(keyed(childAt(t - 3 * h))?.dataset.b), z = items.value.index(keyed(childAt(t + 4 * h), true)?.dataset.b); if (a >= 0) change(() => s.keep(a, z < 0 ? Infinity : z + 1));
}
/** All of it, piece by piece, so that nothing stands still: for Ctrl F, which looks after each piece. Closed, or another chat: it ends, and says so with false. */
async function whole(each) { const id = p.c.id, on = () => !!(items.value && find.value && p.c.id === id); for (let k = 120; on() && !part().whole(); ) { if (!mark) { each(); const n = Math.min(600, (k *= 1.5)) | 0; change(() => { part().up(n); part().down(n); }); } await new Promise((r) => requestAnimationFrame(r)); } await nextTick(); return on(); }
/** The search went to a place: the end lets go of him. A place at the very end: he stays there, not at the first line of the answer. */
const went = () => { still = null; stick = low = false; scrolled(); low = stick; };
function scrolled() { const b = box.value; if (!b) return; const t = b.scrollTop, gap = b.scrollHeight - t - b.clientHeight; if (gap < 48 && part().end()) { stick = true; far.value = false; if (t > top + 1 && performance.now() < hand) low = true; } else { if (t < top - 1 && (b.scrollHeight === tall || performance.now() < hand)) stick = low = false; far.value = gap > 48 || !part().end(); } top = t; tall = b.scrollHeight; const e = !stick && keyed(childAt(t)); putPlace(p.c.id, p.side, e ? { k: e.dataset.b, y: Math.round(t - e.offsetTop) } : null); fill(); }
const start = () => placeOf(p.c.id, p.side)?.k;   // Items asks for it before it draws a chat
const restore = () => { const w = placeOf(p.c.id, p.side), e = w && [...drawn()].find((x) => x.dataset.b === w.k); part().hold(); mark = still = null; if (!e) { stick = true; down(); fill(); } else { stick = false; still = { ...w, till: performance.now() + 2000 }; stay(); } };
/** Right after a start the letters come a moment later than the words and make the lines above longer or shorter: he stays at the line he was reading, else he is a line further with each start. */
function stay() { const w = still, e = w && !stick && performance.now() < w.till && [...drawn()].find((x) => x.dataset.b === w.k); if (!e) return (still = null); box.value.scrollTop = e.offsetTop + w.y; scrolled(); return true; }
// a chat opened from the search over all chats: the place that was found is in sight, and Find goes on from it
const word = ref(""), seek = () => { const s = S.seek; if (!s || s.id !== p.c.id || p.on === false) return; S.seek = null; word.value = ""; nextTick(() => { word.value = s.q; find.value = (find.value || 0) + 1; }); };
watch(() => [S.seek, p.c.id, p.on], () => nextTick(seek)); onMounted(seek);
watch(() => p.c.id, () => { find.value = false; nextTick(restore); });
// what he sent is in sight at once
watch(() => p.c.items.length, (n, o) => { if (n > o && p.c.items.at(-1)?.k === "me") nextTick(() => down()); }); watch(() => S.going[p.c.id]?.length, (n) => n && nextTick(() => down()));
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
/** Another part of the talk is drawn. What had the keyboard may be gone with the old one: then the talk has it, for the next key. */
async function jump(f) { const had = col.value.contains(document.activeElement); mark = null; hush(); f(); await nextTick(); if (had && !col.value?.contains(document.activeElement)) box.value?.focus({ preventScroll: true }); }
/** A long output in the talk that can still scroll that way takes the key itself. */
const inner = (e, up) => { for (let x = e.target; x && x !== box.value; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY) && (up ? x.scrollTop > 0 : x.scrollHeight - x.scrollTop - x.clientHeight > 1)) return true; return false; };
// Home and End (a Mac: Cmd and an arrow): the whole talk, not only the part that is drawn. In a long one the browser doesn't do it: what is far goes while it is on its way
async function press(e) {
  touch(e); const to = /^(Home|End)$/.test(e.key) ? e.key : S.os === "mac" && e.metaKey ? { ArrowUp: "Home", ArrowDown: "End" }[e.key] : ""; if (!to || typing() || e.shiftKey || e.altKey || inner(e, to === "Home")) return;
  const s = part(); if (s.whole() && s.size() < FAR) return; e.preventDefault(); if (to === "End") { await down(); low = true; return; }
  stick = low = false; if (s.from()) await jump(() => s.at(0)); box.value.scrollTop = 0; scrolled();
}
const key = (e) => { if (S.page === "settings") return; if ((S.os === "mac" ? e.metaKey && !e.ctrlKey : e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && !S.dialog && !S.quick && ((S.page === "chat" && p.on) || box.value?.parentElement.contains(document.activeElement))) { e.preventDefault(); e.stopPropagation(); find.value = find.value ? find.value + 1 : 1; } };
onMounted(() => { ro = new ResizeObserver(() => { if (mark) settle(); if (stick) { follow(); fill(); } else if (!stay()) scrolled(); }); ro.observe(col.value); ro.observe(box.value); restore(); addEventListener("keydown", key, true); }); onUnmounted(() => { ro.disconnect(); removeEventListener("keydown", key, true); });
// a double click on a button: the second click hits nothing that took its place, and marks no text
let last = 0; const twice = (e) => { if (e.detail > 1 && Date.now() - last < 1500) e.preventDefault(); }, second = (e) => { const b = e.target.closest("button"); if (e.detail > 1 && b && !b.hasAttribute("aria-expanded") && Date.now() - last < 1500) { e.stopPropagation(); e.preventDefault(); return true; } if (b) last = Date.now(); };
// he unfolds something: the page stays where it is
const hold = (e) => { if (second(e)) return; const b = e.target.closest("button"); if (b?.hasAttribute("aria-expanded") || b?.closest(".pic")) stick = low = false; };
defineExpose({ down }); provide("down", () => down()); provide("find", find);      // for a group chat (Group.vue): his words there are in sight at once, and Ctrl F looks through all of it
</script>
<template>
  <div class="stream" :class="{ slim }" @mousedown.capture="twice"><Find v-if="find" :n="find" :word="word" :root="col" :c="c" :whole="whole" :end="() => part().end()" :went="went" @close="find = false; nextTick(fill)" />
    <div ref="box" class="scroll sbox" tabindex="-1" @scroll.passive="scrolled" @wheel.passive="touch" @touchmove.passive="touch" @pointerdown="touch" @keydown="press"><div ref="col" class="scol" role="log" aria-label="Conversation" :aria-busy="c.status === 'run' && !talking(c)" @click.capture="hold"><Items ref="items" :start="start" :c="c" :slim="slim" /></div></div>
    <button v-if="far" class="lt" @click="down(true)">Latest<Ic n="chevron" :s="12" /></button></div>
</template>
<style scoped>
.stream{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;position:relative;overflow:clip;container:talk/size}@container talk (max-height:90px){.lt{display:none}}.sbox{flex:1;min-height:0;padding:24px 0 8px;overflow-x:hidden;scrollbar-gutter:stable both-edges}   /* the text stays in line with the box, with a scroll bar or without */.sbox:focus{outline:none}.scol{width:min(100% - 16px,760px);margin:0 auto}.scol :deep(:is(.btn,.ib,.ci,.acts,.mact,figcaption)){user-select:none}   /* what he marks over several messages is their text, without the buttons between */
.lt{position:absolute;right:max(16px,calc((100% - 760px)/2));bottom:8px;height:28px;padding:0 10px 0 12px;border-radius:6px;background:var(--up);color:var(--t1);font-weight:500;display:flex;align-items:center;gap:6px;border:1px solid var(--line2)}.lt:hover{background:color-mix(in srgb,var(--text-primary) 10%,var(--up))}
</style>
