<script setup>
// Another AI helped here (item "ai"): the line while it works, its pictures, its words with its name on them.
import { computed, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { AIS } from "../../core/ais.js"; import { time } from "../../core/words.js"; import AiJob from "../../core/AiJob.vue"; import Rich from "./Rich.vue"; import Picture from "./Picture.vue";
const p = defineProps({ it: Object, c: Object }), N = computed(() => AIS[p.it.ai]?.name || "Another AI"), on = computed(() => p.it.state === "run" || p.it.state === "set");
const now = ref(Date.now()); let t = 0; watch(on, (v) => { clearInterval(t); if (v) t = setInterval(() => (now.value = Date.now()), 1000); }, { immediate: true }); onUnmounted(() => clearInterval(t));
const secs = computed(() => Math.max(0, Math.round((now.value - p.it.at) / 1000)));
// the pictures come from the host when they are shown, not with the chat
const pic = (n) => A.call("ai.picture", { id: p.c.id, item: p.it.id, n });
async function save(n) { const folder = await A.askFolder("Save the picture in"); if (!folder) return; const r = await A.act("ai.save", { id: p.c.id, item: p.it.id, n, folder }); if (r.ok) A.toast(`Saved as ${r.path.split(/[\\/]/).pop()}`); }
</script>
<template>
  <div class="hp" :class="{ of: !on }">
    <div v-if="it.state === 'run' || (it.state === 'set' && !S.ais[it.ai]?.job)" class="ln" role="status"><i class="slash run" /><span class="ell">{{ it.state === "set" ? `Waits until ${N} is ready` : it.kind === "picture" ? `${N} makes a picture` : `${N} answers` }}</span><span class="num s3" aria-hidden="true">{{ time(secs) }}</span><button class="btn q" @click="A.act('ai.stop', { id: c.id, item: it.id })">Stop</button></div>
    <AiJob v-if="it.state === 'set'" :id="it.ai" bare><button class="btn q" @click="A.act('ai.stop', { id: c.id, item: it.id })">Stop</button></AiJob>
    <template v-if="!on"><div class="by"><b>{{ N }}</b><span class="s3">{{ it.state === "ok" ? time(Math.max(1, Math.round((it.ms || 0) / 1000))) : it.state === "stopped" ? "Stopped" : "" }}</span></div>
      <div v-if="it.state === 'err'" class="s2">{{ it.t }}</div>
      <Picture v-for="(x, n) in it.pics || []" :key="n" :id="c.id + ' ' + it.id + ' ' + n" :load="() => pic(n)" :save="() => save(n)" :alt="it.q" named><template #gone="g"><p class="s3">{{ g.t }}</p></template></Picture>
      <Rich v-if="it.text" :t="it.text" /></template></div>
</template>
<style scoped>.hp{display:grid;gap:8px;min-width:0}.ln,.by{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px;line-height:20px}.ln .btn{margin-left:0}.by .sm{height:24px;font-size:12px}.of{padding-left:12px;border-left:2px solid var(--line2)}</style>
