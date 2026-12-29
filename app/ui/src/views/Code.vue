<script setup>
// Code: the editor, and right of it the chat of this project in a column that can be widened or closed. The editor is a native view of
// the frame: the page leaves it a hole and says where it is.
import { computed, nextTick, ref, watch, onMounted, onUnmounted } from "vue"; import { S, project, chat } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js"; import { follow, rectOf, inWin, useFloat } from "../core/native.js";
import { words, tip } from "../core/limits.js"; import * as P from "../core/panes.js"; import Panes from "./chat/Panes.vue"; import Foot from "./chat/Foot.vue"; import Changes from "./changes/Changes.vue";
const hole = ref(null), frame = S.app ? window.kural.frame : null, c = chat, state = computed(() => S.codeState[S.projectId]), did = computed(() => c.value?.did || 0);
// How wide the column is, is his: any width from 270 pixels up to all but the editor's strip of icons. Kept as a share of the page, so it goes with the size
// of the window: one for a single chat, one for several side by side, which are at least as wide as they need (as far as the code keeps 400 pixels by itself; without
// that room they stand below each other), and one for the column that lies over the editor in a small window. Until he pulls it: 360 pixels, or the pixels an older version kept
const LEAST = 270, ICONS = 48, NORMAL = 360, KEY = "kural.chatShare", kept = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, share = ref({}), old = ref(+kept("kural.chatWidth") || NORMAL), drags = ref(false), col = ref(null), all = ref(1200);
try { const v = JSON.parse(kept(KEY)); for (const k of ["one", "many", "over"]) if (v?.[k] > 0 && v[k] <= 1) share.value[k] = v[k]; } catch { /* nothing kept */ }
const most = computed(() => Math.max(LEAST, all.value - ICONS)), free = computed(() => (S.tight ? 0 : all.value - 400 - (S.codeParts[S.projectId]?.side === false ? ICONS : 260))), fits = (w) => Math.round(Math.min(most.value, Math.max(LEAST, w)));      // free: its icons and its side bar are no code
const his = (k) => (share.value[k] ? fits(share.value[k] * all.value) : k === "many" ? 0 : fits(old.value)), one = computed(() => his(S.tight ? "over" : "one")), several = computed(() => (S.tight ? one.value : Math.max(one.value, his("many")))), room = computed(() => Math.max(free.value, several.value));      // what he gave the chats, they may use
const want = computed(() => (S.codeTab === "chat" ? P.needs(A.rowsOf(S.projectId).root) : 0) + 1), need = computed(() => (want.value <= room.value ? want.value : Math.floor((room.value - 1) / P.MIN) * P.MIN + 1)), beside = computed(() => need.value > P.MIN + 1 && want.value > P.MIN + 1);      // + 1: the line at its left
const width = computed(() => (beside.value ? fits(Math.max(need.value, several.value)) : one.value));
function pull(w) {
  w = fits(w); const v = w >= most.value ? 1 : w / all.value; if (S.tight || !beside.value) share.value = { ...share.value, [S.tight ? "over" : "one"]: v }; else share.value = { ...share.value, one: Math.min(v, share.value.one || old.value / all.value), many: v };      // pulled narrower than one chat was: that one, too
  try { localStorage.setItem(KEY, JSON.stringify(share.value)); } catch { /* no store: it lasts until the window closes */ }
}
const normal = () => { share.value = {}; old.value = NORMAL; try { localStorage.removeItem(KEY); localStorage.removeItem("kural.chatWidth"); } catch { /* as above */ } };
let ro; watch(col, (e) => { ro ||= new ResizeObserver(([x]) => { all.value = x.target.offsetWidth; }); ro.disconnect(); if (e) ro.observe(e.parentElement); }); onUnmounted(() => ro?.disconnect());
useFloat(() => drags.value);   // the page lies above the editor while he drags, or the editor would take the pointer
useFloat(() => S.tight && !S.hid);   // in a small window the column lies over the editor: a click beside it puts it away
function drag(e) {
  if (e.button) return; const g = e.currentTarget, el = g.parentElement, box = inWin(el), z = box.width / el.offsetWidth || 1, off = e.clientX - box.left; g.setPointerCapture(e.pointerId); g.blur();      // the keyboard has nothing to do with it: no line that shows where it is
  const move = (x) => { drags.value = true; pull((box.right - x.clientX + off) / z); }, end = () => { drags.value = false; g.removeEventListener("pointermove", move); g.removeEventListener("lostpointercapture", end); }; g.addEventListener("pointermove", move); g.addEventListener("lostpointercapture", end);
}
/** Something of the editor was asked for (an item in the bar at the foot, a file, a box, a view): it gets the room to show it. */
const used = () => { if (S.tight) S.hid = true; else if (all.value - width.value < 480) pull(all.value - 480); };
watch(() => S.codeRoom, async (r) => { if (!r || Date.now() - r.at > 2000 || r.project !== S.projectId) return; await nextTick(); if (S.hid || drags.value || (r.part && S.tight)) return; if (col.value) all.value = col.value.parentElement.offsetWidth; used(); }, { immediate: true });
watch(() => [S.hid, words.value, tip.value], ([on, words, tip]) => on && frame?.call("code.foot", { words, tip }), { immediate: true });      // without the chat the bar is the editor's alone, and has the limits in it
let stop = null, rect = null, shown = false;
// None of its folders is there, or their drive doesn't answer: VS Code would wait for it, for minutes. An editor that is open stays, his text is in it
const away = computed(() => A.foldersAway(project.value, state.value)), looks = ref(false);
const again = async () => { looks.value = true; const r = await A.act("project.look", { id: S.projectId }); looks.value = false; if (r.ok && !r.there) A.toast("It still isn’t there."); };
watch(away, (v) => { if (!v) nextTick(show); });
const show = () => { if (!frame || !hole.value || project.value.none || away.value) return; rect = rectOf(hole.value); if (!rect.w || !rect.h) return; shown = true; const id = S.projectId; Promise.resolve(frame.call("code.show", { project: id, file: project.value.workspace, rect, trust: trust.value })).then((r) => { if (r?.ms >= 0) S.codeState[id] = "ready"; /* it was open already: a page that loaded again doesn't know that */ }, () => {}); };
// the folders VS Code may run things in; the others open in its Restricted Mode
const trust = computed(() => project.value.repos?.filter((r) => r.trust === "yes").map((r) => r.dir) || []);
watch(() => trust.value.join("\n"), () => shown && show());
onMounted(() => { if (!frame || !hole.value) return; stop = follow(hole.value, (r) => { rect = r; if (!shown) show(); else frame.call("code.place", { rect: r }); }); });
onUnmounted(() => { stop?.(); if (shown) frame.call("code.hide"); });
const hide = () => { S.hid = true; S.gave = false; frame?.call("code.do", { what: "focus" }); };      // the chat box is gone: he writes on in the code
</script>
<template>
  <section class="code" aria-label="Code">
    <p v-if="!frame" class="s2 say">The editor is shown in the Kural app.</p>
    <template v-else><p v-if="away" class="say start"><span class="s2">{{ project.repos.length > 1 ? "These folders aren’t there:" : "This folder isn’t there:" }} {{ project.repos.map((r) => r.dir).join(", ") }}</span><button class="btn" @click="A.findRepo(project.id, project.repos[0].id)">Find it...</button><button class="btn" :disabled="looks" @click="again">Try again</button></p><p v-else-if="state !== 'ready' && state !== 'gone'" class="s2 say start" role="status">Starting the editor</p><p v-else-if="state === 'gone'" class="say start"><span class="s2">The editor stopped.</span><button class="btn" @click="show">Open it again</button></p><div ref="hole" data-native class="hole" :class="{ off: away || state === 'gone' }" role="img" aria-label="Editor" @pointerdown="S.tight && (S.hid = true)" /></template>
  </section>
  <aside v-if="!S.hid && !project.none" ref="col" class="pane col" :class="{ drags, over: S.tight, beside }" :style="{ width: width + 'px' }" aria-label="Chat">
    <div class="grip" role="separator" aria-orientation="vertical" aria-label="Width of the chat" tabindex="0" :aria-valuenow="width" aria-valuemin="270" :aria-valuemax="most" @pointerdown.prevent="drag" @mousedown.prevent @dblclick="normal" @keydown.left.prevent="pull(width + 20)" @keydown.right.prevent="pull(width - 20)" />
    <template v-if="S.codeTab === 'changes' && c"><div class="head"><div class="tabs" role="tablist"><button role="tab" aria-selected="false" @click="S.codeTab = 'chat'">Chat</button><button role="tab" class="on" aria-selected="true">Changes<span v-if="did" class="cnt">{{ did }}</span></button></div><span class="sp" /><button class="ib" title="Close the chat column" aria-label="Close the chat column" @click="hide"><Ic n="close" /></button></div><Changes :chat="c" /></template>
    <Panes v-else side slim :room="Math.max(room, width) - 1"><template #end="{ edge }"><button v-if="edge" class="ib" title="Earlier chats" aria-label="Earlier chats" @click="A.quick({ chats: true })"><Ic n="history" /></button></template>
      <template #last><button class="ib" title="Close the chat column" aria-label="Close the chat column" @click="hide"><Ic n="close" /></button></template></Panes>
    <Foot @used="used" />
  </aside>
</template>
<style scoped>
.col{flex:none;border-left:1px solid var(--line);position:relative}.grip{position:absolute;left:-4px;top:0;bottom:0;width:8px;z-index:6;cursor:col-resize;touch-action:none}.grip::after{content:"";position:absolute;left:3px;top:0;bottom:0;width:1px}.grip:hover::after,.drags .grip::after{background:var(--line2)}.grip:focus{outline:none}.grip:focus-visible::after{left:2px;width:3px;background:var(--accent-focus)}.drags{user-select:none}
.col.over{position:absolute;right:0;top:0;bottom:0;z-index:5;box-shadow:0 16px 48px rgb(0 0 0/.45)}
.code{flex:1;min-width:0;display:flex;flex-direction:column;position:relative;background:var(--work)}.hole{flex:1;min-height:0}.hole.off{pointer-events:none}.say{display:flex;gap:12px;align-items:center;padding:24px}.start{position:absolute;left:0;top:0}.say span{min-width:0;overflow-wrap:anywhere}.say .btn{flex:none}
</style>
