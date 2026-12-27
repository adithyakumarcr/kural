<script setup>
// A page in the editor: an extension or a plugin, and what it adds. p: "@x/ext/py" or "@x/plugin/code-review@anthropic". Owner: code-side
import { computed } from "vue"; import * as A from "../../core/actions.js"; import { copy } from "./util.js"; import FileIcon from "./FileIcon.js"; import { EXTS } from "./exts.js"; import { pluginOf, haveOf, askWhere, whereName, remove, toggle } from "./plugins.js";
const p = defineProps({ p: String }), emit = defineEmits(["pick"]), kind = computed(() => p.p.split("/")[1]), id = computed(() => p.p.split("/").slice(2).join("/")), e = computed(() => (kind.value === "ext" ? EXTS.find((x) => x.id === id.value) : null)), g = computed(() => (kind.value === "plugin" ? pluginOf(id.value) : null)), h = computed(() => (g.value ? haveOf(g.value.key) : null));
async function get(x) { x.busy = x.inn ? "Updating" : "Installing"; await A.sleep(900); if (x.inn && x.up) { x.ver = x.up; x.up = ""; } x.inn = x.on = true; x.busy = ""; }
const KINDS = [["Skill", "Skills"], ["Agent", "Agents"], ["Hook", "Runs by itself"], ["Connector", "Connectors"]], adds = computed(() => KINDS.map(([k, t]) => [t, g.value.adds.filter((a) => a[0] === k)]).filter((x) => x[1].length));
</script>
<template>
  <div class="scroll xp"><div v-if="e" class="page"><header><span class="xi"><FileIcon :p="e.ic" :s="44" /></span><div class="grow"><h1>{{ e.n }}</h1><p class="s2">{{ e.by }}, version {{ e.ver }}</p></div></header><p>{{ e.s }}.</p>
      <div class="flex do"><span v-if="e.busy" class="s3">{{ e.busy }}</span><template v-else><button v-if="!e.inn || e.up" class="btn p" @click="get(e)">{{ e.inn ? "Update to " + e.up : "Install" }}</button><template v-if="e.inn"><button class="btn" @click="e.on = !e.on">{{ e.on ? "Disable" : "Enable" }}</button><button class="btn" @click="e.inn = false">Uninstall</button></template></template></div>
      <h2>Details</h2><p>{{ e.about }}</p><h2>From</h2><p>Open VSX, the open store for extensions. <button class="link" @click="copy(`${e.by}.${e.id}`, 'Copied')">Copy the ID</button></p></div>
    <div v-else-if="g" class="page"><h1>{{ g.id }}</h1><p class="s2 by">{{ g.m.t }}</p><p>{{ g.s }}.</p>
      <div class="flex do"><template v-if="h"><button class="btn" @click="toggle(g.key)">{{ h.on ? "Turn off" : "Turn on" }}</button><button class="btn" @click="remove(g.key)">Remove</button></template><button v-else class="btn p" @click="emit('pick', askWhere(g.key))">Install</button></div>
      <p v-if="h" class="s2">{{ whereName(h.where) }}{{ h.on ? "" : ", off" }}. <button class="link" @click="emit('pick', askWhere(g.key))">Change</button></p>
      <template v-for="[t, l] in adds" :key="t"><h2>{{ t }}</h2><dl><template v-for="a in l" :key="a[1]"><dt :class="{ mono: a[1][0] === '/' }">{{ a[1] }}</dt><dd>{{ a[2] }}</dd></template></dl></template>
      <h2>Cost</h2><p class="s2">About {{ g.tokens }} tokens in every new chat.</p><h2>From</h2><p class="s2 at" :class="{ mono: !g.m.fixed }">{{ g.m.at }}</p></div>
    <p v-else class="page s2">This is not in the list any more.</p></div>
</template>
<style scoped>
.xp{flex:1;min-height:0;background:var(--work)}header{display:flex;gap:16px;align-items:center;margin-bottom:16px}.xi{width:64px;height:64px;border-radius:10px;background:var(--hov);display:grid;place-items:center;flex:none}h1{font-size:16px;line-height:24px}.page>h1{margin-bottom:0}.by{margin-bottom:16px}.do{margin:16px 0 0;min-height:28px}.do+p{margin-top:12px}dl{display:grid;grid-template-columns:minmax(120px,auto) 1fr;gap:6px 24px;margin:4px 0 0}dd{margin:0;color:var(--t2)}.at{overflow-wrap:anywhere}
</style>
