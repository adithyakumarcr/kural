// A double click does one thing.
import test from "node:test"; import assert from "node:assert/strict"; import { slips } from "../src/core/asks.js";
const button = (cls = "") => { const b = { classList: { contains: (c) => c === cls } }; return { ...b, on: { closest: () => b } }; }, ground = { closest: () => null };
test("the second click never hits what took the button's place; the same button and the crosses of tabs go on", () => {
  const s = slips(), send = button("sd"), stop = button("sd"), plus = button("ib"), a = button("x"), b = button("x"), click = (el, detail) => s({ target: el.on || el, detail });
  assert.deepEqual([click(send, 1), click(stop, 2), click(stop, 3)], [false, true, true]); assert.equal(click(stop, 1), false, "a click of its own"); assert.deepEqual([click(plus, 1), click(plus, 2), click(plus, 3)], [false, false, false]);
  assert.deepEqual([click(a, 1), click(b, 2)], [false, false]); assert.deepEqual([click(ground, 1), click(send, 2)], [false, true], "it came up under the mouse"); assert.equal(click(ground, 2), false); assert.equal(click(stop, 0), false, "with the keyboard");
});
