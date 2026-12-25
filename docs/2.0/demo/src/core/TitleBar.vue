<script setup>
// 40 px: project, Chat Code Board, layout buttons in Code, settings. Nothing here is shown twice elsewhere.
import { computed, ref } from "vue"; import { S, front, need } from "./store.js"; import * as A from "./actions.js"; import { Ic } from "../parts/index.js"; import AppMenu from "./AppMenu.vue"; import ProjectMenu from "./ProjectMenu.vue"; import Usage from "./Usage.vue"; import Update from "../views/start/Update.vue"; import { layoutButtons as layout } from "../views/code/util.js";
const TABS = [["chat", "Chat"], ["code", "Code"], ["board", "Board"]], app = computed(() => S.stage === "app"), sys = computed(() => (S.os === "mac" ? "⌘" : "Ctrl "));
// a second click on Chat in a small window goes back to the talk
const tab = (id) => { const same = id === "chat" && S.page === "chat" && S.narrow; A.go(id); if (same) { S.right = null; S.wide = false; } };
const tight = ref(false), quit = () => (S.dialog = { name: "quit" });
</script>
<template>
  <header class="tb" :class="['os-' + S.os, { nrw: S.narrow || tight }]">
    <div class="l"><span v-if="S.os === 'mac'" class="lights"><button title="Close" @click="quit" /><i /><i /></span><AppMenu v-else /><ProjectMenu v-if="app" @tight="tight = $event" /></div>
    <nav v-if="app" class="seg" aria-label="Form"><button v-for="[id, t] in TABS" :key="id" :class="{ on: front === id }" :aria-current="front === id ? 'page' : undefined" :title="id === 'board' ? undefined : sys + 'E'" @click="tab(id)">{{ t }}<span v-if="id === 'board' && need" class="bdg" :title="need + ' waiting for you'">{{ need }}</span></button></nav>
    <div class="r"><template v-if="app"><Update /><Usage /><template v-if="front === 'code'"><button v-for="b in layout()" :key="b.t" class="ib lay" :class="{ open: b.on }" :title="b.t" :aria-label="b.t" :aria-pressed="b.on" @click="b.run()"><Ic :n="b.i" /></button></template><button class="ib" title="Settings" aria-label="Settings" @click="A.settingsPage(S.settingsPage)"><Ic n="gear" /></button></template>
      <span v-if="S.os !== 'mac'" class="wb"><i class="mi" /><i class="mx" /><button title="Close" @click="quit"><Ic n="close" :s="S.os === 'ubuntu' ? 12 : 16" /></button></span></div>
  </header>
</template>
<style scoped>
.tb{height:40px;flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--bg);box-shadow:inset 0 -1px var(--line);padding:0 8px;position:relative;z-index:20}
.l,.r{display:flex;align-items:center;gap:4px;min-width:0}.r{justify-content:flex-end}.tb.os-mac .l{padding-left:4px}.tb.os-win{padding-right:0}
.seg button{padding:0 12px}.seg button:last-child{min-width:76px;justify-content:center}
.lights{display:flex;gap:8px;margin:0 8px 0 0}.lights>*{width:12px;height:12px;border-radius:50%;background:#28c840}.lights>:nth-child(1){background:#ff5f57}.lights>:nth-child(2){background:#febc2e}
.tb.nrw{grid-template-columns:minmax(0,1fr) auto auto}.tb{container:tb/inline-size}@container tb (max-width:700px){.lay[title="Panel"],.wb>:not(button){display:none}}.lay{color:var(--t3)}.lay.open{color:var(--t1)}
.wb{display:flex;align-self:stretch;align-items:center;margin-left:4px;color:var(--t2)}.wb>*{width:44px;height:40px;display:grid;place-items:center}.wb button:hover{background:#c42b1c;color:#fff}.mi::after{content:"";width:10px;height:1px;background:currentColor}.mx::after{content:"";width:10px;height:10px;border:1px solid currentColor}
.os-ubuntu .wb{gap:8px;margin:0 4px 0 8px}.os-ubuntu .wb>*{width:22px;height:22px;border-radius:50%;background:var(--fill)}.os-ubuntu .wb .mi::after{width:8px}.os-ubuntu .wb .mx::after{width:7px;height:7px}
</style>
