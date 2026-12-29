<script setup>
// The AI used a page (item "page"): what it did there, behind one line, and a few small pictures. The page itself stands at the right (Preview.vue).
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import { many } from "../../core/words.js"; import { see, pageHere } from "../../core/browse.js"; import { kept } from "./kept.js"; import { ref } from "vue"; import Picture from "./Picture.vue";
const p = defineProps({ it: Object, c: Object }), open = kept("page " + p.it.id, () => ref(false)), n = computed(() => p.it.n || p.it.steps.length), live = computed(() => p.c.status !== "idle" && ["works", "waits", "yours"].includes(p.it.state));
const newest = computed(() => p.c.items.findLast((i) => i.k === "page")?.id === p.it.id), shows = computed(() => S.app && newest.value && S.pages[p.c.id] && !here.value);
const here = computed(() => S.right === "preview" && pageHere()?.page === p.c.id);      // then the panel says it, with the same button
const load = (path) => () => A.call("chat.picture", { id: p.c.id, path }), pics = computed(() => (p.it.pics || []).slice(open.value ? 0 : -4));
</script>
<template>
  <div class="pw"><div class="rw"><button class="row w" :aria-expanded="open" @click="open = !open"><span class="ell">{{ it.t }}<template v-if="n > 1">, {{ many(n, "step") }}</template></span><Ic :n="open ? 'chevron' : 'right'" :s="12" /></button><button v-if="shows" class="btn q" title="Show the page beside the chat" @click="see(c.id)">Show the page</button></div>
    <div v-if="it.why" class="s2 why">{{ it.why }}</div>
    <div v-if="live && it.state === 'yours' && !here" class="rw" role="status"><span class="s2">You have the page. Kural waits.</span><button class="btn" @click="A.act('chat.page', { id: c.id })">Go on</button></div>
    <ol v-if="open" class="s2"><li v-if="n > it.steps.length" class="s3">{{ many(n - it.steps.length, "earlier step") }}</li><li v-for="(t, i) in it.steps" :key="i">{{ t }}</li></ol>
    <div v-if="pics.length" class="ps"><Picture v-for="f in pics" :key="f" :id="c.id + ' ' + it.id + ' ' + f" :load="load(f)" :alt="'The page, ' + it.t" :as="it.t.replace(/^(Looks at|Looked at|Uses|Used) /, '').replace(/[^\p{L}\p{N}.-]+/gu, ' ').trim() + '.jpg'" small><template #gone><span /></template></Picture></div></div>
</template>
<style scoped>.pw{display:grid;gap:8px;min-width:0;font-size:13px;line-height:20px}.rw{display:flex;align-items:center;gap:8px;min-width:0}.row.w{flex:0 1 auto;width:auto;margin:-4px 0 -4px -8px;color:var(--t3)}ol{margin:0;padding:0 0 0 12px;border-left:2px solid var(--line2);list-style:none;display:grid;gap:4px}li{overflow-wrap:anywhere}.why{overflow-wrap:anywhere}.ps{display:flex;flex-wrap:wrap;gap:8px}.ps :deep(.im img),.ps :deep(.im.wait){display:block;width:160px;height:100px;object-fit:cover;object-position:top}</style>
