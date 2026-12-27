<script setup>
// How full the conversation is, as in Claude: a small ring; a click opens the card with its parts and "Compact now".
// Grey; amber from 80 %. The numbers are Claude Code's own, or ChatGPT's (app/host/claude/context.js).
import { computed, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import Menu from "../kit/Menu.vue"; import { AIS, aiOf } from "./ais.js";
const p = defineProps({ c: Object, up: Boolean });
const x = computed(() => p.c.context), name = computed(() => "context-" + p.c.id);
const pct = computed(() => Math.min(100, Math.round((100 * x.value.used) / x.value.window)));
const n = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}K` : String(v));
const share = (v) => { const s = (100 * v) / x.value.window; return s >= 10 ? Math.round(s) : +s.toFixed(1); };
const SHADE = [85, 66, 52, 40, 31, 24, 19];   // the parts in tones of one colour, in the order of the table
const parts = computed(() => { let i = 0; return (x.value.parts || []).map((y) => ({ ...y, tone: y.t === "Free space" ? "free" : y.t === "Kept for compacting" ? "kept" : "used", shade: SHADE[Math.min(i++, SHADE.length - 1)] })); });
const left = computed(() => (x.value.compactAt ? x.value.compactAt - x.value.used : 0));
watch(() => S.menu === name.value, (open) => open && A.act("chat.context", { id: p.c.id }));
const compact = () => { S.menu = null; A.act("chat.compact", { id: p.c.id }); };
</script>
<template>
  <Menu v-if="c.id && x?.window" class="ctxm" :name="name" :title="`Context ${n(x.used)} / ${n(x.window)} (${pct} %)`" :up="up" right :width="280" :cls="'ib ctx' + (pct >= 80 ? ' full' : '')" >
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" /><circle cx="8" cy="8" r="6" pathLength="100" :stroke-dasharray="Math.max(3, pct) + ' 100'" /></svg>
    <template #menu><div class="card" :class="{ full: pct >= 80 }">
      <div class="hd"><b>Context</b><span class="s3">{{ pct }} % used</span></div>
      <div class="nu">{{ n(x.used) }} / {{ n(x.window) }}</div>
      <div class="bar" aria-hidden="true"><template v-if="parts.length"><i v-for="y in parts.filter((z) => z.tone !== 'free')" :key="y.t" :class="y.tone" :style="{ width: share(y.n) + '%', '--s': y.shade + '%' }" /></template><i v-else class="used" :style="{ width: pct + '%', '--s': '66%' }" /></div>
      <table v-if="parts.length"><tbody><tr v-for="y in parts" :key="y.t"><td><i class="dot" :class="y.tone" :style="{ '--s': y.shade + '%' }" /><span>{{ y.t }}</span></td><td>{{ n(y.n) }}</td><td class="s3">{{ share(y.n) }} %</td></tr></tbody></table>
      <p v-else class="s3">The parts show after the next answer.</p>
      <p v-if="left > 0" class="s2">{{ n(left) }} until it is compacted</p>
      <button type="button" class="btn" :disabled="c.status !== 'idle'" :title="c.status !== 'idle' ? 'Kural still works' : AIS[aiOf(p.c.model)].name + ' summarises the conversation so far, to make room'" @click="compact">Compact now</button></div></template>
  </Menu>
</template>
<style scoped>
svg{transform:rotate(-90deg)}circle{fill:none;stroke:var(--line2);stroke-width:2.5}circle+circle{stroke:var(--t3)}.full circle+circle{stroke:var(--mark)}
.card{padding:8px 8px 4px;display:grid;gap:8px;cursor:default;font-variant-numeric:tabular-nums}.hd{display:flex;justify-content:space-between;gap:8px}.nu{font-size:20px;line-height:24px}
.bar{display:flex;gap:1px;height:6px;border-radius:3px;overflow:hidden;background:var(--fill)}.bar i{display:block;flex:none;height:100%}
.used{background:color-mix(in srgb,var(--text-primary) var(--s),var(--up))}.full .used{background:color-mix(in srgb,var(--mark) var(--s),var(--up))}.kept{background:repeating-linear-gradient(135deg,var(--line2) 0 2px,transparent 2px 4px)}.free{background:var(--fill)}
table{width:100%;border-collapse:collapse;font-size:12px;line-height:20px}td{padding:0;text-align:right;white-space:nowrap}td:first-child{text-align:left;width:100%}td+td{padding-left:12px}.dot{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px}
p{margin:0;font-size:12px;line-height:16px}.btn{justify-self:start}
</style>
