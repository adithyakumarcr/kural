<script setup>
// The app is its own preview: every row changes it at once.
import { computed, ref, watch } from "vue"; import { S, fresh } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { ACCENTS, swatch, hexToOklch } from "../../core/colors.js"; import { Ic, Seg } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import Font from "./Font.vue"; import { UI, CODE } from "./fonts.js";
const m = computed(() => (S.look.mode, A.mode())), free = computed(() => S.look.hue != null || S.look.accent[0] === "#"), hue = computed(() => Math.round(S.look.hue ?? ACCENTS.find((a) => a.id === S.look.accent)?.hue ?? 200));
const track = computed(() => `linear-gradient(90deg,${Array.from({ length: 25 }, (_, i) => swatch(i * 15, m.value)).join()})`), mine = computed(() => (free.value ? swatch(S.look.hue ?? S.look.accent, m.value) : ""));
// a colour as a code is used exactly as it is
const hex = ref(S.look.accent[0] === "#" ? S.look.accent : ""), field = ref(null), no = ref("");
function byCode() {
  const s = hex.value.trim().replace(/^#?/, "#"), v = /^#[\da-f]{3}$/i.test(s) ? "#" + [...s.slice(1)].map((c) => c + c).join("") : s; if (!/^#[\da-f]{6}$/i.test(v)) return (no.value = "Write it like #E2001A.");
  A.setLook({ accent: v.toUpperCase() }); no.value = "";   // exactly this colour, see exact() in colors.js
}
const radio = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("[role=radio]")], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.focus(); n.click(); };
const size = (d) => A.setLook({ size: Math.min(18, Math.max(11, S.look.size + d)) });
const KEYS = ["mode", "accent", "hue", "ui", "code", "size"], start = fresh().look, changed = computed(() => KEYS.some((k) => (S.look[k] ?? null) !== start[k]));
function normal() { const old = Object.fromEntries(KEYS.map((k) => [k, S.look[k]])); const put = (l) => { A.setLook({ mode: l.mode, accent: l.accent, ui: l.ui, code: l.code, size: l.size }); if (l.hue != null) A.setLook({ hue: l.hue }); }; put(start); hex.value = no.value = ""; A.toast("The look is reset", () => put(old)); }
watch(() => S.menu === "hue", (o) => o && setTimeout(() => field.value?.focus(), 30));   // the field is ready to type
</script>
<template>
  <div class="set"><span>Theme</span><Seg :model-value="S.look.mode" :o="[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]" @update:model-value="A.setLook({ mode: $event })" /></div>
  <div class="set"><span>Colour</span><span class="dots"><span role="radiogroup" aria-label="Colour" class="dots" @keydown="radio"><button v-for="a in ACCENTS" :key="a.id" role="radio" class="dot" :class="{ on: !free && S.look.accent === a.id }" :aria-checked="!free && S.look.accent === a.id" :tabindex="(free ? a === ACCENTS[0] : S.look.accent === a.id) ? 0 : -1" :title="a.name" :aria-label="a.name" @click="A.setLook({ accent: a.id })"><i data-swatch :style="{ background: swatch(a, m) }" /></button></span>
      <Menu name="hue" title="Your own colour" right :width="248" :cls="'dot' + (free ? ' on' : '')" :items="[{ slot: 'h' }]"><i v-if="free" data-swatch :style="{ background: mine }" /><i v-else class="pl"><Ic n="add" :s="12" /></i>
        <template #h><div class="hue"><input type="range" min="0" max="359" :value="hue" aria-label="Your own colour" :style="{ '--track': track }" @input="A.setLook({ hue: +$event.target.value }); hex = no = ''" /><input ref="field" v-model="hex" class="field" placeholder="#E2001A" aria-label="Colour as a code" maxlength="7" spellcheck="false" @input="no = ''" @keydown.enter.prevent="byCode" @blur="hex.trim() && byCode()" /><small v-if="no" class="t12 wait" role="alert">{{ no }}</small></div></template></Menu></span></div>
  <div class="set"><span>App font</span><Font k="ui" title="App font" :list="UI" /></div>
  <div class="set"><span>Code font</span><Font k="code" title="Code font" :list="CODE" /></div>
  <div class="set"><span>Text size</span><span class="siz"><button class="ib" title="Smaller" aria-label="Smaller" :disabled="S.look.size <= 11" @click="size(-1)"><Ic n="minus" :s="14" /></button><span class="num" aria-live="polite">{{ S.look.size }}</span><button class="ib" title="Bigger" aria-label="Bigger" :disabled="S.look.size >= 18" @click="size(1)"><Ic n="add" :s="14" /></button></span></div>
  <div class="set smp" aria-hidden="true"><span class="mono ell grow"><span class="kw">if</span> elapsed &gt;= <span class="nm">500</span>: <span class="fn">start_arc</span>(<span class="sr">"0O 1lI"</span>)</span><i class="slash run" /><i class="ck on"><Ic n="check" /></i><span class="btn p">Button</span></div>
  <div v-if="changed" class="foot q0"><button class="btn q" @click="normal">Reset</button></div>
</template>
<style scoped>
.dots{display:flex;align-items:center;gap:0;margin-right:-3px}.dots .dots{margin:0}.dots :deep(.dot){width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none}
.dots :deep(i[data-swatch]){width:16px;height:16px;border-radius:50%;display:block;transition:transform .1s}.dots :deep(.dot:hover i[data-swatch]){transform:scale(1.15)}.dots :deep(.on i[data-swatch]){outline:2px solid var(--t1);outline-offset:2px;transform:none!important}
.pl{width:16px;height:16px;display:grid;place-items:center;color:var(--t3)}.dots :deep(.dot:hover) .pl{color:var(--t1)}
.hue{padding:8px;display:grid;gap:12px}.hue .field{width:100%}
.hue [type=range]{appearance:none;width:100%;height:16px;border-radius:8px;background:var(--track);cursor:pointer}.hue [type=range]::-webkit-slider-thumb{appearance:none;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:var(--acc);box-shadow:0 0 0 1px rgb(0 0 0/.3)}.hue [type=range]::-moz-range-thumb{width:10px;height:10px;border-radius:50%;border:3px solid #fff;background:var(--acc)}
.smp{gap:16px;pointer-events:none;user-select:none}.smp .mono{font-size:13px;min-width:0}.siz{display:flex;align-items:center;margin-right:-6px}.num{width:28px;text-align:center}
</style>
