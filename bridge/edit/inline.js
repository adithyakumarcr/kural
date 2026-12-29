// Ctrl+K: a small card at the lines, to change them or to ask about them. The card itself is drawn in the workbench
// (patches/kural/0120, card.contribution.ts: `_kural.card`, `_kural.lines`); here is what it does. Claude is asked by the host
// (app/host/quick). A change is shown where it would be: the lines that would go are red, the new ones stand green between
// the lines. The file itself is untouched until Keep, so Auto Save, a shutdown or a crash can never save text nobody has read.
const vscode = require("vscode");
const { pathOf } = require("../paths"), { chipFor } = require("../ask"), { talkNote } = require("./talk"), { diffLines } = require("./diff"), { moved } = require("../marks"), ui = require("../ui");

const MAX = 60000, HINTS = 5, USED = "cardUses";      // after five uses the keys aren't written on the buttons any more
const CHANGED = "These lines changed. Nothing was overwritten.";
const run = (...a) => vscode.commands.executeCommand(...a);

/** The change as what stands between the lines: new ones after a line, and which lines would go. first: its first line, from 1. */
function drawn(was, now, first) {
  const add = [], gone = []; let at = first - 1;      // the lines above
  for (const o of diffLines(was, now)) {
    if (o.op !== "add") { at++; if (o.op === "del") gone.push(at); continue; }
    if (add.at(-1)?.after === at) add.at(-1).lines.push(o.text); else add.push({ key: `new ${add.length}`, after: at, tone: "add", lines: [o.text] });
  }
  return { add, gone };
}

/** The lines he means: the marked ones, an empty line to write on, or the place under the line he is on. */
function linesAt(doc, sel) {
  const line = sel.active.line;
  if (sel.isEmpty) return doc.lineAt(line).isEmptyOrWhitespace ? { from: line + 1, to: line + 1 } : { from: line + 2, to: line + 1 };
  return { from: sel.start.line + 1, to: sel.end.character === 0 && sel.end.line > sel.start.line ? sel.end.line : sel.end.line + 1 };
}

module.exports = (context, { ai, send, hide = () => {}, log = () => {} }) => {
  let c = null, ids = 0, own = false;      // c: the card that is open; own: Keep writes just now
  const tint = vscode.window.createTextEditorDecorationType({ isWholeLine: true, backgroundColor: new vscode.ThemeColor("editor.rangeHighlightBackground") });
  const red = vscode.window.createTextEditorDecorationType({ isWholeLine: true, backgroundColor: new vscode.ThemeColor("diffEditor.removedLineBackground") });
  const eol = (doc) => (doc.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n");
  /** Lines of the file as they are now, both counted from 1. */
  const lines = (doc, from, to) => { const o = []; for (let l = Math.max(1, from); l <= Math.min(doc.lineCount, to); l++) o.push(doc.lineAt(l - 1).text); return o; };
  const text = (x) => lines(x.doc, x.at.from, x.at.to).join("\n");

  function paint() {
    for (const e of vscode.window.visibleTextEditors) {
      const mine = c && e.document === c.doc, whole = (a, b) => new vscode.Range(a - 1, 0, b - 1, 0);
      e.setDecorations(tint, mine && c.state !== "done" && !c.fresh && c.at.to >= c.at.from ? [whole(c.at.from, c.at.to)] : []);
      e.setDecorations(red, mine && c.state === "done" ? c.shown.gone.map((l) => whole(l, l)) : []);
    }
  }
  /** Esc in the code is meant for the card while it stands in that file. A change that waits for his answer has its own keys: it is not lost by an Esc. */
  const esc = () => run("setContext", "kuralBridge.card", !!c && c.state !== "done" && vscode.window.activeTextEditor?.document === c.doc);
  /** Shows the card as it is. more: {words, focus} */
  function show(more) {
    const done = c.state === "done", shown = done ? (c.shown = drawn(c.was.trim() ? c.was.split("\n") : [], c.now, c.at.from)) : null;
    paint(); run("setContext", "kuralBridge.proposal", done); esc();
    run("_kural.lines", "change", done ? { [c.uri]: shown.add } : {});
    return run("_kural.card", {
      id: c.id, uri: c.uri, from: c.at.from, to: c.at.to, state: c.state, kind: c.kind, talk: c.talk.filter((t) => t.a),
      hint: c.talk.length ? "Ask more, or say what to change" : c.fresh ? "What should Kural write here?" : "Change or ask about these lines", main: c.fresh ? "Write" : "Change",
      keys: context.globalState.get(USED, 0) < HINTS, error: c.error, again: !!c.again,
      ...(done ? { added: shown.add.reduce((n, r) => n + r.lines.length, 0), removed: shown.gone.length } : {}), ...more,
    });
  }
  function close(refocus = true) {
    if (!c) return;
    c.stop?.cancel(); c = null; paint(); run("setContext", "kuralBridge.proposal", false); esc();
    run("_kural.lines", "change", {}); return run("_kural.card", null, refocus);
  }
  const wrong = (why, again = null, more) => { Object.assign(c, { state: "ask", error: why, again }); show(more); };

  async function open() {
    const ed = vscode.window.activeTextEditor; if (!ed) return;
    const doc = ed.document, uri = doc.uri.toString();
    // a change that works or waits for his answer: there first
    if (c && c.state !== "ask") {
      if (c.uri === uri) return show({ focus: true });
      // he looks at another file: what he types on is meant for that one, and its Enter must not be the Keep of a change he doesn't see
      const was = c, a = was.state !== "done" ? "Show it" : await wait(was); if (!a) return;
      if (a !== "Show it") { if (c === was) close(); return open(); }
      if (c === was) { await vscode.window.showTextDocument(c.doc, { preview: false }); show({ focus: true }); } return;
    }
    if (!pathOf(doc.uri)) return void ui.say("Open a file of the project first.");
    if (!vscode.workspace.isTrusted) return void ui.say("Trust this folder first.");
    const at = linesAt(doc, ed.selection);
    if (c && c.uri === uri && c.at.from === at.from && c.at.to === at.to) return show({ focus: true });
    const had = !!c;
    // what he typed comes along to the other lines
    c = { id: ++ids, uri, doc, path: pathOf(doc.uri), at, fresh: ed.selection.isEmpty, state: "ask", kind: "", talk: [], error: "", again: null, stop: null, was: "", now: null };
    await show({ focus: true, ...(had ? {} : { words: "" }) }); hide();      // only now: VS Code forgets such a wish when the keyboard leaves the file
  }

  const wait = (x) => ui.ask(`A change is waiting in ${x.path.split("/").pop()}.`, "Show it", "Let it go");
  /** Its file is in no tab any more. VS Code itself may keep the text for minutes, so the tabs count. */
  const shut = () => !vscode.window.tabGroups.all.some((g) => g.tabs.some((t) => [t.input?.uri, t.input?.modified].some((u) => u?.toString() === c.uri)));
  /** Its file was closed. A change nobody has answered can come back. */
  async function gone() {
    const was = c, waits = c.state === "done"; close(false);
    if (!waits || (await wait(was)) !== "Show it" || c) return;
    const doc = await vscode.workspace.openTextDocument(was.doc.uri); await vscode.window.showTextDocument(doc);
    c = { ...was, doc, id: ++ids }; if (text(c) !== c.was) return wrong(CHANGED, () => change(was.words), { words: was.words, focus: true });
    show({ words: was.words, focus: true });
  }
  /** Asks the host. -> its answer, or null when he stopped it or closed the card. */
  async function ask(kind, args) {
    const me = c, stop = new vscode.CancellationTokenSource(); Object.assign(c, { state: "work", kind, error: "", again: null, stop }); show();
    await context.globalState.update(USED, context.globalState.get(USED, 0) + 1);
    const r = await ai.ask("ai.edit", { path: c.path, ...args }, stop.token);
    if (c !== me || stop.token.isCancellationRequested) return null;
    c.stop = null; return r || { ok: false, t: "Nothing was changed." };
  }
  async function change(words, more = false) {
    if (!c || c.state === "work" || !(words = words.trim())) return;
    const { doc, at } = c, was = text(c); if (was.length > MAX) return wrong("That is too much at once. Mark fewer lines.");
    Object.assign(c, { words, was });
    const r = await ask("change", { text: was.trim() ? was : "", before: lines(doc, at.from - 80, at.from - 1).join("\n"), after: lines(doc, at.to + 1, at.to + 40).join("\n"), words: talkNote(c.talk) + words + (more ? "\nWrite it differently from your last suggestion." : "") });
    if (!r) return;
    const again = () => change(words, more); if (!r.ok) return wrong(r.t || "Nothing was changed.", r.never ? null : again);
    if (text(c) !== was) return wrong(CHANGED, again);
    c.now = String(r.v.text).replace(/\r?\n$/, "").split(/\r?\n/);
    if (c.at.to >= c.at.from && c.now.join("\n") === was) return wrong("Claude would change nothing here.", () => change(words, true));
    c.state = "done"; show(); log("Ctrl K: a change is shown, the file is as it was");
  }
  async function question(words) {
    if (!c || c.state !== "ask") return;
    const { doc, at } = c, q = words.trim() || "Explain this.", region = c.fresh ? { from: Math.min(at.from, at.to), to: Math.min(at.from, at.to) } : at;
    const r = await ask("ask", { say: true, text: lines(doc, region.from, region.to).join("\n").slice(0, MAX), before: lines(doc, region.from - 40, region.from - 1).join("\n"), after: lines(doc, region.to + 1, region.to + 20).join("\n"), words: talkNote(c.talk) + q });
    if (!r) return;
    const a = r.ok && r.v?.t?.trim(); if (!a) return wrong(r.t || "No answer came back.", r.never ? null : () => question(words));
    c.talk.push({ q, a }); c.state = "ask"; show({ words: "" });
  }
  async function keep() {
    if (c?.state !== "done") return;
    const { doc, at, now } = c, nl = eol(doc); if (doc.isClosed) return close();
    if (text(c) !== c.was) return wrong(CHANGED, () => change(c.words));
    const e = new vscode.WorkspaceEdit(), last = c.fresh && at.to >= at.from && at.to === doc.lineCount && doc.lineCount > 1, put = now.join(nl) + (last ? nl : "");      // the empty line at the end of a file stays one
    if (at.to >= at.from) e.replace(doc.uri, new vscode.Range(at.from - 1, 0, at.to - 1, doc.lineAt(at.to - 1).text.length), put);
    else if (at.from <= doc.lineCount) e.insert(doc.uri, new vscode.Position(at.from - 1, 0), put + nl);
    else e.insert(doc.uri, doc.lineAt(doc.lineCount - 1).range.end, nl + put);
    let ok = false; own = true; try { ok = await vscode.workspace.applyEdit(e); } finally { own = false; }
    if (ok) return close();
    ui.say("This file can’t be changed.");      // the change is still there to look at
  }
  function stop() { if (c?.state !== "work") return; c.stop?.cancel(); Object.assign(c, { state: "ask", stop: null }); show({ focus: true }); }
  const again = () => { if (c?.state === "done") return change(c.words, true); if (c?.state === "ask" && c.again) return c.again(); };
  /** The lines and his words go into the box of the chat; he sends them himself. */
  function toChat(words) {
    if (c?.state !== "ask") return;
    const { doc, at } = c, chip = chipFor(doc, c.fresh ? undefined : new vscode.Range(at.from - 1, 0, at.to - 1, doc.lineAt(at.to - 1).text.length));
    if (!chip || !send("draft", { chips: [chip], ...(words.trim() ? { text: words.trim() } : {}) })) return wrong("Kural isn’t connected.");
    close(false);
  }
  // the second key of Ctrl+K Ctrl+C and its like, while the card is empty
  async function chord(command) { if (typeof command !== "string") return; close(false); await run("workbench.action.focusActiveEditorGroup"); await run(command); }

  const did = { change, ask: question, chat: toChat, close: () => close(), stop, keep, undo: () => close(), again };
  const cmd = (name, f) => vscode.commands.registerCommand(`kuralBridge.${name}`, f), waits = (f) => () => (c?.state === "done" ? f() : undefined);
  context.subscriptions.push(tint, red, { dispose: () => close(false) },
    cmd("edit", open), cmd("edit.chord", chord), cmd("edit.did", (what, words) => did[what]?.(String(words ?? ""))),
    cmd("accept", waits(keep)), cmd("reject", waits(() => close())), cmd("retry", waits(again)), cmd("edit.leave", () => (c?.state === "work" ? stop() : c?.state === "ask" ? close() : undefined)), vscode.window.onDidChangeActiveTextEditor(esc),
    vscode.window.onDidChangeVisibleTextEditors(paint),
    vscode.workspace.onDidCloseTextDocument((doc) => { if (c?.doc === doc) gone(); }),
    vscode.window.tabGroups.onDidChangeTabs((e) => { if (c && e.closed.length && shut()) gone(); }),
    // the card stays with its lines while he types elsewhere
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (!c || own || e.document !== c.doc || !e.contentChanges.length) return;
      const { from, to } = c.at;
      for (const x of [...e.contentChanges].sort((a, b) => b.range.start.line - a.range.start.line)) c.at = moved(c.at, x);
      if (c.state === "done" && text(c) !== c.was) { const { words } = c; return wrong(CHANGED, () => change(words)); }
      if (c.at.from !== from || c.at.to !== to) show();
    }),
  );
  return { busy: () => !!c && c.state !== "ask", open: () => !!c };
};
Object.assign(module.exports, { drawn, linesAt });
