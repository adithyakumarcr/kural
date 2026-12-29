<script setup>
// Voice mode in the chat box: one button. A click begins a conversation, a click ends it, and while it goes on the button says what happens now:
// listening (the bars are as high as they are loud), thinking, speaking. Before the files are there: what it is and a download.
// idle: this box isn't the one they are in, pressing it goes there first. bar: the title bar's, on pages without a chat box.
import { computed, nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import { meant } from "./asks.js"; import { giveBack } from "./native.js";
import { ready, loading, loaded, filesSize, talkKey, doing, toggle, turnOn, cancelLoad } from "../voice/voice.js";
const p = defineProps({ up: Boolean, idle: Boolean, bar: Boolean }), T = S.talk, on = computed(() => !p.idle && T.on), open = computed(() => !p.idle && !p.bar && S.menu === "talk" && !ready.value), box = ref(null);
const begins = computed(() => !p.idle && T.begins), bad = computed(() => (S.voice.state === "bad" ? S.voice.t || "Voice mode stopped." : T.err)), word = computed(() => (on.value ? doing.value : begins.value ? "Starting" : ""));
const HOW = [0.4, 0.75, 1, 0.65, 0.35], high = (i) => (on.value && doing.value === "Listening" ? { transform: `scaleY(${0.22 + Math.min(0.78, T.level * HOW[i] * 1.2)})` } : null);
const tip = computed(() => (on.value ? (doing.value === "Paused" ? "Kural listens again when its window is in front. Click to end" : `End voice mode (Esc)`) : begins.value ? "Voice mode is starting. Click to cancel" : loading.value ? `Voice mode: ${loaded.value}` : `Voice mode (${talkKey.value})`));
// A click into another pane's box brings the conversation there, it doesn't end it
let came = false, woke = 0; watch(() => p.idle, (is) => { if (!is) woke = performance.now(); });      // (the pane takes the press first, so this box may be the active one already)
const press = () => (came = T.on && (p.idle || performance.now() - woke < 100)), hit = (e) => { if (!(e.detail && came)) toggle(); came = false; keys(); };
// He came from the editor and nothing on the page had the keyboard: what he types now goes into the chat box, without one back into the code. It was lost
const keys = async () => { if (!S.menu && !(p.bar && (await giveBack())) && !p.bar && document.activeElement === document.body) S.focusBox++; };
const first = () => nextTick(() => { since = performance.now(); box.value?.querySelector("button")?.focus(); }); let since = 0;
watch(open, (is) => is && first()); watch(loading, () => open.value && first());
const fetch = () => { if (S.voice.have) T.begins = true; turnOn(); };
// "Download" fetches a lot: a key they were typing doesn't press it. After Escape the keyboard is in the chat box again (App.vue), and a letter goes there: "you can go on working"
const key = (e) => { const out = e.key === "Escape"; if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) { const t = box.value?.closest("[data-box]")?.querySelector("textarea"); S.menu = null; return t?.focus(); } if (!out && meant(e, performance.now() - since, true)) return; e.preventDefault(); e.stopPropagation(); if (out) S.menu = null; };
</script>
<template>
  <button type="button" class="vm" :class="[{ on: word }, word.toLowerCase()]" :title="tip" :aria-label="word ? `${word}. End voice mode` : 'Voice mode'" :aria-pressed="!!word" :aria-expanded="ready || word ? undefined : open" @pointerdown="press" @mousedown.prevent @click="hit"><span class="bars" aria-hidden="true"><i v-for="(h, i) in HOW" :key="i" :style="high(i) || { '--h': h, '--i': i }" /></span><span v-if="word" class="w">{{ word }}</span><i v-if="loading" class="got" aria-hidden="true"><i :style="{ width: Math.max(4, S.voice.load) + '%' }" /></i></button>
  <div v-if="open" ref="box" class="menu off" :class="{ down: !p.up }" role="dialog" aria-label="Voice mode" @keydown="key" @mousedown.stop>
    <b>Voice mode</b>
    <template v-if="loading"><p class="s2" role="status">{{ loaded }}. You can go on working.</p><span class="meter"><i :style="{ width: S.voice.load + '%' }" /></span><button class="btn" @click="cancelLoad">Cancel</button></template>
    <p v-else-if="S.voice.state === 'start'" class="s2" role="status">Everything is here. Voice mode is starting.</p>
    <template v-else><p v-if="bad" class="s2" role="alert">{{ bad }}</p><p v-else class="s2">Talk with Kural as with a person, in English. Your sound stays on this computer; Claude reads your words. It needs about {{ filesSize }} once.</p><button class="btn p" @click="fetch">{{ bad ? "Try again" : "Download" }}</button></template></div>
</template>
<style scoped>
.vm{position:relative;height:28px;min-width:28px;padding:0 6px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;color:var(--t2)}.vm:hover{color:var(--t1);background:var(--hov)}
.vm.on{padding:0 11px 0 9px;border-radius:14px;margin:0 2px;color:var(--on);background:var(--acc);font-size:12px;font-weight:500}.vm.paused,.vm.starting{color:var(--t1);background:var(--fill)}
.bars{display:flex;align-items:center;gap:2px;height:14px}.bars i{width:2px;height:100%;border-radius:1px;background:currentColor;transform:scaleY(var(--h,.4));transition:transform .09s linear}
.speaking .bars i{animation:says .9s ease-in-out infinite alternate;animation-delay:calc(var(--i)*-.31s)}@keyframes says{0%{transform:scaleY(.25)}35%{transform:scaleY(calc(var(--h)*.9))}60%{transform:scaleY(.4)}100%{transform:scaleY(var(--h))}}
.thinking .bars i,.starting .bars i{--h:.3;animation:thinks 1.1s ease-in-out infinite;animation-delay:calc(var(--i)*.12s)}@keyframes thinks{0%,60%,100%{opacity:.4}30%{opacity:1}}.paused .bars i{--h:.2}
.got{position:absolute;left:5px;right:5px;bottom:2px;height:2px;border-radius:1px;background:var(--line2);overflow:hidden}.got i{display:block;height:100%;background:var(--t1)}
.off{right:-1px;bottom:calc(100% + 5px);width:min(300px,100%);min-width:0;padding:12px;display:grid;gap:8px;cursor:default}.off.down{bottom:auto;top:calc(100% + 5px)}.off p{margin:0}.off .meter{width:100%}.off .btn{justify-self:start;margin-top:4px}
@container bx (max-width:250px){.vm.on{padding:0 8px}.w{display:none}}
@media (prefers-reduced-motion:reduce){.bars i{animation:none!important;transition:none}}
</style>
