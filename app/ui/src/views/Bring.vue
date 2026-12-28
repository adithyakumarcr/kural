<script setup>
// The wizard that brings over what Kural 1.x left here, inside the box of views/Dialogs.vue: what was found, the work, what came along.
// Which of the three it is says state.import; closing it (core/move.js shut) means what the button on the left of it says.
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue"; import { S } from "../core/store.js"; import * as A from "../core/actions.js"; import * as M from "../core/move.js"; import { Ic } from "../parts/index.js";
const root = ref(null), fresh = ref(null), failed = ref(""), off = reactive({}), busy = ref(false), more = ref(false);
const i = computed(() => S.import), step = computed(() => (i.value?.state === "run" ? 2 : i.value?.state === "done" ? 3 : 1));
const found = computed(() => fresh.value || i.value?.found || null), rows = computed(() => M.rowsOf(found.value)), picked = computed(() => rows.value.filter((r) => !r.off && !off[r.id]).map((r) => r.id));
async function look() { const r = await A.call("import.look"); if (r.ok) fresh.value = r; else failed.value = r.t || "What Kural 1.3 left here couldn’t be read."; }
onMounted(() => { if (step.value === 1 && i.value?.state !== "new") look(); });
async function go() { if (!meant()) return; busy.value = true; await A.act("import.run", { what: picked.value }); busy.value = false; }
// It came by itself while they were typing, or another step stands where they just clicked (a double click, a held Return): that was not meant for this button
let still = S.import?.raise ? Date.now() + 700 : 0; const meant = () => Date.now() >= still;
const shut = () => meant() && M.shut(), help = (h) => meant() && M.help(h), projects = () => { if (meant()) { M.shut(); A.welcome(); } };
// another step stands here: the keyboard goes to its main button
watch(step, () => { still = Date.now() + 500; more.value = false; nextTick(() => root.value?.querySelector("[data-main]")?.focus()); });
// (while it looks, "Close" has the keyboard: it is "Not now" once something is found)
watch(rows, () => nextTick(() => (document.activeElement === document.body || document.activeElement?.closest?.(".bring .foot")) && root.value?.querySelector("[data-main]:not(:disabled)")?.focus()));
const came = computed(() => (i.value?.all || []).flatMap((w) => (w === "settings" ? [w, "texts"] : [w])).filter((w) => i.value.done?.[w]).map((w) => M.many(i.value.done[w], ...M.COUNT[w])));
const hands = computed(() => (i.value?.hands || []).map((h) => ({ ...h, ok: M.isDone(h) })).sort((a, b) => (a.k === "ai") - (b.k === "ai")));
const title = computed(() => (step.value === 2 ? "Bringing over" : step.value === 3 ? (i.value.page ? "Not everything came along yet" : came.value.length ? "It came along" : "Nothing new came along") : i.value?.state === "new" ? "Welcome to Kural 2" : "Bring over from Kural 1.3"));
const BUTTON = { device: "Set up", ai: "Add ChatGPT", again: "Try again" }, how = (w) => { const at = i.value.all.indexOf(i.value.what), n = i.value.all.indexOf(w); return n < at ? "ok" : n === at ? "now" : ""; };
const quote = (t) => t.replaceAll("'", "’");
</script>
<template>
  <div ref="root" class="bring">
    <header><h2 id="dlg-h" class="t16">{{ title }}</h2><span v-if="step > 1 || rows.length" class="s3">Step {{ step }} of 3</span></header>
    <template v-if="step === 1">
      <p v-if="failed" class="s2" role="alert">{{ failed }}</p><p v-else-if="!found" class="s3" role="status">Looking...</p>
      <p v-else-if="!rows.length" class="s2">There is nothing new from Kural 1.3.</p>
      <template v-else><p class="s2">This is on your computer{{ found.version ? ` from Kural ${found.version}` : " from Kural 1.x" }}. It is copied, and nothing there is changed.</p>
        <div class="list"><button v-for="r in rows" :key="r.id" type="button" class="row two" role="checkbox" :aria-checked="!r.off && !off[r.id]" :disabled="r.off || busy" @click="off[r.id] = !off[r.id]"><i class="ck" :class="{ on: !r.off && !off[r.id] }"><Ic n="check" /></i><span class="n">{{ r.t }}<small v-if="r.s">{{ r.s }}</small></span></button></div></template>
      <div class="foot"><button v-if="rows.some((r) => !r.off)" type="button" class="btn p" data-main autofocus :disabled="busy || !picked.length" @click="go">Bring over</button><button type="button" class="btn q" :data-main="rows.some((r) => !r.off) ? null : ''" :title="i?.page ? 'It stays in Settings until you do it' : null" @click="shut">{{ rows.some((r) => !r.off) ? "Not now" : "Close" }}</button></div>
    </template>
    <template v-else-if="step === 2">
      <div class="list" role="status"><div v-for="w in i.all" :key="w" class="row ln" :class="how(w)"><span class="ell">{{ M.NAME[w] }}</span><span class="end">{{ how(w) === "ok" ? i.done[w] || "" : how(w) === "now" && i.of ? `${i.n} of ${i.of}` : "" }}<Ic v-if="how(w) === 'ok'" n="check" /></span></div></div>
      <div class="bar" role="progressbar" :aria-valuenow="M.percent(i)" aria-valuemin="0" aria-valuemax="100" aria-label="Bringing over"><i :style="{ width: M.percent(i) + '%' }" /></div>
      <div class="foot"><button type="button" class="btn" data-main autofocus @click="shut">Go on in the background</button></div>
    </template>
    <template v-else>
      <div class="body scroll">
        <p v-if="came.length" class="s2">{{ M.some(came, 9) }}.</p><p v-if="i.named" class="s2 named">{{ quote(i.named) }}</p>
        <template v-if="hands.length"><h3 class="h2">For you</h3>
          <div v-for="h in hands" :key="h.k + (h.id || h.what)" class="set"><span class="n">{{ quote(h.t) }}<small>{{ h.ok ? "Ready" : quote(h.s || "") }}</small></span><Ic v-if="h.ok" n="check" class="s3" /><button v-else type="button" class="btn" :aria-label="`${BUTTON[h.k]}: ${h.t}`" @click="help(h)">{{ BUTTON[h.k] }}</button></div></template>
        <template v-if="i.left.length"><button type="button" class="btn q un" :aria-expanded="more" @click="more = !more">What to know about the rest<Ic n="chevron" :s="12" :class="{ up: more }" /></button>
          <ul v-if="more" class="s2"><li v-for="t in i.left" :key="t">{{ quote(t) }}</li></ul></template>
      </div>
      <div class="foot"><button type="button" class="btn p" data-main autofocus @click="shut">Done</button><button v-if="i.done.chats" type="button" class="btn q" title="They are under Recent on the Welcome page" @click="projects">Show my projects</button></div>
    </template>
  </div>
</template>
<style scoped>
.bring{display:flex;flex-direction:column;gap:12px;min-height:0;max-height:min(600px,calc(100cqh - 88px))}
header{display:flex;align-items:baseline;gap:12px;justify-content:space-between}
.list{display:grid;margin:0 -8px;min-height:0;overflow:auto}.row.two{gap:12px}.row .ck{margin-top:2px}.n{min-width:0;flex:1;overflow-wrap:anywhere}.row:disabled .ck{opacity:.4}
.ln{color:var(--t3)}.ln.ok,.ln.now{color:var(--t1)}
.bar{height:4px;border-radius:2px;background:var(--fill);overflow:clip;flex:none}.bar i{display:block;height:100%;background:var(--acc);transition:width .2s}
.body{min-height:0;margin:0 -8px;padding:0 8px 3px}.list .row{outline-offset:-2px}.body p{margin:0}.body .named{margin-top:8px}.h2{margin:16px 0 0;font-size:13px;line-height:20px}.set:last-of-type{border-bottom:0}.set{gap:12px}
.un{margin:12px 0 0 -8px}.up{transform:rotate(180deg)}ul{margin:4px 0 0;padding-left:18px;display:grid;gap:6px;overflow-wrap:anywhere}
.foot{display:flex;gap:8px;margin-top:4px;flex:none}.foot .btn{height:32px;padding:0 14px}
</style>
