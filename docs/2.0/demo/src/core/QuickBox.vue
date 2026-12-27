<script setup>
// The Ctrl P box, like Quick Open in VS Code: files, commands, settings, text, chats, and always a last line that asks Kural. It also owns the keys that work on every page. Owner: composer
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue"; import { S, front, chat, files, code, base, project } from "./store.js"; import * as A from "./actions.js"; import { host, busy, pick, toBox, toEditor, jump, show, inner } from "./box.js"; import { listen, stopListen, speak, talking, demoLines } from "./voice.js"; import { commands, command } from "./commands.js"; import { layout } from "../views/code/util.js";
import { filesFor, recent, textIn, chatsFor, lastChats, settingsFor, namesFor, namesEverywhere, openChatAt, saw } from "./find.js";
const q = ref(""), box = ref(null), list = ref(null), sel = ref(0); let was = null, tries = 0;
const heard = computed(() => (S.line.who === "you" && S.line.pop && S.line.text) || ""), dir = (p) => p.split("/").slice(0, -1).join("/"), name = (id) => S.projects.find((p) => p.id === id)?.name || "";
const fileRow = (p, line) => ({ kind: "file", t: base(p) + (line ? `, line ${line}` : ""), end: dir(p), do: () => jump(p, line) });
const chatRow = ({ c, m }) => ({ kind: "chat", t: c.title, m: m || null, end: m ? "" : c.at || "", do: () => openChatAt(c, m && m.join("")) });
const cap = (text, l) => (l.length ? [{ ...l[0], cap: text }, ...l.slice(1)] : l);
const rows = computed(() => {
  if (!S.line.pop) return []; const t = heard.value ? "" : q.value, w = t.trim(), a = code.value.active, f = files.value[a];
  if (S.menu === "say" || S.line.listening) return cap("Click what you would say", demoLines().map((x, i) => ({ t: x, end: String(i + 1), do: () => speak(x), stay: true })));
  if (S.line.choices.length && !w) return cap(S.line.text, S.line.choices.slice(0, 9).map((c, i) => ({ t: c[0], end: String(i + 1), do: () => pick(i) })));
  if (!w) { const r = cap("Files", recent(5).map((p) => fileRow(p))), l = cap("Chats", lastChats(S.line.first === "chats" ? 10 : 3, S.page === "chat" ? S.chatId : "").map((c) => chatRow({ c }))); return !r.length && !l.length ? commands("", 6) : S.line.first === "chats" ? [...l, ...r] : [...r, ...l]; }
  if (w[0] === ">") return commands(w.slice(1));
  if (w[0] === ":") { if (!f) return [{ t: "Open a file first", off: true }]; const n = f.text.split("\n").length, x = parseInt(w.slice(1)), y = parseInt(w.match(/^:\s*\d+[:,]\s*(\d+)/)?.[1]); return [!x ? { t: `Write a line from 1 to ${n}`, end: base(a), off: true } : x > n ? { t: `${base(a)} has only ${n} lines`, end: `Go to ${n}`, do: () => jump(a, n) } : { t: y ? `Line ${x}, column ${y}` : `Line ${x}`, end: base(a), do: () => { jump(a, x); if (y && S.mark) S.mark.col = y; } }]; }
  if (w[0] === "@") { if (!f) return [{ t: "Open a file first", off: true }]; const l = namesFor(w.slice(1)); return l.length ? l.slice(0, 60).map((o) => ({ t: o.n, pad: w.length < 2 ? o.d : 0, end: `line ${o.line}`, do: () => jump(a, o.line) })) : [{ t: `No such name in ${base(a)}`, off: true }]; }
  if (w[0] === "#") { const l = namesEverywhere(w.slice(1)); return l.length ? l.map((o) => ({ t: o.n, end: `${base(o.p)}, line ${o.line}`, do: () => jump(o.p, o.line) })) : [{ t: "No such name in this project", off: true }]; }
  const at = w.match(/^(.*\S)(?::|\s+line\s+)(\d+)$/), few = w.length < 3; if (at) { const l = filesFor(at[1], 6); if (l.length) return [...l.map((x) => fileRow(x.p, Math.min(+at[2], files.value[x.p].text.split("\n").length))), asks(w)]; }
  const best = [...filesFor(w, 6).map((x) => ({ ...fileRow(x.p), s: x.s })), ...(few ? [] : commands(w, 5, false)).map((x) => ({ ...x, s: x.s - 2 })), ...settingsFor(w).map((x) => ({ kind: "set", t: x.t, end: x.page ? "Settings, " + x.page : "Project", s: x.s, do: () => (x.page ? A.settingsPage(x.page) : A.go("project")) }))].sort((x, y) => y.s - x.s).slice(0, 7);
  const text = cap("In files", textIn(w, best.length > 4 ? 3 : 5).map((x) => ({ kind: "text", m: x.m, code: true, t: "", end: `${base(x.p)}, line ${x.line}`, do: () => jump(x.p, x.line) }))), here = cap("Chats", chatsFor(w, S.projectId, S.line.first === "chats" ? 8 : 3).map(chatRow)), far = cap("In other projects", chatsFor(w, "*", 3).map((x) => ({ ...chatRow(x), end: name(x.c.project) })));
  const sure = text.length || here.length ? best.filter((x) => x.s > 52) : best;   // letters that only happen to be there say less than the words themselves
  return [...(S.line.first === "chats" ? [...here, ...far, ...sure, ...text] : [...sure, ...text, ...here, ...far]), asks(w)];
});
const asks = (w) => ({ kind: "ask", t: "Ask Kural: ", b: w, do: () => { if (S.page !== "chat" && S.page !== "code") { A.newChat(); A.go("chat"); } nextTick(() => A.send(chat.value, w, [])); S.line.focus = Math.random(); } });

// ---------- open and close. The focus goes back to where it was, or to where the jump went
watch(() => [S.line.pop, S.line.focus], ([pop], old) => {
  if (!pop) { if (old?.[0]) { q.value = ""; S.line.first = ""; } return; }
  if (!old?.[0]) was = document.activeElement; const t = S.line.typed; S.line.typed = undefined; if (typeof t === "string") q.value = /^go to line\s*$/.test(t) ? ":" : t; nextTick(() => { box.value?.focus(); box.value?.setSelectionRange(1e4, 1e4); });
});
function shut(back = true) { S.line.pop = false; if (S.menu === "say") stopListen(true); if (S.line.listening) stopListen(); if (S.line.choices.length && !host.value) Object.assign(S.line, { choices: [], who: "idle", text: "" }); if (back) nextTick(() => (was?.isConnected && was !== document.body ? was.focus() : S.page === "code" && toEditor())); }
function run(r) { if (!r || r.off) return; if (r.stay) return r.do(); shut(false); r.do(); }
watch(() => S.line.clear, () => S.line.pop && shut(false), { flush: "sync" }); watch(q, () => { sel.value = 0; if (S.line.choices.length && !host.value && q.value) S.line.choices = []; }); watch(sel, () => nextTick(() => show(list.value)));
const move = (d) => { const n = rows.value.length; if (n) sel.value = (sel.value + d + n) % n; };
function key(e) {
  if (e.isComposing) return; if (e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); } else if (e.key === "Tab") { e.preventDefault(); sel.value = e.shiftKey ? 0 : Math.max(0, rows.value.length - 1); }
  else if (e.key === "PageDown" || e.key === "PageUp") { e.preventDefault(); sel.value = Math.min(rows.value.length - 1, Math.max(0, sel.value + (e.key === "PageDown" ? 8 : -8))); } else if (e.key === "Enter") { e.preventDefault(); run(rows.value[sel.value]); }
  else if (/^[1-9]$/.test(e.key) && !q.value && (S.menu === "say" || S.line.choices.length) && rows.value[+e.key - 1]) { e.preventDefault(); run(rows.value[+e.key - 1]); }
}

// ---------- the keys that work on every page
let held = false; const typing = (a = document.activeElement) => /INPUT|TEXTAREA|SELECT/.test(a?.tagName || "") || a?.isContentEditable || !!a?.closest?.(".monaco-editor"), inTerm = (e) => !!e.target.closest?.("[data-shell]");
function onKey(e) {
  if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyK" || e.key?.toLowerCase() === "k")) { if (!S.voice.on || S.dialog) return; e.preventDefault(); e.stopPropagation(); if (e.repeat) return; if (S.line.how === "tap" && S.line.listening) return stopListen(true); held = S.line.how !== "tap"; return listen(); }
  if (e.key === "Escape") return esc(e);
  if (S.menu === "say" && /^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && demoLines()[+e.key - 1]) { e.preventDefault(); e.stopPropagation(); return void speak(demoLines()[+e.key - 1]); }   // also while the cursor is in the box, and while he still holds the key
  if (!typing() && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !S.dialog) { if (S.line.choices[+e.key - 1]) { e.preventDefault(); pick(+e.key - 1); } return; }
  if (e.key === "F1") { e.preventDefault(); e.stopPropagation(); if (!S.dialog) A.quick(">"); return; } if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented) return; const k = (e.key || "").toLowerCase(), mac = S.os === "mac", shell = inTerm(e) && !e.metaKey, hit = (f) => { e.preventDefault(); e.stopPropagation(); if (!S.dialog && !e.repeat) f(); };
  if (e.altKey) { if (e.code === "KeyN" && !e.shiftKey) hit(() => { A.newChat(); if (S.page !== "code") A.go("chat"); toBox(); }); return; }
  if (e.shiftKey) { if (k === "p") hit(() => A.quick(">")); else if (k === "j") hit(() => (S.page === "board" ? A.back() : A.go("board"))); else if (S.page !== "code" && IN_CODE[k] && !project.value.none) hit(() => command(IN_CODE[k])); else if (k === "o" && S.page === "code") hit(() => A.quick("@")); return; }
  if (e.code === "Backquote" && e.ctrlKey && S.page !== "code" && !project.value.none) return hit(() => command("Terminal: Toggle"));
  if (k === "p") { if (S.line.pop) { e.preventDefault(); e.stopPropagation(); return move(1); } hit(() => A.quick("")); } else if (k === "e" && !shell && !(mac && e.ctrlKey && typing())) hit(() => A.go(front.value === "chat" ? "code" : "chat")); else if (k === "," && S.page !== "code") hit(() => A.settingsPage(S.settingsPage));
  else if (k === "l" && !shell) hit(ctrlL); else if (k === "t" && !shell && !project.value.none) hit(() => A.quick("#"));   // a browser keeps Ctrl T for itself, the app does not
}
const IN_CODE = { e: "View: Show Explorer", f: "View: Show Search", g: "View: Show Source Control", x: "View: Show Extensions", m: "View: Show Problems", u: "View: Show Output", h: "Search: Replace" };   // from Chat, Board and settings, too
// Ctrl L: with marked lines they go into the chat box, without the cursor goes there, and from there back to the code
function ctrlL() {
  const a = document.activeElement, ed = !!a?.closest?.(".monaco-editor"), s = S.caret; if (S.page === "code" && a?.closest?.(".bx")) return toEditor(); if (S.page === "code" && ed && s.sel?.trim() && files.value[s.path]) return A.addLines(); toBox();
}
// Esc is one step back. First what lies on top: his words, this box, the microphone, a list, a menu, a dialog. The rest (stepBack) waits until nobody else on the page used the key
let opener = null; watch(() => S.menu, (m, old) => { if (m && !old) opener = document.activeElement; }, { flush: "sync" });
function esc(e) {
  const used = (f) => { e.preventDefault(); e.stopPropagation(); f(); };
  if (S.line.who === "you" && S.line.text) return used(A.hush); if (S.line.pop) return used(shut); if (inner.value) { e.stopImmediatePropagation(); return used(inner.value); } if (S.line.listening || S.menu === "say") return used(() => stopListen(true));
  if (S.menu) return used(() => { S.menu = null; if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true }); }); if (S.dialog) { if (!document.activeElement?.closest?.(".shade")) S.dialog = null; return; }
  if (S.page === "chat" && busy.value && !typing() && !S.rev?.commit && !S.wide && !S.list && !(S.narrow && S.right)) return used(() => A.stopJob(chat.value)); if (S.line.who === "kural" && !typing()) return used(() => { S.line.choices = []; A.hush(); });
}
const where = () => [S.page, S.menu, !!S.dialog, S.line.pop, S.list, S.rev?.commit, S.wide, S.right, !!S.note, S.chatId, S.pv?.pick, S.stage].join();
let at = ""; const before = (e) => { if (e.key === "Escape") at = where(); };
function late(e) { if (e.key !== "Escape" || e.defaultPrevented) return; const a = document.activeElement, was0 = at; setTimeout(() => { if (where() === was0) stepBack(a); }); }
function stepBack(a) {
  const inBox = !!a?.closest?.(".bx"), n = S.note; if (S.stage !== "app" || S.dialog || (typing(a) && !inBox && a.isConnected)) return;
  if (n && host.value && (!n.chat || n.chat === S.chatId) && !(S.faults?.length && !n.now)) { n.also ? n.also.run() : (S.note = null); return; }
  if (S.list) S.list = false; else if (S.page === "chat" && S.rev?.commit) { if (!S.rev.run?.busy) S.rev.commit = ""; } else if (S.page === "chat" && S.wide) S.wide = false; else if (S.page === "chat" && S.narrow && S.right) S.right = null; else if (/board|project|settings/.test(S.page)) A.back(); else if (chat.value?.parent) A.openChat(chat.value.parent);   // from one agent back to the job
}
// the focus never falls on nothing: when what had it is gone, it goes to the main thing of the page
let last = null; const keepLast = (e) => { last = e.target; };
watch(() => [S.page, S.right, S.wide, S.list, S.menu, !!S.dialog, S.line.pop, S.rev?.commit, S.chatId, !!S.note], () => setTimeout(() => { if (document.activeElement !== document.body || S.dialog || S.line.pop || S.stage !== "app" || !last || (last.isConnected && last.checkVisibility?.({ visibilityProperty: true }))) return; rescue(); }, 90), { flush: "post" });
function rescue() { const b = document.querySelector(".bx textarea"); if (S.page === "chat" && b) b.focus({ preventScroll: true }); else if (S.page === "code") files.value[code.value.active] ? toEditor() : b?.focus(); else (document.querySelector(".flt .row.on") || document.querySelector(".main .side .row.on") || document.querySelector(".main :is(button,a,input):not(:disabled)"))?.focus({ preventScroll: true }); }
function onUp(e) { if (held && (e.code === "KeyK" || e.key === "Alt" || e.key?.toLowerCase() === "k")) { held = false; e.preventDefault(); stopListen(); } }
const lost = () => { if (held) { held = false; stopListen(); } }, noDrop = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); };   // a file dropped beside the box must not replace the page
const ON = [["keydown", before, true], ["keydown", onKey, true], ["keydown", late], ["focusin", keepLast, true], ["keyup", onUp, true], ["blur", lost], ["dragover", noDrop], ["drop", noDrop]]; onMounted(() => { ON.forEach((x) => addEventListener(...x)); if (S.line.pop) nextTick(() => box.value?.focus()); }); onUnmounted(() => ON.forEach((x) => removeEventListener(...x)));

// ---------- something wants the chat box, but this page has none
watch(() => S.line.focus, async (n) => {
  if (S.line.pop || S.dialog) return; await nextTick(); await nextTick(); if (host.value || S.line.pop || S.line.focus !== n) return;
  if (S.page === "chat" && S.right) { S.right = null; S.wide = false; } else if (S.page === "code") { await new Promise((r) => setTimeout(r, 60)); if (host.value || S.page !== "code" || S.line.focus !== n) return; layout.chat(true); } else return; await nextTick(); await nextTick(); S.line.focus = Math.random();
});
// what Kural says shortly: above the box (Line.vue). Without a box a small note, or this box when he may choose
watch(() => (S.line.who === "kural" ? S.line.text : ""), async (t) => { if (!t) return; await nextTick(); await nextTick(); if (host.value || S.line.text !== t) return; if (S.line.choices.length) { S.line.pop = true; q.value = ""; } else A.toast(t); });
watch(() => [S.projectId, code.value.active], ([, f]) => f && saw(f), { immediate: true });
</script>
<template>
  <div v-if="S.line.pop" class="qs" @pointerdown.self="shut()"><div class="menu qb" role="dialog" aria-label="Find or ask">
      <input ref="box" class="qi" :value="heard || q" :readonly="!!heard" :placeholder="talking ? 'Listening' : S.line.first === 'chats' ? 'Search in all chats' : 'Find a file, a chat or a command, or ask'" aria-label="Find or ask" role="combobox" aria-expanded="true" spellcheck="false" autocomplete="off" @input="q = $event.target.value" @keydown="key" />
      <div v-if="rows.length" ref="list" class="ql scroll" role="listbox" @mousedown.prevent><template v-for="(r, i) in rows" :key="i"><div v-if="r.cap" class="cap">{{ r.cap }}</div><hr v-else-if="r.kind === 'ask' && i" /><button type="button" class="row" :class="{ on: i === sel && !r.off, two: r.kind === 'chat' && r.m }" role="option" :aria-selected="i === sel" :data-kind="r.kind" :disabled="r.off" tabindex="-1" :title="r.kind === 'file' ? r.end + '/' + r.t : undefined" @click="run(r)">
            <span v-if="r.code" class="ell grow mono hit">{{ r.m[0] }}<b>{{ r.m[1] }}</b>{{ r.m[2] }}</span><span v-else class="grow ell" :style="r.pad ? { paddingLeft: r.pad * 12 + 'px' } : null">{{ r.t }}<b v-if="r.b">{{ r.b }}</b><small v-if="r.m" class="ell hit">{{ r.m[0] }}<b>{{ r.m[1] }}</b>{{ r.m[2] }}</small></span><span v-if="r.end" class="ell ed">{{ r.end }}</span></button></template></div></div></div>
</template>
<style scoped>
.qs{position:absolute;inset:0;z-index:45}.qb{left:0;right:0;margin:0 auto;top:48px;width:min(560px,calc(100% - 24px));max-width:none;padding:0}
.qi{display:block;width:100%;height:44px;padding:0 12px;font-size:14px}.qi:focus-visible{outline:none}.ql{max-height:min(440px,60vh);padding:4px;border-top:1px solid var(--line)}
.row:disabled{opacity:1;color:var(--t3)}.ed{margin-left:auto;max-width:46%;padding-left:16px;font-size:12px;line-height:16px;color:var(--t3);flex:none}.row.on .ed{color:var(--t2)}.hit{color:var(--t2)}.hit b{color:var(--t1)}.row.two{padding:4px 8px}.row.two .ed{padding-top:2px}
</style>
