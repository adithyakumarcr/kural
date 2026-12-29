<script setup>
// The menu of a chat: in the list and at the title. Folders and "still working" are steps inside the same menu.
import { computed, ref, watch, nextTick } from "vue"; import { S, planOf, stateOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import Menu from "../../kit/Menu.vue";
const p = defineProps({ c: Object, first: { type: Array, default: () => [] } /* what stands above: a tab has more to do */, name: String, cls: String, title: String, right: Boolean, page: Boolean }), emit = defineEmits(["rename"]), at = ref(""), box = ref(null), text = ref("");
watch(() => S.menu === p.name, (o) => { if (!o) { at.value = ""; text.value = ""; } });
const did = computed(() => p.c.did || 0), dirs = computed(() => S.projects.find((x) => x.id === p.c.project)?.folders || []), to = (f) => A.moveChat(p.c.id, f);
watch(() => p.c.status, (s) => { if (at.value === "ask" && s !== "run") at.value = did.value ? "files" : ""; });
const gone = async (how) => { S.menu = null; if (how === "undo") await A.undoFiles(p.c, { force: true }); A.deleteChat(p.c.id); };
const files = () => { if (did.value) at.value = "files"; else gone(); }, remove = () => { if (p.c.status === "run") at.value = "ask"; else files(); }, stopIt = async () => { await A.stop(p.c); files(); };
const items = computed(() => (at.value === "ask" ? [{ cap: "It is still working." }, { t: "Stop and delete", danger: true, stay: true, run: stopIt }, { t: "Cancel", run: () => {} }]
  : at.value === "files" ? [{ cap: `${did.value} changed ${did.value > 1 ? "files are" : "file is"} not committed.` }, { t: `Undo ${did.value > 1 ? "them" : "it"}`, danger: true, run: () => gone("undo") }, { t: `Keep the ${did.value > 1 ? "files" : "file"}`, run: () => gone("keep") }, { t: "Cancel", run: () => {} }]
  : at.value === "move" ? [{ cap: "Move to" }, ...dirs.value.map((f) => ({ t: f, on: p.c.folder === f || undefined, run: () => to(f) })), ...(p.c.folder ? [{ t: "Out of the folder", run: () => to("") }] : []), "-", { t: "New folder...", stay: true, run: fresh }]
  : at.value === "new" ? [{ cap: "New folder" }, { slot: "field" }]
  : [...p.first, { t: "Rename", end: "F2", run: () => emit("rename") }, ...(p.c.at ? [{ t: "Fork", run: () => A.fork(p.c) }] : []), { t: p.c.pinned ? "Unpin" : "Pin", run: () => A.pinChat(p.c.id) }, { t: "Move to folder", stay: true, run: () => (at.value = "move") }, ...(planOf(p.c) || stateOf(p.c) === "bad" ? [{ t: planOf(p.c) ? "Put the plan aside" : "Put aside", run: () => A.setChat(p.c.id, { closed: true }) }] : []), ...(p.page ? [{ t: "Manage project", run: () => A.go("project") }] : []), "-", { t: "Delete", danger: true, stay: true, run: remove }]));
async function fresh() { at.value = "new"; await nextTick(); box.value?.focus(); }
const make = async () => { const n = text.value.trim(); if (!n) return; S.menu = null; if (!dirs.value.includes(n)) await A.setFolders([...dirs.value, n], p.c.project); to(n); };
</script>
<template>
  <Menu :name="name" :title="title" :cls="cls" :right="right" :items="items"><slot /><template #field><input :ref="(e) => (box = e)" v-model="text" class="field nf" aria-label="Name of the folder" placeholder="Name" maxlength="40" @keydown.enter.stop.prevent="make" @keydown.up.stop @keydown.down.stop /></template></Menu>
</template>
<style scoped>:deep(.menu){color:var(--t1);text-align:left}.nf{width:calc(100% - 16px);margin:4px 8px 8px}</style>
