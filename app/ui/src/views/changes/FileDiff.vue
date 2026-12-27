<script setup>
// The lines a chat changed in one file, exactly as a commit takes them. A click on a line number writes a note there.
import { computed, nextTick, ref, watch } from "vue"; import * as A from "../../core/actions.js"; import { diff, within } from "./diff.js"; import { Ic } from "../../parts/index.js"; import { paint } from "./paint.js"; import { V, D, plural, read, goesFirst, titleOf } from "./state.js";
const p = defineProps({ path: String, f: Object, c: Object, mine: Boolean }), root = ref(null), box = ref(null), NEAR = 3, LONG = 160, MORE = 2000, at_ = ref("");
watch(() => [p.path, p.mine ? V.n : p.f?.v], ([path, v]) => read(path, v, p.mine), { immediate: true });
const two = computed(() => D[p.path + (p.mine ? " mine" : "")]), all = computed(() => (p.mine ? [] : (p.c?.notes || []).filter((n) => n.path === p.path))), at = computed(() => (!p.mine && V.draft?.path === p.path && V.draft.chat === p.c?.id ? V.draft : null));
const instead = computed(() => { const t = two.value; return !t ? "" : t.err || (t.secret ? "This file may hold passwords. Kural doesn’t show it here." : t.binary ? "Not a text file." : t.big ? "This file is too big to show here." : t.before === t.after ? (t.isNew ? "This file is empty." : t.gone ? "This file was empty." : "No lines changed, only the rights of the file.") : ""); });
const code = (s) => s.slice(0, 400), key = (l) => (l.t === "-" ? "a" + l.a : "b" + l.b);
/** Where a note stands now: its line, else the same words elsewhere, else the line with its number. A note is never hidden. */
function place(d, n) { const k = (n.old ? "a" : "b") + n.line, same = (l) => n.code === undefined || code(l.s) === n.code; for (const f of [(l) => key(l) === k && same(l), (l) => (l.t === "-") === !!n.old && same(l) && n.code?.trim(), (l) => l.t !== "-" && l.b === n.line]) { const i = d.findIndex(f); if (i >= 0) return i; } return d.length - 1; }
// lines far from a change are one line: "24 lines". So are very long new parts. A click opens it, a very long one in pieces
const rows = computed(() => {
  if (!two.value || instead.value) return []; const d = diff(two.value.before, two.value.after), out = [], hi = new Map(), open = V.gaps[p.path] || {}, on = new Map(), show = new Uint8Array(d.length), form = at.value ? place(d, { line: at.value.line, old: at.value.old, code: at.value.code }) : -1;
  for (let i = 0; i < d.length; ) { if (d[i].t !== "-") { i++; continue; } let a = i, b; while (d[i]?.t === "-") i++; b = i; while (d[i]?.t === "+") i++; if (i - b === b - a) for (let k = 0; k < b - a; k++) { const w = within(d[a + k].s, d[b + k].s); if (w) { hi.set(a + k, w[0]); hi.set(b + k, w[1]); } } }
  for (const n of all.value) { const i = place(d, n); on.set(i, [...(on.get(i) || []), n]); }
  d.forEach((l, i) => { if (l.t !== " ") show.fill(1, Math.max(0, i - NEAR), i + NEAR + 1); }); for (const i of [...on.keys(), form]) if (i >= 0) show[i] = 1;
  const line = (l, i) => out.push({ ...l, k: key(l), no: l.t === "-" ? "" : l.b, line: l.t === "-" ? l.a : l.b, notes: on.get(i), form: i === form, w: cut(paint(l.s, p.path), hi.get(i)) }), held = (a, b) => { for (let i = a; i < b; i++) if (on.has(i) || i === form) return true; return false; };
  // closed lines a to b: as many as he opened, the places of notes, and a line "24 lines" for each rest
  const closed = (a, b, id) => {
    let base = a, to = a + (open[id] || 0);
    for (const n of [...[form, ...on.keys()].filter((x) => x >= a && x < b).sort((x, y) => x - y), b]) {
      const z = Math.max(a, n < b ? n - NEAR : b), end = Math.min(b, n + NEAR + 1); while (a < Math.min(z, to)) line(d[a], a++);
      if (z - a > 2) { out.push({ t: "gap", k: "g" + id, id, n: z - a, up: a - base }); a = z; } while (a < end) line(d[a], a++); if (a < b) { base = a; id = d[a].t + (d[a].b || d[a].a); to = Math.max(to, a + (open[id] || 0)); }
    }
  };
  for (let i = 0; i < d.length; ) {
    let e = i; if (show[i]) { while (e < d.length && show[e] && d[e].t === d[i].t && d[i].t !== " ") e++; const from = i, long = e - i > LONG && !(e - i <= MORE && held(i + 60, e)); for (e = Math.max(e, i + 1); i < (long ? from + 60 : e); i++) line(d[i], i); if (long) closed(i, e, d[from].t + (d[from].b || d[from].a)); i = e; continue; }
    while (e < d.length && !show[e]) e++; closed(i, e, "=" + d[i].b); i = e;
  } return out;
});
function cut(w, r) { if (!r) return w; const out = []; let at = 0; for (const [c, t] of w) { const a = Math.max(0, r[0] - at), b = Math.min(t.length, r[1] - at); if (b <= a) out.push([c, t]); else { if (a) out.push([c, t.slice(0, a)]); out.push([c + " hi", t.slice(a, b)]); if (b < t.length) out.push([c, t.slice(b)]); } at += t.length; } return out; }
function unfold(r) { const g = (V.gaps[p.path] ||= {}); g[r.id] = r.up + MORE /* up: what of it is open already */; if (r.n > MORE) return; /* the line stays, with the rest */ nextTick(() => root.value?.querySelector('.no[tabindex="0"]')?.focus({ preventScroll: true })); }
// one short grey line about what a commit takes from this file
const said = computed(() => (p.mine || !p.f ? "" : p.f.out || p.f.wait || p.f.why || (p.f.went ? "Lines of yours that were not in Git went with this file. Undo brings them back." : p.f.his ? `Your corrections in Kural’s lines go in with it.${p.f.also?.length ? ` “${p.f.also[0]}” changed it too, those lines don’t.` : ""}` : p.f.also?.length ? `“${p.f.also[0]}” changed it too. Only the lines of this chat go in.` : "")));
// ---------- the line numbers are one stop for the Tab key, the arrows move from line to line
const lines = computed(() => rows.value.filter((l) => l.w).map((l) => l.k)), stop = computed(() => (lines.value.includes(at_.value) ? at_.value : rows.value.find((l) => l.t === "+" || l.t === "-")?.k || lines.value[0]));
function arrow(e, l) { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); at_.value = lines.value[Math.min(lines.value.length - 1, Math.max(0, lines.value.indexOf(l.k) + d))]; nextTick(() => numberOf(at_.value)?.focus()); }
const numberOf = (k) => root.value?.querySelector(`[data-line="${k}"] .no`);
// ---------- notes. They wait here until he sends them, then they are his message in the chat
function write(l, n) { if (p.mine) return; if (at.value && l.form && !n) return close(); if (V.draft) save(false); at_.value = l.k; V.draft = { chat: p.c.id, path: p.path, line: l.line, code: code(l.s), old: l.t === "-", t: n?.t || "", id: n?.id }; nextTick(() => { const b = [box.value].flat()[0]; b?.focus({ preventScroll: true }); b?.closest("form").scrollIntoView({ block: "nearest" }); }); }
function close(back = true) { V.draft = null; if (back) nextTick(() => numberOf(at_.value)?.focus({ preventScroll: true })); }
/** The words leave the field only when the host has them. */
async function save(back = true) { const d = V.draft; if (!d) return; const t = d.t.trim(); if (!t && !d.id) return close(back); const { chat: id, path, line, old, code } = d; close(back); const r = await A.act("changes.note", { id, note: { ...(d.id ? { id: d.id } : {}), path, line, old, code, t } }); if (!r.ok && !V.draft) V.draft = d; }
const drop = (n) => A.act("changes.note", { id: p.c.id, note: { ...n, t: "" } });
const keys = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } else if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); } };
</script>
<template>
  <div ref="root" class="fd"><p v-if="said" class="s3 sd">{{ said }}</p><p v-if="!mine && f?.waitFor && titleOf(f.waitFor)" class="sd"><button class="btn" @click="goesFirst(f.waitFor)">Open “{{ titleOf(f.waitFor) }}”</button></p><template v-for="l in rows" :key="l.k">
    <button v-if="l.t === 'gap'" class="gap" :title="`Show ${plural(l.n, 'line')}`" @click="unfold(l)"><Ic n="right" :s="12" /><span>{{ plural(l.n, "line") }}</span></button>
    <template v-else><div class="dl" :class="{ a: l.t === '+', d: l.t === '-' }" :data-line="l.k"><button v-if="!mine" class="no" title="Write a note" :aria-label="`Write a note at ${l.t === '-' ? 'deleted ' : ''}line ${l.line}`" :tabindex="l.k === stop ? 0 : -1" @click="write(l)" @keydown="arrow($event, l)"><i>{{ l.no }}</i><Ic n="add" :s="12" /></button><span v-else class="no">{{ l.no }}</span><u>{{ l.t === " " ? "" : l.t === "-" ? "−" : "+" }}</u><span><span v-for="(w, j) in l.w" :key="j" :class="w[0]">{{ w[1] }}</span></span></div>
      <div v-for="n in l.notes" v-show="at?.id !== n.id" :key="n.id" class="nt hidhost"><button class="grow nx" title="Change this note" @click="write(l, n)">{{ n.t }}</button><button class="ib hid" title="Delete this note" aria-label="Delete this note" @click="drop(n)"><Ic n="close" /></button></div>
      <form v-if="l.form" class="nw" @submit.prevent="save()"><textarea ref="box" v-model="V.draft.t" class="field" rows="2" :placeholder="`Note for Kural at line ${l.line}`" :aria-label="`Note for Kural at line ${l.line}`" @keydown="keys" /><div class="flex"><button class="btn" type="submit" :disabled="!at.t.trim() && !at.id">{{ at.id ? "Save" : "Add note" }}</button><button class="btn q" type="button" @click="close()">Cancel</button></div></form></template></template>
    <div v-if="instead" class="s3 emp">{{ instead }}</div></div>
</template>
<style scoped>
.fd{padding:4px 0 16px;--no:52px}.sd{padding:0 16px 8px}.dl{display:grid;grid-template-columns:var(--no) 16px minmax(0,1fr);font:400 13px/20px var(--code),monospace;font-variant-ligatures:none;white-space:pre-wrap;overflow-wrap:anywhere;padding-right:16px;tab-size:4}.dl.a{background:var(--added-line)}.dl.d{background:var(--removed-line)}.dl .hi{color:var(--t1)}.a .hi{background:var(--added-word)}.d .hi{background:var(--removed-word)}
.no{color:var(--t3);text-align:right;padding-right:12px;height:20px;align-self:start;font-size:12px;user-select:none}.no i{font-style:normal}.no .ci{display:none;line-height:20px;vertical-align:top}button.no:focus-visible{color:var(--t1);outline-offset:-2px}.dl:hover button.no i,button.no:focus-visible i{display:none}.dl:hover button.no .ci,button.no:focus-visible .ci{display:inline-block;color:var(--t1)}button.no:hover{background:var(--hov)}
.dl u{text-decoration:none;user-select:none;color:var(--t2)}.a u{color:var(--good)}.d u{color:var(--bad)}
.gap{display:grid;grid-template-columns:calc(var(--no) - 12px) 1fr;gap:28px;align-items:center;width:100%;height:24px;margin:4px 0;color:var(--t3);background:var(--hov);transition:color .1s;text-align:left}.gap .ci{justify-self:end}.gap:hover{color:var(--t1)}.gap:focus-visible{outline-offset:-2px}.emp{padding:4px 16px}
.nt,.nw{margin:4px 16px 8px calc(var(--no) + 16px)}.nt{display:flex;align-items:flex-start;gap:4px;background:var(--fill);border-radius:6px;padding:0 0 0 8px}.nx{padding:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}.nw{display:grid;gap:8px}
</style>
