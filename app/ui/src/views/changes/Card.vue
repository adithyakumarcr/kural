<script setup>
// One card of the Board: text and a line below it. A click opens the chat, or its changes when they wait for him.
import { computed } from "vue"; import { S } from "../../core/store.js"; import { Txt } from "../../parts/index.js"; import { close, filter, hold } from "./cards.js";
const p = defineProps({ x: Object }), many = computed(() => filter.value === "all" && S.projects.length > 1);
// an answer: the card says what he chose. Open and Answer only lead to the chat
const say = (t, run) => { if (!/^(Open|Answer)$/.test(t)) hold(p.x, t === "Stop" ? "Stopped" : `You chose: ${t}`); run(); };
const open = (e) => { if (!e.target.closest("button,a")) p.x.open(); };
</script>
<template>
  <article class="card hidhost" @click="open"><div v-if="many" class="t12 s3">{{ S.projects.find((y) => y.id === x.c.project)?.name }}</div>
    <div class="h"><button class="ti" @click="x.open()">{{ x.title }}</button><button v-if="x.stop" class="btn q hid" :title="'Stop ' + x.title" @click="say('Stop', x.stop)">Stop</button><button v-if="x.col === 'review' && !x.held" class="btn q hid" :title="'Put ' + x.title + ' in Done'" @click="close(x.c)">Done</button></div>
    <div v-if="x.names" class="t12 s3"><div v-for="(t, i) in x.names" :key="i" class="ell">{{ t }}</div></div>
    <div v-if="x.text" class="st" :class="{ s2: x.col !== 'ask', s3: x.held }"><span v-if="x.slashes.length" class="sl"><i v-for="(s, i) in x.slashes" :key="i" class="slash" :class="s" /></span><Txt :t="x.text" /></div>
    <div v-if="x.more" class="s3 mo"><Txt :t="x.more" /></div>
    <div v-if="x.acts.length" class="do"><button v-for="[t, run] in x.acts" :key="t" class="btn" @click="say(t, run)">{{ t }}</button></div></article>
</template>
<style scoped>
.card{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;padding:12px 16px;border-bottom:1px solid var(--line);cursor:pointer;transition:background .1s}.card:hover{background:var(--hov)}
.h{display:flex;align-items:flex-start;gap:8px;min-width:0}.ti{align-self:stretch;flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere}.h .btn{height:24px;margin:-2px -8px -2px 0}.st{display:flex;gap:11px;overflow-wrap:anywhere}.sl{display:flex;gap:3px;align-items:center;height:20px;flex:none}.sl .slash{margin:0 0 0 2px}.sl .new{margin-right:1px}.mo{overflow-wrap:anywhere}
.do{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.do .btn{max-width:100%;overflow:hidden;text-overflow:ellipsis;display:block}
</style>
