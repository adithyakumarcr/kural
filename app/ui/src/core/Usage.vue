<script setup>
// How much of the plan is used: Claude's, or ChatGPT's while he looks at a chat that runs on it. Quiet until 70 %, amber from 80 %, at the limit it says when it goes on.
import { computed } from "vue"; import { S, chat } from "./store.js"; import * as A from "./actions.js"; import Menu from "../kit/Menu.vue"; import { resets } from "./words.js"; import { AIS, aiOf, limitsOf, windows as of } from "./ais.js";
const top = computed(() => (S.page === "chat" && aiOf(chat.value?.model) === "codex" ? of(limitsOf("codex"))[0]?.[1] : S.usage?.session)), full = computed(() => (top.value?.used || 0) >= 100), show = computed(() => (top.value?.used || 0) >= 70);
const rows = computed(() => of(S.usage));
const others = computed(() => ["codex", "agy"].map((id) => [AIS[id].name, of(limitsOf(id))]).filter((x) => x[1].length));
</script>
<template>
  <Menu v-if="show" name="usage" title="Usage" right :width="280" :items="[{ slot: 'u' }, '-', { t: 'AI settings', run: () => A.settingsPage('AI') }]"><span :class="{ wait: top.used >= 80 }">{{ full && top.resets ? (S.narrow ? "" : "Limit until ") + resets(top.resets) : Math.round(top.used) + " %" }}</span>
    <template #u><div class="u"><b v-if="others.length" class="who">Claude</b><template v-for="[t, r] in rows" :key="t"><span>{{ t }}</span><span class="meter" :class="{ hot: r.used >= 80 }"><i :style="{ width: r.used + '%' }" /></span><span class="n">{{ Math.round(r.used) }} %</span><small class="s3 t12">{{ r.resets ? "Free again " + resets(r.resets) : "" }}</small></template>
      <template v-for="[n, l] in others" :key="n"><b class="who">{{ n }}</b><template v-for="[t, r] in l" :key="t"><span>{{ t }}</span><span class="meter" :class="{ hot: r.used >= 80 }"><i :style="{ width: r.used + '%' }" /></span><span class="n">{{ Math.round(r.used) }} %</span><small class="s3 t12">{{ r.resets ? "Free again " + resets(r.resets) : "" }}</small></template></template></div></template></Menu>
</template>
<style scoped>.u{padding:8px;display:grid;grid-template-columns:auto 1fr 40px;gap:0 12px;align-items:center}.u .meter{width:100%}.n{text-align:right}.who{grid-column:1/-1;margin:4px 0}.u small{grid-column:1/-1;margin-bottom:8px}.u small:last-child{margin:0}</style>
