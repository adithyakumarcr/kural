// Tab completion (moved from 1.x lib/tab/completion.js): grey text while you type and when you put the cursor at the end of
// a line. The host asks the model on this computer or Claude Haiku; it refuses secret files and when Tab completion is off.
const vscode = require("vscode");
const { pathOf } = require("./paths");

// Claude costs and takes long: wait for a pause. The model on this computer is asked at once.
const DEBOUNCE = 150, LOCAL = 15;

module.exports = (context, ai, inline, status, send = () => {}, log = () => {}) => {
  const cache = new Map(), edited = new Map(), around = require("./around")((d) => status.may(d));
  const local = () => status.engine?.() === "local", pause = () => (local() ? LOCAL : DEBOUNCE);
  let warmed = "", warming = null;
  /** Lets the model on this computer read the file he is in, before he types. */
  function warm(editor, ms = 120) {
    clearTimeout(warming);
    warming = setTimeout(() => {
      const d = editor?.document, path = d && d.uri.scheme === "file" ? pathOf(d.uri) : "";
      if (!path || !local() || !vscode.workspace.isTrusted || !status.may(d) || d.languageId === "plaintext") return;
      const a = around.at(d, editor.selection.active), key = `${path}\0${a.top}\0${a.before.slice(0, 200)}\0${JSON.stringify(a.others)}`;
      if (key === warmed) return; warmed = key;
      send("ai.warm", { path, ...a });
    }, ms);
  }
  let shown = null, timer = null;    // shown: { uri, start, before, insert } — typing what it shows keeps the rest up
  function typeThrough(doc, offset, all) {
    if (!shown || shown.uri !== doc.uri.toString() || offset <= shown.start) return null;
    if (all.slice(Math.max(0, shown.start - 300), shown.start) !== shown.before) return null;
    const typed = all.slice(shown.start, offset); if (!shown.insert.startsWith(typed)) return null;
    const rest = shown.insert.slice(typed.length); return rest.trim() ? rest : null;
  }
  const sleep = (ms, token) => new Promise((done) => { const t = setTimeout(() => done(true), ms); token.onCancellationRequested(() => { clearTimeout(t); done(false); }); });
  // Text in the middle of a line only shows when the suggestion covers the rest of it: "cursor → end" := suggestion + rest.
  function item(document, position, insert) {
    const end = document.lineAt(position.line).range.end, rest = document.getText(new vscode.Range(position, end));
    return new vscode.InlineCompletionItem(insert + rest, new vscode.Range(position, rest ? end : position));
  }

  // VS Code waits by itself before it asks, 50 ms and more: not here (a proposal of its own, so without it the old way)
  const register = (p) => {
    try { return vscode.languages.registerInlineCompletionItemProvider({ scheme: "file" }, p, { debounceDelayMs: 0 }); }
    catch (e) { log(`tab: VS Code keeps its own wait: ${e.message}`); return vscode.languages.registerInlineCompletionItemProvider({ scheme: "file" }, p); }
  };
  context.subscriptions.push(
    register({
      async provideInlineCompletionItems(document, position, ctx, token) {
        const began = performance.now();
        const path = pathOf(document.uri); if (!path || inline.busy() || !vscode.workspace.isTrusted || !status.may(document)) return [];
        const offset = document.offsetAt(position), all = document.getText();
        const key = `${document.uri}\0${all.slice(Math.max(0, offset - 300), offset)}\0${all.slice(offset, offset + 200)}`;
        if (cache.has(key)) return [item(document, position, cache.get(key))];
        const rest = typeThrough(document, offset, all); if (rest) return [item(document, position, rest)];
        if (ctx.triggerKind === vscode.InlineCompletionTriggerKind.Automatic && !(await sleep(pause(), token))) return [];
        if (!all.slice(0, offset).trim()) return [];
        const a = local() ? around.at(document, position) : { before: all.slice(Math.max(0, offset - 3000), offset), after: all.slice(offset, offset + 1000) };
        const r = await ai.ask("ai.tab", { path, ...a }, token);
        const insert = r?.ok ? String(r.v?.text || "") : "";
        if (token.isCancellationRequested || !insert.trim()) return [];
        cache.set(key, insert); if (cache.size > 200) cache.delete(cache.keys().next().value);
        shown = { uri: document.uri.toString(), start: offset, before: all.slice(Math.max(0, offset - 300), offset), insert };
        const typed = edited.get(document.uri.toString());
        log(`tab: ${Math.round(performance.now() - began)} ms${typed > began - 500 ? `, ${Math.round(performance.now() - typed)} ms after the key` : ""}, ${r.v.by === "local" ? "this computer" : "Claude"}`);
        return [item(document, position, insert)];
      },
    }),
    // also when you click to the end of a line, an empty line, or before closing brackets
    vscode.workspace.onDidChangeTextDocument((e) => { edited.set(e.document.uri.toString(), performance.now()); if (e.document.uri.scheme === "file") around.changed(e.document); }),
    ...(vscode.window.onDidChangeActiveTextEditor ? [vscode.window.onDidChangeActiveTextEditor((e) => warm(e))] : []),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      clearTimeout(timer);
      if (e.kind === undefined || e.kind === vscode.TextEditorSelectionChangeKind.Command) return;
      if (performance.now() - (edited.get(e.textEditor.document.uri.toString()) ?? -1000) < 150) return;    // that was typing
      const s = e.selections[0]; if (!s?.isEmpty || e.selections.length > 1) return;
      warm(e.textEditor);
      if (!/^[\s)\]}"'`;:,]*$/.test(e.textEditor.document.lineAt(s.active.line).text.slice(s.active.character))) return;
      timer = setTimeout(() => { if (vscode.window.activeTextEditor === e.textEditor) vscode.commands.executeCommand("editor.action.inlineSuggest.trigger"); }, pause() + 80);
    }),
    { dispose: () => { clearTimeout(timer); clearTimeout(warming); } },
  );
  status.onHost?.(() => { cache.clear(); shown = null; warmed = ""; warm(vscode.window.activeTextEditor, 0); });
};
