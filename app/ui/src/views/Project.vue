<script setup>
// Manage project: its name, its repos and what Kural may do in them, its colour, clearing its chats, and the commands
// that start its apps. Settings of Kural itself are in Settings.
import { computed, ref, watch } from "vue"; import { S, project, repoName } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import { TINT_NAMES, projectLines } from "../colors.js"; import { keep } from "./settings/focus.js";
import "./settings/settings.css"; import Float from "./Float.vue"; import Rules from "./Rules.vue";
const p = project, apps = computed(() => S.apps[S.projectId] || []), page = ref(null);
const ACC = { edit: ["Can edit", "Kural may change it"], context: ["Context only", "Kural reads it, changes nothing"], ask: ["Ask first", "Kural asks before it changes something"] };
const tints = computed(() => (S.look.mode, projectLines(A.theme()))), radio = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("[role=radio]")], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.focus(); n.click(); };
const set = (o) => A.setProject(p.value.id, o), name = (r) => r.name || r.id;
// one menu for each folder he trusts: what Kural may do there. Without his trust it only reads, and the one button is "Trust"
const access = (r) => Object.entries(ACC).map(([id, [t, s]]) => ({ t, s, on: r.access === id, run: () => A.setAccess(p.value.id, r.id, id) }));
// a folder he said no to puts all of Code into Restricted Mode
const trusted = computed(() => (p.value.repos || []).some((r) => r.trust === "yes")), refused = computed(() => (p.value.repos || []).filter((r) => r.trust === "no" && !r.missing));
const sub = (r) => (r.missing ? "isn’t where it was" : [r.branch, r.ahead ? `${r.ahead} to push` : "", r.behind ? `${r.behind} to pull` : ""].filter(Boolean).join(", ") || r.kind);
const twice = (f) => p.value.repos.some((r) => A.sameFolder(r.dir, f)) && !A.toast("That folder is already in this project.");
const addRepo = () => A.addFolders(p.value.id);
const path = ref(""), typing = ref(false), addTyped = async () => { if (!path.value.trim() || twice(path.value.trim())) return; const r = await A.act("project.addRepo", { id: p.value.id, folder: path.value.trim() }); if (r.ok) { typing.value = false; path.value = ""; } };
const there = ref(""), lost = computed(() => (p.value.repos?.some((r) => r.id === S.finding) ? S.finding : "")), find = async () => { if (await A.findRepo(p.value.id, lost.value, there.value.trim())) there.value = ""; };      // without the program there is no dialog of the system
const rename = (e) => { const v = e.target.value.trim(); if (v && v !== p.value.name) set({ name: v }); else e.target.value = p.value.name; }, leave = (e) => { e.target.value = p.value.name; page.value?.focus({ preventScroll: true }); };
const app = (a, k, e) => { const v = e.target.value.trim(); if (v !== (k === "url" ? a.at || "" : a[k])) A.act("app.set", { project: p.value.id, app: a.id, set: { [k]: v } }); };
// every folder has its line, also one Kural knows no command of: this is the place to give it. at: the address he gave, not the one it runs on now
const cmds = computed(() => (p.value.repos || []).filter((r) => !r.missing).flatMap((r) => [apps.value.find((a) => a.id === r.id) || { id: r.id, repo: r.id, cmd: "", at: "" }, ...apps.value.filter((a) => a.id.startsWith(r.id + "/"))]));
// the chats of this project, to say how many would go
const chats = computed(() => A.listed(S.projectId).length);
const clear = () => (S.dialog = { name: "clear", project: p.value.id });
/** What lies beside the repos: "7 files", "1 folder", "5 files and 2 folders" (a folder's name ends with /). */
const counted = (l) => { const d = l.filter((f) => f.endsWith("/")).length, n = (x, w) => (x ? [`${x} ${w}${x === 1 ? "" : "s"}`] : []); return [...n(l.length - d, "file"), ...n(d, "folder")].join(" and "); };
</script>
<template>
  <Float label="Manage project" :width="680"><section class="body" data-folders aria-label="Manage project" @dragover="$event.preventDefault()" @drop="A.dropFolders($event, p.id)"><header><h1 v-if="p.none" class="t16">No project yet</h1><h1 v-else class="tt"><input :key="p.id + p.name" :value="p.name" title="Rename" aria-label="Name of the project" maxlength="80" spellcheck="false" @change="rename" @keydown.enter="$event.target.blur()" @keydown.esc.stop.prevent="leave" /></h1><button class="ib" title="Close (Esc)" aria-label="Close" @click="A.back()"><Ic n="close" /></button></header>
    <div class="scroll grow"><div :key="S.projectId" ref="page" class="page" tabindex="-1" @click.capture="keep">
      <template v-if="p.none"><button class="btn p" @click="A.openFolder()">New project</button></template>
      <template v-else>
        <section aria-label="Folders"><div class="h2r fst"><h2 class="h2">Folders</h2><button class="btn" @click="S.app ? addRepo() : (typing = !typing)">Add folder</button></div>
          <div v-for="r in p.repos" :key="r.id" class="set"><span class="n1"><span class="ell" :title="r.dir">{{ name(r) }}</span><span class="ell" :class="r.missing ? 'wait' : 's3'">{{ sub(r) }}</span></span><span class="end"><button v-if="r.missing" class="btn" @click="A.findRepo(p.id, r.id)">Find it...</button><template v-else-if="r.trust !== 'yes'"><span class="s2">Not trusted</span><button class="btn" :aria-label="'Trust ' + name(r)" @click="S.dialog = { name: 'trust', project: p.id, repo: r.id }">Trust</button></template><Menu v-else :name="'acc' + r.id" :title="'What Kural may do in ' + name(r)" right :width="240" :items="access(r)">{{ ACC[r.access]?.[0] }}<Ic n="chevron" :s="12" /></Menu><button class="ib bin" title="Take out of the project. The folder stays on your computer." :aria-label="'Take ' + name(r) + ' out of the project'" @click="A.takeOut(p.id, r.id)"><Ic n="trash" :s="14" /></button></span></div>
          <p v-if="trusted && refused.length" class="s2">Code is in Restricted Mode because you haven’t trusted {{ refused.map(name).join(", ") }}.</p>
          <form v-if="lost" class="nf" @submit.prevent="find"><input v-model="there" class="field grow" :placeholder="`/new/path/of/${repoName(lost)}`" :aria-label="`New path of ${repoName(lost)}`" spellcheck="false" /><button class="btn" :disabled="!there.trim()">Find</button></form>
          <div v-for="d in p.beside?.repos || []" :key="d" class="set"><span class="ell">{{ d.split(/[\\/]/).pop() }} <span class="s2">is beside the repos</span></span><button class="btn" @click="A.act('project.addRepo', { id: p.id, folder: d })">Add</button></div>
          <div v-for="d in p.beside?.out || []" :key="'out' + d" class="set"><span class="ell">{{ d.split(/[\\/]/).pop() }} <span class="s2">was taken out</span></span><button class="btn" @click="A.act('project.addRepo', { id: p.id, folder: d })">Add</button></div>
          <p v-if="p.beside?.files.length" class="s2">Not shown: {{ counted(p.beside.files) }} beside the repos: {{ p.beside.files.slice(0, 8).join(", ") }}{{ p.beside.files.length > 8 ? ", ..." : "" }}</p>
          <form v-if="typing" class="nf" @submit.prevent="addTyped"><input v-model="path" class="field grow" placeholder="/path/of/the/folder" aria-label="Path of the folder" spellcheck="false" /><button class="btn" :disabled="!path.trim()">Add</button></form>
          <p v-if="!p.repos.length" class="s3 np">No repos yet.</p></section>
        <Rules />
        <section aria-label="Colour of the project"><div class="set col"><span>Colour<small class="s3">The line on its tab, and its bar in Code</small></span><span class="tints" role="radiogroup" aria-label="Colour of the project" @keydown="radio"><button role="radio" :aria-checked="!p.tint" :tabindex="p.tint ? -1 : 0" :class="{ on: !p.tint }" title="No colour" aria-label="No colour" @click="set({ tint: 0 })"><i class="no" /></button><button v-for="(c, i) in tints" :key="i" role="radio" :aria-checked="p.tint === i + 1" :tabindex="p.tint === i + 1 ? 0 : -1" :class="{ on: p.tint === i + 1 }" :title="TINT_NAMES[i]" :aria-label="TINT_NAMES[i]" @click="set({ tint: i + 1 })"><i :style="{ background: c }" /></button></span></div></section>
        <section aria-label="Manage chats"><div class="h2r"><h2 class="h2">Manage chats</h2></div>
          <div class="set"><span>{{ chats }} {{ chats === 1 ? "chat" : "chats" }}<template v-if="p.folders.length">, {{ p.folders.length }} {{ p.folders.length === 1 ? "folder" : "folders" }}</template></span><button class="btn danger" :disabled="!chats && !p.folders.length" @click="clear">Clear chats</button></div></section>
        <section v-if="cmds.length" aria-label="Commands"><div class="h2r"><h2 class="h2">Commands</h2></div>
          <div v-for="a in cmds" :key="a.id" class="cmd"><span class="ell">{{ repoName(a.repo) }}</span><input :value="a.cmd" class="field mono" placeholder="Command that starts it" :aria-label="'Command that starts ' + repoName(a.repo)" spellcheck="false" @change="app(a, 'cmd', $event)" /><input :value="a.at" class="field mono" placeholder="Address (optional)" :aria-label="'Address of ' + repoName(a.repo)" spellcheck="false" @change="app(a, 'url', $event)" /></div></section>
      </template></div></div></section></Float>
</template>
<style scoped>
.col{margin-top:24px}.col small{display:block;font-size:12px}.tints{display:flex;flex-wrap:wrap;justify-content:flex-end;margin-right:-6px}.tints button{width:28px;height:28px;border-radius:50%;display:grid;place-items:center}.tints i{width:16px;height:16px;border-radius:50%;border:1px solid var(--line2)}.tints .no{background:linear-gradient(135deg,transparent 46%,var(--t3) 46% 54%,transparent 54%)}.tints .on i{outline:2px solid var(--t1);outline-offset:2px}
.body{flex:1;min-width:0;display:flex;flex-direction:column}.tt{margin-left:-7px}.tt input{font-size:16px;line-height:24px;font-weight:500;height:28px;padding:0 7px;border-radius:6px;width:100%;text-overflow:ellipsis;border:1px solid transparent;display:block}.tt input:hover{background:var(--hov)}.tt input:focus{background:var(--fill);border-color:var(--accent-focus);outline:none}
.np{padding:12px 0}.set .end{gap:4px}.cmd{display:grid;grid-template-columns:120px minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:center;min-height:44px}.nf{display:flex;gap:8px;margin-top:8px}@media (max-width:640px){.cmd{grid-template-columns:1fr}}.fst{margin-top:8px}.bin,.bin:hover{color:var(--bad)}
</style>
