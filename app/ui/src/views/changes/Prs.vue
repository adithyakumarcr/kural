<script setup>
// What became of a commit, one line per repo: pull request, or why it did not go out. Stands in the chat. it = {k: "prs", branch, what, list: [{repo, state, text, why, n, url, id, out, note, can}]}
import { computed, reactive, ref } from "vue"; import { repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { web } from "./state.js"; import { kept } from "../chat/kept.js";
const p = defineProps({ it: Object, c: Object }), open = kept("prs " + p.it.id, () => reactive({})), doing = ref(false);
// only the newest commit has buttons: what an old row could still do has been done since, or not
const now = computed(() => p.c?.items.findLast((i) => i.k === "prs")?.id === p.it.id), busy = computed(() => doing.value || p.it.list.some((x) => /^(wait|busy)$/.test(x.state)) || p.c?.status === "run"), bad = (x) => x.state === "failed" || x.state === "refused";
const TEXT = { wait: "waits", busy: "", committed: "committed", pushed: "pushed", review: "in review" };
// the same trouble in several repos (signed out, offline, no name in Git) is said once
const once = computed(() => { const l = p.it.list.filter(bad); return l.length > 1 && l[0].text && l.every((x) => x.text === l[0].text && !x.out?.length) ? l : null; }), said = (x) => (once.value?.includes(x) ? (x.id ? "not pushed" : "not committed") : x.text || TEXT[x.state] || ""), up = (t) => t[0].toUpperCase() + t.slice(1);
const here = computed(() => (now.value ? p.it.list.filter((x) => x.state === "committed" && x.id) : [])), can = computed(() => (now.value ? p.it.list.filter((x) => (x.state === "committed" && x.id && x.can) || (x.state === "pushed" && x.can === "pr")) : [])), what = computed(() => (can.value.some((x) => x.can === "pr") ? "pr" : "push")), go = computed(() => can.value.filter((x) => what.value === "push" || x.can === "pr"));
// "Committed to" only when there is such a commit (tester 4C7)
const head = computed(() => { const l = p.it.list; return l.some((x) => x.id) ? `Committed to ${p.it.branch}` : l.length && l.every((x) => x.state === "committed") ? "Nothing new to commit" : `Commit to ${p.it.branch}`; });
/** One repo after another. The first that is refused says why, the others are still tried. */
async function each(l, name, more = {}) { if (doing.value) return; doing.value = true; try { for (const repo of l.map((x) => x.repo)) await A.act(name, { id: p.c.id, item: p.it.id, repo, ...more }); } finally { doing.value = false; } }
const again = (l) => each(l, "commit.again"), on = () => each(go.value, "commit.again", { what: what.value }), back = () => each(here.value, "commit.takeBack");
</script>
<template>
  <div class="prs"><div class="t14">{{ head }}</div>
    <div class="ls" role="list"><template v-for="x in it.list" :key="x.repo"><div class="ln" role="listitem"><span class="rp ell" :title="repoName(x.repo)">{{ repoName(x.repo) }}</span><a v-if="x.url" class="link" :href="x.url" target="_blank" rel="noreferrer" @click.prevent="web(x.url)">pull request {{ x.n || "" }}</a><span class="st" :class="[bad(x) && !once ? 'bad' : 's3', { wd: !x.url }]" role="status">{{ said(x) }}</span>
        <span v-if="x.out?.length || (now && bad(x) && !once)" class="do"><button v-if="now && bad(x) && !once" class="btn" :disabled="busy" @click="again([x])">Try again</button><button v-if="x.out?.length" class="btn q" :aria-expanded="!!open[x.repo]" @click="open[x.repo] = !open[x.repo]">{{ open[x.repo] ? "Hide log" : "Show log" }}</button></span></div>
      <pre v-if="open[x.repo] && x.out?.length" class="out mono">{{ x.out.join("\n") }}</pre><p v-if="x.note" class="s3 out">{{ x.note }}</p></template></div>
    <div v-if="once" class="flex once"><span class="bad">{{ up(once[0].text) }}</span><button v-if="now" class="btn" :disabled="busy" @click="again(once)">Try again</button></div>
    <div v-if="(go.length || here.length) && !busy && c?.id" class="flex"><button v-if="go.length" class="btn" @click="on">{{ what === "push" ? "Push" : go.length > 1 ? `Open ${go.length} pull requests` : "Open a pull request" }}</button><button v-if="here.length" class="btn q" :class="{ mr: !go.length }" @click="back">Undo {{ here.length > 1 ? "commits" : "commit" }}</button></div></div>
</template>
<style scoped>
.prs{display:grid;gap:8px;font-size:13px;line-height:20px;container:prs/inline-size}.ls{display:grid;grid-template-columns:fit-content(45%) auto auto minmax(0,1fr);gap:0 16px;align-items:center}.ln{display:contents}.ln>*{min-height:28px;display:flex;align-items:center}.ln>.rp{grid-column:1;display:block;line-height:28px}.link{grid-column:2;justify-self:start;min-height:0}.st{grid-column:3;overflow-wrap:anywhere}.st.wd{grid-column:2/4}.do{grid-column:4;gap:4px}.mr{margin-left:-8px}.once{gap:4px 12px;flex-wrap:wrap}
.out{grid-column:1/-1;margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}pre.out{padding:8px;border-radius:6px;background:var(--fill);max-height:240px;overflow:auto}
@container prs (max-width:520px){.ls{grid-template-columns:fit-content(45%) auto minmax(0,1fr);column-gap:12px}.st.wd{grid-column:2/-1}.do{grid-column:2/-1;margin-bottom:8px}}
</style>
