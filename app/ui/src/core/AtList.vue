<script setup>
// @: the project's files and chats, over a textarea. The chat box and the box of a message he edits use this one.
// box(): the textarea. It emits the message's chips when a pick adds a name; the name itself is typed into the textarea.
import { computed, nextTick, ref, watch } from "vue"; import { S, repoName, when } from "./store.js"; import * as A from "./actions.js"; import { useFloat, inWin } from "./native.js"; import { side } from "../kit/room.js";
import { chatName, fits, nameFor, used } from "./mentions.js";
const p = defineProps({ c: { type: Object, required: true }, text: { type: String, default: "" }, chips: { type: Array, default: () => [] }, box: { type: Function, required: true }, names: { type: Object, required: true }, down: { type: Boolean, default: undefined }, who: { type: Array, default: () => [] } /* agents who talk with each other: {chat, t} */ }), emit = defineEmits(["chips"]);
const list = ref(null), found = ref([]), alike = ref([]), sel = ref(0), shut = ref(-1), below = ref(false), max = ref(""), menu = ref(null); let asked = 0;   // list: {from, to, q}
function look() {
  const b = p.box(), at = b?.selectionStart ?? 0, t = (b?.value || "").slice(0, at), m = b && at === b.selectionEnd && document.activeElement === b && t.match(/(?:^|\s)@([^@\n]{0,40})$/); let l = null;
  if (m) { const from = at - m[1].length - 1; if (from !== shut.value) shut.value = -1; if (shut.value < 0 && !/^\s|\s\s$/.test(m[1]) && !p.names.list.value.some((s) => s.from === from)) l = { from, to: at, q: m[1] }; } else shut.value = -1;
  if (l && list.value?.from === l.from && list.value.q === l.q) return;
  // no place said: to the side of the box that has more room
  if (l && !list.value) { const s = side(b, p.down ?? inWin(b).top < innerHeight / 2, 320); below.value = s.below; max.value = s.max; }
  list.value = l; sel.value = 0; find(l);
}
const rules = ref([]);      // those that hold only when he names them
async function find(l) {
  const n = ++asked; if (!l) return (found.value = []);
  if (!l.q || !rules.value.length) A.call("rules.list", { project: p.c.project }).then((r) => { if (r.ok) rules.value = r.list.filter((x) => x.when === "named" && x.on && !x.state); });
  const r = await A.act("files.find", { project: p.c.project, q: l.q, max: 40 });
  // "@tools/ma" doesn't find the other main.py: the name must still tell the two apart
  const by = l.q.includes("/") ? await A.act("files.find", { project: p.c.project, q: l.q.split("/").pop(), max: 40 }) : r; if (n !== asked) return;
  alike.value = by.list || []; found.value = (r.list || []).filter((f) => fits(l.q, f)).slice(0, 8);      // no list rather than one of files that hardly match
}
const rows = computed(() => {
  const l = list.value; if (!l) return []; const s = l.q.toLowerCase();
  const beside = (f) => /^(\/|[a-z]:)/i.test(f), here = used(p.text, p.chips), others = [...found.value, ...alike.value, ...here.filter((x) => x.in && x.path).map((x) => x.path)], shown = (f) => (beside(f) ? f : repoName(f, p.c.project));
  const files = found.value.map((f, i) => ({ t: f.split("/").pop(), end: beside(f) ? "beside the repos" : repoName(f.slice(0, -f.split("/").pop().length - 1), p.c.project), cap: i ? "" : "Files", chip: { k: "file", t: nameFor(f, others, here, shown), path: f, in: true } }));      // two of one name: the name says which
  const chats = A.listed(p.c.project).filter((x) => x.id !== p.c.id && x.title.toLowerCase().includes(s)).slice(0, 4).map((x, i) => ({ t: x.title, end: when(x.at), cap: i ? "" : "Chats", chip: { k: "chat", t: chatName(x.title, x.id, here), chat: x.id, in: true } }));
  // a file that may hold a password is never listed: a word says why, not an empty list
  if (A.mayHold(l.q) && (!files.length || l.q.includes("."))) files.push({ t: l.q, end: "may hold a password: attach it with +", cap: files.length ? "" : "Files" });
  const named = rules.value.filter((r) => `${r.name} ${r.t}`.toLowerCase().includes(s)).slice(0, 4).map((r, i) => ({ t: r.name, end: r.t.replace(/\s+/g, " ").slice(0, 60), cap: i ? "" : "Rules", chip: { k: "rule", t: r.name, in: true } }));
  const first = s && named.some((x) => x.t.startsWith(s));      // he writes the name of a rule: it is that one
  const them = p.who.filter((w) => w.t.toLowerCase().includes(s)).map((w, i) => ({ t: w.t, end: "", cap: i ? "" : "In this conversation", put: w.t }));
  return [...them, ...(first ? named : []), ...files, ...(first ? [] : named), ...chats];
});
const open = computed(() => !!list.value && rows.value.length > 0 && !S.menu);
useFloat(open);
const close = () => { list.value = null; shut.value = -1; };
watch(() => p.text, () => nextTick(look)); watch(() => p.c.id, close); watch(sel, () => nextTick(() => menu.value?.querySelector(".row.on")?.scrollIntoView({ block: "nearest" })));
function choose(r) {
  if (!r) return; const l = list.value, b = p.box(); list.value = null;
  if (!r.chip && !r.put) return;
  const after = b.value.slice(l.to), t = `@${r.put || r.chip.t}${/^\s/.test(after) ? "" : " "}`;
  // a name he took out of the words may stand for another file now
  if (r.chip) { const old = p.chips.find((x) => x.in && x.t === r.chip.t); if (!old || old.path !== r.chip.path || old.chat !== r.chip.chat) emit("chips", [...p.chips.filter((x) => x !== old), r.chip]); }
  b.focus({ preventScroll: true }); b.setSelectionRange(l.from, l.to); if (!document.execCommand("insertText", false, t)) b.setRangeText(t, l.from, l.to, "end"), b.dispatchEvent(new Event("input"));      // (execCommand: Ctrl Z works)
  nextTick(() => { const n = l.from + t.length + (/^\s/.test(after) ? 1 : 0); b.setSelectionRange(n, n); });
}
/** true: the key was the list's. */
function key(e) {
  const n = rows.value.length; if (!open.value) return false;
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (d) sel.value = (sel.value + d + n) % n;
  else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") choose(rows.value[sel.value]);
  else if (e.key === "Escape") { e.stopPropagation(); shut.value = list.value.from; list.value = null; }
  else return false;
  e.preventDefault(); return true;
}
defineExpose({ key, look, close, blur: () => (list.value = null) });
</script>
<template>
  <div v-if="open" ref="menu" class="menu scroll pop" :class="{ down: below }" :style="{ maxHeight: max }" role="listbox" aria-label="Files and chats" @mousedown.prevent><template v-for="(r, i) in rows" :key="i"><div v-if="r.cap" class="cap">{{ r.cap }}</div><button type="button" class="row" :class="{ on: i === sel }" role="option" :aria-selected="i === sel" tabindex="-1" @click="choose(r)"><span class="ell tt">{{ r.t }}</span><span class="ell ed">{{ r.end }}</span></button></template></div>
</template>
<style scoped>
.pop{left:-1px;right:-1px;bottom:calc(100% + 5px);max-width:none;cursor:default;white-space:normal}.pop.down{bottom:auto;top:calc(100% + 5px)}.tt{flex:0 1 auto}.ed{margin-left:auto;color:var(--t3);max-width:66%;padding-left:16px;font-size:12px;line-height:16px}.row.on .ed{color:var(--t2)}
</style>
