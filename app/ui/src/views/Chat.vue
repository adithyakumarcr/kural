<script setup>
// The Chat form: the list of chats, the open ones as tabs in up to four panes (chat/Panes.vue), and on the right the preview or the changes when there is something to see.
import { computed, ref, watch, nextTick } from "vue"; import { S, project, chat } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js";
import ChatList from "./chat/ChatList.vue"; import Panes from "./chat/Panes.vue"; import Preview from "./chat/Preview.vue"; import Changes from "./changes/Changes.vue"; import { share } from "./chat/share.js"; import { useFloat, inWin } from "../core/native.js"; import Welcome from "./Welcome.vue"; import { pageHere } from "../core/browse.js";
const c = chat, empty = computed(() => !c.value?.items.length), did = computed(() => c.value?.did || 0), apps = computed(() => (S.apps[S.projectId] || []).length > 0);
// a chat that changed a web page offers the preview also where Kural can't find how the app starts: there it is asked for
const web = computed(() => apps.value || !!c.value?.items.some((i) => i.k === "files" && i.f?.some(([f]) => /\.(html|vue|svelte|jsx|tsx|css|scss)$/i.test(f))));
const page = computed(() => (!empty.value && web.value) || !!pageHere()), tabs = computed(() => [["preview", "Preview", page.value || S.right === "preview" || (web.value && !!S.right)], ["changes", "Changes", did.value || S.right === "changes"]].filter((x) => x[2]));
const folded = computed(() => S.narrow || (S.wide && !!S.right));   // the review needs the room, the chat list waits behind the menu button
const close = () => { S.right = null; S.wide = false; }, see = (id) => { A.show(id); nextTick(() => document.querySelector(".rgt .tabs .on")?.focus({ preventScroll: true })); };
// closing gives the focus back to the box; the list gives it back to its button
watch(() => S.right, async (v, was) => { if (v || !was) return; await nextTick(); if (S.page === "chat" && (!document.activeElement || document.activeElement === document.body)) S.focusBox++; }); const burger = ref(null); watch(() => S.list, async (v, was) => { if (v || !was) return; await nextTick(); if (!document.activeElement || document.activeElement === document.body) burger.value?.focus({ preventScroll: true }); });
// the line between the talk and the right side can be moved: 480 pixels to 60 %
const side = ref(null), drags = ref(false); useFloat(() => drags.value);   // or the preview takes the pointer
const size = (v) => { const w = side.value?.parentElement.offsetWidth || 1440; share.value = Math.min(60, Math.max(Math.min(60, 48000 / w), v)); };
function drag(e) { const m = inWin(side.value.parentElement); const go = (x) => { drags.value = true; size(((m.right - x.clientX) / m.width) * 100); }, end = () => { drags.value = false; removeEventListener("pointermove", go); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); }; addEventListener("pointermove", go); addEventListener("pointerup", end); addEventListener("pointercancel", end); }
</script>
<template>
  <ChatList v-if="(!folded || S.list) && !project.none" :class="{ over: folded }" />
  <Welcome v-if="project.none" />
  <section v-else-if="!(S.narrow && S.right)" class="pane grow talk" :class="{ slim: S.wide }"><Panes :slim="S.wide">
      <template #lead="{ bare }"><button v-if="folded" ref="burger" class="ib bg" :class="{ bare }" title="Chats" aria-label="Chats" :aria-expanded="S.list" @click="S.list = !S.list"><Ic n="menu" /></button></template>
      <template #end="{ c: of, empty: none, edge, pane }"><template v-if="!none && !(S.right && pane === A.rowsOf(S.projectId).at)"><button v-if="edge && page && S.right !== 'preview'" class="btn q" @click="see('preview')">Preview</button><button v-if="of.did" class="btn q" @click="A.paneFocus(pane); see('changes')">Changes <span class="cnt">{{ of.did }}</span></button></template></template></Panes></section>
  <section v-else-if="!S.right" class="pane grow" />
  <section v-if="S.right && c" ref="side" class="pane rgt" :class="{ wide: S.wide || S.narrow, drags }" :style="S.wide || S.narrow ? null : { flexBasis: share + '%' }"><div v-if="!S.wide && !S.narrow" class="grip" role="separator" aria-orientation="vertical" aria-label="Width of the right side" tabindex="0" :aria-valuenow="Math.round(share)" aria-valuemin="30" aria-valuemax="60" @pointerdown.prevent="drag" @dblclick="share = 46" @keydown.left.prevent="size(share + 3)" @keydown.right.prevent="size(share - 3)" />
    <div class="head"><button v-if="S.narrow" class="ib" title="Back to the chat" aria-label="Back to the chat" @click="close"><Ic n="left" /></button><div class="tabs" role="tablist"><button v-for="[id, t] in tabs" :key="id" role="tab" :aria-selected="S.right === id" :class="{ on: S.right === id }" @click="S.right = id; S.wide = false">{{ t }}<span v-if="id === 'changes' && did" class="cnt">{{ did }}</span></button></div><span id="right-head" class="grow flex end" /><button v-if="!S.narrow" class="ib" title="Close" aria-label="Close" @click="close"><Ic n="close" /></button></div>
    <Preview v-if="S.right === 'preview'" head /><Changes v-else :chat="c" />
  </section>
</template>
<style scoped>
.over{position:absolute;left:0;top:0;bottom:0;z-index:15;box-shadow:16px 0 48px rgb(0 0 0/.3)}
.talk{min-width:300px}.narrow .talk{min-width:0}.talk.slim{flex:0 0 380px}.rgt{flex:0 1 46%;border-left:1px solid var(--line)}.rgt{position:relative}.rgt.wide,.narrow .rgt{flex:1}.grip{position:absolute;left:-4px;top:0;bottom:0;width:8px;z-index:6;cursor:col-resize;touch-action:none}.grip::after{content:"";position:absolute;left:3px;top:0;bottom:0;width:1px}.grip:hover::after,.drags .grip::after{background:var(--line2)}.drags{user-select:none}.bg{margin:0 4px 0 8px}.bg.bare{position:absolute;left:0;top:6px;z-index:2}.rgt .head{padding-left:16px}.end{justify-content:flex-end}
</style>
