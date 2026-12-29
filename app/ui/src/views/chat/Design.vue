<script setup>
// Design, above the page of the preview: what he points at, the marks he has collected, what he draws, and the card of the one he is at.
// Nothing of it is in the page: it sees no click, no key and no note. State: core/design.js.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import { rectOf, useFloat } from "../../core/native.js"; import { D } from "../../core/design.js"; import * as K from "../../core/design.js"; import * as M from "../../core/marks.js"; import Card from "./DesignCard.vue";
const p = defineProps({ app: Object }), root = ref(null), sheet = ref(null), size = ref([0, 0, 1]), pull = ref(null), live = ref(null), note = ref(null), typed = ref(null);
useFloat(() => S.pv.shown);                                                         // Kural's page lies above the preview as long as he works on it
K.atEnd(() => { const s = live.value, n = note.value; live.value = note.value = pull.value = null; if (s && (down?.far || s.k === "pen")) K.draw(s); if (n?.t.trim()) K.draw({ k: "text", ink: D.ink, a: n.a, t: n.t.trim() }); down = null; });      // Kural takes the page while he draws: the line is kept
const pg = computed(() => D.page || { x: 0, y: 0, w: 1, h: 1, at: {} });
// how large a pixel of the page is here, and where the page begins: a phone stands in the middle
const f = computed(() => { const [W, H, z] = size.value; return Math.min(W / pg.value.w, H / pg.value.h, 1 / z) || 1; }), at0 = computed(() => [Math.max(0, (size.value[0] - pg.value.w * f.value) / 2), Math.max(0, (size.value[1] - pg.value.h * f.value) / 2)]);
const L = (r) => r && { left: r.x * f.value + "px", top: r.y * f.value + "px", width: r.w * f.value + "px", height: r.h * f.value + "px" };
// a frame lies on whole pixels, or its lines are of two kinds; of an element larger than the page its edge is what one sees
const F = (r) => { if (!r) return; const W = pg.value.w * f.value, H = pg.value.h * f.value, n = Math.round, a = n(r.x * f.value), b = n(r.y * f.value), c = n((r.x + r.w) * f.value), d = n((r.y + r.h) * f.value), x = Math.max(1, a), y = Math.max(1, b), w = Math.min(W - 1, c) - x, h = Math.min(H - 1, d) - y; return w < 0 || h < 0 ? { display: "none" } : { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }; };
const point = (e) => { const r = rectOf(sheet.value); return { x: ((e.clientX - r.x) / r.w) * pg.value.w, y: ((e.clientY - r.y) / r.h) * pg.value.h }; }, onPage = (q) => ({ x: Math.round((q.x + pg.value.x) * 10) / 10, y: Math.round((q.y + pg.value.y) * 10) / 10 });
let ro; onMounted(() => { const m = () => root.value && (size.value = [root.value.clientWidth, root.value.clientHeight, rectOf(root.value).w / (root.value.clientWidth || 1)]); ro = new ResizeObserver(m); ro.observe(root.value); m(); home(); });
onUnmounted(() => { ro.disconnect(); cancelAnimationFrame(rolls); });
const home = () => root.value?.focus({ preventScroll: true });

// a card that goes while the keys are in it gives them back to the page, not to the chat
watch([() => D.m, () => !!D.edit], () => root.value?.contains(document.activeElement) && home(), { flush: "pre" });

// ---------- the mouse
let down = null, last = null; const NEAR = 4;
function press(e) {
  if (e.button || !D.page) return; S.menu = null; const q = point(e);
  if (D.edit) { const r = D.edit.look?.rect; if (r && q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h) { e.preventDefault(); down = { words: true }; sheet.value.setPointerCapture(e.pointerId); K.place(q.x, q.y).then((i) => { if (i === null) return; down && (down.i = i); mark(i, i); }); return; } e.preventDefault(); K.words(true); down = null; return; }
  if (note.value) return void drop();
  e.preventDefault(); home(); if (D.tool !== "text") sheet.value.setPointerCapture(e.pointerId); down = { q, a: onPage(q), more: e.shiftKey };
  if (D.tool === "text") { note.value = { a: down.a, t: "" }; down = null; nextTick(() => typed.value?.focus()); } else if (D.tool === "pen") live.value = { k: "pen", ink: D.ink, pts: [down.a] };
}
function go(e) {
  if (!D.page) return; const q = (last = point(e)); if (!down) return D.tool === "pick" && !D.edit && !note.value ? K.over(q.x, q.y) : undefined;
  if (down.words) return void (down.i !== undefined && K.place(q.x, q.y).then((i) => i !== null && down?.words && mark(down.i, i)));
  if (!down.far && Math.hypot(q.x - down.q.x, q.y - down.q.y) * f.value < NEAR) return; down.far = true; D.hover = null; let b = q; const dx = q.x - down.q.x, dy = q.y - down.q.y;
  if (e.shiftKey && D.tool === "box") { const n = Math.max(Math.abs(dx), Math.abs(dy)); b = { x: down.q.x + Math.sign(dx || 1) * n, y: down.q.y + Math.sign(dy || 1) * n }; } if (e.shiftKey && D.tool === "arrow") { const w = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), n = Math.hypot(dx, dy); b = { x: down.q.x + n * Math.cos(w), y: down.q.y + n * Math.sin(w) }; }
  if (D.tool === "pick") pull.value = { x: Math.min(down.q.x, q.x), y: Math.min(down.q.y, q.y), w: Math.abs(dx), h: Math.abs(dy) }; else if (D.tool === "pen") { const l = e.getCoalescedEvents?.() || [], pts = (l.length ? l : [e]).map((x) => onPage(point(x))); live.value = { ...live.value, pts: [...live.value.pts, ...pts] }; } else live.value = { k: D.tool, ink: D.ink, a: down.a, b: onPage(b) };
}
const write = () => nextTick(() => D.m && !D.edit && !note.value && card.value?.focus?.());      // his keys belong to the note
async function up() {
  const d = down, s = live.value, r = pull.value; down = live.value = pull.value = null; if (!d || d.words) return;
  if (D.tool === "pick") { if (!d.far) await K.pick(d.q.x, d.q.y, d.more); else if (r && r.w > 6 && r.h > 6) await K.area(r); }
  else if (s && (d.far || s.k === "pen")) K.draw(s); write();
}
const cancel = () => { down = live.value = pull.value = null; };
const twice = (e) => { if (D.tool !== "pick" || D.edit) return; const q = point(e); K.edit(q.x, q.y); };
function drop() { const n = note.value; note.value = null; if (n?.t.trim()) K.draw({ k: "text", ink: D.ink, a: n.a, t: n.t.trim() }); home(); write(); }
// the wheel scrolls the page, as before. The page itself is only told to scroll
let roll = null, rolls = 0; function wheel(e) { if (e.ctrlKey || !D.page) return; const q = point(e), k = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? pg.value.h : 1 / f.value; roll = { q, x: (roll?.x || 0) + e.deltaX * k, y: (roll?.y || 0) + e.deltaY * k }; if (e.shiftKey && !e.deltaX) [roll.x, roll.y] = [roll.y, 0]; D.hover = null; rolls ||= requestAnimationFrame(() => { rolls = 0; const r = roll; roll = null; K.scroll(r.q.x, r.q.y, r.x, r.y).then(() => last && D.tool === "pick" && !D.m && K.over(last.x, last.y)); }); }

// ---------- keys. Up and down: the element around it and the one in it, left and right: beside it
const TOOLS = { v: "pick", p: "pen", a: "arrow", b: "box", t: "text" }, WAY = { ArrowUp: "up", ArrowDown: "in", ArrowLeft: "back", ArrowRight: "next" };
// a field or a button that went while it had the keys leaves them to nobody: then they are Design's, and Esc doesn't stop the chat
const lost = (e) => { if (document.activeElement !== document.body || S.menu || S.dialog || S.quick || !root.value?.offsetWidth) return; home(); key(e, true); }; onMounted(() => addEventListener("keydown", lost, true)); onUnmounted(() => { removeEventListener("keydown", lost, true); K.stop(); });
function key(e, own = e.target === root.value) {
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, take = (g) => { e.preventDefault(); e.stopPropagation(); g?.(); };
  if (e.key === "Escape") return take(() => { if (down) cancel(); else if (D.m) K.settle().then(home); else if (D.tool !== "pick") D.tool = "pick"; else K.stop(); });
  if (mod && e.key === "Enter") return take(() => K.send().then(home));
  if (mod && !e.altKey && (k === "z" || k === "y") && !(e.target.tagName === "TEXTAREA" && e.target.value)) return take(k === "y" || e.shiftKey ? K.redo : K.undo);
  if (!own || mod || e.altKey) return; if (TOOLS[k]) return take(() => (D.tool = TOOLS[k]));
  if (WAY[e.key]) return take(() => (D.m || D.hover ? K.step(WAY[e.key]) : K.over(pg.value.w / 2, pg.value.h / 2))); if (e.key === "Enter" && D.hover && !D.m) return take(() => K.take(D.hover.id, e.shiftKey));
}
// ---------- words in their place: his keys go into a field nobody sees, the page shows the words, Kural draws the cursor
const hand = ref(null); watch(() => D.edit, async (e) => { if (!e) return; await nextTick(); const n = hand.value; n.value = e.t; n.focus({ preventScroll: true }); n.setSelectionRange(0, e.t.length); });
const tell = () => { const n = hand.value; if (!n || !D.edit) return; const v = n.value.replace(/\n/g, " "); K.type(v, n.selectionStart, n.selectionEnd); };
function mark(a, b) { const n = hand.value; if (!n) return; n.setSelectionRange(Math.min(a, b), Math.max(a, b), b < a ? "backward" : "forward"); tell(); }
async function line(e, d) { e.preventDefault(); const c = D.edit?.look?.caret; if (!c) return; const i = await K.place(c.x, c.y + c.h / 2 + d * c.h * 1.15), n = hand.value; if (i !== null) mark(e.shiftKey ? (n.selectionDirection === "backward" ? n.selectionEnd : n.selectionStart) : i, i); }
function letter(e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); K.words(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); K.words(false); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") line(e, e.key === "ArrowUp" ? -1 : 1); }
const sel = () => { if (document.activeElement === hand.value) tell(); }; onMounted(() => document.addEventListener("selectionchange", sel)); onUnmounted(() => document.removeEventListener("selectionchange", sel));

// ---------- what is drawn
const rects = computed(() => (D.m?.els || []).map((e) => pg.value.at[e.id]).filter(Boolean).map(([x, y, w, h]) => ({ x, y, w, h }))), only = computed(() => (D.m?.els.length === 1 && !D.edit ? D.m.els[0] : null));
const part = computed(() => D.m?.area && { ...D.m.area, x: D.m.area.x - pg.value.x, y: D.m.area.y - pg.value.y });
// the space inside or outside of the element, while he is at its fields
const bands = computed(() => { const e = only.value, r = rects.value[0], k = D.band; if (!e || !r || !k) return []; const v = (s) => (typeof K.value(k + s) === "number" ? K.value(k + s) : e.v[k + s]) || 0, [t, ri, b, l] = ["t", "r", "b", "l"].map(v), o = k === "p" ? r : { x: r.x - l, y: r.y - t, w: r.w + l + ri, h: r.h + t + b }; return [{ x: o.x, y: o.y, w: o.w, h: t }, { x: o.x, y: o.y + o.h - b, w: o.w, h: b }, { x: o.x, y: o.y + t, w: l, h: o.h - t - b }, { x: o.x + o.w - ri, y: o.y + t, w: ri, h: o.h - t - b }].filter((q) => q.w > 0 && q.h > 0); });
const dots = computed(() => { const out = [], add = (m, n) => { const r = K.frameOf(m, pg.value); if (!r || r.y + r.h < 0 || r.y > pg.value.h || r.x + r.w < 0 || r.x > pg.value.w) return; let x = Math.max(2, r.x * f.value - 10), y = Math.max(2, r.y * f.value - 10); while (out.some((d) => Math.hypot(d.x - x, d.y - y) < 18)) x += 22; out.push({ m, n, x, y }); }; D.marks.forEach((m, i) => m !== D.m && add(m, i + 1)); D.sent?.marks.forEach((m) => add(m, 0)); return out; });
const strokes = computed(() => [...[...new Set([...D.marks, ...(D.m ? [D.m] : []), ...(D.sent?.marks || [])])].filter(K.here).flatMap((m) => m.strokes), ...(live.value ? [live.value] : [])]);
const path = (s) => (s.k === "pen" ? M.curve(s.pts) : s.k === "box" ? `M${s.a.x} ${s.a.y}H${s.b.x}V${s.b.y}H${s.a.x}Z` : ((h) => `M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}M${h[0].x} ${h[0].y}L${s.b.x} ${s.b.y}L${h[1].x} ${h[1].y}`)(M.tip(s.a, s.b)));
const label = computed(() => { const h = D.hover; return h && { x: Math.max(0, Math.min(h.rect.x * f.value, pg.value.w * f.value - 120)), y: h.rect.y * f.value > 26 ? h.rect.y * f.value - 24 : Math.min(pg.value.h * f.value - 22, (h.rect.y + h.rect.h) * f.value + 4) }; });
// its size by the edge: right, below, and the corner
const hot = ref(""); function grip(e, w) { if (e.button) return; e.preventDefault(); e.stopPropagation(); const el = only.value, q = point(e), g = {}, v0 = [el.v.w, el.v.h], ratio = v0[0] / (v0[1] || 1); hot.value = w; e.target.setPointerCapture(e.pointerId); const mv = (x) => { const n = point(x), a = Math.max(0, Math.round(v0[0] + n.x - q.x)), b = Math.max(0, Math.round(v0[1] + n.y - q.y)); if (w !== "s") K.set("w", a, { g }); if (w === "s") K.set("h", b, { g }); if (w === "se") K.set("h", x.shiftKey ? Math.round(a / ratio) : b, { g }); }, end = () => { hot.value = ""; stand(); e.target.removeEventListener("pointermove", mv); e.target.removeEventListener("pointerup", end); e.target.removeEventListener("pointercancel", end); }; e.target.addEventListener("pointermove", mv); e.target.addEventListener("pointerup", end); e.target.addEventListener("pointercancel", end); }
// the card stands beside what it is about and stays there while he changes it
// with Shift he takes one more: what lies under the card, too
const through = ref(false), see = (e) => { if (!e.buttons) through.value = e.shiftKey && D.tool === "pick" && !!D.m && !D.edit; };
const card = ref(null), spot = ref({ x: 8, y: 8 }), box = computed(() => { const r = D.m && K.frameOf(D.m); return r && { x: r.x * f.value + at0.value[0], y: r.y * f.value + at0.value[1], w: r.w * f.value, h: r.h * f.value }; });
let carried = 0, placed = 0, foot = 0;      // foot: it stands above what it is about, so it grows upwards
async function stand() { foot = 0; await nextTick(); const n = card.value?.$el; if (!n || !D.m) return; if (carried === D.m.uid) return void inside(); const [W, H] = size.value; if (D.tool !== "pick") { const x = Math.max(8, W - n.offsetWidth - 8), y = H - n.offsetHeight - 8, r = box.value; spot.value = { x, y: r && r.y + r.h > y && r.x + r.w > x && r.y > n.offsetHeight + 16 ? 8 : y }; return; }      // he draws: it waits in the corner
  if (!box.value && placed === D.m.uid) return; if (box.value) placed = D.m.uid; const r = box.value || { x: W / 2, y: H / 3, w: 0, h: 0 }; const b = D.m.by, by = b && { x: (b.x - pg.value.x) * f.value + at0.value[0], y: (b.y - pg.value.y) * f.value + at0.value[1] }; spot.value = M.beside(r, n.offsetWidth, n.offsetHeight, W, H, by); foot = box.value && spot.value.y + n.offsetHeight <= r.y ? spot.value.y + n.offsetHeight : 0; }
const inside = () => { const n = card.value?.$el, [W, H] = size.value; if (n) spot.value = { x: Math.max(8, Math.min(W - n.offsetWidth - 8, spot.value.x)), y: Math.max(8, Math.min(H - n.offsetHeight - 8, foot ? foot - n.offsetHeight : spot.value.y)) }; };
watch([() => D.m, () => D.m?.els.length, () => D.m?.els[0]?.key, () => D.tune, () => D.edit, () => D.tool !== "pick", () => !!box.value], stand, { flush: "post" });      // (each on its own: one array from one getter counts as new whenever the element moves)
watch(size, () => { foot = 0; inside(); }, { flush: "post" });
let co; watch(() => card.value?.$el, (n) => { co?.disconnect(); if (n) (co = new ResizeObserver(inside)).observe(n); }, { flush: "post" }); onUnmounted(() => co?.disconnect());
function carry(e) { const n = [e.clientX, e.clientY], s = spot.value, z = size.value[2], mv = (x) => { carried = D.m?.uid; foot = 0; spot.value = { x: s.x + (x.clientX - n[0]) / z, y: s.y + (x.clientY - n[1]) / z }; inside(); }, end = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", end); }; addEventListener("pointermove", mv); addEventListener("pointerup", end); }
defineExpose({ home });
</script>
<template>
  <div ref="root" class="dsg" tabindex="-1" role="application" aria-label="Design: point at a part of the page" @keydown="key" @keyup="$event.key === 'Shift' && (through = false)" @pointermove.capture="see" @contextmenu.prevent>
    <div v-if="D.page" ref="sheet" class="sheet" :class="['t-' + D.tool, { words: D.edit }]" :style="{ left: at0[0] + 'px', top: at0[1] + 'px', width: pg.w * f + 'px', height: pg.h * f + 'px' }" @pointerdown="press" @pointermove="go" @pointerup="up" @pointercancel="cancel" @pointerleave="!down && K.out()" @dblclick="twice" @wheel.prevent="wheel">
      <svg class="ink" :viewBox="`${pg.x} ${pg.y} ${pg.w} ${pg.h}`" preserveAspectRatio="none"><template v-for="(s, i) in strokes" :key="i"><text v-if="s.k === 'text'" :x="s.a.x" :y="s.a.y + 16" :fill="s.ink">{{ s.t }}</text><path v-else :d="path(s)" :stroke="s.ink" /></template></svg>
      <i v-for="(b, i) in bands" :key="'b' + i" class="band" :class="D.band" :style="L(b)" /><i v-if="part" class="fr part" :style="F(part)" /><i v-if="pull" class="fr part" :style="F(pull)" />
      <i v-for="(r, i) in rects" :key="'r' + i" class="fr" :class="{ soft: D.edit }" :style="F(r)" />
      <template v-if="only && only.can.size && rects[0] && D.tool === 'pick'"><i v-for="w in ['e', 's', 'se']" :key="w" class="grab" :class="w" :style="{ left: (rects[0].x + (w === 's' ? rects[0].w / 2 : rects[0].w)) * f + 'px', top: (rects[0].y + (w === 'e' ? rects[0].h / 2 : rects[0].h)) * f + 'px' }" @pointerdown="grip($event, w)" @pointermove.stop="hot || K.out()" @dblclick.stop />
        <span v-if="hot" class="lab" :style="{ left: rects[0].x * f + 'px', top: (rects[0].y + rects[0].h) * f + 8 + 'px' }">{{ Math.round(only.v.w) }} × {{ Math.round(only.v.h) }}</span></template>
      <template v-if="D.hover && D.tool === 'pick' && !pull"><i class="fr hov" :style="F(D.hover.rect)" /><span class="lab ell" :style="{ left: label.x + 'px', top: label.y + 'px' }">{{ D.hover.name }} <span class="dim">{{ Math.round(D.hover.rect.w) }} × {{ Math.round(D.hover.rect.h) }}</span></span></template>
      <template v-if="D.edit?.look"><i v-for="(r, i) in D.edit.look.marks" :key="'m' + i" class="mk" :style="L(r)" /><i v-if="D.edit.a === D.edit.b" :key="D.edit.a + D.edit.t" class="caret" :style="{ left: D.edit.look.caret.x * f + 'px', top: D.edit.look.caret.y * f + 'px', height: D.edit.look.caret.h * f + 'px', background: D.edit.look.colour }" /></template>
      <textarea v-if="D.edit" ref="hand" class="hand" aria-label="New words" spellcheck="false" :style="{ left: (D.edit.look?.caret.x || 0) * f + 'px', top: (D.edit.look?.caret.y || 0) * f + 'px' }" @input="tell" @keydown="letter" @pointerdown.stop />
      <input v-if="note" ref="typed" v-model="note.t" class="wr" aria-label="Words on the page" :style="{ left: (note.a.x - pg.x) * f + 'px', top: (note.a.y - pg.y) * f + 'px', color: D.ink, fontSize: 16 * f + 'px' }" :size="Math.max(6, note.t.length + 1)" @pointerdown.stop @keydown.enter.prevent.stop="drop" @keydown.esc.prevent.stop="drop" @blur="note && drop()" />
      <button v-for="d in dots" :key="d.m.uid" type="button" class="dot" :class="{ sent: !d.n }" :disabled="!d.n" :style="{ left: d.x + 'px', top: d.y + 'px' }" :title="d.n ? d.m.text || M.lines(d.m).map((x) => x.t).join(', ') || 'Drawing' : 'Sent to the chat'" :aria-label="d.n ? `Mark ${d.n}` : 'Sent to the chat'" @pointerdown.stop @pointermove.stop="K.out()" @click="K.open(d.m)">{{ d.n || "" }}</button>
    </div>
    <Card v-if="D.m && !D.edit" ref="card" :key="D.m.uid" :app="p.app" :class="{ faint: hot || through || (live && D.tool !== 'pick') }" :style="{ left: spot.x + 'px', top: spot.y + 'px', maxHeight: size[1] - 16 + 'px' }" @carry="carry" @done="home" />
  </div>
</template>
<style scoped>
.dsg{position:relative;width:100%;height:100%;overflow:hidden;outline:none}.sheet{position:absolute;overflow:hidden;touch-action:none;cursor:default;user-select:none}.t-pen,.t-arrow,.t-box{cursor:crosshair}.t-text,.sheet.words{cursor:text}
.ink{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.ink path{fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.ink text{font:600 16px var(--ui),sans-serif;paint-order:stroke;stroke:rgb(128 128 128/.35);stroke-width:2px}
/* readable on any page: the accent with a thin line of the other kind around it */
.fr{position:absolute;outline:2px solid var(--acc);outline-offset:-1px;box-shadow:0 0 0 2px rgb(0 0 0/.3);border-radius:2px;pointer-events:none}:root[data-theme="light"] .fr{box-shadow:0 0 0 2px rgb(255 255 255/.75)}.fr.hov{background:color-mix(in srgb,var(--acc) 7%,transparent)}.fr.part{outline-style:dashed;background:color-mix(in srgb,var(--acc) 6%,transparent)}.fr.soft{opacity:.5}
.lab{position:absolute;height:20px;padding:0 6px;border-radius:4px;background:var(--up);color:var(--t1);font-size:12px;line-height:20px;white-space:nowrap;max-width:320px;pointer-events:none;box-shadow:0 1px 4px rgb(0 0 0/.3)}.dim{color:var(--t3);margin-left:4px}
.band{position:absolute;pointer-events:none}.band.p{background:rgb(76 175 110/.4)}.band.m{background:rgb(240 160 60/.4)}
.grab{position:absolute;width:16px;height:16px;margin:-8px;display:grid;place-items:center;touch-action:none}.grab::after{content:"";width:7px;height:7px;border-radius:2px;background:#fff;border:1.5px solid var(--acc);box-shadow:0 0 0 1px rgb(0 0 0/.15)}.grab.e{cursor:ew-resize}.grab.s{cursor:ns-resize}.grab.se{cursor:nwse-resize}.grab.e::after{height:14px;width:5px}.grab.s::after{width:14px;height:5px}
.mk{position:absolute;background:color-mix(in srgb,var(--acc) 35%,transparent);pointer-events:none}.caret{position:absolute;width:1.5px;pointer-events:none;animation:bl 1.06s steps(1) infinite}@keyframes bl{50%{opacity:0}}
.hand{position:absolute;width:1px;height:1em;opacity:0;padding:0;pointer-events:none;white-space:pre;overflow:hidden}.wr{position:absolute;font-weight:600;line-height:20px;border-radius:4px;box-shadow:0 0 0 1.5px var(--acc);background:rgb(128 128 128/.15);padding:0 4px;margin-left:-4px}
.dot{position:absolute;min-width:20px;height:20px;border-radius:10px;padding:0 5px;background:var(--acc);color:var(--on);font-size:12px;line-height:20px;font-weight:600;text-align:center;box-shadow:0 0 0 1.5px rgb(255 255 255/.85),0 1px 4px rgb(0 0 0/.3)}.dot.sent{min-width:10px;width:10px;height:10px;margin:5px;padding:0;background:#8a9496;opacity:1}
.faint{opacity:.25;pointer-events:none}
</style>
