<script setup>
// <Menu name="model" title="Model" :items="[...]" up right> <button slot/> </Menu>   A button that opens a list. Only one menu is open at a time (S.menu = name).
// item: { t, s?, on?, run, i?, c?: the colour of i, end?, off?, danger? } or "-" (a line) or { cap: "Heading" } or { slot: "name" } for your own content
import { onUnmounted, ref, watch, nextTick } from "vue"; import { S } from "../core/store.js"; import { Ic } from "../parts/index.js"; import { MENUS } from "./menus.js"; import { room } from "./room.js";
const p = defineProps({ name: String, items: { type: Array, default: () => [] }, up: Boolean, right: Boolean, width: Number, title: String, cls: { type: String, default: "btn q" } });
const box = ref(null), root = ref(null), flip = ref({ up: p.up, right: p.right });
const list = () => [...(box.value?.querySelectorAll("button:not(:disabled),input") || [])];
/** Longer than the room on its side: it takes the side with more room and scrolls there, or its first rows would lie outside where nobody can reach them. */
function fit(b) {
  const { over, under } = room(root.value), up = b.height > (flip.value.up ? over : under) ? over > under : flip.value.up; flip.value = { ...flip.value, up, max: Math.max(160, up ? over : under) };      // (always said: rows may come once it is open, roles out of a project's files)
}
watch(() => S.menu === p.name, async (o) => { if (!o) return; flip.value = { up: p.up, right: p.right }; await nextTick(); const f = root.value?.closest(".flt"), w = (f || root.value?.closest(".z") /* not .win: that isn't enlarged with the text, and the menu is */)?.getBoundingClientRect(), b = box.value?.getBoundingClientRect(), r = root.value?.getBoundingClientRect(); if (w && b) flip.value = { up: p.up ? b.top > (root.value.closest(".sbox")?.getBoundingClientRect() || w).top /* in a chat: what is above its column is cut off */ : b.bottom > w.bottom && !(f && r.top - w.top < b.height + 60), right: p.right ? b.left > w.left - 40 : b.right > w.right, dx: p.right && b.left < w.left + 4 && b.left > w.left - 40 ? w.left + 4 - b.left : 0 /* a few pixels short: moved in, or the edge of the list would cut it on the other side */ }; if (b && r) fit(b); (box.value?.querySelector(".on") || list()[0])?.focus({ preventScroll: true }); await nextTick(); box.value?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); });
const key = (e) => { const l = list(), i = l.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus(); } else if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); S.menu = null; const b = root.value?.querySelector("button"); if (b?.offsetWidth) b.focus(); /* the menu of a tab has none to see: App.vue brings the keyboard into the chat box */ } };
const mine = () => ({ title: p.title || p.name, items: p.items, root: root.value }); MENUS.add(mine); onUnmounted(() => MENUS.delete(mine));      // for voice
// the keyboard walked out of the list (Tab): it closes, or it would lie over the control he reaches
const left = (e) => { if (S.menu === p.name && e.relatedTarget && !root.value.contains(e.relatedTarget)) S.menu = null; };
const pick = (x) => { if (!x.stay) S.menu = null; x.run?.(); };
</script>
<template>
  <span ref="root" class="mroot" @keydown="S.menu === name && key($event)" @focusout="left"><button type="button" :class="cls" :title="title" :aria-label="title" aria-haspopup="menu" :aria-expanded="S.menu === name" @click.stop="S.menu = S.menu === name ? null : name"><slot /></button>
    <div v-if="S.menu === name" ref="box" class="menu scroll" role="menu" :style="{ width: width ? width + 'px' : null, maxHeight: flip.max ? `min(480px, 70vh, ${flip.max}px)` : null, [flip.up ? 'bottom' : 'top']: 'calc(100% + 4px)', [flip.right ? 'right' : 'left']: flip.dx ? -flip.dx + 'px' : 0 }">
      <template v-for="(x, i) in items" :key="i"><hr v-if="x === '-'" /><div v-else-if="x.cap" class="cap">{{ x.cap }}</div><slot v-else-if="x.slot" :name="x.slot" />
        <button v-else type="button" class="row" :class="{ on: x.on, danger: x.danger }" role="menuitem" :disabled="x.off" @click="pick(x)"><Ic v-if="x.i" :n="x.i" :style="x.c ? { color: x.c } : null" /><span class="grow"><span class="ell">{{ x.t }}</span><small v-if="x.s">{{ x.s }}</small></span><span v-if="x.end !== undefined" class="end" :class="x.endCls">{{ x.end }}</span><Ic v-if="x.on === true" class="tk" n="check" /></button></template><slot name="menu" />
    </div></span>
</template>
<style scoped>
.mroot{position:relative;display:inline-flex;min-width:0}.mroot>button{max-width:100%}.menu{max-height:min(480px,70vh);cursor:default}.danger{color:var(--bad)}.tk{color:var(--t2);margin-left:auto}.row .grow{display:grid}
</style>
