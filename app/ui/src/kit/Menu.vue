<script setup>
// <Menu name="model" title="Model" :items="[...]" up right> <button slot/> </Menu>   A button that opens a list. Only one menu is open at a time (S.menu = name).
// item: { t, s?, on?, run, i?, c?: the colour of i, end?, off?, danger?, key?: a number he can press, tag?: a quiet word behind it, warn?: the same as a warning, sw?: a switch that is on or off,
//   sub?: [items], a second list that opens beside this one (over it where there is no room) } or { say: a sentence } or "-" (a line) or { cap: "Heading" } or { slot: "name" } for your own content
import { computed, onUnmounted, ref, watch, nextTick } from "vue"; import { S } from "../core/store.js"; import { Ic } from "../parts/index.js"; import { MENUS } from "./menus.js"; import { area, room } from "./room.js";
const p = defineProps({ name: String, items: { type: Array, default: () => [] }, up: Boolean, right: Boolean, width: Number, title: String, cls: { type: String, default: "btn q" } });
const box = ref(null), root = ref(null), flip = ref({ up: p.up, right: p.right });
const list = (b = box.value) => [...(b?.querySelectorAll("button:not(:disabled),input") || [])];
// ---------- the second list
const side = ref(null), sub = ref(-1), at = ref(null), hold = [(e) => (box.value = e), (e) => (side.value = e)]; let soon; onUnmounted(() => clearTimeout(soon));
const more = computed(() => p.items[sub.value]?.sub || null), rowOf = (i) => box.value?.querySelector(`[data-i="${i}"]`), G = 4, W = 300;
/** Beside the first list, at the height of its row; where neither side has room it lies in the place of the first one, with a way back. */
async function open(i, keys) {
  clearTimeout(soon); if (sub.value !== i) { const b = box.value.getBoundingClientRect(), a = area(root.value), r = a.right - b.right >= W + G + 8, l = b.left - a.left >= W + G + 8; at.value = { hid: true, over: !r && !l, right: r }; sub.value = i; await nextTick(); place(); await nextTick(); /* what is hidden takes no keyboard */ }
  if (keys) (side.value?.querySelector(".on") || list(side.value)[at.value?.over ? 1 : 0])?.focus({ preventScroll: true });
}
function place() {
  const s = side.value, row = rowOf(sub.value); if (!s || !row) return; if (at.value.over) return void (at.value = { over: true });
  const a = area(root.value), b = box.value.getBoundingClientRect(), q = root.value.getBoundingClientRect(), r = row.getBoundingClientRect(), h = Math.min(s.getBoundingClientRect().height, a.end - a.top - 16), top = Math.max(a.top + 8, Math.min(flip.value.up ? r.bottom + G + 1 - h : r.top - G - 1, a.end - 8 - h));
  at.value = { top: top - q.top + "px", left: (at.value.right ? b.right + G : b.left - G - W) - q.left + "px", max: h + "px" };
}
function shut(keys) { clearTimeout(soon); const r = rowOf(sub.value); sub.value = -1; if (keys) nextTick(() => r?.focus({ preventScroll: true })); }
/** The mouse on a row: its second list comes, the one of another row goes, a moment later so that the way across the corner doesn't close it. */
const hover = (n, i) => { clearTimeout(soon); if (n || at.value?.over) return; const has = !!p.items[i]?.sub; if (has ? sub.value !== i : sub.value >= 0) soon = setTimeout(() => (S.menu !== p.name ? 0 : has ? open(i) : shut()), has ? 120 : 300); };
/** Longer than the room on its side: it takes the side with more room and scrolls there, or its first rows would lie outside where nobody can reach them. */
function fit(b) {
  const { over, under } = room(root.value), up = b.height > (flip.value.up ? over : under) ? over > under : flip.value.up; flip.value = { ...flip.value, up, max: Math.max(160, up ? over : under) };      // (always said: rows may come once it is open, roles out of a project's files)
}
watch(() => S.menu === p.name, async (o) => { clearTimeout(soon); sub.value = -1; if (!o) return; flip.value = { up: p.up, right: p.right }; await nextTick(); const f = root.value?.closest(".flt"), w = (f || root.value?.closest(".z") /* not .win: that isn't enlarged with the text, and the menu is */)?.getBoundingClientRect(), b = box.value?.getBoundingClientRect(), r = root.value?.getBoundingClientRect(); if (w && b) flip.value = { up: p.up ? b.top > (root.value.closest(".sbox")?.getBoundingClientRect() || w).top /* in a chat: what is above its column is cut off */ : b.bottom > w.bottom && !(f && r.top - w.top < b.height + 60), right: p.right ? b.left > w.left - 40 : b.right > w.right, dx: p.right && b.left < w.left + 4 && b.left > w.left - 40 ? w.left + 4 - b.left : 0 /* a few pixels short: moved in, or the edge of the list would cut it on the other side */ }; if (b && r) fit(b); (box.value?.querySelector(".on") || list()[0])?.focus({ preventScroll: true }); await nextTick(); box.value?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); });
const key = (e) => {
  const inSub = side.value?.contains(document.activeElement), l = list(inSub ? side.value : box.value), row = p.items[document.activeElement?.dataset?.i], n = /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.tagName !== "INPUT" ? p.items.find((x) => x?.key === +e.key) : null;
  if (n) { e.preventDefault(); e.stopPropagation(); return pick(n); } if (inSub && (e.key === "Escape" || e.key === "ArrowLeft")) { e.preventDefault(); e.stopPropagation(); return shut(true); } if (!inSub && e.key === "ArrowRight" && row?.sub) { e.preventDefault(); return void open(+document.activeElement.dataset.i, true); }
  const i = l.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus(); } else if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); S.menu = null; const b = root.value?.querySelector("button"); if (b?.offsetWidth) b.focus(); /* the menu of a tab has none to see: App.vue brings the keyboard into the chat box */ } };
const mine = () => ({ title: p.title || p.name, items: p.items.flatMap((x) => (x?.sub ? x.sub.filter((y) => y.run).map((y) => ({ ...y, t: `${x.t}, ${y.t}` })) : [x])), root: root.value }); MENUS.add(mine); onUnmounted(() => MENUS.delete(mine));      // for voice
// the keyboard walked out of the list (Tab): it closes, or it would lie over the control he reaches
const left = (e) => { if (S.menu === p.name && e.relatedTarget && !root.value.contains(e.relatedTarget)) S.menu = null; };
const pick = (x) => { if (!x.stay) S.menu = null; x.run?.(); };
</script>
<template>
  <span ref="root" class="mroot" @keydown="S.menu === name && key($event)" @focusout="left"><button type="button" :class="cls" :title="title" :aria-label="title" aria-haspopup="menu" :aria-expanded="S.menu === name" @click.stop="S.menu = S.menu === name ? null : name"><slot /></button>
    <template v-if="S.menu === name"><div v-for="(l, n) in more ? [items, more] : [items]" :key="n" :ref="hold[n]" class="menu scroll" :class="n ? { sub: true, hid0: at?.hid } : { hid0: more && at?.over }" role="menu" :aria-label="n ? items[sub]?.t : null" :style="n && !at?.over ? { width: W + 'px', top: at?.top, left: at?.left, maxHeight: at?.max } : { width: width ? width + 'px' : null, maxHeight: flip.max ? `min(480px, 70vh, ${flip.max}px)` : null, [flip.up ? 'bottom' : 'top']: 'calc(100% + 4px)', [flip.right ? 'right' : 'left']: flip.dx ? -flip.dx + 'px' : 0 }" @mouseenter="n && hover(1)">
      <button v-if="n && at?.over" type="button" class="row back" role="menuitem" @click="shut(true)"><Ic n="right" :s="12" />{{ items[sub]?.t }}</button>
      <template v-for="(x, i) in l" :key="i"><hr v-if="x === '-'" /><div v-else-if="x.cap" class="cap">{{ x.cap }}</div><p v-else-if="x.say" class="say">{{ x.say }}</p><slot v-else-if="x.slot" :name="x.slot" />
        <button v-else type="button" class="row" :class="{ on: x.on || (!n && sub === i), danger: x.danger }" :data-i="n ? null : i" :role="x.sw === undefined ? 'menuitem' : 'menuitemcheckbox'" :aria-checked="x.sw" :aria-haspopup="x.sub ? 'menu' : null" :aria-expanded="x.sub ? sub === i : null" :disabled="x.off" @mouseenter="hover(n, i)" @click="x.sub ? open(i, true) : pick(x)"><Ic v-if="x.i" :n="x.i" :style="x.c ? { color: x.c } : null" /><span class="grow"><span class="ell">{{ x.t }}<span v-if="x.tag" class="tag">{{ x.tag }}</span><span v-if="x.warn" class="tag wait"><Ic n="warning" :s="12" />{{ x.warn }}</span></span><small v-if="x.s">{{ x.s }}</small></span><span v-if="x.end !== undefined && !(x.key && x.on)" class="end" :class="x.endCls">{{ x.end }}</span><Ic v-if="x.on === true" class="tk" n="check" /><i v-if="x.sw !== undefined" class="sw" :class="{ on: x.sw }" /><Ic v-if="x.sub" class="go" n="right" :s="12" /></button></template><slot v-if="!n" name="menu" />
    </div></template></span>
</template>
<style scoped>
.mroot{position:relative;display:inline-flex;min-width:0}.mroot>button{max-width:100%}.menu{max-height:min(480px,70vh);cursor:default}.danger{color:var(--bad)}.tk{color:var(--t2);margin-left:auto}.row .grow{display:grid}.hid0{visibility:hidden}.say{padding:8px 8px 4px;font-size:12px;line-height:16px;color:var(--t2)}.row .tag{margin-left:8px;height:16px;line-height:16px;vertical-align:1px}.tag.wait{color:var(--wait)}.row .tag .ci{margin-right:4px;vertical-align:-2px}.go{margin-left:0}.end+.go{margin-left:-4px}.back{color:var(--t2)}.back .ci{transform:rotate(180deg)}
</style>
