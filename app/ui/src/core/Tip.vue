<script setup>
// One look for every tooltip: whatever has a title shows it here, after a moment. While the mouse is on it, it has no title, or the system would
// draw its own box, too. Where the editor lies over the page (a native view) only the system's box can be seen: there the title stays.
import { nextTick, onMounted, onUnmounted, ref } from "vue"; import { nativeShown, floating } from "./native.js";
const text = ref(""), shown = ref(false), at = ref({}), box = ref(null); let el = null, was = "", timer = 0, last = 0;
// the element says something else meanwhile ("One moment" is now "Stop"): so does its box
const changed = new MutationObserver(async () => { const x = el, t = x?.getAttribute("title"); if (!t) return; was = t; x.removeAttribute("title"); if (!shown.value) return; const p = await place(x, t); if (el === x && p) at.value = p; });
const hits = (r, l, t) => r.left < l + box.value.offsetWidth && l < r.right && r.top < t + box.value.offsetHeight && t < r.bottom;
const covered = (l, t) => nativeShown() && !floating() && [...document.querySelectorAll("[data-native]")].some((x) => hits(x.getBoundingClientRect(), l, t));
function hide() { changed.disconnect(); clearTimeout(timer); if (shown.value) last = Date.now(); shown.value = false; if (el && was && !el.hasAttribute("title")) el.setAttribute("title", was); el = null; was = text.value = ""; }
/** Where it goes: under the element, else over it; undefined when only the editor's native view is there. */
async function place(x, t) {
  text.value = t; at.value = { visibility: "hidden", left: 0, top: 0 }; await nextTick(); if (el !== x || !box.value) return;
  const r = x.getBoundingClientRect(), w = box.value.offsetWidth, h = box.value.offsetHeight, tops = [r.bottom + 6, r.top - h - 6].filter((y) => y > 4 && y + h < innerHeight - 4); let left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2));
  let top = tops.find((y) => !covered(left, y)); if (top === undefined) { left = Math.max(0, ...[...document.querySelectorAll("[data-native]")].map((n) => n.getBoundingClientRect().right)) + 6; if (left < r.right && left + w < innerWidth) top = tops.find((y) => !covered(left, y)); }      // half beside the editor: all of it beside
  if (top === undefined || !r.width) { text.value = ""; return; }
  return { left: `${left}px`, top: `${top}px` };
}
function over(e) {
  const x = e.pointerType === "touch" ? null : e.target.closest?.("[title]"); if (x === el || (!x && el?.contains(e.target))) return;
  const soon = Date.now() - last < 300 || !!shown.value || e.detail > 0 /* the bar at the foot, which had to ask first */; hide(); const t = x?.getAttribute("title"); if (!t) return; el = x; was = t; x.removeAttribute("title"); changed.observe(x, { attributeFilter: ["title"] });
  timer = setTimeout(async () => { const p = x.isConnected && await place(x, was); if (el !== x) return; if (p) { at.value = p; shown.value = true; } else { changed.disconnect(); x.setAttribute("title", was); } }, soon ? 60 : 500);
}
const on = { pointerover: over, pointerdown: hide, keydown: hide, wheel: hide, blur: hide }, gone = (e) => { if (!e.relatedTarget) hide(); };
onMounted(() => { for (const k in on) addEventListener(k, on[k], { capture: true, passive: true }); document.addEventListener("mouseout", gone); });
onUnmounted(() => { hide(); for (const k in on) removeEventListener(k, on[k], { capture: true }); document.removeEventListener("mouseout", gone); });
</script>
<template><div v-if="text" ref="box" class="tip" aria-hidden="true" :style="at">{{ text }}</div></template>
<style scoped>
.tip{position:fixed;z-index:1000;max-width:min(320px,calc(100vw - 12px));padding:4px 8px;border-radius:6px;background:var(--pop,var(--work));border:1px solid var(--line2);color:var(--t1);font-size:calc(12px * var(--zz,1));line-height:1.45;white-space:pre-line;overflow-wrap:anywhere;pointer-events:none;box-shadow:0 4px 12px #0004}
</style>
