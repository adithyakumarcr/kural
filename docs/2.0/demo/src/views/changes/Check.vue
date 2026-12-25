<script setup>
// The tests of a repo behind its name: passed is quiet, failed is red. Nothing at all when the repo has no tests.
import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js";
defineProps({ c: Object, repo: String });
</script>
<template>
  <span v-if="c.state === 'ok'" class="ck1 s3" title="With the code as it is now"><Ic n="check" :s="12" />{{ c.text }}</span><span v-else-if="c.state === 'run'" class="ck1 s3">running</span>
  <span v-else-if="c.state === 'none'" class="ck1 s3">not checked<button class="btn q" :title="c.cmd" @click="A.runCheck(repo)">Run</button></span><span v-else-if="c.state === 'err'" class="ck1 bad">{{ c.text }}</span>
</template>
<style scoped>.ck1{display:inline-flex;align-items:center;gap:4px;flex:none;white-space:nowrap}.btn.q{height:24px;margin-right:-8px;color:var(--t1)}</style>
