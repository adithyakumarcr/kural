<script setup>
// Voice is off until he turns it on. Then the key, the microphone with its level, and how Kural sounds: every voice in a list, each to be heard before he takes it.
import { computed, nextTick, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import { Ic, Seg, Sw } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { hold } from "./focus.js";
import { ready, loading, loaded, filesSize, talkKey, theMic, micTrouble, micHelp, turnOn, turnOff, cancelLoad, removeFiles, set, sample, hush } from "../../voice/voice.js";
const T = S.talk, V = S.voice, state = computed(() => S.voice.state), on = computed(() => S.voice.on || loading.value);
const bad = computed(() => (state.value === "bad" ? S.voice.t || "Voice stopped." : T.err));
const about = computed(() => (loading.value ? `Loading, ${loaded.value}. You can go on working.` : bad.value ? bad.value : S.voice.on && state.value === "start" ? "Voice is starting." : `Your sound stays on this computer.${S.voice.have ? "" : ` Needs about ${filesSize.value} once.`}`));
const flip = (v) => (v ? turnOn() : loading.value ? cancelLoad() : turnOff()), sure = ref(false); hold(state);

// ---------- the microphone: the level lives while this page is seen, then it is closed
const mics = ref({ system: "", list: [] }), level = ref(0), err = ref(""), help = ref(null); let open = null, turn = 0;
const micName = computed(() => mics.value.list.find((m) => m.id === S.voice.mic)?.t || (S.voice.mic && !mics.value.list.length ? "Microphone" : "System default"));
const items = computed(() => [{ t: "System default", s: mics.value.system || undefined, on: !S.voice.mic, run: () => set({ mic: "" }) }, ...mics.value.list.map((m) => ({ t: m.t, on: m.id === S.voice.mic, run: () => set({ mic: m.id }) }))]);
const look = async () => { mics.value = await theMic().list(); };
async function listen() {
  const me = ++turn, was = open; open = null; level.value = 0; await was?.close(); if (me !== turn || !ready.value || !S.win.focused) return;
  try { const m = await theMic().open({ id: S.voice.mic, onLevel: (v) => (level.value = v), onGone: () => { if (me === turn) { err.value = "The microphone was unplugged."; help.value = null; look(); } } }); if (me !== turn) return m.close(); open = m; err.value = ""; } catch (e) { if (me === turn) { err.value = micTrouble(e.why); help.value = micHelp(e.why); } }
  look();
}
watch([ready, () => S.voice.mic, () => S.win.focused], listen, { immediate: true });
const plugged = () => { if (err.value) listen(); else look(); }; navigator.mediaDevices?.addEventListener?.("devicechange", plugged);
onUnmounted(() => { turn++; open?.close(); navigator.mediaDevices?.removeEventListener?.("devicechange", plugged); if (T.trying) hush(); });

// ---------- the voices. Up and down: the next one, and it is heard. Enter takes it, Space hears it again or stops it
const at = ref(Math.max(0, V.names.findIndex((n) => n.id === V.name))), list = ref(null); let soon = 0;
watch([() => S.voice.names.length, () => S.voice.name], () => { at.value = Math.max(0, S.voice.names.findIndex((n) => n.id === S.voice.name)); });
const hear = (id, ms = 0) => { clearTimeout(soon); soon = setTimeout(() => sample(id, S.voice.speed), ms); };
const move = (i) => { const l = S.voice.names.length; at.value = (i + l) % l; nextTick(() => list.value?.children[at.value]?.focus()); };
const take = (i) => { const n = S.voice.names[i]; move(i); if (S.voice.name !== n.id) set({ name: n.id }); hear(n.id); };
const coming = (n) => T.trying === n.id && !T.speaks;       // it is being made: that takes a second or two
const listenTo = (i) => { const n = S.voice.names[i]; move(i); if (T.trying === n.id) { clearTimeout(soon); hush(); } else hear(n.id); };
function key(e) {
  const l = S.voice.names.length, to = { ArrowDown: at.value + 1, ArrowUp: at.value - 1, Home: 0, End: l - 1 }[e.key];
  if (to !== undefined) { e.preventDefault(); move(to); hear(S.voice.names[at.value].id, 250); } else if (e.key === "Enter") { e.preventDefault(); take(at.value); } else if (e.key === " ") { e.preventDefault(); listenTo(at.value); }
}
onUnmounted(() => clearTimeout(soon));
const speed = ref(V.speed || 1); watch(() => S.voice.speed, (v) => (speed.value = v)); const pace = computed(() => (speed.value === 1 ? "Normal" : `${speed.value} times as fast`));
let calm = 0; const quicker = (v) => { speed.value = v; clearTimeout(calm); calm = setTimeout(() => { set({ speed: v }); hear(S.voice.name); }, 300); }; onUnmounted(() => { clearTimeout(calm); if (speed.value !== S.voice.speed) set({ speed: speed.value }); });
</script>
<template>
  <section class="grp"><div class="set"><span>Talk to Kural<small :role="loading || bad ? 'status' : undefined">{{ about }}</small></span><span class="end"><button v-if="bad" class="btn" @click="turnOn">Try again</button><span v-if="loading" class="meter"><i :style="{ width: S.voice.load + '%' }" /></span><Sw :model-value="on" label="Talk to Kural" @update:model-value="flip" /></span></div>
    <template v-if="ready"><div class="set"><span>Key <span v-for="(k, i) in talkKey === 'Alt K' ? ['Alt', 'K'] : ['⌥', 'K']" :key="k" class="key" :class="{ k0: !i }">{{ k }}</span><small>{{ S.voice.how === "tap" ? "Kural listens until you tap it again. You can speak over it." : "Kural listens while you hold it. A short tap keeps it listening." }}</small></span><Seg :model-value="S.voice.how" :o="[['hold', 'Hold and talk'], ['tap', 'Tap, then talk']]" @update:model-value="set({ how: $event })" /></div>
      <div class="set"><span>Microphone<small v-if="err" role="alert">{{ err }}</small></span><span class="end"><button v-if="err" class="btn" @click="help ? help.run() : listen()">{{ help?.button || "Try again" }}</button><span v-else class="meter lv" role="img" aria-label="Level of the microphone"><i :style="{ width: level * 100 + '%' }" /></span><Menu name="mic" title="Microphone" right :items="items"><span class="ell">{{ micName }}</span><Ic n="chevron" :s="12" /></Menu></span></div>
      <div class="set"><span>Answer aloud</span><Sw :model-value="S.voice.aloud" label="Answer aloud" @update:model-value="set({ aloud: $event })" /></div>
      <template v-if="S.voice.aloud"><div class="set"><span>Speed</span><span class="end"><input type="range" min="0.8" max="1.8" step="0.1" :value="speed" aria-label="Speed" :aria-valuetext="pace" :style="{ '--p': (speed - 0.8) * 100 + '%' }" @input="quicker(+$event.target.value)" /><span class="pc">{{ pace }}</span></span></div>
        <div v-if="S.voice.names.length" class="vs"><div class="cap" id="voices">Voice</div><div ref="list" role="listbox" aria-labelledby="voices" @keydown="key"><div v-for="(n, i) in S.voice.names" :key="n.id" class="row vc" :class="{ on: S.voice.name === n.id }" role="option" :aria-selected="S.voice.name === n.id" :tabindex="i === at ? 0 : -1" @focus="at = i" @click="take(i)"><span class="vn">{{ n.t || n.id }}</span><span class="ell ab">{{ n.about }}</span><Ic v-if="S.voice.name === n.id" class="tk" n="check" /><button class="ib" :class="{ wt: coming(n) }" tabindex="-1" :aria-busy="coming(n)" :title="coming(n) ? 'One moment' : T.trying === n.id ? 'Stop' : 'Listen'" :aria-label="(T.trying === n.id ? 'Stop ' : 'Listen to ') + (n.t || n.id)" @click.stop="listenTo(i)"><svg v-if="coming(n)" class="wr" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="6" pathLength="100" stroke-dasharray="25 100" /></svg><Ic v-else :n="T.trying === n.id ? 'stop' : 'unmute'" /></button></div></div></div></template></template>
    <div v-if="S.voice.have && !loading" class="set rm"><span class="s3">{{ sure ? "Voice is off until you load them again." : "Voice files" }}</span><span class="end"><button v-if="sure" class="btn q" @click="sure = false">Keep</button><button class="btn q" @click="sure ? (removeFiles(), (sure = false)) : (sure = true)">{{ sure ? `Remove ${filesSize}` : "Remove" }}</button></span></div></section>
</template>
<style scoped>
.k0{margin-left:8px}.key+.key{margin-left:4px}.lv i{transition:width .08s linear}.end .ell{max-width:220px}
.pc{min-width:112px;text-align:right;color:var(--t2)}[type=range]{appearance:none;width:140px;height:16px;background:linear-gradient(90deg,var(--t3) var(--p),var(--fill) var(--p)) center/100% 4px no-repeat;border-radius:2px;cursor:pointer}[type=range]::-webkit-slider-thumb{appearance:none;width:14px;height:14px;border-radius:50%;background:var(--t1)}
.vs{padding:16px 0 12px;border-bottom:1px solid var(--line)}.vs .cap{padding:0 0 6px}.vc{min-height:36px;margin:0 -8px;width:calc(100% + 16px);cursor:pointer}.vc:hover:not(.on){background:var(--hov)}.vn{width:104px;flex:none}.ab{flex:1;color:var(--t3);font-size:12px}.vc.on .ab{color:var(--t2)}.tk{color:var(--t2)}
.wr{width:16px;height:16px;fill:none;stroke:var(--line2);stroke-width:2;animation:wr 1s linear infinite}.wr circle+circle{stroke:var(--t1)}@keyframes wr{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.wr{animation-duration:4s}}
@container (max-width:640px){.set .end .ell{max-width:120px}}
</style>
