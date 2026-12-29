// The buttons for the side bar, the panel and the chat column in Code: pressed while he writes in the code, he writes on there.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
const { TitleBar, S, native, watch, nextTick, draw } = await page("core/TitleBar.vue");

test("a button of the title bar gives the keyboard back to the code, only when it was there", async () => {
  Object.assign(S, { app: true, page: "code", projects: [{ id: "p", name: "weld", root: "/w", repos: [] }], projectId: "p" }); const d = draw(TitleBar, {}), l = d.el.all(".lay"); assert.equal(l.length, 3);
  let back = 0; const end = watch(() => S.floats, (n, was) => { if (n > was) back++; }, { flush: "sync" });      // the page comes over the code for a moment and goes away again: with that the keyboard goes (native.js)
  const press = async (b, came) => { if (came) native.pressed({ type: "focus" }, false); native.pressed({ type: "pointerdown", button: 0, target: { closest: () => b } }, false); b.click(); await nextTick(); await nextTick(); };
  await press(l[2], true); assert.equal(back, 1); assert.equal(S.hid, true); await press(l[2], false); assert.equal(back, 1, "he was on the page"); assert.equal(S.hid, false); assert.equal(S.floats, 0); end(); d.end();
});
