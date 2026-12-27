<script setup>
// The agents of one job (item "agents"): a line for each, with its slash, its name, what it does now and its time. A click opens its
// own chat in the same place. When all are done it is one line that opens again; what went wrong stays open until his next message.
import { computed, onUnmounted, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { nameOf } from "../../core/ais.js"; import { time, many } from "../../core/words.js"; import { Ic } from "../../parts/index.js";
import { SLASH, count, said, word, trouble } from "./agents.js"; import { kept } from "./kept.js";
const p = defineProps({ it: Object, c: Object, past: Boolean /* he wrote again since */ }), root = ref(null), on = computed(() => p.it.state === "run"), n = computed(() => count(p.it.list));
const his = kept("agents " + p.it.id, () => ref(null)), open = computed(() => on.value || (his.value ?? (!p.past && trouble(p.it)))); watch(on, () => (his.value = null));
const now = ref(Date.now()); let t = 0; watch(on, (v) => { clearInterval(t); now.value = Date.now(); if (v) t = setInterval(() => (now.value = Date.now()), 1000); }, { immediate: true }); onUnmounted(() => clearInterval(t));
const secs = (x, live) => Math.round(((x.ms || 0) + (live && x.t0 ? Math.max(0, now.value - x.t0) : 0)) / 1000), all = computed(() => secs(p.it, on.value));
const clock = (x) => { const s = secs(x, x.state === "run" && on.value); return s ? time(s) : ""; };
// Continue stands here only when the chat's own line "Stopped" doesn't offer it
const goes = computed(() => !on.value && !p.past && n.value.stopped > 0 && p.c.status === "idle" && !p.c.cut);
const key = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...root.value.querySelectorAll(".pn:not(:disabled)")]; l[(l.indexOf(e.target) + d + l.length) % l.length].focus(); };
</script>
<template>
  <section ref="root" class="ags" :class="{ on }" :aria-label="many(it.list.length, 'agent')">
    <div v-if="on" class="ar hd"><span class="tt" role="status">{{ many(it.list.length, "agent") }}<span v-if="n.ok" class="s3">, {{ n.ok }} done</span></span><span class="tm" aria-hidden="true">{{ all ? time(all) : "" }}</span><span class="st"><button class="btn q" title="Stop all agents. What they did stays" @click="A.stopAgents(c.id)">Stop</button></span></div>
    <div v-else class="ar end"><button class="row w" :aria-expanded="open" @click="his = !open"><span class="ell">{{ said(it, Math.max(1, all)) }}</span><Ic :n="open ? 'chevron' : 'right'" :s="12" /></button><span class="sp" /><button v-if="goes" class="btn" @click="A.goAgents(c.id)">Continue</button></div>
    <template v-if="open"><div v-for="x in it.list" :key="x.chat || x.t" class="ar ag hidhost"><i class="slash" :class="SLASH[x.state]" /><button class="pn ell" :disabled="!x.chat" :data-agent="x.chat || undefined" :title="[x.t, nameOf(x.model)].filter(Boolean).join(', ')" :aria-label="`${x.t}, ${word(x)}`" @click="A.openAgent(c.id, x.chat)" @keydown="key">{{ x.t }}</button><span class="wd ell" :class="{ wait: x.state === 'ask', bad: x.state === 'err' }" :title="x.state === 'err' ? word(x) : undefined">{{ word(x) }}</span><span class="tm" aria-hidden="true">{{ clock(x) }}</span><span v-if="on" class="st"><button v-if="/^(run|ask|wait)$/.test(x.state)" class="btn q hid" :title="`Stop only ${x.t}`" :aria-label="`Stop ${x.t}`" @click="A.stopAgents(c.id, x.chat)">Stop</button></span></div></template>
  </section>
</template>
<style scoped>
/* one grid for all lines: every column stands under the one above, as wide as its longest word, a long name is cut */
.ags{display:grid;grid-template-columns:auto fit-content(38%) minmax(0,1fr) auto;margin:0 -8px;font-size:13px;line-height:20px;min-width:0}.ags.on{grid-template-columns:auto fit-content(38%) minmax(0,1fr) auto auto}
.ar{display:grid;grid-template-columns:subgrid;grid-column:1/-1;column-gap:8px;align-items:center;min-height:28px;padding:0 8px;border-radius:6px;position:relative;min-width:0}.ag{transition:background .1s}.ag:hover{background:var(--hov)}.end{display:flex}
.tt{grid-column:1/4;font-weight:500}.tt .s3{font-weight:400}.tm{color:var(--t3);text-align:right;white-space:nowrap;min-width:32px}.st{min-width:44px;display:flex;justify-content:flex-end;margin-right:-8px;position:relative}.st .btn{height:24px}.end .btn{height:24px}
.slash{margin:0 3px 0 2px;justify-self:center}.still{opacity:.45}.pn{text-align:left;line-height:28px;color:var(--t1)}.pn:disabled{opacity:1}.pn::after{content:"";position:absolute;inset:0;border-radius:6px}.pn:focus-visible{outline:none}.pn:focus-visible::after{outline:2px solid var(--accent-focus);outline-offset:-2px}.wd{color:var(--t3);padding-left:8px}.wd.wait{color:var(--wait)}.wd.bad{color:var(--bad)}
.w{width:auto;max-width:100%;margin-left:-8px;color:var(--t3)}
/* beside the code: Stop takes the place of the time while he points at the line */
@container cp (max-width:460px){.ags.on{grid-template-columns:auto fit-content(38%) minmax(0,1fr) auto}.on .tm,.on .st{grid-column:4;grid-row:1}.hd .tm{display:none}.ag .st{min-width:0}.ag:is(:hover,:focus-within):has(.st .btn) .tm{visibility:hidden}}
</style>
