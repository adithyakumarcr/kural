<script setup>
// The 1 px line between two parts. Drag it, or focus it and use the arrow keys. Double click: back to the normal size.
import { ref } from "vue";
import { scaleOf } from "./util.js";
const p = defineProps({ modelValue: Number, dir: { default: "x" }, sign: { default: 1 }, min: { default: 160 }, max: { default: 600 }, normal: Number, label: String }), emit = defineEmits(["update:modelValue"]), on = ref(false);
const set = (v) => emit("update:modelValue", Math.round(Math.min(p.max, Math.max(p.min, v))));
function down(e) {
  if (e.button) return; e.preventDefault(); const el = e.currentTarget, k = scaleOf(document.querySelector(".vsc")), s = p.dir === "x" ? e.clientX : e.clientY, v = Math.min(p.max, p.modelValue); on.value = true; el.setPointerCapture(e.pointerId);
  el.onpointermove = (m) => set(v + (((p.dir === "x" ? m.clientX : m.clientY) - s) / k) * p.sign); el.onpointerup = el.onpointercancel = () => { on.value = false; el.onpointermove = el.onpointerup = el.onpointercancel = null; };
}
function key(e) { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); set(p.modelValue + d * 16 * p.sign); } }
</script>
<template><div class="drag" :class="[dir, { on }]" role="separator" tabindex="0" :aria-label="label" :aria-orientation="dir === 'x' ? 'vertical' : 'horizontal'" :aria-valuenow="modelValue" @pointerdown="down" @dblclick="set(normal)" @keydown="key"><i /></div></template>
<style scoped>
.drag{flex:none;position:relative;touch-action:none;background:var(--line);z-index:8;outline:none!important}.x{width:1px;cursor:col-resize}.y{height:1px;cursor:row-resize}.drag i{position:absolute;opacity:0;background:var(--t3);transition:opacity .1s .15s}.x i{inset:0 -2px;cursor:col-resize}.y i{inset:-2px 0;cursor:row-resize}.drag:hover i,.on i,.drag:focus-visible i{opacity:1}
</style>
