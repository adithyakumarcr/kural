<script setup>
// The offer of the faster Tab completion, its download and what went wrong: the words and their buttons, wherever it stands
// (above the chat box, in the dialog, at its row in Settings).
import { act } from "./actions.js";
const p = defineProps({ card: { type: Object, required: true }, big: Boolean });      // big: the dialog's buttons
const emit = defineEmits(["done", "did"]);      // did: the button he pressed is gone now
async function press(b) {
  if (b.copy) return void navigator.clipboard.writeText(b.copy).catch(() => {});
  act("tab.do", { what: b.what, ...(b.model ? { model: b.model } : {}) }); if (b.what === "no") emit("done"); emit("did", b.what);
}
</script>
<template>
  <span class="tx">{{ p.card.text }}</span><span class="bs" :class="{ do: p.big }"><button v-for="b in p.card.buttons" :key="b.t" type="button" class="btn" :class="{ p: b.main, q: !b.main }" @click="press(b)">{{ b.t }}</button><slot /></span>
</template>
<style scoped>
.tx{flex:1 1 240px;min-width:0}.bs{display:flex;gap:8px;flex:none;margin-left:auto}.bs.do{margin:24px 0 0}
</style>
