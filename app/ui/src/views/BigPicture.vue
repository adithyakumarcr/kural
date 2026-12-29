<script setup>
// A picture over the whole window: the wheel, a pinch, the buttons or + and - zoom to where the pointer is, it is pulled with the mouse, a double
// click goes between "all of it" and its own size. core/zoom.js has the numbers.
import { computed, onBeforeUnmount, onMounted, ref } from "vue"; import { S } from "../core/store.js"; import { inWin } from "../core/native.js"; import { MOST, STEP, fit, hold, notch, turn, zoom } from "../core/zoom.js";
const p = defineProps({ src: String, name: String, save: Function }), emit = defineEmits(["close"]);
const box = ref(null), pic = ref(null), size = ref([1, 1]), v = ref({ z: 1, x: 0, y: 0 }), whole = ref(true) /* all of it is seen, also when the window changes */, pulls = ref(false), here = ref(false), bad = ref(false);
const lines = computed(() => /^data:image\/svg/.test(p.src || "")), least = computed(() => fit(pic.value || [1, 1], size.value, lines.value)), more = computed(() => pic.value && (pic.value[0] * v.value.z > size.value[0] + 1 || pic.value[1] * v.value.z > size.value[1] + 1));
const small = computed(() => least.value >= 0.999);
const all = () => { whole.value = true; v.value = { z: least.value, x: 0, y: 0 }; };
const to = (z, at = [0, 0]) => { if (!pic.value) return; v.value = zoom(v.value, z, at, pic.value, size.value, least.value); whole.value = Math.abs(v.value.z - least.value) < 0.001; };
/** The mouse counts in the pixels of the window, the picture in its own (the page is enlarged with the text). */
const large = () => inWin(box.value).width / (box.value.offsetWidth || 1) || 1, point = (e) => { const r = inWin(box.value), k = large(); return [(e.clientX - r.left - r.width / 2) / k, (e.clientY - r.top - r.height / 2) / k]; };
const move = (dx, dy) => { if (pic.value) v.value = hold({ z: v.value.z, x: v.value.x + dx, y: v.value.y + dy }, pic.value, size.value); };
/** All of it <-> its own size. A small one, which is seen in its own size already, twice as large. */
const flip = (at) => (whole.value ? to(small.value ? 2 * least.value : 1, at) : all());
function measure() { const n = box.value; if (!n) return; size.value = [Math.max(1, n.clientWidth), Math.max(1, n.clientHeight)]; if (!pic.value) return; if (whole.value || v.value.z < Math.min(least.value, 1)) all(); else v.value = hold(v.value, pic.value, size.value); }
function loaded(e) { const i = e.target; pic.value = [i.naturalWidth || 800, i.naturalHeight || 600]; here.value = true; measure(); all(); }      // (a drawing may say no size)
// What a movement began with it stays until the wheel rests. While all of it is seen there is nothing to move: then every wheel zooms.
let kind = "", at = 0; function wheel(e) {
  const k = e.deltaMode === 1 ? 33 : 1, now = e.timeStamp || Date.now(); if (now - at > 250 || !kind) kind = notch(e, S.os === "mac", S.look?.zoom || 0) ? "mouse" : more.value ? "move" : "zoom"; at = now;
  if (e.ctrlKey || e.metaKey) to(v.value.z * (Math.abs(e.deltaY) >= 50 ? turn(e.deltaY * k) : Math.exp(-e.deltaY * k * 0.01)), point(e)); else if (kind === "move") { const l = large(); move(-e.deltaX * k / l, -e.deltaY * k / l); } else if (e.deltaY) to(v.value.z * turn(e.deltaY * k, kind === "mouse"), point(e));
}
// One finger or the mouse pulls, two fingers on the screen pinch: the point between them stays between them.
const downs = new Map(), mid = () => { const [a, b] = [...downs.values()]; return b ? { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 } : { at: a, far: 0 }; };
const down = (e) => { if (e.button || downs.size > 1) return; downs.set(e.pointerId, point(e)); pulls.value = more.value; box.value.setPointerCapture?.(e.pointerId); };
const pull = (e) => { if (!downs.has(e.pointerId)) return; const a = mid(); downs.set(e.pointerId, point(e)); const b = mid(); if (a.far) to(v.value.z * b.far / a.far, a.at); move(b.at[0] - a.at[0], b.at[1] - a.at[1]); }, up = (e) => { downs.delete(e.pointerId); if (!downs.size) pulls.value = false; };
// The keys belong to the picture, wherever in its line he clicked
const stay = (e) => { if (!e.target.closest?.("button")) { e.preventDefault(); box.value.focus({ preventScroll: true }); } };
function key(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return; const far = 80, d = { ArrowLeft: [far, 0], ArrowRight: [-far, 0], ArrowUp: [0, far], ArrowDown: [0, -far] }[e.key];
  if (d) move(...d); else if (e.key === "+" || e.key === "=") to(v.value.z * STEP); else if (e.key === "-") to(v.value.z / STEP); else if (e.key === "0") all(); else if (e.key === "1") to(1); else return; e.preventDefault(); e.stopPropagation();
}
let sees = null; onMounted(() => { measure(); if (typeof ResizeObserver !== "undefined") { sees = new ResizeObserver(measure); sees.observe(box.value); } }); onBeforeUnmount(() => sees?.disconnect());
const cent = computed(() => `${Math.round(v.value.z * 100)} %`);
</script>
<template>
  <div class="bigp" @keydown="key">
    <div class="hd" @mousedown="stay"><h2 id="dlg-h" class="t16 ell" :title="name">{{ name }}</h2>
      <button type="button" class="ib" title="Smaller (-)" aria-label="Smaller" :disabled="!here" :aria-disabled="here && v.z <= Math.min(least, 1) + 1e-6" @click="to(v.z / STEP)"><i class="ci">&#xEB3B;</i></button>
      <button type="button" class="btn q sm pc" :title="whole ? (small ? 'Twice as large' : 'Its own size (1)') : 'Show all of it (0)'" :aria-label="`${cent}. ${whole ? 'Show it larger' : 'Show all of it'}`" :disabled="!here" @click="flip([0, 0])">{{ cent }}</button>
      <button type="button" class="ib" title="Larger (+)" aria-label="Larger" :disabled="!here" :aria-disabled="here && v.z >= MOST" @click="to(v.z * STEP)"><i class="ci">&#xEA60;</i></button>
      <button v-if="save && S.app" type="button" class="btn q sm" @click="save()">Save...</button>
      <button type="button" class="ib" title="Close (Esc)" aria-label="Close" @click="emit('close')"><i class="ci">&#xEA76;</i></button></div>
    <div ref="box" class="cv" :class="{ more, pulls }" tabindex="0" autofocus role="img" :aria-label="name" @wheel.prevent="wheel" @pointerdown="down" @pointermove="pull" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @dblclick="flip(point($event))">
      <p v-if="bad" class="s2">This picture can’t be drawn.</p>
      <img v-else :src="src" alt="" draggable="false" :class="{ px: v.z >= 4 && !lines }" :style="here ? { width: pic[0] * v.z + 'px', height: pic[1] * v.z + 'px', transform: `translate(calc(-50% + ${v.x}px), calc(-50% + ${v.y}px))` } : { visibility: 'hidden' }" @load="loaded" @error="bad = true" /></div>
  </div>
</template>
<style scoped>
.bigp{display:grid;grid-template-rows:auto minmax(0,1fr);gap:12px;min-width:0;min-height:0;height:100%}
.hd{display:flex;align-items:center;gap:4px;min-width:0}.hd h2{flex:1;min-width:0;margin:0}.hd .pc{min-width:64px;justify-content:center;font-variant-numeric:tabular-nums}
.ib[aria-disabled=true]{opacity:.4;cursor:default;background:none;color:var(--t3)}
.cv{position:relative;overflow:hidden;min-width:0;min-height:0;border-radius:6px;display:grid;place-items:center;outline:none;touch-action:none;user-select:none}.cv:focus-visible{box-shadow:inset 0 0 0 2px var(--acc)}.cv.more{cursor:grab}.cv.pulls{cursor:grabbing}
.cv img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;pointer-events:none}.cv img.px{image-rendering:pixelated}
</style>
