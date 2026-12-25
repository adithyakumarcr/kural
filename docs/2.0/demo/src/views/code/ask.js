// Ctrl K: one box at the lines, to change them or to ask about them. This file is what it can do; AskBox.vue draws it, Editor.vue gives it a place between two lines. Owner: code-edit
import { reactive, ref } from "vue";
import { S, access, chat } from "../../core/store.js";
import * as A from "../../core/actions.js";
import { takeBack } from "../../core/diff.js";
import { apply } from "./words.js"; import { answer } from "./answers.js"; import { shape } from "./tasks.js"; import { secret } from "./util.js";
export const used = ref(0);                              // after five uses the keys are not written there any more
const NOT = "This demo has no AI behind it. Nothing was changed.", AWAY = "Claude can’t be reached. Your words are still here.";

/** e: {ed(), path(), text(), open(), shut(), fit(), tint(from, to), focus()} from Editor.vue */
export function useAsk(e) {
  const box = reactive({ on: false, s: "idle", w: "", err: "", again: null, say: "", ans: null, from: 1, to: 1, sel: "", path: "", no: "" }); let run = 0, back = null, was = "", now = "";
  // Nothing selected: on `def` or `class` the whole function, else this line. An empty line: new code goes there
  function open(range, words = "") {
    const path = e.path(); if (!path) return; close(false); const t = e.text(), c = S.caret; let { from, to } = range || c, sel = range ? "" : c.sel;
    if (!range && !c.sel && !range) { const l = t.split(/\r?\n/)[from - 1] || "", s = l.trim() && shape(path, t, from, from); if (s && !s.in && s.i === from) { const L = t.split(/\r?\n/), w = l.match(/^\s*/)[0].length; let z = from; for (let i = from; i < L.length; i++) { if (!L[i].trim()) continue; const v = L[i].match(/^\s*/)[0].length; if (v < w || (v === w && !/^\s*[)\]}]/.test(L[i]))) break; z = i + 1; if (v === w) break; } to = z; } }
    Object.assign(box, { on: true, s: "idle", w: words, err: "", again: null, say: "", ans: null, from, to, sel, path, no: secret(path) ? "secret" : access(path) === "context" ? "read" : "" }); back = null; e.open(); e.tint(from, to);
  }
  function close(focus = true) { run++; if (!box.on) return; if (box.s === "result") settle(); box.on = false; e.shut(focus); }
  // He goes on without a word about the result: the change stays, like every other change of Kural, with its colours
  const settle = () => { box.s = "idle"; back = null; };
  const lines = (t = e.text()) => t.split(/\r?\n/).slice(box.from - 1, box.to).join("\n");
  async function work(kind) { const n = ++run; was = lines(); Object.assign(box, { s: "work", err: "", again: null, ans: null, kind }); e.fit(); used.value++; await A.sleep(kind === "ask" ? 700 : 1000); return n === run && box.on; }
  const wrong = (text, again) => { Object.assign(box, { s: "idle", err: text, again }); e.fit(); };
  async function change(w = box.w) {
    if (box.no === "read") return ask(w); if (!w.trim()) return box.ans?.do ? change(box.ans.do) : undefined; if (box.s === "work" || box.no) return; if (box.s === "result") undo(true); box.w = w; if (A.blocked()) return wrong(AWAY, () => change(w));
    if (!(await work("change"))) return; if (lines() !== was) return wrong("These lines changed. Nothing was overwritten.", () => change(w));
    if (A.blocked()) return wrong(AWAY, () => change(w)); const t = e.text(), r = apply(w, { path: box.path, text: t, from: box.from, to: Math.min(box.to, t.split("\n").length), sel: box.sel }); if (!r) return wrong(NOT); if (r.err) return wrong(r.err); put(r);
  }
  function put(r) { const t = e.text(); now = r.text; back = A.snapshot([box.path]); back.text = t; back.had = !!S.pending[box.path]; A.change(box.path, r.text, { id: "inline", project: S.projectId }); Object.assign(box, { s: "result", say: r.say, err: "" }); e.tint(0, 0); e.fit(); }
  async function ask(w = box.w) {
    if (box.s === "work" || box.s === "result" || box.no === "secret") return; box.w = w; if (A.blocked()) return wrong(AWAY, () => ask(w)); if (!(await work("ask"))) return; if (A.blocked()) return wrong(AWAY, () => ask(w));
    const r = answer(w, { path: box.path, text: e.text(), from: box.from, to: box.to }); Object.assign(box, { s: "idle", ans: { ...r, do: box.no ? "" : r.do }, w: r.none ? w : "" }); e.fit();
  }
  function stop() { run++; box.s = "idle"; e.fit(); }
  function keep() { if (box.s !== "result") return; const p = box.path, q = S.pending[p]; if (q && back?.had) { q.before = takeBack(back.text, now, q.before).text; if (q.before === q.after) A.keep(p); } else A.keep(p); back = null; box.s = "idle"; close(); }
  function undo(stay) { if (box.s !== "result") return; const p = box.path; if (e.text() === now) back?.(); else A.undo(p, "rest"); back = null; box.s = "idle"; if (!stay) close(); }
  /** Ctrl Z in the code took the change back: the box goes, too */
  function gone() { if (box.s !== "result" || !back || e.text() !== back.text) return false; const b = back; back = null; b(); box.s = "idle"; close(); return true; }
  /** The change was taken back or kept somewhere else (the bar, a key, the chat): nothing is left to decide here */
  function check() { if (box.s !== "result" || !back) return; const t = e.text(); if (S.pending[box.path] && takeBack(now, t, back.text).text !== t) return; back = null; box.s = "idle"; close(); }
  function again() { undo(true); box.say = ""; e.tint(box.from, box.to); e.fit(); }
  // The words and the lines go into the chat box
  function toChat() { const w = box.w.trim(), { path, from, to } = box, c = chat.value; if (box.s === "result") settle(); close(false); if (w && c) c.draft.text = [c.draft.text.trim(), w].filter(Boolean).join("\n"); secret(path) ? A.addPath(path) : A.addLines(path, from, to); }
  /** A problem in the code: the same box, with the change already there */
  async function fix(line, what, make) { open({ from: line, to: line }, ""); if (!box.on || box.no) return; box.w = "Fix: " + what.replace(/\.$/, ""); if (A.blocked()) return wrong(AWAY, () => fix(line, what, make)); if (!(await work("change"))) return; const r = make(); r ? put(r) : wrong(NOT); }
  return { box, open, close, change, ask, stop, keep, undo, gone, check, again, toChat, fix };
}
