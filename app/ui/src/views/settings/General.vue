<script setup>
// Rows that unfold something have a chevron, rows that do something a button. Your data and Log need the frame: without its answer they are not shown.
import { computed, nextTick, onMounted, ref } from "vue"; import { S, project } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { version } from "../../../../package.json"; import { KURAL, keysOf } from "./keys.js"; import { AIS } from "../../core/ais.js"; import { WAY, way, how, card } from "../../core/tabcard.js"; import TabCard from "../../core/TabCard.vue"; import { lineOf } from "../../core/update.js"; import { web } from "../changes/state.js";
const NOTE = { away: "When I’m away", always: "Always", off: "Never" }, notes = computed(() => Object.entries(NOTE).map(([id, t]) => ({ t, on: S.prefs.notify === id, run: () => A.setPrefs({ notify: id }) })));
// the offer stands at its row: asked for here, or already up
const asked = ref(false), pick = (what) => { asked.value = what === "local" || what === "offer"; A.act("tab.do", { what }); };
const faster = computed(() => way(S.prefs) !== "off" && way(S.prefs) !== "claude" && !!S.tab?.local && S.tab.local !== "ready");
const offer = computed(() => (way(S.prefs) === "off" || !S.tab || !(asked.value || S.tab.ask || S.tab.job) ? null : card({ ...S.tab, ask: true }, navigator.platform)));
const ways = computed(() => Object.entries(WAY).map(([id, t]) => ({ t, on: way(S.prefs) === id, run: () => pick(id) })));
onMounted(() => { if (way(S.prefs) !== "off") A.act("tab.do", { what: "check" }); });
const open = ref(S.showKeys ? "keys" : ""), root = ref(null), flip = async (n) => { open.value = open.value === n ? "" : n; await nextTick(); root.value?.querySelector(".more")?.parentElement.scrollIntoView({ block: "nearest" }); };
S.showKeys = false;      // "Keyboard shortcuts" on the Welcome page opens them unfolded
const info = ref(null); A.frame()?.call("app.info").then((r) => { if (r?.ok !== false && r?.data) info.value = r; }).catch(() => {});
// the settings close first: what opens must be seen. The log opens in Code, where there is a project
const show = async (what) => { A.back(); if (what === "log" && !project.value.none) return A.openFile("kural:log"); const r = await A.frame().call("app.open", { what }); if (r?.ok === false && r.t) A.toast(r.t); };
async function editorKeys() {
  A.back(); A.go("code"); let r;
  for (let i = 0; i < 40; i++) { r = await A.frame().call("code.do", { what: "keys" }); if (r?.why !== "gone") break; await new Promise((ok) => setTimeout(ok, 250)); }      // Code is still starting
  if (r?.ok === false && r.t) A.toast(r.t);
}
// New versions: one line, and it says itself what can be done
const fresh = computed(() => lineOf(S.update)), press = (b) => (b.web ? web(b.web) : A.act(b.act));
// What leaves this computer. Only what is so: colleagues are asked this by their customers. Whoever adds something that talks to a server adds it here
const leaves = computed(() => [
  ["To Claude", `What you write, the files Claude reads for you, and what commands print. In voice mode the words you say, as text, and the part of the open file you see.${S.prefs.tab === false || S.tab?.engine === "local" ? "" : " For Tab completion the code around the cursor."} For the name of a branch and a commit the changed lines.`],
  ...["codex", "agy"].filter((id) => !["missing", "look", undefined].includes(S.ais[id]?.state)).map((id) => [`To ${AIS[id].name}`, "The same, in the chats and jobs you give it."]),
  ["To your Git server", "Your commits, when you push. Pull requests, when you open them."],
  ...(S.devices.length ? [["To your other computers", "What you and your chats do there, over SSH."]] : []),
  ["To websites", "What you or a chat open in Kural’s browser, as in every browser."],
  ["To open-vsx.org", "What you search in Extensions, and which ones you have, to find updates."],
  ["To raw.githubusercontent.com", "Nothing about you. The list of extensions known to be harmful comes from there, so that they are kept out."],
  ["To github.com, huggingface.co and pypi.org", "Nothing about you. The files for voice mode come from there once, when you ask for them. Your sound and what Kural says are worked out on this computer."],
  ["To ollama.com", "Nothing about you. The model for Tab completion on this computer comes from there once, when you ask for it."],
  ["To github.com, for updates", S.prefs.updates === false ? "Nothing by itself. Kural asks for new versions when you click it." : "Once a day the question which versions of Kural there are. Nothing about you, not even your version."],
  ["To registry.modelcontextprotocol.io", "What you look for, when you press Search the public list in Connectors."],
  ["To github.com, for plugins", "Nothing about you. When you look at a plugin that isn’t installed, its files are read from there. The lists of plugins are fetched by Claude Code and Codex themselves."],
  ["Claude Code", "It is a program of its own. It has its own statistics, and it talks to the connectors you gave it."],
  ["Kural itself", "Sends nothing else and counts nothing."],
]);
</script>
<template>
  <section ref="root" class="grp"><div class="set"><span>Notifications</span><Menu name="notify" title="Notifications" right :items="notes">{{ NOTE[S.prefs.notify] || NOTE.always }}<Ic n="chevron" :s="12" /></Menu></div>
    <div class="tabr"><div class="set"><span class="dt"><span>Tab completion</span><small v-if="how(S.prefs, S.tab)">{{ how(S.prefs, S.tab) }}</small></span><button v-if="faster && !offer" class="btn q" @click="pick('offer')">Make it faster</button><Menu name="tabway" title="Tab completion" right :items="ways">{{ WAY[way(S.prefs)] }}<Ic n="chevron" :s="12" /></Menu></div>
      <div v-if="offer" class="tabo" role="status"><TabCard :card="offer" @done="asked = false" /></div></div>
    <div class="unf"><button class="set" :aria-expanded="open === 'keys'" @click="flip('keys')"><span>Keyboard shortcuts</span><Ic n="chevron" :s="12" :class="{ up: open === 'keys' }" /></button>
      <div v-if="open === 'keys'" class="more"><div v-for="[t, k] in KURAL()" :key="t" class="kr"><span class="grow">{{ t }}</span><kbd v-for="x in keysOf(k)" :key="x" class="key">{{ x }}</kbd></div><button v-if="info && !project.none" class="btn q oth" @click="editorKeys">All other keys</button></div></div>
    <div class="unf"><button class="set" :aria-expanded="open === 'leaves'" @click="flip('leaves')"><span>What leaves this computer</span><Ic n="chevron" :s="12" :class="{ up: open === 'leaves' }" /></button>
      <dl v-if="open === 'leaves'" class="more lv"><template v-for="[a, b] in leaves" :key="a"><dt class="s3">{{ a }}</dt><dd>{{ b }}</dd></template></dl></div>
    <template v-if="info"><div class="set"><span class="dt"><span>Your data</span><small class="ell" :title="info.data">{{ info.data }}</small></span><button class="btn" aria-label="Open the folder with your data" @click="show('data')">Open</button></div>
      <div class="set"><span>Log</span><button class="btn" aria-label="Open the log" @click="show('log')">Open</button></div></template>
    <div class="set"><span>Look for new versions</span><button type="button" class="sw" :class="{ on: S.prefs.updates !== false }" role="switch" :aria-checked="S.prefs.updates !== false" aria-label="Look for new versions once a day" @click="A.setPrefs({ updates: S.prefs.updates === false })" /></div>
    <div class="set"><span class="dt"><span>Version</span><small role="status">Kural {{ version }}<template v-if="fresh.t">. {{ fresh.t }}</template></small></span><span class="vb"><button v-for="b in fresh.buttons" :key="b.t" class="btn" :class="{ q: b.web }" @click="press(b)">{{ b.t }}</button></span></div></section>
</template>
<style scoped>
.vb{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}
.tabo{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:0 0 12px}
.tabr{border-bottom:1px solid var(--line)}.tabr>.set{border-bottom:0}
.kr{display:flex;align-items:center;gap:4px;min-height:32px}.kr .grow{padding-right:12px}.key{font-family:inherit}.oth{margin:8px 0 0 -12px}
.lv{display:grid;grid-template-columns:132px minmax(0,1fr);gap:8px 12px;margin:0}.lv dt{overflow-wrap:anywhere}.lv dd{margin:0}.up{transform:rotate(180deg)}.dt{min-width:0;display:grid}
@container (max-width:640px){.lv{grid-template-columns:minmax(0,1fr);gap:0}.lv dd{margin-bottom:12px}}
</style>
