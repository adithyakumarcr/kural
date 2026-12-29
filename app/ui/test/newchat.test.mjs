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

test("without Claude, and ready for ChatGPT, a chat without a message takes ChatGPT's model by itself; back with Claude, never against a choice of his", async () => {
  const was = [S.claude, S.ais, S.faults, globalThis.localStorage], kept = {}, model = (id) => S.chats[id].model || "", rest = () => new Promise((r) => setTimeout(r, 60)); Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) } });
  const put = (state, o = {}, ai = "ok") => { S.claude = { state, models: [], ...o }; S.ais = { codex: { state: ai, limits: {}, models: [{ id: "codex:gpt-6", name: "GPT-6" }, { id: "codex:gpt-6-mini", name: "GPT-6 Mini" }] } }; };
  try {
    put("ok"); await A.newChat(); const id = S.chatId; A.setDraft(S.open[id], "typed, not sent"); await rest(); assert.equal(model(id), "");
    const said = Object.values(S.open).find((c) => c.items.some((i) => i.k === "me")) || Object.values(S.chats).find((c) => c.wrote && !c.parent), old = said && (said.model || "");
    put("missing", {}, "out"); await rest(); assert.equal(model(id), "", "ChatGPT isn't ready");
    put("missing", { had: true }); await rest(); assert.equal(model(id), "", "he works with Claude: this is only a failure");
    S.faults = [{ id: "claude", tone: "grey", t: "Installing Claude Code, 5 s" }]; put("missing"); await rest(); assert.equal(model(id), "", "Claude is just being installed"); S.faults = [];
    await until(() => model(id) === "codex:gpt-6"); assert.equal(kept["kural.model"], undefined, "that was no choice of his"); if (said) assert.equal(S.chats[said.id].model || "", old, "a chat with messages keeps its model");
    assert.equal(A.lastModel(), "codex:gpt-6", "the Welcome page has no line about Claude then"); await A.newChat(); const two = S.chatId; assert.notEqual(two, id); await until(() => model(two) === "codex:gpt-6");
    put("look"); await rest(); assert.equal(model(two), "codex:gpt-6"); put("ok"); await rest(); await until(() => model(two) === "" && model(id) === "");
    A.setChat(two, { model: "opus" }); await until(() => model(two) === "opus"); assert.equal(kept["kural.model"], "opus"); put("out"); await rest(); assert.equal(model(two), "opus"); assert.equal(model(id), "");
  } finally { [S.claude, S.ais, S.faults] = was; Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: was[3] }); }
});

test("New chat starts in Agent or Auto, as he chose it last; an empty one that stood in Plan is a new one again", async () => {
  await A.newChat(); const mode = () => S.chats[S.chatId].mode, set = async (m) => { const id = S.chatId; await A.setChat(id, { mode: m }); await until(() => S.chats[id].mode === m); };
  await set("auto"); A.setDraft(S.open[S.chatId], "words"); await A.newChat(); await until(() => mode() === "auto"); await set("plan"); const id = S.chatId; await A.newChat(); assert.equal(S.chatId, id); await until(() => mode() === "auto");
  A.setDraft(S.open[S.chatId], "words"); const worded = S.chatId; await A.newChat(); const empty = S.chatId; await A.openChat(worded); await set("agent"); await until(() => S.chats[empty].mode === "agent"); await set("auto"); await until(() => S.chats[empty].mode === "auto");      // one that waits follows him
  await A.openChat(empty); await set("agent"); await until(() => S.chats[worded].mode === "agent"); await set("auto"); await new Promise((r) => setTimeout(r, 100)); assert.equal(S.chats[worded].mode, "agent", "his words in Agent don’t become Auto by themselves"); await set("agent");
});
