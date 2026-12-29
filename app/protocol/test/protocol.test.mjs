import test from "node:test"; import assert from "node:assert/strict";
import { ACTIONS, EVENTS, check } from "../messages.mjs"; import { ask, serve, pair, no } from "../link.mjs"; import { newChat, apply, signs, metaOf, LINES } from "../chat.mjs"; import { standin } from "../standin/host.mjs";

test("a wrong message is refused with its reason", () => {
  assert.equal(check(ACTIONS, "chat.send", { id: "c", text: "hi" }), ""); assert.match(check(ACTIONS, "chat.send", { id: "c" }), /text is missing/); assert.match(check(ACTIONS, "chat.send", { id: "c", text: 3 }), /not s/);
  assert.match(check(ACTIONS, "chat.new", { project: "p", mode: "yolo" }), /mode/); assert.match(check(ACTIONS, "chat.send", { id: "c", text: "", x: 1 }), /unknown/); assert.match(check(ACTIONS, "constructor", {}), /no message/);
});
test("calls: answer, a no with a reason, an error, a dead link", async () => {
  const [a, b] = pair(); serve(b, { actions: ACTIONS, events: EVENTS, handlers: { "chat.stop": () => ({ x: 1 }), "chat.goOn": () => { throw no("ask", "Changed.", { path: "r/a" }); }, "chat.delete": () => { throw new Error("secret detail"); } } });
  const call = ask(a); assert.deepEqual(await call("chat.stop", { id: "1" }), { ok: true, x: 1 }); assert.deepEqual(await call("chat.goOn", { id: "1" }), { ok: false, why: "ask", t: "Changed.", path: "r/a" });
  const e = await call("chat.delete", { id: "1" }); assert.equal(e.ok, false); assert.doesNotMatch(e.t, /secret/); assert.equal((await call("chat.undelete", { id: "1" })).why, "later");
  const p = call("chat.stop", { id: "1" }); call.close(); assert.equal((await p).why, "gone"); assert.equal((await call("chat.stop", { id: "1" })).why, "gone");
});
test("events make the same chat on both sides, twice the same item is added once", () => {
  const c = newChat({ id: "c" }), l = [{ k: "add", item: { k: "me", id: "1", t: "a" } }, { k: "add", item: { k: "me", id: "1", t: "a" } }, { k: "add", item: { k: "ans", id: "2", t: "" } }, { k: "text", id: "2", add: "He" }, { k: "text", id: "2", add: "llo" }, { k: "add", item: { k: "term", id: "3" } }, { k: "out", id: "3", add: Array(LINES + 5).fill("x") }, { k: "nonsense", id: "3" }, { k: "set", id: "nope", set: { t: 1 } }];
  for (const e of l) apply(c, e); assert.equal(c.items.length, 3); assert.equal(c.items[1].t, "Hello"); assert.equal(c.items[2].out.length, LINES); apply(c, { k: "cut", id: "2" }); assert.equal(c.items.length, 1); apply(c, { k: "drop", id: "1" }); assert.equal(c.items.length, 0);
});
test("the signs of a project", () => {
  const m = (o) => metaOf(newChat({ project: "p", ...o })); assert.deepEqual(signs({ a: m({ status: "ask" }), b: m({ status: "run" }), c: m({ sign: "done", seen: false }), d: m({ sign: "done" }), e: m({ sign: "bad", seen: false }), f: m({ status: "run", project: "q" }) }, "p"), { ask: 1, bad: 1, done: 1, run: 1 });
});
test("the stand-in answers, asks, and the page ends with the same chat", async () => {
  const mine = {}, call = ask(standin({ speed: 50 }), { onEvent: (n, a) => { if (n === "chat.event" && mine[a.id]) { assert.equal(a.n, ++mine[a.id].n); apply(mine[a.id].chat, a.e); } } });
  const { state } = await call("app.hello"); assert.equal(state.projects.length, 3); const { id } = await call("chat.new", { project: "p-weld" }); mine[id] = await call("chat.open", { id }); await call("chat.send", { id, text: "Make it blue" });
  const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(f()); }; const c = mine[id].chat; await until(() => c.status === "ask"); await call("chat.answer", { id, item: c.items.findLast((i) => i.k === "ask").id, key: "yes" }); await until(() => c.status === "idle");
  assert.deepEqual(c, (await call("chat.open", { id })).chat); assert.deepEqual(c.items.map((i) => i.k), ["me", "step", "ask", "term", "files", "ans"]);
});
test("rows: only the lines that changed, null takes a field away, an unknown one does nothing", () => {
  const c = newChat({ id: "c", items: [{ k: "agents", id: "a", list: [{ chat: "1", state: "run", now: "Reading" }, { chat: "2", state: "wait" }] }] }), two = c.items[0].list[1]; apply(c, { k: "rows", id: "a", set: [["1", { state: "ok", now: null, tok: 5 }], ["9", { state: "ok" }]] }); assert.deepEqual(c.items[0].list, [{ chat: "1", state: "ok", tok: 5 }, { chat: "2", state: "wait" }]); assert.equal(c.items[0].list[1], two); apply(c, { k: "rows", id: "zz", set: [] });
});
