<script setup>
// The preview: the page of the customer beside the chat, or as the tab "@preview" in Code. It says what stops the page, and lets him point at an element.
import { computed, ref, shallowRef, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S, files, chat, base } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js";
import Bar from "./PreviewBar.vue"; import Panel from "./Panel.vue"; import Login from "./apps/Login.vue"; import Api from "./apps/Api.vue"; import Timer from "./apps/Timer.vue"; import Scanner from "./apps/Scanner.vue";
const PAGE = { "cell-panel/settings": Panel, "cell-panel/login": Login, "cell-api/docs": Api, "weld-timer/": Timer, "scanner-view/": Scanner }, SIZE = { tablet: [768, 1024], phone: [390, 844] };
const v = computed(() => A.pageOf(chat.value)), a = computed(() => v.value?.app), key = computed(() => (v.value ? a.value.id + v.value.path : "")), runs = computed(() => a.value?.state === "run"), inCode = computed(() => S.page === "code");

// ---------- the page follows the code. While he types a half word the last good page stays for a moment
const F = computed(() => S.files[a.value?.pid] || {}), stopper = computed(() => (runs.value ? A.brokenIn(a.value, v.value.path) : null)), next = computed(() => (key.value && !stopper.value ? A.PAGES[key.value].make(F.value) : null)), m = shallowRef(null), at = ref(""), bad = shallowRef(null); let t1, t2; const body = ref(null), stage = ref(null), box = ref({ w: 0, h: 0 });
const same = (x) => JSON.stringify(x), glow = (el) => { const c = "color-mix(in srgb,var(--accent-focus) 30%,transparent)", c0 = "color-mix(in srgb,var(--accent-focus) 0%,transparent)", all = el.dataset.el === "page", r = getComputedStyle(el).borderRadius; el.animate(all ? [{ boxShadow: `inset 0 0 0 200vmax ${c}` }, { boxShadow: `inset 0 0 0 200vmax ${c0}` }] : [{ boxShadow: `0 0 0 8px ${c}, inset 0 0 0 100vmax ${c}`, borderRadius: "4px" }, { boxShadow: `0 0 0 8px ${c0}, inset 0 0 0 100vmax ${c0}`, borderRadius: "4px" }], { duration: 1600, easing: "ease-out" }); };
const hidden = () => !!body.value && !body.value.clientWidth;   // behind another tab in Code: it catches up when he comes back
async function put() {
  const k = key.value, n = next.value; if (!n || hidden()) return; for (const p of A.PAGES[k].files) if (F.value[p]) A.GOOD[p] = F.value[p].text; const old = S.pv.seen[k], fresh = at.value !== k; at.value = k; m.value = n; bad.value = null; S.pv.seen[k] = n.els; if (!old) return;
  const new_ = Object.keys(n.els).filter((e) => old[e] !== n.els[e]); if (!new_.length) return; await nextTick(); if (fresh) await new Promise((r) => setTimeout(r, 200)); const l = new_.map(find).filter(Boolean), out = l.filter((e) => (e.dataset.el === "page" ? l.length === 1 : !new_.includes(around(e.dataset.el)) || around(e.dataset.el) === "page")); out.forEach(glow); out.find((e) => e.dataset.el !== "page")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
watch(() => [key.value, runs.value, same(next.value?.els), same(stopper.value)], ([k], was) => { clearTimeout(t1); clearTimeout(t2); if (k !== at.value || !m.value) { bad.value = stopper.value; if (stopper.value) m.value = null; return put(); } if (next.value) t1 = setTimeout(put, bad.value ? 0 : (chat.value?.status === "run" && a.value.errors.length ? 1300 : 160) * A.FAST.v); else if (stopper.value) t2 = setTimeout(() => (bad.value = stopper.value), bad.value ? 0 : 900 * A.FAST.v); }, { immediate: true });
const shown = computed(() => runs.value && !bad.value && m.value && at.value === key.value);
watch(() => a.value?.state, (n, o) => { if (o && n !== o && S.pv.pick) S.pv.pick = false; });

// ---------- width: the real size of a tablet or a phone, made small enough to fit
let ro; const dev = computed(() => { const s = SIZE[v.value?.width]; if (!s || !box.value.w) return null; const z = Math.min(1, (box.value.w - 32) / s[0], (box.value.h - 32) / s[1]); return { width: s[0] + "px", height: s[1] + "px", zoom: Math.max(0.2, z) }; });
const measure = () => (box.value = { w: body.value?.clientWidth || 0, h: body.value?.clientHeight || 0 });

// ---------- select an element: point at it, click, and it stands as a chip in the box of the chat. Shift adds more
const hov = ref(null), marks = ref([]), app = computed(() => key.value), chips = computed(() => (chat.value?.draft?.chips || []).filter((c) => c.k === "element" && c.data?.app === app.value)); let raf;
const around = (id) => find(id)?.parentElement?.closest("[data-el]")?.dataset.el || "", find = (id) => stage.value?.querySelector(`[data-el="${CSS.escape(id)}"]`), names = computed(() => [...new Set([hov.value, ...chips.value.map((c) => c.data.id)].filter(Boolean))]);
function draw() {   // the frames follow scrolling, resizing and zooming
  const r = stage.value?.getBoundingClientRect(), z = r ? r.width / stage.value.offsetWidth || 1 : 1, out = []; for (const id of names.value) { const e = find(id); if (!e) continue; const q = e.getBoundingClientRect(), g = /^[hbvn]:/.test(id) ? 2 : id === "page" || id === "title" && a.value.id === "cell-panel" && v.value.path === "/settings" ? -2 : 4, x = (q.left - r.left) / z - g, y = (q.top - r.top) / z - g; out.push({ id, t: e.dataset.name, hot: id === hov.value, x: +x.toFixed(1), y: +y.toFixed(1), w: +(q.width / z + 2 * g).toFixed(1), h: +(q.height / z + 2 * g).toFixed(1), in: y < 26 }); }
  if (same(out) !== same(marks.value)) marks.value = out; raf = names.value.length ? requestAnimationFrame(draw) : 0;
}
watch(() => [names.value.length, shown.value], async () => { cancelAnimationFrame(raf); await nextTick(); if (shown.value) draw(); else marks.value = []; }, { immediate: true });
// the smallest thing under the mouse: the handle before the bar, the bar before the slider. Alt means what is around it
let last = null, was = null; function under(e) {
  const t = e.target, own = t.closest?.("[data-el]"); if (!own) return null; let best = own, size = 1 / 0; if (!t.closest(".kb")) for (const x of own.querySelectorAll("[data-el]")) { const r = x.getBoundingClientRect(), p = x.dataset.el[0] === "b" && x.dataset.el[1] === ":" ? 4 : 1, n = r.width * r.height; if (e.clientX >= r.left - p && e.clientX <= r.right + p && e.clientY >= r.top - p && e.clientY <= r.bottom + p && n < size) { best = x; size = n; } }
  const id = best.dataset.el; return e.altKey ? around(id) || id : id;
}
const over = (e) => { if (S.pv.pick) { last = { target: e.target, clientX: e.clientX, clientY: e.clientY }; hov.value = under(e); } }, block = (e) => { if (S.pv.pick) { e.preventDefault(); e.stopPropagation(); } };
const drop = (l) => { const d = chat.value.draft; d.chips = d.chips.filter((c) => !l.includes(c)); };
function choose(id, add) {
  const e = find(id), c = chat.value; if (!e || !c) return; const have = chips.value.find((x) => x.data.id === id); if (have && add) return drop([have]); if (!add) drop(chips.value.filter((x) => x !== have)); if (!have || !add) { if (have) drop([have]); const chip = { k: "element", t: e.dataset.name, data: { app: app.value, id, ...JSON.parse(e.dataset.more || "{}") } }; if (add && S.narrow) c.draft.chips.push(chip); else A.addChip(chip, c); }   // a small window shows the chat now, unless he wants to choose more
}
const click = (e) => { if (!S.pv.pick) return; block(e); const id = under(e); if (!id) return; const one = chips.value.length === 1 && chips.value[0].data.id, again = !e.shiftKey && !e.altKey && was?.hit === id && was.now === one, now = again ? around(one) || id : id; was = { hit: id, now }; choose(now, e.shiftKey); };   // a second click takes what is around it
function keys(e) {
  if (!S.pv.pick || S.page === "settings") return; if (e.key === "Alt" && last) { hov.value = under({ ...last, altKey: e.type === "keydown" }); if (e.type === "keydown") e.preventDefault(); } if (e.type === "keyup") return; if (e.key === "Escape") { S.pv.pick = false; e.preventDefault(); e.stopPropagation(); return; } if (e.target.closest?.("textarea,input:not([type=range])") && !stage.value?.contains(e.target)) return;
  const l = [...(stage.value?.querySelectorAll("[data-el]") || [])].map((x) => x.dataset.el); if (e.key === "Tab" && l.length) { e.preventDefault(); hov.value = l[(l.indexOf(hov.value) + (e.shiftKey ? -1 : 1) + l.length) % l.length]; } else if (e.key === "Enter" && hov.value) { block(e); choose(hov.value, e.shiftKey); }
}
watch(() => box.value.w > 0, (on, was) => { if (on && was !== undefined) put(); else if (!on) S.pv.pick = false; }); watch(() => S.pv.pick, (o) => { if (!o) hov.value = null; }); watch(() => [S.chatId, chat.value?.items.length, key.value], () => (S.pv.pick = false));
// a small window: Esc goes back to the chat
const leave = (e) => { if (e.key !== "Escape" || e.defaultPrevented || !S.narrow || S.page !== "chat" || S.menu || S.dialog || S.list || S.line.pop) return; e.preventDefault(); S.right = null; };
const root = ref(null); watch(() => [a.value?.state, shown.value, bad.value, key.value, S.pv.turn], async () => { const had = root.value?.contains(document.activeElement); await nextTick(); if (had && document.activeElement === document.body) root.value?.focus({ preventScroll: true }); });
const fix = () => A.fixApp(a.value, v.value.path), first = computed(() => A.apps(chat.value?.project)[0]);
onMounted(() => { ro = new ResizeObserver(measure); ro.observe(body.value); measure(); addEventListener("keydown", keys, true); addEventListener("keyup", keys, true); addEventListener("keydown", leave); nextTick(() => { if (!document.activeElement || document.activeElement === document.body) root.value?.focus({ preventScroll: true }); }); }); onUnmounted(() => { ro?.disconnect(); clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf); S.pv.pick = false; removeEventListener("keydown", keys, true); removeEventListener("keyup", keys, true); removeEventListener("keydown", leave); });
</script>
<template>
  <div ref="root" class="pv" tabindex="-1"><div v-if="inCode" class="head pbar"><Bar :v="v" :ok="!!shown" @fix="fix" /></div><Teleport v-else defer to="#right-head"><Bar :v="v" :ok="!!shown" @fix="fix" /></Teleport>
    <div ref="body" class="bd" :class="{ dev: dev && shown }">
      <div v-if="!v" class="say"><p>{{ first ? "This chat has no page to show." : "This project has no page to show." }}</p><button v-if="first" class="btn" @click="A.setPage(chat, first)">Show {{ first.repo }}</button></div>
      <div v-else-if="a.state === 'off'" class="say"><p>{{ a.repo }} is not running.</p><code class="mono s2">{{ a.cmd }}</code><button class="btn p" @click="A.startApp(a)">Start</button></div>
      <div v-else-if="a.state === 'start'" class="say" role="status"><p>Starting {{ a.repo }}</p><code class="mono s3 ell">{{ a.out.at(-1) }}</code></div>
      <div v-else-if="a.state === 'crash'" class="say w"><p>{{ a.repo }} stopped with an error.</p><pre class="mono scroll"><span v-for="(l, i) in a.out.slice(-6)" :key="i" :class="{ bad: /error:|Error|not found/i.test(l) && !/^npm error (npm|code|$)/.test(l) && !/Lifecycle/.test(l) }">{{ l }}
</span></pre><div class="flex"><button class="btn p" @click="fix">Fix it</button><button class="btn" @click="A.startApp(a)">Start again</button></div></div>
      <div v-else-if="bad" class="say w"><p>{{ base(bad.file) }} is broken, so the page can’t be shown.</p><p class="s2">Line {{ bad.line }}: {{ bad.t }}</p><pre class="mono scroll"><span v-for="[n, s, here] in bad.code" :key="n" :class="{ here }"><i>{{ n }}</i>{{ s || " " }}
</span></pre><div class="flex"><button class="btn p" @click="fix">Fix it</button><button class="btn" @click="A.openFile(bad.file, bad.line)">Open the file</button></div></div>
      <div v-else-if="shown" ref="stage" class="stage" :class="{ pick: S.pv.pick }" @pointermove.capture="over" @pointerleave="hov = null" @pointerdown.capture="block" @mousedown.capture="block" @click.capture="click"><div class="frame" :style="dev"><component :is="PAGE[key]" :key="key + (S.pv.turn || 0)" :m="m" :width="v.width" @go="(p) => A.setPage(chat, a, p)" /></div>
        <i v-for="k in marks" :key="k.id" class="mk" :class="{ hot: k.hot }" :style="{ left: k.x + 'px', top: k.y + 'px', width: k.w + 'px', height: k.h + 'px' }"><b :class="{ in: k.in, dn: /^b:/.test(k.id) }">{{ k.t }}</b></i></div></div>
    <div v-if="runs && a.note && !bad" class="note" role="status"><span class="grow">{{ a.note }}</span><button class="ib" title="Close" aria-label="Close" @click="a.note = ''"><Ic n="close" :s="12" /></button></div></div>
</template>
<style scoped>
.pv:focus{outline:none}.pv:focus-visible{outline:2px solid var(--accent-focus);outline-offset:-2px}.pv{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;width:100%}.pbar{padding-left:8px;gap:4px}.bd{flex:1;min-height:0;min-width:0;display:flex;position:relative;overflow:hidden}.bd.dev{background:var(--bg)}
.say{margin:auto;padding:24px;display:flex;flex-direction:column;align-items:center;gap:12px;max-width:100%;text-align:center}.say code{max-width:100%}.say .btn{margin-top:4px}.say.w{align-items:flex-start;text-align:left;width:min(100%,520px)}.say.w>p+p{margin-top:-8px}pre{max-width:100%;width:100%;line-height:20px;color:var(--t2);padding:4px 0}pre span{display:block;white-space:pre;height:20px}pre i{font-style:normal;display:inline-block;width:32px;color:var(--t3)}pre .here{color:var(--t1);background:var(--hov);width:max-content;min-width:100%}pre .bad{color:var(--bad)}
.stage{flex:1;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}.frame{width:100%;height:100%;flex:none;overflow:hidden}.dev .frame{outline:1px solid var(--line2);border-radius:6px}
.pick,.pick :deep(*){cursor:crosshair!important}.mk{position:absolute;pointer-events:none;border:2px solid var(--accent-focus);border-radius:4px;z-index:2}.mk b{position:absolute;left:-2px;bottom:calc(100% + 4px);background:var(--up);color:var(--t1);font:500 12px/16px var(--ui),sans-serif;padding:2px 6px;border-radius:4px;white-space:nowrap}.mk b.dn{bottom:auto;top:calc(100% + 4px)}.mk b.in{bottom:auto;top:4px;left:4px}
:global(.main:not(:has(> .talk)) > .rgt){flex:1}/* small window: the right side stands alone and takes the whole width */
.note{flex:none;display:flex;align-items:center;gap:8px;height:32px;padding:0 4px 0 16px;border-top:1px solid var(--line);color:var(--t2)}
/* one name at a time: the element under the pointer wins */.mk:not(:last-child) b{display:none}
</style>
