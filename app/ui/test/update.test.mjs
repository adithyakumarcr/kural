import test from "node:test"; import assert from "node:assert/strict";
import { lineOf } from "../src/core/update.js";

test("new versions in words: every state has a line and only the buttons that do something", () => {
  const u = { version: "2.0.0-beta.1", url: "https://github.com/x", can: true }, of = (state, more) => { const l = lineOf({ ...u, state, ...more }); return [l.t, l.buttons.map((b) => b.t).join(", "), l.fresh]; };
  assert.deepEqual(of("new"), ["Kural 2.0.0-beta.1 is ready.", "What’s new, Install and restart", "Kural 2.0.0-beta.1 is ready"]);
  assert.deepEqual(of("new", { can: false, t: "Kural can’t replace itself." }), ["Kural 2.0.0-beta.1 is ready. Kural can’t replace itself.", "What’s new", "Kural 2.0.0-beta.1 is ready"]);
  assert.deepEqual(of("load", { got: 5e6, total: 9e7 }), ["Fetching Kural 2.0.0-beta.1: 5 of 90 MB", "Stop", ""]); assert.deepEqual(of("load", { got: 0, total: 0 }).slice(0, 1), ["Fetching Kural 2.0.0-beta.1"]);
  assert.deepEqual(of("bad", { t: "It didn’t work." }), ["It didn’t work.", "What’s new, Look for new versions", ""]);
  assert.deepEqual(lineOf(null), { t: "", buttons: [{ t: "Look for new versions", act: "update.check" }], fresh: "" }); assert.equal(of("none", { t: "This is the newest version." })[0], "This is the newest version."); for (const s of ["look", "pass", "close"]) assert.equal(of(s)[1], "");
});
