<script setup>
// Things to try: a list outside the app. A click starts the app anew and does it in front of him, so every entry always works. "Start here" is the way through, the rest is folded.
import { S } from "./store.js"; import { restart } from "./actions.js"; import { GUIDE } from "../data/try.js"; import { Ic } from "../parts/index.js"; import { nextTick, ref, watch } from "vue";
const busy = ref(""), open = S.guide; 
let run = 0; async function show(t) { const me = ++run, open = innerWidth >= 1300; restart("app"); S.menu = open ? "tour" : null; busy.value = t.id; await nextTick(); await nextTick(); try { await t.show(); if (me === run) S.tried[t.id] = true; } finally { if (me === run) busy.value = ""; } }
</script>
<template>
  <aside class="tour menu scroll" aria-label="Things to try"><div class="th"><span class="t16 grow">Things to try</span><button class="ib" aria-label="Close" title="Close" @click="S.menu = null"><Ic n="close" /></button></div>
    <template v-for="([g, l], i) in GUIDE" :key="g"><button v-if="i" class="row gr" :aria-expanded="!!open[g]" @click="open[g] = !open[g]"><span class="grow">{{ g }}</span><span class="cnt">{{ l.length }}</span><Ic :n="open[g] ? 'chevron' : 'right'" :s="12" /></button>
      <template v-if="!i || open[g]"><button v-for="t in l" :key="t.id" class="row two" @click="show(t)"><span class="grow">{{ t.t }}<small>{{ t.s }}</small></span><Ic v-if="S.tried[t.id]" n="check" /></button></template></template></aside>
</template>
<style scoped>.tour{position:absolute;right:8px;top:0;bottom:8px;width:320px;z-index:70;max-width:none;max-height:none}.th{display:flex;align-items:center;padding:4px 4px 4px 8px}.row:disabled{opacity:1}.gr{min-height:32px}</style>
