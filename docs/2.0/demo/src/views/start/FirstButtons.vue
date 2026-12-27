<script setup>
// Under the chat box while there is no project yet
import { S } from "../../core/store.js"; import { openExample } from "./open.js";
const open = (step) => { S.dialog = { name: "project", step }; if (S.note?.now) S.note = null; };
</script>
<template><div class="flex"><button class="btn" @click="open('folder')">Open a folder</button><button class="btn" @click="open('clone')">Clone a repo</button><button class="btn q" title="A made-up project with four repos" @click="openExample">Open the example</button></div></template>
