<script setup>
// Settings of Kural itself, never of one project: a window that floats over the page he is on. Every row counts at once, so there is no "Save".
// The X, Esc or a click beside it closes it, and he is where he was.
import { computed, nextTick, onBeforeMount, onMounted, onUnmounted, ref, watch } from "vue"; import { S } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js";
import "./settings/settings.css"; import "./settings/keys.js"; import { keep } from "./settings/focus.js";
import Look from "./settings/Look.vue"; import Ai from "./settings/Ai.vue"; import Connections from "./settings/Connections.vue"; import AddConn from "./settings/AddConn.vue"; import Voice from "./settings/Voice.vue"; import General from "./settings/General.vue";
const PAGES = { Look, AI: Ai, Connections, Voice, General }, OLD = { "AI accounts": "AI", "Personal rules": "AI", Agents: "AI", Connectors: "Connections", Plugins: "Connections", Devices: "Connections", Shortcuts: "General", About: "General" };
const cur = computed(() => (PAGES[S.settingsPage] ? S.settingsPage : OLD[S.settingsPage] || "Look")), page = ref(null), open = (n) => { S.settingsPage = n; S.menu = null; };
function arrow(e) { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("button")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); }
// Esc: core/QuickBox.vue closes menus and goes back. Here only: out of a field first
const esc = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !S.dialog && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) page.value?.focus({ preventScroll: true }); };
// the focus comes in, and goes back to what had it. From the title bar it goes to the page itself (rescue in QuickBox), so he can go on typing
let was = null, had = false; onBeforeMount(() => { was = document.activeElement; });
onMounted(() => { addEventListener("keydown", esc); nextTick(() => S.dialog || page.value?.contains(document.activeElement) || page.value?.focus({ preventScroll: true })); });
onUnmounted(() => { removeEventListener("keydown", esc); nextTick(() => document.activeElement === document.body && was?.isConnected && was.closest(".main") && was.focus({ preventScroll: true })); });
watch(() => S.settingsPage, () => { A.stopSignIn(); nextTick(() => page.value?.parentElement.scrollTo(0, 0)); });
</script>
<template>
  <div class="veil" :class="{ off: S.dialog }" @pointerdown.self="had = !!S.menu" @mousedown.self.prevent="had ? (S.menu = null) : A.back()"><div class="flt" role="dialog" aria-modal="true" aria-label="Settings" :inert="!!S.dialog">
    <nav class="nav" aria-label="Settings" @keydown="arrow"><button v-for="(c, n) in PAGES" :key="n" class="row" :class="{ on: cur === n }" :aria-current="cur === n ? 'page' : undefined" @click="open(n)">{{ n }}</button><span class="sp" /><button class="row" @click="A.editorSettings()">Editor settings</button></nav>
    <section class="body" :aria-label="cur"><header><h1 class="t16">{{ cur }}</h1><AddConn v-if="cur === 'Connections'" /><button class="ib" title="Close (Esc)" aria-label="Close" @click="A.back()"><Ic n="close" /></button></header>
      <div class="scroll grow"><div ref="page" class="page" tabindex="-1" @click.capture="keep"><component :is="PAGES[cur]" :key="cur" /></div></div></section></div></div>
</template>
<style scoped>
.veil{position:absolute;inset:0;z-index:40;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;padding:24px;background:rgb(0 0 0/.4);container-type:size;animation:fade .16s}.veil.off{background:none}
.flt{width:min(880px,100%);height:min(580px,100%);display:flex;overflow:clip;background:var(--work);border:1px solid var(--line2);border-radius:10px;box-shadow:0 16px 48px rgb(0 0 0/.45);animation:up .16s var(--ease)}
.nav{width:184px;flex:none;display:flex;flex-direction:column;padding:12px 8px;background:var(--bg);border-right:1px solid var(--line)}.nav .row{flex:none;color:var(--t2)}.nav .row:hover,.nav .on{color:var(--t1)}
.body{flex:1;min-width:0;display:flex;flex-direction:column}.body header{flex:none;display:flex;align-items:center;gap:8px;height:56px;padding:0 14px 0 32px}.body h1{flex:1}
.page{width:auto;margin:0;padding:4px 32px 32px}
@container (max-width:640px){.flt{flex-direction:column}.nav{width:auto;flex-direction:row;flex-wrap:wrap;padding:8px;border-right:0;border-bottom:1px solid var(--line)}.nav .row{width:auto}.body header{padding-left:16px;height:48px}.page{padding:0 16px 24px}}
</style>
<style>:root[data-theme="light"] .veil:not(.off){background:rgb(20 30 32/.22)}:root[data-theme="light"] .flt{box-shadow:0 16px 48px rgb(0 0 0/.16)}</style>
