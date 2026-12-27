<script setup>
// The preview: the page of the customer beside the chat. The page itself is a native view of the frame, this leaves it a hole
// and says where it is. Above it one bar: which app, reload, select element, width, start and stop.
import { computed, ref, watch, nextTick, onUnmounted } from "vue"; import { S, chat, repoName } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { follow } from "../../core/native.js"; import { appOf } from "../../core/words.js";
const props = defineProps({ head: Boolean }), list = computed(() => S.apps[S.projectId] || []);
const app = computed(() => appOf(list.value, chat.value, S.pv.app[S.projectId])), state = computed(() => app.value?.state);
const SIZE = { tablet: { w: 768, h: 1024 }, phone: { w: 390, h: 844 } }, hole = ref(null), frame = computed(() => (S.app ? window.kural.frame : null));
const address = computed(() => (S.pv.url || app.value?.url || "").replace(/^https?:\/\//, ""));
let stop = null, url = "", turns = 0;
function leave() { stop?.(); stop = null; if (S.pv.pick) frame.value?.call("preview.do", { what: "unpick" }); if (S.pv.shown) { S.pv.shown = false; frame.value?.call("preview.hide"); } S.pv.pick = false; }
// the hole says where the view stands, also while the window changes. A new address or width shows it anew
// each on its own: one array from one getter counts as changed at every line the app prints
watch([hole, state, () => app.value?.url, () => S.pv.width], async () => {
  const mine = ++turns; leave(); await nextTick();
  if (mine !== turns || !frame.value || !hole.value || state.value !== "run" || !app.value.url) return;
  let first = true; url = app.value.url;
  stop = follow(hole.value, (rect) => { if (first) { first = false; S.pv.shown = true; const device = SIZE[S.pv.width]; const key = S.projectId + " " + app.value.id, old = S.pv.stale[key]; delete S.pv.stale[key]; frame.value.call("preview.show", { url, rect, ...(device ? { device } : {}) }).then(() => old && frame.value?.call("preview.do", { what: "reload" })); } else frame.value.call("preview.place", { rect }); });
}, { immediate: true, flush: "post" });
onUnmounted(leave);
const turn = (a) => (S.pv.app[S.projectId] = a.id, a.state === "run" || a.state === "start" ? A.appStop(S.projectId, a.id) : A.appStart(S.projectId, a.id));
const pick = () => { S.pv.pick = !S.pv.pick; frame.value.call("preview.do", { what: S.pv.pick ? "pick" : "unpick" }); };
const reload = () => frame.value.call("preview.do", { what: "reload" });
const fix = () => A.send(chat.value, `${app.value.repo} stopped with an error. Fix it.`, [{ k: "paste", t: "Output of " + app.value.cmd, data: (app.value.out || []).slice(-80).join("\n") }], { keep: true });
const errs = computed(() => S.pv.errors || []), fixThem = () => A.send(chat.value, `The page of ${app.value.repo} shows ${errs.value.length > 1 ? "errors" : "an error"} in its console. Fix ${errs.value.length > 1 ? "them" : "it"}.`, [{ k: "paste", t: "Console errors", data: errs.value.join("\n") }], { keep: true });
const apps = computed(() => list.value.map((a) => ({ t: repoName(a.repo), s: a.url || a.cmd, on: a === app.value, run: () => { S.pv.app[S.projectId] = a.id; } })));
const widths = computed(() => [["full", "Full"], ["tablet", "Tablet"], ["phone", "Phone"]].map(([id, t]) => ({ t, on: S.pv.width === id, run: () => (S.pv.width = id) })));
const NAME = { off: "Not running", start: "Starting", crash: "Stopped with an error" };
</script>
<template>
  <Teleport to="#right-head" :disabled="!head" defer><div v-if="app" class="pvb">
      <Menu name="pv-app" title="Choose an app" cls="btn q adr" :width="304" :items="apps"><span class="ell">{{ state === "run" ? address : repoName(app.repo) }}</span><Ic n="chevron" :s="12" /></Menu>
      <template v-if="state === 'run' && frame"><button class="ib" title="Reload" aria-label="Reload" @click="reload"><Ic n="refresh" /></button>
        <button class="ib" :class="{ on: S.pv.pick }" title="Select an element" aria-label="Select an element" :aria-pressed="S.pv.pick" @click="pick"><Ic n="inspect" /></button>
        <Menu name="pv-width" title="Width" cls="btn q" right :items="widths">{{ { full: "Full", tablet: "Tablet", phone: "Phone" }[S.pv.width] }}</Menu></template>
      <button v-if="state === 'run' || state === 'start'" class="btn q" @click="turn(app)">Stop</button></div></Teleport>
  <div class="pvw">
    <p v-if="!frame" class="s2 say">The preview is shown in the Kural app.</p>
    <p v-else-if="!app" class="s2 say">This project has no app Kural can start. Add a command on the project page.</p>
    <template v-else-if="state === 'run'"><p v-if="S.pv.error" class="bad err" role="alert">{{ S.pv.error }}</p><p v-else-if="app.note" class="s2 err" role="status">{{ app.note }}</p><div v-if="errs.length" class="err flex" role="status"><span class="bad ell grow" :title="errs.join('\n')">{{ errs.length }} {{ errs.length > 1 ? "errors" : "error" }} in the page</span><button class="btn q" :disabled="!chat || chat.status === 'run'" @click="fixThem">{{ errs.length > 1 ? "Fix them" : "Fix it" }}</button></div><div ref="hole" data-native class="hole" role="img" :aria-label="'Preview of ' + repoName(app.repo)" /></template>
    <div v-else class="say"><b class="t14">{{ NAME[state] }}</b><code class="mono">{{ app.cmd }}</code>
      <pre v-if="app.out?.length" class="mono scroll">{{ app.out.slice(-(state === "crash" ? 12 : 1)).join("\n") }}</pre>
      <span v-if="state === 'start'" class="s2"><i class="slash run" /> {{ app.note || "Waiting for the page" }}</span>
      <div v-if="state !== 'start'" class="flex"><button v-if="state === 'crash'" class="btn p" :disabled="!chat || chat.status === 'run'" @click="fix">Fix it</button><button class="btn" :class="{ p: state === 'off' && !chat?.items.some((i) => i.k === 'plan' && i.state === 'open') }" @click="turn(app)">{{ state === "crash" ? "Start again" : "Start" }}</button></div></div>
  </div>
</template>
<style scoped>
.pvb{flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:4px}.pvb>:first-child{flex:0 1 auto;min-width:0;margin-right:auto}.pvb :deep(.adr){min-width:0;max-width:100%}
.pvw{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--work)}.hole{flex:1;min-height:0}.err{padding:8px 16px}
.say{display:grid;gap:12px;justify-items:start;padding:24px;max-width:520px}.say pre{max-width:100%;max-height:240px;white-space:pre-wrap;color:var(--t2)}p.say{margin:0}
html.see .pvw:has(.hole){background:transparent}
</style>
