<script setup>
// The one line above every chat box. Only the most important thing: that Kural itself is away, or what stops it (the host's
// faults) with its button. What he just did with his voice comes first: it is short and goes by itself.
import { computed, ref, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { Ic } from "../parts/index.js"; import { aiOf, concerns } from "./ais.js"; import { pick } from "../voice/voice.js";
const p = defineProps({ c: Object, active: { type: Boolean, default: true } });   // voice and passing notes belong to the box he is in
// nothing of the project may be changed: he should know before he sends, not after Kural tried
const reads = computed(() => { const r = S.projects.find((x) => x.id === (p.c?.project || S.projectId))?.repos || []; return r.length > 0 && r.every((x) => x.trust !== "yes" || x.access === "context"); });
// his project's folder is gone: that comes first, "only reads" would send him the wrong way
const lost = computed(() => { const x = S.projects.find((y) => y.id === (p.c?.project || S.projectId)); return x && A.foldersAway(x) ? { tone: "wait", t: `${x.repos[0].name || x.repos[0].id} isn’t where it was.`, button: "Find it...", run: () => A.findRepo(x.id, x.repos[0].id) } : null; });
const f = computed(() => ((!S.linked || S.host) && S.ready ? { tone: "grey", t: S.host || "Kural is starting again." } : p.active && S.talk.list.length ? { t: S.talk.say, list: S.talk.list } : p.active && S.note ? { ...S.note, t: S.note.text, x: true } : (S.faults || []).find((x) => concerns(x, aiOf(p.c?.model)) && (!x.chat || x.chat === p.c?.id) && (!x.project || x.project === p.c?.project)) || lost.value || (reads.value ? { tone: "grey", t: "Kural only reads here.", button: "Allow changes", run: () => A.go("project") } : null)));
const more = ref(false); watch(() => f.value?.id, () => (more.value = false));   // raw: Claude's own words, behind a button
</script>
<template>
  <div v-if="f" class="kline" role="status"><i v-if="f.tone" class="kd" :class="f.tone" /><span class="tx">{{ f.t }}</span><button v-if="f.raw" class="btn q" :aria-expanded="more" @click="more = !more">Details</button><button v-if="f.button" class="btn" @click="f.run ? f.run() : A.act('fault.act', { id: f.id })">{{ f.button }}</button><button v-if="f.x && f.button" class="ib" title="Close" aria-label="Close" @click="S.note = null"><Ic n="close" :s="12" /></button><span v-if="f.list" class="do"><button v-for="x in f.list" :key="x.n" class="btn" :title="x.sub" @click="pick(x.n)"><span class="s3">{{ x.n }}</span><span class="ell">{{ x.t }}</span><span v-if="x.sub" class="s3 ell sb">{{ x.sub }}</span></button></span><pre v-if="more && f.raw" class="raw mono scroll">{{ f.raw }}</pre></div>
</template>
<style scoped>
.kline{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;min-height:40px;padding:4px 0 8px 12px}.kd{width:6px;height:6px;border-radius:50%;background:var(--t3);flex:none}.kd.wait{background:var(--wait)}.kd.bad{background:var(--bad)}
.tx{flex:1 1 180px;min-width:0}.do{display:flex;flex-wrap:wrap;gap:8px;max-width:100%}.do .btn{max-width:280px}.sb{font-weight:400;flex:0 1 auto;min-width:0}.raw{flex:1 0 100%;max-height:160px;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--t2)}
</style>
