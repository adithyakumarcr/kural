<script setup>
// One agent of a split: a slash, its name, one word. A click opens its chat. Trouble stands in the same row, with its two answers. Owner: agents
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { count } from "../../core/diff.js"; import { Ic } from "../../parts/index.js";
const p = defineProps({ c: Object, it: Object, p: Object, plan: Boolean }), x = computed(() => p.p), on = computed(() => p.it.state === "working"), rest = computed(() => p.it.state === "stop");
const slash = computed(() => (p.plan ? "" : { run: on.value && !p.it.held ? "run" : "", ask: "ask", fail: "bad", dead: "bad", done: "done" }[x.value.state] || (on.value && A.cut(x.value) ? "ask" : ""))), dep = computed(() => x.value.after && p.it.parts.find((y) => y.n === x.value.after));
const files = computed(() => x.value.files.filter((f) => S.files[p.c.project]?.[f])), word = computed(() => {
  const s = x.value.state; if (s === "done") return p.it.state === "done" ? (files.value.length ? `${files.value.length} ${files.value.length > 1 ? "files" : "file"}` : "nothing changed") : "done"; if (s === "ask") return "needs you"; if (s === "stopped") return A.cut(x.value) ? "stopped by itself" : "stopped"; if (/fail|dead/.test(s)) return x.value.why;
  if (rest.value) return "stopped"; if (p.it.held) return "waits"; if (s === "run") return x.value.busy ? "testing" : "working";
  return dep.value && dep.value.state !== "done" ? (dep.value.state === "stopped" ? `waits for ${dep.value.n}, which is stopped` : `after ${dep.value.n}`) : x.value.last ? "at the end, asks first" : "waits";
});
const where = computed(() => [x.value.repo, x.value.after && `after ${x.value.after}`, x.value.last && "at the end, asks first"].filter(Boolean).join(", "));
const sums = computed(() => (p.it.state === "done" ? files.value.reduce((a, f) => { const y = S.files[p.c.project][f], n = count(y.base, y.text); return [a[0] + n.add, a[1] + n.rem]; }, [0, 0]) : null));
const open = () => x.value.chat && A.openChat(x.value.chat, S.page === "code" ? "code" : "chat");
</script>
<template>
  <div v-if="plan" class="pr"><i class="slash" /><span class="pn">{{ x.n }}</span><span class="s3 wh">{{ where }}</span>
    <div v-if="it.details" class="det s3"><span v-if="A.fileList(it, x).length" class="mono">{{ A.fileList(it, x).join(", ") }}</span><span>{{ x.check ? "Check: " : "No check" }}<span v-if="x.check" class="mono">{{ x.check }}</span></span></div></div>
  <div v-else class="pr act hidhost" :class="{ tr: /fail|dead|stopped/.test(x.state) }"><i class="slash" :class="slash" /><button class="pn ell" :title="'Open the chat of ' + x.n" @click="open">{{ x.n }}</button><span class="wh" :class="/fail|dead/.test(x.state) ? 'bad' : 's3'">{{ word }}<template v-if="sums"><span v-if="sums[0]" class="good"> +{{ sums[0] }}</span><span v-if="sums[1]" class="bad"> −{{ sums[1] }}</span></template></span>
    <span v-if="on && /fail|dead/.test(x.state)" class="end"><button class="btn" @click="A.answerPart(c, x, 'ag-again'), A.focusBox(true)">Try again</button><button class="btn" @click="A.answerPart(c, x, 'ag-out'), A.focusBox(true)">Leave it out</button></span>
    <span v-else-if="on && x.state === 'stopped'" class="end"><button class="btn" @click="A.answerPart(c, x, 'ag-on'), A.focusBox(true)">Continue</button><button class="btn" @click="A.answerPart(c, x, 'ag-out'), A.focusBox(true)">Leave it out</button></span>
    <span v-else-if="on && /run|ask|wait/.test(x.state) && it.parts.length > 1" class="end"><button class="btn q hid" :title="'Stop only ' + x.n" @click="A.stopPart(c, x), A.focusBox(true)">Stop</button></span><Ic class="go" n="right" :s="12" /></div>
</template>
<style scoped>
.pr{position:relative;display:grid;grid-template-columns:8px minmax(104px,168px) minmax(0,1fr) auto 12px;align-items:center;column-gap:8px;min-height:28px;padding:0 8px;border-radius:6px;transition:background .1s}.act:hover{background:var(--hov)}.slash{margin:0 0 0 2px}
.pn{text-align:left}button.pn{line-height:28px}button.pn::after{content:"";position:absolute;inset:0;border-radius:6px}button.pn:focus-visible{outline:none}button.pn:focus-visible::after{outline:2px solid var(--accent-focus);outline-offset:-2px}
.wh{min-width:0;padding:4px 0}.end{position:relative;display:flex;gap:8px;grid-column:4}.go{grid-column:5;color:var(--t3);opacity:0}.act:hover .go,.act:focus-within .go{opacity:1}.act:hover button.pn{text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}.tr{padding-block:4px}.tr .end{grid-column:4/-1}.tr .go{display:none}.end .hid{height:24px;margin-right:-4px}.det{grid-column:2/-1;display:grid;gap:0;padding:0 0 8px;overflow-wrap:anywhere}
@container split (max-width:460px){.pr{grid-template-columns:8px minmax(0,auto) minmax(0,1fr) auto 12px}.tr .end{grid-column:2/-1;padding-bottom:4px}}
</style>
