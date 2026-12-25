// F12, Shift F12, F2 and Ctrl . in the editor. Monaco has the windows for it, names.js finds the names, fixes.js repairs. Owner: code-edit
import { toRaw } from "vue";
import { S, files, access, base, repoOf } from "../../core/store.js";
import * as A from "../../core/actions.js";
import { monaco, modelOf } from "./monaco.js"; import { moved, ensure, many } from "./util.js";
import { definitions, references, renamed, wordAt } from "./names.js";
const L = monaco.languages, ALL = ["python", "javascript", "typescript", "html", "json"];
const pathOf = (m) => Object.keys(files.value).find((p) => moved.get(toRaw(files.value[p]))?.m === m) || "", place = (x) => ({ uri: modelOf(x.path).m.uri, range: new monaco.Range(x.line, x.a, x.line, x.b) });
L.registerDefinitionProvider(ALL, { provideDefinition(m, pos) { const p = pathOf(m); return p ? definitions(p, pos.lineNumber, pos.column).map(place) : []; } });
L.registerReferenceProvider(ALL, { provideReferences(m, pos) { const p = pathOf(m); return p ? references(p, pos.lineNumber, pos.column).map(place) : []; } });
L.registerRenameProvider(ALL.slice(0, 4), {
  resolveRenameLocation(m, pos) { const p = pathOf(m), at = p && wordAt(p, pos.lineNumber, pos.column), no = (text) => ({ range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column), text: "", rejectReason: text }); if (!at || !references(p, pos.lineNumber, pos.column).length) return no("You cannot rename this element."); if (access(p) === "context") return no(`${repoOf(p)} is context only.`); return { range: new monaco.Range(pos.lineNumber, at.a, pos.lineNumber, at.b), text: at.w }; },
  // the texts live in the store, so the new texts go there. The files on screen take them over with one step of Undo
  provideRenameEdits(m, pos, name) { const p = pathOf(m), r = renamed(p, pos.lineNumber, pos.column, name); if (typeof r === "string") { A.toast(r); return { edits: [], rejectReason: r }; } const c = ensure(); many.l.push({ before: Object.fromEntries(Object.keys(r).map((q) => [q, files.value[q].text])), after: r }); if (many.l.length > 30) many.l.shift(); for (const q in r) { const was = files.value[q].text; if (c.open.includes(q) || c.split === q) c.dirty[q] ||= { was }; A.setText(q, r[q]); } return { edits: [] }; },
});
// another file: open it as a tab, with the cursor at the name
monaco.editor.registerEditorOpener({ openCodeEditor(_, uri, at) { const m = monaco.editor.getModel(uri), p = m && pathOf(m); if (!p) return false; const line = at?.startLineNumber || at?.lineNumber || 1; A.openFile(p, line); if (S.mark) S.mark.col = at?.startColumn || at?.column || 1; return true; } });
// a problem gets a bulb: "Fix with Kural". The editor on screen does it
export const fixer = { run: null };
monaco.editor.registerCommand("kural.fix", (_, line) => fixer.run?.(line));
L.registerCodeActionProvider("*", { provideCodeActions(m, range) { const l = monaco.editor.getModelMarkers({ resource: m.uri }).filter((x) => x.owner === "kural" && x.startLineNumber >= range.startLineNumber - 1 && x.startLineNumber <= range.endLineNumber + 1), p = l.length && pathOf(m); return { actions: p && access(p) !== "context" ? [{ title: "Fix with Kural", kind: "quickfix", diagnostics: l, isPreferred: true, command: { id: "kural.fix", title: "Fix with Kural", arguments: [l[0].startLineNumber] } }] : [], dispose() {} }; } });
