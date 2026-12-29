<script setup>
// Skills other people made, by what they are for, and the search over them. A click shows one in full (../SkillCard.vue); from there it is added.
// The list comes with Kural and stands at once; the host looks once a day whether it still holds (app/host/skills/shelf.js).
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Find as f, fit } from "../../core/skills.js"; import { Ic } from "../../parts/index.js";
const p = defineProps({ mine: { type: Array, default: () => [] }, project: String }), v = ref(null), looking = ref(false), all = reactive({}), FEW = 4, root = ref(null); let gone = false; onUnmounted(() => { gone = true; });
async function load(anew) { if (anew) looking.value = true; const r = await A.call("skills.shelf", anew ? { anew: true } : {}); if (gone) return; looking.value = false; if (r.ok) v.value = r; if (r.ok && r.old && !anew) load(true); } onMounted(() => { load(); if (f.adr) field(); });
const q = computed(() => f.q.trim()), here = computed(() => new Set(p.mine.filter((x) => x.src).map((x) => `${x.src.t} ${x.name}`))), added = (x) => here.value.has(`${x.at} ${x.name}`);
/** All the words have to stand in it; the name counts most. */
const rank = (x, g) => { const w = q.value.toLowerCase().split(/\s+/), t = `${x.name} ${x.say} ${g} ${x.by}`.toLowerCase(); return w.every((y) => t.includes(y)) ? 1 + Math.max(...w.map((y) => fit(y, x))) : 0; };
const hits = computed(() => (q.value ? (v.value?.groups || []).flatMap((g) => g.l.map((x) => ({ x, n: rank(x, g.t) }))).filter((y) => y.n).sort((a, b) => b.n - a.n).map((y) => y.x) : []));
const show = (x) => (S.dialog = { name: "skill", at: x.at, ...(x.dir !== undefined ? { dir: x.dir } : { skill: x.name }), t: x.name, say: x.say || "", project: p.project });
const field = () => nextTick(() => root.value?.querySelector(".adr input")?.focus()), adr = () => { f.adr = !f.adr; if (f.adr) field(); }, fetchIt = () => { const at = f.at.trim(); if (at) S.dialog = { name: "skill", at, t: "", project: p.project, done: () => { f.at = ""; f.adr = false; } }; };
</script>
<template>
  <div ref="root" :aria-busy="looking || undefined"><section class="grp"><p class="s2 lead">Skills other people made and share. You see what is in one before you add it.</p>
    <div class="fnd"><label class="field grow find"><Ic n="search" /><input v-model="f.q" placeholder="Find skills" aria-label="Find skills" spellcheck="false" autocomplete="off" @keydown.esc="f.q && ($event.stopPropagation(), $event.preventDefault(), (f.q = ''))" /></label><button class="btn seek" :aria-expanded="f.adr" @click="adr">Add from an address</button></div>
    <form v-if="f.adr" class="adr" @submit.prevent="fetchIt"><div class="fnd"><input v-model="f.at" class="field grow mono" placeholder="owner/repo, https://... or git@host:path" aria-label="Address of a repository" spellcheck="false" autocomplete="off" @keydown.esc.stop.prevent="f.adr = false" /><button class="btn p" :disabled="!f.at.trim()">Fetch</button></div><p class="s3">With your own Git and your own keys. A folder inside a repository works too.</p></form>
    <div v-if="v?.t" class="set"><span class="s2" role="status">{{ v.t }}</span><button class="btn" :disabled="looking" @click="load(true)">Try again</button></div></section>
  <template v-if="!q"><section v-for="g in v?.groups" :key="g.t" class="grp"><h2 class="h2">{{ g.t }}</h2>
    <div v-for="x in all[g.t] ? g.l : g.l.slice(0, FEW)" :key="x.at + x.dir" class="set"><button class="opn dt" @click="show(x)"><span class="n1"><span class="ell">{{ x.name }}</span><span class="s3 ell fr">{{ x.by }}</span></span><small class="ell">{{ x.say }}</small></button><span v-if="added(x)" class="s3 ad">Added</span><button v-else class="btn" :aria-label="`Add ${x.name}`" @click="show(x)">Add</button></div>
    <button v-if="g.l.length > FEW" class="btn q mr" :aria-expanded="!!all[g.t]" @click="all[g.t] = !all[g.t]">{{ all[g.t] ? "Show fewer" : `Show all ${g.l.length}` }}</button></section></template>
  <template v-else><section class="grp"><h2 class="h2">Known collections</h2><p v-if="!hits.length" class="s3 none">None fits.</p>
      <div v-for="x in hits" :key="x.at + x.dir" class="set"><button class="opn dt" @click="show(x)"><span class="n1"><span class="ell">{{ x.name }}</span><span class="s3 ell fr">{{ x.by }}</span></span><small class="ell">{{ x.say }}</small></button><span v-if="added(x)" class="s3 ad">Added</span><button v-else class="btn" :aria-label="`Add ${x.name}`" @click="show(x)">Add</button></div></section></template>
  <section v-if="v" class="grp"><h2 class="h2">More on the web</h2><div class="set"><span class="dt"><span>skills.sh</span><small>Anybody can put a skill there, so read one before you add it. Copy its address and choose Add from an address.</small></span><a class="btn" href="https://skills.sh/" target="_blank" rel="noreferrer">Open</a></div></section>
  </div>
</template>
<style scoped>
.fnd{display:flex;gap:8px}.find input{outline:none}.dt{min-width:0;flex:1;display:grid;align-content:center}.dt small{display:block}.n1 .fr{flex:0 1 auto;font-size:12px}.none{margin:0;padding:4px 0}.adr{margin-top:8px;display:grid;gap:4px}.adr p{margin:0}.mr{margin:8px 0 0 -8px}.ad{padding:0 12px}
</style>
