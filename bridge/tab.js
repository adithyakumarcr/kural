// Tab completion (moved from 1.x lib/tab/completion.js): grey text while you type, and where you put the cursor. The host
// asks the model on this computer or Claude Haiku; it refuses secret files and when Tab completion is off.
const vscode = require("vscode");
const { pathOf } = require("./paths");

// Claude costs and takes long: wait for a pause. The model on this computer is asked at once.
const DEBOUNCE = 150, LOCAL = 15;
// The cursor was put somewhere and rests there: longer than between two clicks or two presses of an arrow. A question to
// Claude costs something, so he must really stay.
const REST = { local: 200, claude: 700 }, PLACED = "placed";
const ENDS = /^\s*(\*\/|-->)?[\s)\]}"'`;:,]*$/;       // what may stand between the cursor and the end of the line: nothing, or what only closes
const LETTER = /[\p{L}\p{N}_$]/u;

/** The editor closes a bracket or a quote as soon as he types it. Where does this text close the same ones, in this order? The place of the last, or -1. */
function closed(text, own) {
  let i = 0, depth = 0;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (!depth && c === own[i]) { if (++i === own.length) return k; } else if ("([{".includes(c)) depth++; else if (")]}".includes(c)) { if (!depth--) return -1; }
  }
  return -1;
}

module.exports = (context, ai, inline, status, send = () => {}, log = () => {}) => {
  const cache = new Map(), none = new Map(), edited = new Map(), undone = new Map(), around = require("./around")((d) => status.may(d));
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
  let timer = null, open = null;     // open: the question that is being asked: {document, version, position, stop(), again()}
  const put = new vscode.EventEmitter();
  let shown = null;                  // shown: { uri, start, before, after, insert } — typing what it shows keeps the rest up
  /** -> {rest: what is still to come, over: how much behind the cursor it takes the place of} or null */
  function typeThrough(doc, offset, all) {
    if (!shown || shown.uri !== doc.uri.toString() || offset <= shown.start) return null;
    if (all.slice(Math.max(0, shown.start - 300), shown.start) !== shown.before) return null;
    const typed = all.slice(shown.start, offset); if (!shown.insert.startsWith(typed)) return null;
    let rest = shown.insert.slice(typed.length), over = 0; if (!rest.trim()) return null;
    // the ")" that came by itself with his "(" isn't there a second time
    const now = all.slice(offset), own = now.endsWith(shown.after) ? now.slice(0, now.length - shown.after.length) : "", signs = own.replace(/\s/g, "");
    if (signs && /^[)\]}"'`]+$/.test(signs)) { const at = closed(rest, signs); if (at >= 0) { if (/\n/.test(own)) rest = rest.slice(0, at - signs.length + 1).trimEnd(); else over = own.length; } }
    return rest.trim() ? { rest, over } : null;
  }
  const keep = (map, key, v) => { map.set(key, v); if (map.size > 200) map.delete(map.keys().next().value); };
  /** "Nothing fits here" holds until something in the file changes. While he types less time is taken for the answer, so it doesn't count for a click. */
  const nothing = (key, d, placed) => { const n = none.get(key); return n?.version === d.version && (n.placed || !placed); };
  const sleep = (ms, token) => new Promise((done) => { const t = setTimeout(() => done(true), ms); token.onCancellationRequested(() => { clearTimeout(t); done(false); }); });
  /** Asks the host, as long as the cursor stays where it is. When it moves the question is taken back and rests here: VS Code
      doesn't ask a second time for a place it has an answer for, so back at this place it is asked again from here. */
  async function asked(document, position, wait, args, token) {
    for (;;) {
      const stop = new vscode.CancellationTokenSource(), end = token.onCancellationRequested(() => stop.cancel());
      const mine = (open = { document, version: document.version, position, stop: () => stop.cancel(), again: null });
      const r = (!wait || (await sleep(wait, stop.token))) && !stop.token.isCancellationRequested ? await ai.ask("ai.tab", args, stop.token) : null;
      const moved = stop.token.isCancellationRequested && !token.isCancellationRequested; end.dispose(); stop.dispose();
      if (moved) await new Promise((again) => { mine.again = again; token.onCancellationRequested(again); });
      if (!moved || token.isCancellationRequested) { if (open === mine) open = null; return moved ? null : r; }
      wait = 0;
    }
  }
  /** May a suggestion come here by itself, without a key? One cursor in a file of the project that he can write in, at the end of
      what stands there. Not in a comparison, nor for a screen reader, which would read it out at every step. */
  function place(editor) {
    const d = editor.document, s = editor.selections, at = s[0]?.active;
    if (s.length !== 1 || !s[0].isEmpty || editor !== vscode.window.activeTextEditor || d.uri.scheme !== "file" || !pathOf(d.uri) || !vscode.workspace.isTrusted || inline.busy() || !status.may(d)) return null;
    if (vscode.window.tabGroups?.activeTabGroup?.activeTab?.input instanceof (vscode.TabInputTextDiff || class {})) return null;
    if (vscode.workspace.getConfiguration("editor").get("accessibilitySupport") === "on") return null;
    if (editor.visibleRanges?.length && !editor.visibleRanges.some((r) => at.line >= r.start.line && at.line <= r.end.line)) return null;
    return ENDS.test(d.lineAt(at.line).text.slice(at.character)) ? at : null;
  }
  const same = (d, at) => open && open.document === d && open.version === d.version && open.position.isEqual(at);
  function rest(editor) {
    clearTimeout(timer); timer = null; if (!place(editor)) return;
    timer = setTimeout(() => {
      timer = null; const at = place(editor); if (!at) return;
      if (same(editor.document, at)) return open.again?.();
      put.fire({ data: PLACED });      // VS Code asks the provider for the place of the cursor, unless its own list is open or the file is read-only
    }, local() ? REST.local : REST.claude);
  }
  /** A file comes to the front, or he comes back to it: the cursor is where he left it, which counts as put there. */
  const back = (editor) => { if (editor && vscode.window.state?.focused) rest(editor); };
  // Text in the middle of a line only shows when the suggestion covers the rest of it: "cursor → end" := suggestion + rest.
  function item(document, position, insert, over = 0) {
    const end = document.lineAt(position.line).range.end, rest = document.getText(new vscode.Range(position, end)).slice(over); if (over) return new vscode.InlineCompletionItem(insert + rest, new vscode.Range(position, end));
    return new vscode.InlineCompletionItem(insert + (rest && !rest.trim() && insert.startsWith(rest) ? "" : rest), new vscode.Range(position, rest ? end : position));
  }

  // VS Code waits by itself before it asks, 50 ms and more: not here (a proposal of its own, so without it the old way)
  const register = (p) => {
    try { return vscode.languages.registerInlineCompletionItemProvider({ scheme: "file" }, p, { debounceDelayMs: 0 }); }
    catch (e) { log(`tab: VS Code keeps its own wait: ${e.message}`); return vscode.languages.registerInlineCompletionItemProvider({ scheme: "file" }, p); }
  };
  context.subscriptions.push(
    register({
      onDidChange: put.event,
      async provideInlineCompletionItems(document, position, ctx, token) {
        const began = performance.now(), placed = ctx.changeHint?.data === PLACED, typing = !placed && ctx.triggerKind === vscode.InlineCompletionTriggerKind.Automatic;
        const path = pathOf(document.uri); if (!path || inline.busy() || !vscode.workspace.isTrusted || !status.may(document)) return [];
        if (typing && undone.get(document.uri.toString()) === document.version) return [];      // he takes something back: nothing new now
        const offset = document.offsetAt(position), all = document.getText();
        if (typing && LETTER.test(all[offset - 1] || "") && LETTER.test(all[offset] || "")) return [];      // in the middle of a word: it would only tear it apart
        const key = `${document.uri}\0${all.slice(Math.max(0, offset - 300), offset)}\0${all.slice(offset, offset + 200)}`;
        if (cache.has(key)) return [item(document, position, cache.get(key))];
        if (nothing(key, document, placed) && ctx.triggerKind === vscode.InlineCompletionTriggerKind.Automatic) return [];
        const rest = typeThrough(document, offset, all); if (rest) return [item(document, position, rest.rest, rest.over)];
        if (!all.slice(0, offset).trim()) return [];
        const a = local() ? around.at(document, position) : { before: all.slice(Math.max(0, offset - 3000), offset), after: all.slice(offset, offset + 1000) };
        const r = await asked(document, position, typing ? pause() : 0, { path, ...a, ...(placed ? { calm: true } : {}) }, token);
        if (!r?.ok || token.isCancellationRequested) return [];
        const insert = String(r.v?.text || "").trim() ? r.v.text : "";
        if (!insert) { keep(none, key, { version: document.version, placed }); return []; }
        keep(cache, key, insert);
        shown = { uri: document.uri.toString(), start: offset, before: all.slice(Math.max(0, offset - 300), offset), after: all.slice(offset), insert };
        const typed = edited.get(document.uri.toString());
        log(`tab: ${Math.round(performance.now() - began)} ms${typed > began - 500 ? `, ${Math.round(performance.now() - typed)} ms after the key` : ""}, ${r.v.by === "local" ? "this computer" : "Claude"}`);
        return [item(document, position, insert)];
      },
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (!e.contentChanges.length) return; const uri = e.document.uri.toString();
      edited.set(uri, performance.now()); if (e.reason) undone.set(uri, e.document.version);
      if (e.document.uri.scheme === "file") around.changed(e.document);
    }),
    vscode.workspace.onDidCloseTextDocument((d) => { edited.delete(d.uri.toString()); undone.delete(d.uri.toString()); }),
    ...(vscode.window.onDidChangeActiveTextEditor ? [vscode.window.onDidChangeActiveTextEditor((e) => { clearTimeout(timer); timer = null; warm(e); back(e); })] : []),
    // the keyboard came back into the editor, or a click where the cursor already is: VS Code tells neither, the frame does (app/frame/main.js).
    // Without asking VS Code whether the window is in front: that news may come later than this
    vscode.commands.registerCommand("kuralBridge.here", () => { const e = vscode.window.activeTextEditor; if (e) rest(e); }),
    // where he puts the cursor, with the mouse or the arrows
    vscode.window.onDidChangeTextEditorSelection((e) => {
      clearTimeout(timer); timer = null;
      const ed = e.textEditor, d = ed.document; if (ed !== vscode.window.activeTextEditor) return;
      if (open && open.document === d && open.version === d.version && (e.selections.length > 1 || !e.selections[0].isEmpty || !open.position.isEqual(e.selections[0].active))) open.stop();
      if (e.kind === undefined || e.kind === vscode.TextEditorSelectionChangeKind.Command) return;
      if (performance.now() - (edited.get(d.uri.toString()) ?? -1000) < 150) return;    // that was typing
      if (e.selections.length > 1 || !e.selections[0].isEmpty) return;
      warm(ed); rest(ed);
    }),
    vscode.window.onDidChangeTextEditorVisibleRanges((e) => { if (timer && e.textEditor === vscode.window.activeTextEditor) rest(e.textEditor); }),      // he scrolls: later
    put,
    { dispose: () => { clearTimeout(timer); clearTimeout(warming); } },
  );
  status.onHost?.(() => { cache.clear(); none.clear(); shown = null; warmed = ""; warm(vscode.window.activeTextEditor, 0); back(vscode.window.activeTextEditor); });
};
module.exports.closed = closed;
