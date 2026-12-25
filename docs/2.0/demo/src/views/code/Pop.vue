<script setup>
// The menu of VS Code. items: {t, k:keys, do, on, off, sub:[...], line}. 24 px rows, the keys at the right, submenus open beside it. Arrow keys, Enter and Escape work.
import { ref, onMounted, onUnmounted, nextTick } from "vue";
import { S } from "../../core/store.js";
import { Co } from "./ci.js";
defineOptions({ name: "Pop", inheritAttrs: false }); const p = defineProps(["at", "items", "label", "child"]), emit = defineEmits(["close", "back"]), el = ref(null), pos = ref({ left: "0px", top: "0px", visibility: "hidden" }), sub = ref(-1), subAt = ref(null); let from;
const list = () => [...el.value.querySelectorAll(":scope > button:not(:disabled)")];
onMounted(async () => {
  from = document.activeElement; await nextTick(); const b = el.value; if (!b) return; const w = b.offsetWidth, h = b.offsetHeight, a = p.at; let x = a.x, y = a.y; if (a.right !== undefined && x + w > a.w - 4) x = a.right - w; else if (a.end) x = a.x - w; if (a.up || (y + h > a.h - 4 && a.top !== undefined)) y = (a.top ?? y) - h;
  pos.value = { left: Math.max(4, Math.min(x, a.w - w - 4)) + "px", top: Math.max(4, Math.min(y, a.h - h - 4)) + "px" }; await nextTick(); el.value && (p.child ? list()[0] : el.value)?.focus({ preventScroll: true });
});
onUnmounted(() => { if (!p.child && (!document.activeElement || document.activeElement === document.body)) from?.focus?.({ preventScroll: true }); });
function openSub(i, e) { if (sub.value === i) return; const b = el.value, r = e.currentTarget, w = b.offsetWidth, l = parseFloat(pos.value.left), t = parseFloat(pos.value.top); subAt.value = { x: l + w - 2, right: l + 2, y: t + r.offsetTop - 5, w: p.at.w, h: p.at.h }; sub.value = i; }
function over(i, o, e) { e.currentTarget.focus({ preventScroll: true }); if (o.sub) openSub(i, e); else sub.value = -1; }
function key(e) {
  if (!el.value) return; const l = list(), i = l.indexOf(document.activeElement), k = e.key; if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); l[(i + (k === "ArrowDown" ? 1 : i < 0 ? 0 : -1) + l.length) % l.length]?.focus(); }
  else if (k === "ArrowRight" && l[i]?.dataset.sub) { e.preventDefault(); l[i].click(); } else if (k === "ArrowLeft" && p.child) { e.preventDefault(); emit("back"); } else if (k === "Tab") { e.preventDefault(); emit("close"); } else if (k === "Escape") return; e.stopPropagation();
}
function pick(o, i, e) { if (o.sub) return openSub(i, e); from?.focus?.({ preventScroll: true }); emit("close"); S.menu = null; o.do(); }
const back = () => { const b = el.value?.querySelectorAll(":scope > button")[p.items.slice(0, sub.value).filter((x) => !x.line).length]; sub.value = -1; b?.focus(); };
</script>
<template><div ref="el" class="menu mnu" role="menu" tabindex="-1" :aria-label="label" :style="pos" @keydown="key" @contextmenu.prevent>
    <template v-for="(o, i) in items" :key="i"><hr v-if="o.line" /><button v-else class="mi" role="menuitem" :class="{ op: sub === i }" :disabled="o.off" :data-sub="o.sub ? 1 : undefined" :aria-haspopup="o.sub ? 'menu' : undefined" @pointerenter="over(i, o, $event)" @click="pick(o, i, $event)"><span class="ck"><Co v-if="o.on" n="check" /></span><span class="lb">{{ o.t }}</span><span v-if="o.k" class="ky">{{ o.k }}</span><Co v-if="o.sub" n="right" :s="12" class="su" /></button></template></div>
  <Pop v-if="sub >= 0" :key="sub" child :at="subAt" :items="items[sub].sub" :label="items[sub].t" @close="emit('close')" @back="back" /></template>
<style scoped>
.mnu{min-width:180px;max-width:380px;z-index:46;padding:4px 0;border-radius:6px;font-size:13px;line-height:20px;outline:none!important;animation:none}
.mi{display:flex;align-items:center;height:24px;width:calc(100% - 8px);margin:0 4px;border-radius:4px;white-space:nowrap;outline:none!important;cursor:default}.mi:focus,.mi.op{background:var(--sel)}.mi:disabled{opacity:1;color:var(--t3)}.ck{width:22px;height:auto;border:0;display:grid;place-items:center;flex:none;color:var(--t2)}.ck .ci{font-size:14px}.lb{flex:1;padding-right:26px;overflow:hidden;text-overflow:ellipsis}.ky{padding:0 18px 0 6px;font-size:12px;color:var(--t3)}.su{margin-right:8px;color:var(--t3)}.mnu hr{margin:4px 0}
</style>
