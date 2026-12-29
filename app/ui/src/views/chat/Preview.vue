<script setup>
// The preview: the page of the customer beside the chat. The page itself is a native view of the frame, this leaves it a hole
// and says where it is. Above it one bar: which app, reload, Design, width, start and stop.
// The app and the AI's page (docs/2.0/browser.md) take turns in this one place, with the same bar. Design works on both, as long as it is the app: core/design.js.
import { computed, ref, watch, nextTick, onUnmounted } from "vue"; import { S, chat, repoName, mod } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { appPlace, putApp } from "../../core/places.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { follow } from "../../core/native.js"; import { appOf, whyOf } from "../../core/words.js"; import { D } from "../../core/design.js"; import * as K from "../../core/design.js"; import Design from "./Design.vue"; import DesignBar from "./DesignBar.vue"; import { pageHere, pageOf, lineOf, goOn } from "../../core/browse.js"; import { near } from "../../core/store.js";
const props = defineProps({ head: Boolean }), list = computed(() => S.apps[S.projectId] || []);
const app = computed(() => appOf(list.value, chat.value, S.pv.app[S.projectId] ?? appPlace(S.projectId))), state = computed(() => app.value?.state);
const SIZE = { tablet: { w: 768, h: 1024 }, phone: { w: 390, h: 844 } }, hole = ref(null), frame = computed(() => (S.app ? window.kural.frame : null));
const address = computed(() => bare(S.pv.url || app.value?.url));
// the AI's own page, when this chat has one: it stands here instead of the app
const page = computed(pageHere), who = computed(() => (page.value ? near.value || chat.value : null)), line = computed(() => lineOf(who.value, page.value)), bare = (u) => (u || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
const say = (what) => frame.value.call("preview.do", { what }), busy = computed(() => page.value?.hand === "ai" && who.value?.status !== "idle"), again = () => frame.value.call("preview.do", { what: "reload" });
// its page is the app's, and the app doesn't run: trying again alone helps nobody. It is started, and the page comes when it answers
const site = (u) => bare(u).split("/")[0].replace("127.0.0.1", "localhost"), ran = ref({}); watch(() => app.value?.url, (u) => { if (u) ran.value = { ...ran.value, [app.value.id]: site(u) }; }, { immediate: true });
const dead = computed(() => !!(page.value?.error && app.value && ["off", "crash"].includes(state.value) && ran.value[app.value.id] === site(page.value.url))), begun = ref(""), start = () => { begun.value = page.value.page; A.appStart(S.projectId, app.value.id); };
watch([state, () => app.value?.url], ([s, u]) => { if (!begun.value || (s === "run" ? !u : s === "start")) return; if (s === "run" && page.value?.page === begun.value && page.value.error) again(); begun.value = ""; });
let stop = null, url = "", turns = 0;
function leave() { stop?.(); stop = null; if (S.pv.shown) { S.pv.shown = false; frame.value?.call("preview.hide"); } }
// the hole says where the view stands, also while the window changes. A new address or width shows it anew
// each on its own: one array from one getter counts as changed at every line the app prints
watch([hole, state, () => app.value?.url, () => S.pv.width, () => page.value?.page], async () => {
  const mine = ++turns; leave(); await nextTick();
  if (mine === turns && frame.value && hole.value && page.value) { const id = page.value.page; let first = true; stop = follow(hole.value, (rect) => { if (first) { first = false; S.pv.shown = true; frame.value.call("preview.show", { url: "", rect, page: id }).then((r) => { if (r?.ok === false) delete S.pages[id]; }); } else frame.value.call("preview.place", { rect }); }); return; }
  if (mine !== turns || !frame.value || !hole.value || state.value !== "run" || !app.value.url) return;
  let first = true; url = app.value.url;
  stop = follow(hole.value, (rect) => { if (first) { first = false; S.pv.shown = true; const device = SIZE[S.pv.width]; const key = S.projectId + " " + app.value.id, old = S.pv.stale[key]; delete S.pv.stale[key]; frame.value.call("preview.show", { url, rect, ...(device ? { device } : {}) }).then((r) => old && !r?.fresh && frame.value?.call("preview.do", { what: "reload" })); } else frame.value.call("preview.place", { rect }); });
}, { immediate: true, flush: "post" });
onUnmounted(leave);
// A page Kural serves itself has nobody who loads it anew when a file changes. And errors that were repaired only go with a new page, also where a server puts new code into the old one
const renew = () => { if (S.pv.shown && !page.value) frame.value?.call("preview.do", { what: "reload" }); else if (app.value) S.pv.stale[S.projectId + " " + app.value.id] = true; };
watch(() => [app.value?.id, app.value?.n || 0], ([id, n], [was, m]) => { if (id === was && n > m) renew(); });
const mended = computed(() => { const i = chat.value?.items.findLast((x) => x.k === "files"); return i && app.value && i.f?.some(([f]) => f.startsWith(app.value.repo + "/")) ? i.id : ""; });
watch(() => [chat.value?.id, mended.value], ([id, now], [was, old]) => { const l = S.pv.errors; if (id === was && now && now !== old && l?.length && !app.value?.n) setTimeout(() => S.pv.errors === l && renew(), 1500); });
const choose = (a) => { S.pv.app[S.projectId] = a.id; putApp(S.projectId, a.id); }, turn = (a) => (choose(a), a.state === "run" || a.state === "start" ? A.appStop(S.projectId, a.id) : A.appStart(S.projectId, a.id));
// Design (core/design.js): the page is worked on. It ends when the page goes and when Kural works in it; what waits is there again the next time, also when the other page shows the same app
const sheet = ref(null), shows = computed(() => (page.value ? list.value.find((a) => (a.url ? site(a.url) : ran.value[a.id]) === site(page.value.url)) : app.value)), of = computed(() => (page.value && !shows.value ? `page ${page.value.page}` : shows.value ? `${S.projectId} ${shows.value.id}` : ""));
const may = computed(() => S.pv.shown && (page.value ? !!page.value.app && !page.value.error && !!page.value.url : !S.pv.error && S.pv.mine !== false)), design = () => (D.on ? K.stop() : may.value && K.start(of.value, page.value?.page || "")), waits = computed(() => K.waits(of.value));
watch([state, of, () => page.value?.page, () => page.value?.error || S.pv.error], () => K.stop()); watch(() => page.value?.hand === "ai" && page.value.page, (on) => on && K.stop()); onUnmounted(() => { K.stop(); K.keyed(null); });
watch(() => S.pv.shown, (on) => K.keyed(on ? design : null), { immediate: true });
const fix = () => A.send(chat.value, `${app.value.repo} stopped with an error. Fix it.`, [{ k: "paste", t: "Output of " + app.value.cmd, data: (app.value.out || []).slice(-80).join("\n") }], { keep: true });
const errs = computed(() => S.pv.errors || []), fixThem = (_, c = chat.value, l = errs.value, of = app.value.repo) => A.send(c, `The page of ${of} shows ${l.length > 1 ? "errors" : "an error"} in its console. Fix ${l.length > 1 ? "them" : "it"}.`, [{ k: "paste", t: "Console errors", data: l.join("\n") }], { keep: true }), fixIts = () => fixThem(null, who.value, page.value.errors, app.value?.repo || bare(page.value.url));
const own = computed(() => { const c = near.value || chat.value; return c && pageOf(c.id); }), apps = computed(() => [...list.value.map((a) => ({ t: repoName(a.repo), s: a.url || a.cmd, on: !page.value && a === app.value, run: () => { choose(a); if (own.value) S.pv.app0[own.value.page] = true; } })), ...(own.value ? [{ t: "Kural’s page", s: bare(own.value.url), on: !!page.value, run: () => { delete S.pv.app0[own.value.page]; } }] : [])]);
const WIDE = { full: "Full", tablet: "Tablet", phone: "Phone" }, widths = computed(() => Object.entries(WIDE).map(([id, t]) => ({ t, on: (page.value ? page.value.width : S.pv.width) === id, run: () => (page.value ? say(id) : (S.pv.width = id)) })));
const NAME = { off: "Not running", start: "Starting", crash: "Stopped with an error" };
</script>
<template>
  <Teleport to="#right-head" :disabled="!head" defer><div v-if="page || app" class="pvb"><Menu v-if="!page || apps.length > 1" name="pv-app" :title="page ? 'Choose what is shown' : 'Choose an app'" cls="btn q adr" :width="304" :items="apps"><span class="ell">{{ page ? bare(page.url) || "Kural’s page" : state === "run" ? address : repoName(app.repo) }}</span><Ic n="chevron" :s="12" /></Menu><span v-else class="s2 ell adr" :title="page.url">{{ bare(page.url) || "Kural’s page" }}</span>
      <template v-if="page || (state === 'run' && frame)"><button class="ib" title="Reload" aria-label="Reload" :disabled="busy" @click="again"><Ic n="refresh" /></button>
        <button v-if="!page || page.app" class="btn q dsb" :class="{ on: D.on }" :title="D.on ? 'End Design (Esc)' : `Point at the page, draw on it, change it by hand (${mod}Shift+D)`" :aria-pressed="D.on" :disabled="!may" @click="design">Design<span v-if="waits && !D.on" class="cnt">{{ waits }}</span></button>
        <Menu v-if="!busy" name="pv-width" title="Width" cls="btn q" right :items="widths">{{ WIDE[page ? page.width : S.pv.width] || "Full" }}</Menu><button v-else class="btn q" disabled>{{ WIDE[page.width] || "Full" }}</button></template>
      <button v-if="!page && (state === 'run' || state === 'start')" class="btn q" @click="turn(app)">Stop</button></div></Teleport>
  <div class="pvw">
    <p v-if="!frame" class="s2 say">The preview is shown in the Kural app.</p>
    <template v-else-if="page"><div v-if="line || !D.on" class="now" role="status"><template v-if="line"><i v-if="line.run" class="slash run" /><span class="ell grow" :class="{ bad: line.bad }" :title="line.more || (line.t.length > 60 ? line.t : null)">{{ line.t }}</span><button v-if="line.does === 'stop'" class="btn q" @click="A.stop(who)">Stop</button><button v-else-if="line.does === 'goon'" class="btn" @click="goOn">Go on</button><button v-else-if="line.does === 'again' && dead" class="btn" @click="start">Start {{ repoName(app.repo) }}</button><span v-else-if="line.does === 'again' && state === 'start' && begun" class="s2">Starting</span><button v-else-if="line.does === 'again'" class="btn" @click="again">Try again</button><button v-else-if="line.does === 'fix'" class="btn q" @click="fixIts">{{ line.n > 1 ? "Fix them" : "Fix it" }}</button></template><span v-else class="ell s3" :title="page.title?.length > 60 ? page.title : null">{{ page.title || "Kural’s page" }}</span></div>
      <DesignBar v-if="D.on" @home="sheet?.home()" /><div ref="hole" data-native class="hole" :role="D.on ? null : 'img'" :aria-label="D.on ? null : 'Kural’s page: ' + bare(page.url)"><Design v-if="D.on" ref="sheet" :app="shows" /></div></template>
    <div v-else-if="!app" class="say"><span class="s2">Kural doesn’t know how the app of this project starts.</span><button class="btn" @click="A.go('project')">Add a command</button></div>
    <template v-else-if="state === 'run'"><p v-if="S.pv.error" class="bad err" role="alert">{{ S.pv.error }}</p><p v-else-if="app.note" class="s2 err" role="status">{{ app.note }}</p><div v-if="errs.length" class="err flex" role="status"><span class="bad ell grow" :title="errs.join('\n')">{{ errs.length }} {{ errs.length > 1 ? "errors" : "error" }} in the page</span><button class="btn q" :disabled="!chat || chat.status === 'run'" @click="fixThem">{{ errs.length > 1 ? "Fix them" : "Fix it" }}</button></div><DesignBar v-if="D.on" @home="sheet?.home()" /><div ref="hole" data-native class="hole" :role="D.on ? null : 'img'" :aria-label="D.on ? null : 'Preview of ' + repoName(app.repo)"><Design v-if="D.on" ref="sheet" :app="app" /></div></template>
    <div v-else class="say"><b class="t14">{{ NAME[state] }}</b><code v-if="app.cmd" class="mono">{{ app.cmd }}</code>
      <span v-if="state === 'crash' && whyOf(app)" class="why">{{ whyOf(app) }}</span>
      <pre v-if="app.out?.length" class="mono scroll">{{ app.out.slice(-(state === "crash" ? 12 : 1)).filter((l) => state !== "crash" || l !== app.note).join("\n") }}</pre>
      <span v-if="state === 'start'" class="s2"><i class="slash run" /> {{ app.note || "Waiting for the page" }}</span>
      <div v-if="state !== 'start'" class="flex"><button v-if="state === 'crash'" class="btn p" :disabled="!chat || chat.status === 'run'" @click="fix">Fix it</button><button class="btn" :class="{ p: state === 'off' && !chat?.items.some((i) => i.k === 'plan' && i.state === 'open') }" @click="turn(app)">{{ state === "crash" ? "Start again" : "Start" }}</button></div></div>
  </div>
</template>
<style scoped>
.pvb{flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:4px}.pvb>*{flex:none}.pvb>:first-child{flex:0 1 auto;min-width:0;margin-right:auto}.pvb :deep(.adr){min-width:0;max-width:100%}
.pvw{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--work)}.hole{flex:1;min-height:0}.now{display:flex;align-items:center;gap:8px;min-height:36px;padding:4px 8px 4px 16px;font-size:13px;line-height:20px;background:var(--work)}.err{padding:8px 16px}.dsb.on{color:var(--t1);background:var(--sel)}
.say{display:grid;gap:12px;justify-items:start;padding:24px;max-width:520px}.say .why{overflow-wrap:anywhere}.say pre{max-width:100%;max-height:240px;white-space:pre-wrap;color:var(--t2)}p.say{margin:0}
html.see .pvw:has(.hole){background:transparent}
</style>
