<script setup>
// How a project stands, seen from outside. Numbers in their colour: amber needs him, red stopped by itself, green finished and not looked at yet. A tab has one number, the most urgent: what waits for him comes first; the list has all
import { computed } from "vue"; const p = defineProps({ s: Object, one: Boolean }), l = computed(() => { const v = [["", p.s.ask], ["bad", p.s.bad], ["ok", p.s.done]].filter(([, n]) => n); return p.one ? v.slice(0, 1) : v; });
</script>
<template><span v-for="[c, n] in l" :key="c" class="bdg" :class="c">{{ n }}</span></template>
