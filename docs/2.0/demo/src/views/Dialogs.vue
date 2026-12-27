<script setup>
// One dialog at a time: S.dialog = {name, ...}. Esc or a click beside it closes it, and the focus goes back to where it was.
import { computed, nextTick, ref, watch } from "vue"; import { S } from "../core/store.js"; import { Ic } from "../parts/index.js";
import Project from "./dialogs/Project.vue"; import View from "../core/View.vue"; import WhatsNew from "./dialogs/WhatsNew.vue"; import GoBack from "./dialogs/GoBack.vue"; import Quit from "./dialogs/Quit.vue"; import Unsaved from "./dialogs/Unsaved.vue"; import Log from "./changes/Log.vue"; import PrText from "./changes/PrText.vue"; import Device from "./settings/Device.vue"; import Connector from "./settings/Connector.vue"; import Keys from "./settings/Keys.vue";
const ALL = { log: [Log, "Log of the pipeline"], pr: [PrText, "Pull request"], view: [View, "What goes along"], project: [Project, "New project"], whatsnew: [WhatsNew, "What’s new"], goback: [GoBack, "Go back to 1.3"], quit: [Quit, "Close Kural"], unsaved: [Unsaved, "Save the changes"], device: [Device, "Device"], connector: [Connector, "Add a connection"], keys: [Keys, "Keyboard shortcuts"] };
const d = computed(() => S.dialog && ALL[S.dialog.name]), box = ref(null); let was = null;
watch(d, async (n, o) => { if (n && !o) was = document.activeElement; await nextTick(); if (n) (box.value?.querySelector("[autofocus],input,textarea,select,.btn.p") || box.value)?.focus(); else if (o) was?.isConnected && was.focus(); });
</script>
<template>
  <div v-if="d" class="shade" @pointerdown.self="S.dialog = null" @keydown.esc.stop.prevent="S.menu ? (S.menu = null) : (S.dialog = null)"><div ref="box" class="dlg scroll" role="dialog" aria-modal="true" :aria-label="d[1]" tabindex="-1"><button class="ib x" title="Close" aria-label="Close" @click="S.dialog = null"><Ic n="close" /></button><component :is="d[0]" /></div></div>
</template>
<style scoped>.x{position:absolute;right:12px;top:12px}.dlg:focus{outline:none}</style>
