<script setup>
// How it goes while ChatGPT or Gemini is added, signed in or out: in Settings > AI and in the chat that waits for it.
import { computed, nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { AIS } from "./ais.js"; import { web } from "../views/changes/state.js";
const p = defineProps({ id: String, bare: Boolean }), j = computed(() => S.ais[p.id]?.job), code = ref(""), box = ref(null);
watch(() => j.value?.code, (on) => { code.value = ""; if (on) nextTick(() => box.value?.focus({ preventScroll: true })); }, { immediate: true });
const send = async () => { const c = code.value.trim(); if (c) await A.act("ai.code", { ai: p.id, code: c }); };
const again = () => A.act(j.value.what === "out" ? "ai.signOut" : "ai.add", { ai: p.id });
</script>
<template>
  <div v-if="j" class="jb"><div class="hd" :role="j.bad ? 'alert' : 'status'"><i v-if="!j.bad" class="slash run" /><span :class="j.bad ? 'bad' : 's2'">{{ j.t || `Looking at ${AIS[id].name}` }}</span><slot /></div>
    <div v-if="j.cmd" class="mono out"><div class="cm">{{ j.cmd }}</div><div v-for="(l, i) in j.lines" :key="i" class="s3 ell">{{ l }}</div></div>
    <form v-if="j.code" class="do" @submit.prevent="send"><input ref="box" v-model="code" class="field mono" aria-label="The code from Google" placeholder="Code" autocomplete="off" spellcheck="false" /><button class="btn p" :disabled="!code.trim()">Send</button></form>
    <div v-if="!bare || j.url || j.bad" class="do"><button v-if="j.bad" class="btn" @click="again">Try again</button><button v-if="j.url" class="btn" @click="web(j.url)">Open the page again</button><button v-if="!bare" class="btn q" @click="A.act('ai.cancel', { ai: id })">{{ j.bad ? "Close" : "Cancel" }}</button></div></div>
</template>
<style scoped>.jb{display:grid;gap:8px;min-width:0;font-size:13px;line-height:20px}.hd{display:flex;align-items:center;gap:8px}.out{display:grid;min-width:0;font-size:12px;line-height:20px;font-variant-ligatures:none;user-select:text}.cm{overflow-wrap:anywhere}.do{display:flex;gap:8px;flex-wrap:wrap}.do>.q:only-child{margin-left:-8px}.field{width:min(280px,100%)}</style>
