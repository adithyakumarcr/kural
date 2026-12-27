<script setup>
// Voice is off until he turns it on. Off: one switch. On: four rows.
import { computed, onMounted, onUnmounted, ref } from "vue"; import { S, alt } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Seg, Sw } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue";
const MICS = ["Headset microphone", "Built-in microphone"], NAMES = ["Clear", "Warm", "Calm", "Lively"], SPEEDS = [0.8, 1, 1.2, 1.5, 1.8], sp = (v) => (v === 1 ? "Normal speed" : `${v} times as fast`);
const mics = computed(() => MICS.map((t) => ({ t, on: S.prefs.mic === t, run: () => (S.prefs.mic = t) }))), voices = computed(() => NAMES.map((t) => ({ t, on: S.voice.name === t, run: () => { S.voice.name = t; hear(); } }))), speeds = computed(() => SPEEDS.map((v) => ({ t: sp(v), on: S.voice.speed === v, run: () => { S.voice.speed = v; hear(); } })));
const hear = () => A.kural("This is how I sound."), loading = computed(() => !!S.voice.loading);
// the demo has no microphone, so the level only looks alive
const level = ref(0); let t, n = 0; onMounted(() => { t = setInterval(() => { n++; level.value = matchMedia("(prefers-reduced-motion:reduce)").matches ? 30 : Math.max(4, Math.round(26 + 22 * Math.sin(n / 3) + 26 * Math.random() * (Math.sin(n / 9) > -0.2))); }, 140); }); onUnmounted(() => clearInterval(t));
</script>
<template>
  <div class="set"><span>Talk to Kural<small :role="loading ? 'status' : undefined">{{ loading ? `Loading, ${A.loaded.value}. You can go on working.` : "Your sound stays on this computer. " + (S.voice.have ? "" : "Needs about 1 GB once.") }}</small></span><span class="end"><span v-if="loading" class="meter"><i :style="{ width: S.voice.loading + '%' }" /></span><Sw :model-value="S.voice.on || loading" label="Talk to Kural" @update:model-value="$event ? A.turnOnVoice() : loading ? A.stopLoading() : A.voice(false)" /></span></div>
  <template v-if="S.voice.on"><div class="set"><span>Key <span class="key k0">{{ alt }}</span> <span class="key">K</span></span><Seg v-model="S.line.how" :o="[['hold', 'Hold and talk'], ['tap', 'Tap, then talk']]" /></div>
    <div class="set"><span>Microphone</span><span class="end"><span class="meter lv" role="img" aria-label="Level of the microphone"><i :style="{ width: level + '%' }" /></span><Menu name="mic" title="Microphone" right :items="mics">{{ S.prefs.mic }}<Ic n="chevron" :s="12" /></Menu></span></div>
    <div class="set"><span>Answer aloud</span><Sw :model-value="S.line.sound" label="Answer aloud" @update:model-value="S.line.sound = $event; $event || A.hush()" /></div>
    <div v-if="S.line.sound" class="set"><span>Voice</span><span class="end"><button class="ib" title="Listen" aria-label="Listen" @click="hear"><Ic n="unmute" /></button><Menu name="vname" title="Voice" right :items="voices">{{ S.voice.name }}<Ic n="chevron" :s="12" /></Menu><Menu name="vspeed" title="Speed" right :items="speeds">{{ sp(S.voice.speed) }}<Ic n="chevron" :s="12" /></Menu></span></div></template>
</template>
<style scoped>.k0{margin-left:8px}.lv i{transition:width .12s}</style>
