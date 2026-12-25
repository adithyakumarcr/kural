<script setup>
// Problems, as in VS Code. The bulb puts a problem into the chat box. Owner: code-side
import { ref, computed } from "vue"; import { base, repoOf, chat, S } from "../../core/store.js"; import * as A from "../../core/actions.js";
import { problems, dirOf } from "./util.js"; import { Co, Act } from "./ci.js"; import FileIcon from "./FileIcon.js";
const p = defineProps({ q: String }), emit = defineEmits(["clear"]), shut = ref([]);
const hits = computed(() => { const t = p.q.trim().toLowerCase(); return t ? problems.value.filter((x) => (x.text + " " + x.path + " " + x.from).toLowerCase().includes(t)) : problems.value; }), groups = computed(() => { const m = {}; for (const x of hits.value) (m[x.path] ||= []).push(x); return m; });
const flip = (f) => (shut.value = shut.value.includes(f) ? shut.value.filter((x) => x !== f) : [...shut.value, f]);
function fix(x) { const c = A.homeOf(chat.value, [x.path]); A.addChip({ k: "lines", t: `${base(x.path)} ${x.line}`, path: x.path, from: x.line, to: x.line, problem: x.text, repo: repoOf(x.path) }, c); if (!c.draft.text.trim()) c.draft.text = "Fix this."; S.line.focus = Math.random(); }
function key(e, x) { if (e.key === "Enter") A.openFile(x.path, x.line); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const l = [...e.currentTarget.parentElement.querySelectorAll(".pl")]; l[l.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus(); } }
</script>
<template>
  <div class="scroll bd2 pb"><p v-if="!problems.length" class="nn">No problems have been detected in the workspace.</p><p v-else-if="!hits.length" class="nn">No results found with provided filter criteria. <button class="lnk" @click="emit('clear')">Clear Filters</button></p>
    <template v-for="(l, f) in groups" :key="f"><div class="rw pf" @click="flip(f)"><i class="tw"><Co :n="shut.includes(f) ? 'right' : 'down'" /></i><FileIcon :p="f" /><span class="nme">{{ base(f) }}</span><span class="dsc">{{ dirOf(f) }}</span><span class="bdg">{{ l.length }}</span></div>
      <template v-if="!shut.includes(f)"><div v-for="(x, i) in l" :key="i" class="rw pl" tabindex="0" :title="x.text" @click="A.openFile(x.path, x.line)" @keydown.self="key($event, x)"><Co :n="x.syntax ? 'error' : 'warning'" class="ic" :class="x.syntax ? 'rem' : 'warn'" /><span class="nme">{{ x.text }}</span><span class="dsc src">{{ x.from }}</span><span class="dsc">[Ln {{ x.line }}, Col 1]</span><span class="acs"><Act n="bulb" t="Fix with Kural" @click.stop="fix(x)" /></span></div></template></template></div>
</template>
<style scoped>
.pb{flex:1;min-width:0;min-height:0;padding:0 0 8px;line-height:18px}.nn{padding:4px 20px;line-height:22px;color:var(--t2)}.pf{padding-left:8px}.pf .bdg{margin-left:10px}.pl{padding:0 10px 0 38px}.pl .dsc{flex:none}.pl .src{margin-left:8px}.pl .acs{margin-left:8px}
</style>
