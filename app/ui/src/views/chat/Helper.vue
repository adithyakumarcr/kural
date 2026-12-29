<script setup>
// Another AI helped here (item "ai"): the line while it works, with what it gets to unfold, its pictures, its words with its name on them.
import { computed, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { AIS } from "../../core/ais.js"; import { time } from "../../core/words.js"; import AiJob from "../../core/AiJob.vue"; import Rich from "./Rich.vue"; import Picture from "./Picture.vue"; import { Ic } from "../../parts";
const p = defineProps({ it: Object, c: Object }), N = computed(() => AIS[p.it.ai]?.name || "Another AI"), on = computed(() => p.it.state === "run" || p.it.state === "set");
const now = ref(Date.now()); let t = 0; watch(on, (v) => { clearInterval(t); if (v) t = setInterval(() => (now.value = Date.now()), 1000); }, { immediate: true }); onUnmounted(() => clearInterval(t));
const sent = ref(false), line = computed(() => (p.it.state === "set" ? `Waits until ${N.value} is ready` : p.it.kind === "picture" ? `${N.value} makes a picture` : `Asking ${N.value}`));
const secs = computed(() => Math.max(0, Math.round((now.value - p.it.at) / 1000)));
// the pictures come from the host when they are shown, not with the chat
const pic = (n) => A.call("ai.picture", { id: p.c.id, item: p.it.id, n });
async function save(n) { const folder = await A.askFolder("Save the picture in"); if (!folder) return; const r = await A.act("ai.save", { id: p.c.id, item: p.it.id, n, folder }); if (r.ok) A.toast(`Saved as ${r.path.split(/[\\/]/).pop()}`); }
</script>
<template>
  <div class="hp" :class="{ of: !on }">
    <div v-if="it.state === 'run' || (it.state === 'set' && !S.ais[it.ai]?.job)" class="ln" role="status"><i class="slash run" /><button class="row sb" :aria-expanded="sent" @click="sent = !sent"><span class="ell">{{ line }}</span><Ic :n="sent ? 'chevron' : 'right'" :s="12" /></button><span class="num s3" aria-hidden="true">{{ time(secs) }}</span><button class="btn q" @click="A.act('ai.stop', { id: c.id, item: it.id })">Stop</button></div>
    <AiJob v-if="it.state === 'set'" :id="it.ai" bare><button class="btn q" @click="A.act('ai.stop', { id: c.id, item: it.id })">Stop</button></AiJob>
    <div v-if="!on" class="by"><button class="row sb" :aria-expanded="sent" :aria-label="`${N}: what was sent`" @click="sent = !sent"><b>{{ N }}</b><Ic :n="sent ? 'chevron' : 'right'" :s="12" /></button><span class="s3">{{ it.state === "ok" ? time(Math.max(1, Math.round((it.ms || 0) / 1000))) : it.state === "stopped" ? "Stopped" : "" }}</span></div>
    <div v-if="sent" class="sent"><p class="s2">{{ it.q }}</p><p v-if="it.files?.length" class="s3">With a copy of {{ it.files.join(", ") }}</p></div>
    <template v-if="!on">
      <div v-if="it.state === 'err'" class="s2">{{ it.t }}</div>
      <Picture v-for="(x, n) in it.pics || []" :key="n" :id="c.id + ' ' + it.id + ' ' + n" :load="() => pic(n)" :save="() => save(n)" :alt="it.q" named><template #gone="g"><p class="s3">{{ g.t }}</p></template></Picture>
      <Rich v-if="it.text" :t="it.text" /></template></div>
</template>
<style scoped>.hp{display:grid;gap:8px;min-width:0}.ln,.by{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px;line-height:20px}.ln .btn{margin-left:0}.by .sm{height:24px;font-size:12px}.sb{flex:0 1 auto;width:auto;gap:6px;min-height:24px}.ln .sb{margin:0 -8px}.by .sb{margin:0 -4px 0 -8px}.sent{font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto}.sent p{margin:0}.sent p+p{margin-top:4px}.of{padding-left:12px;border-left:2px solid var(--line2)}</style>
