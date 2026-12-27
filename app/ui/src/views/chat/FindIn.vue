<script setup>
// Ctrl F in a chat: marks the words, Enter goes to the next one. Owner: chat
import { ref, watch, onMounted, onUnmounted } from "vue"; import { Ic } from "../../parts/index.js";
const p = defineProps({ n: Number, word: String /* found by the search over all chats */, root: Object, c: Object, whole: Function /* draws all of the talk */, end: Function /* is its end drawn? */, went: Function /* after a jump */ }), emit = defineEmits(["close"]), q = ref(""), el = ref(null), hits = ref(0), at = ref(0), read = ref(true) /* all of it was looked at */; let ranges = []; const can = typeof Highlight === "function" && !!CSS.highlights;
function look(keep) {
  ranges = []; const w = q.value.trim().toLowerCase(); if (w && p.root) { const it = document.createTreeWalker(p.root, NodeFilter.SHOW_TEXT); while (it.nextNode()) { const t = it.currentNode.data.toLowerCase(); let i = -1; while ((i = t.indexOf(w, i + 1)) >= 0) { const r = document.createRange(); r.setStart(it.currentNode, i); r.setEnd(it.currentNode, i + w.length); ranges.push(r); } } }
  hits.value = ranges.length; if (!keep) at.value = Math.max(0, ranges.length - 1); at.value = Math.min(at.value, Math.max(0, ranges.length - 1)); show(!keep);
}
function show(go = true) { if (can) { CSS.highlights.delete("chat-find"); CSS.highlights.delete("chat-find-on"); if (ranges.length) { CSS.highlights.set("chat-find", new Highlight(...ranges)); CSS.highlights.set("chat-find-on", new Highlight(ranges[at.value])); } } if (go && ranges[at.value]) { const b = p.root.parentElement, q = b.getBoundingClientRect(), z = q.height / b.offsetHeight || 1; b.scrollTop += (ranges[at.value].getBoundingClientRect().top - q.top) / z - b.clientHeight / 2; p.went(); } }
/** The newest place first, and as soon as it is drawn when the end of the talk is. The rest follows; the place he is at only gets another number. */
async function search() {
  const now = p.end(); if (now) look(); if (!q.value.trim()) return look(); if (!read.value) return;
  read.value = false; if (!(await p.whole(() => now && !ranges.length && look()))) return; read.value = true; const r = now && ranges[at.value]; if (!r) return look();
  look(true); const i = ranges.findIndex((x) => x.startContainer === r.startContainer && x.startOffset === r.startOffset); if (i >= 0) { at.value = i; show(false); }
}
const step = (d) => { if (!ranges.length) return; at.value = (at.value + d + ranges.length) % ranges.length; show(); };
watch(q, search); watch(() => p.n, () => { el.value.focus(); el.value.select(); }); watch(() => p.c.items.length, () => setTimeout(() => look(true), 50));
watch(() => p.word, (w) => { if (w) q.value = w; }); onMounted(() => { el.value.focus(); if (p.word) q.value = p.word; }); onUnmounted(() => { if (can) { CSS.highlights.delete("chat-find"); CSS.highlights.delete("chat-find-on"); } });
</script>
<template>
  <div class="fi" @keydown.esc.stop.prevent="emit('close')"><input ref="el" v-model="q" class="field grow" placeholder="Find in this chat" aria-label="Find in this chat" spellcheck="false" @keydown.enter.prevent="step($event.shiftKey ? 1 : -1)" @keydown.up.prevent="step(-1)" @keydown.down.prevent="step(1)" /><span class="s3 num" role="status">{{ q.trim() ? (!read ? "" : hits ? `${at + 1} of ${hits}` : "Nothing") : "" }}</span><button class="ib" title="Up" aria-label="Up" :disabled="!hits" @click="step(-1)"><Ic n="up2" /></button><button class="ib" title="Down" aria-label="Down" :disabled="!hits" @click="step(1)"><Ic n="chevron" /></button><button class="ib" title="Close" aria-label="Close" @click="emit('close')"><Ic n="close" /></button></div>
</template>
<style scoped>.fi{display:flex;align-items:center;gap:4px;padding:6px 8px 6px 16px;border-bottom:1px solid var(--line);flex:none}.num{min-width:56px;text-align:right;white-space:nowrap;margin:0 4px}</style>
<style>::highlight(chat-find){background-color:var(--find-alpha)}::highlight(chat-find-on){background-color:var(--selection-alpha);text-decoration:underline}</style>
