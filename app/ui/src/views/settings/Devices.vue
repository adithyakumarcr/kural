<script setup>
// "Remote PC": the ones he reaches over SSH. A password is typed here, used once by the host and forgotten; it is never in the page's state.
// Before it is sent he sees the fingerprint of the computer that answers.
import { nextTick, onMounted, reactive, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { WORDS, at, terminal, desktop } from "../../core/computers.js";
const root = ref(null), blank = () => ({ of: "", name: "", host: "", port: "", user: "", password: "", moves: true, print: "", busy: "", err: "" }), f = reactive(blank()), form = ref(false), into = (s) => nextTick(() => root.value?.querySelector(s)?.focus());
/** d: set this one up again (only its password). */
function begin(d) { Object.assign(f, blank(), d ? { of: d.id, name: d.name, host: d.host, port: String(d.port), user: d.user } : {}); form.value = true; into(d ? "[name=password]" : "[name=name]"); }
const end = () => { Object.assign(f, blank()); form.value = false; };
const ask = async (busy, name, args) => { f.busy = busy; f.err = ""; const r = await A.call(name, args); f.busy = ""; if (!r.ok) f.err = r.t || "That didn’t work."; return r; };
const place = () => { const m = /^([^@\s]+)@(.+)$/.exec(f.host.trim()); if (m) { f.host = m[2]; f.user ||= m[1]; } };      // "pi@192.168.1.20" typed as the address
async function look() { place(); if (!f.user.trim()) { f.err = "Give the name of the user there."; return into("[name=user]"); } const r = await ask("Looking for it", "device.look", { host: f.host.trim(), port: +f.port || 22, ...(f.of ? {} : { name: f.name.trim() }) }); if (r.ok && form.value) { f.print = r.print; into(".yes"); } else if (/with the name/.test(r.t)) into("[name=name]"); }
async function connect() {
  const pw = f.password, r = f.of ? await ask("Connecting", "device.setUp", { id: f.of, password: pw, print: f.print }) : await ask("Connecting", "device.add", { name: f.name.trim(), host: f.host.trim(), port: +f.port || 22, user: f.user.trim(), ...(pw ? { password: pw } : {}), print: f.print, moves: f.moves });
  if (r.ok) return end(); f.print = ""; f.password = ""; into(/name/.test(r.t) && !/user name/.test(r.t) ? "[name=name]" : "[name=password]");
}
// ---------- one in the list
const naming = ref(""), name = ref(""), rename = (d) => { naming.value = d.id; name.value = d.name; into(".rn"); }, named = async (d) => { if (naming.value !== d.id) return; const n = name.value.trim(); naming.value = ""; if (n && n !== d.name) await A.act("device.set", { id: d.id, set: { name: n } }); };
const moves = (d) => (d.moves ? (S.dialog = { name: "moves", id: d.id }) : A.act("device.set", { id: d.id, set: { moves: true } }));
const forget = async (d) => { if ((await A.act("device.forget", { id: d.id })).ok) begin(d); };
const out = async (d) => { const r = await A.act("device.remove", { id: d.id }); if (r.ok) A.toast(r.t || `${d.name} is taken out`); if (f.of === d.id) end(); };
const more = (d) => [{ t: "Rename", run: () => rename(d) }, { t: "It can move something", on: d.moves, run: () => moves(d) }, "-", { t: "Check again", off: d.state === "setup", run: () => A.act("device.check", { id: d.id }) }, { t: "Set up again...", off: d.state === "changed", run: () => begin(d) }, { t: "Forget its identity...", run: () => forget(d) }, "-", { t: "Take out", danger: true, run: () => out(d) }];
onMounted(() => { for (const d of S.devices) if (d.state !== "setup") A.call("device.check", { id: d.id }); });
watch(() => S.addComputer, (on) => { if (on) { S.addComputer = false; begin(S.devices.find((d) => d.id === on)); } }, { immediate: true });
</script>
<template>
  <section ref="root" class="grp">
    <p v-if="!S.devices.length && !form" class="s2 lead">A robot’s board, a Raspberry Pi, a PC in the lab: open a terminal or the desktop there, and let a chat work on it over SSH.</p>
    <div v-for="d in S.devices" :key="d.id" class="set pc"><span class="dt"><input v-if="naming === d.id" v-model="name" class="field rn" maxlength="40" :aria-label="'New name of ' + d.name" @keydown.enter="named(d)" @keydown.esc.stop.prevent="naming = ''" @blur="named(d)" /><span v-else class="n1"><span class="ell">{{ d.name }}</span><span v-if="d.moves" class="tag mv" title="Every command waits until you hold a key">can move</span></span>
        <small class="ell" :title="d.t || at(d)">{{ at(d) }}<template v-if="WORDS[d.state]"> · <span :class="{ no: d.state === 'changed' || d.state === 'off' }">{{ WORDS[d.state] }}</span></template></small><small v-if="d.state === 'changed'" class="why">Its fingerprint is not the one you accepted, so nothing was sent. If you installed it new, set it up again and look at the new one.</small></span>
      <span class="end"><button v-if="d.state === 'setup'" class="btn" @click="begin(d)">Set up</button><button v-else-if="d.state === 'changed'" class="btn" @click="forget(d)">Set up again...</button><template v-else><button class="btn" :aria-label="'Terminal on ' + d.name" @click="terminal(d)">Terminal</button><button class="btn" :aria-label="'Desktop of ' + d.name" @click="desktop(d)">Desktop</button></template>
        <Menu :name="'pc-' + d.id" :title="'More for ' + d.name" right :width="220" cls="ib" :items="more(d)"><Ic n="more" /></Menu></span></div>
    <form v-if="form" class="add" :class="{ first: !S.devices.length }" @submit.prevent="f.print ? connect() : look()"><h2 class="h2">{{ f.of ? `Set up ${f.name} again` : "Add a remote PC" }}</h2>
      <template v-if="!f.print"><template v-if="!f.of"><label><span>Name</span><input v-model="f.name" name="name" class="field" maxlength="40" placeholder="cell-robot" autocomplete="off" spellcheck="false" /></label>
          <label><span>Address</span><input v-model="f.host" name="host" class="field mono" placeholder="192.168.1.20 or raspberrypi.local" autocomplete="off" spellcheck="false" @blur="place" /></label>
          <label><span>User</span><input v-model="f.user" name="user" class="field mono" placeholder="pi" autocomplete="off" spellcheck="false" /></label>
          <label><span>Port</span><input v-model="f.port" name="port" class="field mono pt" inputmode="numeric" placeholder="22" autocomplete="off" /></label></template>
        <label><span>Password</span><span class="pw"><input v-model="f.password" name="password" class="field" type="password" autocomplete="off" /><small class="s3">Used once, never saved. Leave it empty if a key of your own SSH opens it.</small></span></label>
        <div v-if="!f.of" class="ln"><span>It can move something</span><span class="pw"><button type="button" class="sw" :class="{ on: f.moves }" role="switch" :aria-checked="f.moves" aria-label="It can move something" @click="f.moves = !f.moves" /><small class="s3">{{ f.moves ? "A chat sends nothing there until you hold a key." : "In Auto a chat runs commands there without asking." }}</small></span></div></template>
      <template v-else><p>Is this your remote PC?</p><p class="mono pr">{{ f.print }}</p><p class="s3">{{ f.user }}@{{ f.host }} shows this fingerprint. On the remote PC itself this prints the same one: <span class="mono">ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub</span></p></template>
      <p v-if="f.err" class="err" role="alert">{{ f.err }}</p>
      <div class="do"><button class="btn p" :class="{ yes: f.print }" :disabled="!!f.busy || (!f.of && (!f.name.trim() || !f.host.trim()))">{{ f.busy || (f.print ? "Yes, connect" : "Next") }}</button><button type="button" class="btn q" @click="end">{{ f.print ? "No, cancel" : "Cancel" }}</button></div></form>
    <button v-else class="btn new" @click="begin()">Add a remote PC</button>
  </section>
</template>
<style scoped>
.lead{margin:0 0 16px;max-width:60ch}.dt{min-width:0;flex:1;display:grid}.dt small{color:var(--t3)}.no{color:var(--wait)}.rn{width:200px;max-width:100%}.pc{gap:12px}.pc:has(.why){height:auto;padding:8px 0}.dt .why{max-width:60ch;line-height:16px}.mv{color:var(--wait)}
.new{margin-top:16px}.add{display:grid;gap:10px;margin-top:24px;max-width:560px}.add.first{margin-top:0}.add .h2{margin:0 0 4px}.add p{margin:0}
.add label,.ln{display:grid;grid-template-columns:148px minmax(0,1fr);align-items:start;line-height:28px}.add .field{width:100%}.add .pt{width:88px}.pw{display:grid;gap:4px;justify-items:start}.pw small{line-height:16px}.ln .sw{margin:6px 0}
.pr{font-size:13px;overflow-wrap:anywhere;user-select:text}.pr+p .mono{overflow-wrap:anywhere;user-select:text}.err{color:var(--bad)}.do{display:flex;gap:8px;margin-top:6px}
@container (max-width:640px){.pc{flex-wrap:wrap;height:auto}.pc .dt{flex:1 1 200px}.add label,.ln{grid-template-columns:minmax(0,1fr);line-height:24px}}
</style>
