// Where the keyboard is after a menu or a box, and what a key he typed without looking can press.
import test from "node:test"; import assert from "node:assert/strict";
import { page } from "./page.mjs"; const { Talk, Dialogs, Menu, ChatRow, Toast, S, nextTick, draw } = await page("core/Talk.vue", "views/Dialogs.vue", "kit/Menu.vue", "views/chat/ChatRow.vue", "core/Toast.vue"), { intoBox, strays } = await import("../src/core/asks.js"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = (el, key, more) => { let stopped = false; el.fire("keydown", { key, preventDefault: () => { stopped = true; }, ...more }); return stopped; };

test("after a menu or a box the keyboard is in the chat box, never on the button that opened it", () => {
  const at = (tag, box) => ({ matches: (q) => q === tag, closest: (q) => (box && q === "[data-box]" ? {} : null) }), gear = at("button");
  assert.equal(intoBox(null), true); assert.equal(intoBox(document.body), true); assert.equal(intoBox(at("button", true), null), true, "voice mode, the mode, the model, +"); assert.equal(intoBox(gear, gear), true, "a chat's menu, opened while he wrote");
  const line = {}, row = (l) => ({ ...at("button"), closest: (q) => (q === ".cr" ? l : null) }); assert.equal(intoBox(row(line), row(line)), true, "a right click on a chat of the list: its menu hangs at another button of the line"); assert.equal(intoBox(row(line), row({})), false, "another line");
  assert.equal(intoBox(gear, null), false, "he came to it with the keyboard, or from elsewhere"); assert.equal(intoBox(at("input"), null), false, "a name he types now"); assert.equal(intoBox(at("textarea", true), null), false, "he writes in another box already");
});
test("he types while the keyboard is on a button or on nothing: the words go into the chat box, a key with a meaning doesn't", () => {
  const at = (tag, where) => ({ matches: (q) => q.split(", ").includes(tag), closest: () => (where ? {} : null) }), row = at("button", true), key = (key, more) => ({ key, ...more });
  assert.equal(strays(key("h"), row), true); assert.equal(strays(key("ü"), document.body), true); assert.equal(strays(key("@", { ctrlKey: true, altKey: true, getModifierState: () => true }), row), true, "AltGr");
  for (const e of [key(" "), key("Enter"), key("ArrowDown"), key("c", { ctrlKey: true }), key("3", { defaultPrevented: true })]) assert.equal(strays(e, row), false);
  assert.equal(strays(key("h"), at("input", true)), false); assert.equal(strays(key("j"), document.body, true), false, "in the changes j and k go through the files"); assert.equal(strays(key("j"), at("button", false), true), false);
});
test("Voice mode: a key he was typing doesn't start the download, and Escape leaves the keyboard to the page", async () => {
  const d = draw(Talk, {}); S.menu = "talk"; await nextTick(); await nextTick(); const on = d.el.all(".btn")[0]; assert.match(on.textContent, /Download/); on.focus();
  assert.deepEqual([press(on, " "), press(on, "Enter")], [true, true]); await wait(320); assert.equal(press(on, " ", { repeat: true }), true, "held"); assert.equal(press(on, " "), false, "he means it"); press(on, "Escape"); assert.equal(S.menu, null); assert.equal(document.activeElement, on, "not put on the button: App.vue brings it into the chat box"); d.end();
});
test("a box that came while he typed: no button of it is pressed", async () => {
  const d = draw(Dialogs, {}); S.dialog = { name: "auto", chat: "c" }; await nextTick(); await nextTick(); const b = d.el.all("button")[0]; assert.deepEqual([press(b, " "), press(b, "Enter"), press(b, "x")], [true, true, false]); await wait(320); assert.equal(press(b, "Enter"), false); press(b, "Escape"); assert.equal(S.dialog, null); d.end();
});
test("Escape in the menu of a chat's tab doesn't leave the keyboard on its button, that nobody sees", async () => {
  for (const wide of [0, 40]) { const d = draw(Menu, { name: "m", title: "Chat", items: [{ t: "Close" }] }), b = d.el.all("button")[0]; b.offsetWidth = wide; d.el.all(".mroot")[0].querySelector = () => b; S.menu = "m"; await nextTick(); const row = d.el.all("button")[1]; row.focus(); press(row, "Escape"); assert.equal(S.menu, null); assert.equal(document.activeElement === b, !!wide); d.end(); }
});
test("a click on the chat that is open already brings the keyboard into its box, as one on any other chat", async () => {
  S.projects = [{ id: "p", name: "P", repos: [] }]; S.projectId = "p"; S.chats = { a: { id: "a", project: "p", title: "A", status: "idle", at: 1 } }; S.rows = { p: { root: { id: "1", tabs: ["a"], on: "a" }, at: "1" } }; S.chatId = "a"; const d = draw(ChatRow, { c: S.chats.a }), n = S.focusBox; d.el.all("button")[0].click(); assert.ok(S.focusBox > n); d.end();
});
test("a message has a place on every page: the changes beside the code have no chat box above which it could stand", async () => {
  Object.assign(S, { projects: [{ id: "p", name: "P", repos: [] }], projectId: "p", chatId: "a", page: "code", hid: false, dialog: null, toast: { text: "Nothing was undone.", n: 1, project: "p" } }); S.open.a = { id: "a", project: "p", items: [], draft: { text: "", chips: [] } };
  for (const [tab, at] of [["chat", "box"], ["changes", "bar"]]) { S.codeTab = tab; const seen = ["box", "bar", ""].filter((x) => { const d = draw(Toast, x ? { [x]: true } : {}), on = d.el.all(".toast").length > 0; d.end(); return on; }); assert.deepEqual(seen, [at], tab); } S.codeTab = "chat"; S.toast = null;
});
test("Escape gives the keyboard back to the editor when the press that opened the menu took it from there", async () => {
  const native = await import("../src/core/native.js"), { S } = await import("../src/core/store.js"), vue = await import("vue"), said = []; window.kural = { frame: { call: (n, a) => said.push(a) } }; Object.assign(S, { app: true, projects: [{ id: "p", name: "P", repos: [] }], projectId: "p", page: "code" }); native.startLift();
  const does = async (...l) => { for (const [type, key] of l) { native.pressed({ type, key, target: { closest: (q) => (q === "[data-native]" ? key || null : {}) } }, !!S.menu); if (type === "pointerdown") { S.menu = S.menu ? null : "k"; } else if (key === "Escape") S.menu = null; await vue.nextTick(); } return said.at(-1); };
  assert.deepEqual(await does(["focus"], ["pointerdown"], ["focus"], ["keydown", "Escape"]), { on: false, back: true });
  assert.deepEqual(await does(["pointerdown"], ["keydown", "Escape"]), { on: false, back: false }, "the page had it before that press"); assert.deepEqual(await does(["focus"], ["keydown", "a"], ["pointerdown"], ["keydown", "Escape"]), { on: false, back: false }, "he typed there first");
  assert.deepEqual(await does(["focus"], ["pointerdown"], ["pointerdown"]), { on: false, back: false }, "he pressed elsewhere on the page: it stays there"); assert.equal(native.intoNative(), false);
  const hole = { getBoundingClientRect: () => ({ left: 10, top: 40, width: 500, height: 300 }), currentCSSZoom: 1, parentElement: null }; await does(["pointerdown"]); native.pressed({ type: "pointerdown", target: { closest: () => hole } }, true); S.menu = null; await vue.nextTick(); assert.deepEqual(said.at(-1), { on: false, back: false, at: { x: 10, y: 40, w: 500, h: 300 } }, "he pressed into the code"); assert.equal(native.intoNative(), true);
  native.pressed({ type: "focus" }); native.pressed({ type: "pointerdown", button: 0, target: { closest: () => null } }, false); S.menu = "k"; await vue.nextTick(); assert.deepEqual(await does(["keydown", "Escape"]), { on: false, back: false }, "he pressed into the chat box, and a question came by itself"); S.app = false;
});
