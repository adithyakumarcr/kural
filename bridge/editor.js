// What the host asks of the editor (open, diff, save, problems, terminal, Git) and what the editor tells it (where he is,
// unsaved files, saved files).
const vscode = require("vscode"), nodePath = require("path");
const { uriOf, pathOf, folderOf, docOf } = require("./paths"), { infoFile } = require("./link");

const MAX_TEXT = 8000, JUST = 500, BEFORE = "kural-before";
const range = (line, to) => { const a = Math.max(0, (line || 1) - 1); return new vscode.Range(a, 0, Math.max(a, (to || line || 1) - 1), to ? 1e9 : 0); };

module.exports = (context, send, changed) => {
  const texts = new Map(); let moved = 0, n = 0, dirtySent = "", dirtyTimer = null, editorTimer = null;
  const renewed = new vscode.EventEmitter(); context.subscriptions.push(renewed, vscode.workspace.registerTextDocumentContentProvider(BEFORE, { onDidChange: renewed.event, provideTextDocumentContent: (u) => texts.get(u.query) || "" }));
  const virtual = (path, text) => { const id = String(++n); texts.set(id, text); if (texts.size > 60) texts.delete(texts.keys().next().value); return vscode.Uri.from({ scheme: BEFORE, path: "/" + path, query: id }); };
  /** Another text in a side that is open: no tab comes to the front for it. */
  virtual.renew = (uri, text) => { texts.set(uri.query, text); renewed.fire(uri); };

  const files = require("./save")(context, { virtual, changed });
  function dirty(now) {
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(() => {
      const paths = vscode.workspace.textDocuments.filter((d) => d.isDirty).map((d) => pathOf(d.uri)).filter(Boolean).sort(), t = paths.join("\n");
      if ((t !== dirtySent || now) && send("dirty", { paths })) dirtySent = t;
    }, now ? 0 : 100);
  }
  function where(wait = 200) {
    clearTimeout(editorTimer);
    editorTimer = setTimeout(() => {
      const e = vscode.window.activeTextEditor;
      if (e?.document.uri.scheme === "comment") return;      // Ctrl+K's own box: the file under it is still the one
      const path = pathOf(e?.document.uri); if (!path) return send("editor", {});
      const s = e.selection, at = { path, line: s.active.line + 1 };
      if (!s.isEmpty) Object.assign(at, { from: s.start.line + 1, to: (s.end.character === 0 && s.end.line > s.start.line ? s.end.line - 1 : s.end.line) + 1, text: e.document.getText(s).slice(0, MAX_TEXT) });
      send("editor", at);
    }, wait);
  }
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => { moved = Date.now(); where(); }), vscode.window.onDidChangeTextEditorSelection((e) => { if (e.textEditor === vscode.window.activeTextEditor) { moved = Date.now(); where(); } }),
    vscode.workspace.onDidChangeTextDocument((e) => { if (e.document.uri.scheme === "file") dirty(); }), vscode.workspace.onDidCloseTextDocument(() => dirty()),
    vscode.workspace.onDidSaveTextDocument((d) => { const path = pathOf(d.uri); if (path) send("saved", { path, ...files.tidied(d) }); dirty(); }),
    { dispose() { clearTimeout(dirtyTimer); clearTimeout(editorTimer); } },
  );

  const messages = {
    async open({ path, line, to, col, len, words, self }) {
      if (self && Date.now() - moved < JUST) return;      // he chose a file or typed just now, and the host hasn't heard it yet
      // Kural's own log, from Settings. An extension that opens a file gets no question about an untrusted one
      if (path === "kural:settings") return void (await vscode.commands.executeCommand("workbench.action.openSettings", ...(words ? [words] : [])));
      if (path === "kural:commands") return void (await vscode.commands.executeCommand("workbench.action.quickOpen", `>${words || ""}`));
      const uri = path === "kural:log" ? vscode.Uri.file(nodePath.join(nodePath.dirname(infoFile(context.globalStorageUri.fsPath)), "host.log")) : nodePath.isAbsolute(path) ? vscode.Uri.file(path) : uriOf(path); if (!uri) return;      // (whole: a file beside the repos, the host checked it)
      if (!line && (await vscode.workspace.fs.stat(uri).then((s) => s.type & 2, () => 0))) return void (await vscode.commands.executeCommand("revealInExplorer", uri));      // a folder is shown in the Explorer
      await vscode.commands.executeCommand("vscode.open", uri, { preview: false, ...(line ? { selection: len ? new vscode.Range(line - 1, col, line - 1, col + len) : range(line, to) } : {}) });
    },
    async diff({ path, before, title }) {
      const uri = uriOf(path); if (!uri) return;
      const there = await vscode.workspace.fs.stat(uri).then(() => true, () => false);
      await vscode.commands.executeCommand("vscode.diff", virtual(path, before), there ? uri : virtual(path, ""), title, { preview: true });
    },
    async save({ r, paths }) {
      let why = "";
      for (const p of paths) {
        const doc = docOf(p);
        if (doc) why = (await files.save(doc)) || why;
      }
      send("done", { r, ok: !why, ...(why ? { v: why } : {}) }); dirty(true);
    },
    problems({ r, paths }) {
      const want = paths && new Set(paths), v = [];
      for (const [uri, list] of vscode.languages.getDiagnostics()) {
        const path = pathOf(uri); if (!path || (want && !want.has(path))) continue;
        for (const d of list) if (d.severity <= vscode.DiagnosticSeverity.Warning && v.length < 200) v.push({ path, line: d.range.start.line + 1, severity: d.severity === 0 ? "error" : "warning", message: d.message.slice(0, 2000), source: d.source || "" });
      }
      send("done", { r, ok: true, v });
    },
    terminal({ repo, cmd, run }) {
      // one line and nothing else: a line break or an escape would be an Enter he did not press
      const text = String(cmd); if (/[\x00-\x1f\x7f\u2028\u2029]/.test(text)) return;
      const f = folderOf(repo); if (!f) return;
      const t = vscode.window.createTerminal({ name: f.name, cwd: f.uri });
      t.show(); if (text) t.sendText(text, run === true);
    },
    async git() {
      const x = vscode.extensions.getExtension("vscode.git"); if (!x) return;
      const api = (x.isActive ? x.exports : await x.activate()).getAPI(1);
      await Promise.all(api.repositories.map((r) => r.status().catch(() => {})));
    },
  };
  return { messages, stale: files.stale, hello() { dirty(true); where(0); } };
};
