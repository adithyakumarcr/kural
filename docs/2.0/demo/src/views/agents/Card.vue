<script setup>
// One card of the Board: text and a line below it. A click opens the chat. Owner: agents
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Txt } from "../../parts/index.js"; import Wants from "./Wants.vue"; import { filter, hold } from "./cards.js";
const p = defineProps({ x: Object }), it = computed(() => p.x.split), bad = computed(() => it.value?.parts.filter((y) => /fail|dead|stopped/.test(y.state)) || []), many = computed(() => filter.value === "all" && S.projects.length > 1);
// an answer: the card says what he chose. Open, Review and Answer only lead to the chat
const say = (t, run) => { if (!/^(Open|Review|Answer)/.test(t)) hold(p.x, t === "Stop" ? "Stopped" : `You chose: ${t}`); run(); };
const open = (e) => { if (!e.target.closest("button,a")) p.x.open(); };
</script>
<template>
  <article class="card hidhost" @click="open"><div v-if="many" class="t12 s3">{{ S.projects.find((y) => y.id === x.c.project)?.name }}</div>
    <div class="h"><button class="ti" @click="x.open()">{{ x.title }}</button><button v-if="x.stop" class="btn q hid" :title="'Stop ' + x.title" @click="say('Stop', x.stop)">Stop</button></div>
    <div v-if="x.names" class="t12 s3"><div v-for="t in x.names" :key="t" class="ell">{{ t }}</div></div>
    <div v-if="x.text" class="st" :class="{ s2: x.col !== 'ask' || it, s3: x.held }"><span v-if="x.slashes.length" class="sl"><i v-for="(s, i) in x.slashes" :key="i" class="slash" :class="s" /></span><Txt :t="x.text" /></div>
    <div v-if="x.tone" class="bad">{{ x.tone }}</div><div v-if="x.more" class="s3">{{ x.more }}</div>
    <template v-if="it"><Wants :c="x.c" :parts="it.parts" bare @chose="(t) => hold(x, `You chose: ${t}`)" /><div v-for="y in bad" :key="y.n" class="q1"><span>{{ y.state === "stopped" ? `${y.n} stopped${A.cut(y) ? " by itself" : ""}. The work so far is kept.` : `${y.n}: ${y.why}` }}</span><div class="do"><button class="btn" @click="say(y.state === 'stopped' ? 'Continue' : 'Try again', () => A.answerPart(x.c, y, y.state === 'stopped' ? 'ag-on' : 'ag-again'))">{{ y.state === "stopped" ? "Continue" : "Try again" }}</button><button class="btn" @click="say('Leave it out', () => A.answerPart(x.c, y, 'ag-out'))">Leave it out</button></div></div></template>
    <div v-if="x.acts.length" class="do"><button v-for="[t, run] in x.acts" :key="t" class="btn" @click="say(t, run)">{{ t }}</button></div></article>
</template>
<style scoped>
.card{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;padding:12px 16px;border-bottom:1px solid var(--line);cursor:pointer;transition:background .1s}.card:hover{background:var(--hov)}
.h{display:flex;align-items:flex-start;gap:8px;min-width:0}.ti{align-self:stretch;flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere}.h .btn{height:24px;margin:-2px -8px -2px 0}.st{display:flex;gap:11px;overflow-wrap:anywhere}.sl{display:flex;gap:3px;align-items:center;height:20px;flex:none}.sl .slash{margin:0 0 0 2px}.sl .new{margin-right:1px}
.do{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.card :deep(.bare){margin-top:4px}.card :deep(.bare .do){margin-top:0}.q1{display:grid;gap:8px;margin-top:4px}.q1 .do{margin-top:0}
</style>
