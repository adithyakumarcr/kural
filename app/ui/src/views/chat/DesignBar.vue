<script setup>
// The row of tools above the page while Design is on.
import { computed } from "vue"; import { S, near, mod } from "../../core/store.js"; import { D, INKS } from "../../core/design.js"; import * as K from "../../core/design.js"; import * as M from "../../core/marks.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue";
const emit = defineEmits(["home"]), n = computed(K.waiting), can = computed(K.can);
const TOOLS = [["pick", "Point (V)", "M3 2l4 11 1.6-4.4L13 7z"], ["pen", "Pen (P)", "M3 13l.8-3L11 2.8l2.2 2.2L6 12.2zM9.6 4.2l2.2 2.2"], ["arrow", "Arrow (A)", "M3 13L13 3M7 3h6v6"], ["box", "Box (B)", "M3 3.5h10v9H3z"], ["text", "Words (T)", "M3.5 5V3h9v2M8 3v10M6 13h4"]];
const all = computed(() => (D.m && !D.marks.includes(D.m) && !M.empty(D.m) ? [...D.marks, D.m] : D.marks.filter((m) => m === D.m || !M.empty(m))));
const list = computed(() => all.value.map((m, i) => ({ t: `${i + 1}. ${m.text.trim() || M.lines(m).map((x) => x.t).join(", ") || "Drawing"}`, s: K.frameOf(m) ? "" : m.sets.show?.to === false && K.here(m) ? "Hidden for now" : "Not on this page now", on: m === D.m ? true : undefined, run: () => m === D.m || K.open(m) })).concat(all.value.length ? ["-", { t: "Remove all", danger: true, run: async () => { for (const m of [...all.value]) await K.drop(m); emit("home"); } }] : []));
const to = computed(() => (near.value ? "" : "No chat is open")), tool = (t) => { D.tool = t; emit("home"); };
</script>
<template>
  <div class="bar" role="toolbar" aria-label="Design">
    <button v-for="[t, w, d] in TOOLS" :key="t" class="ib" :class="{ on: D.tool === t }" :title="w" :aria-label="w" :aria-pressed="D.tool === t" @click="tool(t)"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"><path :d="d" /></svg></button>
    <button class="ib" :title="`Undo (${mod}Z)`" aria-label="Undo" :disabled="!can.undo" @click="K.undo(); emit('home')"><Ic n="undo" /></button><button class="ib flip" :title="`Redo (${mod}Shift+Z)`" aria-label="Redo" :disabled="!can.redo" @click="K.redo(); emit('home')"><Ic n="undo" /></button>
    <span v-if="D.tool !== 'pick'" class="inks" role="radiogroup" aria-label="Colour"><button v-for="[c, t] in INKS" :key="c" class="ink" :class="{ on: D.ink === c }" role="radio" :aria-checked="D.ink === c" :title="t" :aria-label="t" @click="D.ink = c; emit('home')"><i data-swatch :style="{ background: c }" /></button></span>
    <span class="sp" /><Menu v-if="all.length > 1 || (all.length && all[0] !== D.m)" name="design-marks" title="What waits" cls="btn q" right :width="280" :items="list">{{ all.length }} {{ all.length === 1 ? "mark" : "marks" }}</Menu>
    <button v-if="n && D.marks.some((m) => m !== D.m && !M.empty(m)) || (n && !D.m)" class="btn p" :title="to || `${n > 1 ? `All ${n}` : 'It goes'} to the chat (${mod}Enter)`" :disabled="!!D.busy || !near" @click="K.send().then(() => emit('home'))">Send</button>
  </div>
</template>
<style scoped>
.bar{height:40px;flex:none;display:flex;align-items:center;gap:2px;padding:0 8px;background:var(--work);border-bottom:1px solid var(--line)}.inks{display:flex;margin:0 6px}.ink{width:22px;height:28px;display:grid;place-items:center}.ink i{width:14px;height:14px;border-radius:50%;box-shadow:inset 0 0 0 1px rgb(128 128 128/.5)}.ink.on i{outline:1.5px solid var(--t1);outline-offset:2px}.flip .ci{transform:scaleX(-1)}
</style>
