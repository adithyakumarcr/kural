<script setup>
// The app is its own preview: every row changes it at once.
import { computed, onBeforeUnmount, onUnmounted, ref, watch } from "vue"; import { S, fresh, mod } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { ACCENTS, TONES, swatch, toneSwatch, hexToOklch } from "../../colors.js"; import { Ic, Seg } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import Font from "./Font.vue"; import { UI, CODE } from "./fonts.js";
const m = computed(() => (S.look.mode, A.theme())), free = computed(() => S.look.hue != null || S.look.accent[0] === "#"), hue = computed(() => Math.round(S.look.hue ?? ACCENTS.find((a) => a.id === S.look.accent)?.hue ?? 200));
const track = computed(() => `linear-gradient(90deg,${Array.from({ length: 25 }, (_, i) => swatch(i * 15, m.value)).join()})`), mine = computed(() => (free.value ? swatch(S.look.hue ?? S.look.accent, m.value) : ""));
// a colour as a code is used exactly as it is
const hex = ref(S.look.accent[0] === "#" ? S.look.accent : ""), field = ref(null), no = ref("");
function byCode() {
  const s = hex.value.trim().replace(/^#?/, "#"), v = /^#[\da-f]{3}$/i.test(s) ? "#" + [...s.slice(1)].map((c) => c + c).join("") : s; if (!/^#[\da-f]{6}$/i.test(v)) return (no.value = "Write it like #E2001A.");
  A.setLook({ accent: v.toUpperCase() }); no.value = "";   // exactly this colour, see exact() in colors.js
}
// The box grows with the zoom, away from under the mouse: it follows a moment after his last press, the number at once
const next = ref(null); let soon = 0; const zoomed = () => { clearTimeout(soon); if (next.value !== null) A.setZoom(next.value); next.value = null; }, zoomBy = (d) => { next.value = Math.min(5, Math.max(-3, zoom.value + d)); clearTimeout(soon); soon = setTimeout(zoomed, 1200); }; onBeforeUnmount(zoomed);
const zoom = computed(() => next.value ?? (S.look.zoom || 0)), percent = computed(() => Math.round(100 * 1.2 ** zoom.value));
// black is for dark only; in light it shows as neutral
const tones = computed(() => TONES.filter((t) => !t.id || t[m.value])), tone = computed(() => (tones.value.some((t) => t.id === S.look.tone) ? S.look.tone : ""));
const radio = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("[role=radio]")], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.focus(); n.click(); };
// at the end the button stays where the keyboard is, it only does nothing: a disabled one would give the focus to the other
// While he presses, Settings keeps the size it had, so the button stays under his mouse; the app behind it changes at
// once, and the sample line below shows the new size. It follows when he leaves the row or closes.
function size(d, e) { if (e.detail) S.held ||= S.look.size; A.setLook({ size: Math.min(18, Math.max(11, S.look.size + d)) }); }
onUnmounted(() => (S.held = 0));
const KEYS = ["mode", "accent", "hue", "ui", "code", "size", "tone"], start = fresh().look, changed = computed(() => KEYS.some((k) => (S.look[k] ?? null) !== (start[k] ?? null)));
function normal() { const old = Object.fromEntries(KEYS.map((k) => [k, S.look[k]])); const put = (l) => A.setLook({ ...l, hue: l.hue ?? null }); put(start); hex.value = no.value = ""; A.toast("The look is reset", () => put(old)); }
watch(() => S.menu === "hue", (o) => o && setTimeout(() => field.value?.focus(), 30));   // the field is ready to type
</script>
<template>
  <div class="set"><span>Theme</span><Seg :model-value="S.look.mode" :o="[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]" @update:model-value="A.setLook({ mode: $event })" /></div>
  <div class="set"><span>Background</span><span role="radiogroup" aria-label="Background" class="dots" @keydown="radio"><button v-for="t in tones" :key="t.id" role="radio" class="dot" :class="{ on: tone === t.id }" :aria-checked="tone === t.id" :tabindex="tone === t.id ? 0 : -1" :title="t.name" :aria-label="t.name" @click="A.setLook({ tone: t.id })"><i data-swatch class="edge" :style="{ background: toneSwatch(t.id, m) }" /></button></span></div>
  <div class="set"><span>Colour</span><span class="dots"><span role="radiogroup" aria-label="Colour" class="dots" @keydown="radio"><button v-for="a in ACCENTS" :key="a.id" role="radio" class="dot" :class="{ on: !free && S.look.accent === a.id }" :aria-checked="!free && S.look.accent === a.id" :tabindex="(free ? a === ACCENTS[0] : S.look.accent === a.id) ? 0 : -1" :title="a.name" :aria-label="a.name" @click="A.setLook({ accent: a.id })"><i data-swatch :style="{ background: swatch(a, m) }" /></button></span>
      <Menu name="hue" title="Your own colour" right :width="248" :cls="'dot' + (free ? ' on' : '')" :items="[{ slot: 'h' }]"><i v-if="free" data-swatch :style="{ background: mine }" /><i v-else class="pl"><Ic n="add" :s="12" /></i>
        <template #h><div class="hue"><input type="range" min="0" max="359" :value="hue" aria-label="Your own colour" :style="{ '--track': track }" @input="A.setLook({ hue: +$event.target.value }); hex = no = ''" /><input ref="field" v-model="hex" class="field" placeholder="#E2001A" aria-label="Colour as a code" maxlength="7" spellcheck="false" @input="no = ''" @keydown.enter.prevent="byCode" @blur="hex.trim() && byCode()" /><small v-if="no" class="t12 wait" role="alert">{{ no }}</small></div></template></Menu></span></div>
  <div class="set"><span>App font</span><Font k="ui" title="App font" :list="UI" /></div>
  <div class="set"><span>Code font</span><Font k="code" title="Code font" :list="CODE" /></div>
  <div class="set" @mouseleave="S.held = 0"><span>Text size</span><span class="siz"><button class="ib" title="Smaller" aria-label="Smaller" :aria-disabled="S.look.size <= 11" @click="size(-1, $event)"><Ic n="minus" :s="14" /></button><span class="num" aria-live="polite">{{ S.look.size }}</span><button class="ib" title="Bigger" aria-label="Bigger" :aria-disabled="S.look.size >= 18" @click="size(1, $event)"><Ic n="add" :s="14" /></button></span></div>
  <div v-if="S.app" class="set"><span>Zoom</span><span class="siz" @pointerleave="zoomed"><button class="ib" :title="`Zoom out (${mod}-)`" aria-label="Zoom out" :aria-disabled="zoom <= -3" @click="zoomBy(-0.5)"><Ic n="minus" :s="14" /></button><span class="pc" :title="`Back to 100 %: ${mod}0`">{{ percent }} %</span><button class="ib" :title="`Zoom in (${mod}+)`" aria-label="Zoom in" :aria-disabled="zoom >= 5" @click="zoomBy(0.5)"><Ic n="add" :s="14" /></button></span></div>
  <div class="set smp" aria-hidden="true" :style="{ zoom: S.held ? S.look.size / S.held : null }"><span class="mono ell grow"><span class="kw">if</span> elapsed &gt;= <span class="nm">500</span>: <span class="fn">start_arc</span>(<span class="sr">"0O 1lI"</span>)</span><i class="slash run" /><i class="ck on"><Ic n="check" /></i><span class="btn p">Button</span></div>
  <div v-if="changed" class="foot q0"><button class="btn q" @click="normal">Reset</button></div>
</template>
<style scoped>
.edge{box-shadow:inset 0 0 0 1px var(--line2)}.dots{display:flex;align-items:center;gap:0;margin-right:-3px}.dots .dots{margin:0}.dots :deep(.dot){width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none}
.dots :deep(i[data-swatch]){width:16px;height:16px;border-radius:50%;display:block;transition:transform .1s}.dots :deep(.dot:hover i[data-swatch]){transform:scale(1.15)}.dots :deep(.on i[data-swatch]){outline:2px solid var(--t1);outline-offset:2px;transform:none!important}
.pl{width:16px;height:16px;display:grid;place-items:center;color:var(--t3)}.dots :deep(.dot:hover) .pl{color:var(--t1)}
.hue{padding:8px;display:grid;gap:12px}.hue .field{width:100%}
.hue [type=range]{appearance:none;width:100%;height:16px;border-radius:8px;background:var(--track);cursor:pointer}.hue [type=range]::-webkit-slider-thumb{appearance:none;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:var(--acc);box-shadow:0 0 0 1px rgb(0 0 0/.3)}.hue [type=range]::-moz-range-thumb{width:10px;height:10px;border-radius:50%;border:3px solid #fff;background:var(--acc)}
.smp{gap:16px;pointer-events:none;user-select:none}.smp .mono{font-size:13px;min-width:0}.siz .ib[aria-disabled=true]{opacity:.4;cursor:default;background:none}.siz{display:flex;align-items:center;margin-right:-6px}.num{width:28px;text-align:center}.pc{min-width:56px;justify-content:center;padding:0 4px}
</style>
