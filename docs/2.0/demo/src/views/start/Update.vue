<script setup>
// The word "Update" in the title bar, only when there is a new Kural 2.x. Nothing is installed without a click.
import { computed, nextTick, watch } from "vue"; import { S } from "../../core/store.js"; import { runUpdate, working } from "../../core/faults.js"; import Menu from "../../kit/Menu.vue";
const u = computed(() => S.update), n = computed(() => working()), later = () => { S.menu = null; S.update.state = "wait"; nextTick(() => document.querySelector("[aria-label='Update Kural']")?.focus()); };
watch(() => u.value?.state, () => S.menu === "update" && nextTick(() => document.querySelector(".upd .btn")?.focus()));   // other words, other buttons: the focus goes along
</script>
<template><Menu v-if="u" name="update" title="Update Kural" right :width="280"><span>Update</span><template #menu><div class="u upd">
  <template v-if="u.state === 'failed'"><p>The update didn’t work. You still have {{ S.version }}.</p><button class="btn p" @click="runUpdate">Try again</button></template>
  <template v-else-if="u.state === 'wait'"><p>Kural updates when {{ n === 1 ? "the agent is" : "the agents are" }} done.</p><button class="btn" @click="u.state = 'ready'">Not now</button></template>
  <template v-else><p>Kural 2.0.1, fixes only.<small v-if="n">{{ n }} {{ n === 1 ? "agent is" : "agents are" }} still working.</small></p><div class="flex"><button class="btn p" @click="n ? later() : runUpdate()">{{ n > 1 ? "When they are done" : n ? "When it is done" : "Restart and update" }}</button><button v-if="n" class="btn" @click="runUpdate">Now</button></div></template></div></template></Menu></template>
<style scoped>.u{padding:8px;display:grid;gap:12px;justify-items:start}small{display:block;font-size:12px;line-height:16px;color:var(--t2);margin-top:4px}</style>
