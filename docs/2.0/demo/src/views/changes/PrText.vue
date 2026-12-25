<script setup>
// A pull request as the team gets it. S.dialog = {name: "pr", chat, it, repo}
import { computed, nextTick, ref } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js";
const d = S.dialog, c = S.chats.find((x) => x.id === d.chat), it = c?.items.find((i) => i.id === d.it), x = it?.list.find((y) => y.repo === d.repo), t = computed(() => x && A.prText(c, it, x)), opened = ref(false), typing = ref(false), item = ref(""), box = ref(null);
const link = () => { item.value = it.item || ""; typing.value = true; nextTick(() => box.value?.focus()); }, set = () => { const n = item.value.match(/\d+/)?.[0]; it.item = n || ""; typing.value = false; };
</script>
<template>
  <div v-if="t" class="pt"><h1>{{ t.title }}</h1><div class="s3">{{ d.repo }}, pull request {{ x.n }}</div>
    <div class="fa"><span class="s3">Branch</span><span>{{ t.from }} into {{ t.to }}</span>
      <span class="s3">Work item</span><form v-if="typing" class="flex" @submit.prevent="set"><input ref="box" v-model="item" class="field" inputmode="numeric" placeholder="Number" aria-label="Number of the work item" @keydown.esc.stop.prevent="typing = false" /><button class="btn" type="submit">Link</button></form><span v-else><template v-if="it.item">#{{ it.item }}</template><button class="link" @click="link">{{ it.item ? "Change" : "Link one" }}</button></span>
      <template v-if="x.log || x.state === 'running'"><span class="s3">Pipeline</span><span><span :class="{ bad: x.state === 'failed' }">{{ x.state === "running" ? "running" : x.state === "failed" ? x.text.replace(/^pipeline | in the pipeline$/, "") : "passed" }}</span><button v-if="x.log" class="link" @click="S.dialog = { name: 'log', repo: x.repo, n: x.n, lines: [...x.log], back: { ...d } }">Open log</button></span></template></div>
    <section v-for="[h, l] in t.parts" :key="h"><b>{{ h }}</b><div v-for="(y, i) in l" :key="i" class="s2">{{ y }}</div></section>
    <div class="ft"><button class="link" @click="opened = true">Open in Azure DevOps</button><div v-if="opened" class="s3" role="status">Open in your browser: {{ t.url }}</div></div></div>
</template>
<style scoped>.pt{width:min(520px,calc(100vw - 120px));max-width:100%}h1{padding-right:40px}section{margin-top:16px;display:grid;gap:2px;overflow-wrap:anywhere}.fa{display:grid;grid-template-columns:auto 1fr;gap:0 24px;margin-top:16px;line-height:28px}.fa .link{margin-left:12px}.fa .link:first-child{margin-left:0}.fa .field{width:100px}.ft{margin-top:24px;display:grid;gap:4px;justify-items:start;overflow-wrap:anywhere}</style>
