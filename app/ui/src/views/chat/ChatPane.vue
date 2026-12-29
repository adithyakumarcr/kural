<script setup>
// One pane: its row of chats, like the tabs of a browser, and under it the chat it shows with a box of its own. Which panes there are
// and what stands in their rows: core/panes.js.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"; import { S, project, stateOf, faceOf, mod } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { MAX, panes } from "../../core/panes.js"; import { Ic } from "../../parts/index.js"; import { MENUS } from "../../kit/menus.js";
import ChatMenu from "./ChatMenu.vue"; import Rename from "./Rename.vue"; import Stream from "./Stream.vue"; import Composer from "../../core/Composer.vue"; import { called, colorOf, doesOf, rows as roles, chatAs } from "../../core/roles.js"; import Menu from "../../kit/Menu.vue";
const p = defineProps({ pane: Object, act: Boolean /* the one he is in */, many: Boolean, side: Boolean /* beside the code */, slim: Boolean, low: Boolean /* no height for the big question */, fold: Boolean /* only its row of tabs */, lifted: String /* the chat he drags */ }), emit = defineEmits(["grab"]);
// lead: the chat of the tab. c: what stands under it, the chat itself or one of its agents
const lead = computed(() => (p.pane.on ? S.open[p.pane.on] : S.spares[S.projectId]) || null), c = computed(() => S.open[faceOf(p.pane.on)] || lead.value), inner = computed(() => !!lead.value && c.value !== lead.value), empty = computed(() => !inner.value && !c.value?.items.length && !S.going[c.value?.id]), list = computed(() => p.pane.tabs.map((id) => S.chats[id]).filter(Boolean));
// a lone empty chat has nothing to choose from: no row above "What do you want to build?"
const bare = computed(() => !p.side && !p.many && list.value.length < 2 && empty.value);
const SIGN = { run: ["run", "Working"], ask: ["ask", "Needs you"], bad: ["bad", "Stopped by itself"], done: ["new", "Finished, not opened yet"] }, sign = (x) => SIGN[stateOf(x)];
const naming = ref(""), named = (id, v) => { if (v) A.rename(id, v); naming.value = ""; S.focusBox++; };
watch(() => S.nameTab, () => { if (p.act && p.pane.on) naming.value = p.pane.on; });
const show = (id) => { A.openChat(id, S.page); S.focusBox++; }, add = async () => { A.paneFocus(p.pane.id); await A.newChat(); S.focusBox++; };

// ---------- the menu of a tab, at the tab
const bar = ref(null), menu = computed(() => "tab " + p.pane.id), of = ref(null), x = ref(0);
const open = (t, el) => { const b = bar.value.parentElement, q = b.getBoundingClientRect(), z = q.width / b.offsetWidth || 1; of.value = t; x.value = Math.max(0, (el.getBoundingClientRect().left - q.left) / z); nextTick(() => (S.menu = menu.value)); };
const sides = (id) => { const off = panes(A.rowsOf(S.projectId)).length >= MAX; return [{ t: "Split right", off, run: () => A.splitTab("right", id) }, { t: "Split down", off, run: () => A.splitTab("down", id) }, ...(p.many ? [{ t: "Move to the other side", run: () => A.moveTab(id) }] : [])]; };
const mine = () => ({ title: "Chat", root: p.act ? bar.value : null, items: lead.value?.id ? sides(lead.value.id) : [] }); MENUS.add(mine); onUnmounted(() => MENUS.delete(mine));      // for voice: the menu is made only once he opened it
const first = computed(() => { const id = of.value?.id; if (!id) return []; const lone = list.value.length < 2;
  return [...sides(id), "-", { t: "Close", end: S.os === "mac" ? "⌘W" : "Ctrl W", run: () => A.closeTab(id) }, ...(lone ? [] : [{ t: "Close others", run: () => A.closeOtherTabs(id) }]), "-"]; });
const key = (e, t) => {
  if (e.key === "F2") { e.preventDefault(); naming.value = t.id; } else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); open(t, e.currentTarget); }
  else { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...bar.value.querySelectorAll(".n")]; l[(l.indexOf(e.currentTarget) + d + l.length) % l.length]?.focus(); }
};

// ---------- the row: it shrinks, then it scrolls. The tab he is in is always in sight, clear of the soft ends (20)
const cut = ref(""); let ro;
const edge = () => { const b = bar.value; if (b) cut.value = (b.scrollLeft > 1 ? "l" : "") + (b.scrollLeft < b.scrollWidth - b.clientWidth - 1 ? "r" : ""); };
const inSight = () => nextTick(() => { const b = bar.value, t = b?.querySelector(".ct.on"); if (!t) return; const l = t.offsetLeft - 20, r = t.offsetLeft + t.offsetWidth + 20 - b.clientWidth; if (l < b.scrollLeft) b.scrollLeft = l; else if (r > b.scrollLeft) b.scrollLeft = r; edge(); });
watch(() => [p.pane.on, p.pane.tabs.length].join(), inSight); watch(bar, (b, was) => { if (was) ro?.unobserve(was); if (b) { ro?.observe(b); inSight(); } }); onMounted(() => { ro = new ResizeObserver(inSight); if (bar.value) ro.observe(bar.value); inSight(); }); onUnmounted(() => ro.disconnect());

// ---------- a click into a pane: it is the active one. On empty ground its box gets the keyboard
let came = false; const enter = () => { came = !p.act; A.paneFocus(p.pane.id); };
const clicked = (e) => { if (came && !e.target.closest("button,a,input,textarea,.menu") && !String(getSelection())) S.focusBox++; came = false; };
// the first message of a new chat: the box moves down, the cursor stays in it
watch(empty, async (v, was) => { if (was && !v && p.act) { await nextTick(); S.focusBox++; } });
</script>
<template>
  <section class="cp" :class="{ act, many, side, fold }" :data-pane="pane.id" :aria-label="c?.title || 'Chat'" @pointerdown.capture="enter" @focusin="A.paneFocus(pane.id)" @click="clicked">
    <div v-if="!bare" class="crow"><slot name="lead" />
      <div ref="bar" class="cts" :class="cut" role="tablist" aria-label="Open chats" @scroll.passive="edge" @wheel.passive="bar.scrollLeft += $event.deltaY">
        <div v-for="t in list" :key="t.id" class="ct" :class="{ on: t.id === pane.on, off: t.id === lifted }" :data-chat="t.id" @contextmenu.prevent="open(t, $event.currentTarget)"><Rename v-if="naming === t.id" :value="t.title" label="Name of the chat" @done="(v) => named(t.id, v)" />
          <template v-else><button class="n" role="tab" :aria-selected="t.id === pane.on" :title="called(t) + (t.role && called(t) !== t.role.name ? '\nRole ' + t.role.name : '') + (sign(t) ? ', ' + sign(t)[1].toLowerCase() : '') + (t.branch ? '\nBranch ' + t.branch : '')" @mousedown.prevent @pointerdown="$event.button === 0 && !(S.os === 'mac' && $event.ctrlKey) /* the right click of a Mac */ && (show(t.id), emit('grab', $event, t))" @click="$event.detail || show(t.id)" @auxclick.prevent="$event.button === 1 && A.closeTab(t.id)" @dblclick="naming = t.id" @keydown="key($event, t)"><i v-if="sign(t)" class="slash" :class="sign(t)[0]" /><Ic v-if="t.role" :n="t.role.sign" :s="12" :style="{ color: colorOf(t.role.color) }" /><span class="ell">{{ called(t) }}</span></button>
            <button class="x" :title="'Close ' + t.title" :aria-label="'Close ' + t.title" tabindex="-1" @mousedown.prevent @click.stop="A.closeTab(t.id)"><Ic n="close" :s="12" /></button></template></div></div>
      <button class="ib" :title="`New chat (${mod}T)`" aria-label="New chat" @mousedown.prevent @click="add" @contextmenu.prevent="S.menu = 'as ' + pane.id"><Ic n="add" /></button><Menu :name="'as ' + pane.id" title="New chat as ..." cls="none" :width="320" :items="[{ cap: 'New chat as' }, ...roles(S.projectId, chatAs)]" /><span class="sp" />
      <span v-if="lead?.branch && !empty && !side" class="s3 ell br" :title="'Branch ' + lead.branch">{{ lead.branch }}</span>
      <slot v-if="lead" name="end" :c="lead" :empty="empty" /><ChatMenu v-if="lead?.id" :c="lead" :name="'chat ' + pane.id" title="More" cls="ib" page right @rename="naming = lead.id"><Ic n="more" /></ChatMenu><slot name="last" />
      <span v-if="of" class="ctx" :style="{ left: x + 'px' }"><ChatMenu :c="of" :first="first" :name="menu" title="Chat" cls="none" page @rename="naming = of.id" /></span></div>
    <slot v-else name="bare" />
    <nav v-if="inner && !fold" class="way" aria-label="Agent"><button class="ib" title="Back (Esc)" :aria-label="`Back to ${lead.title}`" @click="A.leaveAgent(lead.id)"><Ic n="left" /></button><button class="ld ell" :title="lead.title" tabindex="-1" @click="A.leaveAgent(lead.id)">{{ lead.title }}</button><span class="s3">/</span><b class="ell">{{ c.title }}</b></nav>
    <template v-if="c"><div v-if="empty && !side && !low" class="hello"><div v-if="c.role" class="who" :class="{ still: S.talk.on && S.talk.cap }"><h1 class="t22"><Ic :n="c.role.sign" :s="22" :style="{ color: colorOf(c.role.color) }" />{{ c.role.name }}</h1><p v-if="doesOf(c)" class="s2">{{ doesOf(c) }}</p></div><h1 v-else class="t22" :class="{ still: S.talk.on && S.talk.cap }">What do you want to build?</h1><Composer place="home" :of="c" /><button v-if="project.repos.length && !many" class="btn q rp" title="Manage project" @click="A.go('project')"><span class="ell">{{ project.repos.map((r) => r.dir ? r.dir.split(/[\\/]/).pop() : r.id).join(", ") }}</span></button></div>
      <template v-else><Stream v-if="!empty" :c="c" :on="act" :slim="slim" :side="side" /><div v-else class="grow" /><div :class="{ col: !side }"><Composer :place="side ? 'side' : 'chat'" :of="c" /></div></template></template>
  </section>
</template>
<style scoped>
.cp{position:absolute;display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--work);container:cp/inline-size}
.fold>*:not(.crow){display:none}.fold .crow{height:100%}.crow{height:var(--head);flex:none;user-select:none;display:flex;align-items:center;gap:2px;padding-right:8px;background:var(--bg);box-shadow:inset 0 -1px var(--line);position:relative}.crow>*{flex:none}.crow>.sp{flex:1}.crow>.ib:first-of-type{margin-left:4px}
.crow>.cts{flex:0 1 auto}.cts{display:flex;align-self:stretch;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;position:relative;--l:0px;--r:0px;mask-image:linear-gradient(90deg,transparent,#000 var(--l),#000 calc(100% - var(--r)),transparent)}.cts.l,.cts.lr{--l:20px}.cts.r,.cts.lr{--r:20px}.cts::-webkit-scrollbar{display:none}
/* the one he sees is of the surface under it, the others stand in the row. In the pane he is in it has the line of VS Code's tabs, in text colour */
.ct{position:relative;width:190px;flex:0 1 auto;min-width:112px;display:flex;align-items:center;border-right:1px solid var(--line);color:var(--t3);transition:color .1s}.ct:hover{color:var(--t1)}.ct.on{background:var(--work);color:var(--t2)}.act .ct.on{color:var(--t1)}.many.act .ct.on::before{content:"";position:absolute;left:0;right:0;top:0;height:1px;background:var(--t1)}.ct.off{opacity:.4}
.n{flex:1;min-width:0;height:100%;padding:0 10px 0 12px;display:flex;align-items:center;gap:6px}.n:focus-visible{outline-offset:-2px}.n .slash{margin:0 2px 0 0}.x{position:absolute;right:5px;top:50%;margin-top:-9px;width:18px;height:18px;display:grid;place-items:center;border-radius:4px;color:var(--t3);opacity:0}.ct:hover .x,.x:focus-visible{opacity:1}.ct:hover .n{padding-right:26px}.x:hover{background:var(--hov);color:var(--t1)}.ct :deep(.rn){margin:0 4px}
.way{flex:none;height:36px;display:flex;align-items:center;gap:8px;padding:0 16px 0 8px;min-width:0;box-shadow:inset 0 -1px var(--line)}.way .ib{margin-right:-4px}.ld{color:var(--t3);flex:0 1 auto;max-width:45%}.ld:hover{color:var(--t1)}.way b{flex:0 1 auto}
.who{text-align:center}.who h1{display:flex;align-items:center;justify-content:center;gap:12px}.who p{margin:4px 0 0}.crow>.mroot :deep(.none){visibility:hidden;position:absolute;width:0;height:0;overflow:hidden}
.ctx{position:absolute;top:calc(100% - 6px);width:0;height:0}.ctx :deep(.none){position:absolute;width:0;height:0;overflow:hidden}
.crow>.br{flex:0 1 auto}.br{font-size:12px;max-width:220px;padding:0 6px;display:none}@container cp (min-width:760px){.br{display:block}}
.col{width:min(100% - 32px,760px);margin:0 auto;flex:none}
.still{visibility:hidden}.hello{flex:1;display:flex;flex-direction:column;align-items:center;gap:24px;padding:0 24px 24px;min-height:0;overflow:auto}.hello::before{content:"";flex:0 0 min(34%,320px);margin-bottom:-24px}.hello>:deep(.box){width:min(100%,760px)}.rp{color:var(--t3);max-width:min(100%,760px);margin-top:-12px}.many .hello{padding:0 16px 16px}.many .t22{text-align:center}
</style>
