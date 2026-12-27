<script setup>
// The wand's rows: above the box what it asks him, in the box what it does and what came of it.
import { computed } from "vue"; import { mod } from "./store.js"; import { runs, keyOf, stopEnhance, undoEnhance, again, reply, gone } from "./enhance.js";
const p = defineProps({ c: Object, asks: Boolean });
const r = computed(() => runs[keyOf(p.c)]);
</script>
<template>
  <div v-if="asks && r?.state === 'ask'" class="asks eq" role="group" aria-label="Before it is written">
    <div v-for="x in r.questions" :key="x.q" class="q"><span>{{ x.q }}</span><span class="do"><button v-for="o in x.opts" :key="o" type="button" class="btn" :class="{ on: r.answers[x.q] === o }" :aria-pressed="r.answers[x.q] === o" @click="reply(c, x.q, o)">{{ o }}</button><button type="button" class="btn q" @click="reply(c, x.q, '')">Skip</button></span></div>
    <button type="button" class="btn q stop" @click="stopEnhance(c)">Don't enhance</button></div>
  <div v-else-if="!asks && r && r.state !== 'ask'" class="er" role="status">
    <template v-if="r.state === 'look'"><i class="slash run" /><span class="ell s2 grow" :title="r.t">{{ r.t }}</span><button type="button" class="btn q" title="Stop (Esc)" @click="stopEnhance(c)">Stop</button></template>
    <template v-else-if="r.state === 'done'"><span class="s3 grow ell">Enhanced</span><button type="button" class="btn q" :title="`Your own words back (${mod}Z)`" @click="undoEnhance(c)">Undo</button><button type="button" class="btn q" title="Write it once more" @click="again(c)">Again</button></template>
    <template v-else><span class="grow" :class="r.state === 'bad' ? 'bad' : 's2'">{{ r.state === "clear" ? "This is clear already." : r.t }}</span><button v-if="r.state === 'bad'" type="button" class="btn q" @click="again(c)">Try again</button><button type="button" class="ib" title="Close" aria-label="Close" @click="gone(c)">&#xea76;</button></template></div>
</template>
<style scoped>
.er{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px;margin:-4px 0 -2px;cursor:default;flex-wrap:wrap}.er .grow{min-width:0}.er .btn{min-height:24px}.er .ib{font-family:codicon;font-size:14px;width:24px;height:24px}
/* in a low pane the questions scroll, and the box stays whole */.eq{margin:0 0 8px;cursor:default;max-height:max(96px,calc(var(--ph,100vh) - 200px));overflow-y:auto}.q{display:grid;gap:8px}.do .btn{max-width:100%;height:auto;min-height:28px;white-space:normal;text-align:left}.do .btn.on{background:var(--sel);color:var(--t1)}.stop{justify-self:start}
</style>
