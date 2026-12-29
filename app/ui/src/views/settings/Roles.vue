<script setup>
// "Roles": who can answer in a chat, or work as an agent. One field makes a new one: Kural writes it, he changes what he likes.
import { computed, nextTick, onMounted, ref, watch } from "vue"; import { S, project, repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import * as R from "../../core/roles.js"; import { ROLE_COLORS } from "../../core/rolecolors.js"; import { groups, nameOf } from "../../core/ais.js"; import { Ic, Seg } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue";
const f = R.form, root = ref(null), into = (s) => nextTick(() => root.value?.querySelector(s)?.focus()), top = () => nextTick(() => root.value?.closest(".scroll")?.scrollTo(0, 0));
onMounted(() => { A.call("role.look"); if (f.on && !f.role) into("[name=words]"); });
const lists = computed(() => { const l = S.roles, here = [...new Set(l.filter((r) => r.from === "project").map((r) => r.project))].sort((a) => (a === S.projectId ? -1 : 1));
  return [["Your roles", l.filter((r) => r.from === "mine")], ["Came with Kural", l.filter((r) => r.from === "kural" && !r.hidden)], ...here.map((id) => [`From ${S.projects.find((p) => p.id === id)?.name || "a project"}`, l.filter((r) => r.project === id)])].filter(([, x]) => x.length); });
const hidden = computed(() => S.roles.filter((r) => r.hidden)), kept = computed(() => R.roleOf(f.id));
const fresh = () => { R.begin(); if (f.id) return; into("[name=words]"); top(); }, edit = (r, copy) => { R.begin(r, copy); into("[name=name]"); top(); };
const tryIt = (r) => { A.back(); R.chatAs(r.id); }, look = (r) => (S.dialog = { name: "role", id: r.id });
async function save(go) { const id = await R.save(); if (!id) return into(/name|called/.test(f.err) ? "[name=name]" : "[name=how]"); if (go) { for (let i = 0; i < 20 && !R.roleOf(id); i++) await new Promise((r) => setTimeout(r, 25)); tryIt({ id }); } }
const share = async (r, repo) => { const a = await A.act("role.share", { id: r.id, project: S.projectId, repo: repo.id }); if (a.ok) A.toast(`Written to ${repoName(a.file)}`); };
const more = (r) => [...(r.from === "project" ? [...(r.ask ? [] : [{ t: "Read it", run: () => look(r) }]), ...(S.app && r.project === S.projectId ? [{ t: "Open the file", run: () => { A.back(); A.openFile(r.file); } }] : [])] : [{ t: "Change...", run: () => edit(r) }]), { t: "Make a copy...", run: () => edit(r, true) }, ...(r.from === "mine" ? R.homes.value.map((h) => ({ t: R.homes.value.length > 1 ? `Put it into ${h.name || h.id}` : `Put it into ${project.value.name}`, s: "A file, for everybody who works on it", run: () => share(r, h) })) : []),
  ...(r.changed ? [{ t: "As it came", run: () => A.act("role.reset", { id: r.id }) }] : []), ...(r.from === "kural" ? ["-", { t: "Hide", run: () => A.act("role.hide", { id: r.id, on: true }) }] : r.from === "mine" ? ["-", { t: "Delete", danger: true, run: () => R.remove(r) }] : [])];
// ---------- the editor
const EFFORT = [["", "As usual"], ["low", "Quick"], ["medium", "Medium"], ["high", "Thorough"]], MODE = [["", "As the chat"], ["agent", "Never Auto"], ["plan", "Changes nothing"]];
const models = computed(() => { const g = groups(); return [{ t: "As the chat", on: !f.role?.model, run: () => (f.role.model = "") }, ...g.flatMap((x) => ["-", ...x.models.map((m) => ({ t: m.name, on: m.id === f.role?.model, run: () => (f.role.model = m.id) }))])]; });
const arrow = (e, l, now, set) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); set(l[(l.indexOf(now) + d + l.length) % l.length]); nextTick(() => e.currentTarget?.querySelector?.("[aria-checked=true]")?.focus()); const g = e.target.parentElement; nextTick(() => g.querySelector("[aria-checked=true]")?.focus()); };
const key = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); R.write(); } };
watch(() => !!f.role, (on) => on && f.on && !f.id && into("[name=name]"));
const once = (e) => { if (e.detail > 1 && e.target.closest(".opn")) { e.stopPropagation(); e.preventDefault(); } };      // the second click of a double click on Save hits the list that came in its place: no other role opens
const esc = (e) => { if (S.menu || !f.on || R.dirty() || f.words.trim()) return; e.stopPropagation(); e.preventDefault(); R.end(); };
</script>
<template>
  <section ref="root" class="grp" @keydown.esc="esc" @click.capture="once">
    <form v-if="f.on && !f.role" class="mk" @submit.prevent="R.write()"><label class="h2" for="role-words">What should it do?</label><textarea id="role-words" v-model="f.words" name="words" class="field big" maxlength="2000" placeholder="A strict examiner who asks me about this code until I really know it" :disabled="f.busy" @keydown="key" />
      <p v-if="f.err" class="err" role="alert">{{ f.err }}</p>
      <div class="do"><button class="btn p" :disabled="f.busy || !f.words.trim()">{{ f.busy ? "Kural is writing" : "Write it for me" }}</button><button type="button" class="btn q" :disabled="f.busy" @click="R.byHand()">I write it myself</button><button type="button" class="btn q" @click="f.busy ? R.halt() : R.end()">{{ f.busy ? "Stop" : "Cancel" }}</button></div></form>
    <form v-else-if="f.on" class="ed" @submit.prevent="save()"><p v-if="f.note" class="s2 nt" role="status">{{ f.note }}</p>
      <label><span>Name</span><span class="rn"><Ic :n="f.role.sign" :s="16" :style="{ color: R.colorOf(f.role.color) }" /><input v-model="f.role.name" name="name" class="field" maxlength="30" autocomplete="off" spellcheck="false" /></span></label>
      <div class="ln"><span>Sign</span><span class="pick"><span class="cs" role="radiogroup" aria-label="Colour" @keydown="arrow($event, [1, 2, 3, 4, 5, 6], f.role.color, (n) => (f.role.color = n))"><button v-for="(n, i) in ROLE_COLORS" :key="n" type="button" role="radio" class="cl" :class="{ on: f.role.color === i + 1 }" :aria-checked="f.role.color === i + 1" :aria-label="n" :title="n" :tabindex="f.role.color === i + 1 ? 0 : -1" @click="f.role.color = i + 1"><i :style="{ background: R.colorOf(i + 1) }" /></button></span>
        <span class="ss" role="radiogroup" aria-label="Sign" @keydown="arrow($event, R.SIGNS, f.role.sign, (n) => (f.role.sign = n))"><button v-for="n in R.SIGNS" :key="n" type="button" role="radio" class="ib" :class="{ on: f.role.sign === n }" :aria-checked="f.role.sign === n" :aria-label="n" :tabindex="f.role.sign === n ? 0 : -1" @click="f.role.sign = n"><Ic :n="n" /></button></span></span></div>
      <label><span>What it does</span><input v-model="f.role.does" name="does" class="field" maxlength="120" placeholder="One line, for the menu" autocomplete="off" /></label>
      <label><span>How it works</span><textarea v-model="f.role.instructions" name="how" class="field big how" maxlength="8000" placeholder="You ..." /></label>
      <div class="ln"><span>What it may do</span><Seg v-model="f.role.mode" :o="MODE" /></div>
      <div class="ln"><span>Model</span><Menu name="role-model" title="Model of this role" :items="models" :width="240">{{ f.role.model ? nameOf(f.role.model) || f.role.model : "As the chat" }}<Ic n="chevron" :s="12" /></Menu></div>
      <div class="ln"><span>How long it thinks</span><Seg v-model="f.role.effort" :o="EFFORT" /></div>
      <p v-if="f.err" class="err" role="alert">{{ f.err }}</p>
      <div class="do"><button class="btn p">Save</button><button type="button" class="btn" @click="save(true)">Save and try it</button><button type="button" class="btn q" @click="R.end()">{{ R.dirty() ? "Discard" : "Cancel" }}</button><button v-if="kept?.changed" type="button" class="btn q" @click="A.act('role.reset', { id: f.id }); R.end()">As it came</button></div></form>
    <template v-else><p class="s2 lead">A role says who answers: in a chat, or as one of several agents. It changes how Kural works, never what it may do without asking.</p>
      <button class="btn new" @click="fresh">New role</button>
      <template v-for="[t, l] in lists" :key="t"><h2 class="h2">{{ t }}</h2>
        <div v-for="r in l" :key="r.id" class="set rl"><button class="opn" :title="r.from === 'project' ? repoName(r.file, r.project) : `Change ${r.name}`" @click="r.from === 'project' ? look(r) : edit(r)"><Ic :n="r.sign" :s="16" :style="{ color: R.colorOf(r.color) }" /><span class="dt"><span class="ell">{{ r.name }}</span><small>{{ r.ask ? "Read it before you use it" : r.does }}</small></span></button>
          <span class="end"><button class="btn q hid" :aria-label="`Try ${r.name} in a new chat`" @click="tryIt(r)">Try it</button><Menu :name="'role-' + r.id" :title="'More for ' + r.name" right :width="240" cls="ib" :items="more(r)"><Ic n="more" /></Menu></span></div></template>
      <template v-if="hidden.length"><h2 class="h2">Hidden</h2><div v-for="r in hidden" :key="r.id" class="set"><span class="s3">{{ r.name }}</span><button class="btn q" :aria-label="`Show ${r.name} again`" @click="A.act('role.hide', { id: r.id, on: false })">Show</button></div></template></template>
  </section>
</template>
<style scoped>
.rl:not(:hover,:focus-within) .hid{opacity:0}.opn{user-select:none;display:flex;align-items:center;gap:12px;min-width:0;flex:1}.set .opn>.ci{color:inherit;flex:none;width:16px}.dt{display:grid;min-width:0}.dt small{color:var(--t3)}
.mk,.ed{display:grid;gap:12px}.mk .h2{margin:0}.mk textarea{min-height:84px;width:100%}.do{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}.ed>.do{position:sticky;bottom:-1px;margin:0;padding:12px 0;background:var(--work)}.err{color:var(--bad);margin:0}.nt{margin:0}
.ed label,.ln{display:grid;grid-template-columns:132px minmax(0,1fr);align-items:start;line-height:28px}.ed .field{width:100%}.ed .how{min-height:120px;max-height:260px;line-height:20px;field-sizing:content}.rn{display:flex;align-items:center;gap:10px}.rn .field{max-width:280px}.ln :deep(.seg),.ln :deep(.mroot){justify-self:start;margin-left:-8px}.ln :deep(.mroot>.btn){color:var(--t1)}.ln :deep(.mroot .ci){color:var(--t3)}
.pick{display:grid;gap:4px}.cs,.ss{display:flex;flex-wrap:wrap;gap:2px;margin-left:-6px}.ss .ib.on,.cl.on{background:var(--sel);color:var(--t1)}.cl{width:28px;height:28px;border-radius:6px;display:grid;place-items:center}.cl:hover{background:var(--hov)}.cl i{width:14px;height:14px;border-radius:50%}
@container (max-width:640px){.ed label,.ln{grid-template-columns:minmax(0,1fr);line-height:24px}}
</style>
