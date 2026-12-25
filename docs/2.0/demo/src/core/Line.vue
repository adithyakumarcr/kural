<script setup>
// The one line above every chat box. Only the most important thing: a question about what he just did, what stops Kural (faults.js), a note (S.note), a short answer of Kural (S.line). Owner: composer
// note and fault: { text, tone?, button?, run?, more?: menu entries, moreText?, raw? }   Without run the button opens the menu. also: {text, run} = a plain second button. now: true = before the faults. chat: only in this chat
import { computed, nextTick, ref, watch } from "vue"; import { S, chat } from "./store.js"; import { fault } from "./faults.js"; import { pick } from "./box.js"; import Menu from "../kit/Menu.vue"; import { Ic } from "../parts/index.js";
const p = defineProps({ c: Object }), note = computed(() => (S.note && (!S.note.chat || S.note.chat === S.chatId) ? S.note : null)), done = ref(false);
// what stands in the chat already is not said again above the box
const flat = (t) => String(t || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*#]/g, "").replace(/\s+/g, " ").trim(), twice = computed(() => { const l = chat.value?.items || [], a = l.findLast((i) => i.k === "ask" && !i.done), keys = S.line.choices.map((c) => c[1]), t = flat(S.line.text).replace(/[.!]+$/, ""); return !!(a && keys.length && a.buttons?.some((b) => keys.includes(b[1]))) || (!S.line.choices.length && !!t && l.slice(-4).some((i) => i.k === "ans" && flat(i.t).startsWith(t))); });
const says = computed(() => (S.line.who === "kural" && S.line.text && !twice.value ? { text: S.line.text, soft: S.line.soft, choices: S.line.choices } : null)), f = computed(() => (note.value?.now ? note.value : fault(p.c || chat.value, true) || note.value || says.value));
const layer = ref(null); watch(() => S.menu, (m) => m === "raw" && nextTick(() => layer.value?.querySelector("button")?.focus()));
async function copy() { const t = [f.value.raw].flat().join("\n"); try { await navigator.clipboard.writeText(t); } catch { const e = document.createElement("textarea"); e.value = t; document.body.append(e); e.select(); try { document.execCommand("copy"); } catch {} e.remove(); } done.value = true; setTimeout(() => (done.value = false), 1500); }
</script>
<template>
  <div v-if="f" class="kline hidhost" role="status"><i v-if="f.tone" class="kd" :class="f.tone" /><button v-if="f.raw" class="tx raw" title="Show what the program says" :aria-expanded="S.menu === 'raw'" @click="S.menu = S.menu === 'raw' ? null : 'raw'">{{ f.text }}</button><span v-else class="tx">{{ f.text + (f.soft ? " " : "") }}<span v-if="f.soft" class="s3">{{ f.soft }}</span></span>
    <span v-if="f.button || f.choices?.length" class="do"><template v-if="f.choices"><Menu v-if="f.choices.length > 3" name="which" cls="btn" up right title="Choose" :items="f.choices.map((c, i) => ({ t: c[0], end: i < 9 ? String(i + 1) : undefined, run: () => pick(i) }))">Choose<Ic n="chevron" :s="12" /></Menu><button v-else v-for="(c, i) in f.choices" :key="i" class="btn" @click="pick(i)"><span class="s3 no">{{ i + 1 }}</span><span class="ell">{{ c[0] }}</span></button></template>
      <template v-else><button v-if="f.also" class="btn q" @click="f.also.run()">{{ f.also.text }}</button><Menu v-if="f.run && f.more?.length" name="other" cls="btn q" up right :title="f.moreText || 'More'" :items="f.more">{{ f.moreText || "More" }}</Menu>
        <button v-if="f.run" class="btn" @click="f.run(f)">{{ f.button }}</button><Menu v-else-if="f.more?.length" name="fault" cls="btn" up right :title="f.button" :items="f.more">{{ f.button }}<Ic n="chevron" :s="12" /></Menu></template></span>
    <button v-if="f === note && !f.now" class="ib sm hid" title="Close" aria-label="Close" @click="S.note = null"><Ic n="close" :s="12" /></button>
    <div v-if="f.raw && S.menu === 'raw'" ref="layer" class="menu rw"><pre class="mono scroll">{{ [f.raw].flat().join("\n") }}</pre><button class="btn q" @click="copy">{{ done ? "Copied" : "Copy" }}</button></div></div>
</template>
<style scoped>
.kline{position:relative;display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;min-height:40px;padding:4px 0 8px 12px}.kd{width:6px;height:6px;border-radius:50%;background:var(--t3);flex:none}.kd.wait{background:var(--wait)}.kd.bad{background:var(--bad)}
.tx{flex:1 1 180px;min-width:0;text-align:left}.raw:hover{text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}.do{display:flex;gap:8px;max-width:100%;flex-wrap:wrap}.do .btn{max-width:260px}.no{font-weight:400}.sm{width:20px;margin-left:-4px}
.rw{left:0;right:0;bottom:100%;max-width:none;padding:12px;display:grid;gap:8px;justify-items:end}.rw pre{width:100%;max-height:200px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--t2);line-height:18px}
</style>
