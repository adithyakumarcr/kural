<script setup>
// The end of the log of a pipeline. S.dialog = {name: "log", repo, n, lines, back?}
import { S } from "../../core/store.js"; const d = S.dialog, tone = (l) => (/^✖|error|ERROR|expected|failed|Cannot/.test(l) ? "bad" : /^\$/.test(l) ? "" : "s2");
</script>
<template><h1>Pipeline of {{ d.repo }}, pull request {{ d.n }}</h1><div class="lg mono scroll"><div v-for="(l, i) in d.lines" :key="i" :class="tone(l)">{{ l || " " }}</div></div><button v-if="d.back" class="link bk" @click="S.dialog = d.back">Back to the pull request</button></template>
<style scoped>h1{padding-right:40px;margin-bottom:16px}.lg{width:min(600px,calc(100vw - 120px));max-width:100%;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:60vh}.bk{margin-top:16px}</style>
