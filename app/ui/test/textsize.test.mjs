// The page is enlarged with the text (a zoom on .z), the mouse and the window are not. What one element says about its place counts without the
// zoom, so whatever is compared with the mouse or the window goes through native.js. Else, at every size but 13, a tooltip stands far from its button.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { page } from "./page.mjs";
await page("core/Tip.vue"); const { inWin, rectOf } = await import("../src/core/native.js"), { room } = await import("../src/kit/room.js"), SRC = (await import("node:url")).fileURLToPath(new URL("../src/", import.meta.url));
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }), z = document.createElement("div"), b = document.createElement("button"); z.zoom = 1.5; Object.defineProperty(b, "parentElement", { value: z }); b.getBoundingClientRect = () => box(400, 100, 40, 20);
const was = globalThis.getComputedStyle; globalThis.getComputedStyle = (e) => ({ ...(was?.(e) || {}), zoom: String(e.zoom || 1), overflowY: "visible" }); test.after(() => { globalThis.getComputedStyle = was; });

test("where an element is, in the window's pixels", () => {
  assert.deepEqual(inWin(b), box(600, 150, 60, 30)); assert.deepEqual(rectOf(b), { x: 600, y: 150, w: 60, h: 30 });
  const r = room(b), high = innerHeight; assert.deepEqual(r, { over: 92, under: high / 1.5 - 120 - 8 });      // in the menu's own pixels
});
test("nothing compares the mouse or the window with a bare place of an element", () => {
  const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : /\.(vue|js)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const bad = all(SRC).flatMap((f) => fs.readFileSync(f, "utf8").split("\n").map((l, i) => [l, `${path.relative(SRC, f)}:${i + 1}`])).filter(([l]) => /getBoundingClientRect\(/.test(l) && /client[XY]|elements?FromPoint|inner(Width|Height)/.test(l) && !/zoomOf/.test(l)).map(([, at]) => at); assert.deepEqual(bad, []);
});
