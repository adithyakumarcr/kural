<script setup>
// What is behind "Worked 41 s": every step, with the files as links. Owner: chat
import { reactive } from "vue"; import { base, files, repoOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js"; import Output from "./Output.vue";
defineProps({ l: Array }); const open = reactive({}), result = (i) => (i.state === "run" ? "running" : i.off ? "stopped" : i.out.map((o) => String(o.s ?? o).match(/\d+ (passed|failed)[^.]*/)?.[0]?.replace(/ in .*/, "").replace(/^(\d+) passed$/, "$1 tests passed")).filter(Boolean).at(-1) || (i.state === "err" ? "failed" : "done"));
</script>
<template>
  <div class="steps"><template v-for="(i, j) in l" :key="j">
      <div v-if="i.k === 'step'"><Txt :t="i.t" /><div v-if="i.f?.length && !(i.f.length === 1 && i.t.includes(base(i.f[0])))" class="fs"><component :is="files[f] ? 'button' : 'span'" v-for="f in i.f" :key="f" class="mono" :class="{ link: files[f] }" :title="files[f] ? 'Open ' + f : undefined" @click="files[f] && A.openFile(f)">{{ base(f) }}</component></div></div>
      <template v-else-if="i.k === 'files'"><div v-for="[f, a, r] in i.f" :key="f" class="ch"><component :is="files[f] ? 'button' : 'span'" class="mono" :class="{ link: files[f] }" :title="files[f] ? 'Open ' + f : undefined" @click="files[f] && A.openFile(f)">{{ base(f) }}</component><span>{{ repoOf(f) }}</span><span class="good">+{{ a }}</span><span v-if="r" class="bad">−{{ r }}</span></div></template>
      <div v-else><button class="tg" :aria-expanded="!!open[j]" :disabled="!i.out.length" @click="open[j] = !open[j]"><span class="mono">{{ i.cmd }}</span><span>{{ i.repo }}, {{ result(i) }}</span><Ic v-if="i.out.length" :n="open[j] ? 'chevron' : 'right'" :s="12" /></button><Output v-if="open[j]" :out="i.out" /></div></template></div>
</template>
<style scoped>
.steps{color:var(--t3);font-size:13px;line-height:20px;padding:8px 0 0 12px;margin-left:2px;border-left:1px solid var(--line);display:grid;gap:4px}.steps :deep(.mono){font-size:12px}.fs{display:flex;flex-wrap:wrap;gap:0 12px}.ch{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.tg{display:flex;align-items:center;gap:8px;border-radius:4px;max-width:100%}.tg:hover:not(:disabled){color:var(--t1)}.tg:disabled{opacity:1}
</style>
