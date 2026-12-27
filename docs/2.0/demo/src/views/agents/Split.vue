<script setup>
// A big job for several agents, as one item in the chat: the plan, then the same rows live, then one result. Owner: agents. All it does is in core/agents.js
import { computed, ref } from "vue"; import { S, didOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import PartRow from "./PartRow.vue"; import Wants from "./Wants.vue";
const p = defineProps({ it: Object, c: Object }), open = ref(false), st = computed(() => p.it.state), last = computed(() => p.c.split?.nr === p.it.nr);
const est = computed(() => A.estimate(p.it)), tight = computed(() => est.value.left < est.value.use[1]), range = ([a, b], u) => `${a} to ${b} ${u}`, spent = computed(() => `${Math.max(1, Math.round(p.it.t))} min, ${Math.max(1, Math.round(p.it.used))} % of your 5 hours`);
const done = computed(() => p.it.parts.filter((x) => x.state === "done").length), left = computed(() => p.it.state === "done" && (didOf(p.c).some((f) => p.it.files?.includes(f)) || A.conflict(p.c)));
// one line that says where the job is. The name of the job stands in the head of the chat already
const n = (x, w) => `${x} ${w}${x === 1 ? "" : "s"}`, head = computed(() => { const s = p.it.state, all = p.it.parts.length; if (/plan|later/.test(s)) { const r = new Set(p.it.parts.map((x) => x.repo)).size; return `${n(all, "part")} in ${n(r, "repo")}`; } if (s === "join") return "Merging the parts"; return s === "working" ? `${done.value} of ${all} done` : s === "stop" ? `Stopped, ${done.value} of ${all} done. The work is kept.` : A.resultLine(p.c, p.it); });
// the second click of a double click never answers what moved under the mouse
const once = (e) => { if (e.detail > 1 && e.target.closest("button") && !e.target.closest(".n")) { e.stopPropagation(); e.preventDefault(); } };
const toBox = () => A.focusBox(true);   // the button is gone, so the cursor goes back to the chat box
const models = computed(() => ["Opus 5.6", "Sonnet 5.6", "Haiku 5.5"].map((t) => ({ t, on: p.it.model === t, run: () => (p.it.model = t) })));
</script>
<template>
  <div v-if="st === 'off'" class="s3 sm">You chose: Not now</div><div v-else-if="st === 'gone'" class="s3 sm">Discarded: {{ it.title }}</div>
  <section v-else class="sp-it" :aria-label="it.title" @click.capture="once">
    <div class="hd"><i v-if="st === 'join'" class="slash run" /><i v-else-if="A.conflict(c) && last" class="slash ask" /><b class="t14 grow" role="status">{{ head }}</b><template v-if="st === 'working'"><span class="s3 num">{{ spent }}</span><button class="btn q" @click="A.stopSplit(c), toBox()">Stop</button></template>
      <template v-else-if="st === 'stop'"><button v-if="A.fault(c)?.id !== 'cut'" class="btn" @click="A.goOnSplit(c), toBox()">Continue</button><button class="btn q" @click="A.discardSplit(c), toBox()">Discard</button></template><button v-else-if="left" class="btn" :class="{ p: A.conflict(c) && last }" @click="A.review(c.id)">Review</button><button v-else-if="st === 'done' && A.stepState(c, A.splitItems(c, it)).gone" class="btn q" @click="A.redoFiles(c, A.splitItems(c, it))">Redo</button></div>

    <template v-if="st === 'plan' || st === 'later'">
      <div class="rows"><PartRow v-for="x in it.parts" :key="x.n" :c="c" :it="it" :p="x" plan /></div>
      <p class="s2">All agents: <template v-for="(a, i) in it.agree" :key="i">{{ i ? ". " : "" }}<Txt :t="i ? a : a.replace(/^[A-Z][a-z]/, (x) => x.toLowerCase())" /></template>.<span v-if="it.note"> {{ it.note }}</span></p>
      <template v-if="st === 'plan'"><div class="how"><span class="n"><span class="num">{{ it.agents }} {{ it.agents === 1 ? "agent" : "agents" }}</span><button class="ib" title="One agent less" aria-label="One agent less" :disabled="it.agents < 2" @click="A.setAgents(c, it.agents - 1)"><Ic n="minus" /></button><button class="ib" title="One agent more" aria-label="One agent more" :disabled="it.agents >= it.max" @click="A.setAgents(c, it.agents + 1)"><Ic n="add" /></button></span>
          <span class="s2 num">About {{ range(est.time, "min") }}, {{ range(est.use, "%") }} of your 5 hours</span><Menu v-if="it.details" name="split-model" title="One model for all agents" cls="btn q" :items="models">{{ it.model }}</Menu></div>
        <p v-if="tight" class="wait">You have {{ est.left }} % left until {{ S.resets }}. This may stop in the middle.</p>
        <div class="do"><button class="btn" :class="{ p: last }" @click="A.startSplit(c), toBox()">Start</button><button v-if="tight" class="btn" @click="A.startSplit(c, true), toBox()">Start at {{ S.resets }}</button><button class="btn" @click="A.notNow(c), toBox()">Not now</button><button class="btn q" :aria-expanded="!!it.details" @click="it.details = !it.details">Details<Ic :n="it.details ? 'chevron' : 'right'" :s="12" /></button></div></template>
      <div v-else class="do"><span class="tx">Starts at {{ S.resets }}</span><button class="btn" @click="A.startSplit(c), toBox()">Start now</button><button class="btn" @click="A.notNow(c), toBox()">Not now</button></div></template>

    <template v-else-if="st === 'working' || st === 'stop'">
      <div class="rows"><PartRow v-for="x in it.parts" :key="x.n" :c="c" :it="it" :p="x" /></div>
      <Wants v-if="st === 'working'" :c="c" :parts="it.parts" /></template>

    <template v-else-if="st !== 'join'"><button class="row more" :aria-expanded="open" @click="open = !open"><span class="num">{{ it.agents }} {{ it.agents === 1 ? "agent" : "agents" }}, {{ spent }}</span><Ic :n="open ? 'chevron' : 'right'" :s="12" /></button>
      <div v-if="open" class="rows"><PartRow v-for="x in it.parts" :key="x.n" :c="c" :it="it" :p="x" /></div></template>
  </section>
</template>
<style scoped>
.sp-it{container:split/inline-size;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;font-size:13px;line-height:20px}.sm{font-size:13px;line-height:20px}.num{white-space:nowrap}
.hd{display:flex;align-items:center;gap:8px;min-height:28px}.hd .slash{margin:0 5px 0 2px}.hd b{font-weight:500}.rows{margin:0 -8px}p{margin:0}
.how{display:flex;align-items:center;flex-wrap:wrap;gap:0 16px;min-height:28px}.n{display:flex;align-items:center}.n .ib:first-of-type{margin-left:4px}.how :deep(.mroot){margin-left:-8px}
@container split (max-width:460px){.hd{flex-wrap:wrap}.hd b{flex:1 0 calc(100% - 24px)}.hd .num{flex:1}}
.do{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:28px}.tx{flex:1 1 200px;min-width:0}.more{width:auto;justify-self:start;margin:0 -8px;color:var(--t3)}
</style>
