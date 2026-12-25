<script setup>
// Two agents changed the same line: both versions, with their names, at the place where the line is.
import { computed, ref, nextTick } from "vue"; import * as A from "../../core/actions.js"; import { paint } from "./paint.js";
const p = defineProps({ x: Object }), key = (t) => t.match(/^\s*("[^"]+")\s*:/)?.[1], twice = computed(() => /\.json$/.test(p.x.path) && key(p.x.a.text) && key(p.x.a.text) === key(p.x.b.text)), own = ref(null), box = ref(null), lines = (t) => t.replace(/\n$/, "").split("\n");
// the same key twice in a JSON file: "both" would only keep the second one
function hand() { own.value = lines(p.x.a.text).concat(lines(p.x.b.text)).join("\n"); nextTick(() => box.value?.focus()); }
</script>
<template>
  <div class="cl asks"><div><b>Two agents changed line {{ x.line }}</b></div>
    <template v-if="own === null"><div v-for="v in [x.a, x.b]" :key="v.name"><div class="s2">{{ v.name }}</div><div v-for="(l, i) in lines(v.text)" :key="i" class="ln"><span v-for="(w, j) in paint(l, x.path)" :key="j" :class="w[0]">{{ w[1] }}</span></div></div>
      <div class="do"><button class="btn" @click="A.solveClash('a')">Take {{ x.a.name }}</button><button class="btn" @click="A.solveClash('b')">Take {{ x.b.name }}</button><button v-if="!twice" class="btn" @click="A.solveClash('both')">Take both</button><button class="btn q" @click="hand">Edit by hand</button></div></template>
    <template v-else><textarea ref="box" v-model="own" class="field ln" :rows="Math.min(8, own.split('\n').length + 1)" spellcheck="false" :aria-label="`Line ${x.line}`" @keydown.esc.stop.prevent="own = null" /><div class="do"><button class="btn" @click="A.solveClash('hand', own)">Use this</button><button class="btn q" @click="own = null">Cancel</button></div></template></div>
</template>
<style scoped>
.cl{margin:12px 16px 12px 52px}.ln{font:400 13px/20px var(--code),monospace;font-variant-ligatures:none;white-space:pre-wrap;overflow-wrap:anywhere}
</style>
