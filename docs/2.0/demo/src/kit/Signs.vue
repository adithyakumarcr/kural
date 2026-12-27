<script setup>
// How a project stands, seen from outside. Numbers in their colour: red stopped by itself, amber needs him, green finished and not looked at yet. A tab has one number, the most urgent; the list has all
import { computed } from "vue"; const p = defineProps({ s: Object, one: Boolean }), l = computed(() => { const v = [["bad", p.s.bad], ["", p.s.ask], ["ok", p.s.done]].filter(([, n]) => n); return p.one ? v.slice(0, 1) : v; });
</script>
<template><span v-for="[c, n] in l" :key="c" class="bdg" :class="c">{{ n }}</span></template>
