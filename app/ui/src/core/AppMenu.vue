<script setup>
// The K mark on Windows and Ubuntu: the app menu. Only what works from here; the editor has its own menus in Code.
import { BOARD } from "../../../protocol/messages.mjs"; import { S, project } from "./store.js"; import * as A from "./actions.js"; import { Mark } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import * as M from "./move.js";
const items = () => [{ t: "New chat", end: "Ctrl Alt N", off: !S.projectId, run: () => { A.go("chat"); A.newChat(); } }, { t: "New project...", run: () => A.openFolder() }, { t: "Add folder to project...", off: !S.projectId, run: () => A.addFolders() }, { t: "Close project", end: "Ctrl Shift W", off: !S.projectId, run: () => A.closeProject() }, { t: "Search", end: "Ctrl Space", run: () => A.quick({}) }, "-",
  { t: "Chat", end: "Ctrl 1", run: () => A.go("chat") }, { t: "Code", end: "Ctrl 2", off: project.value.none, run: () => A.go("code") }, ...(BOARD ? [{ t: "Board", end: "Ctrl 3", run: () => A.go("board") }] : []), "-", ...(S.import?.page ? [{ t: "Bring over from Kural 1.3...", end: S.import.state === "run" ? `${M.percent(S.import)} %` : "", run: M.open }] : []), { t: "Welcome", run: () => A.welcome() }, { t: "Colours and themes", run: () => A.settingsPage("Look") }, { t: "Remote PC...", run: () => A.settingsPage("Devices") }, { t: "Settings", end: "Ctrl ,", run: () => A.settingsPage(S.settingsPage) }, ...(S.app ? [{ t: "Close window", run: () => window.kural.frame.call("win.do", { what: "close" }) }] : [])];
</script>
<template>
  <Menu name="app" title="Menu" :items="items()" cls="ib k" :width="220"><Mark :size="16" /></Menu>
</template>
<style scoped>
:deep(.k){color:var(--t1)}
</style>
