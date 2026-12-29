// The rows and panes of the chats: every rule of core/panes.js.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../src/core/panes.js";

const show = (l) => { const one = (x) => (x.kids ? `${x.dir === "row" ? "R" : "C"}(${x.kids.map(one).join(" | ")})` : x.tabs.map((t) => (t === x.on ? t.toUpperCase() : t)).join("")); return one(l.root); };
const at = (l) => P.active(l).on, idOf = (l, c) => P.paneOf(l, c).id;
/** Whatever happens: a chat stands once, no pane is empty beside another, the active one is there, no split has one part. */
function whole(l) {
  const all = P.tabs(l), p = P.panes(l); assert.equal(new Set(all).size, all.length, show(l)); assert.ok(p.length <= P.MAX); assert.ok(p.some((x) => x.id === l.at)); assert.equal(new Set(p.map((x) => x.id)).size, p.length);
  if (p.length > 1) assert.ok(p.every((x) => x.tabs.length)); for (const x of p) assert.ok(!x.tabs.length || x.tabs.includes(x.on), show(l));
  (function look(x, dir) { if (!x.kids) return; assert.ok(x.kids.length > 1); assert.equal(x.kids.length, x.sizes.length); assert.notEqual(x.dir, dir, show(l)); x.kids.forEach((k) => look(k, x.dir)); })(l.root);
}

test("a chat opens beside the one he looks at, once, and an empty one gives its place", () => {
  const l = P.fresh(["a", "b"]); assert.equal(at(l), "a"); P.open(l, "c"); assert.equal(show(l), "aCb"); P.open(l, "b"); assert.equal(show(l), "acB");
  P.open(l, "a"); P.open(l, "d", { instead: "a" }); assert.equal(show(l), "Dcb"); P.open(l, "c", { instead: "d" }); assert.equal(show(l), "dCb", "open already: nothing gives way"); whole(l);
});
test("closing: the right one follows, the last of a pane takes the pane along, reopening puts it back", () => {
  const l = P.fresh(["a", "b", "c"]); P.open(l, "b"); P.close(l, "b"); assert.equal(show(l), "aC"); P.close(l, "c"); assert.equal(show(l), "A");
  assert.equal(P.reopen(l), "c"); assert.equal(P.reopen(l), "b"); assert.equal(show(l), "aBc"); assert.equal(P.reopen(l), "");
  P.split(l, l.at, "right", "c"); assert.equal(show(l), "R(aB | C)"); P.close(l, "c"); assert.equal(show(l), "aB"); assert.equal(at(l), "b"); P.reopen(l); assert.equal(show(l), "abC", "its pane is gone: beside the others"); whole(l);
  P.close(l, "a"); P.remove(l, "a"); assert.equal(P.reopen(l), "", "a deleted chat doesn't come back"); P.close(l, "b"); assert.equal(P.reopen(l, () => false), ""); P.close(l, "c"); assert.deepEqual(P.tabs(l), []); whole(l);
});
test("a deleted chat comes back to its place, and never twice", () => {
  const l = P.fresh(["a", "b", "c"]); P.open(l, "b"); const at = P.placeOf(l, "b"); P.remove(l, "b"); assert.equal(show(l), "aC"); P.putBack(l, at); P.putBack(l, at); assert.equal(show(l), "aBc"); assert.equal(P.placeOf(l, "x"), null); P.putBack(l, null); P.remove(l, "b"); P.putBack(l, { ...at, pane: "gone" }); assert.equal(show(l), "aC"); whole(l);
});
test("close others keeps the other panes", () => { const l = P.fresh(["a", "b", "c", "d"]); P.split(l, l.at, "right", "d"); P.closeOthers(l, "b"); assert.equal(show(l), "R(B | D)"); assert.equal(at(l), "b"); assert.equal(l.gone.length, 2); whole(l); });
test("moving: i counts the row as he sees it", () => {
  const l = P.fresh(["a", "b", "c"]), p = l.at; P.move(l, "a", p, 3); assert.equal(show(l), "bcA"); P.move(l, "a", p, 0); assert.equal(show(l), "Abc"); P.move(l, "a", p, 1); assert.equal(show(l), "Abc", "its own place"); P.move(l, "a", p, 2); assert.equal(show(l), "bAc");
  P.split(l, p, "right", "c"); P.move(l, "b", idOf(l, "c"), 0); assert.equal(show(l), "R(A | Bc)"); P.move(l, "a", idOf(l, "c"), 9); assert.equal(show(l), "bcA", "an empty pane goes"); P.move(l, "a", "nowhere", 0); whole(l);
});
test("splitting: at most four, a lone chat not beside itself, but it may move its pane", () => {
  const l = P.fresh(["a", "b", "c", "d", "e"]); assert.ok(P.split(l, l.at, "right", "b")); assert.ok(P.split(l, idOf(l, "b"), "down", "c")); assert.equal(show(l), "R(Ade | C(B | C))"); assert.equal(at(l), "c");
  assert.equal(P.split(l, idOf(l, "c"), "left", "c"), false); assert.ok(P.split(l, idOf(l, "a"), "left", "c"), "a pane of one chat goes elsewhere"); assert.equal(show(l), "R(C | Ade | B)"); whole(l);
  assert.ok(P.split(l, idOf(l, "b"), "up", "d")); assert.equal(P.split(l, idOf(l, "b"), "up", "e"), false, "four are the most"); assert.ok(P.split(l, idOf(l, "a"), "right", "b")); assert.equal(show(l), "R(C | Ae | B | D)"); whole(l);
  P.across(l, "d"); assert.equal(show(l), "R(cD | Ae | B)"); P.across(l, "nobody"); whole(l);
});
test("Ctrl Tab walks through all rows", () => { const l = P.fresh(["a", "b", "c"]); P.split(l, l.at, "right", "c"); P.step(l, 1); assert.equal(at(l), "a"); P.step(l, -1); assert.equal(at(l), "c"); P.step(l, -1); assert.equal(at(l), "b"); const one = P.fresh(["a"]); P.step(one, 1); assert.equal(at(one), "a"); });
test("places: side by side with room, below each other without, no pane under its least", () => {
  const l = P.fresh(["a", "b", "c"]); P.split(l, l.at, "right", "b"); P.split(l, idOf(l, "b"), "right", "c"); assert.equal(P.needs(l.root), 960); assert.deepEqual(P.place(l, 1200, 800).panes.map((p) => p.w), [400, 400, 400]); l.root.sizes = [2, 1, 1];
  const r = P.place(l, 1200, 800); assert.deepEqual(r.panes.map((p) => [p.x, p.w, p.h]), [[0, 560, 800], [560, 320, 800], [880, 320, 800]]); assert.deepEqual(r.bars.map((b) => [b.dir, b.x, b.len]), [["row", 560, 800], ["row", 880, 800]]);
  const s = P.place(l, 500, 900); assert.ok(s.panes.every((p) => p.w === 500)); assert.equal(s.panes.reduce((n, p) => n + p.h, 0), 900); assert.equal(s.bars[0].dir, "col"); assert.ok(P.place(l, 300, 90).panes.every((p) => p.h > 0), "smaller than small: still all there");
  P.resize(r.bars[0], -100); assert.deepEqual(P.place(l, 1200, 800).panes.map((p) => p.w), [460, 420, 320]); P.resize(P.place(l, 1200, 800).bars[0], -900); assert.deepEqual(P.place(l, 1200, 800).panes.map((p) => p.w), [320, 560, 320]);
  P.equal(l.root); assert.deepEqual(P.place(l, 1200, 800).panes.map((p) => p.w), [400, 400, 400]);
});
test("a row without room breaks into even lines, and their line can be moved", () => {
  const l = P.fresh(["a", "b", "c", "d"]); for (const c of "dcb") P.split(l, idOf(l, "a"), "right", c); assert.equal(show(l), "R(A | B | C | D)"); const spots = () => P.place(l, 1200, 800).panes.map((p) => [p.x, p.y, p.w, p.h]);
  assert.deepEqual(spots(), [[0, 0, 600, 400], [600, 0, 600, 400], [0, 400, 600, 400], [600, 400, 600, 400]]); const { bars } = P.place(l, 1200, 800); assert.deepEqual(bars.map((b) => [b.key, b.i, b.dir]), [["sizes", 1, "row"], ["high", 1, "col"], ["sizes", 3, "row"]]);
  P.resize(bars[1], 100); assert.deepEqual(spots().map((r) => r[3]), [500, 500, 300, 300]); P.resize(P.place(l, 1200, 800).bars[2], -100); assert.deepEqual(spots()[3], [500, 500, 700, 300]); P.equal(l.root); assert.deepEqual(spots(), [[0, 0, 600, 400], [600, 0, 600, 400], [0, 400, 600, 400], [600, 400, 600, 400]]);
  assert.deepEqual(P.place(l, 1300, 800).panes.map((p) => p.w), [325, 325, 325, 325]); assert.deepEqual(P.place(l, 700, 900).panes.map((p) => p.w), [350, 350, 350, 350]); P.close(l, "d"); assert.deepEqual(P.place(l, 700, 900).panes.map((p) => p.w), [350, 350, 700]);
});
test("landing: a place in the row, a half, the lower half when narrow, nothing when nothing would change", () => {
  const l = P.fresh(["a", "b"]), r = P.place(l, 800, 600).panes[0], id = l.at, o = { mids: [50, 150], room: 800 };
  assert.deepEqual(P.landing(l, r, 160, 10, "a", o), { pane: id, i: 2 }); assert.deepEqual(P.landing(l, r, 10, 10, "a", o), { pane: id, i: 0 }); assert.deepEqual(P.landing(l, r, 100, 300, "a", o), { pane: id, side: "left" }); assert.deepEqual(P.landing(l, r, 700, 300, "a", o), { pane: id, side: "right" });
  assert.deepEqual(P.landing(l, r, 700, 500, "a", { ...o, room: 500 }), { pane: id, side: "down" }); assert.equal(P.landing(l, r, 700, 100, "a", { ...o, room: 500 }), null); assert.equal(show(l), "Ab", "looking changes nothing");
  const one = P.fresh(["a"]); assert.equal(P.landing(one, P.place(one, 800, 600).panes[0], 700, 300, "a", o), null); assert.deepEqual(P.landing(one, P.place(one, 800, 600).panes[0], 700, 300, "x", o), { pane: one.at, side: "right" }, "from the list of chats");
  const f = P.fresh(["a", "b", "c", "d", "e"]); for (const c of "bcd") P.split(f, idOf(f, "a"), "right", c); const q = P.place(f, 1600, 600).panes; assert.deepEqual(P.landing(f, q[1], q[1].x + 9, 300, "e", { room: 1600 }), { pane: q[1].pane.id }, "four are there: into that pane"); assert.equal(P.landing(f, q[0], 9, 300, "e", { room: 1600 }), null);
});
test("what was saved comes back whole, also from nonsense", () => {
  const l = P.fresh(["a", "b", "c"]); P.split(l, l.at, "right", "c"); P.close(l, "b"); const save = JSON.parse(JSON.stringify(l)); assert.deepEqual(P.tidy(save), save); assert.equal(show(P.tidy(save, (c) => c !== "c")), "A"); assert.deepEqual(P.tidy(save, (c) => c !== "b").gone, []);
  for (const x of [null, 7, {}, { root: {} }, { root: { kids: "x" } }, { root: { kids: [{ tabs: ["a", "a", 3] }, { tabs: ["a"] }, null], sizes: ["x"] }, at: "?" }, { root: { dir: "col", kids: "abcdef".split("").map((c) => ({ tabs: [c], on: "z" })) }, gone: [null, 1] }]) whole(P.tidy(x));
});
test("two thousand steps at random keep it whole", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, pick = (a) => a[rnd(a.length)], l = P.fresh(["a"]), names = "abcdefghijkl".split("");
  for (let i = 0; i < 2000; i++) {
    const c = pick(names), p = pick(P.panes(l)).id;
    [() => P.open(l, c, { instead: pick(["", P.active(l).on]) }), () => P.close(l, c), () => P.remove(l, c), () => P.reopen(l), () => P.move(l, c, p, rnd(5)), () => P.split(l, p, pick(["left", "right", "up", "down"]), c), () => P.across(l, c), () => P.closeOthers(l, c), () => P.step(l, pick([1, -1])), () => P.focus(l, p)][rnd(10)]();
    whole(l); const W = 200 + rnd(1600), H = 300 + rnd(700), { panes, bars } = P.place(l, W, H), folded = panes.some((x) => x.h === P.HEAD); assert.equal(panes.length, P.panes(l).length); assert.ok(folded ? bars.length < panes.length : bars.length === panes.length - 1);
    assert.equal(panes.reduce((s, x) => s + x.w * x.h, 0), W * H); assert.ok(panes.find((x) => x.pane.id === l.at).h > P.HEAD); if (bars.length) P.resize(pick(bars), rnd(400) - 200); assert.ok(panes.every((x) => x.w > 0 && x.h > 0));
  }
});
test("too many on top of each other: the one he is in stays readable, the others keep their row of tabs", () => {
  const l = P.fresh(["a", "b", "c"]); P.split(l, l.at, "right", "b"); P.split(l, idOf(l, "b"), "right", "c"); P.focus(l, idOf(l, "b"));
  const low = P.place(l, 360, 600); assert.deepEqual(low.panes.map((p) => p.h), [40, 520, 40]); assert.equal(low.bars.length, 0); assert.deepEqual(low.panes.map((p) => p.y), [0, 40, 560]);
  P.focus(l, idOf(l, "c")); assert.deepEqual(P.place(l, 360, 600).panes.map((p) => p.h), [40, 40, 520]); assert.ok(P.place(l, 360, 780).panes.every((p) => p.h === 260)); assert.ok(P.place(l, 1200, 300).panes.every((p) => p.h === 300));
});
