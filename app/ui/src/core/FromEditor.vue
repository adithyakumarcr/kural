<script setup>
// What the editor's bridge asks (app/protocol "bridge.ui"): a menu at the thing he clicked in the status bar, a question,
// or one sentence. The editor is a native view under the page, so the page is lifted while a menu or a question shows.
import { nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { rectOf } from "./native.js"; import { Ic } from "../parts/index.js";
const box = ref(null), place = ref(null), zoomOf = () => +getComputedStyle(box.value.closest(".z")).zoom || 1;
watch(() => S.fromEditor, async (m) => {
  place.value = null; if (!m) return; await nextTick(); if (!box.value) return;
  // above what he clicked, against its right edge. Without it (the command palette) at the top, where VS Code has its own
  const hole = document.querySelector(".code .hole"), z = zoomOf(), w = window.innerWidth;
  if (m.at && hole && m.project === S.projectId) { const h = rectOf(hole); place.value = { right: `${Math.max(8, w - h.x - m.at.x - m.at.w) / z}px`, bottom: `${Math.max(8, window.innerHeight - h.y - m.at.y + 2) / z}px` }; }
  else place.value = { left: "50%", top: "72px", transform: "translateX(-50%)" };
  await nextTick(); (box.value?.querySelector(".on") || box.value?.querySelector("button"))?.focus({ preventScroll: true });
});
const key = (e) => {
  if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); return A.answerEditor(); }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault(); const l = [...box.value.querySelectorAll("button")], i = l.indexOf(document.activeElement); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus();
};
</script>
<template>
  <div v-if="S.fromEditor" class="catch" @pointerdown.self.prevent="A.answerEditor()"><div ref="box" class="menu" role="menu" :aria-label="S.fromEditor.t" :style="place" :class="{ wait: !place }" @keydown="key">
    <div class="cap">{{ S.fromEditor.t }}</div>
    <button v-for="(x, i) in S.fromEditor.items" :key="i" type="button" class="row" :class="{ on: x.on && S.fromEditor.items.filter((y) => y.on).length < 2 }" role="menuitem" @click="A.answerEditor(i)"><span class="grow ell">{{ x.t }}</span><Ic v-if="x.on" class="tk" n="check" /></button></div></div>
</template>
<style scoped>
.catch{position:fixed;inset:0;z-index:46}.menu{position:absolute;min-width:200px;max-width:320px}.menu.wait{visibility:hidden}.tk{color:var(--t2);margin-left:auto}
</style>
