<script setup>
// The projects on top, like the tabs of a browser: every open one has a tab, in his order. A tab says what works
// (a leaning slash) and one number, the most urgent. The arrow opens the list of all projects.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"; import { S, front, signs, chatsOf, stateOf, tabbed, hint, tells, wordOf, kept, busy, MOST, mod, alt } from "./store.js"; import * as A from "./actions.js"; import { inWin } from "./native.js"; import * as C from "../colors.js"; import { Ic } from "../parts/index.js"; import Signs from "../kit/Signs.vue"; import ProjectChats from "./ProjectChats.vue";
const q = ref(""), root = ref(null), arrow = ref(null), room = ref(9), drag = ref(""), at = ref(0), order = ref(null);
// a project's own colour (tint 1-8, 0: none)
const tints = computed(() => (S.look.mode, C.projectLines(A.theme()))), tint = (p) => tints.value[(p.tint || 0) - 1] || "";
const all = computed(() => S.projects), ids = computed(() => order.value || tabbed.value.map((p) => p.id));
const listed = computed(() => all.value.filter(kept)), found = computed(() => listed.value.filter((p) => p.name.toLowerCase().includes(q.value.toLowerCase())));
// the list: the project he is in and what one does with it, the other open ones, then the closed ones under their own heading
const me = computed(() => (q.value ? null : all.value.find((p) => p.id === S.projectId && !p.closed)));
const list = computed(() => found.value.filter((p) => !p.closed && p !== me.value)), shut = computed(() => found.value.filter((p) => p.closed));
// what fits. The project he is in is always there, the rest is in the arrow's list
const tabs = computed(() => { const l = ids.value.map((id) => all.value.find((p) => p.id === id)).filter(Boolean), me = l.find((p) => p.id === S.projectId); let v = l.slice(0, room.value); if (me && !v.includes(me)) v = [...v.slice(0, room.value - 1), me]; return v; });
const rest = computed(() => { const l = listed.value.filter((p) => !tabs.value.includes(p)).map((p) => signs(p.id)); return l.some((s) => s.ask) ? "ask" : l.some((s) => s.bad) ? "bad" : l.some((s) => s.done) ? "ok" : l.some((s) => s.run) ? "run" : ""; });
const REST = { ask: "Another project needs you", bad: "A chat in another project stopped", ok: "A chat in another project is finished", run: "A chat works in another project" };
const words = (p) => { const s = signs(p.id); return [s.ask && `${s.ask} ${s.ask > 1 ? "need" : "needs"} you`, s.bad && `${s.bad} stopped`, s.done && `${s.done} finished`, s.run && `${s.run} working`].filter(Boolean).join(", "); };
// a tab says on hover which chats these are; the list has a row for each of them, that leads there
const tale = (p) => { const l = tells(p.id), n = signs(p.id).ask - l.filter((x) => x.k === "ask").length; return ["", ...l.slice(0, MOST).map((x) => `${x.c.title}: ${wordOf(x)}`), l.length > MOST && `${l.length - MOST} more`, n > 0 && "Code asks you something"].filter((x) => x !== false).join("\n"); };
const unsaid = (p) => tells(p.id).length > MOST || signs(p.id).ask > tells(p.id).filter((x) => x.k === "ask").length;      // the numbers only when the rows don't say it all: more chats, or a question of Code
const signOf = (c) => stateOf(c).replace("run", "");
// what is new since he was there last opens at once, the most urgent first: the number leads to its reason
const signed = (pid) => chatsOf(pid).filter(signOf).map((c) => c.id + signOf(c)), known = {};
watch(() => S.projectId, (n, o) => { if (o) known[o] = signed(o); }, { flush: "sync" });
function open(p) {
  const here = p.id === S.projectId, old = (!here && known[p.id]) || [], l = chatsOf(p.id).filter((c) => signOf(c) && !old.includes(c.id + signOf(c))), c = l.find((x) => signOf(x) === "ask") || (here && l.find((x) => x.id === S.chatId)) || ["bad", "done"].map((k) => l.find((x) => signOf(x) === k)).find(Boolean);
  S.menu = null;
  if (c) A.bring(c.id); else if (!here) A.openProject(p.id); else if (!/chat|code/.test(front.value)) A.go(p.lastPage || "chat");
}
/** Where a list `wide` pixels wide begins: under its button, or in a small window as far left as it must to lie all inside. */
const place = (x, wide) => { const z = root.value?.closest(".z"), a = z?.getBoundingClientRect(), k = a?.width / z?.offsetWidth || 1; return a?.width ? Math.min(x, z.offsetWidth - wide - 6 - (root.value.getBoundingClientRect().left - a.left) / k) : x; };
const menu = () => { S.menu = S.menu === "project" ? null : "project"; };
const more = async (p, e) => { at.value = place(e.currentTarget.parentElement.offsetLeft, 232); S.menu = "tab" + p.id; await nextTick(); root.value?.querySelector(".sml .row")?.focus({ preventScroll: true }); };
const manage = async (p) => { S.menu = null; if (p.id !== S.projectId) await A.openProject(p.id); A.go("project"); };
// its name, in place: Enter or a click elsewhere keeps it, Esc leaves it. Nothing in the field: the old one stays
const names = ref(""), rename = async (p) => { S.menu = null; names.value = p.id; await nextTick(); root.value?.querySelector(".ren input")?.select(); };
const named = (p, e) => { if (names.value !== p.id) return; names.value = ""; const v = e.target.value.trim(); if (v && v !== p.name) A.setProject(p.id, { name: v }); };
// the list: the project he is in has the focus, arrows move, Enter in the field takes the first one
const box = ref(null); watch(() => S.menu === "project", async (o) => { if (!o) return; q.value = ""; at.value = place(arrow.value?.offsetLeft || 0, 260); await nextTick(); (box.value?.querySelector("input") || box.value?.querySelector(".on .n") || box.value?.querySelector("button"))?.focus({ preventScroll: true }); });
function keys(e) { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.querySelectorAll("input,.n,button.row,.dt")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); }
// a tab can be dragged to another place
function over(p, e) { const l = [...ids.value], a = l.indexOf(drag.value), b = l.indexOf(p.id), r = inWin(e.currentTarget), mid = r.left + r.width / 2; if (a >= 0 && b >= 0 && (a < b ? e.clientX > mid : a > b && e.clientX < mid)) { l.splice(b, 0, ...l.splice(a, 1)); order.value = l; } }
async function dropped() { drag.value = ""; const l = order.value; if (l && l.join() !== tabbed.value.map((p) => p.id).join()) await A.setTabs(l); order.value = null; }
// a folder from the file manager, dropped on a tab: into that project
const files = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
// tabs get narrower first, down to LEAST; when that doesn't fit beside a centred switch, the switch gives way (tight)
const emit = defineEmits(["tight"]), LEAST = 104; let ro;
const measure = () => { const bar = root.value?.closest(".tb"), half = ((bar?.clientWidth || 999) - (bar?.querySelector(".seg")?.offsetWidth || 200)) / 2 - 40; room.value = Math.max(1, Math.floor(((root.value?.clientWidth || 999) - 32) / LEAST)); emit("tight", tabbed.value.length * (LEAST + 8) + 32 > half); };
watch(() => tabbed.value.length, measure); onMounted(() => { ro = new ResizeObserver(measure); ro.observe(root.value); ro.observe(root.value.closest(".tb")); measure(); }); onUnmounted(() => ro.disconnect());
</script>
<template>
  <span ref="root" class="pm"><nav class="tl" aria-label="Projects">
      <span v-for="p in tabs" :key="p.id" class="ptw" data-folders :class="{ on: p.id === S.projectId && front !== 'welcome', tinted: tint(p) }" :style="tint(p) ? { '--tint': tint(p) } : null" @dragover="files($event) ? $event.preventDefault() : drag && ($event.preventDefault(), over(p, $event))" @drop="A.dropFolders($event, p.id)"><span v-if="names === p.id" class="ptab ren" :class="{ on: p.id === S.projectId && front !== 'welcome' }"><input :value="p.name" aria-label="Name of the project" maxlength="80" spellcheck="false" @blur="named(p, $event)" @keydown.enter.stop.prevent="$event.target.blur()" @keydown.esc.stop.prevent="names = ''" @pointerdown.stop /></span><button v-else class="ptab" :class="{ on: p.id === S.projectId && front !== 'welcome' }" :title="p.name + (hint(p) ? ' (' + hint(p) + ')' : '') + tale(p)" :aria-current="p.id === S.projectId ? 'true' : undefined" :draggable="tabs.length > 1" @click.stop="open(p)" @dblclick.stop="rename(p)" @keydown.f2.stop.prevent="rename(p)" @mousedown.middle.prevent @auxclick="$event.button === 1 && A.closeProject(p.id)" @contextmenu.prevent="more(p, $event)" @dragstart="drag = p.id; $event.dataTransfer.setData('text/kural-project', p.id)" @dragend="dropped"><i v-if="signs(p.id).run" class="slash run" /><b class="ell">{{ p.name }}<small v-if="hint(p)" class="hn">{{ hint(p) }}</small></b><Signs one :s="signs(p.id)" /></button><button class="x" :title="'Close ' + p.name" :aria-label="'Close ' + p.name" @click.stop="A.closeProject(p.id)"><Ic n="close" :s="12" /></button></span>
      <button v-if="!S.projects.length && S.ready" class="ptab" title="Open a folder" @click="A.openFolder()"><b>No project</b></button>
      <button v-else-if="!tabs.length && S.ready" class="ptab" @click.stop="menu"><b>No project open</b></button></nav>
    <button v-if="S.projects.length" ref="arrow" class="ib sm" :title="`Projects (${mod}${alt}P)`" aria-label="Projects" aria-haspopup="menu" :aria-expanded="S.menu === 'project'" @click.stop="menu"><Ic n="chevron" :s="12" /><i v-if="rest" class="wd" :class="rest" :title="REST[rest]" /></button>
    <div v-if="S.menu === 'project'" ref="box" class="menu" role="menu" :style="{ left: at + 'px' }" @keydown="keys"><input v-if="listed.length > 8" v-model="q" class="field f" placeholder="Find a project" aria-label="Find a project" @keydown.enter.prevent="(list[0] || shut[0]) && open(list[0] || shut[0])" />
      <template v-if="me"><div class="row act on"><button class="n grow ell" role="menuitem" aria-current="true" :title="words(me) || undefined" @click="open(me)">{{ me.name }}<small v-if="hint(me)" class="hn">{{ hint(me) }}</small></button><span class="end"><i v-if="signs(me.id).run" class="slash run" /><Signs :s="signs(me.id)" /></span></div>
        <button class="row" role="menuitem" @click="manage(me)"><span class="grow">Manage project...</span></button><button class="row" role="menuitem" @click="A.addFolders()"><span class="grow">Add folder to project...</span></button><button class="row" role="menuitem" @click="A.closeProject()"><span class="grow">Close project</span></button><hr /></template>
      <div v-if="list.length" class="l scroll"><template v-for="p in list" :key="p.id"><div class="row act"><button class="n grow ell" role="menuitem" :title="words(p) || undefined" @click="open(p)">{{ p.name }}<small v-if="hint(p)" class="hn">{{ hint(p) }}</small></button><span class="end"><Signs v-if="unsaid(p)" :s="signs(p.id)" /></span></div><ProjectChats :p="p" @more="open(p)" /></template></div>
      <hr v-if="list.length" /><button class="row" role="menuitem" @click="A.openFolder()"><span class="grow">New project...</span></button>
      <template v-if="shut.length"><hr /><div class="cap">Closed</div><div class="l scroll"><template v-for="p in shut" :key="p.id"><div class="row act"><button class="n grow ell" role="menuitem" title="Open again" @click="open(p)">{{ p.name }}<small v-if="hint(p)" class="hn">{{ hint(p) }}</small></button><span class="end"><Signs v-if="unsaid(p)" :s="signs(p.id)" /><button v-if="!busy(p)" class="ib sm hid" title="Take off the list" :aria-label="'Take ' + p.name + ' off the list'" @click.stop="A.setProject(p.id, { off: true })"><Ic n="close" :s="12" /></button></span></div><ProjectChats :p="p" @more="open(p)" /></template></div></template></div>
    <template v-for="p in tabs" :key="p.id"><div v-if="S.menu === 'tab' + p.id" class="menu sml" role="menu" :style="{ left: at + 'px' }" @keydown="keys">
      <button class="row" role="menuitem" @click="rename(p)"><span class="grow">Rename</span></button><button class="row" role="menuitem" @click="manage(p)"><span class="grow">Manage project...</span></button><button class="row" role="menuitem" @click="A.addFolders(p.id)"><span class="grow">Add folder to project...</span></button>
      <div class="dts" role="group" aria-label="Colour of the project"><button class="dt" :class="{ on: !p.tint }" role="menuitemradio" :aria-checked="!p.tint" title="No colour" aria-label="No colour" @click="A.setProject(p.id, { tint: 0 })"><i class="none" /></button><button v-for="(c, i) in tints" :key="i" class="dt" :class="{ on: p.tint === i + 1 }" role="menuitemradio" :aria-checked="p.tint === i + 1" :title="'Colour ' + (i + 1)" :aria-label="'Colour ' + (i + 1)" @click="A.setProject(p.id, { tint: i + 1 })"><i :style="{ background: c }" /></button></div>
      <hr /><button class="row" role="menuitem" @click="A.closeProject(p.id)"><span class="grow">Close</span></button></div></template></span>
</template>
<style scoped>
.pm{position:relative;display:flex;align-items:center;align-self:stretch;flex:1;min-width:0}.tl{display:flex;align-self:stretch;align-items:flex-end;min-width:0}
.ptab{position:relative;display:flex;align-items:center;gap:6px;width:100%;height:34px;padding:0 10px 6px 12px;min-width:0;border-radius:8px 8px 0 0;color:var(--t2);transition:background .1s,color .1s}.ptab b{font-weight:500;flex:1;text-align:left;min-width:0}.ptab .slash{margin:0 2px}
.ptab:hover{color:var(--t1)}.ptab.on{background:var(--work);color:var(--t1);box-shadow:0 -1px var(--line),-1px 0 var(--line),1px 0 var(--line)}
.ren{padding:0 8px 6px 6px}.ptw .ren.ptab{padding-right:8px}.ren input{width:100%;min-width:0;height:22px;padding:0 5px;border-radius:4px;border:1px solid var(--accent-focus);background:var(--fill);color:var(--t1);font:inherit;font-weight:500;outline:none}.ptw:has(.ren) .x{display:none}
/* all as wide as each other, and narrower when there are many */
.ptw{position:relative;display:flex;align-items:flex-end;width:168px;min-width:0}.ptw.on .ptab,.ptw:hover .ptab,.ptw:has(.bdg) .ptab{padding-right:26px}/* a number keeps clear of the cross that comes with the mouse: a click meant for it must not close the project */
.pm small.hn{display:inline;margin:0 0 0 6px;font-weight:400;font-size:12px;color:var(--t3)}
.x{position:absolute;right:5px;top:50%;margin-top:-12px;width:18px;height:18px;display:grid;place-items:center;border-radius:4px;color:var(--t3);opacity:0}.ptw:hover .x,.ptw.on .x,.x:focus-visible{opacity:1}.x:hover{background:var(--hov);color:var(--t1)}
.ptw.tinted::before{content:"";position:absolute;left:8px;right:8px;bottom:1px;height:2px;border-radius:1px;background:var(--tint);z-index:1;pointer-events:none}
.ptw:not(.on):not(:has(+.on)):not(:last-child)::after{content:"";position:absolute;right:0;top:10px;height:14px;width:1px;background:var(--line2)}
.sm{width:24px;height:24px;margin-left:4px;position:relative}.wd{position:absolute;right:1px;top:2px;width:6px;height:6px;border-radius:50%;background:var(--mark)}.wd.ok{background:var(--good)}.wd.bad{background:var(--bad)}.wd.run{background:var(--t3)}
.menu{top:36px;width:260px}.sml{width:232px}.dts{display:flex;justify-content:space-between;padding:4px 6px}.dt{width:22px;height:22px;display:grid;place-items:center;border-radius:50%}.dt i{width:12px;height:12px;border-radius:50%;display:block}.dt .none{border:1px solid var(--t3)}.dt.on{box-shadow:inset 0 0 0 1px var(--t1)}.dt:hover{background:var(--hov)}.l{max-height:300px}.f{width:100%;margin-bottom:4px}
.row.act{position:relative;padding-right:4px}.n{text-align:left;align-self:stretch}.n::after{content:"";position:absolute;inset:0;border-radius:6px}.n:focus-visible{outline:none}.n:focus-visible::after{outline:2px solid var(--accent-focus);outline-offset:-2px}.end{position:relative;z-index:1;pointer-events:none}.end .ib{pointer-events:auto;margin:0;width:20px;height:20px}
</style>
