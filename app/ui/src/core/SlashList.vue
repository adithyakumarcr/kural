<script setup>
// "/": his shortcuts and the skills, over a textarea, at its start and after a space. The name itself is typed into the text; the host puts it where Claude Code wants it.
// box(): the textarea. picked: a row whose name stands in the text now.
import { computed, nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { useFloat } from "./native.js"; import { side } from "../kit/room.js"; import { K, SLASH, offered, onGpt, makes, newSkill } from "./skills.js";
const p = defineProps({ c: { type: Object, required: true }, text: { type: String, default: "" }, box: { type: Function, required: true }, down: { type: Boolean, default: undefined } }), emit = defineEmits(["picked"]);
const list = ref(null), all = ref(null), sel = ref(0), shut = ref(-1), below = ref(false), max = ref(""), menu = ref(null); let asked = -1, of = null;      // list: {from, to, q}
function look() {
  const b = p.box(), at = b?.selectionStart ?? 0, m = b && at === b.selectionEnd && document.activeElement === b && !b.readOnly && b.value.slice(0, at).match(/(?:^|\s)\/([\w:.-]{0,60})$/), l = m && !/^\S/.test(b.value.slice(at)) ? { from: at - m[1].length - 1, to: at, q: m[1] } : null;
  if (!m) shut.value = -1; else if (l && l.from === shut.value) return void (list.value = null);
  if (l && list.value?.from === l.from && list.value.q === l.q) return; if (l && !list.value) { const s = side(b, p.down ?? b.getBoundingClientRect().top < innerHeight / 2, 340); below.value = s.below; max.value = s.max; load(); } list.value = l; sel.value = 0;
}
/** Asked when the list opens: a skill he just made is there. What was known before stands there meanwhile. */
async function load() { const n = (asked = K.n), project = p.c.project || undefined; if (of !== project) all.value = null; const r = await A.call("skills.list", project ? { project } : {}); if (r.ok && n === asked) { all.value = r; of = project; } }
watch(() => K.n, () => list.value && load());
// his shortcuts are known at once, the skills a moment later
const rows = computed(() => { const l = list.value; if (!l) return []; const own = SLASH.flatMap((f) => f(l.q, p.c)), s = all.value ? offered(all.value, l.q, onGpt(p.c)) : []; if (l.q && own.length && s.length) s[0].cap = "Skills"; return [...own, ...s, ...news(l.q).map((x, i) => ({ s: "", cap: "", line: !i && own.length + s.length > 0, ...x }))]; });
/** "New shortcut..." and "New skill...": under the whole list, and found by their names. */
const news = (q) => [...(makes(q, "new-shortcut") ? [{ t: "New shortcut...", run: () => (S.dialog = { name: "shortcut", done: insert }) }] : []), ...(makes(q) ? [{ t: "New skill...", run: newSkill }] : [])];
/** The shortcut he just made goes where he typed the "/". */
async function insert(n) { await nextTick(); const b = p.box(); if (!b) return; b.focus({ preventScroll: true }); const own = S.shortcuts.list.find((s) => s.name === n); document.execCommand("insertText", false, `/${n} `); emit("picked", { put: `/${n}`, own }); }
const open = computed(() => !!list.value && rows.value.length > 0 && !S.menu); useFloat(open);
const close = () => { list.value = null; shut.value = -1; };
/** He is done with the name before the cursor: the list doesn't come back for it. */
const hush = () => { look(); if (list.value) { shut.value = list.value.from; list.value = null; } };
watch(() => p.text, () => nextTick(look)); watch(() => p.c.id, close); watch(sel, () => nextTick(() => menu.value?.querySelector(".row.on")?.scrollIntoView({ block: "nearest" })));
function choose(r) {
  if (!r) return; const l = list.value, b = p.box(); list.value = null; const t = r.run ? "" : `${r.put}${/^\s/.test(b.value.slice(l.to)) ? "" : " "}`;
  b.focus({ preventScroll: true }); b.setSelectionRange(l.from, l.to); if (!document.execCommand(t ? "insertText" : "delete", false, t)) b.setRangeText(t, l.from, l.to, "end"), b.dispatchEvent(new Event("input"));      // (execCommand: Ctrl Z works)
  if (r.run) return r.run(); nextTick(() => { const n = l.from + r.put.length + 1; b.setSelectionRange(n, n); emit("picked", r); });
}
/** true: the key was the list's. A name that stands there in full is no longer looked for: Enter sends it. Not the second of the name (a skill called like a shortcut of his): that one he went down to. */
function key(e) {
  const n = rows.value.length; if (!open.value) return false; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], r = rows.value[sel.value];
  if (d) sel.value = (sel.value + d + n) % n;
  else if (e.key === "Enter" && !e.shiftKey) { if (r.put === `/${list.value.q}` && !rows.value.slice(0, sel.value).some((x) => x.put === r.put)) { list.value = null; return false; } choose(r); }
  else if (e.key === "Tab" && !e.shiftKey) choose(r);
  else if (e.key === "Escape") { e.stopPropagation(); shut.value = list.value.from; list.value = null; }
  else return false;
  e.preventDefault(); return true;
}
defineExpose({ key, look, close, hush, blur: () => (list.value = null) });
</script>
<template>
  <div v-if="open" ref="menu" class="menu scroll pop" :class="{ down: below }" :style="{ maxHeight: max }" role="listbox" aria-label="Shortcuts and skills" @mousedown.prevent><template v-for="(r, i) in rows" :key="r.t + i"><div v-if="r.cap" class="cap">{{ r.cap }}</div><hr v-if="r.line" /><button type="button" class="row" :class="{ on: i === sel }" role="option" :aria-selected="i === sel" tabindex="-1" :title="r.s.length > 60 ? r.s : null" @click="choose(r)"><span class="ell tt">{{ r.t }}<span v-if="r.hint" class="s3 ht"> {{ r.hint }}</span></span><span class="ell ed">{{ r.s }}</span></button></template></div>
</template>
<style scoped>
.pop{left:-1px;right:-1px;bottom:calc(100% + 5px);max-width:none;cursor:default;white-space:normal}.pop.down{bottom:auto;top:calc(100% + 5px)}.tt{flex:0 0 auto;max-width:55%}.ed{flex:1;color:var(--t3);padding-left:12px;font-size:12px;line-height:16px}.row.on .ed{color:var(--t2)}.ht{font-size:12px;margin-left:6px}
</style>
