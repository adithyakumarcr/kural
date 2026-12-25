<script setup>
// Weld timer: the arc-on time per shift, from the numbers in timer.js
import { ref } from "vue"; import { el } from "./el.js"; import { TIMER, TIMEPAGE } from "./model.js";
defineProps({ m: Object }); const at = ref(null), sum = (v) => v.reduce((a, b) => a + b, 0).toFixed(1), DAY = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
</script>
<template>
  <div class="tm" data-guest v-bind="el('page', 'Whole page', { file: TIMEPAGE, prop: 'page' })"><h1 v-bind="el('title', 'Title', { file: TIMEPAGE, prop: 'h1' })">{{ m.title }}</h1>
    <p v-if="!m.s.length">There are no numbers in timer.js.</p><template v-else>
    <div class="lg"><span v-for="(s, i) in m.s" :key="s.n"><i :class="'c' + i" />{{ s.n }} shift <b>{{ sum(s.v) }} h</b></span></div>
    <div class="ch" role="group" :aria-label="m.title" v-bind="el('chart', 'Chart', { file: TIMER, prop: 'hours' })" @mouseleave="at = null"><span v-for="g in [1, 0.5, 0]" :key="g" class="gl" :style="{ bottom: g * 100 + '%' }"><em>{{ g * m.top }}{{ g === 1 ? " h" : "" }}</em></span>
      <div v-for="(d, k) in m.days" :key="d" class="dy" :class="{ on: at === k }" @mouseenter="at = k"><button v-for="(s, i) in m.s" :key="s.n" class="br" :class="'c' + i" :style="{ height: ((s.v[k] || 0) / m.top) * 100 + '%' }" :aria-label="`${DAY[d] || d}, ${s.n} shift: ${s.v[k] ?? 0} hours`" @focus="at = k" /><small>{{ d }}</small>
        <span v-if="at === k" class="tip" :class="{ l: k > m.days.length / 2 }"><b>{{ DAY[d] || d }}</b><span v-for="(s, i) in m.s" :key="s.n"><i :class="'c' + i" />{{ s.n }}<b>{{ s.v[k] ?? 0 }} h</b></span></span></div></div></template></div>
</template>
<style scoped>
.tm{height:100%;width:100%;overflow:auto;scrollbar-width:thin;background:#fff;color:#1f2528;font:400 14px/20px "IBM Plex Sans",system-ui,sans-serif;padding:28px 32px;font-variant-numeric:tabular-nums}h1{font-size:20px;line-height:28px;font-weight:600;margin-bottom:8px;width:fit-content}
.lg{display:flex;gap:20px;flex-wrap:wrap;margin-bottom:32px;color:#4b5254}i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px}.lg b{font-weight:600;color:#1f2528;margin-left:4px}.c0{background:#1f74b8}.c1{background:#c8701d}.c2{background:#00866f}
.ch{position:relative;height:280px;margin:0 0 40px 36px;display:flex}.gl{position:absolute;left:0;right:0;border-top:1px solid #e3e7e7}.gl em{position:absolute;right:100%;margin-right:10px;top:-10px;font-style:normal;font-size:12px;color:#626a6c;white-space:nowrap}
.dy{flex:1;display:flex;align-items:flex-end;justify-content:center;gap:2px;position:relative;min-width:0}.br{width:min(24px,30%);border-radius:4px 4px 0 0;transition:height .25s;cursor:default}.dy small{position:absolute;top:calc(100% + 8px);font-size:12px;color:#626a6c}.ch:has(.on) .dy:not(.on) .br{opacity:.45}
.tip{position:absolute;left:calc(50% + 32px);top:0;z-index:2;background:#fff;border:1px solid #c7cecf;border-radius:6px;padding:8px 12px;display:grid;gap:4px;white-space:nowrap;font-size:13px;pointer-events:none}.tip.l{left:auto;right:calc(50% + 32px)}.tip>span{display:flex;align-items:center;color:#4b5254}.tip>span b{margin-left:auto;padding-left:16px;color:#1f2528;font-weight:600}.tip>b{font-weight:600}
</style>
