<script setup>
// A question of the editor: VS Code's own (delete, save, Git, an extension's) or the bridge's. Kural draws it as its own boxes, in the
// middle of the window. The frame has VS Code show it itself when this page can't.
import { nextTick, ref, watch } from "vue"; import { S, asked } from "../core/store.js"; import * as A from "../core/actions.js"; import { meant } from "../core/asks.js"; import { Ic } from "../parts/index.js";
const root = ref(null); let since = 0, from = null, his = false;      // his: he has turned to this question
watch(asked, async (q, was) => {
  if (q && !was) from = document.activeElement; since = performance.now(); his = !q?.ask.calm; await nextTick();
  if (q && !his) root.value?.focus(); else if (q) (root.value?.querySelector("input:not([type=checkbox])") || root.value?.querySelector(".btn"))?.focus();
  else if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });      // the keyboard returns where it was; to the editor the frame gives it back
});
const FOCUS = "input,a,button,.more";
const key = (e) => {
  const q = asked.value, typing = e.target.matches("input"), go = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (["Tab", "ArrowRight", "ArrowLeft"].includes(e.key)) his = true;
  if (!meant(e, performance.now() - since, his)) return void (e.preventDefault(), e.stopPropagation());
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return A.shutAsk(q); }
  if (e.key === "Enter" && typing) { e.preventDefault(); return A.answerAsk(q, q.ask.buttons.findIndex((_, i) => i !== q.ask.cancel)); }
  if (S.os === "mac" && e.metaKey && e.key === "d" && q.ask.buttons.length > 1 && q.ask.cancel !== 1) { e.preventDefault(); return A.answerAsk(q, 1); }      // Don't Save
  if (e.key !== "Tab" && (!go || typing)) return;
  const l = [...root.value.querySelectorAll(FOCUS)].filter((x) => x.tabIndex >= 0), i = l.indexOf(document.activeElement), d = e.key === "Tab" ? (e.shiftKey ? -1 : 1) : go; e.preventDefault(); l[(Math.max(i, d < 0 ? 0 : -1) + d + l.length) % l.length]?.focus();
};
const link = (n) => A.frame()?.call("code.link", { id: asked.value.id, n });
</script>
<template>
  <div v-if="asked" class="veil" @mousedown.self.prevent><div ref="root" :key="asked.id" class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="ask-h" tabindex="-1" @keydown="key" @pointerdown="his = true">
    <div class="tx"><Ic v-if="/warning|error/.test(asked.ask.type)" class="sg" :class="asked.ask.type" n="warning" :s="20" /><h2 id="ask-h" class="t16">{{ asked.ask.message }}</h2></div>
    <div v-if="asked.ask.more?.length" class="more s2" tabindex="-1"><p v-for="(b, i) in asked.ask.more" :key="i"><template v-for="(r, j) in b" :key="j"><a v-if="r.a !== undefined" href="#" @click.prevent="link(r.a)">{{ r.t }}</a><b v-else-if="r.b">{{ r.t }}</b><span v-else :class="{ mono: r.c }">{{ r.t }}</span></template></p></div>
    <input v-for="(x, i) in asked.ask.inputs" :key="i" v-model="asked.values[i]" class="field" :type="x.type === 'password' ? 'password' : 'text'" :placeholder="x.placeholder" :aria-label="x.placeholder || asked.ask.message" spellcheck="false" autocomplete="off" />
    <button v-if="asked.ask.checkbox" class="once" role="checkbox" :aria-checked="asked.checked" @click="asked.checked = !asked.checked"><i class="ck" :class="{ on: asked.checked }"><Ic n="check" /></i>{{ asked.ask.checkbox.label }}</button>
    <div class="do"><button v-for="(b, i) in asked.ask.buttons" :key="i" class="btn" :class="i === 0 ? 'p' : i === asked.ask.cancel ? 'q' : ''" :title="asked.ask.about?.[i]" @click="A.answerAsk(asked, i)">{{ b }}</button></div></div></div>
</template>
<style scoped>
.dlg:focus{outline:none}.veil{position:absolute;inset:0;z-index:48;display:grid;place-items:center;padding:24px;background:rgb(0 0 0/.4)}.dlg{width:min(440px,100%);background:var(--work);padding:20px;display:flex;flex-direction:column;gap:12px}
.tx{display:flex;gap:10px;flex:none;max-height:40%;overflow:auto}.tx h2{white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}.sg{color:var(--wait);margin-top:2px}.sg.error{color:var(--bad)}
.more{overflow:auto;min-height:20px;flex:0 1 auto;display:grid;gap:8px;user-select:text}.more p{white-space:pre-wrap;overflow-wrap:anywhere}.more b{font-weight:600;color:var(--t1)}.more .mono{font-size:12px}.more a{color:var(--accent-text)}
.field{width:100%;height:32px;flex:none}.once{display:flex;gap:8px;align-items:center;text-align:left;flex:none}.do{display:flex;gap:8px;flex-wrap:wrap;flex:none;margin-top:4px}.do .btn{max-width:100%;overflow:hidden;text-overflow:ellipsis}
</style>
