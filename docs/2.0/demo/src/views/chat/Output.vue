<script setup>
// The output of a command. Red only where something failed. Owner: chat
import { computed } from "vue"; const p = defineProps({ out: Array, max: { type: Number, default: 400 } }), l = computed(() => p.out.slice(-p.max).map((x) => (typeof x === "string" ? x : x.s ?? "")));
const tone = (s) => (/^E\s|FAILED|ERROR|\d+ failed|[Ee]rror:|^(cd|cat): no|npm error/.test(s) ? "bad" : /^\s{4}|^(>|…)/.test(s) ? "s3" : ""), vEnd = { mounted: (e) => (e.scrollTop = e.scrollHeight), updated: (e) => (e.scrollTop = e.scrollHeight) };
</script>
<template><pre v-end class="out mono scroll" tabindex="0"><div v-for="(s, i) in l" :key="i" :class="tone(s)">{{ s || " " }}</div></pre></template>
<style scoped>.out.mono{font-size:12px;line-height:18px;color:var(--t2);white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;font-variant-ligatures:none;padding:4px 0;border-radius:4px}</style>
