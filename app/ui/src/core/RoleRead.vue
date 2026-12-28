<script setup>
// A role out of a file of the project: he reads it before it is used the first time, and again when it changed.
import { computed, ref } from "vue"; import { S, repoName } from "./store.js"; import * as A from "./actions.js"; import * as R from "./roles.js"; import { Ic } from "../parts/index.js";
const r = computed(() => R.roleOf(S.dialog?.id)), busy = ref(false), emit = defineEmits(["close"]);
async function yes() { const { id, then } = S.dialog, sum = r.value.sum; busy.value = true; const a = await A.call("role.accept", { id, sum }); busy.value = false; if (a.ok) { emit("close"); then?.(); } }      // it changed this moment: the new text stands here now
</script>
<template>
  <template v-if="r"><h2 id="dlg-h" class="t16 h"><Ic :n="r.sign" :s="16" :style="{ color: R.colorOf(r.color) }" /><span class="ell">{{ r.name }}</span></h2>
    <p class="s2">This role comes from <span class="mono">{{ repoName(r.file, r.project) }}</span>. Somebody else may have written it, so read it first.</p>
    <pre class="mono txt" tabindex="0">{{ r.does ? `${r.does}\n\n` : "" }}{{ r.instructions }}</pre>
    <div class="do"><button class="btn p" :disabled="busy" @click="yes">Use this role</button><button class="btn q" autofocus @click="emit('close')">Cancel</button></div></template>
  <template v-else><h2 id="dlg-h" class="t16">This role is not there any more</h2><div class="do"><button class="btn p" autofocus @click="emit('close')">Close</button></div></template>
</template>
<style scoped>.h{display:flex;align-items:center;gap:8px}.txt{white-space:pre-wrap;overflow-wrap:anywhere;max-height:40vh;overflow:auto;margin:12px 0 0;padding:8px 12px;border-radius:6px;background:var(--fill);font-size:12px;line-height:18px;user-select:text}</style>
