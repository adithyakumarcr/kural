<script setup>
// The rules of a project (Manage project), or those for every project (Settings > AI; all). One sentence and Return makes one. A click on a
// rule opens the rest: when it holds, who has it, its file. What came with the folder and he hasn't seen yet stands above and doesn't count.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"; import { S, project, repoName } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import { many } from "../core/words.js"; import { WHEN, holds, whose, who } from "../core/rules.js";
const p = defineProps({ all: Boolean, title: { type: String, default: "Rules" } }), pid = computed(() => (p.all ? "" : S.projectId)), at = computed(() => (pid.value ? { project: pid.value } : {}));
const got = ref({ list: [], closed: [], files: [], long: 0 }), there = ref(false); let asked = 0, going = null;
/** Done when the newest list is on the page, also when somebody asked again meanwhile. */
const load = () => { const n = ++asked; return (going = A.call("rules.list", at.value).then((r) => { if (n !== asked) return going; if (r.ok) { got.value = r; there.value = true; } })); };
onMounted(load); watch([() => S.rules.n, pid], load);

// ---------- a new one
const text = ref(""), field = ref(null), root = ref(null), LAST = "kural.rulesFor";
const last = () => { try { return localStorage.getItem(LAST) === "team" ? "team" : "me"; } catch { return "me"; } }, first = () => (project.value.repos || []).find((r) => r.trust === "yes" && !r.missing)?.id || "";
const to = ref({ who: "me", repo: "" }), fresh = () => (to.value = p.all ? { who: "every", repo: "" } : last() === "team" && first() ? { who: "team", repo: first() } : { who: "me", repo: "" }); fresh(); watch(pid, () => { keepAll(); fresh(); open.value = ""; find.value = ""; there.value = whole.value = false; });
const choose = (w, repo) => { to.value = { who: w, repo }; if (w !== "every") try { localStorage.setItem(LAST, w); } catch { /* no store */ } nextTick(() => field.value?.focus()); };
const made = ref("");
// (the field is free at once: a second Return makes no second rule, and the next sentence can be written already)
async function add() { const t = text.value.trim(); if (!t) return; text.value = ""; field.value?.focus(); const r = await A.act("rules.add", { ...at.value, t, who: to.value.who, repo: to.value.repo }); if (!r.ok) return (text.value ||= t); find.value = ""; made.value = r.id; await load(); nextTick(() => row(r.id)?.scrollIntoView({ block: "nearest" })); }
// sent here from a chat or the search box
const jump = () => { const w = S.rulesAt; if (!w || p.all) return; S.rulesAt = null; if (w.text) text.value = w.text; nextTick(() => { root.value?.scrollIntoView({ block: "start" }); field.value?.focus({ preventScroll: true }); }); };
onMounted(jump); watch(() => S.rulesAt?.n, jump);
const found = () => { if (p.all && S.settingsFind?.row === "Your rules in every project") setTimeout(() => field.value?.focus({ preventScroll: true }), 120); }; onMounted(found); watch(() => S.settingsFind?.n, found);      // Settings brings the heading into sight, the keyboard belongs in the field

// ---------- the list. The ones for every project stand in Settings; here a line says that they count
const find = ref(""), mine = computed(() => { const l = got.value.list.filter((r) => p.all || r.who !== "every"), own = l.filter((r) => r.who !== "team").reverse(), team = l.filter((r) => r.who === "team"); return [...own, ...team.filter((r) => r.id === made.value), ...team.filter((r) => r.id !== made.value)]; }),      // the newest first: it stands under the field where he wrote it
  every = computed(() => (p.all ? 0 : got.value.list.filter((r) => r.who === "every" && r.on).length));
const news = computed(() => mine.value.filter((r) => r.state && r.on)), rest = computed(() => mine.value.filter((r) => !(r.state && r.on))), many8 = computed(() => rest.value.length > 8);
const FEW = 8, whole = ref(false), more = computed(() => !whole.value && many8.value && !find.value.trim());      // forty are a long page: eight, and the rest at a click
const rows = computed(() => { const q = find.value.trim().toLowerCase(), l = many8.value && q ? rest.value.filter((r) => `${r.t} ${r.name} ${holds(r)}`.toLowerCase().includes(q)) : more.value ? rest.value.filter((r, i) => i < FEW || r.id === open.value || r.id === made.value) : rest.value, both = l.some((r) => r.who === "team"); let cap = ""; return l.map((r) => { const c = both ? (r.who === "me" ? "Only me" : "The team") : "", x = { r, cap: c === cap ? "" : c }; cap = c; return x; }); });
const line = (t) => (/^#+ +(\S.*)/.exec(t)?.[1] || t.replace(/^\s*([-*]|\d+[.)])\s+/gm, "")).replace(/\s+/g, " ").trim();      // a long one with a heading: the heading. A list: its words

// ---------- one of them
const open = ref(""), row = (id) => root.value?.querySelector(`[data-r="${CSS.escape(id)}"]`), flip = (r) => { made.value = ""; open.value = open.value === r.id ? "" : r.id; if (open.value) nextTick(() => row(r.id)?.scrollIntoView({ block: "nearest" })); };
// one after the other: what he changes at once (the words, then the menu) builds on what the change before left. A rule that moved has another id
let turn = Promise.resolve(); const moved = {};
function set(r, o, sum, where = at.value) {
  const first = r.id; if ("on" in o) r.on = o.on;
  return (turn = turn.then(async () => { const id = moved[first] || first, now = got.value.list.find((x) => x.id === id), saw = sum || now?.sum, x = await A.act("rules.set", { ...where, id, set: { ...o, ...(saw && !("on" in o) ? { sum: saw } : {}) } }); if (x.ok && x.id !== id) { moved[first] = moved[id] = x.id; if (open.value === id) open.value = x.id; } await load(); if (x.ok && x.id !== id) nextTick(() => row(x.id)?.scrollIntoView({ block: "nearest" })); return x; }));
}
// What he is writing is his until it is kept: the list may be drawn again under his hands, and the page may be closed in the middle of a word
const draft = ref({}), wrote = (r, k, e) => { const d = draft.value; d[`${r.id} ${k}`] = { r, k, where: at.value /* another project may be in front when it is kept */, v: e.target.value, sum: d[`${r.id} ${k}`]?.sum || r.sum }; }, drop = (r, k) => { delete draft.value[`${r.id} ${k}`]; };
async function keep(r, k) { const d = draft.value[`${r.id} ${k}`], v = d?.v.trim(); if (!d) return; if (!v || (k === "t" && v === r.t)) return drop(r, k); if (k === "x") { drop(r, k); return extra(r, v, d.where); } const x = await set(r, { t: v }, d.sum, d.where); if (x.ok) { if (draft.value[`${r.id} t`]?.v === d.v) drop(r, k); } else d.sum = ""; }
const keepAll = () => { for (const { r, k } of Object.values(draft.value)) keep(r, k); }; onBeforeUnmount(keepAll);
const enter = (r, e) => { if (e.shiftKey || e.isComposing || e.target.value.includes("\n")) return; e.preventDefault(); keep(r, "t"); flip(r); nextTick(() => row(r.id)?.querySelector(".hd")?.focus()); };      // one sentence: Return is done. In a longer text it is a new line
// a way of holding that needs a word more is only kept once he has written it
const wants = ref(""), when = (r) => (wants.value.startsWith(`${r.id} `) ? wants.value.slice(r.id.length + 1) : r.when);
const whens = (r) => Object.entries(WHEN).map(([id, [t, s]]) => ({ t, s, on: when(r) === id, run: () => { const need = id === "files" ? !r.globs.length : id === "fits" ? !r.about : false; wants.value = need ? `${r.id} ${id}` : ""; if (!need) set(r, { when: id }); else nextTick(() => root.value?.querySelector(".need input")?.focus()); } }));
const extra = (r, v, where) => { const k = when(r); if (k !== "files" && k !== "fits") return; wants.value = ""; if (v === word1(r, k) && r.when === k) return; set(r, k === "files" ? { when: k, globs: v } : { when: k, about: v }, "", where); };
async function remove(r) { open.value = ""; const x = await A.act("rules.remove", { ...at.value, id: r.id }); if (x.ok) A.toast(r.who === "team" ? "The rule and its file are gone." : "The rule is gone.", () => A.act("rules.back", { id: r.id })); await load(); field.value?.focus({ preventScroll: true }); }
const word1 = (r, k) => (k === "files" ? r.globs.join(", ") : r.about);
const seen = (l, use) => A.act("rules.seen", { project: pid.value, list: l.map((r) => ({ id: r.id, sum: r.sum })), use }).then(load).then(() => nextTick(() => (root.value?.querySelector(".nw .btn") || field.value)?.focus({ preventScroll: true })));      // (the button he pressed is gone: the keyboard stays with the rules)
const leave = (r) => { drop(r, "t"); drop(r, "x"); wants.value = ""; flip(r); nextTick(() => row(r.id)?.querySelector(".hd")?.focus()); };
</script>
<template>
  <section ref="root" aria-label="Rules" class="grp rules"><div class="h2r"><h2 class="h2">{{ title }}</h2></div>
    <p class="s2 say">{{ all ? "What Kural should always do, whatever you work on. Write it as you would say it." : "What always holds in this project. Write it as you would say it, and Kural follows it in every chat here." }}</p>
    <form class="new" @submit.prevent="add"><input ref="field" v-model="text" class="field grow" :placeholder="all ? 'Answer in short sentences' : 'Always write tests with pytest'" :aria-label="all ? 'A new rule for every project' : 'A new rule'" maxlength="20000" /><Menu v-if="!all" name="rulefor" title="Who has this rule" right :width="300" :items="whose(to, choose)">{{ who(to) }}<Ic n="chevron" :s="12" /></Menu><button class="btn" :disabled="!text.trim()">Add</button></form>

    <div v-if="news.length" class="news" role="status"><p><b>{{ many(news.length, "rule") }} came with the folder.</b> <span class="s2">Kural follows {{ news.length > 1 ? "them" : "it" }} once you have read {{ news.length > 1 ? "them" : "it" }}.</span></p><div v-if="news.length > 1" class="do all"><button class="btn" @click="seen(news, true)">Use all {{ news.length }}</button><button class="btn q" @click="seen(news, false)">Use none</button></div>
      <div v-for="r in news" :key="r.id" class="nw"><div class="s3 sm ell">{{ repoName(r.file) }}{{ r.state === "changed" ? ", changed" : ", new" }} · {{ holds(r) }}</div><pre class="scroll" tabindex="0">{{ r.t }}</pre><div class="do"><button class="btn" :aria-label="`Use it: ${r.name}`" @click="seen([r], true)">Use it</button><button class="btn q" :aria-label="`Don’t use it: ${r.name}`" @click="seen([r], false)">Don’t use it</button></div></div></div>

    <input v-if="many8" v-model="find" class="field srch" :placeholder="`Find in ${rest.length} rules`" aria-label="Find a rule" spellcheck="false" @keydown.esc="find && ($event.stopPropagation(), (find = ''))" />
    <template v-for="{ r, cap } in rows" :key="r.id"><div v-if="cap" class="cap gc">{{ cap }}</div>
      <div class="unf" :data-r="r.id" :class="{ fresh: made === r.id }"><div class="set"><button type="button" class="hd" :aria-expanded="open === r.id" @click="flip(r)"><span class="tx" :class="{ s3: !r.on, ell: open !== r.id || r.t.length > 90 }">{{ line(r.t) }}</span><small class="ell">{{ holds(r) }}</small><Ic n="chevron" :s="12" :class="{ up: open === r.id }" /></button><button type="button" class="sw" :class="{ on: r.on }" role="switch" :aria-checked="r.on" :aria-label="`Use this rule: ${line(r.t).slice(0, 80)}`" @click="set(r, { on: !r.on })" /></div>
        <div v-if="open === r.id" class="more ed"><textarea class="field" :value="draft[r.id + ' t']?.v ?? r.t" :rows="Math.min(14, Math.max(2, r.t.split('\n').length + Math.floor(r.t.length / 90)))" aria-label="The rule" maxlength="20000" @input="wrote(r, 't', $event)" @blur="keep(r, 't')" @keydown.enter="enter(r, $event)" @keydown.esc.stop.prevent="leave(r)" />
          <div class="opt"><span class="s2">Holds</span><span class="flex wr"><Menu :name="'rw' + r.id" title="When it holds" :width="280" :items="whens(r)">{{ WHEN[when(r)][0] }}<Ic n="chevron" :s="12" /></Menu><label v-if="when(r) === 'files' || when(r) === 'fits'" class="need grow"><input :key="when(r)" class="field" :value="draft[r.id + ' x']?.v ?? word1(r, when(r))" :placeholder="when(r) === 'files' ? '*.py, src/**' : 'a new page, or a change of the database'" :aria-label="when(r) === 'files' ? 'For files like' : 'It fits when the work is'" spellcheck="false" maxlength="300" @input="wrote(r, 'x', $event)" @blur="keep(r, 'x')" @keydown.enter="$event.target.blur()" @keydown.esc.stop.prevent="leave(r)" /></label><span v-if="when(r) === 'named'" class="s3">Write @{{ r.name }} in a message</span></span></div>
          <div v-if="!all" class="opt"><span class="s2">For</span><span class="flex wr"><Menu :name="'ro' + r.id" title="Who has this rule" :width="300" :items="whose(r, (w, repo) => set(r, { who: w, repo }))">{{ who(r) }}<Ic n="chevron" :s="12" /></Menu></span></div>
          <div v-if="r.file" class="opt"><span class="s2">File</span><span class="flex wr"><button v-if="S.app" class="btn q ell" title="Open it in Code" @click="A.openFile(r.file)">{{ repoName(r.file) }}</button><span v-else class="ell">{{ repoName(r.file) }}</span></span></div>
          <div class="opt"><span /><button class="btn q rm" @click="remove(r)">Remove</button></div></div></div></template>
    <button v-if="more" class="btn q lots" @click="whole = true">Show all {{ rest.length }}</button>
    <p v-if="many8 && !rows.length" class="s3 np">No rule with these words.</p>

    <p v-if="got.long" class="s2 after" role="status">{{ got.cut ? "Together these rules are longer than Kural can pass on. The last ones are left out: turn some off or make them shorter." : `Together these rules have about ${Math.round(got.long / 600) * 100} words, and every chat begins with them. The shorter they are, the better they are followed.` }}</p>
    <template v-if="!all"><div v-for="f in got.files" :key="f.repo + f.f" class="set"><span>{{ f.f }}<small>{{ project.repos?.length > 1 ? `In ${repoName(f.repo)}. ` : "" }}Claude and ChatGPT follow it, too.</small></span><button v-if="S.app" class="btn q" :aria-label="`Open ${f.f} in ${repoName(f.repo)}`" @click="A.openFile(`${f.repo}/${f.f}`)">Open</button></div>
      <div v-for="x in got.closed" :key="x.repo" class="set"><span>{{ many(x.n, "rule") }} in {{ repoName(x.repo) }}<small>{{ x.n > 1 ? "They count" : "It counts" }} once you trust the authors of this folder.</small></span><button class="btn" :aria-label="`Trust ${repoName(x.repo)} for its rules`" @click="S.dialog = { name: 'trust', project: pid, repo: x.repo }">Trust</button></div>
      <div v-if="every" class="set"><span class="s2">{{ many(every, "rule") }} for every project {{ every === 1 ? "holds" : "hold" }} here as well</span><button class="btn q" @click="A.settingsRow('AI', 'Your rules in every project')">Show</button></div>
      <div v-else-if="there && !rest.length && !news.length" class="s3 after">You can also turn a message into one: point at it in the chat and choose Make it a rule.</div></template>
  </section>
</template>
<style scoped>
.rules{scroll-margin-top:12px}.say{margin:0 0 8px;text-wrap:pretty}.new{display:flex;gap:4px;align-items:center;margin-bottom:8px}.new .field{height:32px}.new .mroot{flex:none;max-width:45%}.new .btn:last-child{height:32px}
.hd{display:grid;grid-template-columns:minmax(0,1fr) 12px;column-gap:12px;text-align:left;margin:-4px 0 -4px -8px;padding:4px 8px;border-radius:6px;min-width:0;flex:1}.hd>.ci{grid-area:1/2/3/3;align-self:center;color:var(--t3)}.hd>small{grid-row:2}.hd:hover>.ci{color:var(--t1)}.hd:hover .tx{color:var(--t1)}.fresh{animation:none}.fresh>.set{margin:0 -8px;padding-left:8px;padding-right:8px;border-radius:6px}.tx{overflow-wrap:anywhere}.cap.gc{padding:16px 0 4px}.srch{width:100%;margin:8px 0}
.ed{display:grid;gap:8px}.opt{display:grid;grid-template-columns:56px minmax(0,1fr);gap:8px;align-items:center;min-height:28px}.wr>.mroot,.wr>.btn{margin-left:-8px}.opt .btn.q:not(.rm){max-width:100%}.wr{flex-wrap:wrap;min-width:0}.need{display:block;min-width:200px}.need input{width:100%}.rm{justify-self:start;margin-left:-8px;color:var(--bad)!important}
.news{border-radius:10px;background:var(--up);padding:12px 16px 16px;margin:8px 0 16px;display:grid;gap:12px}.nw{display:grid;gap:4px;min-width:0}.nw pre{margin:0;max-height:180px;padding:8px 12px;border-radius:6px;background:var(--work);white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;user-select:text}.sm{font-size:12px;line-height:16px}.do{display:flex;gap:4px;margin-top:4px}.do.all{margin:-4px 0 4px}.lots{margin:8px 0 0 -8px}
.up{transform:rotate(180deg)}.after{padding:12px 0 0;text-wrap:pretty}.np{padding:12px 0}
@media (prefers-reduced-motion:no-preference){.fresh>.set{animation:fresh 2.4s ease-out}@keyframes fresh{0%,50%{background:var(--sel)}}}
</style>
