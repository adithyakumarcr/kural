const test = require("node:test"), assert = require("node:assert/strict"), place = require("../place");
const A = { x: 0, y: 30, width: 1920, height: 1050 }, B = { x: 1920, y: 0, width: 2560, height: 1440 }, b = (x, y, width, height) => ({ x, y, width, height });
test("the window comes back where it was, or where all of it is seen", () => {
  for (const w of [b(200, 100, 1200, 800), b(-8, 30, 976, 1058), b(1500, 100, 1000, 800)]) assert.deepEqual(place(w, [A, B]), w, "one monitor, half of it on Windows, over two");
  assert.deepEqual(place(b(1500, 100, 1000, 800), [A]), b(920, 100, 1000, 800), "the right half of it was on a monitor that is gone");
  assert.deepEqual(place(b(100, 100, 2400, 1300), [A]), b(0, 30, 1920, 1050), "larger than what is there");
  assert.equal(place(b(2200, 100, 1000, 800), [A]), undefined, "all of it was there: the usual place"); for (const w of [undefined, {}, { x: 1, y: 2, width: null, height: 4 }]) assert.equal(place(w, [A]), undefined);
});
