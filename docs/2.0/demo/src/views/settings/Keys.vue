<script setup>
// Keyboard shortcuts: Kural's own few, and behind one line those of VS Code. The search looks through both.
import { computed, ref } from "vue"; import { KURAL, OTHER, keysOf } from "./keys.js";
const q = ref(""), all = ref(false), hit = ([t, k]) => q.value.toLowerCase().split(/\s+/).filter(Boolean).every((w) => (t + " " + keysOf(k).join(" ") + " " + k).toLowerCase().includes(w));
const mine = computed(() => KURAL().filter(hit)), other = computed(() => (all.value || q.value.trim() ? OTHER.filter(hit) : []));
</script>
<template>
  <div class="ky"><h1>Keyboard shortcuts</h1><input v-model="q" autofocus class="field" placeholder="Search" aria-label="Search shortcuts" spellcheck="false" />
    <div class="scroll li lines"><div v-for="[t, k] in mine" :key="t" class="kr"><span class="grow">{{ t }}</span><span v-for="x in keysOf(k)" :key="x" class="key">{{ x }}</span></div>
      <template v-if="other.length"><div v-if="all && !q.trim()" class="cap">Editor</div><div v-for="[t, k] in other" :key="t" class="kr"><span class="grow">{{ t }}</span><span v-for="x in keysOf(k)" :key="x" class="key">{{ x }}</span></div></template><p v-if="!mine.length && !other.length" class="s3 no">No shortcut found.</p></div>
    <div class="foot"><button v-if="!q.trim()" class="btn q" @click="all = !all">{{ all ? "Only Kural’s keys" : "All other keys" }}</button></div></div>
</template>
<style scoped>.ky{width:min(440px,calc(100vw - 96px));display:grid;gap:16px}.field{width:100%}.li{height:360px;margin:0 -8px;padding:0 8px}.kr{display:flex;align-items:center;gap:4px;min-height:36px}.kr .grow{padding-right:12px}.cap{padding:16px 0 4px}.no{padding:12px 0}.ky .foot{margin:0 0 -8px -14px}</style>
