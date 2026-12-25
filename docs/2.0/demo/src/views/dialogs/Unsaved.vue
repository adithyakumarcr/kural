<script setup>
// A tab with text that is not saved is closed. S.dialog = {name: "unsaved", files: [path], go("save" | "drop")}. Owner: code-edit
import { S, base } from "../../core/store.js"; const d = S.dialog, go = (how) => { S.dialog = null; d.go(how); };
</script>
<template><div class="q"><h1>{{ d.files.length > 1 ? `Save the changes in ${d.files.length} files?` : `Save the changes in ${base(d.files[0])}?` }}</h1><p class="s2">{{ d.files.length > 1 ? d.files.map(base).join(", ") + ". They" : "They" }} are lost if you don’t.</p><div class="foot"><button class="btn p" @click="go('save')">Save</button><button class="btn" @click="go('drop')">Don’t save</button><button class="btn q" @click="S.dialog = null">Cancel</button></div></div></template>
<style scoped>.q{width:min(384px,calc(100vw - 96px))}p{margin-top:8px}h1{padding-right:32px}</style>
