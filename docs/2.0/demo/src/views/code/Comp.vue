<script setup>
// The panel tab "Tab Completion" of Kural 1.x: on, how fast, which engine. Owner: code-side
import { S } from "../../core/store.js"; import { Sw, Seg } from "../../parts/index.js";
const SPEED = ["Instant", "Fast", "Normal", "Relaxed", "Slow"], ENGINE = [["Auto", "The one that answers first"], ["Local model", "Stays on this computer"], ["Claude", "Uses a little of your plan"]];
</script>
<template>
  <div class="scroll cpl"><span>Tab Completion</span><span><Sw v-model="S.tabc.on" label="Tab Completion" /></span>
    <template v-if="S.tabc.on"><span>Speed</span><Seg v-model="S.tabc.speed" :o="SPEED.map((x) => [x, x])" /><span>Engine</span><span class="ro"><Seg v-model="S.tabc.engine" :o="ENGINE.map(([x]) => [x, x])" /><span class="s3 t12">{{ ENGINE.find((e) => e[0] === S.tabc.engine)?.[1] }}</span></span></template></div>
</template>
<style scoped>
.cpl{flex:1;min-height:0;padding:8px 20px 16px;display:grid;grid-template-columns:minmax(110px,150px) minmax(0,1fr);gap:4px 16px;align-content:start;align-items:center}.cpl>*{min-height:28px;display:flex;align-items:center}.cpl>:nth-child(odd){color:var(--t2)}.ro{gap:12px;flex-wrap:wrap}.cpl :deep(.seg){flex-wrap:wrap}
</style>
