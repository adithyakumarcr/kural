<script setup>
// A rule he asked for in the chat, or that Kural noticed: the words, and for whom. Also one to change or to remove. Nothing is kept without his click.
import { computed, ref } from "vue"; import * as A from "../../core/actions.js"; import { toKural, toRules } from "../../core/rules.js";
const p = defineProps({ it: Object, c: Object }), busy = ref(false), at = computed(() => (p.c.project ? { project: p.c.project } : {}));
async function say(yes, who) {
  if (busy.value) return; busy.value = true; const { act, rule, was } = p.it, r = await A.act("rules.answer", { chat: p.c.id, item: p.it.id, yes, ...(who ? { who } : {}) }); busy.value = false; if (!r.ok || !yes || !act) return;
  if (act === "remove") A.toast("The rule is gone.", () => A.act("rules.back", { id: rule })); else A.toast("The rule is changed.", () => A.act("rules.set", { ...at.value, id: r.id, set: { t: was } }));
}
const ASK = { change: "Change this rule?", remove: "Remove this rule?" }, ask = computed(() => ASK[p.it.act] || "Keep this as a rule?");
const to = computed(() => (p.it.to === "every" ? ["Kural Rules", toKural] : ["Rules", () => toRules()]));
const said = computed(() => { const { done, act, t, was, to: w } = p.it; return done === "yes" ? (act === "remove" ? `Rule removed: ${was}` : act === "change" ? `Rule changed: ${t}` : w === "every" ? `Kept for all projects: ${t}` : `Kept as a rule: ${t}`) : { had: `Kural follows this already: ${t}`, none: `There is no such rule: ${t}`, long: `This rule is a longer text, so you change it on its page: ${t}` }[done]; });
// the first button is what he named: Kural Rules, or this project
const keeps = computed(() => { const l = [["every", "All projects"], ...(p.c.project ? [["me", "This project"]] : [])]; return p.it.to === "every" ? l : l.reverse(); });
</script>
<template>
  <div v-if="it.done && it.done !== 'no'" class="s3 sm">{{ said }} <button class="btn q" @click="to[1]()">{{ to[0] }}</button></div>
  <div v-else-if="!it.done" class="rq" role="group" :aria-label="ask"><div class="grow"><div class="s2">{{ ask }}</div><del v-if="it.act" class="s3">{{ it.was }}</del><div v-if="it.act !== 'remove'" class="new">{{ it.t }}</div></div>
    <span class="do"><button v-if="it.act" class="btn" :disabled="busy" @click="say(true)">{{ it.act === "change" ? "Change it" : "Remove it" }}</button><template v-else><button v-for="[who, t] in keeps" :key="who" class="btn" :disabled="busy" :title="who === 'every' ? 'One of the Kural Rules: it holds in every project and every chat' : 'It holds in every chat of this project'" @click="say(true, who)">{{ t }}</button></template><button class="btn q" :disabled="busy" @click="say(false)">No</button></span></div>
</template>
<style scoped>.rq{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:8px 8px 8px 12px;border-radius:8px;background:var(--fill)}.rq .grow{flex:1 1 260px;min-width:0;overflow-wrap:anywhere}.rq del{display:block;white-space:pre-line}.do{display:flex;gap:4px}.sm{font-size:12px;line-height:24px;overflow-wrap:anywhere}.sm .btn{height:24px;font-size:12px}</style>
