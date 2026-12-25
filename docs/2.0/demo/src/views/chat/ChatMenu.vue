<script setup>
// The menu of a chat: in the list and at the title. Folders and "still working" are steps inside the same menu. Owner: chat
import { computed, ref, watch, nextTick } from "vue"; import { S, didOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import Menu from "../../kit/Menu.vue";
const p = defineProps({ c: Object, name: String, cls: String, title: String, right: Boolean, page: Boolean }), emit = defineEmits(["rename"]), at = ref(""), box = ref(null), text = ref("");
watch(() => S.menu === p.name, (o) => { if (!o) { at.value = ""; text.value = ""; } });
watch(() => p.c.status, (s) => { if (at.value === "ask" && s !== "run") at.value = did.value.length ? "files" : ""; });   // it is done meanwhile
const dirs = computed(() => S.chatFolders[p.c.project] || []), to = (f) => A.moveChat(p.c.id, f);
const did = computed(() => didOf(p.c)), gone = (how) => { S.menu = null; A.dropChat(p.c, how); }, files = () => { if (did.value.length) at.value = "files"; else gone(); }, remove = () => { if (p.c.status === "run") at.value = "ask"; else files(); }, stopIt = () => { A.stopJob(p.c); files(); };
const items = computed(() => (at.value === "ask" ? [{ cap: "It is still working." }, { t: "Stop and delete", danger: true, stay: true, run: stopIt }, { t: "Cancel", run: () => {} }]
  : at.value === "files" ? [{ cap: `${did.value.length} changed ${did.value.length > 1 ? "files are" : "file is"} not committed.` }, { t: `Undo ${did.value.length > 1 ? "them" : "it"}`, danger: true, run: () => gone("undo") }, { t: `Keep the ${did.value.length > 1 ? "files" : "file"}`, run: () => gone("keep") }, { t: "Cancel", run: () => {} }]
  : at.value === "move" ? [{ cap: "Move to" }, ...dirs.value.map((f) => ({ t: f, on: p.c.folder === f || undefined, run: () => to(f) })), ...(p.c.folder ? [{ t: "Out of the folder", run: () => to("") }] : []), "-", { t: "New folder...", stay: true, run: fresh }]
  : at.value === "new" ? [{ cap: "New folder" }, { slot: "field" }]
  : [{ t: "Rename", run: () => emit("rename") }, { t: p.c.pinned ? "Unpin" : "Pin", run: () => A.pinChat(p.c.id) }, { t: "Move to folder", stay: true, run: () => (at.value = "move") }, ...(p.page ? [{ t: "Project page", run: () => A.go("project") }] : []), "-", { t: "Delete", danger: true, stay: true, run: remove }]));
async function fresh() { at.value = "new"; await nextTick(); box.value?.focus(); }
const make = () => { const n = text.value.trim(); if (!n) return; A.addFolder(n); to(n); S.menu = null; };
</script>
<template>
  <Menu :name="name" :title="title" :cls="cls" :right="right" :items="items"><slot /><template #field><input :ref="(e) => (box = e)" v-model="text" class="field nf" aria-label="Name of the folder" placeholder="Name" maxlength="40" @keydown.enter.stop.prevent="make" @keydown.up.stop @keydown.down.stop /></template></Menu>
</template>
<style scoped>:deep(.menu){color:var(--t1);text-align:left}.nf{width:calc(100% - 16px);margin:4px 8px 8px}</style>
