<script setup>
// Agents who talk with each other (item "group"), like a group chat: who takes part, with Pause and Stop, stays in sight while it goes on;
// under it what they say, and who writes now. A long one shows its end. The chat box writes to it meanwhile (core/Composer.vue).
import { computed, h, inject, ref, watch, nextTick } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { worksWith } from "../../core/ais.js"; import { many } from "../../core/words.js"; import { colorOf } from "../../core/roles.js"; import { Ic } from "../../parts/index.js";
import Said from "./Said.vue"; import { kept } from "./kept.js"; import { begins, ended, faces, nameOf, written } from "./group.js";
const p = defineProps({ it: Object, c: Object, past: Boolean /* he wrote again since */ }), root = ref(null), on = computed(() => p.it.state === "run"), open = computed(() => on.value || p.it.state === "pause"), ctl = computed(() => open.value && !p.it.work);
const who = computed(() => faces(p.it.who)), name = (by) => nameOf(by, who.value);
// ---------- how much of it is drawn: the end. While it goes on, what is above his eyes goes in small lots, never what he reads
const LAST = p.it.work ? 6 : 20, LOT = 10, all = kept("group " + p.it.id, () => ref(false)), find = inject("find", null), from = ref(Math.max(0, p.it.list.length - LAST)), n = computed(() => p.it.list.length);
const first = computed(() => (all.value || find?.value ? 0 : Math.min(from.value, Math.max(0, n.value - LAST)))), rows = computed(() => { const l = p.it.list, a = first.value; return l.slice(a).map((m, i) => ({ m, head: !i || begins(m, l[a + i - 1]) })); });
const down = inject("down", null);
watch(n, async (now, was) => {
  if (now > was && p.it.list.at(-1)?.by === "me") nextTick(() => down?.()); if (now - first.value < LAST + LOT || first.value !== from.value) return; await nextTick();
  const to = now - LAST, last = root.value?.querySelectorAll(".gm")[to - first.value - 1], box = root.value?.closest(".sbox"); if (!last || !box || last.getBoundingClientRect().bottom < box.getBoundingClientRect().top) from.value = to;
});
const turns = computed(() => (p.it.most ? `${p.it.turns} of ${many(p.it.most, "turn")}` : p.it.turns ? many(p.it.turns, "turn") : ""));
const go = (what) => A.act("group." + what, { chat: p.c.id, item: p.it.id }), goes = computed(() => !open.value && !p.it.work && !p.past && p.c.status === "idle" && !p.c.cut /* then the chat's own line has Continue */);
const copied = ref(false); async function copy() { if (await A.copy(written(p.it))) { copied.value = true; setTimeout(() => (copied.value = false), 2000); } }
// what changes many times a second is drawn by itself, not with all the messages
const Live = () => { const l = p.it.live, f = l && who.value.get(l.by); return l ? h(Said, { t: l.t, name: name(l.by), face: f, head: true, now: l.t ? "writes" : "thinks" }) : null; };
const title = (f) => [f.t, f.does, worksWith(f.model), f.out].filter(Boolean).join(", "), mine = (f) => !!S.chats[f.chat];
</script>
<template>
  <section ref="root" class="gr" :aria-label="'Group chat' + (it.topic ? ': ' + it.topic : '')">
    <div v-if="it.topic && !it.work" class="tp">{{ it.topic }}</div><div v-else-if="it.work" class="s3 wk">Messages between the agents</div>
    <div class="bar" :class="{ ctl }"><i v-if="ctl" class="slash" :class="on ? 'run' : 'ask'" /><span class="who"><button v-for="f in who.values()" :key="f.chat || f.t" class="nm" :class="{ out: f.out }" :disabled="!mine(f)" :title="title(f)" @click="A.openAgent(c.id, f.chat)"><Ic :n="f.sign" :s="12" :style="{ color: colorOf(f.color) }" /><span class="ell">{{ f.t }}</span></button></span><span class="sp" />
      <template v-if="ctl"><span class="s3 tn">{{ turns }}</span><button v-if="on" class="btn q" title="Who speaks now finishes, then nobody goes on" @click="go('pause')">Pause</button><button v-else class="btn" @click="go('go')">Go on</button><button class="btn q" title="End the conversation" @click="go('stop')">Stop</button></template></div>
    <button v-if="first" class="btn q more" :aria-expanded="false" @click="all = true">Show all {{ n }} messages</button><button v-else-if="all && n > LAST" class="btn q more" :aria-expanded="true" @click="all = false; from = n - LAST">Show only the end</button>
    <div class="ms" :class="{ lots: n - first > 60 }" role="log" aria-live="polite" aria-label="What they say"><Said v-for="r in rows" :key="r.m.id" :t="r.m.t" :at="r.m.at" :me="r.m.by === 'me'" :name="name(r.m.by)" :face="who.get(r.m.by)" :to="r.m.to && r.m.to !== r.m.by ? name(r.m.to) : ''" :head="r.head" /></div>
    <div class="lv" aria-live="off"><Live /></div>
    <div v-if="ctl && !on" class="s2 ln" role="status">Paused. {{ it.why }}</div>
    <div v-else-if="!open && !it.work" class="ln end"><span class="s3" role="status">{{ ended(it) }}</span><button v-if="goes" class="btn q" title="They talk on" @click="go('go')">Go on</button><button v-if="n" class="btn q" title="Copy the whole conversation" @click="copy">{{ copied ? "Copied" : "Copy" }}</button></div>
  </section>
</template>
<style scoped>
.gr{min-width:0;padding-top:8px}.tp{font-weight:500;margin-bottom:4px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
/* in sight as long as it goes on: over the messages, on the surface of the chat. 24 px: the space above the talk (Stream .sbox) */
.bar{display:flex;align-items:center;gap:8px;min-height:36px;font-size:13px;line-height:20px;min-width:0}.bar.ctl{position:sticky;top:-24px;z-index:3;background:var(--work);box-shadow:0 1px var(--line)}.bar .slash{margin:0 1px 0 4px}.bar .btn{height:24px}.bar .btn+.btn{margin-left:-4px}
.who{display:flex;align-items:center;gap:4px;min-width:0;margin-left:-6px}.ctl .who{margin-left:0}.nm{display:flex;align-items:center;gap:6px;min-width:0;height:24px;padding:0 6px;border-radius:6px;color:var(--t2)}.nm:disabled{opacity:1}.nm:not(:disabled):hover{background:var(--hov);color:var(--t1)}.nm.out{opacity:.45}
.lv:has(.gm){padding-top:6px}.tn{white-space:nowrap}@container cp (max-width:460px){.tn{display:none}}
.wk{font-size:13px;line-height:20px}.more{height:24px;font-size:12px;color:var(--t3);margin:8px 0 0 -8px}.ms{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}/* hundreds: those out of sight are neither laid out nor painted */.lots :deep(.gm){content-visibility:auto;contain-intrinsic-size:auto 80px}.ln{font-size:13px;line-height:20px;margin-top:12px}.end{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.end .btn{height:24px;font-size:12px;color:var(--t3)}.end span{margin-right:4px}
</style>
