<script>const WAS = new Map();   // the place in each talk, also after another form was open. Beside the code it is a different one, the lines are shorter
</script>
<script setup>
// The talk of one chat with its scrolling: it follows the last line only when he is at the end, else a "Latest" button. Ctrl F finds words in it. Use it wherever a chat is shown: <Stream :c="chat" />, slim beside the code. Owner: chat
import { ref, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Items from "./Items.vue"; import Find from "./FindIn.vue";
const p = defineProps({ c: Object, slim: Boolean }), box = ref(null), col = ref(null), far = ref(false), find = ref(false), was = { id: () => (p.slim ? "s" : "") + S.epoch + p.c.id, get: () => WAS.get(was.id()), set: (_, t) => WAS.set(was.id(), t) }; let stick = true, top = 0, ro;
const down = (smooth) => { const b = box.value; if (!b) return; b.scrollTo({ top: b.scrollHeight, behavior: smooth ? "smooth" : "instant" }); stick = true; far.value = false; };
// while Kural writes a long answer, its first line stays in sight: he reads from the top, not after the last word
function follow() {
  const b = box.value; if (!b || !col.value) return; const a = p.c.items.at(-1)?.k === "ans" ? [...col.value.querySelectorAll(".rich")].at(-1) : null, end = b.scrollHeight - b.clientHeight; let to = end;
  if (a) { const z = b.getBoundingClientRect().height / b.offsetHeight || 1; to = Math.min(end, b.scrollTop + (a.getBoundingClientRect().top - b.getBoundingClientRect().top) / z - 60); } b.scrollTop = Math.max(0, to); top = b.scrollTop; far.value = end - top > 120;
}
function scrolled() { const b = box.value; if (!b) return; const t = b.scrollTop, gap = b.scrollHeight - t - b.clientHeight; if (gap < 48) { stick = true; far.value = false; } else { if (t < top - 1) stick = false; far.value = gap > 120; } top = t; was.set(p.c.id, stick ? null : t); }
watch(() => p.c.id, () => { find.value = false; const t = was.get(p.c.id); stick = t === undefined || t === null; nextTick(() => { if (stick) down(); else if (box.value) { box.value.scrollTop = t; scrolled(); } }); });
watch(() => p.c.items.length + p.c.queue.length, (n, o) => { const l = p.c.items.at(-1); if (n > o && (l?.k === "me" || p.c.queue.length)) nextTick(() => down()); });   // what he sent is in sight at once
const key = (e) => { if (S.page === "settings") return; if (e.key === "Escape" && p.c.back && !S.menu && !S.dialog && !S.line.pop) { e.preventDefault(); e.stopPropagation(); return A.stay(p.c); } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && !S.dialog && !S.line.pop && (S.page === "chat" || box.value?.parentElement.contains(document.activeElement))) { e.preventDefault(); e.stopPropagation(); find.value = find.value ? find.value + 1 : 1; } };
onMounted(() => { ro = new ResizeObserver(() => { if (stick) follow(); else scrolled(); }); ro.observe(col.value); ro.observe(box.value); const t = was.get(); if (t === undefined || t === null) down(); else { stick = false; box.value.scrollTop = t; scrolled(); } addEventListener("keydown", key, true); }); onUnmounted(() => { ro.disconnect(); removeEventListener("keydown", key, true); });
// a double click on a button: the second click hits nothing that took its place, and marks no text
let last = 0; const twice = (e) => { if (e.detail > 1 && Date.now() - last < 1500) e.preventDefault(); }, second = (e) => { const b = e.target.closest("button"); if (e.detail > 1 && b && !b.hasAttribute("aria-expanded") && Date.now() - last < 1500) { e.stopPropagation(); e.preventDefault(); return true; } if (b) last = Date.now(); };
// he unfolds something: the page stays where it is
const hold = (e) => { if (second(e)) return; const b = e.target.closest("button"); if (b?.hasAttribute("aria-expanded")) stick = false; if (b) setTimeout(() => { if (!b.isConnected && (!document.activeElement || document.activeElement === document.body) && !S.dialog && !S.menu && !(S.narrow && S.right)) S.line.focus = Math.random(); }, 60); };   // a button that is gone gives the focus to the box
defineExpose({ down });
</script>
<template>
  <div class="stream" :class="{ slim }" @mousedown.capture="twice"><Find v-if="find" :n="find" :root="col" :c="c" @close="find = false" />
    <div ref="box" class="scroll sbox" tabindex="-1" @scroll.passive="scrolled"><div ref="col" class="scol" role="log" aria-label="Conversation" :aria-busy="c.status === 'run'" @click.capture="hold"><Items :c="c" :slim="slim" /></div></div>
    <button v-if="far" class="lt" @click="down(true)">Latest<Ic n="chevron" :s="12" /></button></div>
</template>
<style scoped>
.stream{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;position:relative}.sbox{flex:1;min-height:0;padding:24px 0 8px;overflow-x:hidden}.sbox:focus{outline:none}.scol{width:min(100% - 32px,640px);margin:0 auto}
.lt{position:absolute;right:max(16px,calc((100% - 640px)/2));bottom:8px;height:28px;padding:0 10px 0 12px;border-radius:6px;background:var(--up);color:var(--t1);font-weight:500;display:flex;align-items:center;gap:6px;border:1px solid var(--line2)}.lt:hover{background:color-mix(in srgb,var(--text-primary) 10%,var(--up))}
</style>
