<script setup>
// The page of one project: its repos, its rules, its memory. Settings of Kural itself are in Settings.
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from "vue"; import { S, project } from "../core/store.js"; import * as A from "../core/actions.js"; import { ruleFiles } from "../core/rules.js"; import { inner } from "../core/box.js"; import { keep, land } from "./settings/focus.js"; import { Ic } from "../parts/index.js";
import "./settings/settings.css"; import "./rules/rules.css"; import Repos from "./rules/Repos.vue"; import RuleFile from "./rules/RuleFile.vue"; import AddFile from "./rules/AddFile.vue"; import Memory from "./rules/Memory.vue"; const open = A.ruleOpen;
const p = project, list = computed(() => ruleFiles()), can = computed(() => p.value.repos.some((r) => r.access !== "context")), adding = ref(""), more = ref({}), sure = ref(false), addBtn = ref(null), ends = ref(null), page = ref(null);
watch(() => S.projectId, () => { adding.value = taken.value = ""; more.value = {}; sure.value = false; });
const groups = computed(() => { const g = new Map(); for (const f of list.value) g.set(f.repo, [...(g.get(f.repo) || []), f]); return [...g].map(([repo, l]) => { const cut = l.length > 5 && !more.value[repo], keep = cut ? l.filter((f, i) => i < 5 || open.value === S.projectId + "/" + f.path) : l; return { repo, l: keep, n: l.length - keep.length }; }); }), heads = computed(() => p.value.repos.length > 1 || groups.value.length > 1);
const done = (inText) => { const e = adding.value; adding.value = ""; if (!inText) nextTick(() => e && addBtn.value?.focus()); };
// the name: a click changes it, Enter keeps it, Esc leaves it
const taken = ref(""), rename = (e) => { const v = e.target.value.trim(); taken.value = v && A.nameTaken(v, p.value.id) ? `There is already a project ${v}.` : ""; if (v && !taken.value) p.value.name = v; else e.target.value = p.value.name; }, back = (e) => { e.target.value = p.value.name; page.value?.focus({ preventScroll: true }); };
function out() {   // out of Kural. The files stay where they are
  const x = p.value, i = S.projects.indexOf(x), chats = S.chats.filter((c) => c.project === x.id); for (const c of chats) if (c.status === "run") A.stopJob?.(c); const to = S.projects.find((y) => y !== x && !y.none), n = S.projects.length;
  if (!to) { S.projects.push({ id: "none", none: true, name: "", color: 1, shared: [], lastChat: "", lastPage: "chat", repos: [] }); S.files.none ||= {}; S.chatFolders.none ||= []; } A.openProject(to?.id || "none", "chat"); S.projects.splice(i, 1); S.chats = S.chats.filter((c) => c.project !== x.id); const shared = S.projects.filter((y) => y.shared?.includes(x.id)); for (const y of shared) y.shared = y.shared.filter((s) => s !== x.id);
  A.toast(`${x.name} is removed`, () => { S.projects = S.projects.filter((y) => !y.none); S.projects.splice(Math.min(i, S.projects.length), 0, x); S.chats.push(...chats); for (const y of shared) y.shared.push(x.id); A.openProject(x.id, "project"); });
}
// Esc: core/QuickBox.vue closes menus and goes back. What is open here goes first (inner), a field before that
watch([sure, adding], ([a, b]) => (inner.value = a || b ? () => { if (S.menu) S.menu = null; else if (sure.value) { sure.value = false; nextTick(() => ends.value?.querySelector("button")?.focus()); } else if (!ends.value?.parentElement.querySelector(".af .slash")) done(); } : null)); onUnmounted(() => (inner.value = null));
const esc = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !S.dialog && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) page.value?.focus({ preventScroll: true }); };
onMounted(() => { addEventListener("keydown", esc); land(page); }); onUnmounted(() => { removeEventListener("keydown", esc); });
</script>
<template>
  <section class="pane grow" :aria-label="p.name || 'Project'"><div class="head"><button class="ib" title="Back (Esc)" aria-label="Back" @click="A.back()"><Ic n="left" /></button><h1 v-if="p.none" class="name">No project yet</h1><h1 v-else class="name tt"><input :key="S.projectId" :value="p.name" title="Rename" aria-label="Name of the project" maxlength="40" spellcheck="false" @change="rename" @input="taken = ''" @keydown.enter="$event.target.blur()" @keydown.esc.stop.prevent="back" /></h1><span v-if="taken" class="wait ell" role="alert">{{ taken }}</span></div>
    <div class="scroll grow"><div :key="S.projectId" ref="page" class="page" tabindex="-1" @click.capture="keep">
      <template v-if="p.none"><button class="btn p" @click="S.dialog = { name: 'project' }">New project</button></template>
      <template v-else><Repos />
        <section aria-label="Rules"><div class="h2r"><h2 class="h2">Rules</h2><button v-if="list.length && can && !adding" ref="addBtn" class="btn" @click="adding = 'more'">Add a rule file</button></div>
          <AddFile v-if="adding" :first="adding === 'first'" @done="done" /><div v-for="g in groups" :key="g.repo" class="rg"><h3 v-if="heads" class="rc">{{ g.repo }}</h3><RuleFile v-for="f in g.l" :key="f.path" :f="f" /><button v-if="g.n" class="btn q mr" @click="more[g.repo] = true">{{ g.n }} more</button></div>
          <div v-if="!list.length && !adding" class="em"><span class="s3">{{ p.repos.length ? "No rules yet." : "Rules live in a repo. Add one first." }}</span><button v-if="can" class="btn" @click="adding = 'first'">Let Kural write one</button></div></section>
        <Memory />
        <div ref="ends" class="foot q0 end"><template v-if="sure"><span class="grow">Remove {{ p.name }} from Kural? Its chats and memory go, the files stay where they are.</span><button class="btn danger" @click="out">Remove</button><button class="btn q" @click="sure = false">Cancel</button></template><button v-else class="btn q" @click="sure = true; nextTick(() => { ends.scrollIntoView({ block: 'nearest' }); ends.querySelector('button').focus(); })">Remove project</button></div></template></div></div></section>
</template>
<style scoped>
.head{padding-left:8px}.head h1{font-size:13px;line-height:20px}.tt{margin-left:-7px;min-width:0}.tt input{font-weight:500;height:28px;padding:0 7px;border-radius:6px;field-sizing:content;min-width:80px;max-width:100%;border:1px solid transparent;display:block}.tt input:hover{background:var(--hov)}.tt input:focus{background:var(--fill);border-color:var(--accent-focus);outline:none}.page{padding-top:8px}
.rc{font-size:12px;line-height:16px;font-weight:400;color:var(--t3);padding:12px 0 0}.rg+.rg{margin-top:12px}.em{display:flex;align-items:center;gap:16px;min-height:44px}.em span{flex:1}.mr{margin:4px 0 0 -8px}.foot.end{margin-top:40px}.end .grow{padding-left:8px;color:var(--t2)}.end>.btn.q{color:var(--t3)}.end>.btn.q:hover{color:var(--t1)}
</style>
