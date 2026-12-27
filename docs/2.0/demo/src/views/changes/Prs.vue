<script setup>
// What became of a commit, one line per repo: pull request, pipeline, or why it did not go out. Stands in the chat. it = {k: "prs", branch, list: [{repo, n, state, text}]}
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js";
const p = defineProps({ it: Object, chat: Object, c: Object }), c = computed(() => p.chat || p.c || S.chats.find((x) => x.items.includes(p.it)) || {}), here = computed(() => p.it.list.filter((x) => x.state === "committed" || x.state === "pushed").length), busy = computed(() => p.it.list.some((x) => x.state === "busy"));
// the same trouble in several repos (signed out, offline, disk full) is said once. What waits goes on by itself
const WAITS = { signin: "No pull requests without Azure DevOps.", offline: "The rest goes on when the internet is back.", disk: "The rest goes on when there is room on the disk.", git: "The rest goes on when Git is there." };
const all = computed(() => { const l = p.it.list.filter((x) => x.state === "refused" && WAITS[x.why]), w = l[0]?.why; return l.length > 1 && l.every((x) => x.why === w) ? { l, t: WAITS[w], b: w === "signin" ? "Sign in" : "" } : null; });   // what is wrong stands above the chat box already, with its button
const once = (x) => all.value?.l.includes(x), again = () => A.actionsOf(c.value, p.it, all.value.l[0])[0]?.[1]();
const said = (x) => (once(x) ? (x.why === "signin" ? "pushed" : x.todo ? "not committed" : "not pushed") : x.text || A.stateText[x.state] || x.state), bad = (x) => !once(x) && (x.state === "failed" || x.state === "refused"), acts = (x) => (once(x) || (x.state === "refused" && /^(disk|git|offline)$/.test(x.why)) ? [] : A.actionsOf(c.value, p.it, x));
</script>
<template>
  <div class="prs"><div class="t14">Committed to {{ it.branch }}</div>
    <div class="ls" role="list"><div v-for="x in it.list" :key="x.repo" class="ln" role="listitem"><span class="rp">{{ x.repo }}</span><button v-if="x.n" class="link" title="Read its text" @click="S.dialog = { name: 'pr', chat: c.id, it: it.id, repo: x.repo }">pull request {{ x.n }}</button><span class="st" :class="[bad(x) ? 'bad' : 's3', { wd: !x.n }]" role="status">{{ said(x) }}</span><span v-if="acts(x).length" class="do"><button v-for="[t, run] in acts(x)" :key="t" class="btn" :class="{ q: t === 'Open log' }" :disabled="c.status === 'run'" @click="run">{{ t }}</button></span></div></div>
    <div v-if="all" class="flex once"><span :class="all.b ? 'bad' : 's2'">{{ all.t }}</span><button v-if="all.b" class="btn" :disabled="c.status === 'run'" @click="again">{{ all.b }}</button></div>
    <div v-if="here && !busy && c.id" class="flex"><button class="btn" @click="A.sendOn(c, it)">{{ here > 1 ? `Open ${here} pull requests` : "Open a pull request" }}</button><button v-if="A.canUndo(c, it)" class="btn q" @click="A.undoCommits(c, it)">Undo {{ here > 1 ? "commits" : "commit" }}</button></div></div>
</template>
<style scoped>
.prs{display:grid;gap:8px;font-size:13px;line-height:20px;container:prs/inline-size}.ls{display:grid;grid-template-columns:auto auto auto minmax(0,1fr);gap:0 16px;align-items:center}.ln{display:contents}.ln>*{min-height:28px;display:flex;align-items:center}.rp{grid-column:1}.link{grid-column:2;justify-self:start;min-height:0}.st{grid-column:3}.st.wd{grid-column:2/4}.do{grid-column:4;gap:4px}.once{gap:4px 12px;flex-wrap:wrap}
@container prs (max-width:520px){.ls{grid-template-columns:auto auto minmax(0,1fr);column-gap:12px}.st.wd{grid-column:2/-1}.do{grid-column:2/-1;margin-bottom:8px}}
</style>
