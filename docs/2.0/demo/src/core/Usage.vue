<script setup>
// How much of the Claude plan is used, while Claude works. Quiet until 70 %, amber from 80 %, at the limit it says when it goes on. A click: two meters, nothing else. Owner: settings
import { computed } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import Menu from "../kit/Menu.vue";
const full = computed(() => S.faults.some((f) => f.id === "limit")), show = computed(() => A.inUse() === "claude" && (full.value || S.usage >= 70)), rows = computed(() => [["5 hours", Math.round(S.usage), /\d/.test(S.resets) ? S.resets : "15:40"], ["Week", S.week, "Monday"]]);
</script>
<template>
  <Menu v-if="show" name="usage" title="Usage" right :width="280" :items="[{ slot: 'u' }, '-', { t: 'AI settings', run: () => A.settingsPage('AI') }]"><span :class="{ wait: full || S.usage >= 80 }">{{ full ? (S.narrow ? "" : "Limit until ") + S.resets : Math.round(S.usage) + " %" }}</span>
    <template #u><div class="u"><template v-for="[t, v, until] in rows" :key="t"><span>{{ t }}</span><span class="meter" :class="{ hot: v >= 80 }"><i :style="{ width: v + '%' }" /></span><span class="n">{{ v }} %</span><small class="s3 t12">Free again {{ until }}</small></template></div></template></Menu>
</template>
<style scoped>.u{padding:8px;display:grid;grid-template-columns:auto 1fr 40px;gap:0 12px;align-items:center}.u .meter{width:100%}.n{text-align:right}.u small{grid-column:1/-1;margin-bottom:8px}.u small:last-child{margin:0}</style>
