<script setup>
// The open chats of the project: one to four panes, the lines between them, and dragging a chat to another place in its row, into
// another row, or onto half of a pane to split it. The rules are in core/panes.js; here is the mouse.
import { computed, onMounted, onUnmounted, ref } from "vue"; import { S, stateOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import * as P from "../../core/panes.js"; import { useFloat } from "../../core/native.js"; import ChatPane from "./ChatPane.vue"; import { carried } from "./carried.js";
const p = defineProps({ side: Boolean, slim: Boolean, room: Number /* the width all panes may get when a split needs it; none: what they have */ });
const root = ref(null), W = ref(800), H = ref(600), rows = computed(() => A.rowsOf(S.projectId)), HEAD = 40; let ro;
const measure = () => { const e = root.value; if (e?.offsetWidth) { W.value = e.offsetWidth; H.value = e.offsetHeight; } }; onMounted(() => { measure(); ro = new ResizeObserver(measure); ro.observe(root.value); }); onUnmounted(() => { ro.disconnect(); stop?.(); });
const spots = computed(() => P.place(rows.value, W.value, H.value)), many = computed(() => spots.value.panes.length > 1);
// drawn in the order they came: a pane that moves on the screen isn't moved in the page, or its chat would lose its place
const drawn = computed(() => [...spots.value.panes].sort((a, b) => (a.pane.id < b.pane.id ? -1 : 1))), edge = computed(() => spots.value.panes.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x > a.x) ? b : a)).pane.id), lead = computed(() => spots.value.panes.find((r) => !r.x && !r.y)?.pane.id);
const px = (r) => ({ left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px", "--ph": r.h + "px" });
/** The mouse in the pixels of place(): the page may be zoomed. */
const at = (e) => { const q = root.value.getBoundingClientRect(), z = q.width / root.value.offsetWidth || 1; return { x: (e.clientX - q.left) / z, y: (e.clientY - q.top) / z, z }; };

// ---------- the lines between the panes
const pulls = ref(null);
function pull(e, b) {
  const from = at(e), bar = { ...b }, el = e.currentTarget; pulls.value = b.key + b.i; el.setPointerCapture(e.pointerId); el.blur();      // only Tab shows where the keyboard is
 
  const go = (x) => { const m = at(x); P.resize(bar, b.dir === "row" ? m.x - from.x : m.y - from.y); }, end = () => { pulls.value = null; el.removeEventListener("pointermove", go); el.removeEventListener("lostpointercapture", end); }; el.addEventListener("pointermove", go); el.addEventListener("lostpointercapture", end);
}
const nudge = (e, b) => { const d = { ArrowLeft: -20, ArrowUp: -20, ArrowRight: 20, ArrowDown: 20 }[e.key]; if (!d || /Up|Down/.test(e.key) !== (b.dir === "col")) return; e.preventDefault(); P.resize(b, d); };

// ---------- dragging. The page lies above the editor and the preview meanwhile, or they would take the mouse
const D = ref(null); let stop = null; useFloat(() => !!D.value || !!pulls.value);   // D: {id, t, x, y: the mouse in the window, to, show: what is marked}
const tabsOf = (id) => [...root.value.querySelectorAll(`[data-pane="${id}"] .ct`)], rowOf = (id) => root.value.querySelector(`[data-pane="${id}"] .cts`);
/** Where it would land, and what shows that: a line in the row, or the part of the pane. Nothing where nothing would change. */
function look(e, id) {
  const m = at(e), r = spots.value.panes.find((q) => m.x >= q.x && m.x < q.x + q.w && m.y >= q.y && m.y < q.y + q.h); if (!r) return {};
  const q = root.value.getBoundingClientRect(), X = (v) => (v - q.left) / m.z, l = tabsOf(r.pane.id).map((t) => t.getBoundingClientRect()), row = rowOf(r.pane.id)?.getBoundingClientRect(), to = P.landing(rows.value, r, m.x, m.y, id, { head: row ? HEAD : 0, mids: l.map((t) => X(t.left + t.width / 2)), room: Math.max(W.value, p.room || 0) }); if (!to) return {};
  if (to.side) { const w = r.w / 2, half = { left: [r.x, r.y, w, r.h], right: [r.x + w, r.y, w, r.h], down: [r.x, r.y + r.h / 2, r.w, r.h / 2] }[to.side]; return { to, show: { x: half[0], y: half[1], w: half[2], h: half[3] } }; }
  if (to.i === undefined) return { to, show: r };
  const own = r.pane.tabs.indexOf(id); if (own >= 0 && (to.i === own || to.i === own + 1)) return {};
  const line = l[to.i] ? l[to.i].left : (l.at(-1)?.right ?? q.left); return { to, show: { line: true, x: Math.max(X(row.left), Math.min(X(row.right) - 2, X(line) - 1)), y: r.y, w: 2, h: HEAD } };
}
function grab(e, chat) {
  stop?.(); const from = { x: e.clientX, y: e.clientY }, el = root.value; let last = e, tick = 0;
  // a long row scrolls while he waits at its end
  const roll = () => { const b = document.elementsFromPoint(last.clientX, last.clientY).find((n) => n.classList?.contains("cts")); if (!b || !D.value) return; const q = b.getBoundingClientRect(), d = last.clientX < q.left + 28 ? -9 : last.clientX > q.right - 28 ? 9 : 0; if (d) { b.scrollLeft += d; Object.assign(D.value, { to: null, show: null }, look(last, chat.id)); } };
  const go = (x) => {
    if (!(x.buttons & 1)) return stop();                                              // let go where nobody told the page
    last = x; if (!D.value) { if (Math.hypot(x.clientX - from.x, x.clientY - from.y) < 6) return; D.value = { id: chat.id, t: chat.title, k: stateOf(chat) }; try { el.setPointerCapture(x.pointerId); } catch { /* it ended this moment */ } tick = setInterval(roll, 30); }
    Object.assign(D.value, { x: x.clientX / at(x).z, y: x.clientY / at(x).z, to: null, show: null }, look(x, chat.id));
  };
  const up = (x) => { const to = D.value && look(x, chat.id).to; stop(); if (to) A.landTab(chat.id, to); };
  const key = (x) => { if (!D.value) return; x.preventDefault(); x.stopImmediatePropagation(); if (x.key === "Escape") stop(); };      // while he drags, keys mean nothing else
  stop = () => { stop = null; clearInterval(tick); D.value = null; for (const [n, f] of L) removeEventListener(n, f, true); };
  const L = [["pointermove", go], ["pointerup", up], ["pointercancel", () => stop?.()], ["keydown", key]]; for (const [n, f] of L) addEventListener(n, f, true);
}
// a chat out of the list at the left: the browser drags that one, the places are the same
const over = (e) => { if (!carried.id || !e.dataTransfer.types.includes("text/kural-chat")) return; e.preventDefault(); D.value = { id: carried.id, list: true, ...look(e, carried.id) }; }, off = () => { if (D.value?.list) D.value = null; };
const out = (e) => { if (!root.value.contains(e.target)) off(); }; addEventListener("dragend", off); addEventListener("dragover", out); onUnmounted(() => { removeEventListener("dragend", off); removeEventListener("dragover", out); });      // its end is told to the list, not to the panes
const drop = (e) => { if (!D.value?.list) return; e.preventDefault(); const { id, to } = D.value; D.value = null; if (to) A.landTab(id, to); else A.openChat(id, S.page); };
defineExpose({ many });
</script>
<template>
  <div ref="root" class="panes" :class="{ drags: D || pulls }" @dragover="over" @drop="drop">
    <ChatPane v-for="r in drawn" :key="r.pane.id" :pane="r.pane" :act="r.pane.id === rows.at" :many="many" :side="side" :slim="slim || r.w < 480" :low="r.h < 400" :fold="many && r.h <= HEAD" :lifted="D && !D.list ? D.id : ''" :style="px(r)" @grab="grab">
      <template v-if="r.pane.id === lead" #lead><slot name="lead" /></template><template v-if="r.pane.id === lead" #bare><slot name="lead" bare /></template>
      <template #end="s"><slot name="end" v-bind="s" :edge="r.pane.id === edge" :pane="r.pane.id" /></template><template v-if="r.pane.id === edge" #last><slot name="last" /></template></ChatPane>
    <div v-for="(b, i) in spots.bars" :key="'b' + i" class="bar" :class="[b.dir === 'row' ? 'vert' : 'horz', { on: pulls === b.key + b.i }]" :style="{ left: b.x + 'px', top: b.y + 'px', [b.dir === 'row' ? 'height' : 'width']: b.len + 'px' }" role="separator" :aria-orientation="b.dir === 'row' ? 'vertical' : 'horizontal'" aria-label="Size of the chats" tabindex="0" @pointerdown.prevent="pull($event, b)" @mousedown.prevent @dblclick="P.equal(b.split)" @keydown="nudge($event, b)" />
    <div v-if="D?.show" class="land" :class="{ line: D.show.line }" :style="px(D.show)" /><div v-if="D && !D.list" class="ghost" :style="{ left: D.x + 12 + 'px', top: D.y + 8 + 'px' }"><i v-if="D.k" class="slash" :class="D.k === 'done' ? 'new' : D.k" /><span class="ell">{{ D.t }}</span></div>
  </div>
</template>
<style scoped>
.panes{position:relative;flex:1;min-width:0;min-height:0}.drags{user-select:none;cursor:grabbing}.drags :deep(*){cursor:inherit}
.bar{position:absolute;z-index:6;touch-action:none}.bar::after{content:"";position:absolute;background:var(--line)}.vert{width:9px;margin-left:-5px;cursor:col-resize}.vert::after{left:4px;top:0;bottom:0;width:1px}.horz{height:9px;margin-top:-5px;cursor:row-resize}.horz::after{top:4px;left:0;right:0;height:1px}.bar:hover::after,.bar.on::after{background:var(--edge)}.bar:focus{outline:none}.bar:focus-visible::after{background:var(--accent-focus);box-shadow:0 0 0 1px var(--accent-focus)}
.land{position:absolute;z-index:8;pointer-events:none;background:color-mix(in srgb,var(--t1) 12%,transparent);box-shadow:inset 0 0 0 1px var(--edge);transition:left .08s,top .08s,width .08s,height .08s}.land.line{background:var(--t1);box-shadow:none;transition:none}
.ghost{position:fixed;z-index:50;pointer-events:none;display:flex;align-items:center;gap:6px;max-width:200px;height:28px;padding:0 10px;border-radius:6px;background:var(--up);border:1px solid var(--line2);color:var(--t1)}.ghost .slash{margin:0}
</style>
