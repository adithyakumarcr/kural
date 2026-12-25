<script setup>
// Extensions & Plugins, as in Kural 1.x: Extensions (the editor learns a language), Plugins (the AI learns a skill), Connectors (the AI reaches other tools). Owner: code-side
import { ref, computed, nextTick } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js";
import { Act } from "./ci.js"; import ExtList from "./ExtList.vue"; import PlugList from "./PlugList.vue"; import ConnList from "./ConnList.vue"; import { ensure } from "./util.js"; import { EXTS } from "./exts.js"; import { job } from "./plugins.js";
const c = ensure(); c.ext ||= "Extensions"; const emit = defineEmits(["menu", "keep", "opened", "pick"]), TABS = { Extensions: ExtList, Plugins: PlugList, Connectors: ConnList }, part = ref(null), vsix = ref(null), looking = ref(false);
const ups = computed(() => EXTS.filter((e) => e.inn && e.up)), inst = computed(() => EXTS.filter((e) => e.inn));
async function updateAll() { for (const e of ups.value) { e.busy = "Updating"; } await A.sleep(1100); for (const e of EXTS) if (e.busy === "Updating") { e.ver = e.up; e.up = ""; e.busy = ""; } }
async function check() { looking.value = true; await A.sleep(900); looking.value = false; }
function fromFile(e) { const f = e.target.files[0]; e.target.value = ""; if (!f) return; const m = f.name.replace(/\.vsix$/i, "").match(/^(?:([\w-]+)\.)?(.+?)(?:-(\d[\w.]*))?$/), n = m[2].replace(/[-_]/g, " ").replace(/^./, (x) => x.toUpperCase()); if (!/\.vsix$/i.test(f.name)) return A.toast("This is not a .vsix file."); EXTS.unshift({ id: "vsix-" + A.uid(), n, s: "Installed from a file", by: m[1] || "unknown", ic: "a.zip", ver: m[3] || "1.0.0", inn: true, on: true, up: "", far: false, about: `Installed from ${f.name}.` }); }
const more = (e) => emit("menu", e, c.ext === "Extensions" ? [{ t: "Check for Extension Updates", do: check }, { t: "Update All Extensions", off: !ups.value.length, do: updateAll }, { line: 1 }, { t: "Install from VSIX...", do: () => vsix.value.click() }, { line: 1 }, { t: "Enable All Extensions", off: inst.value.every((x) => x.on), do: () => inst.value.forEach((x) => (x.on = true)) }, { t: "Disable All Installed Extensions", off: !inst.value.some((x) => x.on), do: () => inst.value.forEach((x) => (x.on = false)) }] : c.ext === "Plugins" ? [{ t: "Add Marketplace...", do: addMarketplace }] : [{ t: "Add a Connector...", do: () => (S.dialog = { name: "connector", kind: "service" }) }, { line: 1 }, { t: "Connections in Settings", do: () => A.settingsPage("Connections") }], "More");
async function addMarketplace() { c.ext = "Plugins"; await nextTick(); part.value?.add(); }
function tabKey(e) { const k = Object.keys(TABS), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); c.ext = k[(k.indexOf(c.ext) + d + 3) % 3]; nextTick(() => e.currentTarget?.querySelector?.("[aria-selected=true]")?.focus()); const box = e.currentTarget; nextTick(() => box.querySelector("[aria-selected=true]")?.focus()); }
defineExpose({ focus: () => part.value?.focus?.(), addMarketplace });
</script>
<template>
  <div class="ttl" data-vs><h2>Extensions &amp; Plugins</h2><Act n="more" t="Views and More Actions..." aria-haspopup="menu" @click="more" /></div>
  <div class="seg sg9" role="tablist" @keydown="tabKey"><button v-for="(x, t) in TABS" :key="t" role="tab" :class="{ on: c.ext === t }" :tabindex="c.ext === t ? 0 : -1" :aria-selected="c.ext === t" @click="c.ext = t">{{ t }}</button></div>
  <component :is="TABS[c.ext]" :key="c.ext" ref="part" :looking="looking" @menu="(...a) => emit('menu', ...a)" @pick="emit('pick', $event)" @opened="emit('opened')" @update="updateAll" />
  <input ref="vsix" type="file" accept=".vsix" hidden @change="fromFile" />
</template>
<style scoped>.sg9{margin:0 12px 8px 16px}.sg9 button{padding:0 8px;flex:0 1 auto;min-width:0;font-size:12px}</style>
