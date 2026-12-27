<script setup>
// A question with a list to choose from, or several questions one after the other: "1 of 3". What he types in the chat box counts as his own answer. Owner: chat
import { computed, ref, watch, nextTick } from "vue"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js";
const p = defineProps({ it: Object, c: Object }), root = ref(null), at = computed({ get: () => p.it.at || 0, set: (v) => (p.it.at = v) }), q = computed(() => p.it.qs[at.value]), last = computed(() => at.value === p.it.qs.length - 1);
const picks = computed(() => (p.it.picks ||= p.it.qs.map(() => []))), mine = computed(() => picks.value[at.value]), own = computed(() => mine.value.filter((x) => !q.value.opts.some(([t]) => t === x)));
const toggle = (t) => { const l = mine.value; if (q.value.many) picks.value[at.value] = l.includes(t) ? l.filter((x) => x !== t) : [...l, t]; else picks.value[at.value] = [t]; };
const next = async () => { if (last.value) return A.pickAnswers(p.c, p.it, picks.value.map((x) => [...x])); at.value++; await nextTick(); root.value?.querySelector(".op")?.focus(); };
watch(() => p.it.own, (w) => { if (!w) return; picks.value[at.value] = q.value.many ? [...mine.value, w] : [w]; p.it.own = ""; }, { immediate: true });
const key = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...root.value.querySelectorAll(".op")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); };
</script>
<template>
  <div ref="root" class="qs"><div class="t14">{{ q.t }}</div>
    <div class="ops" :role="q.many ? 'group' : 'radiogroup'" :aria-label="q.t" @keydown="key"><button v-for="[t, s] in q.opts" :key="t" class="row op" :role="q.many ? 'checkbox' : 'radio'" :aria-checked="mine.includes(t)" @click="toggle(t)"><span v-if="q.many" class="ck" :class="{ on: mine.includes(t) }"><Ic n="check" :s="12" /></span><span v-else class="rd" :class="{ on: mine.includes(t) }" /><span class="ell">{{ t }}</span><span v-if="s" class="s3 ell">{{ s }}</span></button>
      <button v-for="t in own" :key="t" class="row op" :role="q.many ? 'checkbox' : 'radio'" aria-checked="true" @click="toggle(t)"><span v-if="q.many" class="ck on"><Ic n="check" :s="12" /></span><span v-else class="rd on" /><span class="ell">{{ t }}</span></button></div>
    <div class="do"><span v-if="it.qs.length > 1" class="s3 n">{{ at + 1 }} of {{ it.qs.length }}</span><button v-if="at" class="btn q" @click="at--">Back</button><button class="btn" :disabled="!mine.length" @click="next">{{ last ? "Send" : "Next" }}</button></div></div>
</template>
<style scoped>.qs{display:grid;gap:8px}.ops{display:grid;margin-left:-8px;font-size:13px;line-height:20px;max-width:480px}.do{align-items:center}.n{font-size:13px;margin-right:4px}</style>
