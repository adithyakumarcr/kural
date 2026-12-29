<script setup>
// 40 px: project tabs, Chat and Code (and the Board, when it is on), the chat column in Code, usage when it matters, settings.
import { computed, ref } from "vue"; import { BOARD } from "../../../protocol/messages.mjs"; import { S, front, mod } from "./store.js"; import { giveBack, intoCode } from "./native.js"; import { needs as need } from "../views/changes/cards.js"; import * as A from "./actions.js"; import { Ic } from "../parts/index.js";
import AppMenu from "./AppMenu.vue"; import ProjectMenu from "./ProjectMenu.vue"; import Usage from "./Usage.vue"; import Toast from "./Toast.vue"; import WinButtons from "./WinButtons.vue"; import Talk from "./Talk.vue"; import { boxed } from "../voice/voice.js";
const TABS = [["chat", "Chat", "1"], ["code", "Code", "2"], ...(BOARD ? [["board", "Board", "3"]] : [])];
// a second click on Chat in a small window goes back to the talk
const tab = (id) => { const same = id === "chat" && S.page === "chat" && S.narrow; A.go(id); if (same) { S.right = null; S.wide = false; } };
// Code: its side bar, its panel and the chat column; filled = open. The first two are the editor's, it says how they stand. Pressed while he wrote in the code, the keyboard goes back there
const layout = computed(() => { const e = S.codeParts[S.projectId] || { side: true, panel: false }, its = (what) => () => window.kural?.frame?.call("code.do", { what });
  return [{ t: "Side bar", k: `${mod.value}B`, i: "layLeft", on: e.side, run: its("side") }, { t: "Panel", k: `${mod.value}J`, i: "layPanel", on: e.panel, run: its("panel") }, { t: "Chat column", i: "layRight", on: !S.hid, run: () => (S.hid = !S.hid) }]; });
const tight = ref(false);
</script>
<template>
  <header class="tb drag" :class="['os-' + S.os, { nrw: S.narrow || tight, lights: S.app && S.os === 'mac' && !S.win.full}]">
    <div class="l"><AppMenu v-if="S.os !== 'mac'" /><ProjectMenu @tight="tight = $event" /><Toast bar /></div>
    <nav class="seg" aria-label="Form"><button v-for="[id, t, k] in TABS" :key="id" :class="{ on: front === id, bd: id === 'board' }" :aria-current="front === id ? 'page' : undefined" :disabled="id === 'code' && !S.projectId && front !== 'code'" :title="id === 'code' && !S.projectId ? 'Open a project first' : `${t} (${mod}${k})`" @click="tab(id)">{{ t }}<span v-if="id === 'board' && need" class="bdg" :title="need + ' waiting for you'">{{ need }}</span></button></nav>
    <div class="r"><Talk v-if="S.talk.on && !boxed" bar /><Usage /><template v-if="front === 'code'"><button v-for="l in layout" :key="l.t" class="ib lay" :class="{ open: l.on }" :title="l.k ? `${l.t} (${l.k})` : l.t" :aria-label="l.t" :aria-pressed="l.on" @click="l.run(), l.i === 'layRight' && S.hid ? intoCode() : giveBack()"><Ic :n="l.on ? l.i : l.i + 'Off'" /></button></template>
      <button class="ib" :title="`Settings (${mod},)`" aria-label="Settings" @click="A.settingsPage(S.settingsPage)"><Ic n="gear" /></button>
      <WinButtons v-if="S.app && S.os !== 'mac'" ghost /></div>
  </header>
</template>
<style scoped>
.tb{height:40px;flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--bg);box-shadow:inset 0 -1px var(--line);padding:0 8px;position:relative;z-index:20;container:tb/inline-size}
.l,.r{display:flex;align-items:center;gap:4px;min-width:0;align-self:stretch}.r{justify-content:flex-end}.tb.lights{padding-left:calc(80px / var(--big,1))}.tb.os-win{padding-right:0}
.seg button{padding:0 12px}.seg .bd{min-width:76px;justify-content:center}
.tb.nrw{grid-template-columns:minmax(0,1fr) auto auto}.lay{color:var(--t3)}.lay.open{color:var(--t1)}
/* zoomed far in a small window: the project's name keeps its place */
@container tb (max-width:620px){.lay{display:none}.seg button{padding:0 6px}.seg .bd{min-width:0}.l :deep(.ptab){min-width:0;padding-left:8px}}
</style>
