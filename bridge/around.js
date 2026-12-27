// What Tab completion sends along besides the line: the part of the file around the cursor, the names above it, and the
// names of the other files he has at hand. The beginning stays the same while he types: the model on this computer keeps
// what it has read, and only reads what is new.
const vscode = require("vscode");
const { pathOf } = require("./paths");

const MOST = 3200, BACK = 1800, AFTER = 300;
const NAMES = /^\s{0,4}(?:export\s+(?:default\s+)?|public\s+|private\s+|protected\s+|static\s+|async\s+|abstract\s+|pub(?:\([^)]*\))?\s+)*(?:def|class|function|fn|func|interface|type|struct|enum|trait|impl)\s|^(?:export\s+)?(?:const|let|var)\s+\w+\s*=|^[A-Z][A-Z0-9_]+\s*=|^\s*module\.exports/;
const TOP = /^\s*(?:import\b|from\s+\S+\s+import\b|#include\b|using\s|package\s|use\s|(?:const|let|var)\s.*\brequire\()/;

const names = (lines, most, imports) => {
  let out = "";
  for (const l of lines) { if (!(NAMES.test(l) || (imports && TOP.test(l)))) continue; if (out.length + l.length >= most) break; out += `${l.slice(0, 160).trimEnd()}\n`; }
  return out.trimEnd();
};

module.exports = (may) => {
  const windows = new Map(), recent = [];      // uri -> {line, top, others, files}; recent: uris he changed, newest first
  function changed(doc) {
    const uri = doc.uri.toString(); if (recent[0] === uri) return;
    const i = recent.indexOf(uri); if (i >= 0) recent.splice(i, 1); recent.unshift(uri); if (recent.length > 12) recent.pop();
  }
  /** Three files: those he changed last, then others that are open. In the order of their paths. */
  function others(document) {
    const open = (vscode.workspace.textDocuments || []).filter((d) => d !== document && d.uri.scheme === "file" && d.languageId !== "plaintext" && pathOf(d.uri) && may(d));
    const rank = (d) => { const i = recent.indexOf(d.uri.toString()); return i < 0 ? 100 + (d.languageId === document.languageId ? 0 : 1) : i; };
    return open.sort((a, b) => rank(a) - rank(b)).slice(0, 3).sort((a, b) => pathOf(a.uri).localeCompare(pathOf(b.uri)));
  }
  return {
    changed,
    /** -> {before, after, top, others} for this place. */
    at(document, position) {
      const uri = document.uri.toString(), all = document.getText(), offset = document.offsetAt(position);
      let w = windows.get(uri), start = w ? document.offsetAt(new vscode.Position(w.line, 0)) : -1;
      const fits = w && start <= offset && offset - start <= MOST && (start === 0 || offset - start >= 400);
      if (!fits) {
        const from = offset <= MOST ? 0 : all.indexOf("\n", offset - BACK) + 1;
        start = Math.min(from, all.lastIndexOf("\n", offset - 1) + 1);
        const line = start ? all.slice(0, start).split("\n").length - 1 : 0;
        w = { line, top: line ? names(all.slice(0, start).split("\n"), 600, true) : "", files: "", others: [] };
        windows.set(uri, w); if (windows.size > 50) windows.delete(windows.keys().next().value);
      }
      // their names are read when the window moves or another file comes, not with every key: else the beginning would change
      const docs = others(document), files = docs.map((d) => d.uri.toString()).join("\n");
      if (!fits || files !== w.files) { w.files = files; w.others = docs.map((d) => ({ path: pathOf(d.uri), text: names(d.getText().slice(0, 100000).split("\n"), 500) })).filter((x) => x.text); }
      let after = all.slice(offset, offset + AFTER);
      if (offset + AFTER < all.length) { const cut = after.lastIndexOf("\n"); if (cut > 0) after = after.slice(0, cut); }
      return { before: all.slice(start, offset), after, top: w.top, others: w.others };
    },
  };
};
