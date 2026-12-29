<script setup>
// What a "/name" in the words stands for, over the box: he may change it for this one message. Every key counts at once, so nothing gets lost.
// {places} are gone through with Tab, Enter goes back to the message. What he puts into one place goes into every other one of that name.
import { computed, nextTick, onMounted, ref } from "vue"; import { S } from "./store.js"; import { useFloat } from "./native.js"; import { places, next } from "./shortcuts.js";
const p = defineProps({ chip: { type: Object, required: true }, down: Boolean }), emit = defineEmits(["change", "close"]), box = ref(null), root = ref(null); let at = null;      // at: the place he is filling in {name, from, rest: letters behind it}
const text = computed(() => String(p.chip.data || "")), left = computed(() => (p.chip.fill ? places(text.value).length : 0)), own = computed(() => S.shortcuts.list.find((s) => s.name === p.chip.t)), other = computed(() => !!own.value && own.value.text !== text.value);
useFloat(computed(() => true));
const put = (data) => emit("change", { ...p.chip, data });
function pick(x) { const b = box.value; at = { name: x.name, from: x.from, rest: b.value.length - x.to }; b.setSelectionRange(x.from, x.to); }
/** The same words into the other places of this name. */
async function same() {
  const b = box.value, a = at; at = null; if (!a) return; const said = b.value.slice(a.from, b.value.length - a.rest); if (b.value.length < a.from + a.rest || !said.trim() || said === a.name || !b.value.includes(a.name)) return; const here = b.selectionEnd, before = b.value.slice(0, a.from).split(a.name).length - 1;
  put(b.value.replaceAll(a.name, () => said)); await nextTick(); const n = here + before * (said.length - a.name.length); if (box.value) b.setSelectionRange(n, n);
}
async function go(back) { await same(); const b = box.value; if (!b) return; const x = p.chip.fill && next(b.value, back ? b.selectionStart : b.selectionEnd, back); if (x) pick(x); else emit("close", true); }
async function key(e) {
  if (e.isComposing) return;
  if (e.key === "Tab") { if (!p.chip.fill && !e.shiftKey) return; e.preventDefault(); await go(e.shiftKey); }
  else if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); await same(); emit("close", true); }
}
const back = async () => { put(own.value.text); await nextTick(); start(); };
function start() { const b = box.value; if (!b) return /* he closed it, or wrote on, before it stood */; b.focus({ preventScroll: true }); const x = p.chip.fill && next(b.value, 0); if (x) pick(x); else b.setSelectionRange(b.value.length, b.value.length); }
onMounted(() => nextTick(start));
const out = (e) => { if (!root.value?.contains(e.relatedTarget) && document.hasFocus()) emit("close", false); };
</script>
<template>
  <div ref="root" class="menu pop scard" :class="{ down }" role="dialog" :aria-label="`What /${chip.t} stands for`" @focusout="out">
    <div class="hd"><b class="ell">/{{ chip.t }}</b><span class="s3">For this message only</span></div>
    <textarea ref="box" class="field mono" :value="text" rows="1" maxlength="20000" :aria-label="`The text of /${chip.t}`" spellcheck="false" @input="put($event.target.value)" @keydown="key" />
    <div class="ft2"><span class="s3 grow">{{ left ? "Tab goes to the next place" : "" }}</span><button v-if="other" type="button" class="btn q" @click="back">As it was</button><button type="button" class="btn" @click="emit('close', true)">Done</button></div></div>
</template>
<style scoped>
.pop{left:-1px;right:-1px;bottom:calc(100% + 5px);max-width:none;padding:10px 12px;display:grid;gap:8px;cursor:default;white-space:normal}.pop.down{bottom:auto;top:calc(100% + 5px)}.hd,.ft2{display:flex;align-items:center;gap:8px;min-width:0}.hd b{font-weight:500}.ft2{min-height:28px}
textarea{field-sizing:content;min-height:44px;max-height:min(260px,36vh);line-height:20px;resize:none}
</style>
