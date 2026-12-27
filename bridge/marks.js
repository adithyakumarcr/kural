// What Kural changed and he hasn't kept yet, drawn in the file: the new lines green, the old ones red above them
// (they are only drawn there: `_kural.lines`, card.contribution.ts), "Undo" and "Keep" at each place, and for the whole file the buttons in the editor's title. The host says where
// (message "marks") and does the undoing; nothing is written here. While he types, the places move with the lines until
// the next "marks".
const vscode = require("vscode");
const { pathOf, uriOf } = require("./paths"), ui = require("./ui");

const PLACES = 40, OLD = 200;     // no more places with their old lines, and lines at one: a rewritten file would be nothing but red
const icon = (body) => vscode.Uri.parse("data:image/svg+xml;base64," + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`).toString("base64"));

/** Where a place stands after a change to the document. Lines are counted from 1; to = from - 1: only lines went away. */
function moved(p, change) {
  const a = change.range.start.line + 1, b = change.range.end.line + 1, delta = change.text.split("\n").length - 1 - (b - a);
  if (!delta) return p;
  // typed at the very start of its first line, or above it: it goes down or up
  if (b < p.from || (b === p.from && change.range.end.character === 0)) return { ...p, from: p.from + delta, to: p.to + delta };
  if (a > p.to) return p;
  const from = Math.min(p.from, a);
  return { ...p, from, to: Math.max(from - 1, p.to + delta) };
}

/**
 * The host counts lines in the file on disk; the editor may hold text he hasn't saved. ops = how disk became the editor's
 * (merge.js), so that the marks stand on the lines they mean.
 */
function shifted(p, ops) {
  const at = (x) => { let d = 0; for (const o of ops) { if (o.e <= x) d += o.l.length - (o.e - o.s); else if (o.s <= x) return o.s + d; else break; } return x + d; };
  const from = at(p.from - 1) + 1;
  return { ...p, from, to: p.to < p.from ? from - 1 : Math.max(from, at(p.to - 1) + 1) };
}
const { lines, ops } = (() => { try { return require("../app/host/changes/merge"); } catch { return require("../../kural/app/host/changes/merge"); } })();
function inEditorLines(path, list) {
  const uri = uriOf(path), doc = uri && vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
  if (!doc?.isDirty) return list;
  try { const d = ops(lines(require("fs").readFileSync(uri.fsPath, "utf8").replace(/\r\n/g, "\n").replace(/^\uFEFF/, "")), lines(doc.getText().replace(/\r\n/g, "\n"))); return list.map((p) => shifted(p, d)); }
  catch { return []; }      // no disk text to count from: better no marks than wrong ones
}

module.exports = (context, ai, stale = () => false) => {
  let places = {};      // path -> [{key, chat, from, to, old, two?}]
  const look = (svg, color, extra) => vscode.window.createTextEditorDecorationType({ gutterIconPath: icon(svg), gutterIconSize: "contain", overviewRulerColor: new vscode.ThemeColor(color), overviewRulerLane: vscode.OverviewRulerLane.Right, ...extra });
  const green = look('<rect x="6" y="0" width="4" height="16" fill="#3E9E4F"/>', "editorGutter.addedBackground", { isWholeLine: true, backgroundColor: new vscode.ThemeColor("diffEditor.insertedLineBackground") });
  const red = look('<path d="M4 0h8l-4 6z" fill="#E5534B"/>', "editorGutter.deletedBackground");
  const lenses = new vscode.EventEmitter();
  const of = (uri) => (uri && !stale(uri) && places[pathOf(uri)]) || [];      // stale: the disk is not what the editor shows
  const clamp = (doc, line) => Math.min(Math.max(line, 0), doc ? doc.lineCount - 1 : Math.max(line, 0));
  const active = () => vscode.window.activeTextEditor;
  /** The place the cursor stands in, or on the line it is shown at. */
  const atCursor = () => { const e = active(), line = e ? e.selection.active.line + 1 : 0; return of(e?.document.uri).find((p) => line >= p.from && line <= Math.max(p.from, p.to)); };

  function context_() {
    vscode.commands.executeCommand("setContext", "kuralBridge.marks", !!of(active()?.document.uri).length);
    vscode.commands.executeCommand("setContext", "kuralBridge.atPlace", !!atCursor());
  }
  function paint() {
    for (const e of vscode.window.visibleTextEditors) {
      const l = of(e.document.uri), at = (a, b) => new vscode.Range(clamp(e.document, a - 1), 0, clamp(e.document, b - 1), 0);
      e.setDecorations(green, l.filter((p) => p.to >= p.from).map((p) => at(p.from, p.to)));
      e.setDecorations(red, l.filter((p) => p.to < p.from).map((p) => at(p.from, p.from)));
    }
    context_(); lenses.fire();
  }
  /** The lines Kural took away, above the ones that came for them. */
  function old() {
    const files = {}; let n = 0;
    for (const [path, list] of Object.entries(places)) {
      const uri = uriOf(path); if (!uri || stale(uri)) continue;
      files[uri.toString()] = list.filter((p) => p.old && ++n <= PLACES).map((p) => {
        const lines = p.old.replace(/\n$/, "").split("\n");
        return { key: p.key, after: p.from - 1, tone: "del", lines: lines.length > OLD ? [...lines.slice(0, OLD), "..."] : lines };
      });
    }
    vscode.commands.executeCommand("_kural.lines", "marks", files);
  }

  async function decide(what, path, key, force) {
    if (!path) return;
    const r = await ai.ask("place", { path, ...(key ? { key } : {}), what, ...(force ? { force: true } : {}) });
    if (!r) return;
    if (!r.ok) {
      // lines somebody changed meanwhile: only with his word
      if (r.v?.why === "ask" && !force) { if (await ui.ask(r.t, "Undo anyway")) await decide(what, path, key, true); return; }
      ui.say(r.t || "Nothing was changed.", true);
    } else if (r.t) ui.say(r.t);
  }
  function go(step) {
    const e = active(), l = of(e?.document.uri); if (!l.length) return;
    const line = e.selection.active.line + 1, next = step > 0 ? l.find((p) => p.from > line) || l[0] : [...l].reverse().find((p) => p.from < line) || l.at(-1);
    const at = new vscode.Position(clamp(e.document, next.from - 1), 0);
    e.selection = new vscode.Selection(at, at); e.revealRange(new vscode.Range(at, at), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }
  // from a lens: (path, key); from a key: the place at the cursor
  const one = (what) => (a, key) => {
    if (typeof a === "string") return decide(what, a, key);
    const p = atCursor(); if (p && !(p.two && what === "undo")) return decide(what, pathOf(active().document.uri), p.key);
  };
  const file = (what) => () => decide(what, active() && pathOf(active().document.uri));
  const cmd = (name, f) => vscode.commands.registerCommand(`kuralBridge.${name}`, f);
  context.subscriptions.push(green, red, lenses,
    cmd("place.undo", one("undo")), cmd("place.keep", one("keep")), cmd("file.undo", file("undo")), cmd("file.keep", file("keep")),
    cmd("place.next", () => go(1)), cmd("place.previous", () => go(-1)),
    vscode.languages.registerCodeLensProvider({ scheme: "file" }, {
      onDidChangeCodeLenses: lenses.event,
      provideCodeLenses(doc) {
        const path = pathOf(doc.uri), l = of(doc.uri);
        return l.flatMap((p, i) => {
          const at = clamp(doc, p.from - 1), range = new vscode.Range(at, 0, at, 0), lens = (title, command, args) => new vscode.CodeLens(range, { title, command: `kuralBridge.${command}`, arguments: args });
          // two chats changed these lines: only the chat can take one of them back
          return [lens(`${i + 1} of ${l.length}`, "place.next"), ...(p.two ? [] : [lens("$(discard) Undo", "place.undo", [path, p.key])]), lens("$(check) Keep", "place.keep", [path, p.key])];
        });
      },
    }),
    vscode.window.onDidChangeVisibleTextEditors(() => { old(); paint(); }), vscode.window.onDidChangeActiveTextEditor(paint),
    vscode.window.onDidChangeTextEditorSelection(context_),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const path = pathOf(e.document.uri); if (!places[path]?.length || !e.contentChanges.length) return;
      // from the last change in the file to the first, so that one doesn't move the lines of the next
      for (const c of [...e.contentChanges].sort((x, y) => y.range.start.line - x.range.start.line)) places[path] = places[path].map((p) => moved(p, c));
      old(); paint();
    }),
  );
  return {
    repaint() { old(); paint(); },
    messages: {
      marks({ files }) {
        places = Object.fromEntries(Object.entries(files || {}).map(([p, f]) => [p, inEditorLines(p, [...(f.places || [])].sort((a, b) => a.from - b.from))]));
        old(); paint();
      },
    },
  };
};
module.exports.moved = moved;
module.exports.shifted = shifted;
