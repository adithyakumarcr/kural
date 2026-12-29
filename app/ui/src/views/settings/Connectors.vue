<script>
const HITS = new Map();      // what the public list answered, by the words, for as long as Kural runs
</script>
<script setup>
// Connectors: other programs and services Claude may use (MCP servers), as Claude Code has them. How each one is, Claude Code says itself.
// A key is typed here, given to Claude Code once and forgotten; it never stands in the page's state.
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue"; import { S, project } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { K, decide } from "../../core/skills.js"; import { web } from "../changes/state.js"; import { Ic } from "../../parts/index.js";
const CLOUD = "https://claude.ai/customize/connectors", WORDS = { look: "Looking", login: "Needs a sign-in", wait: "Waiting for your browser", bad: "Doesn’t work", off: "Off", stop: "Switched off in Claude Code", none: "Claude Code doesn’t list it" };
const root = ref(null), r = ref(null), open = ref(""), id = computed(() => (project.value.none ? undefined : S.projectId)), with1 = (o = {}) => ({ ...(id.value ? { project: id.value } : {}), ...o }), into = (s) => nextTick(() => root.value?.querySelector(s)?.focus());
async function load(look) { const x = await A.call("connectors.list", with1(look ? { look } : {})); if (x.ok) r.value = x; } onMounted(() => load("now")); watch(() => K.n, () => load()); watch([id, () => project.value.repos.map((x) => x.id + x.trust).join()], () => load("now"));
const groups = computed(() => [["own", "Yours"], ["project", "In this project"], ["plugin", "From plugins"], ["claude", "From claude.ai"]].map(([f, t]) => ({ f, t, l: (r.value?.list || []).filter((x) => x.from === f) })).filter((g) => g.l.length || (g.f === "own" && r.value)));
const says = (x) => (x.state === "ok" ? `Works${x.tools ? `, ${x.tools} ${x.tools === 1 ? "tool" : "tools"}` : ""}` : WORDS[x.state] || "");
const turn = async (x) => { const on = x.state === "off"; x.state = on ? "look" : "off"; if (!(await A.act("connectors.set", with1({ name: x.name, on }))).ok) load(); };
async function signIn(x) { x.state = "wait"; const v = await A.act("connectors.login", with1({ name: x.name })); if (v.ok && v.url) web(v.url); if (!v.ok) load(); }
const out = (x) => (S.dialog = { name: "connectorOut", c: x, ok: async () => { if ((await A.act("connectors.remove", with1({ name: x.name }))).ok) A.toast(`${x.t} is taken out`); } });
// ---------- adding one: from the list or the public registry, or by hand
const blank = () => ({ step: "", q: "", list: [], item: null, values: {}, name: "", at: "", keys: [], busy: "", err: "" }), f = reactive(blank()); let nth = 0;
async function begin() { Object.assign(f, blank(), { step: "list" }); open.value = ""; await look(); into(".find input"); } const end = () => { nth++; Object.assign(f, blank()); into(".new"); };
async function look() { const n = ++nth, x = await A.call("connectors.search", { q: "" }); if (n === nth && x.ok) f.list = x.list; }
const fits = (q, t) => q.split(/\s+/).filter(Boolean).every((w) => t.toLowerCase().includes(w));
const key = computed(() => f.q.trim().toLowerCase()), wide = computed(() => key.value.length > 1);
const hits = reactive(new Map(HITS)), bad = ref(null); let wait = null, busy = false, due = "";
/** The public list, shortly after the last letter: one search at a time, and each answer is kept under its own words, so none stands over a newer one. */
async function ask() {
  if (busy) return; const q = due; due = ""; if (!q || hits.has(q) || f.step !== "list") return; busy = true; const x = await A.call("connectors.search", { q }); busy = false;
  if (x.ok && !x.t) { hits.set(q, x.more); HITS.set(q, x.more); } else if (q === key.value) bad.value = { q, t: x.t || "The public list can’t be reached now." }; ask();
}
const soon = (ms) => { clearTimeout(wait); due = ""; if (wide.value) wait = setTimeout(() => { due = key.value; ask(); }, ms); };
watch(key, () => { bad.value = null; soon(400); }); onUnmounted(() => clearTimeout(wait));
const again = () => { bad.value = null; soon(0); };
const own = computed(() => (key.value ? (r.value?.list || []).filter((x) => x.from === "own" && fits(key.value, `${x.t} ${x.name} ${x.what || ""}`)) : []));
const near = computed(() => f.list.filter((x) => fits(key.value, `${x.name} ${x.say}`))), more = computed(() => (wide.value && hits.get(key.value)) || []);
const failed = computed(() => (bad.value?.q === key.value ? bad.value.t : "")), looking = computed(() => wide.value && !hits.has(key.value) && !failed.value);
const none = computed(() => !!key.value && !own.value.length && !near.value.length && !more.value.length && !looking.value && !failed.value);
const show = (x) => { end(); open.value = x.name; nextTick(() => root.value?.querySelector("[aria-expanded=true]")?.scrollIntoView?.({ block: "nearest" })); };
watch(() => [f.at, f.name], () => (f.err = ""));
const choose = (x) => { Object.assign(f, { step: "one", item: x, values: {}, err: "" }); into(x.asks.length ? ".one input" : ".yes"); }, hand = () => { Object.assign(f, { step: "hand", err: "", name: "", at: "", keys: [] }); into("[name=name]"); }, back = () => { Object.assign(f, { step: "list", item: null, values: {}, keys: [], err: "" }); into(".find input"); };
const isWeb = computed(() => /^[a-z][a-z0-9+.-]*:\/\//i.test(f.at.trim())), ready = computed(() => (f.step === "one" ? f.item.asks.every((a) => (f.values[a.key] || "").trim()) : !!f.name.trim() && !!f.at.trim()));
async function add() {
  f.busy = "add"; f.err = ""; const n = ++nth, x = await A.call("connectors.add", with1(f.step === "one" ? { item: f.item.id, values: { ...f.values } } : { own: { name: f.name.trim(), at: f.at.trim(), keys: f.keys.map((k) => [k.n, k.v]) } })); if (n !== nth) return; f.busy = ""; if (!x.ok) return void (f.err = x.t || "That didn’t work.");
  end(); open.value = x.name; A.toast(`${x.name} is added. Chats have it from your next message`);
}
</script>
<template>
  <div ref="root">
  <section class="grp"><p class="s2 lead">A connector lets Claude use something outside your project, like Jira, a database or a browser. Chats with ChatGPT don’t have them.</p>
    <div v-if="f.step === 'list'" class="add"><form class="flex" @submit.prevent="soon(0)"><label class="field find grow"><Ic n="search" /><input v-model="f.q" placeholder="Jira, GitHub, a database" aria-label="Find a connector" title="From two letters on, Kural also looks in the public list at registry.modelcontextprotocol.io" spellcheck="false" autocomplete="off" @keydown.esc.stop.prevent="end" /></label><button type="button" class="btn q" @click="end">Cancel</button></form>
      <div class="lst scroll"><button v-for="x in own" :key="'own ' + x.name" type="button" class="row two" @click="show(x)"><span class="grow"><span class="n1">{{ x.t }}<span class="tag">Added</span></span><small class="ell">{{ says(x) || x.what }}</small></span></button>
        <button v-for="x in near" :key="x.id" type="button" class="row two" @click="choose(x)"><span class="grow"><span>{{ x.name }}</span><small class="ell">{{ x.say }}</small></span></button>
        <button v-for="x in more" :key="x.id" type="button" class="row two" @click="choose(x)"><span class="grow"><span class="n1">{{ x.name }}<span class="tag" title="From the public list. Anybody can add to it">Public</span></span><small class="ell">{{ x.say || x.by }}</small></span></button>
        <p v-if="looking" class="s3 none" role="status">Looking in the public list</p><p v-if="failed" class="s3 none" role="status">{{ failed }} <button type="button" class="link" @click="again">Try again</button></p>
        <p v-if="none" class="s3 none" role="status">Nothing found for “{{ f.q.trim() }}”. <button type="button" class="link" @click="hand">Add by hand</button></p></div>
      <div v-if="!none"><button type="button" class="btn q hand" @click="hand">Add by hand</button></div></div>
    <form v-else-if="f.step === 'one'" class="add one" @submit.prevent="add"><h2 class="h2">Add {{ f.item.name }}</h2><p v-if="f.item.say" class="s2">{{ f.item.say }}</p><p v-if="f.item.from" class="wait">From the public list, by {{ f.item.by }}. Kural hasn’t checked it: add it only if you know who made it.</p>
      <label v-for="a in f.item.asks" :key="a.key"><span class="ell" :title="a.t">{{ a.t }}</span><span class="pw"><input v-model="f.values[a.key]" class="field mono" :type="a.secret ? 'password' : 'text'" :placeholder="a.folder ? '/path/of/the/folder' : ''" autocomplete="off" spellcheck="false" /><button v-if="a.link" type="button" class="link s3" @click="web(a.link)">Where to get it</button></span></label>
      <div class="ln"><span>{{ f.item.web ? "Contacts" : "Runs here" }}</span><span class="mono what">{{ f.item.what }}</span></div><p v-if="f.item.asks.some((a) => a.secret)" class="s3">The key stays on this computer, in Claude Code’s own file.</p><p v-else-if="f.item.sign" class="s3">Afterwards you sign in with your account in the browser.</p>
      <p v-if="f.err" class="bad" role="alert">{{ f.err }}</p><div class="do"><button class="btn p yes" :disabled="!ready || !!f.busy">{{ f.busy ? "Adding" : "Add" }}</button><button type="button" class="btn q" @click="back">Back</button></div></form>
    <form v-else-if="f.step === 'hand'" class="add" @submit.prevent="add"><h2 class="h2">Add by hand</h2><label><span>Name</span><input v-model="f.name" name="name" class="field" maxlength="64" placeholder="weld-database" autocomplete="off" spellcheck="false" @input="f.name = f.name.replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-/, '')" /></label>
      <label><span>Address or command</span><input v-model="f.at" name="at" class="field mono" placeholder="https://example.com/mcp or npx -y some-server" autocomplete="off" spellcheck="false" /></label>
      <div v-for="(k, i) in f.keys" :key="i" class="ln"><span>{{ isWeb ? "Header" : "Variable" }}</span><span class="flex"><input v-model="k.n" class="field mono kn" :placeholder="isWeb ? 'Authorization' : 'API_KEY'" aria-label="Name of the key" autocomplete="off" spellcheck="false" /><input v-model="k.v" class="field mono grow" type="password" aria-label="The key" autocomplete="off" /><button type="button" class="ib" title="Take it off" aria-label="Take it off" @click="f.keys.splice(i, 1)"><Ic n="close" /></button></span></div>
      <div class="ln"><span /><span><button type="button" class="btn q ky" @click="f.keys.push({ n: '', v: '' })">Add a key</button></span></div>
      <p class="s3">{{ !f.at.trim() ? "An address is contacted. A command runs on this computer, each time a chat starts." : isWeb ? "Claude contacts this address." : "This command runs on this computer, each time a chat starts." }}</p><p v-if="f.err" class="bad" role="alert">{{ f.err }}</p><div class="do"><button class="btn p" :disabled="!ready || !!f.busy">{{ f.busy ? "Adding" : "Add" }}</button><button type="button" class="btn q" @click="back">Back</button></div></form>
    <div v-else class="flex"><button class="btn new" @click="begin">Add a connector</button><span class="sp" /><button v-if="r?.list.length || r?.t" class="btn q" :disabled="r.busy" @click="load('again')">{{ r.busy ? "Looking" : "Look again" }}</button></div></section>
  <p v-if="r?.strange" class="s3 none tr">In a project whose authors you don’t trust, chats use no connectors. <button class="link" @click="decide">Decide</button></p>
  <p v-if="r?.t" class="s2 none tr" role="status">{{ r.t }}</p>
  <section v-for="g in groups" :key="g.f" class="grp"><h2 class="h2">{{ g.f === "own" ? "Your connectors" : g.t }}</h2><p v-if="!g.l.length" class="s3 none">None yet.</p>
    <div v-for="x in g.l" :key="x.name" class="unf"><div class="set"><button class="opn dt" :aria-expanded="open === x.name" @click="open = open === x.name ? '' : x.name"><span class="n1"><span class="ell" :class="{ s3: x.state === 'off' }">{{ x.t }}</span><span v-if="x.plugin" class="tag">{{ x.plugin }}</span></span><small class="ell" :class="{ wait: ['login', 'bad'].includes(x.state) }" role="status">{{ says(x) }}</small></button>
        <span class="end"><button v-if="x.state === 'login'" class="btn" :aria-label="'Sign in to ' + x.t" @click="signIn(x)">Sign in</button><button v-if="x.state === 'wait'" class="btn q" @click="A.act('connectors.cancel')">Cancel</button><button class="sw" :class="{ on: x.state !== 'off' }" role="switch" :aria-checked="x.state !== 'off'" :aria-label="x.t" @click="turn(x)" /></span></div>
      <div v-if="open === x.name" class="more"><p v-if="x.why" class="bad">{{ x.why }}</p><p v-if="x.what" class="mono what">{{ x.what }}</p><p v-if="x.file" class="s3">It stands in <span class="mono">{{ x.file }}</span></p><p v-if="x.state === 'off'" class="s2">Off in Kural. Claude Code in a terminal still has it.</p><p v-if="x.from === 'plugin'" class="s3">It comes with the plugin {{ x.plugin }}. <button class="link" @click="A.showPlugin(x.plugin)">Show it</button></p>
        <div v-if="x.from === 'claude' || (x.from === 'own' && !x.fixed)" class="do"><button v-if="x.from === 'claude'" class="btn" @click="web(CLOUD)">Manage on claude.ai</button><button v-else class="btn danger" @click="out(x)">Take out</button></div></div></div></section>
  </div>
</template>
<style scoped>
.dt{min-width:0;flex:1;display:grid;align-content:center}.dt small.wait{color:var(--wait)}.none{padding:4px 0}.tr{margin-top:16px}.more{display:grid;gap:8px}.more p,.add p{margin:0;overflow-wrap:anywhere}.what{user-select:text;overflow-wrap:anywhere;line-height:20px}
.add{display:grid;gap:10px}.add .h2{margin:0}.add form.flex{gap:8px}.add label:not(.find),.ln{display:grid;grid-template-columns:148px minmax(0,1fr);align-items:start;line-height:28px}.add label:not(.find) .field{width:100%}.ln .what{padding:4px 0}.pw{display:grid;gap:4px;justify-items:start}.pw .link{line-height:16px;font-size:12px}.kn{width:150px}.ky{margin-left:-8px}.do{display:flex;gap:8px;margin-top:6px}
.lst{max-height:min(260px,34vh);margin:0 -8px}.lst .row.two{padding:6px 8px;outline-offset:-2px}.lst .none{padding:4px 8px}.lst .n1{display:flex;align-items:center;gap:8px}.find input{outline:none}.hand{margin-left:-8px}
@container (max-width:640px){.add label:not(.find),.ln{grid-template-columns:minmax(0,1fr);line-height:24px}}
</style>
