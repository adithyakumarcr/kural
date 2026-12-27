<script setup>
import { S } from "../../core/store.js"; import { goBack } from "../../core/faults.js";
</script>
<template><div class="q"><h1>Go back to Kural 1.3?</h1><p class="s2">Your files are not touched. Chats from 2.0 stay readable in 1.3.</p><div class="foot"><button class="btn p" @click="goBack">Go back</button><button class="btn" @click="S.dialog = null">Stay</button></div></div></template>
<style scoped>.q{width:min(384px,calc(100vw - 96px))}p{margin-top:8px}h1{padding-right:32px}</style>
