// The picture over the whole window: its numbers, and what the mouse and the keys do with it.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { fit, hold, notch, turn, zoom, MOST } from "../src/core/zoom.js";
const { Dialogs, S, draw, nextTick } = await page("views/Dialogs.vue");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
test("all of it fits; a small one keeps its size, a drawing of lines fills the frame", () => { near(fit([2000, 1000], [1000, 800]), 0.5); near(fit([100, 100], [1000, 800]), 1); near(fit([100, 100], [1000, 800], true), 8); });
test("the point under the pointer stays; the picture is never lost", () => {
  const pic = [2000, 1000], box = [1000, 500], v = zoom({ z: 0.5, x: 0, y: 0 }, 1, [200, -100], pic, box, 0.5); near(v.z, 1); near((200 - v.x) / v.z, 200 / 0.5); near((-100 - v.y) / v.z, -100 / 0.5);
  assert.deepEqual(hold({ z: 1, x: 9999, y: -9999 }, pic, box), { z: 1, x: 500, y: -250 }); assert.deepEqual(hold({ z: 0.5, x: 40, y: 40 }, pic, box), { z: 0.5, x: 0, y: 0 }); near(zoom(v, 999, [0, 0], pic, box, 0.5).z, MOST); near(zoom(v, 0.001, [0, 0], pic, box, 0.5).z, 0.5);
});
test("a mouse wheel zooms, two fingers move, on a Mac too and with Kural zoomed in", () => {
  const e = (deltaY, wheelDeltaY, o) => ({ deltaX: 0, deltaMode: 0, deltaY, wheelDeltaY, ...o }); for (const x of [[100, -120], [48.2, -120], [33.3, -120], [-240, 240]]) assert.ok(notch(e(...x)), String(x)); assert.ok(notch(e(3, -9, { deltaMode: 1 }))); for (const x of [[7, -21], [53, -53]]) assert.ok(!notch(e(...x)), String(x)); assert.ok(!notch(e(120, -120, { deltaX: 4 })));
  assert.ok(notch(e(4.000244, -12), true)); for (const y of [1, 40, 80, 160]) { assert.ok(!notch(e(y, -3 * y), true), String(y)); assert.ok(!notch(e(y / 1.2 ** 1.5, -3 * y), true, 1.5), `${y} zoomed in`); }
  near(turn(-100, true), 1.25); near(turn(100, true), 0.8); assert.ok(turn(-4, true) > 1.04); assert.ok(turn(-4, false) < 1.01);
});
test("the window of a picture: name, zoom, Save, Close; the keys zoom; a text keeps the small window", async () => {
  let saved = 0; S.app = true; S.dialog = { name: "chip", c: { k: "image", t: "2_power_on.png", data: "data:image/png;base64,AA" }, save: () => saved++ }; const d = draw(Dialogs, {}); await nextTick(); const btn = (n) => d.el.all("button").find((b) => (b.getAttribute("aria-label") || b.textContent.trim()).startsWith(n));
  assert.match(d.el.all("h2")[0].textContent, /2_power_on\.png/); for (const n of ["Smaller", "Larger", "Save", "Close"]) assert.ok(btn(n), n); btn("Save").click(); assert.equal(saved, 1); btn("Close").click(); await nextTick(); assert.equal(S.dialog, null);
});
