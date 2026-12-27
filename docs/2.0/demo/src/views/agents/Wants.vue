<script setup>
// Agents that wait for an answer. The same question of several agents stands here once. Used in a split and on the Board. Owner: agents
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Txt } from "../../parts/index.js";
const emit = defineEmits(["chose"]), p = defineProps({ c: Object, parts: Array, bare: Boolean });
const groups = computed(() => { const l = []; for (const x of p.parts.filter((y) => y.state === "ask")) { const cmd = /wants to run/.test(x.why) ? x.need : "", g = cmd && l.find((y) => y.cmd === cmd); if (g) g.l.push(x); else l.push({ cmd, l: [x] }); } return l.map((g) => ({ ...g, t: g.l.length > 1 ? `${g.l.length} agents want to run \`${g.cmd}\`.` : g.l[0].why })); });
const proj = computed(() => S.projects.find((x) => x.id === p.c.project)?.name);
const say = (g, key) => { emit("chose", { "ag-allow": "Allow", "ag-always": `Always allow ${g.cmd}`, "ag-no": "No", "ag-out": "Leave it out" }[key]); for (const x of [...g.l]) A.answerPart(p.c, x, key); if (!p.bare) A.focusBox(true); };
</script>
<template><div v-for="g in groups" :key="g.t" :class="bare ? 'bare' : 'asks'"><Txt :t="g.t" /><div class="do"><button class="btn" @click="say(g, 'ag-allow')">Allow</button><template v-if="g.cmd"><button class="btn" @click="say(g, 'ag-always')" :title="'In ' + proj">Always allow {{ g.cmd }}</button><button class="btn" @click="say(g, 'ag-no')">No</button></template><button v-else class="btn" @click="say(g, 'ag-out')">Leave it out</button></div></div></template>
<style scoped>.bare{display:grid;gap:8px}.do{display:flex;gap:8px;flex-wrap:wrap}</style>
