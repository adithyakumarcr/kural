// What he says, done in the editor, against a stand-in vscode: which command runs, and the names in a file with and without a language extension.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), Module = require("module");
class Position { constructor(l, c) { this.line = l; this.character = c; } }
class Range { constructor(a, b, c, d) { if (typeof a === "object") { this.start = a; this.end = b; } else { this.start = new Position(a, b); this.end = new Position(c, d); } } }
class Selection extends Range { get active() { return this.end; } }
const ran = [], uri = (p) => ({ scheme: "file", fsPath: path.resolve("/w/r", p) });
const stub = { Position, Range, Selection, TextEditorRevealType: { InCenterIfOutsideViewport: 2 }, workspace: { workspaceFolders: [{ name: "r", uri: { fsPath: path.resolve("/w/r") } }] }, answers: {}, problems: [],
  commands: { async executeCommand(...a) { ran.push(a); const f = stub.answers[a[0]]; return typeof f === "function" ? f(...a.slice(1)) : f; } }, languages: { getDiagnostics: () => stub.problems }, window: { activeTextEditor: null, tabGroups: { activeTabGroup: null, async close(t) { ran.push(["close", t]); } } } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const voice = require("../voice");
const editor = (p, lines, at = 0) => ({ document: { uri: uri(p), lineCount: lines.length, getText: () => lines.join("\n") }, selection: new Selection(at, 0, at, 0), revealRange(r) { this.shown = r.start.line; } });
async function ask(name, a) { const out = []; await voice((n, x) => out.push([n, x])).messages[name]({ r: 7, ...a }); assert.equal(out.length, 1); assert.equal(out[0][0], "done"); assert.equal(out[0][1].r, 7); return out[0][1]; }
test.beforeEach(() => { ran.length = 0; stub.answers = {}; stub.problems = []; stub.window.activeTextEditor = null; stub.window.tabGroups.activeTabGroup = null; });

test("back, tabs and scrolling are the editor's own commands; without a file he is told", async () => {
  for (const [what, cmd] of [["back", "workbench.action.navigateBack"], ["forward", "workbench.action.navigateForward"], ["lastEdit", "workbench.action.navigateToLastEditLocation"], ["nextTab", "workbench.action.nextEditor"], ["prevTab", "workbench.action.previousEditor"]]) { ran.length = 0; assert.equal((await ask("nav", { what })).ok, true); assert.equal(ran[0][0], cmd); }
  for (const what of ["down", "up", "top", "end", "closeTab"]) { const d = await ask("nav", { what }); assert.equal(d.ok, false); assert.equal(d.v.t, "No file is open."); }
  const e = (stub.window.activeTextEditor = editor("a.py", ["a", "b", "c"])); await ask("nav", { what: "end" }); assert.equal(e.selection.active.line, 2); assert.equal(e.shown, 2); await ask("nav", { what: "top" }); assert.equal(e.selection.active.line, 0);
  ran.length = 0; await ask("nav", { what: "down" }); assert.deepEqual(ran[0], ["editorScroll", { to: "down", by: "halfPage", value: 1, revealCursor: false }]); stub.window.tabGroups.activeTabGroup = { activeTab: "T" }; await ask("nav", { what: "closeTab" }); assert.deepEqual(ran.at(-1), ["close", "T"]);
});
test("an unknown word and a command that fails change nothing", async () => { assert.equal((await ask("nav", { what: "back" })).ok, true); stub.answers["workbench.action.navigateBack"] = () => { throw new Error("x"); }; assert.equal((await ask("nav", { what: "back" })).ok, false); });
test("next and previous error: through the files, round at the end, errors before warnings", async () => {
  assert.equal((await ask("nav", { what: "nextError" })).v.t, "There are no errors."); const d = (l, severity, message) => ({ range: new Range(l, 0, l, 3), severity, message }); stub.problems = [[uri("a.py"), [d(4, 0, "bad\nmore"), d(1, 1, "hm")]], [uri("b.py"), [d(0, 0, "worse")]], [{ scheme: "file", fsPath: "/elsewhere/x" }, [d(0, 0, "not his")]]];
  stub.window.activeTextEditor = editor("a.py", ["", "", "", "", "", ""], 2); assert.equal((await ask("nav", { what: "nextError" })).v.t, "a.py, line 5: bad"); assert.equal(ran.at(-1)[0], "vscode.open"); assert.equal((await ask("nav", { what: "prevError" })).v.t, "b.py, line 1: worse");
  stub.window.activeTextEditor = editor("b.py", [""], 0); assert.equal((await ask("nav", { what: "nextError" })).v.t, "a.py, line 5: bad"); stub.problems = [[uri("a.py"), [d(1, 1, "hm")]]]; assert.equal((await ask("nav", { what: "nextError" })).v.t, "a.py, line 2: hm");
});
test("the names in the open file, from its language", async () => {
  const s = (name, kind, l, children = []) => ({ name, kind, range: new Range(l, 0, l + 3, 0), selectionRange: new Range(l, 4, l, 9), children }); stub.window.activeTextEditor = editor("cell/preflow.py", ["x"]);
  stub.answers["vscode.executeDocumentSymbolProvider"] = [s("Preflow", 4, 2, [s("start", 5, 3), s("limit", 15, 4)])]; const d = await ask("names", {}); assert.equal(d.v.path, "r/cell/preflow.py"); assert.deepEqual(d.v.list, [{ t: "Preflow", line: 3, to: 6, kind: "class", path: "r/cell/preflow.py" }, { t: "start", line: 4, to: 7, kind: "method", path: "r/cell/preflow.py" }]);
});
test("no language extension knows the file: the names are read from the text", async () => {
  stub.window.activeTextEditor = editor("a.py", ["LIMIT = 2.5", "class Preflow:", "    def start(self):", "        self.valve = 1", "        if x == 2:", "async def later():"]); assert.deepEqual((await ask("names", {})).v.list.map((x) => [x.t, x.line, x.kind]), [["LIMIT", 1, "variable"], ["Preflow", 2, "class"], ["start", 3, "function"], ["valve", 4, "field"], ["later", 6, "function"]]);
  const js = voice.guessed("export async function go() {\nconst a = 1;\nclass B {\n  run(x) {\n  if (x) {\n# Title"); assert.deepEqual(js.map((x) => x.t), ["go", "a", "B", "run", "Title"]);
});
test("a name in the whole project, without files outside it", async () => {
  stub.answers["vscode.executeWorkspaceSymbolProvider"] = (q) => q === "gas_valve" ? [{ name: "gas_valve", kind: 12, location: { uri: uri("v.py"), range: new Range(3, 0, 3, 1) } }, { name: "gas_valve", kind: 12, location: { uri: { scheme: "file", fsPath: "/usr/lib/x.py" }, range: new Range(0, 0, 0, 1) } }] : []; assert.deepEqual((await ask("names", { q: "gas valve" })).v.list, [{ t: "gas_valve", path: "r/v.py", line: 4, kind: "variable" }]);
});
test("no file, no names, and an extension that never answers is not waited for", async () => { assert.deepEqual((await ask("names", {})).v, { path: "", list: [], lines: 0 }); stub.window.activeTextEditor = editor("a.py", ["def f():"]); stub.answers["vscode.executeDocumentSymbolProvider"] = () => new Promise(() => {}); const t = Date.now(); assert.equal((await ask("names", {})).v.list.length, 1); assert.ok(Date.now() - t < 3000); });
test("what the host asks for itself: the editor in two, a folder in the Explorer, a file into the bin", async () => {
  const gone = [], cmd = (q) => ask("nav", { what: "command", q }); stub.Uri = { joinPath: (u, ...p) => ({ scheme: "file", fsPath: path.join(u.fsPath, ...p) }) }; stub.FileType = { File: 1, Directory: 2 }; Object.assign(stub.workspace, { textDocuments: [], fs: { stat: async (u) => { if (/none/.test(u.fsPath)) throw new Error("x"); return { type: /cell$/.test(u.fsPath) ? 2 : 1 }; }, delete: async (u, o) => { gone.push([u.fsPath, o]); } } });
  await cmd("voice:splitDown"); assert.equal(ran.at(-1)[0], "workbench.action.splitEditorDown"); assert.equal((await cmd("voice:folder r/cell")).ok, true); assert.deepEqual(ran.slice(-2).map((x) => x[0]), ["revealInExplorer", "list.expand"]);
  assert.equal((await cmd("voice:delete r/a.py")).ok, true); assert.deepEqual(gone, [[path.resolve("/w/r/a.py"), { useTrash: true }]]); stub.workspace.textDocuments = [{ isDirty: true, uri: uri("b.py") }]; assert.match((await cmd("voice:delete r/b.py")).v.t, /not saved/);
  for (const q of ["voice:delete r/none.py", "voice:delete r/cell", "voice:delete r", "voice:delete r/../../etc/passwd", "voice:delete x/a.py", "voice:constructor", "voice:delete"]) assert.equal((await cmd(q)).ok, false, q); assert.equal(gone.length, 1);
});
test("no language extension answers for the project: the names are read from its files", async () => {
  Object.assign(stub.workspace, { findFiles: async () => [uri("v.py"), uri("w.py")], fs: { readFile: async (u) => Buffer.from(/v\.py/.test(u.fsPath) ? "x = 1\ndef preflow_seconds(s):\n" : "def other():\n") } }); assert.deepEqual((await ask("names", { q: "preflow seconds" })).v.list, [{ t: "preflow_seconds", line: 2, kind: "function", path: "r/v.py" }]);
});
