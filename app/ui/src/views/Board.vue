<script setup>
// The Board: what needs him, what works, what is ready, what was committed today. All projects. What stands on it: changes/cards.js
import { computed, nextTick, onMounted, onUnmounted, onUpdated, ref } from "vue"; import { S, hint } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import Card from "./changes/Card.vue"; import { cols, pick, filter, busy, close, count, stopAll, watchAsks } from "./changes/cards.js";
const project = (c) => { const p = S.projects.find((x) => x.id === c.project); return p ? [p.name, hint(p)].filter(Boolean).join(" ") : ""; };
const HEAD = [["ask", "Needs you"], ["run", "Working"], ["review", "To review"], ["done", "Done"]], none = computed(() => HEAD.every(([k]) => !cols.value[k].length)), name = computed(() => S.projects.find((p) => p.id === filter.value)?.name || "All projects");
const f = computed(() => ((!S.linked || S.host) && S.ready ? { tone: "grey", t: S.host || "Kural is starting again." } : (S.faults || []).find((x) => !x.chat && !x.ai && (!x.project || filter.value === "all" || x.project === filter.value))));   // no chat box here: the line that stands above it
const items = computed(() => [{ t: "All projects", on: filter.value === "all", end: count("all"), run: () => (pick.value = "all") }, ...S.projects.map((p) => ({ t: p.name, on: filter.value === p.id, end: count(p.id), run: () => (pick.value = p.id) }))]);
const shown = computed(() => (S.narrow ? HEAD.filter(([k]) => cols.value[k].length || k === to.value) : HEAD)), more = computed(() => S.projects.length > 1 && (!none.value || filter.value !== "all"));
// keys: the arrows go from card to card, Enter opens. A card that goes away gives the focus to its place
const box = ref(null); let at = 0;
const titles = () => [...(box.value?.querySelectorAll(".card .ti, .dr") || [])];
function key(e) {
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if ((!d && !s) || S.menu) return; const l = titles(), me = document.activeElement, i = l.indexOf(me.closest(".card,.dr")?.querySelector?.(".ti") || me); if (!l.length) return; e.preventDefault();
  if (d) return l[i < 0 ? 0 : Math.min(l.length - 1, Math.max(0, i + d))].focus(); const C = [...box.value.querySelectorAll(".col")], n = C.findIndex((c) => c.contains(me)); for (let j = n + s; j >= 0 && j < C.length; j += s) { const t = C[j].querySelector(".ti,.dr"); if (t) return t.focus(); }
}
const once = (e) => { if (e.detail > 1 && e.target.closest(".card,.st")) { e.stopPropagation(); e.preventDefault(); } };   // the second click of a double click
const seen = (e) => { const i = titles().findIndex((t) => (t.closest(".card") || t).contains(e.target)); if (i >= 0) at = i; };
// a card can be drawn from To review to Done, and back
const drag = ref(null), over = ref(""), to = computed(() => (drag.value?.col === "review" ? "done" : drag.value?.col === "done" ? "review" : "")), end = () => { drag.value = null; over.value = ""; };
const start = (e, x) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", x.title); setTimeout(() => (drag.value = x), 0); };   // later: a page that changes in dragstart ends the drag in Chrome
const onto = (k) => ({ dragover: (e) => { if (to.value === k) { e.preventDefault(); over.value = k; } }, drop: (e) => { e.preventDefault(); if (drag.value && to.value === k) close(drag.value.c, k === "done"); end(); } });
let off; onMounted(() => { off = watchAsks(); nextTick(() => box.value?.focus({ preventScroll: true })); }); onUnmounted(() => off?.());
onUpdated(() => nextTick(() => { if (S.dialog || S.menu || S.quick || S.floats || S.page !== "board" || (document.activeElement && document.activeElement !== document.body)) return; const l = titles(); (l[Math.min(at, l.length - 1)] || box.value)?.focus({ preventScroll: true }); }));
</script>
<template>
  <section ref="box" class="pane grow board" :class="{ one: S.narrow, few: !cols.done.length }" aria-label="Board" tabindex="-1" @click.capture="once" @keydown="key" @focusin="seen">
    <div v-if="f" class="fl" role="status"><i class="kd" :class="f.tone" /><span class="grow">{{ f.t }}</span><button v-if="f.button" class="btn" @click="A.act('fault.act', { id: f.id })">{{ f.button }}</button></div>
    <div v-if="none" class="empty s3">{{ filter === "all" ? "Nothing is running." : `Nothing is running in ${name}.` }}</div>
    <div class="cols" :class="{ scroll: S.narrow }"><template v-if="!none"><section v-for="[k, t] in shown" :key="k" class="col" :class="[k, { over: over === k }]" :aria-label="t" v-on="onto(k)" @dragleave.self="over = ''">
        <h2>{{ t }}<span v-if="cols[k].length && k !== 'done'" class="cnt">{{ cols[k].length }}</span><button v-if="k === 'run' && busy" class="btn q st" title="Stop all. The work so far is kept" @click="stopAll">Stop all</button></h2>
        <div class="list" :class="{ scroll: !S.narrow }"><template v-if="k === 'done'"><button v-for="x in cols.done" :key="x.id" class="row dr" :title="`${project(x.c)}: ${x.title}: ${x.text}`" :draggable="!!x.back" @click="x.open()" @dragstart="start($event, x)" @dragend="end"><span class="ell grow">{{ x.title }}</span><span v-if="S.projects.length > 1" class="t12 s3 pn ell">{{ project(x.c) }}</span></button></template>
          <Card v-for="x in k === 'done' ? [] : cols[k]" :key="x.id" :x="x" :draggable="k === 'review'" :class="{ away: drag?.id === x.id }" @dragstart="start($event, x)" @dragend="end" /></div></section></template>
      <div v-if="more" class="tools"><Menu name="board-filter" title="Which projects" right cls="btn q" :items="items">{{ name }}<Ic n="chevron" :s="12" /></Menu></div></div>
  </section>
</template>
<style scoped>
.board{position:relative}.board:focus{outline:none}.fl{display:flex;align-items:center;gap:8px;min-height:40px;padding:4px 16px;border-bottom:1px solid var(--line);flex:none}.kd{width:6px;height:6px;border-radius:50%;background:var(--t3);flex:none}.kd.wait{background:var(--mark)}.kd.bad{background:var(--bad)}.empty{position:absolute;inset:0;display:grid;place-items:center;padding-bottom:80px;pointer-events:none}
.cols{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) 240px;position:relative}.few .cols{grid-template-columns:repeat(3,minmax(0,1fr)) 200px}.tools{position:absolute;right:8px;top:0;height:40px;display:flex;align-items:center;z-index:5}
.col{min-width:0;min-height:0;display:flex;flex-direction:column}h2{height:40px;flex:none;display:flex;align-items:center;gap:8px;padding:0 16px;font-size:13px;line-height:20px;border-bottom:1px solid var(--line)}.st{margin-left:auto;margin-right:-8px}.col+.col .list{border-left:1px solid var(--line);margin-left:-1px}
.list{flex:1;min-height:0}.done .list{padding:8px}.dr .pn{flex:0 1 auto;max-width:45%}.dr{font-weight:400}.away{opacity:.4}.col.over .list{background:var(--hov)}
.one .cols{display:block}.one .col{display:block;width:min(100%,720px);margin:0 auto 16px}.one h2{border:0}.one .col .list{border:0;margin:0}.one .done .list{padding:0 8px}.one .tools{right:max(8px,calc(50% - 360px))}.one .run:first-child .st{margin-right:120px}
</style>
