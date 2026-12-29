// A tooltip comes to the mouse he moved, not to what appears under one that lies still: after a click on + the new tab is where the mouse is.
import test from "node:test"; import assert from "node:assert/strict"; import { page, heard } from "./page.mjs";
globalThis.innerWidth ??= 1440; globalThis.MutationObserver ??= class { observe() {} disconnect() {} };
const { Tip, draw } = await page("core/Tip.vue"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), t = draw(Tip, {});
document.querySelectorAll = () => [];
const el = (title) => { const b = document.createElement("button"); b.setAttribute("title", title); b.closest = () => b; b.getBoundingClientRect = () => ({ left: 100, top: 40, right: 200, bottom: 70, width: 100, height: 30 }); return b; };
const say = (name, target, x, more) => { for (const f of heard[name] || []) f({ target, screenX: x, screenY: 50, pointerType: "mouse", detail: 0, ...more }); }, text = () => t.el.all(".tip").map((x) => x.textContent).join("");

test("he moves onto it: it comes; what then lies under the still mouse has none until he moves", async () => {
  const plus = el("New chat"), tab = el("A better name"); say("pointerover", plus, 120); await wait(560); assert.equal(text(), "New chat");
  say("pointerdown", plus, 120); await wait(5); assert.equal(text(), ""); assert.equal(plus.getAttribute("title"), "New chat");
  say("pointerover", tab, 120); say("pointermove", tab, 120); await wait(560); assert.equal(text(), "", "the mouse lies still"); assert.equal(tab.getAttribute("title"), null, "nor the system's box");
  say("pointermove", tab, 121); await wait(560); assert.equal(text(), "A better name"); say("keydown", tab, 121); await wait(5); assert.equal(text(), ""); assert.equal(tab.getAttribute("title"), "A better name");
});
test("one that had to ask first for its words comes without a move", async () => {
  const foot = el("Two limits"); say("pointerover", foot, 300, { screenX: undefined, screenY: undefined, detail: 1 }); await wait(120); assert.equal(text(), "Two limits"); say("pointerdown", foot, 300); document.removeEventListener ??= () => {}; t.end();
});
