// "New chat" while the open one is new: a draft stays in its chat and a fresh one opens; an empty one is used again.
import test from "node:test";
import assert from "node:assert/strict"; import { watch } from "vue";

const noop = () => {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop };
globalThis.addEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat } = await import("../src/core/store.js");
const A = await import("../src/core/actions.js");
const until = async (f) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 5000) throw new Error("waited for " + f); await new Promise((r) => setTimeout(r, 10)); } };

A.boot();

test("New chat keeps an unsent draft", async () => {
  await until(() => S.ready && chat.value?.id);
  await A.newChat(); const first = S.chatId; await A.newChat(); assert.equal(S.chatId, first, "an empty one is used again");
  A.setDraft(S.open[first], "half a thought"); await A.newChat();
  assert.notEqual(S.chatId, first); assert.equal(S.open[first].draft.text, "half a thought"); assert.equal(S.open[S.chatId].draft.text, "");
  const second = S.chatId; A.addChip(S.open[second], { k: "file", t: "a", data: "x" }); await A.newChat(); assert.notEqual(S.chatId, second, "a chip counts too");
});

test("what he types while the new chat is being made is in the new one, not in the old one", async () => {
  const old = S.chatId; A.setDraft(S.open[old], "old words"); let on = null, held = 0; const was = globalThis.addEventListener; globalThis.addEventListener = (n, f, o) => { if (n === "keydown") { on = f; o.signal.addEventListener("abort", () => (on = null)); } };
  const press = (key, more) => on({ key, target: { closest: () => ({}) }, preventDefault: () => held++, stopPropagation: noop, ...more });
  try { const wait = A.newChat(); press("h"); press("i"); press("x"); press("Backspace"); press("Enter", { shiftKey: true }); press("Backspace"); press("t", { ctrlKey: true }); await wait; press("!"); await until(() => !on); } finally { globalThis.addEventListener = was; }
  assert.equal(held, 7); assert.notEqual(S.chatId, old); assert.equal(S.open[S.chatId].draft.text, "hi!"); assert.equal(S.open[old].draft.text, "old words");
});

test("Enter while the new chat is being made: the words go out as soon as it is there, what he types after that stays in the box", async () => {
  const old = S.chatId; let on = null; const was = globalThis.addEventListener, sent = []; globalThis.addEventListener = (n, f, o) => { if (n === "keydown") { on = f; o.signal.addEventListener("abort", () => (on = null)); } };
  const press = (key) => on({ key, target: { closest: () => ({}) }, preventDefault: noop, stopPropagation: noop }), stop = watch(() => S.sends, (id) => { if (id) { sent.push([id, S.open[id].draft.text]); S.open[id].draft = { text: "", chips: [] }; } }, { flush: "post" });      // (as the chat box does it)
  try { const wait = A.newChat(); press("Enter"); for (const k of "say hi") press(k); press("Enter"); for (const k of "and") press(k); await wait; await until(() => !on); await until(() => S.open[S.chatId].draft.text); } finally { globalThis.addEventListener = was; stop(); }
  assert.notEqual(S.chatId, old); assert.deepEqual(sent, [[S.chatId, "say hi"]]); assert.equal(S.open[S.chatId].draft.text, "and"); assert.equal(S.sends, "");
});

test("Code without a project is no empty page", async () => {
  const id = S.projectId; A.go("chat"); S.projectId = ""; A.go("code"); assert.equal(S.page, "chat"); A.go("welcome"); A.go("code"); assert.equal(S.page, "welcome");
  S.projectId = id; A.go("code"); assert.equal(S.page, "code"); A.go("chat");
});

test("Allow changes asks the one question; with several folders he answers on the project's page", () => {
  const p = S.projects.find((x) => x.id === S.projectId), was = p.repos, folder = (id, trust) => ({ id, name: id, dir: `/x/${id}`, trust });
  p.repos = [folder("a", "no")]; A.allowChanges(p.id); assert.deepEqual({ ...S.dialog }, { name: "trust", project: p.id, repo: "a" }); assert.equal(S.page, "chat"); S.dialog = null;
  p.repos = [folder("a", "no"), folder("b", "no")]; A.allowChanges(p.id); assert.equal(S.page, "project"); A.go("chat"); p.repos = was;
});

test("a chat he hasn't seen for a while leaves the page and is read again; one with his words in its box stays", async () => {
  const l = []; for (const c of Object.values(S.chats)) if (c.status === "idle" && c.project === S.projectId && !c.parent && !c.wrote && l.length < 2) { await A.openChat(c.id); await until(() => S.open[c.id]); if (S.open[c.id].items.length && !S.open[c.id].draft.text && !S.open[c.id].draft.chips.length) l.push(c.id); }
  const [a, b] = l; assert.ok(b); A.setDraft(S.open[b], "not sent yet");
  await A.newChat(); const now = Date.now(), n = S.open[a].items.length, min = 6e4; A.rest(now); A.rest(now + 14 * min); assert.ok(S.open[a]); A.rest(now + 16 * min); assert.equal(S.open[a], undefined); assert.ok(S.open[b], "his words"); assert.ok(S.open[S.chatId], "he looks at it");
  await A.openChat(a); await until(() => S.open[a]); assert.equal(S.open[a].items.length, n); A.rest(now + 99 * min); assert.ok(S.open[a]);
});
