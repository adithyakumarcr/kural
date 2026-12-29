// Tab completion where he puts the cursor: when it is asked, when not, and what a move does to a question that is still open.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
class Position { constructor(line, character) { Object.assign(this, { line, character }); } isEqual(p) { return p.line === this.line && p.character === this.character; } }
class Range { constructor(start, end) { Object.assign(this, { start, end }); } }
class TabInputTextDiff {}
class EventEmitter { constructor() { this.l = []; this.event = (f) => { this.l.push(f); return { dispose() {} }; }; } fire(x) { for (const f of this.l) f(x); } dispose() {} }
class CancellationTokenSource { constructor() { const l = []; this.token = { isCancellationRequested: false, onCancellationRequested: (f) => { l.push(f); return { dispose() { l.splice(l.indexOf(f), 1); } }; } }; this.cancel = () => { if (this.token.isCancellationRequested) return; this.token.isCancellationRequested = true; for (const f of [...l]) f(); }; } dispose() {} }
const on = {}, listen = (n) => (f) => { on[n] = f; return { dispose() {} }; }; let provider = null, reader = "auto";
const vscode = {
  Position, Range, EventEmitter, CancellationTokenSource, TabInputTextDiff, InlineCompletionItem: class { constructor(t, r) { this.insertText = t; this.range = r; } }, InlineCompletionTriggerKind: { Invoke: 0, Automatic: 1 }, TextEditorSelectionChangeKind: { Keyboard: 1, Mouse: 2, Command: 3 },
  languages: { registerInlineCompletionItemProvider: (_, p) => { provider = p; return { dispose() {} }; } },
  workspace: { isTrusted: true, textDocuments: [], getConfiguration: () => ({ get: () => reader }), onDidChangeTextDocument: listen("changed"), onDidCloseTextDocument: listen("closed") },
  commands: { registerCommand: (n, f) => { on[n] = f; return { dispose() {} }; } },
  window: { tabGroups: { activeTabGroup: { activeTab: {} } }, state: { focused: true }, onDidChangeActiveTextEditor: listen("editor"), onDidChangeTextEditorSelection: listen("selection"), onDidChangeTextEditorVisibleRanges: listen("scroll") },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? vscode : /\/paths$/.test(n) ? { pathOf: (u) => u.fsPath.slice(1) } : load.call(this, n, ...a); };
const tab = require("../tab");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function open(text, engine = "local") {
  const asked = [], fired = []; reader = "auto";
  const d = { uri: { scheme: "file", fsPath: "/r/a.py", toString: () => "file:///r/a.py" }, languageId: "python", version: 1, text, getText: (r) => (r ? d.text.split("\n")[r.start.line].slice(r.start.character, r.end.character) : d.text), offsetAt: (p) => d.text.split("\n").slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.character, lineAt: (n) => ({ text: d.text.split("\n")[n], range: { end: new Position(n, d.text.split("\n")[n].length) } }) };
  const ed = { document: d, selections: [], get selection() { return ed.selections[0]; }, visibleRanges: [new Range(new Position(0, 0), new Position(50, 0))] }; vscode.window.activeTextEditor = ed; vscode.window.tabGroups.activeTabGroup.activeTab = {};
  const ai = { ask: (n, a, token) => new Promise((done) => { const q = { ...a, token, done: (t) => done({ ok: true, v: { text: t, by: engine } }) }; asked.push(q); token.onCancellationRequested(() => done(null)); }) };
  tab({ subscriptions: [] }, ai, { busy: () => false }, { may: () => true, engine: () => engine, onHost() {} });
  provider.onDidChange((x) => fired.push(x));
  /** The cursor goes there (a program: kind undefined); kind 2 = mouse, 1 = keyboard. */
  const put = (line, character, kind = 2, more) => { if (kind === "program") kind = undefined; const at = new Position(line, character); ed.selections = more || [{ active: at, isEmpty: true }]; on.selection({ textEditor: ed, selections: ed.selections, kind }); return at; };
  /** What VS Code does when the provider says that something is new. */
  const provide = (at, placed = true, src = new CancellationTokenSource()) => Object.assign(provider.provideInlineCompletionItems(d, at, { triggerKind: 1, ...(placed ? { changeHint: fired.at(-1) } : {}) }, src.token), { src });
  return { d, ed, asked, fired, put, provide };
}
const PY = "import os\n\ndef f(a, b):\n    return max()\n# area\n";

test("a click asks after a rest: on an empty line, at the end of a line, before a closing bracket; not in the middle of words", async () => {
  const k = open(PY);
  for (const [line, ch] of [[1, 0], [0, 9], [3, 15], [4, 6], [5, 0]]) { const n = k.fired.length; k.put(line, ch); assert.equal(k.fired.length, n, "not at once"); await wait(260); assert.equal(k.fired.length, n + 1, `${line}:${ch}`); }
  const n = k.fired.length; k.put(0, 3); await wait(260); assert.equal(k.fired.length, n);
  const p = k.provide(k.put(3, 15)); await wait(5); assert.equal(k.asked[0].calm, true); k.asked[0].done("a, b"); assert.equal((await p)[0].insertText, "a, b)");
  assert.equal((await k.provide(new Position(3, 15)))[0].insertText, "a, b)", "known already"); assert.equal(k.asked.length, 1);
});
test("only passing through, selecting, scrolling, several cursors, a comparison, a screen reader: nothing", async () => {
  const k = open(PY);
  for (let i = 0; i < 6; i++) { k.put(i % 2 ? 1 : 5, 0, 1); await wait(60); } assert.equal(k.fired.length, 0, "passing through");
  k.put(1, 0); await wait(100); k.put(1, 0, 2, [{ active: new Position(3, 0), isEmpty: false }]); await wait(260); assert.equal(k.fired.length, 0, "a selection");
  k.put(1, 0, 2, [{ active: new Position(1, 0), isEmpty: true }, { active: new Position(5, 0), isEmpty: true }]); await wait(260); assert.equal(k.fired.length, 0, "two cursors");
  k.put(1, 0); await wait(120); on.scroll({ textEditor: k.ed }); await wait(120); assert.equal(k.fired.length, 0, "scrolling puts it off"); await wait(160); assert.equal(k.fired.length, 1);
  k.put(5, 0, "program"); await wait(260); assert.equal(k.fired.length, 1, "a program moved it");
  vscode.window.tabGroups.activeTabGroup.activeTab = { input: new TabInputTextDiff() }; k.put(5, 0); await wait(260); assert.equal(k.fired.length, 1, "a comparison"); vscode.window.tabGroups.activeTabGroup.activeTab = {};
  reader = "on"; k.put(1, 0); await wait(260); assert.equal(k.fired.length, 1, "a screen reader");
});
test("a file that comes to the front, or that he comes back to: the cursor is there already, that is enough; not while the window is behind another", async () => {
  const k = open(PY); k.ed.selections = [{ active: new Position(5, 0), isEmpty: true }]; const state = (focused) => (vscode.window.state = { focused }), here = () => on["kuralBridge.here"]();
  on.editor(k.ed); await wait(260); assert.equal(k.fired.length, 1);
  state(false); on.editor(k.ed); await wait(260); assert.equal(k.fired.length, 1, "in another window"); here(); await wait(260); assert.equal(k.fired.length, 2, "back from the chat: the frame knows it before VS Code does"); state(true);
  k.ed.selections = [{ active: new Position(0, 3), isEmpty: true }]; here(); await wait(260); assert.equal(k.fired.length, 2, "in a word");
});
test("a move takes the question back, and back at the same place it is asked again", async () => {
  const k = open(PY), p = k.provide(k.put(5, 0)); await wait(230); assert.equal(k.asked.length, 1); const n = k.fired.length;
  k.put(3, 4, 1); assert.equal(k.asked[0].token.isCancellationRequested, true); await wait(230); assert.equal(k.asked.length, 1);
  k.put(5, 0, 1); await wait(230); assert.equal(k.fired.length, n, "VS Code wouldn't ask twice for this place"); assert.equal(k.asked.length, 2); k.asked[1].done("x = 1"); assert.equal((await p)[0].insertText, "x = 1");
  // he types: VS Code takes its own question back, and with it Kural's
  const q = k.provide(k.put(4, 6)); await wait(40); q.src.cancel(); assert.deepEqual(await q, []); assert.equal(k.asked[2].token.isCancellationRequested, true);
});
test("with Claude a click asks only after a longer rest, and an empty answer is remembered; undo brings nothing new", async () => {
  const k = open(PY, "claude"); k.put(5, 0); await wait(400); assert.equal(k.fired.length, 0); await wait(400); assert.equal(k.fired.length, 1);
  const p = k.provide(new Position(5, 0)); await wait(5); k.asked[0].done(""); assert.deepEqual(await p, []); assert.deepEqual(await k.provide(new Position(5, 0)), []); assert.equal(k.asked.length, 1);
  // "nothing" holds for the file as it is; his own key (Invoke) and a change ask again, and what was too short while he typed doesn't count for a click
  const own = provider.provideInlineCompletionItems(k.d, new Position(5, 0), { triggerKind: 0 }, new CancellationTokenSource().token); await wait(5); assert.equal(k.asked.length, 2); k.asked[1].done(""); await own;
  const t = k.provide(new Position(4, 6), false); await wait(170); k.asked[2].done(""); await t; assert.deepEqual(await k.provide(new Position(4, 6), false), []); assert.equal(k.asked.length, 3); k.provide(k.put(4, 6)); await wait(5); assert.equal(k.asked.length, 4); k.asked[3].done(""); k.asked.length = 1;
  k.d.version = 2; on.changed({ document: k.d, contentChanges: [{}], reason: 1 }); assert.deepEqual(await k.provide(new Position(3, 15), false), []); assert.equal(k.asked.length, 1);
  k.d.version = 3; on.changed({ document: k.d, contentChanges: [{}] }); k.provide(new Position(3, 15), false); await wait(100); assert.equal(k.asked.length, 1); await wait(80); assert.equal(k.asked.length, 2, "typing: after a pause");
});
test("he types on into the suggestion: the bracket the editor closes by itself isn't there a second time", async () => {
  const { closed } = require("../tab"); assert.equal(closed("'area', area(10, 20));", ")"), 20); assert.equal(closed("area', x(1));", "')"), 11); assert.equal(closed("f(1)", ")"), -1); assert.equal(closed("\n  return x;\n}", "}"), 13);
  const type = async (k, line, character, text) => { k.d.text = text; k.d.version++; on.changed({ document: k.d, contentChanges: [{}] }); return (await k.provide(new Position(line, character), false))[0]; };
  const start = async (text, at, insert) => { const k = open(text), p = new Position(0, at), r = k.provide(p); await wait(40); k.asked.at(-1).done(insert); assert.ok((await r)[0].insertText.startsWith(insert)); return k; };
  // console.log + "(" -> "()": the whole rest of the line is replaced
  let k = await start("console.log", 11, "('area', area(10, 20));"), i = await type(k, 0, 12, "console.log()"); assert.equal(i.insertText, "'area', area(10, 20));"); assert.deepEqual([i.range.start.character, i.range.end.character], [12, 13]);
  i = await type(k, 0, 13, "console.log('')"); assert.equal(i.insertText, "area', area(10, 20));"); assert.equal(i.range.end.character, 15);
  // a "{" and Enter: the "}" stands on its own line already
  k = await start("if (x) ", 7, "{\n  go();\n}"); i = await type(k, 0, 8, "if (x) {}"); assert.equal(i.insertText, "\n  go();\n}"); assert.equal(i.range.end.character, 9);
  i = await type(k, 1, 2, "if (x) {\n  \n}"); assert.equal(i.insertText, "go();");
  // a bracket that was there before stays
  k = await start("f()", 2, "a, b"); i = await type(k, 0, 3, "f(a)"); assert.equal(i.insertText, ", b)"); assert.equal(i.range.end.character, 4);
});

test("typing in the middle of a word asks nothing: a suggestion would only tear the word apart; in front of a word it does", async () => {
  const k = open("const rate = 2;"); assert.deepEqual(await k.provide(new Position(0, 2), false), []); assert.equal(k.asked.length, 0);
  k.provide(new Position(0, 6), false); await wait(40); assert.equal(k.asked.length, 1);
});
