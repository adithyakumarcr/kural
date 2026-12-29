// Ctrl+K: what the card does with his words, the file and the host's answers. The card itself is drawn in the workbench.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");

class Position { constructor(line, character) { Object.assign(this, { line, character }); } }
class Range { constructor(a, b, c, d) { [this.start, this.end] = a instanceof Position ? [a, b] : [new Position(a, b), new Position(c, d)]; this.isEmpty = this.start.line === this.end.line && this.start.character === this.end.character; } }
const cmds = {}, ran = [], on = {}, told = [], listen = (n) => (f) => { on[n] = f; return { dispose() {} }; };
let card = null, rows = {}, refused = false, answer_, tabs = [];      // answer_: what he answers to a question
const vscode = {
  Position, Range, ThemeColor: class {}, EndOfLine: { LF: 1, CRLF: 2 }, OverviewRulerLane: { Right: 4 }, Uri: { parse: (s) => ({ toString: () => s }) }, EventEmitter: class {},
  CancellationTokenSource: class { constructor() { this.token = { isCancellationRequested: false }; } cancel() { this.token.isCancellationRequested = true; } },
  WorkspaceEdit: class { constructor() { this.l = []; } replace(u, r, t) { this.l.push([r, t]); } insert(u, p, t) { this.l.push([new Range(p, p), t]); } },
  commands: { registerCommand: (id, f) => { cmds[id] = f; return { dispose() {} }; }, executeCommand: async (id, ...a) => { ran.push([id, ...a]); if (id === "_kural.card") card = a[0]; if (id === "_kural.lines") rows = a[1]; } },
  window: { createTextEditorDecorationType: () => ({ dispose() {} }), visibleTextEditors: [], onDidChangeVisibleTextEditors: listen("editors"), onDidChangeActiveTextEditor: listen("active"), showInformationMessage: async (t) => { told.push(t); }, showWarningMessage: async (t) => { told.push(t); return answer_; }, tabGroups: { get all() { return [{ tabs }]; }, onDidChangeTabs: listen("tabs") }, showTextDocument: async (d) => ran.push(["show", d.uri.toString()]) },
  workspace: { isTrusted: true, onDidCloseTextDocument: listen("closed"), onDidChangeTextDocument: listen("changed"), applyEdit: async (e) => { if (refused) return false; for (const [r, t] of e.l) vscode.window.activeTextEditor.document.put(r, t); return true; } },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? vscode : /\/paths$/.test(n) ? { pathOf: (u) => (/^file:/.test(String(u)) ? String(u).slice(8) : ""), uriOf: (p) => p } : load.call(this, n, ...a); };
const inline = require("../edit/inline"), { drawn, linesAt } = inline;

function file(name, text, crlf) {
  const d = { uri: { scheme: "file", toString: () => `file:///${name}` }, eol: crlf ? 2 : 1, isClosed: false, l: text.split("\n"),
    get lineCount() { return d.l.length; }, getText: (r) => (r ? d.l.slice(r.start.line, r.end.line + 1).join("\n") : d.l.join(crlf ? "\r\n" : "\n")),
    lineAt: (n) => ({ text: d.l[n], isEmptyOrWhitespace: !d.l[n].trim(), range: new Range(n, 0, n, d.l[n].length) }),
    put(r, t) {
      d.l.splice(r.start.line, r.end.line - r.start.line + 1, ...(d.l[r.start.line].slice(0, r.start.character) + t.replace(/\r\n/g, "\n") + d.l[r.end.line].slice(r.end.character)).split("\n"));
      on.changed({ document: d, contentChanges: [{ range: r, text: t }] });
    } };
  return d;
}
const editor = (document, a, b, c = a, e = b) => (vscode.window.activeTextEditor = { document, setDecorations() {}, selection: Object.assign(new Range(a, b, c, e), { active: new Position(c, e) }) });
const tick = () => new Promise((r) => setTimeout(r, 1)), did = (what, words = "") => cmds["kuralBridge.edit.did"](what, words);
function start(answer) {
  const asked = [], sent = [], store = {}; card = null; rows = {}; ran.length = told.length = 0; refused = false;
  const context = { subscriptions: [], globalState: { get: (k, d) => store[k] ?? d, update: async (k, v) => { store[k] = v; } } };
  const x = inline(context, { ai: { ask: async (n, a, token) => { asked.push({ ...a, token }); return answer(a, asked.length); } }, send: (n, a) => { sent.push([n, a]); return true; } });
  return { asked, sent, ...x };
}
const says = (text) => () => ({ ok: true, v: { text } });

test("the new lines stand after the ones that go, and the lines are counted in the file", () => {
  assert.deepEqual(drawn(["a", "b", "c"], ["a", "B", "B2", "c", "d"], 10), { gone: [11], add: [{ key: "new 0", after: 11, tone: "add", lines: ["B", "B2"] }, { key: "new 1", after: 12, tone: "add", lines: ["d"] }] });
  assert.deepEqual(drawn([], ["x"], 5), { gone: [], add: [{ key: "new 0", after: 4, tone: "add", lines: ["x"] }] });
});
test("which lines he means", () => {
  const d = file("a.py", "one\n\nthree"), at = (...a) => linesAt(d, editor(d, ...a).selection);
  assert.deepEqual([at(0, 1, 2, 2), at(0, 0, 1, 0), at(1, 0), at(0, 2)], [{ from: 1, to: 3 }, { from: 1, to: 1 }, { from: 2, to: 2 }, { from: 2, to: 1 }]);
});
test("a change is only shown, and Keep writes these lines and no others", async () => {
  const k = start(says("B\n")), d = file("a.py", "a\nb\nc"); editor(d, 1, 0, 1, 1);
  await cmds["kuralBridge.edit"](); assert.equal(card.state, "ask"); assert.equal(card.words, ""); assert.equal(k.busy(), false);
  did("change", " make it big "); await tick();
  assert.deepEqual([card.state, card.added, card.removed, k.busy()], ["done", 1, 1, true]); assert.equal(k.asked[0].words, "make it big"); assert.equal(k.asked[0].text, "b"); assert.equal(k.asked[0].before, "a"); assert.equal(k.asked[0].after, "c");
  assert.equal(d.getText(), "a\nb\nc"); assert.deepEqual(rows["file:///a.py"][0].lines, ["B"]);
  // he types above it meanwhile: everything moves with the lines
  d.put(new Range(0, 0, 0, 0), "new\n"); assert.equal(card.from, 3); assert.equal(rows["file:///a.py"][0].after, 3);
  await did("keep"); assert.equal(d.getText(), "new\na\nB\nc"); assert.equal(card, null); assert.deepEqual(rows, {});
});
test("typing in the lines themselves drops the change, not what he typed", async () => {
  start(says("B")); const d = file("a.py", "a\nb\nc"); editor(d, 1, 0, 1, 1); await cmds["kuralBridge.edit"](); did("change", "x"); await tick();
  d.put(new Range(1, 1, 1, 1), "!"); assert.equal(card.state, "ask"); assert.match(card.error, /Nothing was overwritten/); assert.equal(card.again, true); assert.deepEqual(rows, {});
  did("again"); await tick(); assert.equal(card.state, "done"); await did("keep"); assert.equal(d.getText(), "a\nB\nc");
});
test("the lines changed while Claude worked: nothing is overwritten", async () => {
  const d = file("a.py", "a\nb"); start(() => { d.put(new Range(1, 0, 1, 1), "mine"); return { ok: true, v: { text: "B" } }; }); editor(d, 1, 0, 1, 1);
  await cmds["kuralBridge.edit"](); did("change", "x"); await tick(); assert.equal(card.state, "ask"); assert.match(card.error, /Nothing was overwritten/); assert.equal(d.getText(), "a\nmine");
});
test("new code on an empty line, under a line and at the end of the file, also with Windows line ends", async () => {
  for (const [text, line, want, crlf] of [["a\n\nc", 1, "a\nx\ny\nc"], ["a\nc", 0, "a\nx\ny\nc"], ["a\nc", 1, "a\nc\nx\ny"], ["a\n", 1, "a\nx\ny\n"], ["a\nc", 0, "a\r\nx\r\ny\r\nc", true]]) {
    start(says("x\ny")); const d = file("a.py", text, crlf); editor(d, line, 0); await cmds["kuralBridge.edit"](); assert.equal(card.main, "Write"); did("change", "w"); await tick(); assert.equal(card.removed, 0); await did("keep"); assert.equal(d.getText(), want);
  }
});
test("an answer stays in the card, the next words know it, and an empty card asks to explain", async () => {
  const k = start((a, n) => ({ ok: true, v: { t: `answer ${n}` } })); editor(file("a.py", "a\nb"), 0, 0, 0, 1); await cmds["kuralBridge.edit"]();
  did("ask", ""); await tick(); assert.deepEqual(card.talk, [{ q: "Explain this.", a: "answer 1" }]); assert.equal(card.words, ""); assert.equal(k.asked[0].say, true);
  did("ask", "why?"); await tick(); assert.match(k.asked[1].words, /answer 1[\s\S]*why\?$/); assert.equal(card.talk.length, 2);
});
test("a failure keeps his words and offers to try again; Stop goes back to them", async () => {
  const k = start((a, n) => (n === 1 ? { ok: false, t: "Claude can’t be reached." } : new Promise(() => {}))); editor(file("a.py", "a"), 0, 0, 0, 1); await cmds["kuralBridge.edit"]();
  did("change", "x"); await tick(); assert.deepEqual([card.state, card.error, card.again, card.words], ["ask", "Claude can’t be reached.", true, undefined]);
  did("again"); await tick(); assert.equal(card.state, "work"); did("stop"); assert.equal(card.state, "ask"); assert.equal(k.asked[1].token.isCancellationRequested, true);
});
test("to the chat, and to other lines with the words he typed", async () => {
  const k = start(says("")), d = file("a.py", "a\nb\nc"); editor(d, 0, 0, 0, 1); await cmds["kuralBridge.edit"](); const { id } = card;
  editor(d, 2, 0, 2, 1); await cmds["kuralBridge.edit"](); assert.notEqual(card.id, id); assert.equal(card.from, 3); assert.equal("words" in card, false);
  did("chat", " look "); assert.equal(k.sent[0][0], "draft"); assert.equal(k.sent[0][1].text, "look"); assert.deepEqual([k.sent[0][1].chips[0].data.from, k.sent[0][1].chips[0].data.to], [3, 3]); assert.equal(card, null);
});
test("a waiting change comes first; a file that can't be written keeps it", async () => {
  start(says("B")); const d = file("a.py", "b"); editor(d, 0, 0, 0, 1); await cmds["kuralBridge.edit"](); did("change", "x"); await tick(); const { id } = card;
  refused = true; await did("keep"); assert.equal(card.state, "done"); assert.equal(told.length, 1);
  const b = file("b.py", "z"); editor(b, 0, 0, 0, 1); answer_ = "Show it"; await cmds["kuralBridge.edit"](); assert.equal(card.id, id); assert.ok(ran.some((r) => r[0] === "show" && r[1] === "file:///a.py"));
  // Esc: all as it was. Let it go: the box opens where he is
  editor(b, 0, 0, 0, 1); answer_ = undefined; ran.length = 0; await cmds["kuralBridge.edit"](); assert.equal(card.id, id); assert.equal(ran.length, 0);
  answer_ = "Let it go"; await cmds["kuralBridge.edit"](); await tick(); assert.deepEqual([card.uri, card.state], ["file:///b.py", "ask"]); assert.equal(d.getText(), "b"); answer_ = undefined;
});
test("the tab with a waiting change is closed: he is asked at once, and it can come back", async () => {
  start(says("B")); const d = file("a.py", "b"), tab = { input: { uri: d.uri } }; tabs = [tab]; editor(d, 0, 0, 0, 1); await cmds["kuralBridge.edit"](); did("change", "x"); await tick(); const load = vscode.workspace.openTextDocument;
  on.tabs({ closed: [{}] }); assert.equal(card.state, "done"); assert.equal(told.length, 0);
  vscode.workspace.openTextDocument = async () => d; answer_ = "Show it"; tabs = []; on.tabs({ closed: [tab] }); assert.equal(card, null); await tick(); assert.deepEqual([told[0], card.state], ["A change is waiting in a.py.", "done"]);
  answer_ = undefined; on.closed(d); assert.equal(card, null); vscode.workspace.openTextDocument = load;
});
test("the second key of Ctrl+K only counts while the card is empty", () => {
  const keys = require("../package.json").contributes.keybindings.filter((k) => k.command === "kuralBridge.edit.chord"); assert.ok(keys.length >= 8);
  for (const k of keys) assert.ok(k.when.includes("kuralCardEmpty") && typeof k.args === "string" && k.key.startsWith("ctrl+"), "a letter alone is what he types");
});
test("Esc in the code closes the card there, stops what is asked for, and never throws a change away; what can't be helped has no Try again", async () => {
  const on_ = () => ran.findLast((r) => r[0] === "setContext" && r[1] === "kuralBridge.card")[2], leave = () => cmds["kuralBridge.edit.leave"]();
  const k = start((a, n) => (n === 1 ? { ok: false, t: "Kural doesn’t send this file.", never: true } : n === 2 ? new Promise(() => {}) : { ok: true, v: { text: "B" } })), d = file("a.py", "a"); editor(d, 0, 0, 0, 1); await cmds["kuralBridge.edit"](); assert.equal(on_(), true);
  editor(file("b.py", "b"), 0, 0); on.active(); assert.equal(on_(), false, "another file: Esc is that one's"); editor(d, 0, 0, 0, 1); on.active(); assert.equal(on_(), true);
  did("change", "x"); await tick(); assert.deepEqual([card.error, card.again], ["Kural doesn’t send this file.", false]);
  did("change", "x"); await tick(); leave(); assert.equal(card.state, "ask"); assert.equal(k.asked[1].token.isCancellationRequested, true);
  did("change", "x"); await tick(); assert.equal(card.state, "done"); assert.equal(on_(), false); leave(); assert.equal(card.state, "done"); did("undo"); assert.equal(card, null);
  await cmds["kuralBridge.edit"](); leave(); assert.equal(card, null); assert.equal(on_(), false);
});
