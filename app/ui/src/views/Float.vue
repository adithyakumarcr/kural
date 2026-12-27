<script setup>
// A window that floats over the page he is on: Settings and Manage project. Esc (core/keys.js), its X or a click beside it closes it,
// and he is where he was. The focus comes in, and goes back to what had it.
import { nextTick, onBeforeMount, onMounted, onUnmounted, ref } from "vue"; import { S } from "../core/store.js"; import * as A from "../core/actions.js";
defineProps({ label: String, width: { type: Number, default: 880 } });
const box = ref(null), had = ref(false), page = () => box.value?.querySelector(".page");
// out of a field first: the next Esc closes the window
const esc = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !S.dialog && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) page()?.focus({ preventScroll: true }); };
let was = null; onBeforeMount(() => { was = document.activeElement; });
onMounted(() => { addEventListener("keydown", esc); nextTick(() => S.dialog || box.value?.contains(document.activeElement) || page()?.focus({ preventScroll: true })); });
onUnmounted(() => { removeEventListener("keydown", esc); nextTick(() => document.activeElement === document.body && was?.isConnected && was.focus({ preventScroll: true })); });
</script>
<template>
  <div class="veil" :class="{ off: S.dialog }" :style="{ zoom: S.held ? S.held / S.look.size : null }" @pointerdown.self="had = !!S.menu" @mousedown.self.prevent="had ? (S.menu = null) : A.back()"><div ref="box" class="flt" :style="{ width: `min(${width}px,100%)` }" role="dialog" aria-modal="true" :aria-label="label" :inert="!!S.dialog"><slot /></div></div>
</template>
<style scoped>
.veil{position:absolute;inset:0;z-index:40;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);place-items:center;padding:24px;background:rgb(0 0 0/.4);container-type:size;animation:fade .16s}.veil.off{background:none}
.flt{height:min(580px,100%);display:flex;overflow:clip;background:var(--work);border:1px solid var(--line2);border-radius:10px;box-shadow:0 16px 48px rgb(0 0 0/.45);animation:up .16s var(--ease)}
</style>
<style>:root[data-theme="light"] .veil:not(.off){background:rgb(20 30 32/.22)}:root[data-theme="light"] .flt{box-shadow:0 16px 48px rgb(0 0 0/.16)}
.flt header{flex:none;display:flex;align-items:center;gap:8px;height:56px;padding:0 14px 0 32px}.flt header h1{flex:1;min-width:0}.flt .page{width:auto;margin:0;padding:4px 32px 32px}
@container (max-width:640px){.flt header{padding-left:16px;height:48px}.flt .page{padding:0 16px 24px}}
</style>
