<script setup>
// Owner: code-side. The small input of VS Code in the middle at the top: choose from a list, or type a name. o: {hint, value, items:[{t, d, n, do}], ok(text), note}
import { ref, computed, onMounted, watch, nextTick } from "vue";
import { Co } from "./ci.js";
const p = defineProps(["o"]), emit = defineEmits(["close"]), q = ref(p.o.value || ""), box = ref(null), i = ref(Math.max(0, (p.o.items || []).findIndex((x) => x.d === "current"))), err = ref("");
const list = computed(() => (p.o.items || []).filter((x) => p.o.ok || x.t.toLowerCase().includes(q.value.trim().toLowerCase()))); watch(q, () => { i.value = 0; err.value = ""; }); onMounted(() => { box.value.focus(); box.value.select(); show(); }); const ls = ref(null), show = () => nextTick(() => ls.value?.querySelector(".on")?.scrollIntoView({ block: "nearest" })); watch(i, show);
function take(x) { emit("close"); x.do(); }
function key(e) { const n = list.value.length; if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n) i.value = (i.value + (e.key === "ArrowDown" ? 1 : -1) + n) % n; } else if (e.key === "Enter") { e.preventDefault(); if (p.o.ok) { const r = p.o.ok(q.value.trim()); if (r) err.value = r; else emit("close"); } else if (list.value[i.value]) take(list.value[i.value]); } else if (e.key === "Escape") { e.preventDefault(); emit("close"); p.o.back?.(); } e.stopPropagation(); }
</script>
<template><div class="menu qk" data-vs role="dialog" :aria-label="o.hint"><div class="fld" :class="{ bad: err }"><input ref="box" v-model="q" :placeholder="o.hint" :aria-label="o.hint" spellcheck="false" @keydown="key" @blur="emit('close')" /></div><p v-if="err || o.note" class="nt" :class="{ bad: err }">{{ err || o.note }}</p>
  <div v-if="!o.ok" ref="ls" class="ls scroll"><button v-for="(x, j) in list" :key="x.t" class="it1" :class="{ on: i === j }" @pointerdown.prevent @pointerenter="i = j" @click="take(x)"><Co v-if="x.n" :n="x.n" /><span class="ell">{{ x.t }}</span><small v-if="x.d" class="ell">{{ x.d }}</small></button><p v-if="!list.length" class="nt">No matching results</p></div></div></template>
<style scoped>
.qk{position:absolute;left:50%;top:0;transform:translateX(-50%);width:min(600px,calc(100% - 24px));max-width:none;z-index:44;border-top:0;border-radius:0 0 6px 6px;padding:6px;animation:none}.nt{padding:6px 6px 2px;font-size:12px;line-height:16px;color:var(--t2)}.nt.bad{color:var(--bad)}.ls{max-height:300px;margin-top:4px}.it1{display:flex;align-items:center;gap:6px;height:24px;width:100%;padding:0 8px;border-radius:4px;min-width:0}.it1.on{background:var(--sel)}.it1 small{color:var(--t3);font-size:12px;margin-left:4px}.fld{background:var(--fill)}
</style>
