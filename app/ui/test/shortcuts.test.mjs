// "/name" in the words: his shortcuts as chips, typed by hand or picked, and the places in them.
import test from "node:test"; import assert from "node:assert/strict";
import { anew, chipOf, firstLine, matching, nameFrom, next, open, plain, places, took, withTyped } from "../src/core/shortcuts.js"; import { cuts, parts, spans, used } from "../src/core/mentions.js";
const list = [{ name: "sum", text: "Summarise {file} for {who}", fill: true }, { name: "summary", text: "Old {braces} stay" }, { name: "usr", text: "u" }];

test("a name typed by hand anywhere counts, whole words only, the longer name first", () => {
  assert.deepEqual(withTyped("please /summary, now", [], list).map((c) => c.t), ["summary"]); assert.deepEqual(withTyped("/sum\n/usr", [], list).map((c) => c.t), ["sum", "usr"]); const none = []; for (const t of ["see /usr/bin", "a/usr", "http://x/sum", "/sum-x", "/summa", "no"]) assert.equal(withTyped(t, none, list), none, t);
});
test("one he changed for this message keeps its words; a skill of the same name he picked stays the skill", () => {
  const mine = { ...chipOf(list[0]), data: "Summarise a.py for Eva" }; assert.deepEqual(withTyped("/sum", [mine], list), [mine]); const skill = [{ k: "skill", t: "sum", in: true }]; assert.equal(withTyped("/sum", skill, list), skill);
  assert.equal(plain("do /sum @x", [mine, { k: "file", t: "x", in: true }]), "do Summarise a.py for Eva @x"); assert.deepEqual(used("no name here", [mine]), []); assert.deepEqual(parts("do /sum.", [mine]).map((p) => p.t), ["do ", "/sum", "."]); assert.deepEqual(cuts(spans("do /sum.", [mine]), 7, 7, "Backspace"), [3, 7]);
});
test("places are gone through in turn and round the end; those of an old text are only braces", () => {
  const t = "Look at {file} for {what to check}, {file} { not } {1} {}"; assert.deepEqual(places(t).map((p) => p.name), ["{file}", "{what to check}", "{file}"]); assert.equal(next(t, 0).from, 8); assert.equal(next(t, 14).name, "{what to check}"); assert.equal(next(t, 50).from, 8); assert.equal(next(t, 19, true).from, 8); assert.equal(next("none", 0), null);
  assert.equal(open([chipOf(list[1])]), undefined); assert.equal(open(withTyped("/sum", [], list)).t, "sum");
});
test("the list: what begins like it first; a name for a message", () => {
  assert.deepEqual(matching("su", list).map((s) => s.name), ["sum", "summary"]); assert.deepEqual(matching("braces", list).map((s) => s.name), ["summary"]); assert.deepEqual(matching("zz", list), []); assert.equal(nameFrom("Überprüfe @a.py die Tests bitte"), "uberprufe-die-tests"); assert.equal(nameFrom("???"), ""); assert.equal(firstLine(" a\n b "), "a b");
});
test("chosen from the list: his shortcut, or the skill that has the same name", () => {
  const none = []; assert.equal(took({ put: "/sum", own: list[0] }, none, list), none); assert.equal(took({ put: "/other" }, none, list), none); const s = took({ put: "/sum" }, [chipOf(list[0])], list); assert.deepEqual(s, [{ k: "skill", t: "sum", in: true }]); assert.deepEqual(withTyped("/sum", s, list), s); assert.deepEqual(took({ put: "/sum", own: list[0] }, s, list), []);
});
test("an emptied box forgets what a name was filled in with, and that it was the skill; files stay", () => {
  const kept = [{ k: "file", t: "a.py", in: true }, { k: "file", t: "b.py" }], l = [{ ...chipOf(list[0]), data: "Summarise a.py for Eva" }, { k: "skill", t: "usr", in: true }, ...kept];
  assert.deepEqual(anew(l), kept); assert.equal(anew(kept), kept); assert.equal(withTyped("/sum", anew(l), list).find((c) => c.k === "shortcut").data, list[0].text);
});
