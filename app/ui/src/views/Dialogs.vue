<script setup>
// The few things that need an answer before anything happens: a new project, and Auto the first time.
import { computed, nextTick, ref, watch } from "vue"; import { S, floats, front } from "../core/store.js"; import { giveBack } from "../core/native.js"; import * as A from "../core/actions.js"; import * as PC from "../core/computers.js"; import { meant } from "../core/asks.js"; import Clone from "./Clone.vue"; import ShortcutForm from "./ShortcutForm.vue"; import PluginCard from "./PluginCard.vue"; import SkillCard from "./SkillCard.vue"; import MakeRule from "./MakeRule.vue"; import Bring from "./Bring.vue"; import { shut } from "../core/move.js"; import TabCard from "../core/TabCard.vue"; import { card } from "../core/tabcard.js"; import { AIS, aiOf } from "../core/ais.js";
import RoleRead from "../core/RoleRead.vue"; import BigPicture from "./BigPicture.vue";
const large = computed(() => S.dialog?.name === "chip" && S.dialog.c.k === "image" && !S.dialog.secret);      // a picture takes the whole window
const root = ref(null), path = ref(""), busy = ref(false);
watch(() => S.dialog, async (d, was) => { path.value = ""; busy.value = false; since = performance.now(); if (d && !was) { const e = document.activeElement; from = e?.closest(".mroot")?.querySelector("button") || e; } await nextTick(); if (d) first(); else if (floats(S.page) && document.activeElement === document.body && from?.isConnected) from.focus({ preventScroll: true }); }); let since = 0, from = null;      // over Settings or a project: closed, the keyboard is back where it was
const first = () => (root.value?.querySelector("input,textarea,[autofocus]") || root.value?.querySelector("button"))?.focus();
const close = () => { if (S.dialog?.name === "move") return shut(); if (S.dialog?.name === "trust") A.trustSeen(S.dialog.project); else if (S.dialog?.name === "tab" && !S.tab?.job) A.act("tab.do", { what: "no" }); S.dialog = null; };
// the faster Tab completion: in the middle of the window when he asked for it (the sparkle's menu, the title bar's button)
const tabCard = computed(() => card(S.tab && { ...S.tab, ask: true }, navigator.platform)), done = () => (S.dialog = null), tabDid = (what) => { if (what === "download" && front.value === "code") done(); if (what === "download" || what === "no") giveBack(); };      // in Code the title bar shows how far it is, and he writes on
watch(() => S.tab?.n, (n) => { if (n && !S.dialog && S.page !== "settings") S.dialog = { name: "tab" }; });
const untrusted = computed(() => (S.projects.find((p) => p.id === S.dialog?.project)?.repos || []).filter((r) => (S.dialog.repo ? r.id === S.dialog.repo : !r.trust)));
/** repo: only this folder, asked where he chose what Kural may do there (access) or pressed "Trust". */
async function trust(yes) { const { project: id, repo, access } = S.dialog; close(); const r = await A.setTrust(id, yes, repo); if (!repo) S.focusBox++; else if (yes && r.ok && access) A.setProject(id, { repos: [{ id: repo, access }] }); }
// he closes the window: how many chats that stops, and whether letting them finish can work at all (one that waits for him can't)
const ids = computed(() => S.dialog?.chats || []), of = (status) => ids.value.filter((id) => S.chats[id]?.status === status).length;
const working = computed(() => of("run")), waiting = computed(() => of("ask")), one = computed(() => working.value + waiting.value === 1);
// a chat that waits for him may have agents at work: stopping it stops them too
const helpers = computed(() => Object.values(S.chats).filter((c) => c.parent && c.status === "run" && ids.value.includes(c.parent)).length);
const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const says = computed(() => [working.value && many(working.value, "chat is working", "chats are working"), waiting.value && (working.value ? many(waiting.value, "waits for your answer", "wait for your answer") : many(waiting.value, "chat waits for your answer", "chats wait for your answer")), helpers.value && many(helpers.value, "agent is still working", "agents are still working")].filter(Boolean).join(", "));
const unsaved = computed(() => S.dialog?.unsaved && S.faults.find((f) => f.id === "disk"));      // the disk is full, and something of the chats is only in memory
watch(() => [!working.value, !waiting.value, !unsaved.value].join(), () => { if (S.dialog?.name === "close" && !root.value?.contains(document.activeElement)) first(); }, { flush: "post" });      // other buttons stand there now: the keyboard goes with them
function show() { const id = ids.value.find((x) => S.chats[x]?.status === "ask"); A.answerClose("keep"); A.openChat(id); }
// opening the project may ask the next thing already: only the box he answered goes away
async function open(folders) { const mine = S.dialog; busy.value = true; const ok = await A.addProject(folders); busy.value = false; if (ok && S.dialog === mine) { close(); S.focusBox++; } return ok; }
// Clear chats: what goes, what of it is in no commit, and what stays
const doomed = computed(() => { const id = S.dialog?.project, all = A.listed(id), p = S.projects.find((x) => x.id === id), quote = (l) => l.slice(0, 5).map((c) => `“${c.title}”`).join(", ") + (l.length > 5 ? ` and ${l.length - 5} more` : "");
  const loose = all.filter((c) => c.did); return { name: p?.name || "", chats: all.length, folders: p?.folders.length || 0, loose: loose.length, names: quote(loose), works: all.filter((c) => c.status !== "idle").length }; });
const clear = () => { const id = S.dialog.project; close(); A.clearChats(id); };
const inside = (d) => (typeof d === "string" ? d : d == null ? "Nothing more goes along than this name." : Object.entries(d).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v, null, 1)}`).join("\n"));
const parts = (p) => p.split(/(?<=[\\/])/);   // a long path breaks at its slashes, inside a name only when the name is wider than the box
const add = (folder) => folder && open([folder]), offered = async () => { const mine = S.dialog, { folders, files = [] } = mine; if (!(await open(folders))) { if (S.dialog === mine) close(); /* why not is said above the chat box: nothing lies over it */ } else if (files.length) A.openFiles(files); };
function auto() { const id = S.dialog.chat; close(); A.setPrefs({ autoSeen: true }); A.setChat(id, { mode: "auto" }); S.focusBox++; }
const useFolder = () => { const { project: id, repo, dir } = S.dialog; close(); A.findRepo(id, repo, dir, true); };
const still = () => { const { id } = S.dialog; close(); A.act("device.set", { id, set: { moves: false } }); }, onto = (d) => { const pid = S.dialog.project; close(); PC.terminal(d, pid); };
// signing out of an AI ends its program's login, also in his terminal
const busyChats = computed(() => Object.values(S.chats).filter((c) => !c.parent && (c.status === "run" || c.status === "ask") && aiOf(c.model) === S.dialog?.ai).length), signOut = () => { const { ai } = S.dialog; close(); A.act("ai.signOut", { ai }); };
// a box came while he typed: that key presses none of its buttons, and as long as his words go on, nor does a space or Enter between them
const early = (e) => { if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.altKey && !e.metaKey && e.target.matches("button")) since = Math.max(since, performance.now() + 700);
  if (e.key !== "Escape" && e.target.matches("button") && !meant(e, performance.now() - since, true)) { e.preventDefault(); e.stopPropagation(); } };
// the keyboard stays inside
const trap = (e) => { if (e.key !== "Tab") return; const l = [...root.value.querySelectorAll("button:not(:disabled),input,textarea,[tabindex='0']")], i = l.indexOf(document.activeElement), n = (i + (e.shiftKey ? -1 : 1) + l.length) % l.length; e.preventDefault(); l[n]?.focus(); };
</script>
<template>
  <div v-if="S.dialog" class="veil" :class="{ under: large }" @mousedown.self.prevent="!['trust', 'shortcut', 'rule', 'move'].includes(S.dialog.name) && close()"><div ref="root" class="dlg" :class="{ large, wide: S.dialog.name === 'chip' && !S.dialog.secret && !large && S.dialog.c.k !== 'shortcut' }" role="dialog" aria-modal="true" aria-labelledby="dlg-h" @keydown.capture="early" @keydown="trap" @keydown.esc.stop.prevent="close">
    <template v-if="S.dialog.name === 'tab'"><h2 id="dlg-h" class="t16">Tab completion</h2><p v-if="tabCard" class="s2 tabc"><TabCard :card="tabCard" big @done="done" @did="tabDid"><button v-if="S.tab?.job" type="button" class="btn q" autofocus @click="close">Close, keep downloading</button></TabCard></p><p v-else class="s2">Looking for Ollama...</p></template>
    <template v-else-if="S.dialog.name === 'project'"><h2 id="dlg-h" class="t16">New project</h2><p class="s2">A folder, or a folder that holds several repos. Your files stay where they are.</p>
      <form class="do" @submit.prevent="add(path.trim())"><input v-model="path" class="field grow" placeholder="/path/of/the/folder" aria-label="Path of the folder" spellcheck="false" /><button class="btn p" :disabled="busy || !path.trim()">Add</button><button type="button" class="btn q" @click="close">Cancel</button></form></template>
    <template v-else-if="S.dialog.name === 'open'"><h2 id="dlg-h" class="t16">Open as a project?</h2><p v-for="f in S.dialog.folders" :key="f" class="s2 mono path"><span v-for="(x, i) in parts(f)" :key="i">{{ x }}</span></p>
      <div class="do"><button class="btn p" autofocus :disabled="busy" @click="offered">Open</button><button class="btn q" @click="close">Cancel</button></div></template>
    <template v-else-if="S.dialog.name === 'secret'"><h2 id="dlg-h" class="t16">{{ S.dialog.files.length > 1 ? "These files may hold passwords" : "This file may hold a password" }}</h2><p class="s2">{{ S.dialog.files.join(", ") }} would go to {{ S.dialog.ai }} with your message.</p>
      <div class="do"><button class="btn" @click="S.dialog.add(); close()">Add anyway</button><button class="btn p" autofocus @click="close">Leave it</button></div></template>
    <template v-else-if="S.dialog.name === 'trust'"><h2 id="dlg-h" class="t16">Do you trust the authors of the files in {{ untrusted.length > 1 ? "these folders" : "this folder" }}?</h2><p v-for="r in untrusted" :key="r.id" class="s2 mono path"><span v-for="(x, i) in parts(r.dir)" :key="i">{{ x }}</span></p>
      <p class="s2">{{ untrusted.length > 1 ? "They" : "The folder" }} can hold commands that start by themselves.</p>
      <div class="do"><button class="btn p" @click="trust(true)">Yes, I trust the authors</button><button class="btn" autofocus title="Kural reads the files and changes nothing" @click="trust(false)">No, don’t trust</button></div></template>
    <template v-else-if="S.dialog.name === 'clear'"><h2 id="dlg-h" class="t16">Clear the chats of {{ doomed.name }}?</h2><p class="bad">All chats and chat folders of this project will be deleted: {{ many(doomed.chats, "chat", "chats") }}<template v-if="doomed.folders">, {{ many(doomed.folders, "folder", "folders") }}</template>. This can’t be undone.</p>
      <p v-if="doomed.loose" class="bad">{{ many(doomed.loose, "chat holds", "chats hold") }} work that is in no commit: {{ doomed.names }}.</p>
      <p v-if="doomed.works" class="s2">{{ many(doomed.works, "chat that works is", "chats that work are") }} stopped first.</p>
      <p class="s2">Your files stay as they are, and branches keep their commits, also those that are nowhere else.</p>
      <div class="do"><button class="btn danger" @click="clear">Clear chats</button><button class="btn q" autofocus @click="close">Cancel</button></div></template>
    <template v-else-if="S.dialog.name === 'close'"><h2 id="dlg-h" class="t16">{{ says || (unsaved ? "The last part of your chats is not saved" : S.dialog.unsaved ? "Everything is saved now" : "The chats have finished") }}.</h2>
      <p v-if="unsaved" class="bad">{{ says ? "The last part of your chats is not saved. " : "" }}{{ unsaved.t }} If you close Kural before, that part is lost.</p>
      <div v-if="unsaved && !working && !waiting" class="do"><button class="btn p" autofocus @click="A.answerClose('keep')">Cancel</button><button class="btn" @click="A.answerClose('stop')">Close anyway</button></div>
      <div v-else-if="!working && !waiting" class="do"><button class="btn p" autofocus @click="A.answerClose('finish')">Close Kural</button><button class="btn q" @click="A.answerClose('keep')">Cancel</button></div>
      <div v-else-if="!working" class="do"><button class="btn p" autofocus @click="show">{{ one ? "Show it" : "Show one" }}</button><button class="btn" @click="A.answerClose('stop')">Close anyway</button><button class="btn q" @click="A.answerClose('keep')">Cancel</button></div>
      <div v-else class="do"><button class="btn p" autofocus @click="A.answerClose('finish')">{{ one ? "Let it finish" : "Let them finish" }}</button><button class="btn" @click="A.answerClose('stop')">Stop and close</button><button class="btn q" @click="A.answerClose('keep')">Cancel</button></div></template>
    <template v-else-if="S.dialog.name === 'find'"><h2 id="dlg-h" class="t16">{{ S.dialog.t }}</h2><p class="s2 mono path"><span v-for="(x, i) in parts(S.dialog.dir)" :key="i">{{ x }}</span></p>
      <div class="do"><button class="btn" @click="useFolder">Use it anyway</button><button class="btn p" autofocus @click="close">Cancel</button></div></template>
    <BigPicture v-else-if="large" :key="S.dialog.c.data" :src="S.dialog.c.data" :name="S.dialog.c.t || S.dialog.c.path || 'Picture'" :save="S.dialog.save" @close="close" />
    <template v-else-if="S.dialog.name === 'chip'"><h2 id="dlg-h" class="t16 ell">{{ S.dialog.c.t || S.dialog.c.path }}</h2>
      <p v-if="S.dialog.secret" class="s2">This file may hold a password, so only its name is shown here.</p>
      <pre v-else class="mono read" tabindex="0">{{ inside(S.dialog.c.data ?? S.dialog.c.path) }}</pre>
      <div class="do"><button class="btn p" autofocus @click="close">Close</button></div></template>
    <template v-else-if="S.dialog.name === 'aiOut'"><h2 id="dlg-h" class="t16">Sign out of {{ AIS[S.dialog.ai].name }}?</h2><p class="s2">{{ `This also signs out ${{ claude: "Claude Code", codex: "OpenAI’s own program Codex", agy: "Google’s own program Antigravity" }[S.dialog.ai]} everywhere else on this computer.${S.dialog.ai !== "agy" ? `${busyChats ? ` ${busyChats === 1 ? "The chat that works now stops" : `${busyChats} chats that work now stop`}.` : ""} Your chats stay.` : ""}` }}</p>
      <div class="do"><button class="btn" @click="signOut">Sign out</button><button class="btn p" autofocus @click="close">Cancel</button></div></template>
    <ShortcutForm v-else-if="S.dialog.name === 'shortcut'" :d="S.dialog" @close="close" />
    <SkillCard v-else-if="S.dialog.name === 'skill'" :key="S.dialog.at + S.dialog.t + (S.dialog.id || '')" :d="S.dialog" @close="close" />
    <PluginCard v-else-if="S.dialog.name === 'plugin'" :key="S.dialog.p.key" :d="S.dialog" @close="close" />
    <template v-else-if="S.dialog.name === 'marketOut'"><h2 id="dlg-h" class="t16">Take out {{ S.dialog.t }}?</h2><p class="s2">{{ S.dialog.ai === "claude" ? "What you installed from it goes with it" : "You installed from it, and can’t again without it" }}: {{ S.dialog.l.join(", ") }}.</p>
      <div class="do"><button class="btn danger" @click="S.dialog.ok(); close()">Take out</button><button class="btn p" autofocus @click="close">Cancel</button></div></template>
    <MakeRule v-else-if="S.dialog.name === 'rule'" @close="close" />
    <Clone v-else-if="S.dialog.name === 'clone'" @close="close" />
    <RoleRead v-else-if="S.dialog.name === 'role'" @close="close" />
    <Bring v-else-if="S.dialog.name === 'move'" />
    <template v-else-if="S.dialog.name === 'computers'"><h2 id="dlg-h" class="t16">Terminal on</h2>
      <div class="pcs"><button v-for="d in S.devices" :key="d.id" class="row" :disabled="d.state === 'setup'" @click="onto(d)"><span class="ell">{{ d.name }}</span><span class="end">{{ d.state === "setup" ? PC.WORDS.setup : PC.at(d) }}</span></button><hr v-if="S.devices.length" /><button class="row" @click="PC.add()">Add a remote PC...</button></div></template>
    <template v-else-if="S.dialog.name === 'which'"><h2 id="dlg-h" class="t16 ell">Which {{ S.dialog.t }}?</h2>
      <div class="pcs"><button v-for="(f, i) in S.dialog.l" :key="f" class="row mono" :title="f" :autofocus="!i" @click="S.dialog.open(f); close()"><span class="path">{{ f }}</span></button></div></template>
    <template v-else-if="S.dialog.name === 'connectorOut'"><h2 id="dlg-h" class="t16">Take out {{ S.dialog.c.t }}?</h2><p class="s2">Claude Code forgets it, also in your terminal. To add it again you need its key or sign-in again.</p>
      <div class="do"><button class="btn danger" @click="S.dialog.ok(); close()">Take out</button><button class="btn p" autofocus @click="close">Cancel</button></div></template>
    <template v-else-if="S.dialog.name === 'moves'"><h2 id="dlg-h" class="t16">Can nothing move there?</h2><p class="s2">Then Auto runs commands on it without asking.</p>
      <div class="do"><button class="btn" @click="still">Nothing can move</button><button class="btn p" autofocus @click="close">Keep it on</button></div></template>
    <template v-else><h2 id="dlg-h" class="t16">{{ S.os === "win" ? "Auto still asks sometimes on Windows" : "Auto works without asking" }}</h2><p v-if="S.os === 'win'" class="s2">Kural changes files, uses Git, also on main, and runs simple commands without a question first. What other programs do it can’t watch there, so before those it asks, as in Agent. New chats start in Auto too, until you choose Agent.</p><p v-else class="s2">Kural changes files and runs commands without a question first: also commands that delete, and commits, merges and pushes to main. It still asks before something that may move a machine. New chats start in Auto too, until you choose Agent.<template v-if="S.os === 'mac'"> On a Mac it still asks before a program that Kural can’t see through: it could move a machine.</template></p>
      <div class="do"><button class="btn p" @click="auto">Use Auto</button><button class="btn q" autofocus @click="close">Cancel</button></div></template></div></div>
</template>
<style scoped>
.tabc{display:block}
.veil{position:absolute;inset:0;z-index:45;display:grid;place-items:center;padding:24px;background:rgb(0 0 0/.4)}.pcs{display:grid;margin:8px -8px 0;max-height:50vh;overflow:auto}.pcs hr{margin:4px 8px}.path{font-size:12px}span.path{overflow-wrap:anywhere;text-align:left;padding:4px 0}.path span{display:inline-block;max-width:100%;overflow-wrap:anywhere}.dlg{width:min(440px,100%);background:var(--work);border:1px solid var(--line2);border-radius:10px;box-shadow:0 16px 48px rgb(0 0 0/.45);padding:20px;display:grid;gap:12px}.do{display:flex;gap:8px;flex-wrap:wrap}.dlg.wide{width:min(820px,100%);max-height:100%;grid-template-rows:auto minmax(0,1fr) auto}.veil.under{padding-top:48px}.dlg.large{width:100%;height:100%;padding:12px 16px 16px;gap:0;overflow:hidden}.read{margin:0;max-height:60vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;user-select:text}
</style>
