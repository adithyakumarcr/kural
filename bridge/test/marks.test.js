// The places of a chat's changes move with his typing until the host sends them again.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? {} : load.call(this, n, ...a); };
const { moved } = require("../marks");

const change = (l1, c1, l2, c2, text) => ({ range: { start: { line: l1, character: c1 }, end: { line: l2, character: c2 } }, text });
test("lines move with what he types", () => {
  const p = { key: "a", from: 5, to: 7 }, at = (c) => { const r = moved(p, c); return [r.from, r.to]; };
  assert.deepEqual(at(change(0, 0, 0, 0, "x\ny\n")), [7, 9]);       // two lines above
  assert.deepEqual(at(change(4, 0, 4, 0, "new\n")), [6, 8]);        // Enter at the start of its first line
  assert.deepEqual(at(change(5, 3, 5, 3, "\n")), [5, 8]);           // a line inside it
  assert.deepEqual(at(change(8, 0, 8, 0, "\n")), [5, 7]);           // below
  assert.deepEqual(at(change(1, 0, 2, 0, "")), [4, 6]);             // a line above taken out
});
