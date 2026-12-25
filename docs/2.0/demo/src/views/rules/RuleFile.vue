<script setup>
// One rule file: its name, for which files it counts, one line of what it says. A click opens the text.
import { computed, ref, nextTick, watch } from "vue"; import { S, access } from "../../core/store.js"; import { openFile, setText, ruleOpen as open, ruleNew as fresh, ruleEdit } from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import { Md } from "./Md.js"; import Edit from "./Edit.vue";
const p = defineProps({ f: Object }), root = ref(null), key = computed(() => S.projectId + "/" + p.f.path), shown = computed(() => open.value === key.value), edit = ref(ruleEdit.value === S.projectId + "/" + p.f.path), end = ref(edit.value), may = computed(() => access(p.f.path) !== "context");
const see = () => nextTick(() => root.value?.scrollIntoView({ block: "nearest", behavior: "smooth" })), toggle = () => { edit.value = false; open.value = shown.value ? "" : key.value; if (shown.value) see(); };
if (edit.value) ruleEdit.value = ""; watch(shown, (v) => v || (edit.value = false)); watch(() => fresh.value === key.value, (y) => y && see(), { immediate: true });
const done = () => { edit.value = end.value = false; nextTick(() => root.value?.querySelector(".e1")?.focus()); };
</script>
<template>
  <div ref="root" class="unf rf"><button class="set hidhost" :aria-expanded="shown" :title="f.path" @click="toggle"><span><span class="n1"><span class="ell">{{ f.name }}</span><span v-if="f.note || f.only" class="s3 ell">{{ f.note || f.only }}</span></span><small v-if="!shown">{{ f.sum }}</small></span><Ic class="hid" :n="shown ? 'up2' : 'chevron'" :s="12" /></button>
    <div v-if="shown" class="more"><Edit v-if="edit" mono :end="end" :model-value="f.text" :label="'Text of ' + f.name" @update:model-value="setText(f.path, $event)" @done="done" /><template v-else><Md :text="f.text" /><div class="flex fo"><button v-if="may" class="btn e1" @click="edit = true">Edit</button><button class="btn" @click="openFile(f.path)">Open in Code</button><span v-if="!may" class="s3">Context only, nobody changes it here.</span></div></template></div></div>
</template>
<style scoped>.set{width:100%}.set .ci{color:var(--t3)}.set small{color:var(--t2);margin-top:2px;text-wrap:pretty}.rf{scroll-margin:16px}.fo{margin-top:16px}</style>
