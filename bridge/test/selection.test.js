// When the buttons above a marking come.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? {} : load.call(this, n, ...a); };

test("the buttons at a marking come for a whole line, not for a word", () => {
  const { wholeLine } = require("../selection"), lines = ["  let a = 1;", "", "b()"];
  const doc = { lineAt: (l) => ({ text: lines[l], firstNonWhitespaceCharacterIndex: lines[l].length - lines[l].trimStart().length }) };
  const sel = (a, b, c, d) => ({ isEmpty: a === c && b === d, start: { line: a, character: b }, end: { line: c, character: d } });
  assert.equal(wholeLine(doc, sel(0, 6, 0, 7)), false);
  assert.equal(wholeLine(doc, sel(0, 2, 0, 12)), true);
  assert.equal(wholeLine(doc, sel(0, 0, 1, 0)), true);
  assert.equal(wholeLine(doc, sel(0, 6, 2, 1)), false);
  assert.equal(wholeLine(doc, sel(0, 6, 2, 3)), true);
  assert.equal(wholeLine(doc, sel(1, 0, 1, 0)), false);
});
