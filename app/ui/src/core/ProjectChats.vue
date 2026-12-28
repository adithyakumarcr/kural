<script setup>
// Under a project in the list of projects: a row for each chat in it that waits, stopped, is finished or works. It leads there.
import { computed } from "vue"; import { S, tells, wordOf, MOST } from "./store.js"; import * as A from "./actions.js";
const p = defineProps({ p: Object }), emit = defineEmits(["more"]), all = computed(() => tells(p.p.id)), l = computed(() => (all.value.length > MOST ? all.value.slice(0, MOST - 1) : all.value));
const visit = (c) => { S.menu = null; A.bring(c.id); };
</script>
<template>
  <button v-for="x in l" :key="x.c.id" class="row sub" role="menuitem" :title="`${x.c.title}: ${wordOf(x)}`" @click="visit(x.c)"><span class="grow ell">{{ x.c.title }}</span><i class="slash" :class="x.k === 'done' ? 'new' : x.k" role="img" :aria-label="wordOf(x)" /></button>
  <button v-if="all.length > l.length" class="row sub s3" role="menuitem" @click="emit('more')">{{ all.length - l.length }} more</button>
</template>
<style scoped>.sub{padding-left:20px;color:var(--t2)}.sub:hover{color:var(--t1)}.sub:focus-visible{outline-offset:-2px}</style>
