<script>
/** Whose chat was opened from which card: back from it, the list stands at its line again. */
const was = new Map();
</script>
<script setup>
// Many agents in their card (Agents.vue): a field with a slash for each, to see at a glance how far they are, and under it a list in groups, those that need him
// first. Only the lines in sight are drawn, and nothing jumps away under his pointer: while he moves over the list or walks in it with the keys, everyone keeps the
// place it has for some seconds (what it does goes on in its line). Arrows, Home and End walk, Enter opens.
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from "vue"; import { worksWith } from "../../core/ais.js"; import { SLASH, grouped, word } from "./agents.js"; import { kept } from "./kept.js"; import { Ic } from "../../parts/index.js"; import { colorOf } from "../../core/roles.js";
const p = defineProps({ it: Object, on: Boolean, clock: Function, role: Function }), emit = defineEmits(["open", "stop"]);
const H = 28, SEEN = 9, box = ref(null), by = computed(() => new Map(p.it.list.map((x) => [x.chat, x]))), still = ref(false), inside = ref(false), rows = shallowRef([]), cur = ref("");
let calm = 0; const hold = () => { still.value = true; clearTimeout(calm); calm = setTimeout(() => (still.value = false), 3000); }, free = () => { clearTimeout(calm); still.value = false; }; onUnmounted(free);
watch(() => [still.value, p.it.list.map((x) => x.state).join(), p.it.low], ([on]) => { if (!on || !rows.value.length || !p.on) rows.value = grouped(p.it.list, p.it.low); }, { immediate: true });
const at = kept("crowd " + p.it.id, () => ref(0)), height = computed(() => Math.min(SEEN, rows.value.length) * H), sight = computed(() => { const a = Math.max(0, Math.floor(at.value / H) - 3), b = a + SEEN + 7; return rows.value.map((r, i) => ({ ...r, i })).filter((r) => (r.i >= a && r.i < b) || (inside.value && r.x === cur.value)); });
const lines = computed(() => rows.value.filter((r) => r.x)), first = computed(() => (lines.value.some((r) => r.x === cur.value) ? cur.value : lines.value[0]?.x));
{ const id = was.get(p.it.id), i = id ? rows.value.findIndex((r) => r.x === id) : -1; was.delete(p.it.id); if (i >= 0) { cur.value = id; inside.value = true; at.value = Math.max(0, i - 4) * H; } }
const go = (id) => { was.set(p.it.id, id); emit("open", id); };
watch(() => p.on, (v) => { if (!v && box.value && !still.value) box.value.scrollTop = at.value = 0; });      // over: what went wrong stands first
watch(box, (el) => { if (el) el.scrollTop = at.value; });
async function key(e) {
  const l = lines.value, i = l.findIndex((r) => r.x === cur.value), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1, PageDown: i + SEEN - 1, PageUp: i - SEEN + 1 }[e.key]; if (to === undefined) return; e.preventDefault(); hold(); const r = l[Math.min(l.length - 1, Math.max(0, to))]; if (!r) return; cur.value = r.x;
  const y = rows.value.indexOf(r) * H, el = box.value; if (y < el.scrollTop + H) el.scrollTop = Math.max(0, y - H); else if (y + H > el.scrollTop + el.clientHeight) el.scrollTop = y + H - el.clientHeight; at.value = el.scrollTop; await nextTick(); el.querySelector(`[data-agent="${r.x}"]`)?.focus({ preventScroll: true });
}
const wide = computed(() => Math.min(60, Math.max(...p.it.list.map((x) => x.t.length + (p.role(x) ? p.role(x).length + 1 : 0) + (x.role?.sign ? 3 : 0))) + 1) + "ch");      // the names of all, so that nothing moves while he scrolls
const left = (e) => { if (!box.value?.contains(e.relatedTarget)) inside.value = false; };
// the field: one listener for all. A thousand are still a field, more would only be noise
const dots = computed(() => (p.it.list.length <= 1000 ? p.it.list : [])), tell = (x) => `${x.t}, ${word(x, p.it.low)}`, hit = (e) => { const id = e.target.closest?.("[data-dot]")?.dataset.dot; if (id) go(id); };
</script>
<template>
  <div class="cr">
    <div v-if="dots.length" class="fd" aria-hidden="true" @click="hit"><span v-for="x in dots" :key="x.chat" v-memo="[x.state, x.state === 'run' ? '' : x.why]" :data-dot="x.chat" :title="tell(x)"><i class="slash" :class="[SLASH[x.state], x.state]" /></span></div>
    <div ref="box" class="ls" role="list" :style="{ height: height + 'px', '--w': wide }" @scroll.passive="at = $event.target.scrollTop" @pointermove.passive="hold" @pointerleave="free" @wheel.passive="hold" @focusout="left" @keydown="key">
      <div :style="{ height: rows.length * H + 'px' }"><template v-for="r in sight" :key="r.x || r.k"><div v-if="!r.x" class="cap" :class="{ wait: r.k === 'ask', bad: r.k === 'err' }" :style="{ top: r.i * H + 'px' }">{{ r.cap }} <span>{{ r.n }}</span></div>
        <div v-for="x in r.x && by.get(r.x) ? [by.get(r.x)] : []" v-else :key="x.chat" class="ln hidhost" role="listitem" :style="{ top: r.i * H + 'px' }"><i class="slash" :class="SLASH[x.state]" /><button class="pn ell" :data-agent="x.chat" :tabindex="x.chat === first ? 0 : -1" :title="[x.t, role(x), worksWith(x.model)].filter(Boolean).join(', ')" :aria-label="[x.t, role(x), word(x, it.low)].filter(Boolean).join(', ')" @focus="(cur = x.chat), (inside = true)" @click="go(x.chat)"><Ic v-if="x.role?.sign" class="rs" :n="x.role.sign" :s="12" :style="{ color: colorOf(x.role.color) }" />{{ x.t }}<span v-if="role(x)" class="s3 ro">{{ role(x) }}</span></button><span class="wd ell" :class="{ wait: x.state === 'ask', bad: x.state === 'err' }" :title="x.why ? word(x) : undefined">{{ x.state === "ask" ? String(x.now || word(x)).replace(/`/g, "") : word(x, it.low) }}</span><span class="tm" aria-hidden="true">{{ clock(x) }}</span><button v-if="on && /^(run|ask|wait)$/.test(x.state)" class="btn q hid sto" tabindex="-1" :title="`Stop only ${x.t}`" :aria-label="`Stop ${x.t}`" @click="emit('stop', x.chat)">Stop</button></div></template></div>
    </div>
  </div>
</template>
<style scoped>
.fd{display:flex;flex-wrap:wrap;padding:4px 5px 8px}.fd span{display:grid;place-items:center;width:9px;height:18px;cursor:pointer;border-radius:3px}.fd span:hover{background:var(--hov)}.fd .slash{margin:0;animation:none}.fd .wait,.fd .stopped{opacity:.45}
.ls{overflow-y:auto;overscroll-behavior:auto;position:relative;contain:strict;scrollbar-gutter:stable}.ls>div{position:relative}.cap,.ln{position:absolute;left:0;right:0;height:28px;padding:0 8px;line-height:28px}.cap{font-size:12px;color:var(--t3)}.cap span{opacity:.75;margin-left:4px}.cap.wait{color:var(--wait)}.cap.bad{color:var(--bad)}
.ln{display:grid;grid-template-columns:8px minmax(0,min(38%,var(--w))) minmax(0,1fr) auto;column-gap:8px;align-items:center;border-radius:6px}.ln:hover{background:var(--hov)}.ln .slash{margin:0;justify-self:center}.still{opacity:.45}
.pn{text-align:left;line-height:28px;color:var(--t1)}.ro{margin-left:8px}.rs{margin-right:6px;vertical-align:-1px}.pn::after{content:"";position:absolute;inset:0;border-radius:6px}.pn:focus-visible{outline:none}.pn:focus-visible::after{outline:2px solid var(--accent-focus);outline-offset:-2px}.wd{color:var(--t3)}.wd.wait{color:var(--wait)}.wd.bad{color:var(--bad)}
.tm{color:var(--t3);text-align:right;white-space:nowrap;min-width:44px}.sto{position:absolute;right:2px;top:2px;height:24px;background:var(--bg)}.ln:is(:hover,:focus-within):has(.sto) .tm{visibility:hidden}
</style>
