<script setup>
// The window. Panes touch each other: title bar on top, one page below. Everything around the window belongs to the demo.
import { ref, onMounted, onUnmounted, computed, watch } from "vue";
import { S, front } from "./core/store.js";
import DemoBar from "./core/DemoBar.vue"; import Tour from "./core/Tour.vue"; import TitleBar from "./core/TitleBar.vue"; import QuickBox from "./core/QuickBox.vue";
import Old from "./views/Old.vue"; import Chat from "./views/Chat.vue"; import Code from "./views/Code.vue"; import Board from "./views/Board.vue"; import Project from "./views/Project.vue"; import Settings from "./views/Settings.vue"; import Dialogs from "./views/Dialogs.vue"; import Notice from "./views/start/Notice.vue";
const pages = { chat: Chat, code: Code, board: Board, project: Project }, win = ref(null), fit = ref(1); let ro;
const zz = computed(() => fit.value * (S.stage === "app" ? S.look.size / 13 : 1));
const measure = () => { const w = win.value?.clientWidth || 1200; fit.value = w < 560 ? w / 620 : Math.min(1, Math.max(0.9, w / 900)); S.narrow = w / zz.value < 1040; };
onMounted(() => { ro = new ResizeObserver(measure); ro.observe(win.value); measure(); }); onUnmounted(() => ro.disconnect()); watch(() => S.look.size, measure);
const out = (e) => { if (S.menu && !e.target.closest(".menu,[aria-expanded]")) S.menu = null; if (S.list && !e.target.closest(".side,[aria-expanded]")) S.list = false; };
</script>
<template>
  <div class="all" @pointerdown="out"><DemoBar />
    <div class="desk"><div ref="win" class="win" :class="S.os" :style="{ '--zz': zz }"><div :key="S.epoch" class="z" :style="{ zoom: zz }">
        <Old v-if="S.stage !== 'app'" />
        <template v-else><TitleBar :inert="S.page === 'settings'" /><main class="main" :class="{ back: S.page === 'settings' }" :inert="!!S.dialog || S.page === 'settings'"><component :is="pages[front]" :key="front === 'code' ? 'code' + S.projectId : front" /></main><Settings v-if="S.page === 'settings'" /><QuickBox /><Dialogs /></template>
        <div v-if="S.toast" class="toast" :class="{ code: front === 'code' && !S.narrow, left: front === 'code' && S.narrow }" role="status">{{ S.toast.text }}<button v-if="S.toast.undo" class="btn q" @click="S.toast.undo(); S.toast = null">Undo</button></div>
      </div></div><Tour v-if="S.menu === 'tour'" /><Notice /></div></div>
</template>
<style>
.all{height:100%;display:flex;flex-direction:column;--dbar:#23282a;--dtext:#e6e9ea;--dmut:#a6afb1}
.desk{flex:1;min-height:0;display:flex;position:relative;overflow:clip;background:var(--dbar)}
.win{flex:1;min-width:0;margin:0 8px 8px;border-radius:10px;overflow:clip;background:var(--work);position:relative}.win.win:not(.mac):not(.ubuntu){border-radius:8px}
.z{position:absolute;inset:0;display:flex;flex-direction:column}.main{flex:1;display:flex;min-height:0;min-width:0;position:relative;overflow:clip}
.toast{position:absolute;right:16px;bottom:40px;max-width:min(440px,calc(100% - 32px));z-index:50;background:var(--up);border:1px solid var(--line2);border-radius:10px;box-shadow:0 16px 48px rgb(0 0 0/.45);padding:8px 8px 8px 12px;display:flex;gap:12px;align-items:center;min-height:36px}.toast.code{right:404px}.toast.left{right:auto;left:64px}
</style>
