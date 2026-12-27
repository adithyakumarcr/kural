<script setup>
// The K mark on Windows and Ubuntu: the app menu, as in VS Code. On a Mac the system has it at the top of the screen.
import { ref, watch } from "vue"; import { S, mod } from "./store.js"; import * as A from "./actions.js"; import { Mark, Ic } from "../parts/index.js"; import { api } from "./commands.js";
const at = ref(""), c = (n) => () => { S.menu = null; api.run?.(n); };
const M = [["File", [["New chat", "Ctrl Alt N", () => { A.newChat(); A.go("chat"); }], ["Open a project...", "", () => (S.dialog = { name: "project" })], ["Save", "Ctrl S", c("save")], ["Settings", "Ctrl ,", () => A.settingsPage("Look")]]],
  ["Edit", [["Undo", "Ctrl Z", c("undo")], ["Redo", "Ctrl Y", c("redo")], ["Find", "Ctrl F", c("find")], ["Find in files", "Ctrl Shift F", c("findfiles")]]],
  ["Selection", [["Select all", "Ctrl A", c("selectall")], ["Copy line down", "Shift Alt Down", c("copydown")]]],
  ["View", [["Command Palette", "Ctrl Shift P", () => A.quick(">")], ["Chat", "Ctrl E", () => A.go("chat")], ["Code", "Ctrl E", () => A.go("code")], ["Board", "Ctrl Shift J", () => A.go("board")], ["Preview", "", () => A.show("preview")], ["Changes", "", () => A.show("changes")]]],
  ["Go", [["Go to file", "Ctrl P", () => A.quick("")], ["Go to line", "Ctrl G", () => A.quick(":")]]],
  ["Run", [["Start debugging", "F5", c("debug")]]], ["Terminal", [["New terminal", "Ctrl Shift `", c("newterm")]]],
  ["Help", [["What’s new", "", () => (S.dialog = { name: "whatsnew" })], ["Keyboard shortcuts", "Ctrl K Ctrl S", c("keys")], ["About Kural", "", () => A.settingsPage("General")]]]];
watch(() => S.menu, () => (at.value = ""));
</script>
<template>
  <span class="am"><button class="ib k" title="Menu" aria-label="Menu" aria-haspopup="menu" :aria-expanded="S.menu === 'app'" @click.stop="S.menu = S.menu === 'app' ? null : 'app'"><Mark :size="16" /></button>
    <div v-if="S.menu === 'app'" class="menu" role="menu"><div v-for="[n, l] in M" :key="n" class="g" @mouseenter="at = n"><button class="row" :class="{ on: at === n }" @click="at = at === n ? '' : n"><span class="grow">{{ n }}</span><Ic n="right" :s="12" /></button>
      <div v-if="at === n" class="menu sub"><button v-for="[t, k, run] in l" :key="t" class="row" @click="S.menu = null; run()"><span class="grow">{{ t }}</span><span class="end">{{ k }}</span></button></div></div></div></span>
</template>
<style scoped>
.am{position:relative;display:inline-flex}.k{color:var(--t1)}.am>.menu{left:0;top:32px;min-width:160px}.g{position:relative}.sub{left:calc(100% + 2px);top:-5px;min-width:240px}
</style>
