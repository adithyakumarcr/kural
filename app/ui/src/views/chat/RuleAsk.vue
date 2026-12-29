<script setup>
// "Keep this as a rule?" under an answer: Kural noticed that he says the same thing again. At most once in a chat, and nothing is kept without his yes.
import { ref } from "vue"; import * as A from "../../core/actions.js"; import { toRules } from "../../core/rules.js";
const p = defineProps({ it: Object, c: Object }), busy = ref(false), say = async (yes) => { busy.value = true; await A.act("rules.answer", { chat: p.c.id, item: p.it.id, yes }); busy.value = false; };
</script>
<template>
  <div v-if="it.done === 'yes'" class="s3 sm">Kept as a rule: {{ it.t }} <button class="btn q" @click="toRules()">Rules</button></div>
  <div v-else-if="!it.done" class="rq" role="group" aria-label="Keep this as a rule?"><span class="grow"><span class="s2">Keep this as a rule?</span> {{ it.t }}</span><span class="do"><button class="btn" :disabled="busy" @click="say(true)">Keep it</button><button class="btn q" :disabled="busy" @click="say(false)">No</button></span></div>
</template>
<style scoped>.rq{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:8px 8px 8px 12px;border-radius:8px;background:var(--fill)}.rq .grow{flex:1 1 260px}.do{display:flex;gap:4px}.sm{font-size:12px;line-height:24px}.sm .btn{height:24px;font-size:12px}</style>
