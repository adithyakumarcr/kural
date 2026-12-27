<script setup>
// The changed files, repo by repo. A click goes to the file below or beside it. V.now is read here, so that only this list is drawn again while he scrolls.
import { V, base, folder, repoOf } from "./state.js"; import { repoName } from "../../core/store.js"; import Num from "./Num.js";
defineProps({ g: Object }); defineEmits(["pick"]);
</script>
<template>
  <section v-if="g.look.length" class="gr"><h3>Look first</h3><button v-for="{ f, t } in g.look" :key="f.path" class="row two" :class="{ on: V.now === f.path, seen: f.viewed }" :data-row="f.path" :title="f.path" :aria-current="V.now === f.path || undefined" @click="$emit('pick', f.path)"><span class="ell fname">{{ base(f.path) }}</span><Num :f="f" /><small>{{ repoName(repoOf(f.path)) }}, {{ t }}</small></button></section>
  <section v-for="r in g.repos" :key="r.r" class="gr"><h3><span class="nmr">{{ repoName(r.r) }}</span></h3>
    <button v-for="f in r.l" :key="f.path" class="row" :class="{ on: V.now === f.path, seen: f.viewed }" :data-row="f.path" :title="f.path" :aria-current="V.now === f.path || undefined" @click="$emit('pick', f.path)"><span class="ell grow"><span class="fname">{{ base(f.path) }}</span><span class="s3 dir">{{ folder(f.path) }}</span></span><Num :f="f" /></button></section>
  <section v-for="[t, l, k] in [['Waits', g.wait, 'wait'], ['Not in a commit', g.out, 'out']].filter((x) => x[1].length)" :key="t" class="gr"><h3>{{ t }}</h3><button v-for="f in l" :key="f.path" class="row two" :class="{ on: V.now === f.path, seen: f.viewed }" :data-row="f.path" :title="f.path" :aria-current="V.now === f.path || undefined" @click="$emit('pick', f.path)"><span class="ell fname">{{ base(f.path) }}</span><Num :f="f" /><small>{{ f[k] }}</small></button></section>
</template>
<style scoped>
.gr{padding:0 8px 16px}h3{font-size:13px;line-height:20px;min-height:28px;display:flex;align-items:center;gap:8px;padding:0 8px;font-weight:500}.nmr{white-space:nowrap}
.dir{margin-left:8px}.seen .fname,.seen :deep(.nums *){color:var(--t3)}
.row.two{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;padding:4px 8px 6px}.row.two small{grid-column:1/-1}
</style>
