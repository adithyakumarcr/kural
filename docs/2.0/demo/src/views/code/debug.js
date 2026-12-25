// The debugger. F5 stops at the first breakpoint, else on the first line of the test that fits the file in front (a plain program: its own first line), then he steps through it: into the module and back. core/pyrun.js runs the files as they are now, so lines, call stack and values are true.
// When it ends, Run and Debug goes away again; the Debug Console stays with its last line until he closes it. Stopped by him, the panel is as it was before. Breakpoints: S.code[pid].stops[path] = lines. Owner: code-side (the stepping: code-edit)
// F5 start or go on, F10 step over, F11 step into, Shift F11 step out, Shift F5 stop, Ctrl Shift F5 start again
import { reactive, watch } from "vue"; import { S, files, code, repoOf, base } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { pytest } from "../../core/shell.js"; import { python, varsOf, PyError } from "../../core/pyrun.js"; import { broken, brokenIn } from "../../core/broken.js"; import { langOf, layout, front, inSecond, second, saveAll } from "./util.js";
// path and line: the yellow line. stack: [{fn, path, line}], the newest first. at: the frame he chose in it, vars and the Debug Console belong to that one
const NONE = () => ({ on: false, paused: false, name: "", path: "", line: 0, at: 0, vars: [], stack: [], out: [], was: "", tab: "", term: false, file: "" });
export const D = reactive(NONE()); let me = 0, py = null, run = null, printed = 0; const say = (s, c = "") => D.out.push({ s, c });
watch(() => [S.epoch, S.projectId], () => { me++; py = run = null; Object.assign(D, NONE()); });
export const spot = { set: null, split: null };          // F9: the editor with the cursor sets the breakpoint
const TEST = /(^|\/)test_[^/]+\.py$/, rel = (p) => p.split("/").slice(1).join("/"), stem = (p) => p.split("/").pop().replace(/\.py$/, ""), frames = () => [...py.stack].reverse(), textOf = (p) => files.value[p].text;
const testsIn = (r) => Object.keys(files.value).filter((x) => repoOf(x) === r && TEST.test(x) && /^\s*(async )?def test_/m.test(textOf(x))), points = (r) => Object.entries(code.value.stops || {}).filter(([p, l]) => l.length && files.value[p] && repoOf(p) === r).map(([p]) => p);
// a plain program: it does something by itself, and no other file uses it
const plain = (p) => /__name__\s*==/.test(textOf(p)) || (/^(?!def |class |import |from |@|#|"""|'''|[\w.]+\s*(:[^=]+)?=|\s|\)|\]|\})\S/m.test(textOf(p)) && !Object.keys(files.value).some((x) => x !== p && /\.py$/.test(x) && new RegExp(`^\\s*(from|import)\\b.*\\b${stem(p)}\\b`, "m").test(textOf(x))));
/** What F5 runs: {script} = this file, or {list} = test files, the one that fits best first, {all} = go through all of them to find a breakpoint */
function choose(f) {
  if (TEST.test(f)) return { list: [f] }; const l = testsIn(repoOf(f)); if (!l.length || plain(f)) return { script: f }; const open = code.value.open.filter((p) => l.includes(p)), score = (x) => (points(repoOf(f)).includes(x) ? 8 : 0) + (stem(x) === "test_" + stem(f) ? 4 : 0) + (open.includes(x) ? 2 : 0) + (new RegExp(`\\b${stem(f)}\\b`).test(textOf(x)) ? 1 : 0);
  l.sort((a, b) => score(b) - score(a)); return points(repoOf(f)).length ? { list: l, all: true } : { list: l.slice(0, 1) };
}
function* runAll(list, from) { const out = []; for (const t of list) out.push(...(yield* py.tests(t, from))); return out; }
function show() { const l = frames(); D.stack = l.map((f) => ({ fn: f.name, path: f.file, line: f.line })); D.path = l[0].file; D.line = l[0].line; D.paused = true; pick(0); }
/** He looks at another function of the call stack */
export function pick(i) { const f = py && frames()[i]; if (!f) return; D.at = i; D.vars = varsOf(f); second.value = false; A.openFile(f.file, f.line); }
const prints = () => { for (; printed < py.said.length; printed++) say(py.said[printed]); };
const halt = () => { const f = py?.stack.at(-1); return !!f && (code.value.stops?.[f.file] || []).includes(f.line); };
// to the next breakpoint, else to the end
function toStop() { while (next()) if (halt()) return true; return false; }
// one more line. false = there is none, the tests are through
function next() { const r = run.next(); prints(); if (!r.done) return true; run = { res: r.value }; return false; }
export async function startDebug() {
  const c = code.value; if (D.on) return go(); const f = front.value, l = langOf(f)[0], n = ++me, own = S.projects.find((p) => p.id === S.projectId)?.own; if (!files.value[f] || !(l === "python" || (/^(javascript|typescript)$/.test(l) && !own))) { view(); return; }
  Object.assign(D, NONE(), { on: true, file: f, was: c.side === "run" ? "files" : c.side, tab: c.tab, term: S.termOpen, name: l === "python" ? "Python Debugger: Current File" : "Launch Program" }); view(); S.termOpen = true; c.tab = "debug"; saveAll(); const w = l === "python" ? choose(f) : null; say(!w ? `node ${rel(f)}` : w.script ? `python ${rel(f)}` : w.all ? "pytest" : `pytest --trace ${rel(w.list[0])}`, "dim");
  await A.sleep(500); if (n !== me) return; if (!w) { if (/server\.js$/.test(f)) return say("cell-api on 8080"); await A.sleep(500); if (n === me) end(0); return; }
  const bad = w.script ? broken(f, textOf(f)) && { path: f, ...broken(f, textOf(f)) } : brokenIn(repoOf(f), files.value, /\.pyi?$/); if (bad) { say(`SyntaxError: ${rel(bad.path)}, line ${bad.line}: ${bad.why}`, "err"); return end(1, `Line ${bad.line} of ${base(bad.path)} is broken`); }
  try { py = python(Object.fromEntries(Object.entries(files.value).map(([p, x]) => [p, { text: x.text }])), repoOf(f)); printed = 0; const stops = points(repoOf(f)).length > 0; run = w.script ? py.script(f) : runAll(w.list, w.list[0] === f && !stops && S.caret.path === f ? S.caret.line : 0); if (stops ? toStop() : next()) show(); else { if (stops) say("No breakpoint was reached.", "dim"); results(n); } } catch (e) { cant(e, n); }
}
// The program ended with an error, or it uses something that the small Python does not know. Then no false steps: the tests run to the end, and of a program it says so
function cant(e, n) {
  D.paused = false; D.line = 0; prints(); if (e instanceof PyError) { if (e.endless) { say(e.message + ".", "err"); return end(1, e.message); } if (e.trace) { say("Traceback (most recent call last):", "err"); for (const t of e.trace) say(`  File "${rel(t.file)}", line ${t.line}, in ${t.name}`, "err"); } say(`${e.type}${e.message ? ": " + e.message : ""}`, "err"); return end(1, `${e.type} in ${base(e.trace?.at(-1)?.file || D.file)}`); }
  console.info("debugger:", e.message); py = run = null; if (repoOf(D.file) !== "weld-module" || plain(D.file)) { say("Programs don’t run in this page. Kural itself runs them on your computer.", "dim"); return end(-1); } say("The rest runs without stops.", "dim"); results(n);
}
function view() { S.debugViews = true; code.value.side = "run"; layout.side(true); }
/** Continue: the tests run to the end */
export async function go() { if (!D.on || !D.paused) return; const n = ++me; D.paused = false; D.vars = []; D.line = 0; S.mark = null; await A.sleep(400); if (n !== me) return; if (run?.next) try { if (toStop()) return show(); } catch (e) { return cant(e, n); } results(n); }
function results(n) {
  D.paused = false; D.line = 0; if (n !== me) return; if (run?.res === undefined && py) return end(0); const p = run ? null : pytest(), l = run?.res || [], err = l.filter((x) => !x.ok); let bad = err.length, all = l.length;
  for (const x of err) say(`FAILED ${x.name}: ${x.type === "Endless" ? x.text + "." : x.type + (x.text ? ": " + x.text : "")}`, "err"); if (p) { for (const b of p.bad) say(`FAILED ${b.t}: ${b.why}`, "err"); bad = p.bad.length; all = p.total; }
  say(bad ? `${bad} failed, ${all - bad} passed` : `${all} passed`, bad ? "err" : "hi"); end(bad ? 1 : 0, bad ? `${bad} of ${all} ${all === 1 ? "test" : "tests"} ${bad === 1 ? "fails" : "fail"}` : `${all} ${all === 1 ? "test" : "tests"} passed`);
}
export function step(how) {
  if (!D.paused || !run?.next) return; const n = me, deep = py.stack.length;
  try { let k = 0; do { if (!next()) { D.vars = []; S.mark = null; return void results(n); } } while (++k < 60000 && !(how !== "into" && halt()) && (how === "over" ? py.stack.length > deep : how === "out" ? py.stack.length >= deep && deep > 1 : false)); show(); } catch (e) { cant(e, n); }
}
export function stop() { if (!D.on) return; me++; end(null); }
export async function again() { const f = D.file || code.value.active; me++; const { was, tab, term } = D; D.on = false; code.value.active = f; await startDebug(); Object.assign(D, { was, tab, term }); }
function end(exit, words) {   // the session is over: everything that only belongs to it goes away
  const c = code.value, { was, tab, term, path } = D; if (exit !== null && exit >= 0) say(`The program ended with exit code ${exit}.`, exit ? "err" : "dim"); if (words && !S.termOpen) A.toast(words + "."); py = run = null; Object.assign(D, { on: false, paused: false, vars: [], stack: [], line: 0 }); if (path && S.mark?.path === path) S.mark = null; S.debugViews = false; if (c.side === "run") c.side = was && was !== "run" ? was : "files"; if (exit !== null) return; if (/debug|out/.test(c.tab)) c.tab = /debug|out/.test(tab) || !tab ? "term" : tab; if (!term) S.termOpen = false;
}
export function evaluate(t) {
  say(t); if (!D.on) return say("Please start a debug session to evaluate expressions", "err"); if (!D.paused || !py) return say("The program runs. Stop it first.", "err"); const f = frames()[D.at];
  try { const v = py.evaluate(t, f); prints(); if (v !== undefined && v !== null) say(py.repr(v), "hi"); D.vars = varsOf(f); } catch (e) { say(e instanceof PyError ? `${e.type}: ${e.message}` : `This does not work here: ${t}`, "err"); }
}
addEventListener("keydown", (e) => { if (S.page !== "code" || S.dialog || S.stage !== "app" || !/^F(5|9|10|11)$/.test(e.key) || e.altKey) return; const k = e.key, sh = e.shiftKey, m = e.ctrlKey || e.metaKey; if (k === "F9" && !m && !sh) { e.preventDefault(); e.stopImmediatePropagation(); return void ((inSecond.value && spot.split) || spot.set)?.(); } if (k === "F9" || (k !== "F5" && !D.on)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && k === "F5") return; if (k === "F5") m && sh ? again() : sh ? stop() : startDebug(); else step(k === "F11" ? (sh ? "out" : "into") : "over"); }, true);
