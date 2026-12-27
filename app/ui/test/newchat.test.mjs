// "New chat" while the open one is new: a draft stays in its chat and a fresh one opens; an empty one is used again.
import test from "node:test";
import assert from "node:assert/strict";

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
