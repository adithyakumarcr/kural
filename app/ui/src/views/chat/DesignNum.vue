<script setup>
// A number one changes in four ways: type it, the arrow keys (Shift: ten at once), pull its sign sideways, or words like 50%. It counts at once.
import { computed, ref, watch } from "vue"; import { parse } from "../../core/marks.js";
const p = defineProps({ v: null, label: String, side: String, title: String, min: { type: Number, default: -Infinity }, max: { type: Number, default: Infinity }, step: { type: Number, default: 1 }, words: Boolean, off: Boolean, bare: Boolean, strong: Boolean, corner: Boolean }), emit = defineEmits(["set"]);
const box = ref(null), text = ref(""), here = ref(false), bad = ref(false), show = (v) => (v === null || v === undefined ? "" : typeof v === "number" ? String(Math.round(v * 100) / 100) : v); let g = {}, start = null, then = 0;
watch(() => p.v, (v) => { if (!here.value || parse(text.value, p) !== v) text.value = show(v); }, { immediate: true });
const SIGN = { x: "M1.5 2v8M10.5 2v8M4 6h4", y: "M2 1.5h8M2 10.5h8M6 4v4", l: "M2 1.5v9M5 6h5", r: "M10 1.5v9M2 6h5", t: "M1.5 2h9M6 5v5", b: "M1.5 10h9M6 2v5", g: "M1 2.5h3v7H1zM8 2.5h3v7H8z" }, sign = computed(() => (p.corner ? "M2 10V6a4 4 0 0 1 4-4h4" : SIGN[p.side]));
const put = (v) => { if (v !== null && v !== p.v) emit("set", v, g); }, typed = () => { const v = parse(text.value, p); bad.value = v === null && text.value.trim() !== ""; if (v !== null) put(v); };
function by(d, e) { const n = typeof p.v === "number" ? p.v : parseFloat(p.v) || 0, u = typeof p.v === "string" ? p.v.replace(/^[-\d.]+/, "") : "", s = p.step * (e.shiftKey ? 10 : e.altKey && p.step === 1 ? 0.1 : 1), v = Math.min(p.max, Math.max(p.min, Math.round((n + d * s) * 100) / 100)); if (p.v === "auto") return; put(u ? v + u : v); text.value = u ? v + u : show(v); bad.value = false; }
function key(e) {
  if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); if (Date.now() - then > 800) g = {}; then = Date.now(); by(e.key === "ArrowUp" ? 1 : -1, e); requestAnimationFrame(() => box.value?.select()); }
  else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); text.value = show(p.v); bad.value = false; box.value.select(); g = {}; }
  else if (e.key === "Escape" && JSON.stringify(start) !== JSON.stringify(p.v) && start !== null) { e.preventDefault(); e.stopPropagation(); emit("set", start, g); text.value = show(start); bad.value = false; requestAnimationFrame(() => box.value?.select()); }
}
const enter = () => { here.value = true; g = {}; start = p.v; requestAnimationFrame(() => document.activeElement === box.value && box.value.select()); }, leave = () => { here.value = bad.value = false; text.value = show(p.v); };
function pull(e) {
  if (e.button || p.off) return; e.preventDefault(); const at = e.clientX, from = typeof p.v === "number" ? p.v : parseFloat(p.v) || 0, h = {}, el = e.currentTarget; let far = false; el.setPointerCapture(e.pointerId);
  const mv = (x) => { const d = x.clientX - at; if (!far && Math.abs(d) < 3) return; far = true; const k = p.step === 1 ? (x.shiftKey ? 5 : x.altKey ? 0.1 : 0.5) : p.step / 12, v = Math.round((from + d * k) / (x.altKey && p.step === 1 ? 0.1 : p.step)) * (x.altKey && p.step === 1 ? 0.1 : p.step); g = h; put(Math.min(p.max, Math.max(p.min, Math.round(v * 100) / 100))); };
  const end = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); if (!far) box.value?.focus(); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}
</script>
<template>
  <span class="field num" :class="{ off, bare, bad: bad }" :title="title"><span v-if="label || sign" class="sg" :class="{ strong }" @pointerdown="pull"><svg v-if="sign" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><path :d="sign" /></svg><template v-else>{{ label }}</template></span><input ref="box" v-model="text" :aria-label="title" :disabled="off" :placeholder="v === null || v === undefined ? 'mixed' : ''" spellcheck="false" autocomplete="off" @input="typed" @keydown="key" @focus="enter" @blur="leave" /></span>
</template>
<style scoped>
.num{flex:1;padding:0 6px 0 0;gap:0;min-width:0;max-width:86px}.num input{width:100%;text-overflow:ellipsis}.sg{width:24px;height:100%;display:grid;place-items:center;flex:none;color:var(--t3);font-size:12px;cursor:ew-resize;touch-action:none;user-select:none}.sg:hover{color:var(--t1)}.sg.strong{font-weight:600}.off{opacity:.4}.off .sg{cursor:default}.bare{padding-right:2px}.bare .sg{width:16px}.bare input{font-size:12px;text-overflow:clip}.num.bad{border-color:var(--bad)}
</style>
