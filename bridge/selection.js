// A full line or more marked: "Ask or change" and "Add to chat" stand above it a moment later, on a line of their own
// (a code lens), so they never lie on his code, on the marked lines or on Kural's own buttons. A word marked to be copied
// gets nothing, and neither does anything while the card of Ctrl+K is open.
const vscode = require("vscode");

const WAIT_MS = 300;
/** At least one whole line: from its first letter to its end. */
function wholeLine(doc, sel) {
  if (sel.isEmpty) return false;
  const last = sel.end.character === 0 && sel.end.line > sel.start.line ? sel.end.line - 1 : sel.end.line;
  const toEnd = (l) => sel.end.line > l || sel.end.character >= doc.lineAt(l).text.trimEnd().length;
  const fromStart = (l) => sel.start.line < l || sel.start.character <= doc.lineAt(l).firstNonWhitespaceCharacterIndex;
  for (let l = sel.start.line; l <= last; l++) if (doc.lineAt(l).text.trim() && fromStart(l) && toEnd(l)) return true;
  return false;
}

module.exports = (context, { busy = () => false } = {}) => {
  const key = (k) => (process.platform === "darwin" ? `⌘${k}` : `Ctrl+${k}`);
  const lenses = new vscode.EventEmitter(); let timer = null, at = null;      // at: {uri, line} the buttons stand above
  const show = (now) => { if (!at && !now) return; at = now; lenses.fire(); };
  const later = (ed) => {
    clearTimeout(timer); show(null);
    if (!ed || ed.document.uri.scheme !== "file" || ed.selections.length > 1 || !wholeLine(ed.document, ed.selection)) return;
    timer = setTimeout(() => { if (!busy() && vscode.window.activeTextEditor === ed) show({ uri: ed.document.uri.toString(), line: ed.selection.start.line }); }, WAIT_MS);
  };
  context.subscriptions.push(
    lenses,
    vscode.window.onDidChangeTextEditorSelection((e) => later(e.textEditor)),
    vscode.window.onDidChangeActiveTextEditor(later),
    vscode.languages.registerCodeLensProvider([{ scheme: "file" }], {
      onDidChangeCodeLenses: lenses.event,
      provideCodeLenses(doc) {
        if (!at || at.uri !== doc.uri.toString() || busy()) return [];
        const range = new vscode.Range(at.line, 0, at.line, 0);
        return [new vscode.CodeLens(range, { title: `Ask or change  ${key("K")}`, command: "kuralBridge.edit" }), new vscode.CodeLens(range, { title: `Add to chat  ${key("L")}`, command: "kuralBridge.addToChat" })];
      },
    }),
    { dispose: () => clearTimeout(timer) },
  );
  // a change that just came: the buttons of the marking go
  return { hide: () => { clearTimeout(timer); show(null); } };
};
module.exports.wholeLine = wholeLine;
