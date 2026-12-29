<script setup>
// Settings of Kural itself, never of one project. Every row counts at once, so there is no "Save".
import { computed, nextTick, onMounted, ref, watch } from "vue"; import { S, project } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js"; import Float from "./Float.vue";
import "./settings/settings.css"; import { keep } from "./settings/focus.js";
import Look from "./settings/Look.vue"; import Ai from "./settings/Ai.vue"; import Voice from "./settings/Voice.vue"; import General from "./settings/General.vue"; import Devices from "./settings/Devices.vue"; import Move from "./settings/Move.vue"; import Skills from "./settings/Skills.vue"; import Connectors from "./settings/Connectors.vue";
import Shortcuts from "./settings/Shortcuts.vue"; import Plugins from "./settings/Plugins.vue";
import Roles from "./settings/Roles.vue";
// NAMES: what he reads, the ids are used in many places
const ALL = { Look, AI: Ai, Roles, Skills, Shortcuts, Connectors, Plugins, Voice, Devices, General, Move }, NAMES = { Look: "Colours and themes", Devices: "Computers", Shortcuts: "Shortcuts for messages", Move: "From Kural 1.3" };
// Move only while something of 1.3 is still to do: the host says so (state.import), and the page goes the moment it is done
const PAGES = computed(() => (S.import?.page ? ALL : Object.fromEntries(Object.entries(ALL).filter(([n]) => n !== "Move"))));
const cur = computed(() => (PAGES.value[S.settingsPage] ? S.settingsPage : "Look")), page = ref(null), open = (n) => { S.settingsPage = n; S.menu = null; };
function arrow(e) { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("button")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); }
const editor = () => { A.back(); A.openFile("kural:settings").then(() => S.tight && (S.hid = true)); };      // VS Code's own page, in Code
// sent here by the search box: the row is brought into sight and marked. Its page may still be drawing
const jump = () => { const want = S.settingsFind; if (!want) return; let tries = 0;
  const look = () => { if (S.settingsFind !== want) return; const text = (el) => document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (t) => (t.data.trim() ? 1 : 3)).nextNode()?.data.trim(), all = [...(page.value?.querySelectorAll(".set,.h2,.new,.cap") || [])];
    // a row that only shows once something is turned on: the first row of the page stands for it
    const el = all.find((e) => text(e) === want.row) || (!page.value?.querySelector(":scope > [aria-busy=true]") /* its list is still being read */ && ++tries > 20 && all[0]); if (!el) return void (tries <= 20 && setTimeout(look, 50));
    S.settingsFind = null; el.scrollIntoView({ block: "center" }); el.classList.add("found"); (el.matches("button") ? el : el.querySelector("button,input"))?.focus({ preventScroll: true }); setTimeout(() => el.classList.remove("found"), 2000); };
  nextTick(look); };
onMounted(jump); watch(() => S.settingsFind?.n, jump);
watch(() => S.settingsPage, () => nextTick(() => page.value?.parentElement.scrollTo(0, 0)));
</script>
<template>
  <Float label="Settings"><div class="two">
    <nav class="nav" aria-label="Settings" @keydown="arrow"><button v-for="(c, n) in PAGES" :key="n" class="row" :class="{ on: cur === n }" :aria-current="cur === n ? 'page' : undefined" @click="open(n)">{{ NAMES[n] || n }}</button><button v-if="S.app && !project.none" class="row ed" title="The settings of the editor in Code" @click="editor">Editor settings</button></nav>
    <section class="body" :aria-label="NAMES[cur] || cur"><header><h1 class="t16">{{ NAMES[cur] || cur }}</h1><button class="ib" title="Close (Esc)" aria-label="Close" @click="A.back()"><Ic n="close" /></button></header>
      <div class="scroll grow"><div ref="page" class="page" tabindex="-1" @click.capture="keep"><component :is="PAGES[cur]" :key="cur" /></div></div></section></div></Float>
</template>
<style scoped>
.two{flex:1;min-width:0;display:flex}
.nav{width:184px;flex:none;display:flex;flex-direction:column;padding:12px 8px;background:var(--bg);border-right:1px solid var(--line)}.nav .row{flex:none;color:var(--t2)}.nav .ed{margin-top:auto}.nav .row:hover,.nav .on{color:var(--t1)}
.body{flex:1;min-width:0;display:flex;flex-direction:column}
@container (max-width:640px){.two{flex-direction:column}.nav{width:auto;flex-direction:row;flex-wrap:wrap;padding:8px;border-right:0;border-bottom:1px solid var(--line)}.nav .row{width:auto}}
</style>
