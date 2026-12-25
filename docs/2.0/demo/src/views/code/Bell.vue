<script setup>
// The bell at the bottom right: what waits for him, the same list as on the Board. A click opens the chat beside the code. Owner: code-edit
import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { waiting } from "./util.js";
const emit = defineEmits(["open"]), open = (c) => { S.menu = null; A.openChat(c.id, "code"); emit("open"); };
</script>
<template>
  <div class="menu bl scroll" role="menu" aria-label="Waiting for you"><p v-if="!waiting.length" class="nn">Nothing needs you.</p>
    <button v-for="w in waiting" :key="w.c.id" class="row two" role="menuitem" @click="open(w.c)"><i class="slash ask" /><span class="grow"><span class="ell">{{ w.t }}</span><small>{{ w.c.project === S.projectId ? w.s : `${w.p}: ${w.s}` }}</small></span></button></div>
</template>
<style scoped>.bl{right:8px;bottom:26px;width:320px;max-height:60%}.nn{padding:6px 8px;color:var(--t2)}.slash{margin-top:3px}.grow{display:grid}</style>
