<script setup>
// The editor is Monaco: the same editor that is inside VS Code. The text lives in the store; Monaco only shows and edits it. Owner: code-edit
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick, toRaw } from "vue";
import { S, files, code, access, base, mod } from "../core/store.js";
import * as A from "../core/actions.js";
import { Ic } from "../parts/index.js";
import { monaco, theme, modelOf, applyText, sweep, lang, ghost, mem, options, sizes } from "./code/monaco.js";
import { places, keepPlace, undoPlace, parts, pair } from "./code/places.js"; import { useAsk } from "./code/ask.js"; import AskBox from "./code/AskBox.vue"; import { fixer } from "./code/goto.js"; import { fixed } from "./code/fixes.js";
import { problems, openTab, EXTS, first, secret, inSecond, many, place, jumped } from "./code/util.js"; import "./code/hints.js"; import { takeBack } from "../core/diff.js"; import { D, spot } from "./code/debug.js"; import { dotsOf } from "./code/dots.js";
const props = defineProps({ dock: Object }), emit = defineEmits(["menu"]), c = code.value, wrap = ref(null), host = ref(null), dhost = ref(null), zz = ref(1);
let ed, dif, before, after, cur = "", quiet = false, marks, git, pend, found, stops, dots, trace = [], zones = [], boxZone, last = null, theme_ = {}, colorId = 0, gt, st, sv, gone;
const node = (cl) => { const d = document.createElement("div"); d.className = cl; return d; }, boxNode = node("k-over"), hintNode = node("k-over k-hint"), selNode = node("k-over k-sel");
const isDiff = computed(() => !!c.diff && c.diff === c.active && !!files.value[c.active]), waiting = computed(() => S.pending[c.active]), others = computed(() => Object.keys(S.pending).filter((p) => p !== c.active && files.value[p]));
const list = ref([]), at = ref(0), over = ref(0), line = ref(0), tick = ref(0), hint = ref(false), picked = ref(false), ready = ref(false);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches, R = (a, b = a) => new monaco.Range(a, 1, b, 1), size = () => { const { fontSize, lineHeight, fontFamily } = options(zz.value); return { fontSize, lineHeight, fontFamily }; };

// ---------- which file
const text = computed(() => files.value[c.active]?.text), ro_ = computed(() => access(c.active || "") === "context");
function look() { if (cur && ed?.getModel() && last) last.view = ed.saveViewState(); }
function show() {
  look(); trace = []; ask.close(false); cur = files.value[c.active] ? c.active : ""; zones = []; last = null; picked.value = false; over.value = 0;
  if (went.value !== cur) went.value = ""; if (!cur) { ed.setModel(null); Object.assign(S.caret, { path: "", sel: "", from: 1, to: 1 }); list.value = []; return; }
  const e = modelOf(cur); last = e; quiet = true; applyText(e.m, files.value[cur].text); quiet = false; if (ed.getModel() !== e.m) ed.setModel(e.m); if (e.view) ed.restoreViewState(e.view); ed.updateOptions({ readOnly: ro_.value, readOnlyMessage: { value: "Cannot edit in read-only editor. This folder is context only." } }); at.value = 0; caret(); paint(); showDiff(); applyMark();
}
function sync() { if (!cur || c.active !== cur || text.value === undefined) return; quiet = true; if (applyText(ed.getModel(), text.value) && !box.on) clearMarks(); quiet = false; const p = S.pending[cur]; if (p && !p.isNew && p.before === text.value) A.keep(cur); }
function typed() { hint.value = false; picked.value = false; if (cur) dots.follow(); if (quiet || !files.value[cur]) return; const t = ed.getModel().getValue(), was = files.value[cur].text; if (was === t) return; A.setText(cur, t); along(was, t); if (box.on && box.s === "result" && ask.gone()) return; if (went.value === cur && !others.value.length) went.value = ""; if (!c.dirty[cur]) c.dirty[cur] = { was }; if (c.dirty[cur].was === t) delete c.dirty[cur]; if (c.temp === cur) c.temp = ""; if (S.rev?.ask) delete S.rev.ask[cur]; clearMarks(); if (S.prefs?.editor?.["files.autoSave"] === "afterDelay") { clearTimeout(sv); const p = cur; sv = setTimeout(() => delete c.dirty[p], 1000); } }
// Ctrl Z after a rename in many files: when this file is back, the others go back, too. Ctrl Y the same way
function along(was, t) {
  const m = many.l.findLast((x) => (x.after[cur] === was && x.before[cur] === t) || (x.before[cur] === was && x.after[cur] === t)); if (!m) return; const [a, b] = m.after[cur] === was ? [m.after, m.before] : [m.before, m.after], left = [];
  for (const p in a) if (p !== cur && files.value[p] && files.value[p].text !== b[p]) { const r = takeBack(a[p], files.value[p].text, b[p]); if (r.clash.length) left.push(p); A.setText(p, r.text); if (c.dirty[p]?.was === r.text) delete c.dirty[p]; else if (c.open.includes(p) || c.split === p) c.dirty[p] ||= { was: a[p] }; }
  if (left.length) A.toast(`You changed the same line in ${left.map(base).join(" and ")}. The other name stays there.`);
}
function caret(e = ed) { const s = e.getSelection(), m = e.getModel(); if (!s || !m || !cur) return; const to = s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber; line.value = s.positionLineNumber; Object.assign(S.caret, { path: cur, line: s.positionLineNumber, col: s.positionColumn, from: s.startLineNumber, to, sel: m.getValueInRange(s) }); if (e === ed) place(cur, s.positionLineNumber, s.positionColumn); }

// ---------- two buttons at a selection of at least one full line
const full = (s, m) => { if (!s || s.isEmpty()) return false; for (let l = s.startLineNumber; l <= s.endLineNumber; l++) { const a = m.getLineFirstNonWhitespaceColumn(l); if (a && (l > s.startLineNumber || s.startColumn <= a) && (l < s.endLineNumber || s.endColumn > m.getLineLastNonWhitespaceColumn(l) - 1)) return true; } return false; };
function choice() { clearTimeout(st); if (!ed || !cur || box.on || !full(ed.getSelection(), ed.getModel())) { picked.value = false; return; } st = setTimeout(() => { if (!ed || held || box.on || !full(ed.getSelection(), ed.getModel())) return; picked.value = true; nextTick(putChoice); }, 220); }
let held = false; function putChoice() {   // behind the text of the first marked line, where it hides nothing. Only when there is no room: above the lines
  if (!picked.value || !ed) return; const s = ed.getSelection(), l = ed.getLayoutInfo(), m = ed.getModel(), n = s.startLineNumber, w = selNode.firstElementChild?.getBoundingClientRect().width || 260 * zz.value, lh = size().lineHeight, y = ed.getTopForLineNumber(n) - ed.getScrollTop(), x = l.contentLeft + ed.getOffsetForColumn(n, m.getLineMaxColumn(n)) - ed.getScrollLeft() + 20 * zz.value, free = l.width - l.verticalScrollbarWidth - 8;
  const low = ed.getBottomForLineNumber(s.endColumn === 1 ? Math.max(n, s.endLineNumber - 1) : s.endLineNumber) - ed.getScrollTop(), beside = x + w <= free && y >= 0, top = beside ? y : y - lh >= 0 ? y - lh : low; Object.assign(selNode.style, { top: Math.min(top, l.height - lh) + "px", left: (beside ? x : l.contentLeft) + "px", height: lh + "px", display: top > l.height || low < 0 ? "none" : "" });
}

// ---------- lines Kural points at, and the place where F12 or Go to Line went
function clearMarks() { trace = []; marks?.clear(); }
const tint = (from, to) => marks.set(!from ? [] : [{ range: R(from, to), options: { isWholeLine: true, className: "k-mark", marginClassName: "k-mark" } }]);
function applyMark() {
  const m = S.mark; if (!m || m.path !== cur || m.n === mem.seen) return; const read = m.read && trace.length && m.from > trace[trace.length - 1].line; mem.seen = m.n; if (c.diff === cur) c.diff = "";
  const L = ed.getModel().getLineCount(), from = Math.min(m.from, L), to = Math.min(Math.max(m.to || from, from), L); if (!read) trace = [];
  const d = trace.map((x) => ({ range: R(x.line), options: { isWholeLine: true, marginClassName: "k-was" } })), notes = (x) => { const e = ed.getModel().getLineMaxColumn(x.line); return { range: new monaco.Range(x.line, e, x.line, e), options: { showIfCollapsed: true, after: { content: "\u2003" + x.note, inlineClassName: "k-note" } } }; };
  for (const x of trace) if (x.note) d.push(notes(x)); const own = !!S.pending[cur];   // a change that waits keeps its green, only the bar on the left shows the place
  d.push({ range: R(from, to), options: { isWholeLine: true, className: own ? "" : "k-mark", marginClassName: own ? "k-bar" : "k-mark k-bar" } }); if (m.note) d.push(notes({ line: from, note: m.note }));
  marks.set(d); if (m.read) trace.push({ line: from, note: m.note });
  if (!m.read) { jumped(); ed.setPosition({ lineNumber: from, column: Math.max(1, m.col || ed.getModel().getLineFirstNonWhitespaceColumn(from)) }); if (m.col && m.end) ed.setSelection(new monaco.Range(from, m.col, from, m.end)); ed.revealLinesInCenterIfOutsideViewport(from, to, still() ? 1 : 0); if (!m.quiet) nextTick(() => S.page === "code" && !S.dialog && !S.line.pop && ed?.focus()); } else ed.revealLinesInCenterIfOutsideViewport(from, to, still() ? 1 : 0);
}

// ---------- what changed: the bar beside the line numbers (against Git) and Kural's lines (against the text before Kural)
function paintGit() {
  const f = files.value[cur]; if (!f || !ed.getModel()) return; const L = ed.getModel().getLineCount();
  git.set(f.text === f.base || L > 20000 ? [] : parts(f.base, f.text).map((h) => { const n = Math.min(L, Math.max(1, h.b + (h.adds.length ? 1 : 0))), k = !h.adds.length ? "k-g del" : h.dels.length ? "k-g mod" : "k-g add"; return { range: R(n, h.adds.length ? Math.min(L, h.b + h.adds.length) : n), options: { isWholeLine: true, linesDecorationsClassName: k, linesDecorationsTooltip: "Changed since the last commit. Click to compare.", overviewRuler: { color: !h.adds.length ? theme_.removedText : h.dels.length ? theme_.keyword : theme_.addedText, position: 1 } } }; }));
}
function paintPending() {
  if (!files.value[cur]) return;   // he is in another project already, or the file is gone
  const p = S.pending[cur], m = ed.getModel(); ed.changeViewZones((a) => { zones.forEach((z) => a.removeZone(z)); zones = []; }); if (!p || !m) { pend.clear(); list.value = []; return; }
  const l = places(cur), L = m.getLineCount(), d = [], id = ++colorId, cw = ed.getOption(monaco.editor.EditorOption.fontInfo).typicalHalfwidthCharacterWidth; list.value = l; at.value = Math.min(at.value, Math.max(0, l.length - 1));
  if (!l.length && !p.isNew && !box.on) return A.keep(cur);   // nothing of Kural is left here
  ed.changeViewZones((a) => {
    for (const x of l) {
      const two = x.whole ? x.dels.map((s, i) => (x.words[i] === undefined ? null : pair(s, x.words[i]))) : [];
      for (const n of x.adds) if (n <= L) d.push({ range: R(n), options: { isWholeLine: true, className: "k-add", marginClassName: "k-add", overviewRuler: { color: theme_.addedText, position: 4 } } });
      two.forEach((w, i) => { const s = x.words[i]; if (w && s.length - w[1] > w[0]) d.push({ range: new monaco.Range(x.adds[i], w[0] + 1, x.adds[i], s.length - w[1] + 1), options: { inlineClassName: "k-addw" } }); });
      if (x.dels.length) {
        const z = node("k-rem"), mg = node("k-rem k-remno"); ed.applyFontInfo(z); ed.applyFontInfo(mg); const lh = size().lineHeight + "px";
        x.dels.forEach((s, i) => { const r = node("k-reml"); r.style.height = r.style.lineHeight = lh; const w = two[i]; if (w && s.length - w[1] > w[0]) { const u = node("k-remw"); u.style.left = w[0] * cw + "px"; u.style.width = (s.length - w[1] - w[0]) * cw + "px"; r.append(u); } const y = node("k-remt"); y.textContent = s || " "; r.append(y); z.append(r); const o = node("k-reml"); o.style.height = o.style.lineHeight = lh; o.style.width = ed.getLayoutInfo().lineNumbersLeft + ed.getLayoutInfo().lineNumbersWidth + "px"; mg.append(o);   /* a line that is gone has no number (as in Changes) */ });
        z.dataset.line = x.line; zones.push(a.addZone({ afterLineNumber: Math.min(L, x.top), heightInLines: x.dels.length, domNode: z, marginDomNode: mg, suppressMouseDown: true }));
        monaco.editor.colorize(x.dels.join("\n"), lang(cur), { tabSize: m.getOptions().tabSize }).then((html) => { if (id !== colorId) return; const doc = node(""); doc.innerHTML = html; const ls = doc.innerHTML.split(/<br\/?>/); [...z.querySelectorAll(".k-remt")].forEach((y, i) => { if (ls[i]) y.innerHTML = ls[i]; }); });
      }
    }
  });
  pend.set(d); near();
}
// a zone keeps the room between two lines, an overlay node with buttons lies on top of it
function zone(a, afterLineNumber, heightInPx, el, ordinal) { const z = { afterLineNumber, heightInPx, domNode: node(""), marginDomNode: node(""), ordinal, onDomNodeTop: (t) => { el.style.top = t + "px"; }, onComputedHeight: (h) => { el.style.height = h + "px"; } }; z.id = a.addZone(z); return z; }
function paintWarn() { const m = ed.getModel(); if (!m || !cur) return; monaco.editor.setModelMarkers(m, "kural", problems.value.filter((p) => p.path === cur).map((p) => { const n = Math.min(p.line, m.getLineCount()); return { severity: p.syntax ? 8 : 4, message: p.text, source: p.from || "", startLineNumber: n, endLineNumber: n, startColumn: Math.max(1, m.getLineFirstNonWhitespaceColumn(n)), endColumn: m.getLineMaxColumn(n) }; })); }
function paintFind() { const f = c.find, m = ed.getModel(); if (!m || c.side !== "find" || !f.q || f.q.length < 2) return found.clear(); try { found.set(m.findMatches(f.q, false, f.re, f.cs, f.ww ? "`~!@#$%^&*()-=+[{]}\\|;:'\",.<>/? " : null, false, 500).map((x) => ({ range: x.range, options: { className: "k-find", overviewRuler: { color: theme_.findMatch?.slice(0, 7), position: 2 } } }))); } catch { found.clear(); } }
// the debugger stands here: yellow as in VS Code, green for a function further down in the call stack
function paintStop() { const n = ed.getModel()?.getLineCount(), l = D.paused ? D.stack.map((f, i) => [f, i]).filter(([f, i]) => f.path === cur && f.line <= n && (!i || i === D.at)) : []; stops.set(l.map(([f, i]) => ({ range: R(f.line), options: { isWholeLine: true, zIndex: 9, className: i ? "k-call" : "k-stop", marginClassName: i ? "k-call" : "k-stop", overviewRuler: { color: i ? "#7abd7a" : "#ffcc00", position: 7 } } }))); }
function paint() { paintGit(); paintPending(); paintWarn(); paintFind(); paintStop(); dots.paint(); }

// ---------- keep and undo: one bar for the file, two small icons at the place under the pointer or the cursor
const own = (x) => { const l = line.value, o = over.value, a = x.adds.length ? x.adds[0] : x.line, z = x.adds.length ? x.adds.at(-1) : x.line; return (o >= a && o <= z) || (o < 0 && -o === x.line) || (!o && l >= a && l <= z && focused.value); }, focused = ref(false);
const topOf = (x) => { tick.value; if (!ed || !cur) return -99; const n = ed.getModel()?.getLineCount() || 1, y = (x.adds.length ? ed.getTopForLineNumber(Math.min(x.adds[0], n)) : ed.getBottomForLineNumber(Math.max(1, Math.min(x.top, n)))) - ed.getScrollTop(); return y < 0 || y > ed.getLayoutInfo().height - 24 ? -99 : y; };
function near() { const i = list.value.findIndex((x) => line.value >= x.line && line.value <= (x.adds.at(-1) || x.line)); if (i >= 0) at.value = i; }
function hop(d, move = true) { const l = list.value; if (!l.length) return; at.value = (at.value + d + l.length) % l.length; const x = l[at.value]; ed.revealLinesInCenterIfOutsideViewport(Math.max(1, x.line - 1), x.adds.at(-1) || x.line, still() ? 1 : 0); if (move) { ed.setPosition({ lineNumber: Math.min(x.line, ed.getModel().getLineCount()), column: 1 }); ed.focus(); } }
const back = () => (isDiff.value ? dif?.getModifiedEditor() : ed)?.focus(); // he decided about this file: the bar stays as "Next file" until he leaves it
const went = ref(""), decide = () => { if (!S.pending[cur]) went.value = cur; back(); }; function keepAll() { A.keep(cur); decide(); } function undoAll(how) { A.undo(cur, how); decide(); }
const one = (f, x) => { f(cur, x); nextTick(() => { over.value = 0; ed?.focus(); if (S.pending[cur] && !list.value.some((y) => topOf(y) > -99)) hop(0, false); }); };
function nextFile() { const l = Object.keys(files.value), i = l.indexOf(cur), p = others.value.find((x) => l.indexOf(x) > i) || others.value[0]; if (p) { openTab(p, true); nextTick(() => nextTick(() => { at.value = 0; hop(0); })); } }
const question = computed(() => S.rev?.ask?.[c.active]), said = computed(() => { const q = question.value, l = q?.lines || []; return !q ? "" : q.isNew && !l.length ? "You typed in this new file too." : `You changed ${l.length > 1 ? `lines ${l.slice(0, -1).slice(0, 3).join(", ")} and ${l.at(-1)}` : `line ${l[0] || ""}`} after Kural.`; });

// ---------- Ctrl K. What it does is in ask.js
const ask = useAsk({ path: () => (cur && !isDiff.value ? cur : ""), text: () => files.value[cur]?.text || "", tint, focus: () => ed?.focus(), fit: () => nextTick(fit),
  open() { picked.value = false; clearMarks(); hint.value = false; ed.changeViewZones((a) => { boxZone = zone(a, Math.max(0, box.from - 1), 92 * zz.value, boxNode, 1); }); nextTick(() => { fit(); ed?.revealLinesInCenterIfOutsideViewport(Math.max(1, box.from - 1), Math.min(box.to, box.from + 12), 0); }); },
  shut(focus) { ed?.changeViewZones((a) => boxZone && a.removeZone(boxZone.id)); boxZone = null; clearMarks(); if (S.pending[cur]) paintPending(); if (focus) ed?.focus(); } }), box = ask.box;
function fit() { const b = boxNode.firstElementChild; if (!boxZone || !b) return; const h = b.getBoundingClientRect().height + 12 * zz.value; if (Math.abs(h - boxZone.heightInPx) < 1) return; boxZone.heightInPx = h; ed.changeViewZones((a) => a.layoutZone(boxZone.id)); }
const openAsk = () => { if (!isDiff.value) { caret(); ask.open(); } }, toChat = () => { picked.value = false; secret(cur) ? A.addPath(cur) : A.addLines(cur, S.caret.from, S.caret.to); };
// Ctrl K is also the first key of VS Code's two-key shortcuts. While the box is empty, the second key does what it always did
const TWO = { c: "editor.action.addCommentLine", u: "editor.action.removeCommentLine", 0: "editor.foldAll", j: "editor.unfoldAll", f: "editor.action.formatSelection", x: "editor.action.trimTrailingWhitespace", i: "editor.action.showHover", d: "editor.action.moveSelectionToNextFindMatch", "/": "editor.foldAllBlockComments", 8: "editor.foldAllMarkerRegions", "[": "editor.foldRecursively", "]": "editor.unfoldRecursively" };
function second(k) { const id = TWO[k] || (/^[1-7]$/.test(k) && "editor.foldLevel" + k), go = { s: () => (S.dialog = { name: "keys" }), t: () => A.settingsPage("Look") }[k]; if (!id && !go) return false; ask.close(); go ? go() : nextTick(() => run(id)); return true; }

// ---------- compare with Git
function drop() { dif?.setModel(null); const b = [before, after]; before = after = null; setTimeout(() => b.forEach((x) => x?.dispose()), 1500); }   // a compare may still run on it
function showDiff() {
  if (!isDiff.value || cur !== c.active) { drop(); return; } if (!dif) { dif = monaco.editor.createDiffEditor(dhost.value, { ...options(zz.value), originalEditable: false, renderSideBySide: true, useInlineViewWhenSpaceIsLimited: true, renderSideBySideInlineBreakpoint: 820, hideUnchangedRegions: { enabled: true, contextLineCount: 4, minimumLineCount: 4 }, renderOverviewRuler: true, diffAlgorithm: "advanced", renderMarginRevertIcon: true, stickyScroll: { enabled: false } }); dif.getModifiedEditor().onDidChangeCursorSelection(() => caret(dif.getModifiedEditor())); }
  const f = files.value[cur]; if (!f) return; // c.versus: two other texts to compare, a commit or what is staged (openDiff in util.js, code-side)
  const v = c.versus?.p === cur ? c.versus : null, left = v ? v.a ?? "" : f.base, right = v?.b === undefined ? undefined : v.b ?? "", m = right === undefined ? modelOf(cur).m : null; if (before?.getValue() === left && (m ? dif.getModel()?.modified === m : after?.getValue() === right)) return; drop(); before = monaco.editor.createModel(left, lang(cur)); if (!m) after = monaco.editor.createModel(right, lang(cur)); dif.setModel({ original: before, modified: m || after }); dif.updateOptions({ readOnly: ro_.value || !m });
  const s = dif.onDidUpdateDiff(() => { s.dispose(); const l = dif?.getLineChanges()?.[0]; if (l) dif.revealLineInCenter(Math.max(1, l.modifiedStartLineNumber)); });
}

// ---------- look
function restyle() { theme_ = theme(); ed?.updateOptions(size()); dif?.updateOptions(size()); if (ed && cur) { paintGit(); paintPending(); } }
function fonts() { document.fonts?.load(`13px "${S.look.code}"`).catch(() => {}).then(() => document.fonts?.ready).then(() => { if (!ed) return; monaco.editor.remeasureFonts(); if (cur) paintPending(); }); }
function measure() { if (!wrap.value) return; const z = parseFloat(getComputedStyle(wrap.value).getPropertyValue("--zz")) || 1; if (Math.abs(z - zz.value) > 0.001) { zz.value = z; ed?.updateOptions(size()); dif?.updateOptions(size()); if (ed && cur) nextTick(paintPending); } const l = ed?.getLayoutInfo(); if (l) { boxNode.style.left = l.contentLeft + "px"; boxNode.style.width = l.width - l.contentLeft - l.verticalScrollbarWidth + "px"; } tick.value++; putChoice(); nextTick(fit); }
const media = matchMedia("(prefers-color-scheme: light)"), up = () => { if (held) { held = false; choice(); } };
onMounted(() => {
  first.editor = keepKeys; spot.set = () => dots.toggle(); sweep(); measure(); theme_ = theme(); ed = monaco.editor.create(host.value, { ...options(zz.value), model: null }); ready.value = true; measure(); marks = ed.createDecorationsCollection(); git = ed.createDecorationsCollection(); pend = ed.createDecorationsCollection(); found = ed.createDecorationsCollection(); stops = ed.createDecorationsCollection(); dots = dotsOf(ed, () => cur, () => host.value, () => zz.value);
  for (const [i, n] of [["box", boxNode], ["hint", hintNode], ["sel", selNode]]) ed.addOverlayWidget({ getId: () => "kural." + i, getDomNode: () => n, getPosition: () => null });
  ed.onDidChangeModelContent(typed); ed.onDidChangeCursorSelection(() => { hint.value = false; ghost.on = false; caret(); near(); choice(); }); ed.onDidScrollChange(() => { tick.value++; putChoice(); }); ed.onDidLayoutChange(measure);
  ed.onMouseDown((e) => { held = true; const n = dots.edge(e); if (n) { e.event.preventDefault(); return dots.toggle(n); } const cl = e.target.element?.classList; if (cl?.contains("k-g")) { c.diff = cur; return; } if (!box.on && e.target.type === 6) clearMarks(); }); addEventListener("pointerup", up, true);
  ed.onMouseMove((e) => { const z = e.target.element?.closest?.(".k-rem"); over.value = z ? -(+z.dataset.line || 0) : e.target.position?.lineNumber || 0; dots.hover(e); });
  ed.onContextMenu((e) => { const s = ed.getSelection(), p = e.target.position; if (p && (!s || s.isEmpty() || !s.containsPosition(p))) ed.setPosition(p); caret(); emit("menu", e.event.browserEvent); });
  show(); fonts(); media.addEventListener("change", restyle); ed.addCommand(monaco.KeyCode.F1, () => A.quick(">")); ed.onDidFocusEditorText(() => { focused.value = true; caret(); }); ed.onDidBlurEditorText(() => { focused.value = false; hint.value = false; if (/^on(Focus|Window)Change$/.test(S.prefs?.editor?.["files.autoSave"])) delete c.dirty[cur]; }); fixer.run = fix;
});
onBeforeUnmount(() => { first.editor = null; fixer.run = null; spot.set = null; look(); ask.close(false); removeEventListener("pointerup", up, true); media.removeEventListener("change", restyle); clearTimeout(gt); clearTimeout(st); clearInterval(gone); drop(); dif?.dispose(); ed?.dispose(); ed = dif = null; });
watch(() => [c.active, toRaw(files.value[c.active])], show, { flush: "post" }); watch(() => box.s === "result" && [text.value, S.pending[cur]], (v) => v && ask.check(), { flush: "post" }); watch(text, () => { if (!ed) return; sync(); if (!cur) return; paintPending(); paintWarn(); clearTimeout(gt); gt = setTimeout(() => ed && (paintGit(), paintFind()), 60); }, { flush: "post" });
watch(() => [files.value[c.active]?.base, S.pending[c.active], S.pending[c.active]?.before, S.pending[c.active]?.after], (_, was) => { if (!ed || !cur || cur !== c.active) return; paintGit(); paintPending(); showDiff(); if (S.pending[cur] && !was[1] && !box.on && !ed.hasTextFocus()) hop(0, false); }, { flush: "post" });
watch(() => [S.mark?.n, S.mark], () => { if (!ed) return; S.mark ? applyMark() : box.on || clearMarks(); }, { flush: "post" }); watch(() => c.versus, () => ed && isDiff.value && showDiff(), { flush: "post" }); watch(isDiff, () => { if (!ed) return; ask.close(false); showDiff(); if (!isDiff.value) nextTick(() => ed?.focus()); }, { flush: "post" });
watch(() => [S.look.mode, S.look.accent, S.look.hue], () => nextTick(restyle), { flush: "post" }); watch(() => [S.look.size, S.look.code, JSON.stringify(S.prefs?.editor || {})], () => nextTick(() => { measure(); ed?.updateOptions(options(zz.value)); ed?.updateOptions({ readOnly: ro_.value }); dif?.updateOptions(size()); fonts(); }), { flush: "post" });
watch(ro_, (v) => { ed?.updateOptions({ readOnly: v }); dif?.updateOptions({ readOnly: v }); }); watch(() => JSON.stringify(c.stops[c.active] || 0), () => ed && cur && dots.paint(), { flush: "post" }); watch(problems, () => ed && paintWarn()); watch(() => [D.paused, D.at, D.path, D.line, D.stack], () => ed && cur && paintStop(), { flush: "post" }); watch(() => [c.side, c.find.q, c.find.cs, c.find.ww, c.find.re], () => ed && paintFind()); watch(() => [EXTS.map((e) => e.on), c.langs[c.active]], () => files.value[cur] && modelOf(cur), { deep: true });
watch(() => ghost.on, (v) => { if (!v || !ed || !cur || ghost.taken >= 3) return; const p = ed.getPosition(); hintNode.style.top = ed.getTopForLineNumber(p.lineNumber) - ed.getScrollTop() + "px"; hintNode.style.height = size().lineHeight + "px"; hint.value = true; clearInterval(gone); gone = setInterval(() => { if (!hint.value || !host.value?.querySelector('[class*="ghost-text"]')) { hint.value = false; ghost.on = false; clearInterval(gone); } }, 250); });

// ---------- keys
function keys(e) {
  const m = e.ctrlKey || e.metaKey; if (e.key === "Escape") { hint.value = false; picked.value = false; if (S.rev?.ask) delete S.rev.ask[cur]; if (!box.on && marks && !isDiff.value) clearMarks(); return; } if (!m || e.altKey) return; const k = (e.key || "").toLowerCase(), hit = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.target.closest?.(".kbx")) return;
  if (k === "k" && !e.shiftKey) { hit(); openAsk(); }
}
function keepKeys(e) {   // Ctrl Enter and Ctrl Shift Backspace, see util.js. A question in the chat does not use them, so they work from everywhere but an input box
  const yes = e.key === "Enter" && !e.shiftKey, no = e.key === "Backspace" && e.shiftKey, inside = e.target instanceof Node && wrap.value?.contains(e.target); if ((!yes && !no) || !ed || !cur) return false;
  if (e.target.closest?.(".kbx") || (/INPUT|TEXTAREA/.test(e.target.tagName || "") && !inside) || inSecond.value) return false; if (waiting.value) { yes ? keepAll() : undoAll(); return true; } if (yes && went.value === cur) { if (others.value.length) nextFile(); return true; } if (inside && yes && !isDiff.value) { ed.trigger("kural", "editor.action.insertLineAfter", null); return true; } return false;
}
const run = (id) => { if (!ed) return; ed.focus(); ed.trigger("kural", id, null); };
// Format Document: a plain rule for every language, no formatter is needed: no spaces at the end, at most two empty lines, one line end at the end. JSON gets its two spaces
function format() { if (!cur || ro_.value) return; const m = ed.getModel(), t = m.getValue(); let r = t.replace(/[ \t]+(?=\r?$)/gm, "").replace(/(\r?\n){4,}/g, (x) => (x.includes("\r") ? "\r\n\r\n\r\n" : "\n\n\n")).replace(/\s*$/, m.getEOL()); if (/\.json$/.test(cur)) try { const j = JSON.stringify(JSON.parse(t), null, 2) + "\n"; if (!/[{[]\s*"[^\n]*:[^\n]*[}\]],?$/m.test(t)) r = j; } catch {} if (r !== t) { applyText(m, r); typed(); } ed.focus(); }
function eol(v) { const m = ed.getModel(); if (!m || ro_.value) return; m.pushEOL(v === "CRLF" ? 1 : 0); typed(); }
function fix(n) { const p = problems.value.find((x) => x.path === cur && x.line === n) || problems.value.find((x) => x.path === cur); if (p) ask.fix(Math.min(p.line, ed.getModel().getLineCount()), p.text, () => fixed(cur)); }
defineExpose({ focus: back, ask: openAsk, cursor: (l, col) => { ed.setPosition({ lineNumber: l, column: col }); ed.focus(); }, askAt: ({ words = "", go }) => { openAsk(); box.w = words; if (go === "ask") ask.ask(); }, toChat, run, fix, format, eol, first: () => { if (S.pending[cur]) { at.value = 0; hop(0); } else { const h = files.value[cur] && parts(files.value[cur].base, files.value[cur].text)[0]; if (h) { ed.setPosition({ lineNumber: h.b + 1, column: 1 }); ed.revealLineInCenterIfOutsideViewport(h.b + 1); } } }, select: (r) => { ed.setSelection(r); caret(); }, tab: (n) => { ed.getModel()?.updateOptions({ tabSize: n, indentSize: n }); }, paste: async () => { ed.focus(); try { const t = await navigator.clipboard.readText(); ed.executeEdits("paste", [{ range: ed.getSelection(), text: t }]); } catch { A.toast(`Press ${mod.value} V to paste.`); } } });
</script>
<template>
  <div ref="wrap" class="edw" @keydown.capture="keys" @pointerleave="over = 0"><div v-show="!isDiff" ref="host" class="edh" /><div v-show="isDiff" ref="dhost" class="edh" />
    <Teleport v-if="ready && box.on" :to="boxNode"><AskBox :a="ask" :second="second" @fit="fit" /></Teleport>
    <Teleport v-if="ready && hint" :to="hintNode"><span class="hn"><span class="key">Tab</span></span></Teleport>
    <Teleport v-if="ready && picked && !box.on && S.prefs.editor['kural.selection.buttons'] !== false" :to="selNode"><div class="two" @mousedown.prevent><button type="button" @click="openAsk">{{ ro_ ? "Ask" : "Ask or change" }}<span>{{ mod }} K</span></button><button type="button" @click="toChat">Add to chat<span>{{ mod }} L</span></button></div></Teleport>
    <template v-if="!isDiff && waiting && !box.on && list.length > 1"><div v-for="x in list" v-show="own(x) && topOf(x) > -99" :key="x.a + ' ' + x.h.b" class="hk" :style="{ transform: `translateY(${topOf(x) / zz}px)` }"><button type="button" class="ac" title="Undo this place" aria-label="Undo this place" @click="one(undoPlace, x)"><Ic n="undo" :s="14" /></button><button type="button" class="ac" title="Keep this place" aria-label="Keep this place" @click="one(keepPlace, x)"><Ic n="check" :s="14" /></button></div></template>
    <Teleport v-if="dock && !box.on && (waiting || (went && went === c.active && others.length))" :to="dock"><div class="keep" role="toolbar" aria-label="Kural’s changes in this file" data-vs>
      <button v-if="!waiting" type="button" class="btn" :title="`${base(others[0])} (${mod} Enter)`" @click="nextFile">Next file ({{ others.length }})</button>
      <template v-else-if="question"><span class="tx" :title="said">{{ said }}</span><template v-if="question.isNew"><button type="button" class="btn q" @click="undoAll('all')">Delete it</button><button type="button" class="btn" @click="keepAll">Keep the file</button></template><template v-else><button type="button" class="btn q" @click="undoAll('all')">Undo all</button><button type="button" class="btn" @click="undoAll('rest')">Undo the rest</button></template></template>
      <template v-else><template v-if="list.length > 1 && !isDiff"><button type="button" class="ac" aria-label="The place before" title="The place before" @click="hop(-1)"><Ic n="left" :s="14" /></button><span class="nr">{{ at + 1 }} of {{ list.length }}</span><button type="button" class="ac" aria-label="The next place" title="The next place" @click="hop(1)"><Ic n="right" :s="14" /></button></template><span v-else-if="waiting.isNew" class="tx">New file</span>
        <button v-if="others.length" type="button" class="btn q" :title="base(others[0])" @click="nextFile">Next file</button><button type="button" class="btn q" :title="`Undo (${mod} Shift Backspace)`" @click="undoAll()">Undo</button><button type="button" class="btn" :title="`Keep (${mod} Enter)`" @click="keepAll">Keep</button></template></div></Teleport>
  </div>
</template>
<style scoped>
.edw{flex:1;min-height:0;min-width:0;position:relative;overflow:hidden;container:edw/inline-size}.edh{position:absolute;inset:0;zoom:calc(1 / var(--zz))}
.hn{zoom:var(--zz);display:inline-flex;align-items:center;height:100%}
.two{zoom:var(--zz);display:inline-flex;height:100%;gap:2px;font:12px/16px var(--ui),system-ui,sans-serif}.two button{height:100%;padding:0 6px;border-radius:4px;color:var(--t2);white-space:nowrap;background:var(--up)}.two button:hover{color:var(--t1);background:color-mix(in srgb,var(--text-primary) 14%,var(--up))}.two span{color:var(--t3);margin-left:6px}
.hk{position:absolute;top:0;right:18px;display:flex;gap:2px;background:var(--up);border-radius:5px;z-index:3}
/* the bar of Kural's changes stands in the row of the breadcrumbs, it never lies on code */
.keep{display:flex;align-items:center;gap:2px;height:22px;min-width:0;color:var(--t2);white-space:nowrap}.keep .ac{width:20px;height:20px}.nr{min-width:40px;text-align:center}.tx{padding:0 6px;min-width:0;overflow:hidden;text-overflow:ellipsis}.keep .btn{flex:none;height:20px;min-height:0;padding:0 8px;font-size:13px;font-weight:500;line-height:18px;border-radius:4px}.keep :is(.btn,.ac):focus-visible{outline-offset:-2px}@container grp (max-width:300px){.keep .nr,.keep .ac{display:none}}
</style>
<style>
.edh .monaco-editor,.edh .monaco-diff-editor{outline:none!important}.edh .k-over{position:absolute;left:0;z-index:5}.edh .k-over:empty{display:none}.edh .k-hint{right:18px;left:auto!important;width:auto;display:flex;align-items:center}
.edh .k-mark{background:color-mix(in srgb,var(--text-primary) 7%,transparent)}.edh .k-bar{box-shadow:inset 2px 0 0 var(--text-muted)}.edh .k-was{box-shadow:inset 2px 0 0 var(--border-strong)}.edh .k-note{font-family:var(--ui),sans-serif;color:var(--text-muted)!important;font-style:normal}
.edh .k-g{cursor:pointer;margin-left:2px;width:3px!important}.edh .k-g.add{background:var(--added-text)}.edh .k-g.mod{background:var(--info-text)}.edh .k-g.del{height:0!important;width:0!important;align-self:end;border:4px solid transparent;border-left-color:var(--removed-text);margin-top:calc(1em + 3px);background:none}.edh .k-g:hover{box-shadow:0 0 0 1px currentColor}
.edh .k-add{background:var(--added-line)}.edh .k-addw{background:var(--added-word);border-radius:2px}.edh .k-rem{background:var(--removed-line);width:100%}.edh .k-reml{position:relative;white-space:pre}.edh .k-remw{position:absolute;top:1px;bottom:1px;background:var(--removed-word);border-radius:2px}.edh .k-remt{position:relative}.edh .k-remno .k-reml{text-align:right;color:var(--text-muted)}
.edh .monaco-diff-editor .char-insert[style*="width:100%"],.edh .monaco-diff-editor .char-delete[style*="width:100%"]{background:none}.edh .editor.original .margin-view-zones .gutter-delete{background:var(--added-line)}.edh .monaco-diff-editor:not(.side-by-side) .diagonal-fill{display:none}
.edh .action-widget{min-width:200px;border-radius:6px;padding:4px}.edh .action-widget :is(.actionList,.monaco-list,.monaco-list-rows){width:100%!important}
.edh .k-bp{background:radial-gradient(circle at 9px 50%,#e51400 4.5px,transparent 5.5px)}.edh .k-bp.soft{opacity:.45}.edh .diff-hidden-lines{transform:translate(0,-7px)!important}.edh .k-stop{background:rgb(255 255 0/.2)}.edh .k-call{background:rgb(122 189 122/.3)}:root[data-theme="light"] .edh .k-stop{background:rgb(255 255 102/.45)}
.edh .k-find{background:var(--find-alpha);border-radius:2px}.edh .find-widget,.edh .monaco-hover,.edh .rename-box,.edh .action-widget,.edh .peekview-widget .head{font-family:var(--ui),sans-serif!important}
</style>
