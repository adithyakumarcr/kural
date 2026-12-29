// What other projects have to say, at their tab, in the list of projects and under the chats. And the Board, that is switched off.
import test from "node:test";
import assert from "node:assert/strict";
const noop = () => {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop }; globalThis.addEventListener = noop; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop }); globalThis.requestAnimationFrame = (f) => setTimeout(f);
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null, querySelectorAll: () => [], querySelector: () => null };
const { S, tells, wordOf, kept, busy, elsewhere, signs, planOf } = await import("../src/core/store.js"), A = await import("../src/core/actions.js"), { doIt } = await import("../src/voice/does.js"), { run } = await import("../src/core/keys.js"), { BOARD, KEYS } = await import("../../protocol/messages.mjs"), { newChat: blank } = await import("../../protocol/chat.mjs");
S.projects = [{ id: "p1", name: "weld", open: true }, { id: "p2", name: "scan", open: true }]; S.projectId = "p1"; 
const other = S.projects[1], add = (id, set, p = other) => (S.chats[id] = { ...blank({ id, project: p.id, title: id }), at: 1, ...set }), clear = () => { for (const id of Object.keys(S.chats)) if (S.chats[id].project !== S.projectId) delete S.chats[id]; };

test("chats of other projects: what needs him first, then what stopped, what is finished, what works; a quiet one says nothing", () => {
  clear(); add("quiet", { sign: "", seen: true }); add("works", { status: "run" }); add("ended", { sign: "done", seen: false }); add("asks", { status: "ask" }); add("broke", { cut: true, sub: "Kural was closed" });
  assert.deepEqual(tells(other.id).map((x) => x.c.id), ["asks", "broke", "ended", "works"]); assert.deepEqual(elsewhere.value.map((x) => [x.c.id, x.p.id]), ["asks", "broke", "ended", "works"].map((id) => [id, other.id]));
  assert.deepEqual(tells(other.id).map(wordOf), ["needs you", "stopped by itself", "finished, not opened yet", "working"]); S.chats.broke.sub = "The change is not committed"; assert.equal(wordOf(tells(other.id)[1]), "is not committed");
  S.projectId = other.id; assert.ok(!elsewhere.value.some((x) => x.p.id === other.id), "his own project's are in its list"); S.projectId = S.projects[0].id;
});
test("a project he took off the list is there again while a chat in it works or waits", () => {
  clear(); other.off = true; assert.equal(kept(other), false); add("ended", { sign: "done", seen: false }); assert.equal(kept(other), false); assert.equal(elsewhere.value.length, 0); add("asks", { status: "ask" }); assert.equal(kept(other), true); assert.equal(elsewhere.value[0].c.id, "asks"); other.off = false;
  clear(); add("broke", { cut: true, sub: "Kural was closed" }); assert.equal(busy(other), false, "he can take it off the list"); other.off = true; assert.equal(kept(other), false, "and then it is gone"); other.off = false;
});
test("a chat that stopped is put aside, and is quiet until something new stops it", () => {
  for (const set of [{ cut: true, sub: "Kural was closed", sign: "bad", seen: false }, { sub: "weld is not sent" }]) { clear(); add("broke", set); assert.equal(signs(other.id).bad, 1); S.chats.broke.closed = true; assert.equal(signs(other.id).bad, 0); assert.equal(elsewhere.value.length, 0); }
});
test("a plan nobody builds is put aside, and is quiet then", () => {
  clear(); const c = add("plan", { sub: "A plan is ready", status: "idle", sign: "", seen: true }); assert.ok(planOf(c)); assert.equal(signs(other.id).ask, 1); S.chats.plan.closed = true; assert.ok(!planOf(S.chats.plan)); assert.equal(signs(other.id).ask, 0); assert.equal(tells(other.id).length, 0);
});
test("a click goes to the chat in its project", async () => { clear(); add("asks", { status: "ask" }); const was = S.projectId; A.bring("asks"); assert.equal(S.projectId, other.id); assert.equal(S.chatId, "asks"); assert.equal(S.page, "chat"); S.projectId = was; });
test("the Board is off: its key does nothing, and whoever asks for it gets Chat", { skip: BOARD }, () => {
  assert.equal(KEYS["ctrl+3"], undefined); assert.ok(KEYS["ctrl+2"]); S.page = "code"; run("board"); assert.equal(S.page, "code"); assert.equal(doIt("board", {}), false); A.go("board"); assert.equal(S.page, "chat");
});
