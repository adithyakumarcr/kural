const test = require("node:test"), assert = require("node:assert/strict"), { EventEmitter } = require("events");
const { FRAME, FRAME_EVENTS, check } = require("../../protocol/messages.mjs");
function setup(up = true) {
  const told = [], ipc = new EventEmitter(); ipc.handle = (n, f) => { ipc.ask = (...a) => f({}, ...a); };
  const wc = Object.assign(new EventEmitter(), { ipc, sent: [], send: (...a) => wc.sent.push(a) }), page = { up };
  const A = require("../ask")({ emit: (n, a) => { assert.equal(check(FRAME_EVENTS, n, a), ""); told.push([n, a]); }, up: () => page.up, wait: 40 }); A.attach(wc, "p1");
  return { A, wc, ipc, told, page };
}
const q = { type: "warning", message: "Delete a.js?", buttons: ["Delete", "Cancel"], cancel: 1 };

test("the page has the question: it may take as long as he likes, and his answer goes back", async () => {
  const { A, wc, ipc, told } = setup(), r = ipc.ask(7, q), { id, project, ask } = told[0][1]; assert.deepEqual([told[0][0], project, ask], ["code.ask", "p1", q]);
  assert.equal(check(FRAME, "code.asked", { id }), ""); A.has(id); await new Promise((d) => setTimeout(d, 80));
  A.link({ id, n: 2 }); assert.deepEqual(wc.sent, [["vscode:kuralAskLink", 7, 2]]);
  const a = { id, button: 0, checked: true, values: ["x"] }; assert.equal(check(FRAME, "code.answer", a), ""); A.answer(a); A.answer({ id, button: 1 });
  assert.deepEqual(await r, { button: 0, checkboxChecked: true, values: ["x"] }); assert.equal(told.length, 1);
});
test("no page, a page that says nothing, or one that loads again: VS Code asks itself", async () => {
  assert.equal(await setup(false).ipc.ask(1, q), null);
  const s = setup(); assert.equal(await s.ipc.ask(1, q), null); assert.deepEqual(s.told.map(([n]) => n), ["code.ask", "code.ask.end"]);
  const two = [s.ipc.ask(2, q), s.ipc.ask(3, q)]; for (const [n, a] of s.told) if (n === "code.ask") s.A.has(a.id); s.A.lost(); assert.deepEqual(await Promise.all(two), [null, null]);
});
test("whoever asked gives up, or its window goes: the page puts the question away", async () => {
  const s = setup(), a = s.ipc.ask(1, q), b = s.ipc.ask(2, q); for (const [, x] of [...s.told]) s.A.has(x.id);
  s.ipc.emit("vscode:kuralAskEnd", {}, 1); assert.equal(await a, null); assert.equal(s.told.filter(([n]) => n === "code.ask.end").length, 1);
  s.wc.emit("destroyed"); assert.equal(await b, null); assert.equal(s.told.filter(([n]) => n === "code.ask.end").length, 2);
});
test("the list of the bell and how dark it is go to the page; a workbench that loads again or a page that goes closes them", () => {
  const { ipc, wc, told, A } = setup(); wc.isDestroyed = () => false;
  ipc.emit("vscode:kuralBell", {}, { quiet: false, items: [{ id: 1, kind: "bad", from: "Git", run: false, t: ["No ", { t: "remote" }], does: [{ t: "Retry", main: true }] }] }); ipc.emit("vscode:kuralDim", {}, "quick");
  assert.deepEqual([told[0][0], told[0][1].project, told[0][1].bell.items[0].id, told[1]], ["code.bell", "p1", 1, ["code.dim", { project: "p1", on: "quick" }]]);
  A.lost(); assert.deepEqual(wc.sent, [["vscode:kuralBellDo", "hide"]]);
  told.length = 0; wc.emit("did-start-navigation", { isMainFrame: true }); assert.deepEqual(told, [["code.bell", { project: "p1" }], ["code.dim", { project: "p1", on: "" }]]);
  for (const a of [{ what: "hide" }, { what: "do", id: 1, n: 0 }]) assert.equal(check(FRAME, "code.bell", a), "");
});
