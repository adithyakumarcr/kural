<script setup>
// The changed files, repo by repo, with the check behind the name of the repo. A click goes to the file below or beside it.
import * as A from "../../core/actions.js"; import { base, folder } from "./state.js"; import Check from "./Check.vue"; import Num from "./Num.js";
defineProps({ g: Object, chat: Object, now: String, viewed: Function }); defineEmits(["pick"]);
</script>
<template>
  <section v-if="g.look.length" class="gr"><h3>Look first</h3><button v-for="x in g.look" :key="x.p" class="row two" :class="{ on: now === x.p, seen: viewed(x.p) }" :data-row="x.p" :title="x.p" :aria-current="now === x.p || undefined" @click="$emit('pick', x.p)"><span class="ell fname">{{ base(x.p) }}</span><Num :p="x.p" :chat="chat" /><small>{{ x.p.split("/")[0] }}, {{ x.t }}</small></button></section>
  <section v-for="r in g.repos" :key="r.r" class="gr"><h3><span class="nmr">{{ r.r }}</span><span class="sp" /><Check :c="r.check" :repo="r.r" /></h3>
    <div v-if="r.check.state === 'err'" class="why"><span class="grow">{{ r.check.why }}</span><button class="btn p" :disabled="chat.status === 'run'" @click="A.fixCheck(r.r, chat)">Fix it</button></div>
    <button v-for="p in r.l" :key="p" class="row" :class="{ on: now === p, seen: viewed(p) }" :data-row="p" :title="p" :aria-current="now === p || undefined" @click="$emit('pick', p)"><span class="ell grow"><span class="fname">{{ base(p) }}</span><span class="s3 dir">{{ folder(p) }}</span></span><Num :p="p" :chat="chat" /></button></section>
</template>
<style scoped>
.gr{padding:0 8px 16px}h3{font-size:13px;line-height:20px;min-height:28px;display:flex;align-items:center;gap:8px;padding:0 8px;font-weight:500}h3 :deep(.ck1){font-weight:400}.nmr{white-space:nowrap}
.dir{margin-left:8px}.seen .fname,.seen :deep(.nums *){color:var(--t3)}
.row.two{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;padding:4px 8px 6px}.row.two small{grid-column:1/-1}.why{display:flex;gap:8px;align-items:flex-start;padding:0 8px 8px;color:var(--t2)}
</style>
