<script setup>
// What Kural remembers about the project, as text. A click shows all of it.
import { computed, ref, nextTick, watch } from "vue"; import { S } from "../../core/store.js"; import { toast } from "../../core/actions.js"; import { memoryOf, memorySum } from "../../core/rules.js"; import { Md } from "./Md.js"; import Edit from "./Edit.vue";
const m = computed(() => memoryOf()), all = ref(false), edit = ref(false), root = ref(null); watch(() => S.projectId, () => (all.value = edit.value = false));
const put = (pid, v) => { if (v) S.memory[pid] = v; else delete S.memory[pid]; }, see = () => nextTick(() => root.value?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
const tap = () => { if (String(getSelection() || "")) return; all.value = !all.value; if (all.value) see(); };   // marking words with the mouse does not close it
const write = (t) => { if (m.value && t !== m.value.text) put(S.projectId, { at: "just now", sum: memorySum(t) || t.trim(), text: t }); };
function done() { edit.value = false; if (m.value && !m.value.text.trim()) { put(S.projectId, null); all.value = false; } else nextTick(() => root.value?.querySelector(".e1")?.focus()); }
function clear() { const pid = S.projectId, old = { ...m.value }; put(pid, null); all.value = false; toast("The memory is empty", () => put(pid, old)); }
// a sentence that comes in while he looks is marked for a moment
const news = ref(""); let t; watch(() => m.value?.sum || "", (n, o) => { clearTimeout(t); news.value = !edit.value && n.length > o.length && n.startsWith(o) ? n.slice(o.length) : ""; if (news.value) { see(); t = setTimeout(() => (news.value = ""), 2600); } }); const old = computed(() => (news.value ? m.value.sum.slice(0, -news.value.length) : m.value?.sum));
</script>
<template>
  <section ref="root" class="mm hidhost" aria-label="Memory"><div class="h2r"><h2 class="h2">Memory</h2><button v-if="m && !edit" class="btn q hid ed0" title="Edit the memory" @click="all = edit = true">Edit</button><span v-if="m" class="s3 t12">Updated {{ m.at }}</span></div>
    <p v-if="!m" class="s3 no">Nothing yet.</p><button v-else-if="!all" class="su" title="Show all of it" @click="tap">{{ old }}<span v-if="news" class="fresh">{{ news }}</span></button>
    <Edit v-else-if="edit" :model-value="m.text" label="Text of the memory" @update:model-value="write" @done="done" />
    <template v-else><Md :text="m.text" /><div class="flex fo"><button class="btn e1" @click="edit = true">Edit</button><button class="btn q" @click="all = false">Show less</button><span class="sp" /><button class="btn q" @click="clear">Clear</button></div></template></section>
</template>
<style scoped>.mm{scroll-margin:16px}.no{padding:10px 0}.su{padding-top:4px}.ed0{margin-right:0!important}.su{color:var(--t2);text-wrap:pretty;border-radius:4px}.su:hover{color:var(--t1)}.fo{margin-top:16px}.fresh{border-radius:4px}</style>
