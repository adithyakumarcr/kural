import { stateOf } from "../src/core/store.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createDrafts } from "../src/core/drafts.js";
import { createLink } from "../src/core/link.js";
import { when, group } from "../src/core/store.js";
import { shouldTell } from "../src/core/notify.js";
import { pair, serve } from "../../protocol/link.mjs";
import { ACTIONS, EVENTS } from "../../protocol/messages.mjs";

test("a draft is saved once, shortly after typing, and the chips stay with it", async () => {
  const sent = [], timers = [];
  const d = createDrafts({ send: async (id, x) => (sent.push([id, x.text]), { ok: true }), later: (f) => timers.push(f) - 1, cancel: () => {} });
  let text = "a";
  const get = () => ({ text, chips: [] });
  d.changed("c", get); text = "ab"; d.changed("c", get);
  assert.equal(timers.length, 1);
  await timers[0]();
  assert.deepEqual(sent, [["c", "ab"]]);
});

test("a draft that could not be saved stays ours and goes again", async () => {
  let ok = false;
  const sent = [], d = createDrafts({ send: async (id, x) => (sent.push(x.text), ok ? { ok: true } : { ok: false, why: "gone" }), later: (f) => f(), cancel: () => {} });
  d.changed("c", () => ({ text: "x", chips: [] }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(d.isDirty("c"), true);
  ok = true; d.flushAll(() => ({ text: "x", chips: [] }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(d.isDirty("c"), false);
  assert.deepEqual(sent, ["x", "x"]);
});

test("calls made before the link stands wait for it; a new link takes over", async () => {
  const ups = [];
  const link = createLink({ onEvent: () => {}, onUp: () => ups.push(1), win: {}, pick: () => {} });
  const first = link("app.hello");
  const host = (name) => { const [a, b] = pair(); serve(b, { actions: ACTIONS, events: EVENTS, handlers: { "app.hello": () => ({ from: name }) } }); return a; };
  link.use(host("one"));
  assert.equal((await first).from, "one");
  link.lost(); link.use(host("two"));
  assert.equal((await link("app.hello")).from, "two");
  assert.equal(ups.length, 2);
});

test("when and group speak of days", () => {
  const now = new Date(2026, 11, 25, 15, 0).getTime();
  assert.equal(when(new Date(2026, 11, 25, 9, 5).getTime(), now), "09:05");
  assert.equal(when(new Date(2026, 11, 23, 9, 5).getTime(), now), "Wed");
  assert.equal(group(now - 3600e3, now), "today");
  assert.equal(group(now - 3 * 864e5, now), "week");
  assert.equal(group(now - 30 * 864e5, now), "older");
});

test("he is told only when he is not looking", () => {
  assert.equal(shouldTell("off", { focused: false, onScreen: false }), false);
  assert.equal(shouldTell("away", { focused: true, onScreen: false }), false);
  assert.equal(shouldTell("away", { focused: false, onScreen: true }), true);
  assert.equal(shouldTell("always", { focused: true, onScreen: false }), true);
  assert.equal(shouldTell("always", { focused: true, onScreen: true }), false);
  assert.equal(shouldTell("always", { focused: true, onScreen: false, board: true }), false);   // the Board shows it already
});

test("chips go to the host only when they changed, and no whole picture is compared", async () => {
  const out = [], d = createDrafts({ send: async (id, x) => (out.push(x), { ok: true }), later: () => 1, cancel() {} });
  const pic = { k: "img", t: "a.png", data: "x".repeat(2e6) }, draft = { text: "a", chips: [pic] };
  d.changed("c", () => draft); d.flush("c", () => draft);
  draft.text = "ab"; d.changed("c", () => draft); d.flush("c", () => draft);
  assert.equal(out[0].chips.length, 1); assert.deepEqual(out[1], { text: "ab", n: 0 });
  draft.chips = []; d.changed("c", () => draft); d.flush("c", () => draft);
  assert.deepEqual(out[2], { text: "ab", n: 0, chips: [] });
});

test("a draft carries the number the page has seen, and a newer one of the host drops what still waits", async () => {
  const got = [], waits = []; let n = 0;
  const d = createDrafts({ send: async (id, x) => (got.push(x), { ok: true }), num: () => n, later: (f) => waits.push(f), cancel: (t) => { waits[t - 1] = null; } });
  d.changed("c", () => ({ text: "a", chips: [] })); d.newer("c", { text: "from the host", chips: [] }); n = 1;
  waits.forEach((f) => f?.()); await 0; assert.deepEqual(got, []);
  d.changed("c", () => ({ text: "from the host and more", chips: [] })); d.flush("c", () => ({ text: "from the host and more", chips: [] })); await 0;
  assert.equal(got[0].n, 1);
});

test("one reading of how a chat stands: a failed push and a cut chat stay red after he looked", () => {
  const c = { status: "idle", sub: "", sign: "", seen: true, cut: false };
  assert.equal(stateOf(c), "");
  assert.equal(stateOf({ ...c, sub: "cell-panel is not sent" }), "bad");
  assert.equal(stateOf({ ...c, cut: true, sub: "Stopped when Kural closed" }), "bad");
  assert.equal(stateOf({ ...c, cut: true, sub: "Stopped" }), "");       // he stopped it himself
  assert.equal(stateOf({ ...c, seen: false, sign: "done" }), "done");
});

test("words typed while the host hangs, or with a full disk, stay his: only a yes of the host takes their mark away", async () => {
  for (const why of ["slow", "gone", "disk"]) {
    let answer; const jobs = [], d = createDrafts({ send: () => new Promise((r) => { answer = r; }), later: (f) => jobs.push(f), cancel: () => {} });
    d.changed("c", () => ({ text: "one", chips: [] })); jobs.shift()(); answer({ ok: false, why }); await new Promise((r) => setTimeout(r)); assert.equal(d.isDirty("c"), true, why);
    d.flush("c", () => ({ text: "one", chips: [] })); d.changed("c", () => ({ text: "one two", chips: [] })); answer({ ok: true }); await new Promise((r) => setTimeout(r)); assert.equal(d.isDirty("c"), true, "the newer words still wait");
    jobs.at(-1)(); answer({ ok: true }); await new Promise((r) => setTimeout(r)); assert.equal(d.isDirty("c"), false);
  }
});
