<script setup>
// The bar at the foot of the chat beside the code: the end of VS Code's own bar, up to the end of the window. The editor draws the row as
// far as it goes and is cut off at its edge; here the same items stand at the same places (S.codeBar, from frame/bar.js) and are cut off
// at the left. So one that lies half here, half there is whole. After them, as the last thing: the limits of the AI.
// All sizes are the editor's pixels; the text size of the page doesn't touch them.
import { computed, onMounted, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { words, tip } from "../../core/limits.js"; import { rectOf } from "../../core/native.js";
const emit = defineEmits(["used"]) /* he used an item of the editor: it must be seen */, frame = S.app ? window.kural.frame : null;
const b = computed(() => ({ h: 22, bg: "var(--bg)", fg: "var(--t2)", line: "var(--line)", ...S.codeBar[S.projectId] }));
const foot = ref(null), own = ref(null), wide = ref(0), keeps = ref(0), items = computed(() => (b.value.items || []).filter((i) => i.end + keeps.value < wide.value)), px = (v) => `calc(${v} * var(--px))`;
const measure = () => { if (!foot.value) return; wide.value = rectOf(foot.value).w; keeps.value = own.value ? rectOf(own.value).w + 4 : 0; };
let ro; onMounted(() => { ro = new ResizeObserver(measure); ro.observe(foot.value); watch(own, (e, was) => { if (was) ro.unobserve(was); if (e) ro.observe(e); measure(); }, { immediate: true }); watch(keeps, (w) => frame?.call("code.foot", { w }), { immediate: true }); }); onUnmounted(() => ro.disconnect());

let on = ""; const item = (i, what) => frame.call("code.item", { id: i.id, what }), use = (i, what) => { on = ""; emit("used"); item(i, what); };
/** What a right click offers, in Kural's own menu above the item. */
async function menu(e, i) { const el = e.currentTarget, r = await item(i, "menu"), hole = document.querySelector(".code .hole"); if (!r?.items?.length || !el.isConnected || !hole) return; const a = rectOf(el), h = rectOf(hole); S.fromEditor = { project: S.projectId, t: "In this bar", items: r.items, at: { x: a.x - h.x, y: a.y - h.y, w: a.w, h: a.h }, done: (n) => n !== undefined && frame.call("code.item", { id: i.id, what: "pick", n }) }; }
/** VS Code knows what it says about an item only when it is asked. Kural's own box shows it (core/Tip.vue), at once: the asking took the usual moment. */
async function enter(e, i) { const el = e.currentTarget; on = i.id; const r = await item(i, "tip"), t = r?.t || i.t; if (on !== i.id || !t || !el.isConnected) return; el.title = t; el.dispatchEvent(new CustomEvent("pointerover", { bubbles: true, detail: 1 })); }
const leave = (e) => { const el = e.currentTarget; on = ""; setTimeout(() => el.removeAttribute("title")); };
</script>
<template>
  <div v-show="b.h" ref="foot" class="foot" :style="{ '--h': b.h, '--l': b.line || 'transparent', '--hov': b.hov || 'transparent', background: b.bg, color: b.fg }">
    <component :is="i.on ? 'button' : 'span'" v-for="i in items" :key="i.id" class="it" :data-id="i.id" :tabindex="i.on ? -1 : undefined" :aria-label="i.t" :style="{ right: px(i.end + keeps), width: px(i.w), background: i.bg || null, fontFamily: i.font }" @click="i.on && use(i, 'click')" @contextmenu.prevent="menu($event, i)" @pointerenter="enter($event, i)" @pointerleave="leave">
      <i v-if="i.on" class="lit" :style="{ left: px(i.a[0]), width: px(i.a[1]) }" /><span v-for="(p, n) in i.p" :key="n" class="p" :class="{ spin: p.spin }" :style="{ left: px(p.x), top: px(p.y), height: px(p.h), width: p.f === undefined ? null : px(p.w), lineHeight: px(p.h), fontSize: px(p.s), color: p.c, fontFamily: p.f || null }">{{ p.f === "" ? "" : p.t }}</span></component>
    <button v-if="words" ref="own" class="own" :title="tip" @click="A.settingsPage('AI')">{{ words }}</button></div>
</template>
<style>@font-face{font-family:kural-icons;src:url(../../../../../bridge/kural-icons.ttf) format("truetype")}</style>
<style scoped>
.foot{--px:calc(1px / var(--zz,1));margin-left:-2px;/* over the line of the column, and never short of it at a zoom that ends between two pixels: one bar */flex:none;height:calc(var(--h) * var(--px));font-size:calc(12 * var(--px));line-height:calc(var(--h) * var(--px));white-space:nowrap;overflow:clip;position:relative;z-index:6;user-select:none}
.foot::after{content:"";position:absolute;left:0;right:0;top:0;height:var(--px);background:var(--l);pointer-events:none}
.own{position:absolute;right:calc(4 * var(--px));top:0;height:100%;padding:0 calc(8 * var(--px))}.own:hover{background:var(--hov)}.own:focus-visible{outline-offset:-2px}
.it{position:absolute;top:0;height:100%;overflow:hidden;font-weight:400}.lit{position:absolute;top:0;bottom:0}.it:hover .lit{background:var(--hov)}.p{position:absolute;white-space:pre;text-align:center}
.spin{animation:turn 1.5s steps(30) infinite}@keyframes turn{to{transform:rotate(360deg)}}
</style>
