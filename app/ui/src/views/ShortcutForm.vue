<script>
let begun = null;      // a new one he had begun when the box closed: it is there again the next time
</script>
<script setup>
// A shortcut for messages: its name and its words. d: {text: a message he wants to keep} | {was: the one he changes} | {done(name)}
import { computed, onMounted, onUnmounted, ref } from "vue"; import { S, mod } from "../core/store.js"; import * as A from "../core/actions.js"; import { nameFrom, places } from "../core/shortcuts.js";
const p = defineProps({ d: Object }), emit = defineEmits(["close"]), had = S.shortcuts.list.find((s) => s.name === p.d.was), free = (n) => { let t = n, i = 2; while (t && S.shortcuts.list.some((s) => s.name === t)) t = `${n}-${i++}`; return t; };
const name = ref(had?.name || (p.d.text ? free(nameFrom(p.d.text)) : "")), text = ref(had?.text ?? p.d.text ?? ""), fill = ref(had ? !!had.fill : !p.d.text), err = ref(""), busy = ref(false), form = ref(null), box = ref(null);
const names = computed(() => [...new Set(places(text.value).map((x) => x.name))]), clean = (e) => { name.value = e.target.value.replace(/^\/+/, "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/^-+/, "").slice(0, 40); e.target.value = name.value; err.value = ""; };
const fresh = !had && !p.d.text; if (fresh && begun) { name.value = begun.name; text.value = begun.text; fill.value = begun.fill; } let saved = false; onUnmounted(() => { if (fresh) begun = !saved && (name.value || text.value.trim()) ? { name: name.value, text: text.value, fill: fill.value } : null; });
async function save() {
  if (busy.value) return; busy.value = true; const r = await A.call("shortcut.save", { name: name.value, text: text.value, ...(fill.value && names.value.length ? { fill: true } : {}), ...(had ? { was: had.name } : {}) }); busy.value = false; if (!r.ok) return (err.value = r.t || "That didn’t work.");
  saved = true; emit("close"); if (p.d.done) return p.d.done(r.name); A.toast(had ? `/${r.name} is changed` : `Saved. Type /${r.name} in a message.`);
}
const key = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); save(); } };
onMounted(() => { const i = form.value.querySelector("input"); if (name.value) i?.select(); });
</script>
<template>
  <form ref="form" class="sf" @submit.prevent="save"><h2 id="dlg-h" class="t16">{{ had ? "Change shortcut" : "New shortcut" }}</h2>
    <label><span class="s2">Name</span><span class="field nf"><span class="s3">/</span><input :value="name" maxlength="41" placeholder="summary" autocomplete="off" spellcheck="false" aria-label="Name" @input="clean" @keydown.enter.prevent="text.trim() ? save() : box.focus()" /></span></label>
    <label><span class="s2">What it stands for</span><textarea ref="box" v-model="text" class="field big" maxlength="4000" rows="6" placeholder="Summarise {file} in five lines for a colleague." aria-label="What it stands for" @keydown="key" @input="err = ''" /></label>
    <div v-if="names.length" class="pl"><span>Ask me to fill in <span class="mono">{{ names.join(" ") }}</span></span><button type="button" class="sw" :class="{ on: fill }" role="switch" :aria-checked="fill" aria-label="Ask me to fill in the words in braces" @click="fill = !fill" /></div>
    <p v-else class="s3 hint">Words in braces, like {file}, can be filled in each time.</p>
    <p v-if="err" class="bad" role="alert">{{ err }}</p>
    <div class="do"><button class="btn p" :disabled="busy || !name || !text.trim()" :title="`Save (${mod}Enter)`">Save</button><button type="button" class="btn q" @click="emit('close')">Cancel</button></div></form>
</template>
<style scoped>
.sf,.sf label{display:grid;gap:12px}.sf label{gap:4px}.nf{gap:1px}.nf input{flex:1;min-width:0;background:none;border:0;outline:none;color:inherit}.big{resize:none;min-height:132px;max-height:44vh;field-sizing:content;line-height:20px}.pl{display:flex;align-items:center;gap:16px;justify-content:space-between}.pl .mono{overflow-wrap:anywhere}.hint{margin:0}.do{display:flex;gap:8px}
</style>
