<script setup>
// The tab Connectors: what the AI reaches besides the files. The same list as Settings, Connections (S.connectors). Everything happens in the row. Owner: code-side
import { ref, computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Act } from "./ci.js"; import { Sw } from "../../parts/index.js";
const emit = defineEmits(["menu", "pick", "opened"]), open = ref(""), first = ref(null), list = computed(() => S.connectors.filter((c) => c.kind !== "skill")), out = (c) => c.out || S.fault === c.id;
function drop(c) { const i = S.connectors.indexOf(c); S.connectors.splice(i, 1); A.toast(`${c.t} is removed`, () => S.connectors.splice(Math.min(i, S.connectors.length), 0, c)); }
const menu = (e, c) => emit("menu", e, [{ t: c.on ? "Turn Off" : "Turn On", off: out(c), do: () => (c.on = !c.on) }, { t: "Sign Out", off: out(c) || c.local, do: () => (c.out = true) }, { line: 1 }, { t: "Remove", do: () => drop(c) }], "Manage " + c.t);
defineExpose({ focus: () => first.value?.[0]?.focus() });
</script>
<template>
  <div class="scroll cn9"><p v-if="!list.length" class="say">Nothing connected.</p>
    <template v-for="c in list" :key="c.id"><div class="row two act hidhost" @contextmenu.prevent="menu($event, c)"><button ref="first" class="grow nmb" :aria-expanded="open === c.id" @click="open = open === c.id ? '' : c.id"><span class="ell pnm" :class="{ s3: !c.on && !out(c) }">{{ c.t }}</span><small class="ell">{{ S.signing === c.id ? "Waiting for your browser" : c.s }}</small></button>
        <Act n="more" t="Views and More Actions..." :l="'Manage ' + c.t" class="hid" aria-haspopup="menu" @click.stop="menu($event, c)" /><button v-if="S.signing === c.id" class="btn q sm" @click="A.stopSignIn()">Cancel</button><button v-else-if="out(c)" class="btn sm" @click="A.signIn(c.id)">Sign in</button><Sw v-else v-model="c.on" :label="c.t" /></div>
      <dl v-if="open === c.id"><template v-if="c.reads"><dt>Reads</dt><dd>{{ c.reads }}</dd></template><dt>Writes</dt><dd>{{ c.writes ? c.writes + ". Asks you before each one." : "Nothing" }}</dd></dl></template></div>
  <div class="ft9"><button class="btn" @click="S.dialog = { name: 'connector', kind: 'service' }">Add a connector</button></div>
</template>
<style scoped>
.cn9{flex:1;min-height:0}.row.two{border-radius:0;padding:6px 12px 6px 20px;align-items:center}.nmb{display:grid}.pnm{line-height:18px}.sm{height:24px;padding:0 8px;font-size:12px}.ft9{flex:none;padding:8px 12px 12px 16px;border-top:1px solid var(--line)}.ft9 .btn{width:100%}dl{display:grid;grid-template-columns:52px 1fr;gap:4px 8px;padding:4px 12px 12px 20px;font-size:12px;line-height:16px;margin:0}dt{color:var(--t3)}dd{margin:0;color:var(--t2)}
</style>
