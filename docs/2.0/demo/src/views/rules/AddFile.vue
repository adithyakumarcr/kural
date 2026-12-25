<script setup>
// A new rule file: a name, a repo. Kural writes the first text from what it finds in the repo, or he writes it himself.
import { computed, onMounted, onUnmounted, ref } from "vue"; import { S, project, files, repoOf, code } from "../../core/store.js"; import { addRuleFile, writeRule, showRule as isNew } from "../../core/actions.js"; import { rulePath, ruleFiles } from "../../core/rules.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue";
const p = defineProps({ first: Boolean }), emit = defineEmits(["done"]), nb = ref(null), no = ref(""), busy = ref(false), pid = S.projectId; let gone = false; onUnmounted(() => (gone = true));
const repos = computed(() => project.value.repos.filter((r) => r.access !== "context")), here = repoOf(code.value.active || ""), repo = ref(repos.value.find((r) => r.id === here)?.id || repos.value[0]?.id || ""), name = ref("");
const has = (q) => Object.keys(files.value).find((x) => x.toLowerCase() === q.toLowerCase()), main = (r) => ruleFiles().some((f) => f.repo === r && !f.dir && /^(CLAUDE|AGENTS)\.md$/i.test(f.name));   // one main file per repo is enough
const names = computed(() => ["CLAUDE.md", "security.md", "design.md", "testing.md"].filter((n) => (n === "CLAUDE.md" ? !main(repo.value) : !has(rulePath(repo.value, n)))));
const pick = (n) => { name.value = n; no.value = ""; nb.value.focus(); };
function good() { const n = name.value.trim(), say = (t) => { no.value = t; nb.value?.focus(); return false; }; if (!n) return say("Give it a name first, for example testing.md."); if (/[\\:*?"<>|@]|\.\.|^\/|\/$|\/\/|\.(?!md$)\w+$/i.test(n)) return say("This name doesn’t work. Try something like testing.md."); const old = has(rulePath(repo.value, n)); return old ? say(`${n.replace(/(\.md)?$/i, ".md")} is already there.`) : true; }
async function write() { if (busy.value || !good()) return; busy.value = true; const path = await writeRule(repo.value, name.value, pid); if (path && S.projectId === pid) isNew(path); if (!gone) emit("done"); }
function self() { if (!good()) return; const n = name.value.trim().replace(/\.md$/i, ""), t = /^(claude|agents)$/i.test(n) ? repo.value : n[0].toUpperCase() + n.slice(1).replace(/[-_]/g, " "); isNew(addRuleFile(repo.value, name.value, `# ${t}\n\n- \n`, pid, true), pid, true); emit("done", true); }
onMounted(() => { if (p.first && names.value.includes("CLAUDE.md")) name.value = "CLAUDE.md"; nb.value?.focus({ preventScroll: true }); });
</script>
<template>
  <form class="af" aria-label="Add a rule file" @submit.prevent="write" @keydown.esc.stop.prevent="S.menu ? (S.menu = null) : busy || emit('done')">
    <div class="flex"><input ref="nb" v-model="name" class="field grow" placeholder="Name of the file" aria-label="Name of the file" spellcheck="false" autocomplete="off" maxlength="60" :disabled="busy" @input="no = ''" /><template v-if="repos.length > 1"><span class="s3">in</span><Menu name="rrepo" title="Repo" right cls="btn" :items="repos.map((r) => ({ t: r.id, on: r.id === repo, run: () => { repo = r.id; no = ''; } }))">{{ repo }}<Ic n="chevron" :s="12" /></Menu></template></div>
    <p v-if="no" class="wait" role="alert">{{ no }}</p><div v-else-if="names.length && !name" class="sg"><button v-for="n in names" :key="n" type="button" class="link" @click="pick(n)">{{ n }}</button></div>
    <div v-if="busy" class="flex s2" role="status"><i class="slash run" />Kural reads {{ repo }}</div><div v-else class="flex"><button class="btn p">Let Kural write it</button><button type="button" class="btn" @click="self">Write it myself</button><button type="button" class="btn q" @click="emit('done')">Cancel</button></div></form>
</template>
<style scoped>.af{display:grid;gap:12px;padding:12px 0 16px;border-bottom:1px solid var(--line)}.sg{display:flex;gap:16px;color:var(--t2)}.sg .link:hover{color:var(--t1)}</style>
