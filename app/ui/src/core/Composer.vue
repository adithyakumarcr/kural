<script setup>
// The chat box. It belongs to a chat: at the bottom of the talk (chat), beside the code (side) or in the middle of an empty chat
// (home). Text and chips are the chat's draft, which the host keeps, so nothing gets lost.
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S, project, repoName, near, wandKey, isWand } from "./store.js"; import * as A from "./actions.js";
// the editor and the preview lie above the page: while one has the keyboard, the box must not look as if it had it
const away = ref(false), gone = () => (away.value = true), back = () => (away.value = false); addEventListener("blur", gone); addEventListener("focus", back); onUnmounted(() => { removeEventListener("blur", gone); removeEventListener("focus", back); });
import { useFloat } from "./native.js"; import { many, resets } from "./words.js"; import { AIS, aiOf, answers, effortIn, groups, limitsOf, modelOf, nameOf, windows } from "./ais.js"; import { effortName, topOf } from "../../../protocol/efforts.mjs";
import Mentions from "./Mentions.vue"; import { mentionBox } from "./mentionBox.js"; import { used } from "./mentions.js"; import AtList from "./AtList.vue"; import ShortcutCard from "./ShortcutCard.vue"; import SlashList from "./SlashList.vue"; import { chipOf, plain, took, anew, withTyped, open as openPlace } from "./shortcuts.js"; import { chipFor } from "./attach.js";
import Context from "./Context.vue"; import Enhance from "./Enhance.vue"; import { runs, keyOf, enhance, stopEnhance, undoEnhance, gone as forget } from "./enhance.js";
import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import Line from "./Line.vue"; import Toast from "./Toast.vue"; import Chip from "./Chip.vue"; import Talk from "./Talk.vue"; import { openFileOf } from "./here.js"; import * as PC from "./computers.js"; import RoleMenu from "./RoleMenu.vue"; import { boxed } from "../voice/voice.js"; import { again, aimed, asText, faces, talking } from "../views/chat/group.js"; import { colorOf } from "./roles.js"; import { toRules } from "./rules.js";
// `of`: the chat this box belongs to, where several stand side by side; without it the chat on screen
const p = defineProps({ place: { type: String, default: "chat" }, of: Object }), c = computed(() => p.of || near.value), root = ref(null), box = ref(null), pickf = ref(null), over = ref(false), up = computed(() => p.place !== "home");
const active = computed(() => !p.of || p.of === near.value || p.of.id === near.value?.id), uid = computed(() => c.value.id || "new"), menuName = (x) => `${x}-${uid.value}`;

// ---------- the text
const q = computed({ get: () => c.value.draft.text, set: (v) => { const had = c.value.draft.chips, l = v.trim() ? had : anew(had); if (l !== had) saw.clear(); A.setDraft(c.value, v, l); } }), chips = computed(() => c.value.draft.chips);
// above the box: what was added. The names that stand in the words (in) are drawn there
const top = computed(() => chips.value.filter((x) => !x.in)), layer = ref(null), atBox = () => layer.value?.$el, names = mentionBox({ box: () => box.value, layer: atBox, text: () => q.value, chips: () => chips.value });
const caret = (n = q.value.length) => { box.value?.focus({ preventScroll: true }); box.value?.setSelectionRange(n, n); }, focus = () => nextTick(() => { if (!S.dialog && document.activeElement !== box.value) caret(); });
const free = () => !S.dialog && !S.quick && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "");
watch(() => S.focusBox, () => active.value && focus());
const arrive = () => nextTick(() => { if (active.value && p.place !== "side" && free()) caret(); }); watch(uid, arrive); onMounted(arrive);

// ---------- @: the project's files and chats (AtList.vue)
const at = ref(null), field = () => box.value;
// ---------- his shortcuts: "/name" in the words (core/shortcuts.js). all: also those he typed by hand. card: the one whose text is open (ShortcutCard.vue)
const all = computed(() => withTyped(q.value, chips.value, S.shortcuts.list)), named = computed(() => all.value !== chips.value || names.list.value.length > 0), card = ref(""), cardOf = computed(() => (card.value && all.value.find((x) => x.k === "shortcut" && x.t === card.value)) || null), saw = new Set();
watch(() => names.list.value.length || all.value.length, () => nextTick(() => names.scroll()));      // (after all: a watch reads at once)
const slash = ref(null), tookName = (r) => { const l = took(r, chips.value, S.shortcuts.list); if (l !== chips.value) A.setDraft(c.value, c.value.draft.text, l); if (r.own && openPlace([chipOf(r.own)])) openCard(r.own.name); };      // slash: the "/" list (SlashList.vue)
const openCard = (t) => { card.value = t; saw.add(`${uid.value} ${t}`); }, onCard = (x) => A.setDraft(c.value, c.value.draft.text, [...chips.value.filter((y) => !(y.k === "shortcut" && y.t === x.t)), x]), shutCard = (keys) => { card.value = ""; if (keys) { focus(); nextTick(() => slash.value?.hush()); } };
const press = (e) => { const t = names.at(e)?.dataset.short; if (t && box.value.selectionStart === box.value.selectionEnd) openCard(t); }; watch(uid, () => (card.value = ""));
/** A place he has not filled in: shown once before it goes out. true: it waits for him. */
const asksFor = () => { const x = openPlace(used(q.value, all.value)); if (!x || saw.has(`${uid.value} ${x.t}`)) return false; openCard(x.t); return true; };
// ---------- sending
// Code: the open file goes along, unless he takes it off. It isn't part of the draft: alone it sends nothing
const here = computed(() => (p.place === "side" ? openFileOf(c.value) : null));
const leaveOut = () => { S.editor[c.value.project || S.projectId].left = true; focus(); };
const full = computed(() => !!(q.value.trim() || top.value.length)), working = computed(() => c.value.status !== "idle");
const question = computed(() => c.value.items.findLast((i) => i.k === "ask" && i.qs && !i.done && !i.off));
// ---------- the wand: his words written better, by app/host/enhance. While it looks, the words stay as they are
const run = computed(() => runs[keyOf(c.value)]), busy = computed(() => run.value?.state === "look" || run.value?.state === "ask");
const better = () => { if (!busy.value) enhance(c.value, used(q.value, here.value ? [...all.value, here.value] : all.value)); focus(); };
watch(q, (v) => { if (run.value && !busy.value && (!v || run.value.state === "clear" || run.value.state === "bad")) forget(c.value); });
// ---------- agents talk with each other in this chat (views/chat/Group.vue): what he writes goes to them, to all or to one. "lead": to Kural, as always
const group = computed(() => talking(c.value)), aim = ref(""), toGroup = computed(() => !!group.value && aim.value !== "lead" && !question.value); watch(() => group.value?.id, () => { const g = group.value, l = c.value.items; aim.value = g?.state === "pause" && l.slice(l.indexOf(g)).some((i) => i.k === "me") ? "lead" : ""; }, { immediate: true });      // it pauses, and he went on with Kural: so he does here
const here2 = computed(() => (group.value?.who || []).filter((w) => !w.out)), aimAt = computed(() => (toGroup.value ? aimed(q.value, here2.value, here2.value.some((w) => w.chat === aim.value) ? aim.value : "").to : "")), aimName = computed(() => here2.value.find((w) => w.chat === aimAt.value)?.t || "");
const aims = computed(() => { const f = faces(here2.value), row = (id, t, o) => ({ t, on: aim.value === id, ...o, run: () => { aim.value = id; focus(); } }); return [row("", "To everyone"), ...here2.value.map((w) => row(w.chat, `To ${w.t}`, { i: f.get(w.chat).sign, c: colorOf(f.get(w.chat).color) })), "-", row("lead", "To Kural", { s: "Not into their conversation" })]; });
async function say(me, g) {
  const r = asText(q.value.trim(), all.value); if (r.no) return A.toast(`${r.no} can’t go into the conversation, only text and files of the project.`); const was = { ...me.draft }, { to, text } = aimed(r.text, g.who.filter((w) => !w.out), aimAt.value);
  A.setDraft(me, "", []); focus(); const a = await A.act("group.say", { chat: me.id, item: g.id, text, ...(to ? { to } : {}) }); if (!a.ok) A.setDraft(me, [was.text, me.draft.text].filter(Boolean).join("\n\n"), [...was.chips, ...me.draft.chips]);      // nothing he wrote is lost
}
function send() {
  if (!full.value || busy.value) return; const me = c.value, ask = question.value; at.value?.close(); slash.value?.close(); if (asksFor()) return; card.value = ""; saw.clear(); const g = toGroup.value ? group.value : group.value || ask ? null : again(me, q.value); if (g) return void say(me, g);
  // while a question with a list is open, what he writes is his answer to it
  if (ask && !top.value.length) { const t = plain(q.value.trim(), all.value); q.value = ""; A.pickAnswers(me, ask.id, Object.fromEntries(ask.qs.map((x) => [x.q, x.many ? [t] : t]))); }
  else A.send(me, q.value.trim(), used(q.value.trim(), here.value ? [...all.value, here.value] : all.value));
  focus();
}
watch(() => S.sends && S.sends === c.value.id && active.value, (on) => on && send(), { flush: "post", immediate: true });
function key(e) {
  if (e.isComposing) return; const b = box.value;
  if (isWand(e)) { e.preventDefault(); return better(); }
  if (busy.value && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return stopEnhance(c.value); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "z" && run.value?.state === "done" && q.value === run.value.to) { e.preventDefault(); return undoEnhance(c.value); }
  if (at.value?.key(e) || slash.value?.key(e)) return;
  if (names.key(e)) return;
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!e.repeat) send(e); }   // an empty box: nothing at all
  else if (e.key === "Backspace" && !b.selectionStart && !b.selectionEnd && !e.repeat && top.value.length) { e.preventDefault(); A.dropChip(c.value, chips.value.indexOf(top.value.at(-1))); }
  else if (e.key === "Escape" && working.value && c.value.status !== "ask" && !c.value.parent) { e.preventDefault(); e.stopPropagation(); A.stop(c.value); }
}

// ---------- files: +, paste, drop. No size limit (core/attach.js)
// a file that may hold a password or a key is only added when he says so
async function addFiles(files, sure = false, folders = new Set()) {
  const me = c.value, pathOf = (f) => A.frame()?.pathOf?.(f) || "", risky = (f) => A.mayHold(pathOf(f)) || A.mayHold(f.name), secret = sure ? [] : [...files].filter(risky);
  if (secret.length) S.dialog = { name: "secret", files: secret.map((f) => f.name), ai: AIS[aiOf(me.model)].name, add: () => addFiles(secret, true, folders) };
  for (const f of [...files].filter((f) => !secret.includes(f))) {
    try {
      const chip = await chipFor(f, { path: pathOf(f), folder: folders.has(f.name), secret: risky(f) });
      if (chip) A.addChip(me, chip); else A.toast(`${f.name} is a folder that can’t be added here`);
    } catch { A.toast(`${f.name} can’t be read`); }
  }
}
const picked = async (e) => { const l = [...e.target.files]; e.target.value = ""; await addFiles(l); focus(); };
function paste(e) {
  const d = e.clipboardData, /* cells of a table come as text and as a picture: take the text */ t = d?.getData("text/plain") || "", f = [...(d?.files || [])];
  if (f.length && !(t.trim() && f.every((x) => /^image\//.test(x.type)))) { e.preventDefault(); return addFiles(f.map((x) => (/^image\.\w+$/.test(x.name) ? new File([x], "Screenshot", { type: x.type }) : x))); }
  const lines = t.replace(/\r?\n$/, "").split("\n").length;
  if (t.length > 3000 || lines > 30) { e.preventDefault(); A.addChip(c.value, { k: "paste", t: `Pasted text, ${many(lines, "line")}`, data: t.replace(/\r\n/g, "\n") }); }
}
let off;
// with several boxes on the page a file goes to the one it was dropped beside, else to the one he is in
const mine = (e) => { const seen = (l) => [...l].filter((x) => x.getClientRects().length); for (let n = e.target; n?.querySelectorAll; n = n.parentElement) { const l = n.matches(".box[data-box]") ? [n] : seen(n.querySelectorAll(".box[data-box]")); if (l.length === 1) return l[0] === root.value; if (l.length) break; } return active.value; };
const taken = (e) => !!e.target.closest?.("[data-folders]");      // a tab, or Manage project, takes the folder into the project: then it is nothing for the box
function dragOver(e) { if (taken(e) || S.dialog || !mine(e) || ![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; over.value = true; clearTimeout(off); off = setTimeout(() => (over.value = false), 180); }
function drop(e) { over.value = false; const l = [...(e.dataTransfer?.files || [])]; if (taken(e) || S.dialog || !l.length || !mine(e)) return; e.preventDefault(); addFiles(l, false, new Set([...(e.dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter((x) => x?.isDirectory).map((x) => x.name))); }
const L = [["dragover", dragOver], ["drop", drop]]; onMounted(() => L.forEach(([n, f]) => addEventListener(n, f))); onUnmounted(() => L.forEach(([n, f]) => removeEventListener(n, f)));

// ---------- the + menu: files, and another computer this chat may work on (a chip as long as it may)
const pc = computed(() => PC.find(c.value.device)), plus = computed(() => [{ t: "Add files...", run: () => pickf.value.click() }, ...(c.value.parent || project.value.none ? [] : [{ t: "Rules of this project", run: () => toRules() }]), ...(c.value.parent ? [] : ["-", ...PC.rows(c.value, focus)])]);

// ---------- the two menus. Both belong to this chat
const MODES = { agent: ["Agent", "Changes files, asks before commands"], plan: ["Plan", "Runs commands, leaves your code as it is"], auto: ["Auto", S.os === "win" ? "Asks before some commands on Windows" : "Works without asking"] };
function setMode(id) { if (id === "auto" && !S.prefs.autoSeen) S.dialog = { name: "auto", chat: c.value.id }; else A.setChat(c.value.id, { mode: id }); focus(); }
const modes = computed(() => Object.entries(MODES).map(([id, [t, s]]) => ({ t, s, on: c.value?.mode === id, run: () => setMode(id) })));
// a heading for each AI he is signed in to, their limits at the end; with one AI no headings. How hard the model works and the older models open beside the list
const model = computed(() => answers(c.value.model)), name = computed(() => nameOf(model.value) || "Claude");
const plan = (ai, many) => { const [t, u] = windows(limitsOf(ai))[0] || []; return { ...(u ? { t: `${many ? `${AIS[ai].name}: ` : ""}${t} ${Math.round(u.used)} %`, end: u.resets ? "free again " + resets(u.resets) : "" } : { t: `${AIS[ai].name} settings` }), run: () => A.settingsPage("AI") }; };
const effort = computed(() => effortIn(c.value)), ultra = computed(() => !!c.value.ultra && !c.value.parent && !!effort.value), take = (set) => { A.setChat(c.value.id, set); focus(); };
const efforts = (m) => [{ say: "Higher effort means more thorough answers, but takes longer and uses your limits faster." }, ...m.efforts.map((e) => ({ t: effortName(e), tag: e === m.usual ? "Recommended" : "", warn: e === "max" ? "uses much more" : "", on: e === effort.value, run: () => take({ effort: e }) })),
  ...(c.value.parent ? [] /* an agent shares its work with nobody */ : ["-", { t: "Ultracode", s: "Big coding tasks. Kural plans and shares the work among agents.", sw: ultra.value, stay: true, run: () => A.setUltra(c.value, !ultra.value, effort.value, topOf(m)) }])];
const items = computed(() => {
  const g = groups(), two = g.length > 1, m = modelOf(c.value), old = g.filter((x) => x.more.length), codex = S.ais?.codex?.state; let n = 0;
  const row = (x, key) => ({ t: x.name, s: x.s0, tag: key && x.def ? "Default" : "", on: x.id === model.value, ...(key && key < 10 ? { key, end: String(key) } : {}), run: () => take({ model: x.id }) });
  return [...g.flatMap((x, i) => [...(i ? ["-"] : []), ...(two ? [{ cap: AIS[x.ai].name }] : []), ...x.models.map((y) => row(y, ++n))]),
    ...(m?.efforts?.length ? ["-", { t: "Effort", end: effortName(effort.value) + (ultra.value ? " · Ultracode" : ""), sub: efforts(m) }] : []),
    ...(old.length ? ["-", { t: "More models", end: old.some((x) => x.more.includes(m)) ? m.name : "", sub: old.flatMap((x, i) => [...(i ? ["-"] : []), ...(old.length > 1 ? [{ cap: AIS[x.ai].name }] : []), ...x.more.map((y) => row({ ...y, s0: /^Until/.test(y.s) ? y.s : "" }))]) }] : []),
    ...(g.length ? ["-"] : []), ...(g.length ? g : [{ ai: "claude" }]).map((x) => plan(x.ai, two)),
    ...(codex === "out" || (!g.length && codex === "missing") /* no Claude either: then he may want to work with ChatGPT alone */ ? ["-", { t: codex === "out" ? "Sign in to ChatGPT" : "Add ChatGPT", run: () => { A.settingsPage("AI"); A.act("ai.add", { ai: "codex" }); } }] : [])];
});
// ---------- voice mode: their words stand in the box while they talk, grey, and go when the sentence is over. The text itself stays untouched under it
const hears = computed(() => active.value && boxed.value && S.talk.on), said = computed(() => (hears.value && S.talk.t ? (q.value.trim() ? " " : "") + S.talk.t : "")), over2 = ref(null);
watch([said, hears], () => nextTick(() => { const n = over2.value, b = box.value; if (!b) return; b.style.height = ""; if (n) { b.style.height = Math.min(220, n.scrollHeight) + "px"; n.scrollTop = n.scrollHeight; } }));
const hint = computed(() => (hears.value ? (said.value ? "" : "Just talk, or type") : toGroup.value ? `Say something to ${aimName.value || "everyone"}` : c.value.parent ? "Tell this agent something" : p.place === "home" ? "Describe what you want" : "Ask, or say what to change"));
</script>
<template>
  <div ref="root" class="box" data-box :class="['at-' + place, { away }]"><Toast v-if="active" v-show="!['plus', 'to', 'mode', 'model', 'role', 'context'].map(menuName).includes(S.menu)" box /><Line :c="c" :active="active" /><Enhance :c="c" asks />
    <div class="bx" :class="{ over, togroup: toGroup }" @click.self="focus">
      <div v-if="top.length || here || pc" class="chips" @click.self="focus"><span v-if="pc" class="tag hidhost pc" :class="{ mv: pc.moves }"><button type="button" class="ell" :title="`This chat works on ${pc.name}, ${PC.at(pc)}${pc.moves ? '. It can move something' : ''}`" @click="A.settingsPage('Devices')">Works on {{ pc.name }}</button><button type="button" class="ib" title="Work on this computer only" :aria-label="`No longer work on ${pc.name}`" @click.stop="A.setChat(c.id, { device: '' }); focus()"><Ic n="close" :s="12" /></button></span><Chip v-if="here" class="open" :c="here" rm @rm="leaveOut" /><Chip v-for="(x, i) in top" :key="x.k + x.t + (x.path || '') + i" :c="x" rm @rm="A.dropChip(c, chips.indexOf(x)); focus()" /></div>
      <Enhance :c="c" />
      <div class="ta"><Mentions v-if="named && !said" ref="layer" class="atl" layer :t="q" :chips="all" /><textarea ref="box" v-model="q" rows="1" :readonly="!!said || busy" :class="{ under: said }" :placeholder="hint" :aria-label="toGroup ? 'Write to the group' : 'Write to Kural'" aria-autocomplete="list" spellcheck="false" @keydown="key" @keyup="at?.look(); slash?.look()" @click="at?.look(); slash?.look(); press($event)" @blur="slash?.blur(); at?.blur()" @paste="paste" @beforeinput="names.input" @selectionchange="names.select" @pointerdown="names.pointerdown" @scroll="names.scroll" @mousemove="names.hover" /><div v-if="said" ref="over2" class="said" aria-live="off">{{ q.trimEnd() }}<span class="s3">{{ said }}</span></div></div>
      <div class="ft" @click.self="focus"><Menu :name="menuName('plus')" title="Add" :up="up" :width="240" cls="ib" :items="plus"><Ic n="add" /></Menu><input ref="pickf" type="file" multiple hidden @change="picked" @cancel="focus" />
        <Menu v-if="group && !question" class="tom" :name="menuName('to')" title="Who gets your words" :up="up" :width="240" cls="btn q" :items="aims"><span class="ell">{{ !toGroup ? "To Kural" : `To ${aimName || "everyone"}` }}</span><Ic n="chevron" :s="12" /></Menu>
        <Menu v-if="!c.parent" :name="menuName('mode')" title="How much Kural may do" :up="up" :width="280" :cls="'btn q' + (c.mode === 'auto' ? ' wait' : '')" :items="modes">{{ MODES[c.mode]?.[0] }}</Menu><Menu :name="menuName('model')" title="Model" :up="up" :width="280" cls="btn q mdl" :items="items"><span class="ell">{{ name.replace(/ [\d.]+$/, "") }}<span class="ver">{{ name.match(/ [\d.]+$/)?.[0] }}</span><span v-if="effort" class="eff"> {{ effortName(effort) }}</span><span v-if="ultra" class="eff ult"> Ultracode</span></span></Menu><RoleMenu :c="c" :up="up" :name="menuName('role')" @done="focus" /><span class="sp" /><Context :c="c" :up="up" /><button type="button" class="ib wand" :title="`Enhance prompt (${wandKey})`" aria-label="Enhance prompt" :disabled="!q.trim() || busy" @mousedown.prevent @click="better"><Ic n="wand" /></button><Talk :up="up" :idle="!active" />
        <button v-if="working" type="button" class="sd" title="Stop (Esc)" aria-label="Stop" @click="A.stop(c)"><i class="stp" /></button><button v-if="!working || full" type="button" class="sd" :class="{ p: full }" title="Send" aria-label="Send" :disabled="!full" @click="send"><Ic n="up" /></button></div>
      <AtList ref="at" :who="toGroup ? here2 : []" :c="c" :text="q" :chips="chips" :box="field" :names="names" :down="!up" @chips="(l) => A.setDraft(c, c.draft.text, l)" /><SlashList ref="slash" :c="c" :text="q" :box="field" :down="!up" @picked="tookName" /><ShortcutCard v-if="cardOf" :key="cardOf.t" :chip="cardOf" :down="!up" @change="onCard" @close="shutCard" /></div></div>
</template>
<style scoped>
/* his words go to the agents: how Kural answers is of no matter then */.togroup .ft>:deep(.mroot:not(.tom):has(>.btn)),.togroup .ft>:deep(.ctxm),.togroup .chips .open{display:none}
.box:has(.pop:not(.down))>.toast{visibility:hidden}      /* a list stands where the message stands */
.box{flex:none;width:100%;margin:0 auto;position:relative;z-index:5}.box:has(.menu){z-index:7} /* its open menu lies over the box and the line of the pane beside it */.at-chat{padding:0 0 16px}.at-side{padding:0 8px 8px;max-width:776px}.at-side :deep(.toast.above){left:8px;right:8px}
.bx{position:relative;container:bx/inline-size;background:var(--up);border:1px solid var(--line2);border-radius:10px;padding:12px 6px 6px 12px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;cursor:text;transition:border-color .1s}.bx:focus-within{border-color:var(--edge)}:global(:root.elsewhere .box .bx:focus-within){border-color:var(--line2)}   /* always in use, so it stays quiet: no accent here (lead) */.bx.over{border-color:var(--t1)}
.eff{margin-left:6px;color:var(--t3)}.ult{color:var(--accent-text)}.pc{max-width:260px;padding-right:2px}.pc .ib{width:16px;height:16px;flex:none}.pc.mv{color:var(--wait)}.chips .open{color:var(--t3)}.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-right:8px}
.atl{font-size:14px;line-height:22px;padding-right:8px}/* it is as tall as its words by itself: measured at every key, the whole page was laid out three times */textarea{position:relative;unicode-bidi:plaintext;background:transparent;width:100%;font-size:14px;line-height:22px;min-height:22px;max-height:220px;field-sizing:content;overflow:auto;scrollbar-width:none;padding-right:8px}textarea:focus-visible{outline:none}.at-home textarea{min-height:44px}.ta{position:relative;display:grid}.under{color:transparent;caret-color:transparent}.said{position:absolute;inset:0;font-size:14px;line-height:22px;white-space:pre-wrap;overflow-wrap:break-word;overflow:hidden;padding-right:8px;pointer-events:none}
.ft :deep(.ctxm.mroot){position:static}.ft :deep(.ctxm>.menu){max-width:calc(100% + 2px)}.ft{display:flex;align-items:center;gap:2px;margin-left:-8px;cursor:default;min-width:0}/* too long for the box: the role's name is cut first, then the model's */.ft>:deep(.mroot){flex:none}.ft>:deep(.rolm){flex:0 9 auto}.ft>:deep(.mroot:has(>.mdl)){flex:0 1 auto}.ft :deep(.mroot>.btn){color:var(--t3)}.ft :deep(.mroot>.btn:hover){color:var(--t1)}.ft :deep(.mroot>.btn.wait){color:var(--wait)}
.sd{width:28px;height:28px;border-radius:6px;display:grid;place-items:center;margin-left:2px;color:var(--t3);background:var(--fill);flex:none}.sd:disabled{opacity:1}.sd.p{background:var(--acc);color:var(--on)}.stp{width:10px;height:10px;border-radius:2px;background:var(--t1)}
@container bx (max-width:340px){.ft>:deep(.mroot){position:static}.ft>:deep(.mroot>.menu){left:-1px!important;right:-1px!important;width:auto!important;max-width:none}/* as wide as the box, not over the code */.ft>:deep(.rolm){flex:none}.ft :deep(.mroot>.btn){padding:0 6px}.ft:has(.vm.on) :is(.ver,.wand),.ft:has(.vm.on) :deep(.ctxm){display:none}}/* while they talk the state is what counts */
@container bx (max-width:420px){.eff:has(+.ult){display:none}}@container bx (max-width:300px){.ver,.eff,.ft:has(.sd+.sd) .wand{display:none}.ft:has(.vm.on):has(.sd+.sd) :deep(.rolm){display:none}}@container bx (max-width:240px){.ft :deep(.mroot>.btn){padding:0 4px}}
</style>
