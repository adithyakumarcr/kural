<script setup>
// The chat box. It belongs to a chat: at the bottom of the talk (chat), beside the code (side) or in the middle of an empty chat
// (home). Text and chips are the chat's draft, which the host keeps, so nothing gets lost.
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S, project, repoName, near, wandKey, isWand } from "./store.js"; import * as A from "./actions.js";
// the editor and the preview lie above the page: while one has the keyboard, the box must not look as if it had it
const away = ref(false), gone = () => (away.value = true), back = () => (away.value = false); addEventListener("blur", gone); addEventListener("focus", back); onUnmounted(() => { removeEventListener("blur", gone); removeEventListener("focus", back); });
import { useFloat } from "./native.js"; import { resets } from "./words.js"; import { AIS, groups, limitsOf, nameOf, windows } from "./ais.js";
import Mentions from "./Mentions.vue"; import { mentionBox } from "./mentionBox.js"; import { used } from "./mentions.js"; import AtList from "./AtList.vue"; import { chipFor } from "./attach.js";
import Context from "./Context.vue"; import Enhance from "./Enhance.vue"; import { runs, keyOf, enhance, stopEnhance, undoEnhance, gone as forget } from "./enhance.js";
import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import Line from "./Line.vue"; import Toast from "./Toast.vue"; import Chip from "./Chip.vue"; import Talk from "./Talk.vue"; import { openFileOf } from "./here.js"; import * as PC from "./computers.js"; import { boxed, takeBack } from "../voice/voice.js";
// `of`: the chat this box belongs to, where several stand side by side; without it the chat on screen
const p = defineProps({ place: { type: String, default: "chat" }, of: Object }), c = computed(() => p.of || near.value), root = ref(null), box = ref(null), pickf = ref(null), over = ref(false), up = computed(() => p.place !== "home");
const active = computed(() => !p.of || p.of === near.value || p.of.id === near.value?.id), uid = computed(() => c.value.id || "new"), menuName = (x) => `${x}-${uid.value}`;

// ---------- the text
const q = computed({ get: () => c.value.draft.text, set: (v) => A.setDraft(c.value, v) }), chips = computed(() => c.value.draft.chips);
// above the box: what was added. The names that stand in the words (in) are drawn there
const top = computed(() => chips.value.filter((x) => !x.in)), layer = ref(null), atBox = () => layer.value?.$el, names = mentionBox({ box: () => box.value, layer: atBox, text: () => q.value, chips: () => chips.value });
watch(names.list, () => nextTick(() => names.scroll()));
const caret = (n = q.value.length) => { box.value?.focus({ preventScroll: true }); box.value?.setSelectionRange(n, n); }, focus = () => nextTick(() => { if (!S.dialog && document.activeElement !== box.value) caret(); });
const free = () => !S.dialog && !S.quick && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "");
watch(() => S.focusBox, () => active.value && focus());
const arrive = () => nextTick(() => { if (active.value && p.place !== "side" && free()) caret(); }); watch(uid, arrive); onMounted(arrive);

// ---------- @: the project's files and chats (AtList.vue)
const at = ref(null), field = () => box.value;
// ---------- sending
// Code: the open file goes along, unless he takes it off. It isn't part of the draft: alone it sends nothing
const here = computed(() => (p.place === "side" ? openFileOf(c.value) : null));
const leaveOut = () => { S.editor[c.value.project || S.projectId].left = true; focus(); };
const full = computed(() => !!(q.value.trim() || top.value.length)), working = computed(() => c.value.status !== "idle");
const question = computed(() => c.value.items.findLast((i) => i.k === "ask" && i.qs && !i.done && !i.off));
// ---------- the wand: his words written better, by app/host/enhance. While it looks, the words stay as they are
const run = computed(() => runs[keyOf(c.value)]), busy = computed(() => run.value?.state === "look" || run.value?.state === "ask");
const better = () => { if (!busy.value) enhance(c.value, used(q.value, here.value ? [...chips.value, here.value] : chips.value)); focus(); };
watch(q, (v) => { if (run.value && !busy.value && (!v || run.value.state === "clear" || run.value.state === "bad")) forget(c.value); });
// "/split" in front, the word beside the model, or the + menu: the wish to do it with agents
const SPLIT = /^\/split(?=\s|$)\s*/, asks = computed(() => SPLIT.test(q.value)), canSplit = computed(() => !!q.value.trim() && !c.value.parent && !question.value && !asks.value);
function send(e, agents = asks.value && !c.value.parent) {
  if (!full.value || busy.value) return; const me = c.value, ask = question.value; at.value?.close();
  if (agents) { const t = q.value.replace(SPLIT, "").trim(); if (t) A.send(me, t, used(t, here.value ? [...chips.value, here.value] : chips.value), { agents: true }); return focus(); }
  // while a question with a list is open, what he writes is his answer to it
  if (ask && !top.value.length) { const t = q.value.trim(); q.value = ""; A.pickAnswers(me, ask.id, Object.fromEntries(ask.qs.map((x) => [x.q, x.many ? [t] : t]))); }
  else A.send(me, q.value.trim(), used(q.value.trim(), here.value ? [...chips.value, here.value] : chips.value));
  focus();
}
function key(e) {
  if (e.isComposing) return; const b = box.value;
  if (isWand(e)) { e.preventDefault(); return better(); }
  if (busy.value && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return stopEnhance(c.value); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "z" && run.value?.state === "done" && q.value === run.value.to) { e.preventDefault(); return undoEnhance(c.value); }
  if (at.value?.key(e)) return;
  if (names.key(e)) return;
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!e.repeat) send(e); }   // an empty box: nothing at all
  else if (e.key === "Backspace" && !b.selectionStart && !b.selectionEnd && !e.repeat && top.value.length) { e.preventDefault(); A.dropChip(c.value, chips.value.indexOf(top.value.at(-1))); }
  else if (e.key === "Escape" && working.value && c.value.status !== "ask" && !c.value.parent) { e.preventDefault(); e.stopPropagation(); A.stop(c.value); }
}

// ---------- files: +, paste, drop. No size limit (core/attach.js)
// a file that may hold a password or a key is only added when he says so
async function addFiles(files, sure = false, folders = new Set()) {
  const me = c.value, secret = sure ? [] : [...files].filter((f) => A.SECRET.test(f.name));
  if (secret.length) S.dialog = { name: "secret", file: secret.map((f) => f.name).join(", "), add: () => addFiles(secret, true) };
  for (const f of [...files].filter((f) => !secret.includes(f))) {
    try {
      const chip = await chipFor(f, { path: A.frame()?.pathOf?.(f) || "", folder: folders.has(f.name), secret: A.SECRET.test(f.name) });
      if (chip) A.addChip(me, chip); else A.toast(`${f.name} is a folder that can’t be added here`);
    } catch { A.toast(`${f.name} can’t be read`); }
  }
}
const picked = async (e) => { const l = [...e.target.files]; e.target.value = ""; await addFiles(l); focus(); };
function paste(e) {
  const d = e.clipboardData, /* cells of a table come as text and as a picture: take the text */ t = d?.getData("text/plain") || "", f = [...(d?.files || [])];
  if (f.length && !(t.trim() && f.every((x) => /^image\//.test(x.type)))) { e.preventDefault(); return addFiles(f.map((x) => (/^image\.\w+$/.test(x.name) ? new File([x], "Screenshot", { type: x.type }) : x))); }
  const lines = t.replace(/\r?\n$/, "").split("\n").length;
  if (t.length > 3000 || lines > 30) { e.preventDefault(); A.addChip(c.value, { k: "paste", t: `Pasted text, ${lines} lines`, data: t.replace(/\r\n/g, "\n") }); }
}
let off;
// with several boxes on the page a file goes to the one it was dropped beside, else to the one he is in
const mine = (e) => { const seen = (l) => [...l].filter((x) => x.getClientRects().length); for (let n = e.target; n?.querySelectorAll; n = n.parentElement) { const l = n.matches(".box[data-box]") ? [n] : seen(n.querySelectorAll(".box[data-box]")); if (l.length === 1) return l[0] === root.value; if (l.length) break; } return active.value; };
function dragOver(e) { if (S.dialog || !mine(e) || ![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; over.value = true; clearTimeout(off); off = setTimeout(() => (over.value = false), 180); }
function drop(e) { over.value = false; const l = [...(e.dataTransfer?.files || [])]; if (S.dialog || !l.length || !mine(e)) return; e.preventDefault(); addFiles(l, false, new Set([...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter((x) => x?.isDirectory).map((x) => x.name))); }
const L = [["dragover", dragOver], ["drop", drop]]; onMounted(() => L.forEach(([n, f]) => addEventListener(n, f))); onUnmounted(() => L.forEach(([n, f]) => removeEventListener(n, f)));

// ---------- the + menu: files, and another computer this chat may work on (a chip as long as it may)
const pc = computed(() => PC.find(c.value.device)), plus = computed(() => [{ t: "Add files...", run: () => pickf.value.click() }, ...(c.value.parent ? [] : [{ t: "Split between agents", s: canSplit.value ? "" : "Write first what they should do", off: !canSplit.value, run: () => send(null, true) }, "-", ...PC.rows(c.value, focus)])]);

// ---------- the two menus. Both belong to this chat
const MODES = { agent: ["Agent", "Changes files, asks before commands"], plan: ["Plan", "Reads and answers, changes nothing"], auto: ["Auto", S.os === "win" ? "Asks before commands on Windows" : "Works without asking"] };
function setMode(id) { if (id === "auto" && !S.prefs.autoSeen) S.dialog = { name: "auto", chat: c.value.id }; else A.setChat(c.value.id, { mode: id }); focus(); }
const modes = computed(() => Object.entries(MODES).map(([id, [t, s]]) => ({ t, s, on: c.value.mode === id, run: () => setMode(id) })));
// a heading for each AI he is signed in to, with its own limit under its models; with one AI no headings
const model = computed(() => (nameOf(c.value.model) ? c.value.model : (S.claude.models || [])[0]?.id)), name = computed(() => nameOf(model.value) || "Claude");
const plan = (ai) => { const [t, u] = windows(limitsOf(ai))[0] || []; return { ...(u ? { t: `${t} ${Math.round(u.used)} %`, end: u.resets ? "free again " + resets(u.resets) : "" } : { t: `${AIS[ai].name} settings` }), run: () => A.settingsPage("AI") }; };
const items = computed(() => { const g = groups(); return (g.length ? g : [{ ai: "claude", models: [] }]).flatMap((x, i) => [...(i ? ["-"] : []), ...(g.length > 1 ? [{ cap: AIS[x.ai].name }] : []), ...x.models.map((m) => ({ t: m.name, on: m.id === model.value, run: () => { A.setChat(c.value.id, { model: m.id }); focus(); } })), ...(x.models.length && g.length < 2 ? ["-"] : []), plan(x.ai)]); });
// ---------- he talks: his words stand in the box as they come, grey until they are final. The text itself stays untouched under it
const hears = computed(() => active.value && boxed.value && (S.talk.on || S.talk.wait)), said = computed(() => (hears.value && S.talk.t ? (q.value.trim() ? " " : "") + S.talk.t : "")), over2 = ref(null);
watch([said, hears], () => nextTick(() => { const n = over2.value, b = box.value; if (!b) return; b.style.height = ""; if (n) { b.style.height = Math.min(220, n.scrollHeight) + "px"; n.scrollTop = n.scrollHeight; } }));
const hint = computed(() => (hears.value ? (said.value ? "" : S.talk.on ? "Listening" : "One moment") : c.value.parent ? "Tell this agent something" : p.place === "home" ? "Describe what you want" : "Ask, or say what to change"));
</script>
<template>
  <div ref="root" class="box" data-box :class="['at-' + place, { away }]"><Toast v-if="active" v-show="!['plus', 'mode', 'model', 'context'].map(menuName).includes(S.menu)" box /><Line :c="c" :active="active" /><Enhance :c="c" asks />
    <div class="bx" :class="{ over }" @click.self="focus">
      <div v-if="top.length || here || pc" class="chips" @click.self="focus"><span v-if="pc" class="tag hidhost pc" :class="{ mv: pc.moves }"><button type="button" class="ell" :title="`This chat works on ${pc.name}, ${PC.at(pc)}${pc.moves ? '. It can move something' : ''}`" @click="A.settingsPage('Devices')">Works on {{ pc.name }}</button><button type="button" class="ib" title="Work on this computer only" :aria-label="`No longer work on ${pc.name}`" @click.stop="A.setChat(c.id, { device: '' }); focus()"><Ic n="close" :s="12" /></button></span><Chip v-if="here" class="open" :c="here" rm @rm="leaveOut" /><Chip v-for="(x, i) in top" :key="x.k + x.t + (x.path || '') + i" :c="x" rm @rm="A.dropChip(c, chips.indexOf(x)); focus()" /></div>
      <Enhance :c="c" />
      <div class="ta"><Mentions v-if="names.list.value.length && !said" ref="layer" class="atl" layer :t="q" :chips="chips" /><textarea ref="box" v-model="q" rows="1" :readonly="(hears && !!(S.talk.hold || S.talk.wait || S.talk.t)) || busy" :class="{ under: said }" :placeholder="hint" aria-label="Write to Kural" aria-autocomplete="list" spellcheck="false" @keydown="key" @keyup="at?.look()" @click="at?.look()" @blur="at?.blur()" @paste="paste" @beforeinput="names.input" @selectionchange="names.select" @pointerdown="names.pointerdown" @scroll="names.scroll" @mousemove="names.hover" /><div v-if="said" ref="over2" class="said" aria-live="off">{{ q.trimEnd() }}<span class="s3">{{ said }}</span></div></div>
      <div class="ft" @click.self="focus"><Menu :name="menuName('plus')" title="Add" :up="up" :width="240" cls="ib" :items="plus"><Ic n="add" /></Menu><input ref="pickf" type="file" multiple hidden @change="picked" @cancel="focus" />
        <Menu v-if="!c.parent" :name="menuName('mode')" title="How much Kural may do" :up="up" :width="280" :cls="'btn q' + (c.mode === 'auto' ? ' wait' : '')" :items="modes">{{ MODES[c.mode]?.[0] }}</Menu><Menu :name="menuName('model')" title="Model" :up="up" :width="280" cls="btn q mdl" :items="items"><span>{{ name.replace(/ [\d.]+$/, "") }}<span class="ver">{{ name.match(/ [\d.]+$/)?.[0] }}</span></span></Menu><button v-if="canSplit" type="button" class="btn q spl" title="Several agents do this at the same time" @mousedown.prevent @click="send(null, true)">Split</button><span class="sp" /><span v-if="hears && takeBack" class="s3 ell tkb">{{ takeBack }}</span><Context :c="c" :up="up" /><button type="button" class="ib wand" :title="`Enhance prompt (${wandKey})`" aria-label="Enhance prompt" :disabled="!q.trim() || busy" @mousedown.prevent @click="better"><Ic n="wand" /></button><Talk :up="up" :idle="!active" />
        <button v-if="working" type="button" class="sd" title="Stop (Esc)" aria-label="Stop" @click="A.stop(c)"><i class="stp" /></button><button v-if="!working || full" type="button" class="sd" :class="{ p: full }" title="Send" aria-label="Send" :disabled="!full" @click="send"><Ic n="up" /></button></div>
      <AtList ref="at" :c="c" :text="q" :chips="chips" :box="field" :names="names" :down="!up" @chips="(l) => A.setDraft(c, c.draft.text, l)" /></div></div>
</template>
<style scoped>
.box{flex:none;width:100%;margin:0 auto;position:relative;z-index:5}.at-chat{padding:0 0 16px}.at-side{padding:0 8px 8px;max-width:776px}.at-side :deep(.toast.above){left:8px;right:8px}
.bx{position:relative;container:bx/inline-size;background:var(--up);border:1px solid var(--line2);border-radius:10px;padding:12px 6px 6px 12px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;cursor:text;transition:border-color .1s}.bx:focus-within{border-color:var(--edge)}   /* always in use, so it stays quiet: no accent here (lead) */.bx.over{border-color:var(--t1)}
.pc{max-width:260px;padding-right:2px}.pc .ib{width:16px;height:16px;flex:none}.pc.mv{color:var(--wait)}.chips .open{color:var(--t3)}.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-right:8px}
.atl{font-size:14px;line-height:22px;padding-right:8px}/* it is as tall as its words by itself: measured at every key, the whole page was laid out three times */textarea{position:relative;background:transparent;width:100%;font-size:14px;line-height:22px;min-height:22px;max-height:220px;field-sizing:content;overflow:auto;scrollbar-width:none;padding-right:8px}textarea:focus-visible{outline:none}.at-home textarea{min-height:44px}.ta{position:relative;display:grid}.under{color:transparent;caret-color:transparent}.said{position:absolute;inset:0;font-size:14px;line-height:22px;white-space:pre-wrap;overflow-wrap:break-word;overflow:hidden;padding-right:8px;pointer-events:none}
.ft :deep(.ctxm.mroot){position:static}.ft :deep(.ctxm>.menu){max-width:calc(100% + 2px)}.tkb{padding:0 6px;font-size:12px;min-width:0}.ft{display:flex;align-items:center;gap:2px;margin-left:-8px;cursor:default;min-width:0}.ft :deep(.mroot>.btn),.spl{color:var(--t3)}.ft :deep(.mroot>.btn:hover),.spl:hover:not(:disabled){color:var(--t1)}.ft :deep(.mroot>.btn.wait){color:var(--wait)}
.sd{width:28px;height:28px;border-radius:6px;display:grid;place-items:center;margin-left:2px;color:var(--t3);background:var(--fill);flex:none}.sd:disabled{opacity:1}.sd.p{background:var(--acc);color:var(--on)}.stp{width:10px;height:10px;border-radius:2px;background:var(--t1)}


@container bx (max-width:360px){.spl{display:none}}@container bx (max-width:340px){.ft:has(.tkb) .ver{display:none}.tkb{padding:0}}@container bx (max-width:300px){.ver{display:none}}@container bx (max-width:240px){.ft :deep(.mroot>.btn){padding:0 5px}}
</style>
