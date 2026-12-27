<script setup>
// Closing the window. Nobody works: it closes. Agents work: they may finish without a window, or they stop.
import { S } from "../../core/store.js"; import { closeApp, working } from "../../core/faults.js";
const n = working(); if (!n) closeApp();
</script>
<template><div v-if="n" class="q"><h1>{{ n }} {{ n === 1 ? "agent is" : "agents are" }} still working.</h1><p class="s2">{{ S.prefs.notify === "never" ? "The work is there when you open Kural again." : `You get a notification when ${n === 1 ? "it is" : "they are"} done.` }}</p><div class="foot"><button class="btn p" @click="closeApp('finish')">Let {{ n === 1 ? "it" : "them" }} finish</button><button class="btn" @click="closeApp('stop')">Stop and quit</button></div></div></template>
<style scoped>.q{width:min(384px,calc(100vw - 96px))}p{margin-top:8px}h1{padding-right:32px}</style>
