<script setup>
// The chat box. It belongs to a chat: at the bottom of the talk (chat), beside the code (side) or in the middle of an empty chat (home). Text and chips are c.draft, so nothing gets lost. Owner: composer
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S, chat, files, code } from "./store.js"; import * as A from "./actions.js"; import { host, busy, sent, pick, saveOpenFiles, show, inner, toEditor } from "./box.js";
import { addChip, dropChip, addFiles, addPasted, addPath, addLines, isLong, linesLabel, secret } from "./draft.js"; import { atList, slashList, saw } from "./find.js"; import { turnOnVoice, stopLoading, loaded, speak, stopListen, demoLines } from "./voice.js";
import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue"; import Line from "./Line.vue"; import Talk from "./Talk.vue"; import Chip from "./Chip.vue";
const p = defineProps({ place: { type: String, default: "chat" } }), c = chat, box = ref(null), pickf = ref(null), over = ref(false), agent = computed(() => !!c.value.parent), up = computed(() => p.place !== "home");

// ---------- the text. While he talks, his words stand behind it
const join = (a, b) => (a.trim() ? a.trimEnd() + " " + b : b), heard = computed(() => (S.line.who === "you" && !S.line.pop && S.line.text) || "");
const q = computed({ get: () => (heard.value ? join(c.value.draft.text, heard.value) : c.value.draft.text), set: (v) => (c.value.draft.text = v) }), chips = computed(() => c.value.draft.chips);
const grow = () => { const b = box.value; if (!b) return; b.style.height = "auto"; b.style.height = Math.min(220, b.scrollHeight) + "px"; if (heard.value) b.scrollTop = 1e5; }; watch(q, () => nextTick(grow)); let ro; const wide = ref(999), tight = computed(() => wide.value < 276);   // tight: no room for the word Split, it stands behind the +
const caretAt = (n = c.value.draft.at ?? 1e6) => { box.value?.focus({ preventScroll: true }); box.value?.setSelectionRange(n, n); }, focus = () => nextTick(() => { if (document.activeElement !== box.value) caretAt(); grow(); });
const type = () => { const w = S.line.typed; if (S.line.pop || !w) return; S.line.typed = ""; if (!q.value.trim().startsWith(w.trim())) { q.value = join(q.value, w); c.value.draft.at = undefined; } };
watch(() => S.line.focus, () => { if (S.line.pop || S.dialog) return; type(); focus(); });
watch(() => S.chatId, () => { list.value = null; left.value = ""; nextTick(() => { grow(); if (p.place !== "side" && !S.dialog && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) caretAt(); }); });
watch(() => c.value.items.length, () => { if (S.line.who === "you" && !S.line.listening) Object.assign(S.line, { who: "idle", text: "" }); });   // the message is out
onMounted(() => { host.value++; type(); nextTick(grow); if (p.place !== "side" && !S.dialog && !S.line.pop) nextTick(() => /^(BODY|BUTTON)$/.test(document.activeElement?.tagName || "BODY") && caretAt()); ro = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - wide.value) > 1) { wide.value = e.contentRect.width; grow(); } }); ro.observe(box.value); });
onUnmounted(() => { host.value--; ro?.disconnect(); }); const keepAt = () => { const b = box.value; if (b) c.value.draft.at = b.selectionStart; };

// ---------- in Code: the open file goes along by itself, or the lines he marks. x leaves it out until he opens or marks something else
const left = ref(""), auto = computed(() => { if (p.place !== "side" || agent.value) return null; const f = code.value.active, s = S.caret; if (!files.value[f]) return null; const some = s.path === f && s.sel && s.sel.trim(); return some ? { k: "lines", t: linesLabel(f, s.from, s.to), path: f, from: s.from, to: s.to, auto: true } : { k: "file", t: f.split("/").pop(), path: f, auto: true }; });
const autoKey = computed(() => (auto.value ? `${auto.value.path} ${auto.value.from || ""} ${auto.value.to || ""}` : "")), thin = computed(() => (auto.value && left.value !== autoKey.value && !chips.value.some((x) => x.path === auto.value.path && (x.from || 0) === (auto.value.from || 0) && (x.to || 0) === (auto.value.to || 0)) ? auto.value : null));
watch(autoKey, () => (left.value = "")); watch(() => code.value.active, (f) => f && saw(f), { immediate: true }); const keepIt = () => { const { auto: _, ...x } = thin.value; addChip(x); };

// ---------- @ and /
const list = ref(null), sel = ref(0), shut = ref(-1);   // list: {k: "@" | "/", from, q}
function look() {
  const b = box.value, at = b?.selectionStart ?? 0, t = q.value.slice(0, at), m = b && at === b.selectionEnd && document.activeElement === b && !heard.value && t.match(/(?:^|\s)([@/])([^@\n]{0,40})$/); let l = null;
  if (m) { const from = at - m[2].length - 1; if (from !== shut.value && !(m[1] === "/" && /[\s/]/.test(m[2])) && !/^\s|\s\s$/.test(m[2])) l = { k: m[1], from, to: at, q: m[2] }; } else shut.value = -1;
  if (l && list.value?.from === l.from && list.value.q === l.q) return; list.value = l; sel.value = 0;
}
const rows = computed(() => { const l = list.value; if (!l) return []; return l.k === "@" ? atList(l.q) : slashList(l.q, { words: q.value.slice(0, l.from) + q.value.slice(l.to), agent: agent.value }); }), open = computed(() => rows.value.length > 0 && !S.menu), menu = ref(null);
watch(q, () => nextTick(look)); watch(sel, () => nextTick(() => show(menu.value)));
const cut = () => { const l = list.value, a = q.value.slice(0, l.from), z = q.value.slice(l.to); q.value = (a + (/\s$/.test(a) || !a ? z.trimStart() : z)).replace(/^\s+$/, ""); list.value = null; nextTick(() => { caretAt(l.from); grow(); }); };
function choose(r) {
  if (!r) return; cut(); if (list.value) return; if (r.chip) return r.chip.path ? addPath(r.chip.path) : addChip(r.chip);
  if (r.n === "plan") c.value.mode = "plan"; else if (r.n === "improve") improve(); else if (r.n === "split" && q.value.trim()) split(); else addChip({ k: "skill", t: r.n });
}
// /improve: the same words, tidier. The real one is written by the AI
async function improve() {
  const was = q.value, me = c.value; await nextTick(); let t = was.trim().replace(/[ \t]+/g, " ").replace(/\s+([,.!?])/g, "$1"); const FIX = { teh: "the", handels: "handles", pls: "please", plz: "please", dont: "don’t", cant: "can’t", wont: "won’t", doesnt: "doesn’t", i: "I", sec: "seconds", secs: "seconds", btn: "button", msg: "message", nd: "and", recieve: "receive", seperate: "separate" };
  t = t.replace(/\b[a-z]+\b/gi, (w) => FIX[w.toLowerCase()] || w).replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\s*\n\s*/g, "\n"); if (!/[.!?:]$/.test(t)) t += ".";
  me.draft.text = t; me.draft.at = undefined; A.lineNote("Kural tidied your words.", { now: true, chat: me.id, button: "Undo", ms: 10000, run: () => { me.draft.text = was; S.note = null; S.line.focus = Math.random(); } }); nextTick(() => caretAt(1e6));
}

// ---------- sending
const stands = (l) => l.some((x) => x.k === "skill" && x.t === "split");   // "/split" chosen before the words
const full = computed(() => !!(q.value.trim() || chips.value.some((x) => !stands([x])))), working = busy;
function take() { const d = c.value.draft, o = { text: d.text.trim(), chips: [...d.chips] }; d.text = ""; d.chips = []; d.at = undefined; list.value = null; shut.value = -1; if (S.note?.now) S.note = null; return o; }
function send() { if (!full.value || heard.value) return; if (stands(chips.value)) return split(); const go = thin.value, me = c.value, o = take(); sent.t = performance.now(); saveOpenFiles(); if (go?.from) withLines(me, o.text, go); A.send(me, o.text, o.chips, { auto: go }); focus(); }
// the lines he had marked stand in the sent message, too. (They are not in its chips from the start: "go to line 5" stays a quick command)
function withLines(me, text, go) { const { auto: _, ...x } = go, end = watch(() => [me.items.length, me.queue.length], () => { const w = me.queue.at(-1), it = w?.text === text ? w : me.items.findLast((i) => i.k === "me"); if (it && (it.t ?? it.text) === text) it.chips = [x, ...(it.chips || [])]; end(); }, { flush: "sync" }); setTimeout(end, 4000); }
function split() { const me = c.value; if (!q.value.trim() || agent.value) return; if (A.needs && !A.needs("git")) return; const o = take(); saveOpenFiles(); A.split(me, o.text, o.chips.filter((x) => !stands([x]))); focus(); }   // without words there is nothing to share out
function key(e) {
  if (e.isComposing) return; const n = rows.value.length, b = box.value;
  if (open.value) { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); sel.value = (sel.value + d + n) % n; return; } if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); return choose(rows.value[sel.value]); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut.value = list.value.from; list.value = null; return; } }
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!e.repeat) send(); }   // an empty box: nothing at all
  else if (e.key === "Backspace" && !b.selectionStart && !b.selectionEnd && !e.repeat) { if (chips.value.length) { e.preventDefault(); dropChip(chips.value.length - 1); } else if (thin.value) left.value = autoKey.value; }
  else if (/^[1-3]$/.test(e.key) && !q.value && !e.ctrlKey && !e.metaKey && !e.altKey && S.line.choices[+e.key - 1]) { e.preventDefault(); pick(+e.key - 1); }
  else if (e.key === "Escape") { if (working.value) { e.stopPropagation(); A.stopJob(c.value); } else if (S.line.who === "kural") { e.stopPropagation(); S.line.choices = []; A.hush(); } else if (p.place === "side" && !S.note) { e.stopPropagation(); toEditor(); } }   // everything else: one step back, QuickBox.vue
}

// ---------- files: + , paste, drop
const picked = async (e) => { const l = [...e.target.files]; e.target.value = ""; await addFiles(l, c.value); };
function paste(e) { const d = e.clipboardData, /* cells of a table come as text and as a picture: take the text */ t = d?.getData("text/plain") || "", f = [...(d?.files || [])]; if (f.length && !(t.trim() && f.every((x) => /^image\//.test(x.type)))) { e.preventDefault(); return addFiles(f.map((x) => (/^image\.\w+$/.test(x.name) ? new File([x], "Screenshot", { type: x.type }) : x)), c.value); }
  if (isLong(t)) { e.preventDefault(); addPasted(t.replace(/\r\n/g, "\n"), c.value); } }
const has = (e, k) => [...(e.dataTransfer?.types || [])].includes(k), inside = (e) => has(e, "text/plain") && !has(e, "Files"); let off;
function dragOver(e) { if (S.dialog || (!has(e, "Files") && !box.value?.closest(".bx").contains(e.target))) return; if (!has(e, "Files") && !inside(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; over.value = true; clearTimeout(off); off = setTimeout(() => (over.value = false), 180); }
function drop(e) {
  over.value = false; if (S.dialog) return; const d = e.dataTransfer, dirs = [...(d.items || [])].map((x) => x.webkitGetAsEntry?.()).filter((x) => x?.isDirectory), l = [...d.files].filter((f) => !dirs.some((x) => x.name === f.name)); if (has(e, "Files")) { e.preventDefault(); for (const x of dirs) addChip({ k: "folder", t: x.name }, c.value); if (l.length) addFiles(l, c.value); return; }
  if (!box.value?.closest(".bx").contains(e.target)) return; const t = d.getData("text/plain").trim().replace(/^~\//, ""), path = files.value[t] || Object.keys(files.value).some((x) => x.startsWith(t + "/")) ? t : ""; if (path) { e.preventDefault(); addPath(path, c.value); }
}
const L = [["dragover", dragOver], ["drop", drop]]; onMounted(() => L.forEach(([n, f]) => addEventListener(n, f))); onUnmounted(() => L.forEach(([n, f]) => removeEventListener(n, f)));

// ---------- the two menus. Both belong to this chat
const MODES = { agent: ["Agent", "Changes files, asks before commands"], plan: ["Plan", "Reads and answers, changes nothing"], auto: ["Auto", "Works without asking"] }, MODELS = [["Opus 5.6", "Best for hard work"], ["Sonnet 5.6", "Fast, uses less"], ["Haiku 5.5", "Small tasks"]], EFFORT = ["Low", "Medium", "High"];
const modes = computed(() => Object.entries(MODES).map(([id, [t, s]]) => ({ t, s, on: c.value.mode === id, run: () => { c.value.mode = id; focus(); } }))), model = computed(() => c.value.model || S.model), effort = computed(() => c.value.effort || S.effort), gpt = computed(() => (A.accountReady ? A.accountReady("chatgpt") : S.accounts?.some((a) => a.id === "chatgpt" && a.state !== "not set")));
const models = computed(() => [...MODELS, ...(gpt.value || model.value === "ChatGPT" ? [["ChatGPT", "Through Codex, with your account"]] : [])].map(([t, s]) => ({ t, s, on: model.value === t, run: () => { c.value.model = t; focus(); } })).concat(["-", { slot: "effort" }, "-", { ...plan.value, run: () => A.settingsPage("AI") }]));
const bad = (id) => S.faults?.some((f) => f.id === id), plan = computed(() => (bad("claude") ? { t: "Claude Code is missing" } : bad("login") ? { t: "Claude is signed out" } : bad("limit") ? { t: S.resets === "Mon" ? "Limit until Monday" : "Limit until " + S.resets } : { t: `5 hours ${Math.round(S.usage)} %`, end: "free again " + S.resets }));
const adds = computed(() => [{ t: "Add files...", run: () => pickf.value?.click() }, { t: "Split into agents", off: !q.value.trim(), run: split }]), demo = computed(demoLines), hint = computed(() => (p.place === "home" ? "Describe what you want" : agent.value ? "Tell this agent something" : "Ask, or say what to change"));
const root = ref(null); watch(() => S.menu, (m, was) => { if (was === "say" && m !== "say") stopListen(); if (m === "talk") nextTick(() => root.value?.querySelector(".off .btn")?.focus()); });
// Esc closes the open list first, also where another part of the page hears the key before the box does
watch(() => !!list.value && open.value, (o) => (inner.value = o ? () => { shut.value = list.value?.from ?? -1; list.value = null; } : null)); onUnmounted(() => (inner.value = null));
</script>
<template>
  <div ref="root" class="box" :class="'at-' + place"><Line :c="c" />
    <div class="bx" :class="{ over }" @click.self="focus">
      <div v-if="thin || chips.length" class="chips" @click.self="focus"><Chip v-if="thin" :c="thin" thin rm @open="keepIt" @rm="left = autoKey; focus()" /><Chip v-for="(x, i) in chips" :key="x.k + x.t + (x.path || '') + i" :c="x" rm @rm="dropChip(i); focus()" /></div>
      <textarea ref="box" v-model="q" rows="1" :readonly="!!heard" :placeholder="hint" aria-label="Write to Kural" aria-autocomplete="list" spellcheck="false" @keydown="key" @keyup="look(); keepAt()" @click="look(); keepAt()" @blur="keepAt(); list = null" @paste="paste" />
      <div class="ft" @click.self="focus"><Menu v-if="tight && !agent" name="add" title="Add" :up="up" cls="ib" :items="adds"><Ic n="add" /></Menu><button v-else type="button" class="ib" title="Add files" aria-label="Add files" @click="pickf.click()"><Ic n="add" /></button><input ref="pickf" type="file" multiple hidden @change="picked" />
        <Menu v-if="!agent" name="mode" title="How much Kural may do" :up="up" :width="280" :cls="'btn q' + (c.mode === 'auto' ? ' wait' : '')" :items="modes">{{ MODES[c.mode]?.[0] }}</Menu><Menu name="model" title="Model" :up="up" :width="280" cls="btn q mdl" :items="models"><span>{{ model.replace(/ [\d.]+$/, "") }}<span class="ver">{{ model.match(/ [\d.]+$/)?.[0] }}</span></span><template #effort><div class="ef"><span class="grow">Effort</span><span class="seg" role="group" aria-label="Effort"><button v-for="e in EFFORT" :key="e" type="button" :class="{ on: effort === e }" :aria-pressed="effort === e" @click="c.effort = e">{{ e }}</button></span></div></template></Menu><button v-if="!agent && !tight && q.trim()" type="button" class="btn q spl" :title="q.trim() ? 'Split into agents' : 'Split into agents. Write first what to do'" aria-label="Split into agents" :disabled="!q.trim()" @click="split">Split</button><span class="sp" />
        <Talk />
        <button v-if="working" type="button" class="sd" title="Stop (Esc)" aria-label="Stop" @click="A.stopJob(c)"><i class="stp" /></button><button v-if="!working || full" type="button" class="sd" :class="{ p: full }" title="Send" aria-label="Send" :disabled="!full || !!heard" @click="send"><Ic n="up" /></button></div>
      <div v-if="open" ref="menu" class="menu scroll pop" :class="{ down: !up }" role="listbox" :aria-label="list.k === '@' ? 'Files, chats and devices' : 'Skills'" @mousedown.prevent><template v-for="(r, i) in rows" :key="i"><div v-if="r.cap" class="cap">{{ r.cap }}</div><button type="button" class="row" :class="{ on: i === sel }" role="option" :aria-selected="i === sel" tabindex="-1" @click="choose(r)"><span class="ell tt">{{ r.t }}</span><span class="ell ed">{{ r.end }}</span></button></template></div>
      <div v-else-if="S.menu === 'talk' && !S.voice.on" class="menu pop off" :class="{ down: !up }"><b>Talk to Kural</b><template v-if="S.voice.loading"><p class="s2" role="status">{{ loaded }}</p><span class="meter ld"><i :style="{ width: S.voice.loading + '%' }" /></span><button type="button" class="btn" @click="S.menu = null; stopLoading()">Cancel</button></template><template v-else><p class="s2">{{ S.voice.lang || "English" }}. Stays on this computer.{{ S.voice.have ? "" : " Needs about 1 GB once." }}</p><button type="button" class="btn" @click="turnOnVoice()">Turn on</button></template></div>
      <div v-else-if="S.menu === 'say' && !S.line.pop" class="menu pop say" :class="{ down: !up }" role="menu"><div class="cap">Click what you would say</div><button v-for="(t, i) in demo" :key="t" type="button" class="row" role="menuitem" @click="speak(t)"><span class="grow ell">{{ t }}</span><span class="end">{{ i + 1 }}</span></button></div></div></div>
</template>
<style scoped>
.box{flex:none;width:100%;margin:0 auto;position:relative;z-index:5}.at-chat{padding:0 0 16px}.at-side{padding:0 8px 8px}
.bx{position:relative;container:bx/inline-size;background:var(--up);border:1px solid var(--line2);border-radius:10px;padding:12px 6px 6px 12px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;cursor:text;transition:border-color .1s}.bx:focus-within{border-color:var(--edge)}   /* always in use, so it stays quiet: no accent here (lead) */.bx.over{border-color:var(--t1)}
.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-right:8px}
textarea{width:100%;font-size:14px;line-height:22px;min-height:22px;overflow:auto;scrollbar-width:none;padding-right:8px}textarea:focus-visible{outline:none}.at-home textarea{min-height:44px}
.ft{display:flex;align-items:center;gap:2px;margin-left:-8px;cursor:default;min-width:0}.ft :deep(.mroot>.btn),.spl{color:var(--t3)}.ft :deep(.mroot>.btn:hover),.spl:hover:not(:disabled){color:var(--t1)}.ft :deep(.mroot>.btn.wait){color:var(--wait)}
.sd{width:28px;height:28px;border-radius:6px;display:grid;place-items:center;margin-left:2px;color:var(--t3);background:var(--fill);flex:none}.sd:disabled{opacity:1}.sd.p{background:var(--acc);color:var(--on)}.stp{width:10px;height:10px;border-radius:2px;background:var(--t1)}
.pop{left:-1px;right:-1px;bottom:calc(100% + 5px);max-width:none;max-height:min(320px,46vh);cursor:default}.pop.down{bottom:auto;top:calc(100% + 5px)}.tt{flex:0 1 auto}.ed{margin-left:auto;color:var(--t3);max-width:66%;padding-left:16px;font-size:12px;line-height:16px}.row.on .ed{color:var(--t2)}
.off{left:auto;width:min(280px,100%);min-width:0;padding:12px;display:grid;gap:4px;justify-items:start}.off .btn{margin-top:8px}.ld{width:100%;margin-top:4px}.say{left:auto;width:min(360px,100%);min-width:0}.say .row{min-width:0}
.ef{display:flex;align-items:center;gap:8px;padding:0 0 0 8px;min-height:32px}
@container bx (max-width:300px){.ver{display:none}}@container bx (max-width:240px){.ft :deep(.mroot>.btn){padding:0 5px}}
</style>
