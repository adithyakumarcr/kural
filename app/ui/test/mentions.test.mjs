// @ in the box: a name is one piece, two files of one name stay apart, and only good matches are offered.
import test from "node:test";
import assert from "node:assert/strict";
import { spans, used, nameFor, chatName, fits, snap, cuts } from "../src/core/mentions.js";

const at = (t, path) => ({ k: "file", t, path, in: true });
test("names are found whole, any number of them; what is no name stays words", () => {
  const a = at("preflow.py", "r/preflow.py"), b = at("cell/preflow.py", "cell/preflow.py"), t = "see @preflow.py and (@cell/preflow.py). @preflow.pyc @asdsd a@preflow.py @preflow.py.";
  assert.deepEqual(spans(t, [a, b]).map((s) => [t.slice(s.from, s.to), s.chip.path]), [["@preflow.py", "r/preflow.py"], ["@cell/preflow.py", "cell/preflow.py"], ["@preflow.py", "r/preflow.py"]]);
  const top = { k: "file", t: "x", data: "" };
  assert.deepEqual(used("nothing here", [a, top]), [top]); assert.deepEqual(used(t, [a, b, top]), [a, b, top]);
});
test("two files of one name get the shortest end that differs", () => {
  const l = ["a/src/preflow.py", "b/src/preflow.py", "b/README.md"];
  assert.equal(nameFor(l[2], l), "README.md"); assert.equal(nameFor(l[0], l), "a/src/preflow.py");
  assert.equal(nameFor("a/x/p.py", ["a/x/p.py", "a/y/p.py"]), "x/p.py");
  assert.equal(nameFor("b/p.py", ["b/p.py"], [at("p.py", "a/p.py")]), "b/p.py");
  assert.equal(nameFor("a/p.py", ["a/p.py"], [at("p.py", "a/p.py")]), "p.py");
  assert.equal(chatName("Weld", "c2", [{ k: "chat", t: "Weld", chat: "c1", in: true }]), "Weld 2");
});
test("only good matches", () => {
  assert.ok(!fits("asdsd", "r/icons/auto-start-disabled.svg"));
  for (const [q, p] of [["preflow", "r/src/preflow.py"], ["prefl", "r/pre_flow.py"], ["cv", "r/CapturedView.vue"], ["asd", "r/auto-start-disabled.svg"], ["newpy", "r/new.py"], ["src/pre", "r/src/preflow.py"], ["", "a"]]) assert.ok(fits(q, p), q);
});
test("the keys: a name is taken whole and stepped over", () => {
  const l = spans("go @a.py now", [at("a.py", "r/a.py")]);                 // 3..8
  assert.deepEqual(cuts(l, 8, 8, "Backspace"), [3, 8]); assert.deepEqual(cuts(l, 3, 3, "Delete"), [3, 8]);
  assert.equal(cuts(l, 3, 3, "Backspace"), null); assert.equal(cuts(l, 9, 9, "Backspace"), null);
  assert.deepEqual(snap(l, 4, 4, false, 3, "key"), [8, 8], "right arrow"); assert.deepEqual(snap(l, 7, 7, false, 8, "key"), [3, 3], "left arrow");
  assert.deepEqual(snap(l, 4, 4, false, 0, "pointer"), [3, 3], "a click near its start");
  assert.deepEqual(snap(l, 0, 4, false, 3, "key"), [0, 8], "Shift right takes it"); assert.deepEqual(snap(l, 0, 7, false, 8, "key"), [0, 3], "Shift left gives it back");
  assert.deepEqual(snap(l, 5, 10, false, null, "pointer"), [3, 10]);
});

test("what is typed or pasted against a name gets a space, so it keeps its colour", async () => {
  const { spaced } = await import("../src/core/mentions.js"), c = [at("a.py", "r/a.py"), at("b.py", "r/b.py")];
  const put = (t, s, ins) => { const [x] = spaced(t, s, s, ins, c); return t.slice(0, s) + x + t.slice(s); };
  assert.equal(put("@a.py", 5, "@b.py"), "@a.py @b.py", "pasted after another");
  assert.equal(put("@a.py", 0, "@b.py"), "@b.py @a.py", "pasted before");
  assert.equal(put("see", 3, "@a.py"), "see @a.py", "pasted against a word");
  assert.equal(put("word", 0, "@a.py"), "@a.py word");
  assert.equal(put("@a.py", 5, "x"), "@a.py x"); assert.equal(put("@a.py", 0, "x"), "x @a.py");
  assert.equal(put("@a.py", 5, ","), "@a.py,"); assert.equal(put("@a.py", 5, " then"), "@a.py then"); assert.equal(put("me", 2, "@x"), "me@x", "no name of this message");
  assert.equal(spaced("@a.py", 0, 0, "x", c)[1], 1, "the caret stays after what he typed");
});
