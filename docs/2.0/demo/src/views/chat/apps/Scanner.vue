<script setup>
// Line scanner: one height profile across a seam. The size of the drawing comes from ProfileChart.vue
import { ref, computed, onMounted, onUnmounted } from "vue"; import { el } from "./el.js"; import { CHART } from "./model.js";
const p = defineProps({ m: Object }), at = ref(null), N = 121, pts = Array.from({ length: N }, (_, i) => { const x = i / (N - 1), g = Math.max(0, 1 - Math.abs(x - 0.52) / 0.13); return { mm: x * 60, z: 12 + 0.5 * x - 7.4 * g + 0.09 * Math.sin(i * 2.1) + 0.06 * Math.sin(i * 5.3) }; });
const Z = 16, L = 34, B = 26, wide = ref(640), W = computed(() => Math.max(200, Math.min(p.m.w * 1.25, wide.value))), H = computed(() => Math.max(150, Math.round((p.m.h / p.m.w) * W.value))), xy = (q) => [L + (q.mm / 60) * (W.value - L - 6), 8 + (1 - q.z / Z) * (H.value - B - 8)], line = computed(() => pts.map((q, i) => (i ? "L" : "M") + xy(q).map((v) => v.toFixed(1)).join(" ")).join("")), deep = Math.min(...pts.map((q) => q.z)), top = pts.reduce((a, q) => a + (Math.abs(q.mm - 31) > 10 ? q.z : 0), 0) / pts.filter((q) => Math.abs(q.mm - 31) > 10).length;
const page = ref(null); let ro; onMounted(() => { ro = new ResizeObserver(() => (wide.value = (page.value?.clientWidth || 704) - 64)); ro.observe(page.value); }); onUnmounted(() => ro?.disconnect());
const move = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W.value; at.value = pts[Math.max(0, Math.min(N - 1, Math.round(((x - L) / (W.value - L - 6)) * (N - 1))))]; };
const step = (e, d) => { const i = at.value ? pts.indexOf(at.value) : 0; at.value = pts[Math.max(0, Math.min(N - 1, i + d))]; };
</script>
<template>
  <div ref="page" class="sn" data-guest v-bind="el('page', 'Whole page', { file: CHART, prop: 'page' })"><h1>Height profile</h1><p>{{ at ? `At ${at.mm.toFixed(1)} mm: ${at.z.toFixed(2)} mm high` : `Sample part, 60 mm wide. The groove is ${(top - deep).toFixed(1)} mm deep.` }}</p>
    <svg v-if="!m.none" :viewBox="`0 0 ${W} ${H}`" :style="{ width: W + 'px', height: H + 'px' }" role="img" tabindex="0" :aria-label="`Height profile: flat at 12 mm, with a groove ${(top - deep).toFixed(1)} mm deep in the middle`" v-bind="el('chart', 'Chart', { file: CHART, prop: 'canvas' })" @pointermove="move" @pointerleave="at = null" @keydown.right.prevent="step($event, 1)" @keydown.left.prevent="step($event, -1)">
      <g v-for="z in [0, 5, 10, 15]" :key="z"><line :x1="L" :x2="W - 6" :y1="xy({ mm: 0, z })[1]" :y2="xy({ mm: 0, z })[1]" class="gr" /><text :x="L - 8" :y="xy({ mm: 0, z })[1] + 4" text-anchor="end">{{ z }}</text></g><text v-for="q in [0, 20, 40, 60]" :key="q" :x="xy({ mm: q, z: 0 })[0]" :y="H - 6" :text-anchor="q === 60 ? 'end' : 'middle'">{{ q }}{{ q === 60 ? " mm" : "" }}</text>
      <path :d="`${line}L${W - 6} ${xy({ mm: 0, z: 0 })[1]}L${L} ${xy({ mm: 0, z: 0 })[1]}Z`" class="ar" /><path :d="line" class="pf" /><g v-if="at"><line :x1="xy(at)[0]" :x2="xy(at)[0]" y1="8" :y2="H - B" class="cx" /><circle :cx="xy(at)[0]" :cy="xy(at)[1]" r="4.5" class="ct" /></g></svg></div>
</template>
<style scoped>
.sn{height:100%;width:100%;overflow:auto;scrollbar-width:thin;background:#fff;color:#1f2528;font:400 14px/20px "IBM Plex Sans",system-ui,sans-serif;padding:28px 32px;font-variant-numeric:tabular-nums}h1{font-size:20px;line-height:28px;font-weight:600;margin-bottom:4px}p{color:#4b5254}
svg{display:block;margin-top:20px;touch-action:none}text{fill:#626a6c;font-size:12px}.gr{stroke:#e3e7e7}.gr,.pf,.cx{vector-effect:non-scaling-stroke}.pf{fill:none;stroke:#1f74b8;stroke-width:2;stroke-linejoin:round}.ar{fill:#1f74b8;opacity:.09}.cx{stroke:#879092}.ct{fill:#1f74b8;stroke:#fff;stroke-width:2}
</style>
