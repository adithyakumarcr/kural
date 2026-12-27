<script setup>
// One message per repo, one branch, one button. While it runs: one line per repo. It takes the place of the file list, it is not a window.
import { computed, nextTick, onMounted, ref, watch } from "vue"; import { S, base, repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { V, did, plural, listed, load, goesFirst, titleOf, ask } from "./state.js";
const p = defineProps({ c: Object, sending: Boolean }), root = ref(null), plan = ref(null), err = ref(""), form = computed(() => (V.form[p.c.id] ||= { msg: {}, off: {}, branch: "", typed: "", ask: null, said: "" })), msg = computed(() => form.value.msg), off = computed(() => form.value.off), edit = ref(""), box = ref(null);
// the plan is asked again when the files change under it; his own words in the form stay. The reason of a refusal stays too, until the files are others
let n = 0; async function look() { const me = ++n, id = p.c.id, r = await ask("commit.plan", { id }); if (me !== n || id !== p.c.id) return; if (!r.ok) { err.value = r.t || "Kural can’t look at the repositories now."; return; } err.value = ""; const f = form.value; if (!f.branch || f.branch === (f.auto || "")) f.branch = r.branch; f.auto = r.branch; plan.value = r; }
watch(() => [p.c.id, p.sending, did.value.map((f) => f.path + f.v).join("\n")], ([id, , files], was) => { if (was && was[0] !== id) plan.value = null; if (was && was[0] === id && was[2] !== files) form.value.said = ""; if (!p.sending) look(); }, { immediate: true }); watch(() => S.touched[p.c.project], () => { if (!p.sending) look(); });   // the words for the change come a moment after the page
onMounted(() => nextTick(() => root.value?.focus({ preventScroll: true })));
const branch = computed({ get: () => form.value.branch, set: (v) => { form.value.branch = v; form.value.ask = null; form.value.said = ""; } }), name = computed(() => branch.value.trim()), rows = computed(() => plan.value?.repos || []), on = computed(() => rows.value.filter((r) => !r.stop && !off.value[r.repo])), text = (r) => msg.value[r.repo] ?? r.msg;
// ---------- how far it goes: only what is possible here
const HOW = [["pr", "Commit and open pull requests"], ["push", "Commit and push"], ["commit", "Commit only"]], ways = computed(() => HOW.filter(([k]) => k === "commit" || on.value.some((r) => (k === "pr" ? r.pr : r.remote)))), what = computed(() => { const l = ways.value.map((x) => x[0]), w = S.prefs.commit || plan.value?.what; return l.includes(w) ? w : w === "pr" && l.includes("push") ? "push" : w === "commit" || !w ? "commit" : l[0]; });
const has = (r) => p.c.items.some((i) => i.k === "prs" && i.branch === name.value && i.list.some((x) => x.repo === r.repo && x.state === "review")), open = computed(() => on.value.filter((r) => r.pr && !has(r))), into = computed(() => [...new Set(open.value.map((r) => r.base).filter(Boolean))].join(", ")), fresh = computed(() => name.value === plan.value?.branch && on.value.length > 0 && on.value.every((r) => r.fresh));
const label = computed(() => (what.value === "pr" && open.value.length ? `Commit and open ${open.value.length > 1 ? open.value.length + " pull requests" : "a pull request"}` : what.value === "commit" ? "Commit" : "Commit and push")), menu = computed(() => ways.value.map(([k, t]) => ({ t, on: what.value === k, run: () => A.setPrefs({ commit: k }) })));
const why = (r) => (!r.why ? "" : /^(is|stays) /.test(r.why) ? `${repoName(r.repo)} ${r.why}` : /^\S+\.\w+ /.test(r.why) ? r.why : r.why[0].toUpperCase() + r.why.slice(1));   // a file's name stays as it is
const first = (r) => r.left.map((x) => x.by).find((id) => id && titleOf(id));   // the chat that goes first
// at most one thing to say, the most important one. stop: he has to do something first
const say = computed(() => {
  if (p.c.status === "ask") return { t: "Answer the question in the chat first.", stop: true }; if (p.c.status === "run") return { t: "Kural is still working in this chat.", stop: true };
  if (form.value.said) return { t: form.value.said, tone: "bad" }; if (!name.value) return { t: "The branch needs a name.", stop: true }; const m = on.value.find((r) => !text(r).trim()); if (m) return { t: `The message for ${repoName(m.repo)} is empty.`, stop: true };
  const k = p.c.notes?.length || 0; if (k) return { t: `${plural(k, "note")} ${k > 1 ? "are" : "is"} not sent to Kural.` }; const l = on.value.flatMap((r) => r.left); if (l.length) return { t: `${listed(l.slice(0, 3).map((x) => base(x.path)))}${l.length > 3 ? ` and ${l.length - 3} more` : ""} ${l.length > 1 ? "stay" : "stays"} out.` }; return null;
});
const need = computed(() => form.value.ask && form.value.typed.trim() !== form.value.ask), stop = computed(() => !!say.value?.stop || !on.value.length || !plan.value || !!need.value);
let had = ""; const leave = (r) => { if (msg.value[r.repo] === had && had === r.msg) delete msg.value[r.repo]; edit.value = ""; };   // only looked at: it stays ours
function write(r) { msg.value[r.repo] = had = text(r); edit.value = r.repo; nextTick(() => { const b = [box.value].flat()[0]; b?.focus(); b?.setSelectionRange(b.value.length, b.value.length); fit(); }); }
const fit = () => { const b = [box.value].flat()[0]; if (b) { b.style.height = "0"; b.style.height = b.scrollHeight + 2 + "px"; } };
/** The answer can take longer than the link waits (hooks, a slow server), so the row in the chat says when it is over. */
const lastOf = (id) => S.open[id]?.items.findLast((i) => i.k === "prs"), runs = (id) => !!lastOf(id)?.list.some((x) => /^(wait|busy)$/.test(x.state));
async function go() {
  if (stop.value || V.busy[p.c.id]) return; const id = p.c.id, f = form.value, was = lastOf(id)?.id; f.said = ""; V.busy[id] = true;
  const r = await A.call("commit.run", { id, branch: name.value, what: what.value, repos: on.value.map((x) => x.repo), msgs: Object.fromEntries(on.value.map((x) => [x.repo, text(x)])), ...(f.typed.trim() ? { typed: f.typed.trim() } : {}) });
  const until = (f) => new Promise((ok) => { const off = watch(f, (v) => { if (v) { ok(); nextTick(() => off()); } }, { immediate: true }); }), old = S.open[id];
  if (r.why === "slow") await until(() => S.open[id] && lastOf(id)?.id !== was && !runs(id));
  if (r.down) await until(() => S.linked && S.open[id] && S.open[id] !== old && !runs(id));      // the host started again under it: the chat, read anew, says how far it came
  delete V.busy[id]; if (r.down && lastOf(id)?.id === was) { f.said = "Nothing was committed: Kural’s work had to start again."; look(); return; }
  if (!r.ok && r.why === "changed") { for (const x of r.paths || []) V.open[x] = true; if (V.commit === id) V.commit = ""; A.toast(r.t); await load(); S.changesAt = { path: r.path, n: Date.now() }; return; }      // back to the review, at the file that is another one now
  if (!r.ok && r.why === "ask" && r.branch) { f.ask = r.branch; f.typed = ""; nextTick(() => root.value?.querySelector("#chg-typed")?.focus()); return; } if (!r.ok && r.why !== "slow" && !r.down) { f.said = r.t || "Nothing was committed."; look(); return; }
  await nextTick(); const l = lastOf(id)?.list || [], none = l.length && l.every((x) => x.state === "refused" && !x.id); if (none) { const x = l[0]; f.said = `${repoName(x.repo)}: ${x.text}`; look(); } else { delete V.form[id]; if (V.commit === id) V.commit = ""; load(); }
}
const progress = computed(() => (runs(p.c.id) ? lastOf(p.c.id).list : on.value.map((r) => ({ repo: r.repo, text: "" }))));
</script>
<template>
  <div ref="root" class="scroll cs" tabindex="-1"><div class="form"><h2 class="t16">Commit</h2>
    <div v-if="sending" class="rn" role="status"><template v-for="x in progress" :key="x.repo"><span>{{ repoName(x.repo) }}</span><span class="s3">{{ x.text }}</span></template></div>
    <template v-else-if="err"><p class="s3">{{ err }}</p><div class="flex go"><button class="btn" @click="look()">Try again</button><button class="btn q" @click="V.commit = ''">Cancel</button></div></template>
    <template v-else-if="plan">
      <div v-for="r in rows" :key="r.repo" class="rp" :class="{ no: r.stop || off[r.repo] }"><button v-if="rows.length > 1" class="ck" :class="{ on: !r.stop && !off[r.repo] }" role="checkbox" :disabled="r.stop" :aria-checked="!r.stop && !off[r.repo]" :aria-label="`Commit ${repoName(r.repo)}`" @click="off[r.repo] = !off[r.repo]"><Ic n="check" /></button>
        <div class="grow"><div class="flex rh"><b class="nmr">{{ repoName(r.repo) }}</b><span class="s3">{{ plural(r.files.length, "file") }}</span><span class="sp" /><span v-if="r.behind && !off[r.repo]" class="s3">{{ r.behind }} behind {{ r.base }}</span></div>
          <template v-if="!r.stop && !off[r.repo]"><textarea v-if="edit === r.repo" ref="box" v-model="msg[r.repo]" class="field ms" spellcheck="false" :aria-label="`Message for ${repoName(r.repo)}`" @input="fit" @blur="leave(r)" @keydown.esc.stop.prevent="leave(r); root.focus({ preventScroll: true })" /><button v-else class="mt" title="Change the message" @click="write(r)"><span>{{ text(r).split("\n")[0] || "No message" }}</span><span v-if="text(r).includes('\n')" class="s2">{{ text(r).split("\n").slice(1).join("\n").trim() }}</span></button></template><p v-if="why(r) && !off[r.repo]" class="s3">{{ why(r) }}</p><button v-if="first(r) && !off[r.repo]" class="btn" @click="goesFirst(first(r))">Open “{{ titleOf(first(r)) }}”</button></div></div>
      <div class="where"><label for="chg-branch">Branch</label><input id="chg-branch" v-model="branch" class="field" spellcheck="false" autocomplete="off" @keydown.enter="go()" /><span class="s3">{{ fresh ? (on.length > 1 ? "new in all repos" : "new") : "" }}</span><template v-if="what === 'pr' && into"><span>Pull request into</span><span class="s2 mn">{{ into }}</span></template>
        <template v-if="form.ask"><label for="chg-typed">Type {{ form.ask }}</label><input id="chg-typed" v-model="form.typed" class="field" spellcheck="false" autocomplete="off" @keydown.enter="go()" /><span class="s3">to commit to it directly</span></template></div>
      <div v-if="say" class="say" :class="{ bad: say.tone === 'bad' }" role="status"><span>{{ say.t }}</span></div>
      <div class="flex go"><button class="btn main p" :disabled="stop" @click="go()">{{ label }}</button><Menu v-if="menu.length > 1" name="chg-how" title="More options" cls="btn mo" up :width="248" :items="menu"><Ic n="chevron" :s="12" /></Menu><button class="btn q" @click="V.commit = ''">Cancel</button></div></template></div></div>
</template>
<style scoped>
.cs{flex:1;min-width:0;container-type:inline-size}.cs:focus{outline:none}.form{width:min(100% - 32px,640px);margin:0 auto;padding:24px 0 0}h2{font-weight:500;margin-bottom:16px}.nmr{white-space:nowrap}
.rp{display:flex;gap:12px;margin-bottom:20px}.rp .ck{margin-top:6px}.rh{min-height:28px}.no b{color:var(--t3);font-weight:400}
.mt{display:grid;gap:2px;width:calc(100% + 16px);text-align:left;margin:0 -8px;padding:4px 8px;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid transparent}.mt:hover{background:var(--hov)}.ms{width:calc(100% + 16px);margin:0 -8px;padding:4px 8px;overflow:hidden}
.where{display:grid;grid-template-columns:max-content minmax(0,260px) minmax(max-content,1fr);gap:4px 12px;align-items:center;margin-top:28px;min-height:28px}.where .field{width:100%}.where>span{min-height:28px;display:flex;align-items:center;white-space:nowrap}.mn{grid-column:2/4}
.say{margin-top:20px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;min-height:28px}.go{position:sticky;bottom:0;z-index:1;background:var(--work);margin-top:8px;padding:16px 0 24px;gap:4px;flex-wrap:nowrap}.go .main{min-width:0;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto}.go :deep(.mo){padding:0 8px;width:28px}.go :deep(.mroot){position:static}.go :deep(.menu){left:0!important;right:auto!important;bottom:calc(100% - 12px)!important;max-width:100%}
.rn{display:grid;grid-template-columns:auto 1fr;gap:0 24px;line-height:28px}
@container (max-width:440px){.where{grid-template-columns:minmax(0,1fr) auto;grid-auto-flow:dense}.where .field{grid-column:1/-1}.mn{grid-column:2}}   /* in the column on Code: the name of the branch has a line of its own */
</style>
