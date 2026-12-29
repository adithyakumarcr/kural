<script setup>
// The search box, over the whole window (Ctrl+Space, Ctrl+P): files, text in files, settings, chats, projects, commands, and
// the question itself. One list, the best fit first. What fits how well is in core/spot.js. {chats: true}: only chats.
// In voice mode on a page without a chat box: {talk: true}, what must be chosen or answered. voice/voice.js opens and closes it.
import { computed, nextTick, ref, watch } from "vue"; import { BOARD } from "../../../protocol/messages.mjs"; import { S, project, chat, tabbed, hint } from "./store.js"; import * as A from "./actions.js"; import { open as openMove, rowsOf } from "./move.js"; import { Ic } from "../parts/index.js"; import { pick, ready as talkReady } from "../voice/voice.js";
import Rich from "../views/chat/Rich.vue"; import { called, usable, chatAs } from "./roles.js"; import { SETTINGS, first, score, fileScore, fits, lineOf, places as lines, isQuestion, marks, settingsIn, asTold } from "./spot.js"; import { toRules } from "./rules.js";
const q = ref(""), sel = ref(0), box = ref(null), list = ref(null), body = ref(null), files = ref([]), said = ref([]), asking = ref(false), talk = ref([]);
let n = 0, was = null, later = 0, waiting = null, moved = false, found = null, asked13 = false; const waits = ref(false) /* Return was pressed, what he typed is still looked for */, news = ref(false);      // news: Kural 1.3 has something that isn't here yet
const only = computed(() => !!S.quick?.chats);

watch(() => S.quick, async (o, prev) => {
  if (!o) { if (prev) { stop(); nextTick(() => document.activeElement === document.body && was?.isConnected && was.focus({ preventScroll: true })); } return; }
  if (o.talk) { if (!prev) was = document.activeElement; await nextTick(); return box.value?.focus(); }
  if (!prev) was = document.activeElement; q.value = ""; files.value = []; said.value = []; sel.value = 0; moved = false; asked13 = news.value = false; asking.value = false; talk.value = []; S.found = { n: 0, hits: [] }; await nextTick(); box.value?.focus(); look();
});
function stop() { clearTimeout(later); ends(); n++; if (found || S.answer.n) A.call("search.stop"); found = null; S.answer = { n: 0 }; }

// Return before everything is there: the first row is taken once it is what he would have seen. "Ask Kural" stands first only when nothing else was found,
// so it waits for the chats and the text in files too, 3 s at most. An ordinary row waits for the files alone.
const ends = () => { clearTimeout(waiting?.cap); waiting = null; waits.value = false; };
function came(me, part) { if (waiting?.me !== me) return; waiting[part] = false; settle(); }
function settle() {
  const w = waiting; if (!w?.enter || w.files) return;
  const r = rows.value[0]; if ((w.chats || w.text) && (!r || r.far || (r.key === "ask" && !isQuestion(q.value)))) return;
  ends(); choose(r);
}
function enter() {
  if (moved || !waiting) return choose(rows.value[sel.value]);
  waiting.enter = waits.value = true; waiting.cap ||= setTimeout(() => { if (waiting) { Object.assign(waiting, { files: false, chats: false, text: false }); settle(); } }, 3000); settle();
}
watch(() => S.found.done && S.found.n, (me) => me && came(me, "text"));
watch(() => S.found.hits.length, () => settle());

/** Everything the host has to look up. What the page knows itself (settings, commands, titles) is there at once. */
function look() {
  const me = ++n, s = lineOf(q.value).q, text = s.length > 1 && !!S.projectId && !project.value.none; clearTimeout(later); ends();
  waiting = { me, files: !only.value, chats: s.length > 1, text: text && !only.value, enter: false };
  if (only.value) return chats(me, s);
  // once everything is brought over, 1.3 is gone from here too, until he has written something new there: looked for when he asks for it by its name
  if (!asked13 && s.length > 2 && S.import?.state === "over" && score(s, BRING, BRINGS)) { asked13 = true; A.call("import.look").then((r) => (news.value = r.ok && rowsOf(r).some((x) => !x.off))); }
  const id = S.projectId, mine = () => me === n;
  // recently used first while nothing is typed; files of another open project only when their name is exactly what he typed
  const own = !id || project.value.none ? Promise.resolve([]) : A.call("files.find", { project: id, q: s, max: s ? 20 : 8 }).then((r) => (r.list || []).map((path) => ({ path, project: id })));
  const others = s.length > 2 ? tabbed.value.filter((p) => p.id !== id).slice(0, 6).map((p) => A.call("files.find", { project: p.id, q: s, max: 20 }).then((r) => (r.list || []).filter((f) => f.split(/[\\/]/).pop().toLowerCase() === s.toLowerCase()).map((path) => ({ path, project: p.id })))) : [];
  const all = Promise.all([own, ...others]).then((l) => { if (mine()) files.value = l.flat(); });
  all.then(() => came(me, "files"));
  chats(me, s);
  // the text in files a moment after his last key, so a word typed quickly is one search
  if (text) later = setTimeout(() => { if (!mine()) return; found = me; S.found = { n: me, q: s, hits: [] }; A.call("search.text", { project: id, q: s, n: me }).then((r) => { if (!r.ok) came(me, "text"); }); }, 40);
  else { if (found) A.call("search.stop"); found = null; S.found = { n: me, hits: [] }; }
}
function chats(me, s) { if (s.length < 2) return void (said.value = []); A.call("chat.find", { q: s, ...(S.projectId ? { project: S.projectId } : {}) }).then((r) => { if (me === n) said.value = (r.list || []).filter((h) => !S.chats[h.id]?.parent); came(me, "chats"); }); }

// ---------- the rows
const nameOf = (id) => { const p = S.projects.find((x) => x.id === id), h = hint(p); return p ? p.name + (h ? ` (${h})` : "") : ""; };
const inProject = async (id, f) => { if (id && id !== S.projectId) await A.openProject(id, "code"); await f(); };
/** A file, at a line: in Code, the keyboard in the editor. */
const openAt = (path, line, more, id, to = line) => inProject(id, async () => { await A.openFile(path, line, to, more); A.frame()?.call("code.do", { what: "focus" }); });
const fileRow = (f, s, line, to) => { const name = f.path.split(/[\\/]/).pop(), outside = /^(\/|[a-z]:)/i.test(f.path), other = f.project !== S.projectId;
  return { key: "f " + f.project + f.path, kind: "File", icon: "file", t: name, sub: other ? `${nameOf(f.project)} · ${f.path}` : outside ? "beside the repos" : f.path.slice(0, -name.length - 1), end: line ? lines(line, to) : "", run: () => openAt(f.path, line, undefined, f.project, to) }; };
// a chat he only put a chip into is still empty: nothing to go back to
const empty = (c) => c.title === "New chat" && c.status === "idle" && S.open[c.id] && !S.open[c.id].items.length && !S.open[c.id].draft.text.trim();
// each project is looked through once: with thousands of chats, once for each chat stood still
const chatList = () => [...new Set(Object.values(S.chats).map((c) => c.project))].flatMap((id) => A.listed(id)).filter((c) => !c.parent && !empty(c));
const chatRow = (c, line) => ({ key: "c " + c.id, kind: "Chat", icon: "comment", t: called(c), sub: line ? paired(line) : "", end: c.project !== S.projectId ? nameOf(c.project) : "", run: () => { const w = q.value.trim(); if (line && line.toLowerCase().includes(w.toLowerCase())) S.seek = { id: c.id, q: w }; A.openChat(c.id); } });
// a found line can be cut in the middle of `code`: the lone mark is left out
const paired = (s) => (String(s ?? "").split("`").length % 2 ? s : String(s).replace(/`(?=[^`]*$)/, ""));
const settingRow = (r) => { const on = first(r, talkReady.value); return { key: "s " + r.page + r.row, kind: "Setting", icon: "gear", t: r.row, sub: on ? `${r.group} · ${on} comes first` : r.group, run: () => A.settingsRow(r.page, on || r.row) }; };

const projectRow = (p) => ({ key: "p " + p.id, kind: "Project", icon: "folder", t: p.name, sub: [hint(p), p.closed && "closed"].filter(Boolean).join(", "), run: () => A.openProject(p.id) });
const lastIn = (id) => Math.max(0, ...Object.values(S.chats).filter((c) => c.project === id).map((c) => c.at));

/** What the app menu, a chat's tab and the keys can do. */
function commands() {
  const none = project.value.none, c = chat.value, code = () => { A.go("code"); }, part = (what) => () => { code(); A.frame()?.call("code.do", { what }); };
  return [
    ["New chat", "conversation start", async () => { A.go("chat"); await A.newChat(); S.focusBox++; }, none],
    ["Go to Chat", "page", () => A.go("chat")], ["Go to Code", "page editor", code, none], ...(BOARD ? [["Go to Board", "page status", () => A.go("board")]] : []),
    ["Settings", "preferences options", () => A.settingsPage(S.settingsPage)], ["New project...", "open folder add", () => A.openFolder()], ["Clone a repository...", "git clone checkout download repo", () => { S.dialog = { name: "clone" }; }],
    ["Add folder to project...", "repository repo", () => A.addFolders(), none], ["Close project", "tab", () => A.closeProject(), none], ["Manage project...", "rename access trust repositories", () => A.go("project"), none],
    ["Rules of this project", "rule always never instructions prompt cursor claude.md agents.md", () => toRules(), none],
    ["Fork this chat", "copy branch duplicate", () => A.fork(c), !c?.id], [c?.id && S.chats[c.id]?.pinned ? "Unpin this chat" : "Pin this chat", "keep top", () => A.pinChat(c.id), !c?.id],
    ["Split the chat view", "side by side pane", () => A.splitTab(), none], ["Close chat tab", "", () => A.closeTab(), none], ["Reopen closed chat tab", "undo restore", () => A.reopenTab(), none],
    ["Review changes", "diff files commit git", () => A.review(), !c?.id], ["Preview", "app page website browser localhost design", () => A.show("preview"), none || !S.app],
    ["Dark theme", "colour mode night", () => A.setLook({ mode: "dark" })], ["Light theme", "colour mode day", () => A.setLook({ mode: "light" })],
    ["Zoom in", "bigger", () => A.setZoom((S.look.zoom || 0) + 0.5), !S.app], ["Zoom out", "smaller", () => A.setZoom((S.look.zoom || 0) - 0.5), !S.app], ["Reset zoom", "normal size", () => A.setZoom(0), !S.app],
    ["Show or hide the side bar of Code", "explorer sidebar files", part("side"), none || !S.app], ["Show or hide the panel of Code", "terminal problems output", part("panel"), none || !S.app],
    ["Welcome", "start page", () => A.welcome()], ["Remote PC...", "ssh device computers terminal desktop", () => A.settingsPage("Devices")],
    ...usable().map((r) => [`New chat as ${r.name}`, `role ${r.does}`, () => chatAs(r.id), none]), ["Roles...", "critic teacher explorer agent persona mood", () => A.settingsPage("Roles")],
    [BRING, BRINGS, openMove, !S.import || (S.import.state === "over" && !news.value)],
  ].filter((x) => !x[3]).map(([t, words, run]) => ({ key: "k " + t, kind: "Command", icon: "right", t, words, run: () => { used(t); run(); } }));
}
const USED = "kural.commands", BRING = "Bring over from Kural 1.3...", BRINGS = "import migrate move old chats settings extensions";
const recentCommands = () => { try { return JSON.parse(localStorage.getItem(USED)) || []; } catch { return []; } };
const used = (t) => { try { localStorage.setItem(USED, JSON.stringify([t, ...recentCommands().filter((x) => x !== t)].slice(0, 5))); } catch { /* no store: nothing is remembered */ } };

const rows = computed(() => {
  if (!S.quick || S.quick.talk) return [];
  const { q: s, line, to } = lineOf(q.value), none = project.value.none;
  const recent = () => chatList().sort((a, b) => b.at - a.at);
  if (only.value) { const l = (s ? recent().filter((c) => c.title.toLowerCase().includes(s.toLowerCase())) : recent()).slice(0, 40), has = new Set(l.map((c) => c.id)); return [...l.map((c) => chatRow(c)), ...(s ? said.value : []).filter((h) => !has.has(h.id) && has.add(h.id)).map((h) => chatRow({ ...h, ...S.chats[h.id] }, h.line))].slice(0, 40); }
  if (!s) {
    const cap = (name, l) => l.map((x, i) => ({ ...x, cap: i ? "" : name })), all = commands(), had = recentCommands().map((t) => all.find((c) => c.t === t)).filter((c) => c && (S.import?.page || c.t !== BRING));      // (what is brought over is only found by its name)
    if (none) return [...cap("Projects", S.projects.filter((p) => !p.off).sort((a, b) => lastIn(b.id) - lastIn(a.id)).slice(0, 6).map(projectRow)), ...cap("Commands", all.filter((c) => ["New project...", "Settings", "Remote PC..."].includes(c.t)))];
    return [...cap("Recent files", files.value.slice(0, 5).map((f) => fileRow(f, "", 0))), ...cap("Recent chats", recent().filter((c) => c.project === S.projectId).slice(0, 4).map((c) => chatRow(c))), ...cap("Commands", (had.length ? had : all.filter((c) => ["New chat", "Settings", "New project..."].includes(c.t))).slice(0, 4))];
  }
  const some = [], add = (r, points, max, far) => { if (points > 0) some.push({ ...r, points, max, far }); };      // far: his very words, said in a chat of another project. Before "Ask Kural" (fits), after what this project has
  for (const f of files.value) add(fileRow(f, s, line, to), fileScore(s, f.path), "File");
  if (!line) {
    for (const r of SETTINGS) add(settingRow(r), score(s, r.row, `${r.group} ${r.words}`), "Setting");
    const titles = new Set(); for (const c of chatList()) { const p = score(s, c.title); if (p) { titles.add(c.id); add(chatRow(c, said.value.find((h) => h.id === c.id)?.line), p - (c.project === S.projectId ? 1 : 6), "Chat"); } }
    for (const h of said.value) if (!titles.has(h.id)) add(chatRow({ ...h, ...S.chats[h.id] }, h.line), (h.project === S.projectId ? 46 : 36) + (h.line.toLowerCase().includes(s.toLowerCase()) ? 10 : 0), "Chat", h.project !== S.projectId && h.line.toLowerCase().includes(s.toLowerCase()));
    for (const p of S.projects) if (!p.off) add(projectRow(p), score(s, p.name) - 2, "Project");
    for (const c of commands()) add(c, score(s, c.t, c.words) - 1, "Command");
  }
  // the best first, whatever kind; no kind fills the list
  const count = {}, sorted = some.sort((a, b) => b.points - a.points).filter((r) => (count[r.max] = (count[r.max] || 0) + 1) <= (r.max === "File" ? 8 : 5));
  // a file that is called like the words comes first; the lines of one file stay together
  const named = (h) => (h.path.split("/").pop().toLowerCase().includes(s.toLowerCase()) ? 0 : 1);
  const text = (line || S.found.q === undefined ? [] : S.found.hits).filter((h) => h.text.toLowerCase().includes(s.toLowerCase())).slice().sort((a, b) => named(a) - named(b) || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line))
    .map((h, i) => ({ key: `t ${h.path}:${h.line}`, kind: "Text", t: h.text, code: true, end: `${h.path.split("/").pop()} L${h.line}`, path: h.path, cap: i ? "" : "Text in files", run: () => openAt(h.path, h.line, { col: h.col, len: h.len }) }));
  const out = [...sorted.filter((r) => r.points >= 55), ...text, ...sorted.filter((r) => r.points < 55).slice(0, text.length ? 3 : 8)];
  const words = q.value.trim();
  if (!line) {
    // the settings and the commands of the editor itself: they are searched there, with these words
    if (S.app && !none && !isQuestion(words)) { out.push({ key: "es", kind: "Setting", icon: "gear", t: `Editor settings: ${words}`, run: () => { A.openFile("kural:settings", 0, 0, { words }); } }); out.push({ key: "ec", kind: "Command", icon: "right", t: `Editor commands: ${words}`, run: () => editorCommands(words) }); }
    const row = { key: "ask", kind: "Ask", icon: "comment", t: `Ask Kural: ${words}`, stay: true, run: () => ask(words) };
    if ((isQuestion(words) && !(out[0]?.points >= 98) /* the very name of a command */) || !out.some(fits)) out.unshift(row); else out.push(row);
  }
  return out;
});
async function editorCommands(words) { A.go("code"); await A.frame()?.call("code.do", { what: "focus" }); A.openFile("kural:commands", 0, 0, { words }); }
// the row he went to stays under the marker while results still come in; until then the first one has it
let on = "";
watch(rows, (l) => { const i = moved ? l.findIndex((r) => r.key === on) : -1; sel.value = i >= 0 ? i : 0; });
watch(q, () => { sel.value = 0; moved = false; if (asking.value) { asking.value = false; A.call("search.stop"); S.answer = { n: 0 }; } if (S.quick && !S.quick.talk) look(); });

// ---------- the answer, in the box
let asked = "";
function ask(words) {
  asking.value = true; asked = words; const me = ++n; clearTimeout(later); ends();
  S.answer = { n: me, t: "" };
  A.call("search.ask", { ...(S.projectId && !project.value.none ? { project: S.projectId } : {}), n: me, words, talk: talk.value }).then((r) => { if (!r.ok && S.answer.n === me) S.answer = { n: me, bad: r.t, done: true }; });
}
watch(() => S.answer.done, (done) => { if (!done || !S.answer.t) return; talk.value = [...talk.value, { q: asked, a: S.answer.t }].slice(-4); if (document.activeElement === box.value) box.value.select(); /* the next question takes the place of this one */ });
watch(() => S.answer.t, () => { const b = body.value; if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 60) nextTick(() => (b.scrollTop = b.scrollHeight)); });
const places = computed(() => (S.answer.done ? settingsIn(S.answer.t) : []));
async function goOn() {
  const text = asTold(talk.value, project.value.none ? "Kural" : "the project");      // the whole talk
  S.quick = null; A.go("chat"); const id = await A.newChat(); if (id && S.open[id]) A.setDraft(S.open[id], text, S.open[id].draft.chips); A.toBox();
}

function choose(r) { if (!r) return; if (!r.stay) S.quick = null; r.run(); }
function move(d) { const l = rows.value.length; if (!l) return; sel.value = (sel.value + d + l) % l; moved = true; on = rows.value[sel.value].key; nextTick(() => list.value?.querySelector(".row.on")?.scrollIntoView({ block: "nearest" })); }
function key(e) {
  const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
  if (e.key === "Tab") { if (!asking.value) e.preventDefault(); return; }
  if (asking.value) { if (e.key === "Enter") { e.preventDefault(); if (S.answer.bad) ask(asked); else if (S.answer.done && S.answer.t) goOn(); } else if (d) { e.preventDefault(); body.value?.scrollBy(0, d * 40); } return; }
  if (d) { e.preventDefault(); move(Math.abs(d) > 1 ? Math.max(-sel.value, Math.min(d, rows.value.length - 1 - sel.value)) : d); }
  else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); enter(); }
}
</script>
<template>
  <div v-if="S.quick" class="qv" :class="{ dim: !S.quick.talk }" @mousedown.self.prevent="S.quick = null"><div class="qb" role="dialog" aria-label="Search">
    <template v-if="S.quick.talk"><div v-if="S.talk.list.length" class="ql"><div class="cap">{{ S.talk.say }}</div><button v-for="x in S.talk.list" :key="x.n" class="row" @click="pick(x.n)"><span class="s3">{{ x.n }}</span><span class="ell">{{ x.t }}</span><span v-if="x.sub" class="ell end">{{ x.sub }}</span></button></div><div v-else-if="S.note" class="nt" role="status"><span>{{ S.note.text }}</span><button v-if="S.note.button" class="btn" @click="S.note.run()">{{ S.note.button }}</button></div></template>
    <template v-else>
      <div class="top"><Ic n="search" :s="18" /><input ref="box" v-model="q" class="qi" :placeholder="only ? 'Search chats' : 'Search files, text, settings, chats, or ask'" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="qlist" :aria-activedescendant="!asking && rows.length ? 'q' + sel : undefined" spellcheck="false" autocomplete="off" @keydown="key" /><span v-if="waits" class="wt s3" role="status">Looking</span><button type="button" class="ib" title="Close (Esc)" aria-label="Close" @mousedown.prevent @click="S.quick = null"><Ic n="close" /></button></div>
      <template v-if="asking"><div ref="body" class="scroll ql ans" aria-live="polite" tabindex="-1">
          <Rich v-if="S.answer.t" :t="S.answer.t" :live="!S.answer.done" />
          <p v-if="S.answer.bad" class="bad" role="alert">{{ S.answer.bad }}</p>
          <p v-else-if="!S.answer.done" class="s3" role="status">{{ S.answer.at || "Looking" }}</p></div>
        <div class="foot"><button v-for="p in places" :key="p.row" class="btn" @click="A.settingsRow(p.page, p.row)">Open {{ p.row }}</button><span class="grow" /><button v-if="S.answer.done && S.answer.t" class="btn p" title="Enter" @click="goOn">Continue in a chat</button></div></template>
      <div v-else id="qlist" ref="list" class="scroll ql" role="listbox" aria-label="Results" @mousedown.prevent><template v-for="(r, i) in rows" :key="r.key"><div v-if="r.cap" class="cap" role="presentation">{{ r.cap }}</div>
          <button :id="'q' + i" class="row" :class="{ on: i === sel }" role="option" :aria-selected="i === sel" tabindex="-1" @click="choose(r)"><Ic v-if="r.icon" :n="r.icon" :s="14" /><span v-else class="gap" />
            <span class="ell t" :class="{ mono: r.code }"><template v-for="([x, m], j) in marks(r.t, r.key === 'ask' || r.key[0] === 'e' ? '' : lineOf(q).q)" :key="j"><mark v-if="m">{{ x }}</mark><template v-else>{{ x }}</template></template></span>
            <span v-if="r.sub" class="ell sub">{{ r.sub }}</span><span class="end"><span v-if="r.end" class="ell">{{ r.end }}</span><span v-if="r.kind !== 'Text'" class="kind">{{ r.kind }}</span></span></button></template>
        <p v-if="!rows.length" class="s3 no">Nothing found</p></div></template></div></div>
</template>
<style scoped>
.qv{position:absolute;inset:0;z-index:42;display:flex;justify-content:center;align-items:flex-start;padding:max(48px,14%) 16px 16px}.qv.dim{background:rgb(0 0 0/.28)}
.qb{position:relative;width:min(680px,100%);max-height:min(480px,100%);display:flex;flex-direction:column;background:var(--up);border:1px solid var(--line2);border-radius:12px;box-shadow:0 20px 60px rgb(0 0 0/.45);overflow:hidden}

.top{display:flex;align-items:center;gap:12px;padding:0 12px 0 18px;border-bottom:1px solid var(--line);flex:none;color:var(--t3)}.qi{width:100%;min-width:0;height:52px;flex:none;padding:0 16px;font-size:18px;color:var(--t1)}.top .qi{padding-left:0;flex:1}.wt{flex:none;font-size:12px;animation:come 0s .25s both}@keyframes come{from{visibility:hidden}to{visibility:visible}}.qi:focus-visible{outline:none}
.ql{padding:6px;min-height:0}.row{flex:none;min-height:32px}.row>.ci{width:16px;text-align:center}.gap{width:16px;flex:none}.t{flex:0 1 auto}.sub{flex:1 1 0;font-size:12px;color:var(--t3)}.row .end{margin-left:auto;padding-left:12px;max-width:45%;min-width:0;gap:10px;font-size:12px}.kind{flex:none;min-width:52px;text-align:right}
.t.mono{font-size:13px;flex:1 1 0}mark{background:none;color:var(--accent-text);font-weight:600}
.ans{padding:14px 18px;user-select:text}.bad{color:var(--bad)}.foot{display:flex;gap:8px;padding:8px 12px;border-top:1px solid var(--line);flex:none}.foot .grow{flex:1}.foot:not(:has(button)){display:none}
.no{padding:8px 12px}.nt{display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px}.nt span{flex:1;min-width:0}
</style>
