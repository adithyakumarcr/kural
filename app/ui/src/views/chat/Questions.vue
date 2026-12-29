<script setup>
// A question with a list to choose from, or several questions one after the other: "1 of 3".
import { computed, ref, nextTick } from "vue"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js";
const p = defineProps({ it: Object, c: Object }), root = ref(null), at = ref(0), picks = ref(p.it.qs.map(() => [])), q = computed(() => p.it.qs[at.value]), last = computed(() => at.value === p.it.qs.length - 1), mine = computed(() => picks.value[at.value]);
const toggle = (t) => { const l = mine.value; picks.value[at.value] = q.value.many ? (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]) : [t]; };
const next = async () => { if (last.value) return A.pickAnswers(p.c, p.it.id, Object.fromEntries(p.it.qs.map((x, i) => [x.q, x.many ? picks.value[i] : picks.value[i][0]]))); at.value++; await nextTick(); root.value?.querySelector(".op")?.focus(); };
const key = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...root.value.querySelectorAll(".op")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); };
</script>
<template>
  <div ref="root" class="qs"><div class="t14"><Txt :t="q.q" /></div>
    <div class="ops" :role="q.many ? 'group' : 'radiogroup'" :aria-label="q.q" @keydown="key"><button v-for="o in q.opts" :key="o.t" class="row op" :role="q.many ? 'checkbox' : 'radio'" :aria-checked="mine.includes(o.t)" @click="toggle(o.t)"><span v-if="q.many" class="ck" :class="{ on: mine.includes(o.t) }"><Ic n="check" :s="12" /></span><span v-else class="rd" :class="{ on: mine.includes(o.t) }" /><span class="tx"><Txt :t="o.t" /><Txt v-if="o.s" class="s3" :t="o.s" /></span></button></div>
    <div class="do"><span v-if="it.qs.length > 1" class="s3 n">{{ at + 1 }} of {{ it.qs.length }}</span><button v-if="at" class="btn q" @click="at--">Back</button><button class="btn" :disabled="!mine.length" @click="next">{{ last ? "Send" : "Next" }}</button><button v-if="it.buttons?.some((x) => x[1] === 'skip')" class="btn q" title="The AI decides and says what it chose" @click="A.answer(c, it.id, 'skip')">Skip</button></div></div>
</template>
<style scoped>.qs{display:grid;gap:8px}.ops{display:grid;margin-left:-8px;font-size:13px;line-height:20px;max-width:480px}.op{align-items:flex-start}.op>:first-child{margin-top:3px}.tx{display:grid;min-width:0;overflow-wrap:anywhere}.do{align-items:center}.n{font-size:13px;margin-right:4px}</style>
