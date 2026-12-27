<script setup>
// What is behind "Worked 41 s": every step, with the files as links.
import { reactive, inject } from "vue"; import { base, repoOf, repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js"; import Output from "./Output.vue"; import Picture from "./Picture.vue"; import { result } from "./result.js"; import { kept } from "./kept.js";
const p = defineProps({ l: Array }), open = kept("steps " + p.l[0].id, () => reactive({}));
// pictures that were read, written or changed: seen small in their step
const chat = inject("chat", null), pics = (i) => (chat ? [...new Set(i.k === "step" ? [...(i.f || []), ...(i.w || [])] : (i.f || []).map((x) => x[0]))].filter((f) => /\.(png|jpe?g|gif|webp|svg)$/i.test(f)).slice(0, 6) : []);
const load = (path) => () => A.call("chat.picture", { id: chat.value.id, path });
</script>
<template>
  <div class="steps"><template v-for="i in l" :key="i.id">
      <div v-if="i.k === 'think'" class="th">{{ i.t.replace(/\*\*|^#+ /gm, "").trim() }}</div>
      <div v-else-if="i.k === 'step'"><Txt :t="i.t" /><div v-if="i.f?.length && !(i.f.length === 1 && i.t.includes(base(i.f[0])))" class="fs"><button v-for="f in i.f" :key="f" class="mono link" :title="'Open ' + f" @click="A.openFile(f)">{{ base(f) }}</button></div>
        <div v-if="i.w?.length" class="fs"><span>Changed</span><button v-for="f in i.w" :key="f" class="mono link" :title="'Open ' + f" @click="A.openFile(f)">{{ base(f) }}</button></div>
        <div v-for="(x, n) in i.cmds || []" :key="n" class="ch"><span class="mono">{{ x.cmd }}</span><span>{{ repoName(x.repo) }}</span></div><div v-if="pics(i).length" class="ps"><Picture v-for="f in pics(i)" :key="f" :id="chat.id + ' ' + i.id + ' ' + f" :load="load(f)" :alt="base(f)" small><template #gone><span /></template></Picture></div></div>
      <template v-else-if="i.k === 'files'"><div v-for="[f, a, r] in i.f" :key="f" class="ch"><button class="mono link" :title="'Open ' + f" @click="A.openFile(f)">{{ base(f) }}</button><span>{{ repoOf(f) }}</span><span class="good">+{{ a }}</span><span v-if="r" class="bad">−{{ r }}</span></div><div v-if="pics(i).length" class="ps"><Picture v-for="f in pics(i)" :key="f" :id="chat.id + ' ' + i.id + ' ' + f" :load="load(f)" :alt="base(f)" small><template #gone><span /></template></Picture></div></template>
      <div v-else><button class="tg" :aria-expanded="!!open[i.id]" :disabled="!i.out?.length" @click="open[i.id] = !open[i.id]"><span class="mono">{{ i.cmd }}</span><span>{{ repoName(i.repo) }}, {{ result(i) }}</span><Ic v-if="i.out?.length" :n="open[i.id] ? 'chevron' : 'right'" :s="12" /></button><Output v-if="open[i.id]" :out="i.out" /></div></template></div>
</template>
<style scoped>
.steps{color:var(--t3);font-size:13px;line-height:20px;padding:8px 0 0 12px;margin-left:2px;border-left:1px solid var(--line);display:grid;gap:4px}.steps :deep(.mono){font-size:12px}.th{color:var(--t2);white-space:pre-wrap;max-height:240px;overflow:auto}.ps{display:flex;flex-wrap:wrap;align-items:start;gap:8px;padding:4px 0}.fs{display:flex;flex-wrap:wrap;gap:0 12px}.ch{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.tg{display:flex;align-items:center;gap:8px;border-radius:4px;max-width:100%}.tg>:last-of-type{overflow-wrap:normal}.tg:hover:not(:disabled){color:var(--t1)}.tg:disabled{opacity:1}
</style>
