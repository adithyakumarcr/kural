<script setup>
// The window. Panes touch each other: title bar on top, one page below. Settings and Manage project float over the page he is on.
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from "vue";
import { BOARD } from "../../protocol/messages.mjs"; import { S, front, floats, project, asked } from "./core/store.js";
import { press, esc } from "./core/keys.js"; import { intoBox, slips, strays } from "./core/asks.js";
import { nativeShown, floating, pressed, intoNative } from "./core/native.js";
import FromEditor from "./core/FromEditor.vue"; import Bell from "./core/Bell.vue"; import WinButtons from "./core/WinButtons.vue"; import Tip from "./core/Tip.vue";
import TitleBar from "./core/TitleBar.vue"; import QuickBox from "./core/QuickBox.vue"; import Toast from "./core/Toast.vue";
import Chat from "./views/Chat.vue"; import Code from "./views/Code.vue"; import Board from "./views/Board.vue"; import Project from "./views/Project.vue"; import Settings from "./views/Settings.vue"; import Dialogs from "./views/Dialogs.vue"; import Asked from "./views/Asked.vue"; import Welcome from "./views/Welcome.vue";
const pages = { welcome: Welcome, chat: Chat, code: Code, ...(BOARD ? { board: Board } : {}) }, win = ref(null), fit = ref(1); let ro;
const zz = computed(() => fit.value * (S.look.size / 13));
// the whole window's zoom: how small the window is, is asked in the window's own pixels, or the shrinking would take the zoom back
const big = computed(() => 1.2 ** (S.look.zoom || 0));
const measure = () => { const w = win.value?.clientWidth || 1200, own = w * big.value; fit.value = own < 560 ? own / 620 : Math.min(1, Math.max(0.9, own / 900)); S.narrow = w / zz.value < 1040; S.tight = w / zz.value < 760; };
const out = (e) => { if (S.menu && !e.target.closest(".menu,[aria-expanded]")) S.menu = null; if (S.list && !e.target.closest(".side,[aria-expanded]")) S.list = false; };
// the page is see-through only where a native view stands under it (Code, the preview)
watchEffect(() => document.documentElement.classList.toggle("see", S.app && nativeShown()));
const files = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); };   // a file dropped beside the box must not replace the page
// what had the keyboard is gone (a button that left or went grey): it goes into the chat box, not on nothing
const lost = ({ target: el }) => setTimeout(() => { if (document.activeElement === document.body && !(S.menu || S.dialog || asked.value || S.quick || floats(S.page)) && !(el.isConnected && !el.disabled && el.getClientRects().length)) S.focusBox++; });
const ON = [["keydown", press, true], ["keydown", esc], ["dragover", files], ["drop", files], ["focusout", lost]];
onMounted(() => { ro = new ResizeObserver(measure); ro.observe(win.value); measure(); ON.forEach((x) => addEventListener(...x)); });
onUnmounted(() => { ro.disconnect(); ON.forEach((x) => removeEventListener(...x)); });
watch(() => [S.look.size, S.look.zoom], measure);
watch([zz, () => S.ready], ([z, on]) => { if (on && S.os === "mac") window.kural?.frame?.call("win.zoom", { level: S.look.zoom || 0, bar: 40 * z }); }, { immediate: true });      // its three buttons stand in the middle of the bar
watch(() => project.value.none ? "" : project.value.name, (n) => { document.title = n ? `${n} - Kural 2` : "Kural 2"; }, { immediate: true });      // the window's title, where the system lists its windows
watch(() => S.tight, (on) => { if (on) { if (!S.hid) { S.gave = true; S.hid = true; } } else if (S.gave) { S.gave = false; S.hid = false; } });
// a menu, a box or a floating window closes: if that left the keyboard on nothing, or on the button it came from, it goes into the chat box (asks.js)
const over = () => !!(S.menu || S.dialog || asked.value || S.quick || floats(S.page)); let from = null;
const before = (e) => { pressed(e, over()); if (e.type !== "focus" && !over()) from = e.type === "pointerdown" && document.activeElement?.matches("[data-box] textarea") ? e.target.closest?.("button, .cr") : null;
  if (e.type === "keydown" && !over() && !S.menu && !(S.list && S.narrow) && (front.value === "chat" || front.value === "code") && strays(e, document.activeElement, front.value === "code" ? S.codeState[S.projectId] === "ready" : !!S.right)) S.focusBox++; }; for (const [n, all] of [["pointerdown", true], ["keydown", true], ["focus"]]) { onMounted(() => addEventListener(n, before, all)); onUnmounted(() => removeEventListener(n, before, all)); }
watch(over, (open, was) => { if (was && !open) setTimeout(() => { if (!over() && !intoNative() && intoBox(document.activeElement, from)) S.focusBox++; }); });
// the keyboard is in the editor, the preview or another program: the chat box doesn't look as if it had it (a box that is given it meanwhile, for when he comes back, would)
const there = () => document.documentElement.classList.toggle("elsewhere", !document.hasFocus()); for (const n of ["focus", "blur"]) { onMounted(() => { addEventListener(n, there); there(); }); onUnmounted(() => removeEventListener(n, there)); }
// The middle button closes tabs. On Linux it would also paste the marked text into the chat box, wherever on the page he pressed it.
const slipped = slips(), once = (e) => { if (slipped(e)) { e.preventDefault(); e.stopPropagation(); } }; onMounted(() => addEventListener("click", once, true)); onUnmounted(() => removeEventListener("click", once, true));
const mid = (e) => { if (e.button === 1 && !e.target.closest?.("input, textarea, [contenteditable]")) e.preventDefault(); }; onMounted(() => addEventListener("mouseup", mid, true)); onUnmounted(() => removeEventListener("mouseup", mid, true));
</script>
<template>
  <div ref="win" class="win" :class="S.os" :style="{ '--zz': zz, '--big': big }" @pointerdown="out"><div class="z" :style="{ zoom: zz }">
      <TitleBar :inert="floats(S.page)" />
      <main class="main" :inert="!!S.dialog || !!asked || floats(S.page)"><component :is="pages[front]" v-if="S.ready" :key="front === 'code' ? 'code' + S.projectId : front" /><p v-else class="s2 boot" role="status">{{ S.host || "Kural is starting" }}</p></main>
      <Settings v-if="S.page === 'settings'" /><Project v-else-if="S.page === 'project'" /><QuickBox /><Dialogs /><Asked /><FromEditor /><Bell /><Toast />
      <div v-if="front === 'code' && S.dim[S.projectId] && !floating()" class="shade" :class="S.dim[S.projectId]" /><div v-if="S.app && S.os !== 'mac'" class="wbs" :class="'os-' + S.os"><WinButtons /></div>
    </div><Tip /></div>
</template>
<style>
.win{position:relative;height:100%;width:100%;overflow:clip;background:var(--work)}
.boot{margin:auto;padding:24px;animation:boot .1s .4s both}@keyframes boot{from{opacity:0}}
.z{position:absolute;inset:0;display:flex;flex-direction:column}.shade{position:absolute;inset:0;z-index:39;background:rgb(0 0 0/.28);pointer-events:none}.shade.box{background:rgb(0 0 0/.4)}
.wbs{position:absolute;top:0;left:0;right:0;height:40px;padding:0 8px;display:flex;justify-content:flex-end;z-index:60;pointer-events:none;container:tb/inline-size}.wbs.os-win{padding-right:0}.main{flex:1;display:flex;min-height:0;min-width:0;position:relative;overflow:clip}
</style>
