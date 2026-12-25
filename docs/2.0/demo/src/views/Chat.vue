<script setup>
// The Chat form: the list of chats, the talk, and on the right the preview or the changes when there is something to see. Owner: chat
import { computed, ref, watch, nextTick } from "vue"; import { S, project, chat, didOf, repoOf } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js";
import ChatList from "./chat/ChatList.vue"; import ChatMenu from "./chat/ChatMenu.vue"; import Stream from "./chat/Stream.vue"; import Rename from "./chat/Rename.vue"; import Composer from "../core/Composer.vue"; import Preview from "./chat/Preview.vue"; import Changes from "./changes/Changes.vue"; import FirstButtons from "./start/FirstButtons.vue";
const c = chat, empty = computed(() => !c.value?.items.length && !c.value?.queue.length), did = computed(() => didOf(c.value).length), naming = ref(false), page = computed(() => !empty.value && !!A.appOf?.(c.value)), tabs = computed(() => [["preview", "Preview", page.value || S.right === "preview"], ["changes", "Changes", did.value || S.right === "changes"]].filter((x) => x[2]));
const parent = computed(() => c.value?.parent && S.chats.find((x) => x.id === c.value.parent)), branch = computed(() => { if (empty.value || project.value.none) return ""; const b = (parent.value || c.value).branch; if (b) return b; const r = [...new Set(didOf(c.value).map(repoOf))]; return [...new Set(r.map((x) => A.branchOf?.(x) || S.branch?.[x] || "main"))].slice(0, 2).join(", "); });
watch(() => S.chatId, () => (naming.value = false)); const named = (v) => { if (v) A.renameChat(c.value.id, v); naming.value = false; };
const folded = computed(() => S.narrow || (S.wide && !!S.right));   // the review needs the room, the chat list waits behind the menu button
const close = () => { if (S.right === "preview") c.value.shut = true; S.right = null; S.wide = false; }, side0 = () => nextTick(() => document.querySelector(".rgt .tabs .on")?.focus({ preventScroll: true })), see = (id) => { if (id === "preview") c.value.shut = false; A.show(id); side0(); };
// closing gives the focus back to the box; the list gives it back to its button
watch(() => S.right, async (v, was) => { if (v || !was) return; await nextTick(); if (S.page === "chat" && (!document.activeElement || document.activeElement === document.body)) S.line.focus = Math.random(); }); const burger = ref(null); watch(() => S.list, async (v, was) => { if (v || !was) return; await nextTick(); if (!document.activeElement || document.activeElement === document.body) burger.value?.focus({ preventScroll: true }); });
// the line between the talk and the right side can be moved: 480 pixels to 60 %
const side = ref(null), drags = ref(false), size = (v) => { const w = side.value?.parentElement.offsetWidth || 1440; share.value = Math.min(60, Math.max(Math.min(60, 48000 / w), v)); };
function drag(e) { const m = side.value.parentElement.getBoundingClientRect(); drags.value = true; const go = (x) => size(((m.right - x.clientX) / m.width) * 100), end = () => { drags.value = false; removeEventListener("pointermove", go); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); }; addEventListener("pointermove", go); addEventListener("pointerup", end); addEventListener("pointercancel", end); }
// the first message of a new chat: the box moves down, the cursor stays in it
watch(empty, async (v, was) => { if (was && !v) { await nextTick(); S.line.focus = Math.random(); } });
</script>
<script>
import { ref as keep } from "vue"; const share = keep(46);   // stays while he looks at other pages
</script>
<template>
  <ChatList v-if="(!folded || S.list) && !project.none" :class="{ over: folded }" />
  <section v-if="!(S.narrow && S.right)" class="pane grow talk" :class="{ slim: S.wide }">
    <div v-if="!empty || (folded && !project.none)" class="head" :class="{ bare: empty }"><button v-if="folded && !project.none" ref="burger" class="ib bg" title="Chats" aria-label="Chats" :aria-expanded="S.list" @click="S.list = !S.list"><Ic n="menu" /></button>
      <template v-if="!empty"><nav v-if="c.parent" class="flex pr" aria-label="Part of"><button class="btn q ell" title="Back to the chat of the job" @click="A.openChat(c.parent)">{{ parent?.title || "The job" }}</button><span class="s3">/</span><b class="ell">{{ c.part || c.title }}</b></nav>
        <Rename v-else-if="naming" :value="c.title" label="Name of the chat" style="width:260px" @done="named" /><ChatMenu v-else :c="c" name="chat" title="Chat" cls="btn q tt" page @rename="naming = true"><b class="ell">{{ c.title }}</b><Ic n="chevron" :s="12" /></ChatMenu>
        <span v-if="branch && !naming" class="s3 ell br" :title="'Branch ' + branch">{{ branch }}</span></template><span class="sp" />
      <template v-if="!S.right && !empty"><button v-if="page" class="btn q" @click="see('preview')">Preview</button><button v-if="did" class="btn q" @click="see('changes')">Changes <span class="cnt">{{ did }}</span></button></template></div>
    <div v-if="empty" class="new"><h1 class="t22">What do you want to build?</h1><p v-if="project.none" class="s2 say">Say what should change. Kural builds it in your repos, you review and commit.</p><Composer place="home" /><FirstButtons v-if="project.none" /><button v-else-if="project.repos.length" class="btn q rp" title="Project page" @click="A.go('project')"><span class="ell">{{ project.repos.map((r) => r.id).join(", ") }}</span></button></div>
    <template v-else><Stream :c="c" :slim="S.wide" /><div class="col"><Composer place="chat" /></div></template>
  </section>
  <section v-if="S.right" ref="side" class="pane rgt" :class="{ wide: S.wide, drags }" :style="S.wide || S.narrow ? null : { flexBasis: share + '%' }"><div v-if="!S.wide && !S.narrow" class="grip" role="separator" aria-orientation="vertical" aria-label="Width of the right side" tabindex="0" :aria-valuenow="Math.round(share)" aria-valuemin="30" aria-valuemax="60" @pointerdown.prevent="drag" @dblclick="share = 46" @keydown.left.prevent="size(share + 3)" @keydown.right.prevent="size(share - 3)" />
    <div class="head"><button v-if="S.narrow" class="ib" title="Back to the chat" aria-label="Back to the chat" @click="close"><Ic n="left" /></button><div class="tabs" role="tablist"><button v-for="[id, t] in tabs" :key="id" role="tab" :aria-selected="S.right === id" :class="{ on: S.right === id }" @click="S.right = id; S.wide = false">{{ t }}<span v-if="id === 'changes' && did" class="cnt">{{ did }}</span></button></div><span id="right-head" class="grow flex end" /><button v-if="!S.narrow" class="ib" title="Close" aria-label="Close" @click="close"><Ic n="close" /></button></div>
    <Preview v-if="S.right === 'preview'" /><Changes v-else :chat="c" />
  </section>
</template>
<style scoped>
.over{position:absolute;left:0;top:0;bottom:0;z-index:15;box-shadow:16px 0 48px rgb(0 0 0/.3)}
.talk.slim{flex:0 0 380px}.rgt{flex:0 0 46%;border-left:1px solid var(--line)}.rgt{position:relative}.rgt.wide,.narrow .rgt{flex:1}.grip{position:absolute;left:-4px;top:0;bottom:0;width:8px;z-index:6;cursor:col-resize;touch-action:none}.grip::after{content:"";position:absolute;left:3px;top:0;bottom:0;width:1px}.grip:hover::after,.drags .grip::after{background:var(--line2)}.drags{user-select:none}/* the title, the text and the box share one left edge */.talk>.head{padding-left:max(8px,calc((100% - 640px)/2 - 8px));position:relative}.bg{position:absolute;left:8px;top:6px}.talk>.head:has(.bg){padding-left:max(40px,calc((100% - 640px)/2 - 8px))}.head :deep(.tt){color:var(--t1);min-width:0;width:100%;justify-content:flex-start}.head :deep(.mroot){flex:0 1 auto;min-width:64px}.head :deep(.tt .ci){flex:none}.rgt .head{padding-left:16px}.end{justify-content:flex-end}.br{font-size:12px;flex:0 3 auto;min-width:32px;max-width:240px}.pr{gap:4px;min-width:0}.pr .btn{flex:0 1 auto;color:var(--t2);padding-right:4px}.pr>span{margin-right:4px}
.bare{box-shadow:none;margin-bottom:-40px;z-index:2}
.col{width:min(100% - 32px,640px);margin:0 auto;flex:none}
.new{flex:1;display:flex;flex-direction:column;align-items:center;gap:24px;padding:0 24px 24px;min-height:0;overflow:auto}.new::before{content:"";flex:0 0 min(34%,320px);margin-bottom:-24px}.new>:deep(.box){width:min(100%,640px)}.rp{color:var(--t3);max-width:min(100%,640px);margin-top:-12px}.say{margin:-16px 0 0;text-align:center}
</style>
