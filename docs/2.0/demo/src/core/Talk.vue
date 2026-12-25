<script setup>
// The microphone in the chat box. Off: a small offer. While voice is fetched: a ring. Listening: it is filled. What it opens is drawn by Composer.vue. Owner: composer
import { computed } from "vue"; import { S } from "./store.js"; import { mic, talkKey, talking, loaded } from "./voice.js"; import { Ic } from "../parts/index.js";
const on = computed(() => S.voice.on), tip = computed(() => (S.voice.loading ? loaded.value : on.value ? (talking.value ? "Stop listening" : `Talk (${talkKey.value})`) : "Talk to Kural"));
</script>
<template>
  <button type="button" class="ib mic" :class="{ on: talking }" :title="tip" :aria-label="tip" :aria-expanded="S.menu === (on ? 'say' : 'talk')" @click="mic"><svg v-if="S.voice.loading" class="ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="11" pathLength="100" :stroke-dasharray="Math.max(8, S.voice.loading) + ' 100'" /></svg><i v-if="talking" class="ci" aria-hidden="true">&#xec1c;</i><Ic v-else n="mic" :s="S.voice.loading ? 14 : 16" /></button>
</template>
<style scoped>
.mic{position:relative}.ring{position:absolute;inset:0;transform:rotate(-90deg)}.ring circle{fill:none;stroke:var(--line2);stroke-width:2}.ring circle+circle{stroke:var(--t1);transition:stroke-dasharray .1s linear}
</style>
