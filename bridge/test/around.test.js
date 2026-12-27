// What goes to the model with Tab completion: the beginning stays the same while he types.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), Module = require("module");
class Position { constructor(line, character) { this.line = line; this.character = character; } }
const uri = (f) => ({ scheme: "file", fsPath: path.resolve("/w/r", f), toString() { return this.fsPath; } });
const doc = (f, text) => ({ uri: uri(f), languageId: "python", text, getText() { return this.text; }, offsetAt(p) { return this.text.split("\n").slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.character; } });
const stub = { Position, workspace: { workspaceFolders: [{ name: "r", uri: uri("") }], textDocuments: [] } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const around = require("../around");

test("the window starts at the same line while he types, the names above it and of other files go along", () => {
  const lines = ["import math", "", "def first(a):", "    return a", ...Array.from({ length: 300 }, (_, i) => `x${i} = ${i} * 2`), "def last():", "    y = "];
  const d = doc("a.py", lines.join("\n")), other = doc("b.py", "def helper(n):\n    return n\n"), secret = doc(".env", "def key(): pass");
  stub.workspace.textDocuments = [d, other, secret];
  const a = around((x) => !x.uri.fsPath.endsWith(".env")), at = () => a.at(d, new Position(lines.length - 1, d.text.split("\n").at(-1).length));
  const one = at(); d.text += "he"; other.text += "def more():\n"; const two = at();
  assert.ok(one.before.length <= 3200 && one.before.length > 1000);
  assert.ok(two.before.startsWith(one.before), "the same beginning, only longer"); assert.equal(two.top, one.top); assert.equal(two.others, one.others);
  assert.match(one.top, /import math\ndef first\(a\):/);
  assert.deepEqual(one.others, [{ path: "r/b.py", text: "def helper(n):" }]);
});
