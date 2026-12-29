// The words for a rule on the page, and who can have it: the lines of the menu follow the folders and his trust.
import test from "node:test";
import assert from "node:assert/strict";
import { S } from "../src/core/store.js";
import { holds, waits, who, whose } from "../src/core/rules.js";

const repo = (id, trust = "yes") => ({ id, name: id, dir: `/x/${id}`, trust }), at = (...repos) => { S.projects = [{ id: "p", name: "p", repos }]; S.projectId = "p"; };
const r = (o) => ({ on: true, when: "always", globs: [], about: "", who: "me", repo: "", name: "n", ...o });

test("a rule says when it holds and where", () => {
  at(repo("a"), repo("b"));
  assert.equal(holds(r()), "Always");
  assert.equal(holds(r({ when: "files", globs: ["*.py", "x/**"], repo: "a", who: "team" })), "For *.py, x/** · in a");
  assert.equal(holds(r({ when: "named", on: false })), "Off · Only with @n");
  at(repo("a")); assert.equal(holds(r({ repo: "a" })), "Always");      // with one folder its name says nothing
});

test("the menu: one folder has three lines, several name each, and a folder he hasn't trusted takes no rule of the team", () => {
  const got = []; at(repo("a", "no")); let l = whose(r(), (w, x) => got.push([w, x])).filter((x) => x.t);
  assert.deepEqual(l.map((x) => [x.t, !!x.on, !!x.off]), [["Only me", true, false], ["The team", false, true], ["In every project", false, false]]);
  at(repo("a"), repo("b", "no")); l = whose(r({ who: "team", repo: "a" }), (w, x) => got.push([w, x])).filter((x) => x.t);
  assert.deepEqual(l.filter((x) => x.on).map((x) => x.t), ["a"]); assert.deepEqual(l.filter((x) => x.off).map((x) => x.t), ["b"]);
  for (const x of l) if (!x.off) x.run(); assert.deepEqual(got, [["me", ""], ["me", "a"], ["me", "b"], ["team", "a"], ["every", ""]]);
  assert.equal(who(r({ who: "team", repo: "a" })), "The team, in a");
});

test("the line above the box is there only while something waits", () => {
  at(repo("a")); S.rules = { n: 1, wait: {} }; assert.equal(waits("p"), ""); S.rules = { n: 2, wait: { p: 1 } }; assert.match(waits("p"), /^1 rule .* is new/);
});
