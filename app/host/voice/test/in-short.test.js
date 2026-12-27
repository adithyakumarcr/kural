const test = require("node:test"), assert = require("node:assert/strict");
const { Prose } = require("../prose");
const say = (o, text) => { const p = new Prose(o), l = [...text].flatMap((c) => p.push(c)); l.push(...p.end()); return { said: l.map((x) => x.spoken).join(" "), left: p.left }; };
const ANSWER = "**In short:** The tests pass now. Nothing else changed.\n\nThe longer part follows here.\n";

test("of an answer with a summary only that is spoken, without its label; asked to read, all of it", () => {
  const short = say({ brief: true }, ANSWER); assert.match(short.said, /tests pass now.*Nothing else changed/i); assert.ok(!/In short|longer part/i.test(short.said), short.said); assert.equal(short.left, true);
  assert.match(say({}, ANSWER).said, /longer part/);
});
