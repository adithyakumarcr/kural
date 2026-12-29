<script setup>
// His own "/name" texts for messages. For every AI: Kural puts the words in.
import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { firstLine } from "../../core/shortcuts.js";
const edit = (s) => (S.dialog = { name: "shortcut", was: s.name }), add = () => (S.dialog = { name: "shortcut", done: () => {} });
async function out(s) { const was = { ...s }; if ((await A.act("shortcut.remove", { name: s.name })).ok) A.toast(`/${was.name} is deleted`, () => A.act("shortcut.save", { ...was })); }
</script>
<template>
  <section class="grp"><p class="s2 lead">A short name for words you send often. Type / anywhere in a message, or write /name.</p>
    <button class="btn new" @click="add">New shortcut</button><h2 class="h2">Your shortcuts</h2><p v-if="!S.shortcuts.list.length" class="s3 none">None yet.</p>
    <div v-for="s in S.shortcuts.list" :key="s.name" class="set"><button class="opn" :aria-label="`Change /${s.name}`" @click="edit(s)"><span class="ell">/{{ s.name }}</span><small class="ell">{{ firstLine(s.text) }}</small></button>
      <span class="end"><Menu :name="'short-' + s.name" :title="'More for /' + s.name" right :width="180" cls="ib" :items="[{ t: 'Change...', run: () => edit(s) }, '-', { t: 'Delete', danger: true, run: () => out(s) }]"><Ic n="more" /></Menu></span></div></section>
</template>
<style scoped>.none{margin:0;padding:4px 0}.opn{display:grid;min-width:0;flex:1}.opn .ell{display:block}</style>
