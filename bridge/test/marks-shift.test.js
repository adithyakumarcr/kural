// 4D7: the host counts lines in the file on disk; in an editor with unsaved text the marks go to the same lines there.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? {} : load.call(this, n, ...a); };
const { shifted } = require("../marks"), { lines, ops } = require("../../app/host/changes/merge");
const at = (disk, editor, from, to) => { const r = shifted({ from, to }, ops(lines(disk), lines(editor))); return [r.from, r.to]; };

test("lines he added or took away above move the mark", () => {
  assert.deepEqual(at("a\nb\nc\nd\n", "x\ny\na\nb\nc\nd\n", 3, 3), [5, 5]);
  assert.deepEqual(at("a\nb\nc\nd\n", "c\nd\n", 3, 4), [1, 2]);
  assert.deepEqual(at("a\nb\nc\nd\n", "a\nb\nnew\nc\nd\n", 3, 3), [4, 4]);
  assert.deepEqual(at("a\nb\nc\nd\n", "a\nb\nc\nd\nmore\n", 2, 3), [2, 3]);
});
test("a place where only lines went away stays one", () => assert.deepEqual(at("a\nb\n", "x\na\nb\n", 2, 1), [3, 2]));
