// What the window remembers of a chat by itself, over a restart: where he was reading, and the message he was changing.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { panes, place, split, tidy, fresh } from "../src/core/panes.js";
const disk = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)); globalThis.localStorage = { getItem: (k) => disk[k] ?? null, setItem: (k, v) => { disk[k] = v; }, removeItem: (k) => { delete disk[k]; } };
const { Items, S, actions, draw, reactive, nextTick } = await page("views/chat/Items.vue");
const again = (n) => import(`../src/core/places.js?${n}`), hold = setInterval(() => {}, 1e3); test.after(() => clearInterval(hold));
Object.getPrototypeOf(document.createElement("i")).setSelectionRange = () => {};
const chat = (id, o = {}) => reactive({ id, project: "p", title: "T", status: "idle", sub: "", writing: "", t0: 0, spent: 0, did: 0, parent: "", cut: false, draft: { text: "", chips: [] }, notes: [], items: [{ id: "m1", at: 1, k: "me", t: "First words" }, { id: "a1", at: 2, k: "ans", t: "Yes" }], ...o });
const button = (d, t) => d.el.all("button").find((x) => x.textContent === t), type = async (d, t) => { const b = d.el.all("textarea")[0]; b.value = t; b.fire("input"); await nextTick(); };

test("where he was reading is there after a restart; at the end nothing is kept, and a deleted chat leaves nothing", async () => {
  const a = await again(1); a.putPlace("c", false, { k: "m7", y: 12 }); a.putPlace("c", true, { k: "m9", y: 1 }); a.putPlace("d", false, { k: "m1", y: 0 }); a.putPlace("d", false, null); await wait(900);
  const b = await again(2); assert.deepEqual(b.placeOf("c", false), { k: "m7", y: 12 }); assert.deepEqual(b.placeOf("c", true), { k: "m9", y: 1 }); assert.equal(b.placeOf("d", false), undefined);
  b.forget("c"); await wait(900); assert.equal(disk["kural.places"], undefined); disk["kural.places"] = "[broken"; assert.equal((await again(3)).placeOf("c", false), undefined); delete disk["kural.places"];
  const many = await again(4); for (let i = 0; i < 400; i++) many.putPlace("x" + i, false, { k: "m", y: i }); await wait(900); assert.equal(Object.keys(JSON.parse(disk["kural.places"])).length, 300); assert.ok(many.placeOf("x399", false)); delete disk["kural.places"];
});
test("a message he is changing stays while he looks into another chat, and after the chat was drawn anew; Cancel and an unchanged one leave nothing", async () => {
  const c = chat("e1"), other = chat("e2"), props = reactive({ c });
  let x = draw(Items, props); button(x, "Edit").click(); await nextTick(); await type(x, "First words, better"); props.c = other; await nextTick(); x.end(); x = draw(Items, { c: other }); assert.equal(x.el.all("textarea").length, 0); x.end();
  x = draw(Items, { c }); await nextTick(); assert.equal(x.el.all("textarea")[0].value, "First words, better"); button(x, "Cancel").click(); await nextTick(); x.end();
  x = draw(Items, { c }); await nextTick(); assert.equal(x.el.all("textarea").length, 0); button(x, "Edit").click(); await nextTick(); assert.equal(x.el.all("textarea")[0].value, "First words"); x.end(); x = draw(Items, { c }); await nextTick(); assert.equal(x.el.all("textarea").length, 0, "nothing was changed"); x.end();
});
test("a waiting message that Kural read while he was in another chat: his new words are in the box", async () => {
  const c = chat("e3", { status: "run", items: [{ id: "w1", at: 1, k: "me", t: "Then this", wait: true }] }); let x = draw(Items, { c }); button(x, "Edit").click(); await nextTick(); await type(x, "Then that"); x.end();
  delete c.items[0].wait; x = draw(Items, { c }); await nextTick(); assert.equal(x.el.all("textarea").length, 0); assert.equal(c.draft.text, "Then that"); assert.match(S.toast.text, /already read/); x.end(); x = draw(Items, { c }); assert.equal(c.draft.text, "Then that", "once"); x.end();
});
test("the key that closes the box of a waiting message is let go when the box is gone: no error", async () => {
  const c = chat("e5", { status: "run", items: [{ id: "w1", at: 1, k: "me", t: "Then this", wait: true }] }), x = draw(Items, { c }), was = console.error, said = []; console.error = (e) => said.push(e); button(x, "Edit").click(); await nextTick(); const b = x.el.all("textarea")[0]; button(x, "Cancel").click(); await nextTick();
  try { b.fire("keyup", { key: "Enter" }); } catch (e) { said.push(e); } console.error = was; assert.deepEqual(said, []); x.end();
});
test("a refused message is open again with his words", async () => {
  const c = chat("e4"), x = draw(Items, { c }); button(x, "Edit").click(); await nextTick(); await type(x, "First words, better"); x.el.all("form")[0].fire("submit"); await wait(20); assert.equal(x.el.all("textarea")[0]?.value, "First words, better"); x.end();
});
test("the heights of a row that had to break are kept too", () => {
  const l = fresh(["a", "b"]); split(l, l.at, "right", "b"); split(l, l.at, "right", "c"); l.root.high = [3, 1]; const t = tidy(JSON.parse(JSON.stringify(l))); assert.deepEqual(t.root.high, [3, 1]); assert.equal(place(t, 700, 900).panes.length, 3); assert.equal(panes(t).length, 3);
});
