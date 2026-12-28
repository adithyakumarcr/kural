<script setup>
// "From Kural 1.3": only there while something is still to bring over. What it is, how far it is, and the way into the wizard.
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as M from "../../core/move.js";
const i = computed(() => S.import), rows = computed(() => M.rowsOf(i.value?.found).map((r) => r.t));
</script>
<template>
  <section class="grp"><div v-if="i?.state === 'run'" class="set"><span>Bringing over<small role="status">{{ M.NAME[i.what] }}{{ i.of ? `, ${i.n} of ${i.of}` : "" }}</small></span><span class="meter"><i :style="{ width: M.percent(i) + '%' }" /></span><button class="btn" @click="M.open">Show</button></div>
    <div v-else-if="i?.state === 'done'" class="set"><span>Not everything came along yet<small>{{ i.hands.map((h) => h.t).join(". ") }}</small></span><button class="btn p" @click="M.open">Show</button></div>
    <div v-else class="set"><span>Not here yet<small>{{ rows.join(", ") }}</small></span><button class="btn p" @click="M.open">Bring over...</button></div></section>
</template>
