<script setup>
// The microphone in the chat box; idle: this box isn't the one he is in, pressing it goes there first. Off: a small offer. While voice is fetched: a ring. He talks: it is filled, and the disc behind it is as large as he is loud.
import { computed, nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import { meant } from "./asks.js"; import { Ic } from "../parts/index.js";
import { ready, loading, loaded, filesSize, talkKey, down, turnOn, cancelLoad } from "../voice/voice.js";
const p = defineProps({ up: Boolean, idle: Boolean }), T = S.talk, on = computed(() => !p.idle && T.on), open = computed(() => !p.idle && S.menu === "talk"), box = ref(null);
const starts = computed(() => S.voice.on && S.voice.state === "start"), bad = computed(() => (S.voice.state === "bad" ? S.voice.t || "Voice stopped." : T.err));
const tip = computed(() => (on.value ? "Stop listening" : ready.value ? `Talk (${talkKey.value}). A click keeps listening` : loading.value ? loaded.value : starts.value ? "Voice is starting" : "Talk to Kural"));
const click = () => (ready.value ? down("click") : (S.menu = open.value ? null : "talk")), first = () => nextTick(() => { since = performance.now(); box.value?.querySelector("button")?.focus(); }); let since = 0;
watch(open, (on) => on && first()); watch(loading, () => open.value && first());
// "Turn on" fetches a lot: a key he was typing doesn't press it. After Escape the keyboard is in the chat box again (App.vue)
const key = (e) => { const out = e.key === "Escape"; if (!out && meant(e, performance.now() - since, true)) return; e.preventDefault(); e.stopPropagation(); if (out) S.menu = null; };
</script>
<template>
  <button type="button" class="ib mic" :class="{ on }" :title="tip" :aria-label="tip" :aria-pressed="ready ? on : undefined" :aria-expanded="ready ? undefined : open" @mousedown="ready && $event.preventDefault()" @click="click"><i v-if="on" class="lv" :style="{ transform: `scale(${0.3 + T.level * 0.7})` }" />
    <svg v-if="loading || starts" class="ring" :class="{ turn: starts }" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="11" pathLength="100" :stroke-dasharray="(starts ? 25 : Math.max(4, S.voice.load)) + ' 100'" /></svg><i v-if="on" class="ci" aria-hidden="true">&#xec1c;</i><Ic v-else n="mic" :s="loading || starts ? 14 : 16" /></button>
  <div v-if="open && !ready" ref="box" class="menu off" :class="{ down: !p.up }" role="dialog" aria-label="Talk to Kural" @keydown="key" @mousedown.stop>
    <b>Talk to Kural</b>
    <template v-if="loading"><p class="s2" role="status">{{ loaded }}. You can go on working.</p><span class="meter"><i :style="{ width: S.voice.load + '%' }" /></span><button class="btn" @click="cancelLoad">Cancel</button></template>
    <p v-else-if="starts" class="s2" role="status">Voice is starting.</p>
    <template v-else><p v-if="bad" class="s2" role="alert">{{ bad }}</p><p v-else class="s2">English. Your sound stays on this computer.{{ S.voice.have ? "" : ` Needs about ${filesSize} once.` }}</p><button class="btn p" @click="turnOn">{{ bad ? "Try again" : "Turn on" }}</button></template></div>
</template>
<style scoped>
.mic{position:relative}.mic.on{background:none}.mic .ci{position:relative}.lv{position:absolute;inset:0;border-radius:50%;background:var(--sel);transition:transform .08s linear}
.ring{position:absolute;inset:0;transform:rotate(-90deg)}.ring circle{fill:none;stroke:var(--line2);stroke-width:2}.ring circle+circle{stroke:var(--t1);transition:stroke-dasharray .1s linear}.turn{animation:turn 1.2s linear infinite}@keyframes turn{to{transform:rotate(270deg)}}
.off{right:-1px;bottom:calc(100% + 5px);width:min(280px,100%);min-width:0;padding:12px;display:grid;gap:8px;cursor:default}.off.down{bottom:auto;top:calc(100% + 5px)}.off p{margin:0}.off .meter{width:100%}.off .btn{justify-self:start;margin-top:4px}
@media (prefers-reduced-motion:reduce){.turn{animation:none}.lv{transition:none}}
</style>
