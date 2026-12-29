// The buttons for the side bar, the panel and the chat column in Code: pressed while he writes in the code, he writes on there.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
const { TitleBar, S, native, watch, nextTick, draw } = await page("core/TitleBar.vue");

test("a button of the title bar gives the keyboard back to the code, only when it was there", async () => {
  Object.assign(S, { app: true, page: "code", projects: [{ id: "p", name: "weld", root: "/w", repos: [] }], projectId: "p" }); const d = draw(TitleBar, {}), l = d.el.all(".lay"); assert.equal(l.length, 3);
  let back = 0; const end = watch(() => S.floats, (n, was) => { if (n > was) back++; }, { flush: "sync" });      // the page comes over the code for a moment and goes away again: with that the keyboard goes (native.js)
  const press = async (b, came) => { if (came) native.pressed({ type: "focus" }, false); native.pressed({ type: "pointerdown", button: 0, target: { closest: () => b } }, false); b.click(); await nextTick(); await nextTick(); };
  await press(l[2], true); assert.equal(back, 1); assert.equal(S.hid, true); await press(l[2], false); assert.equal(back, 1, "he was on the page"); assert.equal(S.hid, false); assert.equal(S.floats, 0); end(); d.end();
});
test("the chat column is put away: who worked in a terminal goes on there, who was in the chat goes on in the editor", async () => {
  const was = window.kural, got = []; window.kural = { ...was, frame: { ...(was?.frame || {}), on() {}, call: async (n, a) => void got.push([n, a?.what]) } }; let back = 0; const end = watch(() => S.floats, (n, old) => { if (n > old) back++; }, { flush: "sync" });
  const press = (came) => { if (came) native.pressed({ type: "focus" }, false); native.pressed({ type: "pointerdown", button: 0, target: { closest: () => ({}) } }, false); return native.intoCode(); }, into = () => got.filter(([n, w]) => n === "code.do" && w === "focus").length;
  try {
    await press(true); assert.deepEqual([back, into()], [1, 0], "nothing chooses the editor for him"); await press(false); assert.deepEqual([back, into()], [1, 1]);
    S.hid = false; const d = draw(TitleBar, {}), b = d.el.all(".lay")[2]; b.click(); await nextTick(); assert.equal(S.hid, true); assert.equal(into(), 2, "the button of the title bar too"); b.click(); await nextTick(); assert.equal(S.hid, false); assert.equal(into(), 2, "shown again: nothing is taken from anybody"); d.end();
  } finally { end(); window.kural = was; }
});
test("the list of projects lies inside a small window, else under its arrow", async () => {
  const d = draw(TitleBar, {}), pm = d.el.all(".pm")[0], arrow = d.el.all("button").find((b) => b.getAttribute("aria-label") === "Projects"), own = pm.closest; Object.defineProperty(arrow, "offsetLeft", { configurable: true, value: 290 });
  const left = async (wide) => { const z = { offsetWidth: wide, getBoundingClientRect: () => ({ left: 0, width: wide }) }; pm.closest = (q) => (q === ".z" ? z : own.call(pm, q)); pm.getBoundingClientRect = () => ({ left: 36, width: 400 }); S.menu = "project"; await nextTick(); await nextTick(); const v = parseInt(d.el.all(".menu")[0].style.left); S.menu = null; await nextTick(); return v; };
  assert.equal(await left(1100), 290); assert.equal(await left(543), 241, "36 + 241 + 260 is 6 short of its edge"); d.end();
});
