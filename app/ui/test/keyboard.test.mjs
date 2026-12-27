// Where the keyboard is after a menu or a box, and what a key he typed without looking can press.
import test from "node:test"; import assert from "node:assert/strict";
import { page } from "./page.mjs"; const { Talk, Dialogs, S, nextTick, draw } = await page("core/Talk.vue", "views/Dialogs.vue"), { intoBox } = await import("../src/core/asks.js"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = (el, key, more) => { let stopped = false; el.fire("keydown", { key, preventDefault: () => { stopped = true; }, ...more }); return stopped; };

test("after a menu or a box the keyboard is in the chat box, never on the button that opened it", () => {
  const at = (tag, box) => ({ matches: (q) => q === tag, closest: (q) => (box && q === "[data-box]" ? {} : null) }), gear = at("button");
  assert.equal(intoBox(null), true); assert.equal(intoBox(document.body), true); assert.equal(intoBox(at("button", true), null), true, "the microphone, the mode, the model, +"); assert.equal(intoBox(gear, gear), true, "a chat's menu, opened while he wrote");
  assert.equal(intoBox(gear, null), false, "he came to it with the keyboard, or from elsewhere"); assert.equal(intoBox(at("input"), null), false, "a name he types now"); assert.equal(intoBox(at("textarea", true), null), false, "he writes in another box already");
});
test("Talk to Kural: a key he was typing doesn't start the download, and Escape leaves the keyboard to the page", async () => {
  const d = draw(Talk, {}); S.menu = "talk"; await nextTick(); await nextTick(); const on = d.el.all(".btn")[0]; assert.match(on.textContent, /Turn on/); on.focus();
  assert.deepEqual([press(on, " "), press(on, "Enter")], [true, true]); await wait(320); assert.equal(press(on, " ", { repeat: true }), true, "held"); assert.equal(press(on, " "), false, "he means it"); press(on, "Escape"); assert.equal(S.menu, null); assert.equal(document.activeElement, on, "not put on the microphone: App.vue brings it into the chat box"); d.end();
});
test("a box that came while he typed: no button of it is pressed", async () => {
  const d = draw(Dialogs, {}); S.dialog = { name: "auto", chat: "c" }; await nextTick(); await nextTick(); const b = d.el.all("button")[0]; assert.deepEqual([press(b, " "), press(b, "Enter"), press(b, "x")], [true, true, false]); await wait(320); assert.equal(press(b, "Enter"), false); press(b, "Escape"); assert.equal(S.dialog, null); d.end();
});
