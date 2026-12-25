// Monaco, the editor inside VS Code, in the colours of Kural. One text model per file, so undo works per file.
import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/features/register.all.js";
import "monaco-editor/languages/definitions/python/register.js";
import "monaco-editor/languages/definitions/javascript/register.js";
import "monaco-editor/languages/definitions/typescript/register.js";
import "monaco-editor/languages/definitions/html/register.js";
import "monaco-editor/languages/definitions/yaml/register.js";
import "monaco-editor/languages/definitions/shell/register.js";
import "monaco-editor/languages/definitions/markdown/register.js";
import "monaco-editor/languages/definitions/cpp/register.js";
import "monaco-editor/languages/definitions/csharp/register.js";
import "monaco-editor/languages/definitions/css/register.js";
import "monaco-editor/languages/definitions/dockerfile/register.js";
import "monaco-editor/languages/definitions/ini/register.js";
import "monaco-editor/languages/definitions/java/register.js";
import "monaco-editor/languages/definitions/rust/register.js";
import "monaco-editor/languages/definitions/go/register.js";
import "monaco-editor/languages/definitions/sql/register.js";
import "monaco-editor/languages/definitions/xml/register.js";
import "monaco-editor/languages/definitions/powershell/register.js";
import "monaco-editor/languages/definitions/bat/register.js";
import { language as PY } from "monaco-editor/languages/definitions/python/python.js";
import { language as JS } from "monaco-editor/languages/definitions/javascript/javascript.js";
import { language as TS } from "monaco-editor/languages/definitions/typescript/typescript.js";
import "./worker.js";
import { reactive, toRaw } from "vue";
import { S, files, code } from "../../core/store.js";
import * as A from "../../core/actions.js"; import { mode } from "../../core/actions.js";
import { editorColors } from "../../core/colors.js";
import { langOf, moved, extOn, tabOff } from "./util.js";
import { suggest } from "./ghost.js";
export { monaco };
addEventListener("unhandledrejection", (e) => e.reason?.name === "Canceled" && e.preventDefault());   // Monaco stops old questions of its own when he types on

// ---------- colours of the code: a little more than Monaco knows, so names of functions and types stand out as in VS Code
const L = monaco.languages, NAME = "[A-Za-z_$][\\w$]*";
L.setMonarchTokensProvider("python", { ...PY, consts: ["None", "True", "False"], kinds: ["int", "str", "float", "bool", "bytes", "list", "dict", "tuple", "set", "object", "super", "print", "len", "range", "max", "min", "isinstance"], selfs: ["self", "cls"], keywords: PY.keywords.filter((k) => !/^(int|str|float|bool|bytes|list|dict|tuple|set|object|super|print|len|range|max|min|open|type|id|input|map|filter|sum|format|next|iter|self|property|isinstance|None|True|False|__\w+__)$/.test(k)),
  tokenizer: { ...PY.tokenizer, root: [
    [/^(\s*)("""[^"]*""")/, ["white", "comment"]], [/#.*$/, "comment"], [/f'{1,3}/, "string.escape", "@fStringBody"], [/f"{1,3}/, "string.escape", "@fDblStringBody"], [new RegExp(`(def)(\\s+)(${NAME})`), ["keyword", "white", "function"]], [new RegExp(`(class)(\\s+)(${NAME})`), ["keyword", "white", "type"]], [/[A-Z][A-Z0-9_]+\b/, "constant"], [/[A-Z]\w*/, { cases: { "@consts": "number", "@default": "type" } }],
    [/(\.)([a-zA-Z_]\w*)(?=\()/, ["delimiter", "function"]], [/(\.)([A-Z][A-Z0-9_]+)\b/, ["delimiter", "constant"]], [/(\.)([a-z_]\w*)/, ["delimiter", "identifier"]], [/[a-z_]\w*(?=\()/, { cases: { "@kinds": "type", "@keywords": "keyword", "@default": "function" } }], [/[a-z_]\w*/, { cases: { "@keywords": "keyword", "@kinds": "type", "@default": "identifier" } }], ...PY.tokenizer.root] } });
for (const [id, D] of [["javascript", JS], ["typescript", TS]]) L.setMonarchTokensProvider(id, { ...D, consts: ["true", "false", "null", "undefined"], tokenizer: { ...D.tokenizer, common: [
  [/(\.)([a-zA-Z_$][\w$]*)(?=\()/, ["delimiter", "function"]], [/(\.)([a-zA-Z_$][\w$]*)/, ["delimiter", "identifier"]], [/#?[a-z_$][\w$]*(?=\()/, { cases: { "@keywords": "keyword", "@default": "function" } }], [/#?[a-z_$][\w$]*/, { cases: { "@consts": "number", "@keywords": "keyword", "@default": "identifier" } }], ...D.tokenizer.common] } });
L.register({ id: "json", extensions: [".json"], aliases: ["JSON"] });
L.setLanguageConfiguration("json", { brackets: [["{", "}"], ["[", "]"]], autoClosingPairs: [{ open: "{", close: "}" }, { open: "[", close: "]" }, { open: '"', close: '"', notIn: ["string"] }] });
L.setMonarchTokensProvider("json", { tokenPostfix: ".json", tokenizer: { root: [[/"([^"\\]|\\.)*"(?=\s*:)/, "key"], [/"([^"\\]|\\.)*"/, "string"], [/"[^"]*$/, "string"], [/-?\d+(\.\d+)?([eE][+-]?\d+)?/, "number"], [/\b(true|false|null)\b/, "number"], [/[{}[\]]/, "@brackets"], [/\/\/.*$/, "comment"], [/[,:]/, "delimiter"]] } });

export function theme() {
  const c = editorColors(S.look.hue ?? S.look.accent, mode()), css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue("--" + n).trim() || c.foreground, grey = (a) => v("text-primary") + a, r = (token, foreground, o) => ({ token, foreground: foreground.slice(1, 7), ...o });
  monaco.editor.defineTheme("kural", { base: mode() === "dark" ? "vs-dark" : "vs", inherit: true,
    rules: [r("", c.foreground), r("identifier", c.variable), r("constant", c.variable), r("white", c.foreground), r("delimiter", c.foreground), r("keyword", c.keyword), r("string", c.string), r("string.escape", c.string), r("string.escape.python", c.string), r("string.yaml", c.string), r("number", c.number), r("comment", c.comment), r("function", c.function), r("type", c.type), r("type.identifier", c.type), r("type.yaml", c.keyword), r("tag", c.function), r("tag.html", c.keyword), r("tag.css", c.type), r("attribute.name", c.function), r("attribute.name.css", c.variable), r("attribute.name.html", c.type), r("attribute.value", c.string), r("attribute.value.css", c.string), r("attribute.value.number.css", c.number), r("attribute.value.hex.css", c.number), r("attribute.value.unit.css", c.number), r("key", c.keyword), r("key.ini", c.keyword), r("metatag", c.type), r("variable", c.type), r("annotation", c.function), r("predefined", c.function), r("regexp", c.string), r("operator", c.foreground), r("keyword.md", c.keyword, { fontStyle: "bold" })],
    colors: { "editor.background": c.background, "editor.foreground": c.foreground, "editorGutter.background": c.gutterBackground, "editorLineNumber.foreground": c.lineNumber, "editorLineNumber.activeForeground": c.lineNumberActive, "editor.lineHighlightBackground": c.currentLine, "editor.lineHighlightBorder": "#00000000", "editor.selectionBackground": c.selection, "editor.inactiveSelectionBackground": c.selectionInactive, "editor.selectionHighlightBackground": c.selectionInactive, "editor.wordHighlightBackground": c.selectionInactive, "editor.wordHighlightTextBackground": c.selectionInactive, "editor.wordHighlightStrongBackground": c.selectionInactive, "editorCursor.foreground": c.cursor,
      "editor.findMatchBackground": c.findMatch, "editor.findMatchHighlightBackground": c.findMatch, "editor.findMatchBorder": v("border-strong"), "editor.rangeHighlightBackground": c.currentLine, "editor.symbolHighlightBackground": c.currentLine, "editorUnicodeHighlight.border": "#00000000", "editorHoverWidget.foreground": c.foreground, "editorMarkerNavigation.background": v("surface-3"), "editorGhostText.foreground": v("text-muted"), "editorBracketMatch.background": c.selectionInactive, "editorBracketMatch.border": v("border-strong"), "editorIndentGuide.background1": v("border-subtle") + "88", "editorIndentGuide.activeBackground1": v("border-strong"), "editorWhitespace.foreground": v("border-strong"), "editorOverviewRuler.border": "#00000000", "editorStickyScroll.background": c.background, "editorStickyScrollHover.background": c.currentLine, "editorStickyScroll.shadow": "#00000000", "editorStickyScroll.border": v("border-subtle"),
      "editorWidget.background": v("surface-3"), "editorWidget.foreground": c.foreground, "editorWidget.border": v("border-strong"), "widget.shadow": "#00000044", "input.background": v("surface-2"), "input.foreground": c.foreground, "input.border": v("border-strong"), "inputOption.activeBackground": grey("22"), "inputOption.activeForeground": c.foreground, "inputOption.activeBorder": "#00000000", focusBorder: v("accent-focus"), "editorHoverWidget.background": v("surface-3"), "editorHoverWidget.border": v("border-strong"), "editorSuggestWidget.background": v("surface-3"), "editorSuggestWidget.border": v("border-strong"), "editorSuggestWidget.selectedBackground": grey("1A"), "editorSuggestWidget.selectedForeground": c.foreground, "editorSuggestWidget.highlightForeground": v("info-text"), "editorSuggestWidget.focusHighlightForeground": v("info-text"), "list.hoverBackground": grey("0F"), "list.activeSelectionBackground": grey("1A"), "list.activeSelectionForeground": c.foreground, "list.inactiveSelectionBackground": grey("14"), "list.focusBackground": grey("1A"), "list.highlightForeground": c.foreground,
      "editorActionList.background": v("surface-3"), "editorActionList.foreground": c.foreground, "editorActionList.focusBackground": grey("1A"), "editorActionList.focusForeground": c.foreground, "editorLightBulb.foreground": v("warning-text"), "editorLightBulbAutoFix.foreground": v("warning-text"), "keybindingLabel.background": grey("17"), "keybindingLabel.foreground": v("text-secondary"), "keybindingLabel.border": "#00000000", "keybindingLabel.bottomBorder": "#00000000", "badge.background": grey("22"), "badge.foreground": c.foreground,
      "peekView.border": v("border-strong"), "peekViewEditor.background": v("surface-0"), "peekViewEditorGutter.background": v("surface-0"), "peekViewResult.background": v("surface-1"), "peekViewResult.fileForeground": c.foreground, "peekViewResult.lineForeground": v("text-secondary"), "peekViewResult.selectionBackground": grey("1A"), "peekViewResult.selectionForeground": c.foreground, "peekViewTitle.background": v("surface-3"), "peekViewTitleLabel.foreground": c.foreground, "peekViewTitleDescription.foreground": v("text-muted"), "peekViewEditor.matchHighlightBackground": c.findMatch, "peekViewResult.matchHighlightBackground": c.findMatch,
      "scrollbarSlider.background": v("border-strong") + "66", "scrollbarSlider.hoverBackground": v("border-strong") + "99", "scrollbarSlider.activeBackground": v("border-strong"), "scrollbar.shadow": "#00000000", "editorError.foreground": v("removed-text"), "editorWarning.foreground": v("warning-text"), "editorLink.activeForeground": c.link, "textLink.foreground": c.foreground, "textLink.activeForeground": c.foreground, "toolbar.hoverBackground": grey("1C"), "icon.foreground": v("text-muted"),
      "diffEditor.insertedLineBackground": v("added-line-alpha"), "diffEditor.insertedTextBackground": v("added-word-alpha"), "diffEditor.removedLineBackground": v("removed-line-alpha"), "diffEditor.removedTextBackground": v("removed-word-alpha"), "diffEditorGutter.insertedLineBackground": v("added-line-alpha"), "diffEditorGutter.removedLineBackground": v("removed-line-alpha"), "diffEditor.diagonalFill": v("border-subtle"), "diffEditor.border": v("border-subtle"), "diffEditor.unchangedRegionBackground": v("surface-3"), "diffEditor.unchangedRegionForeground": v("text-secondary"), "diffEditor.unchangedRegionShadow": "#00000000", "diffEditorOverview.insertedForeground": v("added-text") + "99", "diffEditorOverview.removedForeground": v("removed-text") + "99" } });
  monaco.editor.setTheme("kural"); return c;
}

// ---------- what every editor on this page looks like. z = the zoom of the app, the editor itself is drawn without it
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const sizes = (z) => ({ fontFamily: `"${S.look.code}", monospace`, fontSize: Math.round(13 * z * 10) / 10, lineHeight: Math.round(21 * z) });
export const options = (z = 1) => ({ ...sizes(z), automaticLayout: true, theme: "kural", minimap: { enabled: false }, contextmenu: false, dropIntoEditor: { enabled: false }, editContext: false, scrollBeyondLastLine: true, smoothScrolling: !still(), padding: { top: 0 }, glyphMargin: false, lineNumbersMinChars: 5, lineDecorationsWidth: 10, folding: true, showFoldingControls: "mouseover", renderLineHighlight: "line", bracketPairColorization: { enabled: true }, guides: { indentation: true }, quickSuggestions: false, suggestOnTriggerCharacters: true, wordBasedSuggestions: "currentDocument", inlineSuggest: { enabled: true, showToolbar: "never" }, unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false }, stickyScroll: { enabled: true, maxLineCount: 3 }, scrollbar: { verticalScrollbarSize: 14, horizontalScrollbarSize: 12, useShadows: false }, overviewRulerBorder: false, hideCursorInOverviewRuler: true, gotoLocation: { multipleDefinitions: "peek", multipleReferences: "peek" }, lightbulb: { enabled: "on" }, columnSelection: false, fixedOverflowWidgets: false, "semanticHighlighting.enabled": false, ariaLabel: "Code", ...(A.editorOptions?.(z) || {}) });

// ---------- models
let n = 0; const alive = new Set();
export const lang = (path) => { const [id, name] = langOf(path); return name === "Vue" && !extOn("vue") ? "plaintext" : id; };
export function modelOf(path) {
  const f = toRaw(files.value[path]); let e = moved.get(f);
  if (!e || e.m.isDisposed()) { e = { m: monaco.editor.createModel(f.text, lang(path), monaco.Uri.from({ scheme: "kural", authority: "m" + ++n, path: "/" + path })), view: null, f }; e.m.updateOptions({ tabSize: /\.pyi?$/.test(path) ? 4 : 2, insertSpaces: true, bracketColorizationOptions: { enabled: true, independentColorPoolPerBracketType: false } }); e.m.detectIndentation(true, /\.pyi?$/.test(path) ? 4 : 2); moved.set(f, e); alive.add(e); }
  if (e.m.getLanguageId() !== lang(path)) monaco.editor.setModelLanguage(e.m, lang(path)); return e;
}
// models of a demo that was started again are of no use any more
export function sweep() { const used = new Set(Object.values(S.files).flatMap((o) => Object.values(o).map((f) => moved.get(toRaw(f))))); for (const e of alive) if (!used.has(e)) { e.m.dispose(); alive.delete(e); } }
/** Bring a model to a new text with the smallest edit, so the cursor stays and Ctrl+Z works. */
export function applyText(m, text) {
  const eol = m.getEOL(), old = m.getValue(), t = text.replace(/\r\n|\r|\n/g, eol); if (old === t) return false; let a = 0, z = 0; const top = Math.min(old.length, t.length);
  while (a < top && old[a] === t[a]) a++; while (z < top - a && old[old.length - 1 - z] === t[t.length - 1 - z]) z++; if (a && old[a - 1] === "\r") a--; if (z && old[old.length - z] === "\n" && old[old.length - z - 1] === "\r") z--;
  m.pushStackElement(); m.pushEditOperations([], [{ range: monaco.Range.fromPositions(m.getPositionAt(a), m.getPositionAt(old.length - z)), text: t.slice(a, t.length - z), forceMoveMarkers: false }], () => null); m.pushStackElement(); return true;
}

// ---------- grey suggestions. None in files with secrets and where he turned them off. ghost.taken: how many he took, after three the "Tab" beside it goes away
export const ghost = reactive({ on: false, taken: 0 }), mem = { seen: null };   // mem.seen: the last mark that was shown, so coming back does not jump again
monaco.editor.registerCommand("kural.took", () => { ghost.taken++; ghost.on = false; });
L.registerInlineCompletionsProvider("*", {
  provideInlineCompletions(m, pos) { const p = code.value.active; if (!files.value[p] || tabOff(p) || modelOf(p).m !== m || S.pending[p]) return { items: [] }; const t = suggest(p, m.getLinesContent(), pos.lineNumber, pos.column); return { items: t ? [{ insertText: t, range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, m.getLineMaxColumn(pos.lineNumber)), command: { id: "kural.took", title: "" } }] : [] }; },
  handleItemDidShow() { ghost.on = true; }, disposeInlineCompletions() {},
});
