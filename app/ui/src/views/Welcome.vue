<script setup>
// Where one starts: when no project is open, from "Kural: Welcome", or at every start if he ticks the box. Left what one can
// begin, right where one was.
import { computed, ref } from "vue"; import { S, chatsOf, signs } from "../core/store.js"; import * as A from "../core/actions.js"; import { Ic, Mark } from "../parts/index.js";
import Signs from "../kit/Signs.vue"; import Line from "../core/Line.vue"; import { version } from "../../../package.json"; import { lineOf } from "../core/update.js"; import * as M from "../core/move.js";
const all = ref(false), when = (p) => chatsOf(p.id)[0]?.at || 0;
// newest first; projects without a chat keep the order they were added in, the newest on top
const recent = computed(() => S.projects.filter((p) => !p.off).reverse().sort((a, b) => when(b) - when(a)));
const shown = computed(() => (all.value ? recent.value : recent.value.slice(0, 8)));
const where = (p) => p.folder || p.top || p.repos.map((r) => r.dir).join(", ");
async function open(p) { if (p.closed) await A.setProject(p.id, { closed: false }); if (p.id === S.projectId) A.go(p.lastPage || "chat"); else A.openProject(p.id); }
function keyboard() { S.showKeys = true; A.settingsPage("General"); }
</script>
<template>
  <section class="pane grow welcome" aria-label="Welcome"><div class="scroll grow"><div class="in">
    <div class="line"><Line :c="{ model: A.lastModel() }" /></div>
    <div class="cols">
      <div class="start">
        <header><Mark :size="40" a="var(--text-primary)" b="var(--accent-fill)" /><div><h1>Kural</h1><p class="s3">Kural {{ version }}</p><button v-if="lineOf(S.update).fresh" class="link" @click="A.settingsPage('General')">{{ lineOf(S.update).fresh }}</button></div></header>
        <h2 class="h2">Start</h2>
        <button class="row" @click="A.openFolder()"><Ic n="folder" /><span>Open folder...</span></button>
        <button class="row" @click="S.menu = null; S.dialog = { name: 'clone' }"><Ic n="git" /><span>Clone a repository...</span><span v-if="S.clone?.state === 'run'" class="end">{{ S.clone.pct }} %</span></button>
        <button class="row" @click="A.settingsPage('Devices')"><Ic n="server" /><span>Connect to a remote PC...</span></button>
        <button v-if="S.import?.page" class="row" @click="M.open"><Ic n="download" /><span>Bring over from Kural 1.3...</span><span v-if="S.import.state === 'run'" class="end">{{ M.percent(S.import) }} %</span></button>
      </div>
      <div class="recent">
        <h2 class="h2">Recent</h2>
        <p v-if="!recent.length" class="s3 none">Folders you open are listed here.</p>
        <button v-for="p in shown" :key="p.id" class="row two" :title="where(p)" @click="open(p)"><span class="n"><span class="ell">{{ p.name }}</span><small class="ell">{{ where(p) }}</small></span><span class="end"><i v-if="signs(p.id).run" class="slash run" /><Signs :s="signs(p.id)" /></span></button>
        <button v-if="recent.length > 8" class="btn q more" :aria-expanded="all" @click="all = !all">{{ all ? "Fewer" : "More" }}</button>
        <p class="links"><button class="btn q" @click="A.settingsPage('Look')">Colours and themes</button><button class="btn q" @click="keyboard">Keyboard shortcuts</button><button class="btn q" @click="A.settingsPage('General')">Settings</button></p>
      </div>
    </div>
    <button class="btn q every" role="checkbox" :aria-checked="!!S.prefs.welcome" @click="A.setPrefs({ welcome: !S.prefs.welcome })"><i class="ck" :class="{ on: S.prefs.welcome }"><Ic n="check" /></i>Show this page when Kural starts</button>
  </div></div></section>
</template>
<style scoped>
.welcome{container-type:inline-size}.in{min-height:100%;max-width:880px;margin:0 auto;padding:32px 32px 16px;display:flex;flex-direction:column}
.line{max-width:560px;width:100%;margin:0 auto}
.cols{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,5fr);gap:64px;margin:auto 0;padding:24px 0}
header{display:flex;align-items:center;gap:16px;margin-bottom:40px}header h1{margin:0;font-size:28px;line-height:34px;font-weight:600;letter-spacing:-.02em}header p{margin:0}
.h2{margin:0 0 8px}.row{margin-left:-8px;width:calc(100% + 16px)}.start .row{min-height:32px}
.n{min-width:0;flex:1;display:grid}.row.two{align-items:center;padding:6px 8px}
.none{margin:0 0 8px}.more{margin-left:-8px}
.links{display:flex;flex-wrap:wrap;gap:4px;margin:24px 0 0 -8px;padding-top:12px;border-top:1px solid var(--line)}
.every{align-self:flex-start;margin-left:-8px;gap:8px}
@container (max-width:700px){.cols{grid-template-columns:minmax(0,1fr);gap:32px;margin:0}header{margin-bottom:24px}.in{padding:24px 24px 16px}}
</style>
