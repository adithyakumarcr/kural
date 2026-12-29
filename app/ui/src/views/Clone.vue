<script setup>
// The inside of the "Clone a repository" box (views/Dialogs.vue): the address, the folder to clone into, how far it is.
// Closing the box leaves the clone running; it opens as a project when it is done.
import { computed, ref } from "vue"; import { S } from "../core/store.js"; import * as A from "../core/actions.js";
const emit = defineEmits(["close"]);
// where the last one went, else beside the newest project; empty: the host takes "projects" in the home folder
const beside = () => { try { const last = localStorage.getItem("kural.cloneInto"); if (last) return last; } catch { /* no store */ } const dir = S.projects.at(-1)?.repos[0]?.dir || ""; return dir.replace(/[\\/][^\\/]+[\\/]?$/, ""); };
const url = ref(""), into = ref(beside()), why = ref(""), busy = ref(false);
const ends = ref(false), cancel = async () => { ends.value = true; await A.act("project.cloneStop"); };
const run = computed(() => (S.clone?.state === "run" ? S.clone : null));
async function choose() { const f = await A.askFolder("Clone into"); if (f) into.value = f; }
async function go() {
  const mine = S.dialog; if (!url.value.trim() || busy.value) return;
  busy.value = true; why.value = ""; ends.value = false;
  const t = await A.clone(url.value.trim(), into.value.trim(), () => S.dialog !== mine); busy.value = false;
  if (!t) { if (S.dialog === mine) emit("close"); } else if (S.dialog === mine) why.value = t; else A.toast(t);
}
</script>
<template>
  <h2 id="dlg-h" class="t16">Clone a repository</h2>
  <template v-if="run"><p class="s2 mono one ell">{{ run.url }}</p>
    <div class="bar" role="progressbar" :aria-valuenow="run.pct" aria-valuemin="0" aria-valuemax="100" aria-label="Cloning"><i :style="{ width: run.pct + '%' }" /></div>
    <p class="s2" role="status">{{ run.t }} {{ run.pct }} %</p>
    <div class="do"><button type="button" class="btn q" autofocus @click="emit('close')">Hide</button><button type="button" class="btn q" :disabled="ends" @click="cancel">{{ ends ? "Stopping" : "Cancel" }}</button></div></template>
  <form v-else class="f" @submit.prevent="go">
    <label class="s2" for="clone-url">Address</label><input id="clone-url" v-model="url" class="field" placeholder="git@github.com:name/repo.git" spellcheck="false" />
    <label class="s2" for="clone-into">Into the folder</label><span class="in"><input id="clone-into" v-model="into" class="field grow cut" :title="into" placeholder="~/projects" spellcheck="false" /><button v-if="S.app" type="button" class="btn" @click="choose">Choose...</button></span>
    <p v-if="why" class="s2 bad" role="alert">{{ why }}</p>
    <div class="do"><button class="btn p" :disabled="busy || !url.trim()">Clone</button><button type="button" class="btn q" @click="emit('close')">Cancel</button></div></form>
</template>
<style scoped>
.cut{text-overflow:ellipsis}
.f{display:grid;gap:6px}.f label{margin-top:6px}.f p{margin:6px 0 0}.in{display:flex;gap:8px;min-width:0}.in .field{min-width:0}.do{display:flex;gap:8px;margin-top:12px}.one{margin:0;font-size:12px}
.bar{height:4px;border-radius:2px;background:var(--fill);overflow:clip}.bar i{display:block;height:100%;background:var(--acc);transition:width .2s}
</style>
