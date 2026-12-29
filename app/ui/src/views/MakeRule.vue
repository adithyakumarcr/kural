<script setup>
// The inside of "Make it a rule" (Dialogs.vue): his message, made short by himself, and who has the rule.
import { ref } from "vue"; import { S } from "../core/store.js"; import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import { make, toKural, toRules, whose, who } from "../core/rules.js";
const emit = defineEmits(["close"]), text = ref(S.dialog.t), project = S.dialog.project, to = ref({ who: "me", repo: "" }), busy = ref(false);
async function go() { if (!text.value.trim() || busy.value) return; busy.value = true; const r = await make({ project, t: text.value.trim(), ...to.value }); busy.value = false; if (r.ok) emit("close"); }
const all = () => { emit("close"); to.value.who === "every" ? toKural() : toRules(); };
</script>
<template>
  <h2 id="dlg-h" class="t16">Make it a rule</h2><p class="s2">One short sentence works best. Kural follows it in every chat{{ to.who === "every" ? "" : " of this project" }}, from the next message on.</p>
  <form class="f" @submit.prevent="go"><textarea v-model="text" class="field" rows="3" aria-label="The rule" autofocus @keydown.enter.exact.prevent="go" />
    <div class="do"><Menu name="mkrule" title="Who has this rule" :width="300" :items="whose(to, (w, repo) => (to = { who: w, repo }))">{{ who(to) }}<Ic n="chevron" :s="12" /></Menu></div>
    <div class="do"><button class="btn p" :disabled="busy || !text.trim()">Keep the rule</button><button type="button" class="btn q" @click="emit('close')">Cancel</button><span class="sp" /><button type="button" class="btn q" @click="all">All rules</button></div></form>
</template>
<style scoped>.f{display:grid;gap:12px}.do{display:flex;gap:8px}.do .mroot{margin-left:-8px}</style>
