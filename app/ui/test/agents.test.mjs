// Agents in the page: the words of their card, an agent's own chat in the place of the leading one, and what never shows an agent.
import test from "node:test";
import assert from "node:assert/strict";

const noop = () => {}, told = [];
globalThis.window = { location: { search: "?speed=100" }, addEventListener: noop, kural: { frame: { call: async (n, a) => { told.push([n, a]); return {}; }, on: noop } } };
globalThis.addEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.CSS = { escape: String };
globalThis.document = { createElement: () => ({}), querySelector: () => null, documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat, near, inSight, signs } = await import("../src/core/store.js"), A = await import("../src/core/actions.js"), { notify } = await import("../src/core/notify.js"), { esc } = await import("../src/core/keys.js");
const { word, said, trouble, grouped, took, short } = await import("../src/views/chat/agents.js");
delete globalThis.window.kural; S.app = false;      // a plain page with the pretended host
const until = async (f) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 8000) throw new Error("waited for " + f); await new Promise((r) => setTimeout(r, 5)); } };
A.boot(); await until(() => S.ready && chat.value?.id);
const card = () => chat.value.items.findLast((i) => i.k === "agents"), press = () => { let used = false; esc({ key: "Escape", preventDefault: () => (used = true), stopPropagation: noop }); return used; };

test("a line says what is, never done for something that wasn't", () => {
  assert.equal(word({ state: "run", now: "Reading `a.py`" }), "Reading a.py"); assert.equal(word({ state: "run", now: "" }), "Working");
  assert.equal(word({ state: "ok", files: 2 }), "2 files changed"); assert.equal(word({ state: "ok" }), "Done"); assert.equal(word({ state: "ask", now: "x" }), "Needs you");
  assert.equal(word({ state: "err", why: "No internet" }), "No internet"); assert.equal(word({ state: "err" }), "Failed"); assert.equal(word({ state: "stopped", why: "No internet. Kural continues when you are back." }), "No internet. Kural continues when you are back."); assert.equal(word({ state: "stopped" }), "Stopped"); assert.equal(word({ state: "stopped", why: "Kural was closed" }), "Stopped, Kural was closed");
  const it = (...l) => ({ list: l.map((state) => ({ state })) });
  assert.equal(said(it("ok", "ok", "ok"), 72), "3 agents worked 1 min 12 s"); assert.equal(said(it("ok", "err", "stopped"), 5), "3 agents worked 5 s, 1 failed, 1 stopped"); assert.equal(said(it("stopped", "stopped"), 4), "2 agents stopped after 4 s"); assert.equal(said(it("err"), 4), "1 agent failed after 4 s"); assert.equal(said(it("ok"), 1), "1 agent worked 1 s");
  assert.equal(trouble(it("ok", "ok")), false); assert.equal(trouble(it("ok", "err")), true);
});

test("many stand in groups, those that need him first, and what they took is one quiet line", () => {
  const l = ["run", "ok", "ask", "wait", "run", "err"].map((state, i) => ({ chat: `c${i}`, state, tok: 200000 })); assert.deepEqual(grouped(l, true).map((r) => r.cap || r.x), ["Needs you", "c2", "Failed", "c5", "Working", "c0", "c4", "Waiting for memory", "c3", "Done", "c1"]); assert.equal(grouped(l)[4].n, 2); assert.equal(word({ state: "wait" }, true), "Waits for memory");
  assert.equal(took(l, ["5 hours", { used: 37.6 }]), "1.2 M tokens, 62 % of the 5 hours left"); assert.equal(took(l), "1.2 M tokens"); assert.equal(took([{ state: "run" }], ["Week", { used: 5 }]), ""); assert.deepEqual([999, 1500, 12345678].map(short), ["999", "2 k", "12 M"]);
});

test("a word starts them, the agents are in no list, and one opens in the place of the chat that leads", async () => {
  await A.newChat(); await A.send(chat.value, "with 3 agents: count, slow, ask", []); await until(() => card()?.list.some((x) => x.state === "ask"));
  const lead = S.chatId, [one, two] = card().list;
  assert.ok(!A.listed(S.projectId).some((c) => c.parent)); assert.equal(signs(S.projectId).ask, 1, "the question of an agent counts once");
  await A.openChat(one.chat); assert.equal(S.chatId, lead, "the tab stays the leading chat's"); assert.equal(near.value.id, one.chat); S.win.focused = true; S.page = "chat"; assert.deepEqual(inSight(), [one.chat]);
  assert.equal(press(), true); await until(() => near.value.id === lead); assert.equal(S.open[one.chat].status, "run", "Esc stopped nothing"); assert.notEqual(S.open[lead].status, "idle");
  // one question, two places
  const q = chat.value.items.findLast((i) => i.k === "ask"); assert.equal(q.agent.chat, two.chat); await A.openAgent(lead, two.chat);
  await A.answer(near.value, near.value.items.findLast((i) => i.k === "ask").id, "yes"); await until(() => S.open[lead].items.find((i) => i.id === q.id).done); assert.equal(S.open[lead].status, "run");
  // Stop in an agent's own view stops that one only
  await A.stop(near.value); await until(() => card().list[1].state === "stopped"); assert.equal(card().list[0].state, "run"); assert.equal(card().state, "run");
  await A.openChat(lead); assert.equal(near.value.id, lead, "the tab leads back"); await A.stopAgents(lead); await until(() => card().state === "stopped"); assert.ok(card().list.every((x) => x.state !== "run"));
  await A.goAgents(lead); assert.equal(card().state, "run"); await A.stop(chat.value); await until(() => chat.value.status === "idle");
});

test("an agent's events don't draw every list again", () => {
  const id = Object.values(S.chats).find((c) => c.parent).id, was = S.chats[id]; A.onEvent("chat.meta", { id, set: { sub: "Reading b.py" } }); assert.equal(S.chats[id], was); assert.equal(S.chats[id].sub, "Reading b.py");
});

test("a notice names the chat that leads, and only when an agent asks", () => {
  const a = Object.values(S.chats).find((c) => c.parent); window.kural = { frame: { call: async (n, x) => told.push([n, x]), on: noop } }; S.app = true; S.win.focused = false; told.length = 0;
  notify({ chat: a.id, kind: "done", t: "x" }); assert.equal(told.length, 0); notify({ chat: a.id, kind: "ask", t: "Run it?" }); assert.equal(told[0][1].chat, a.parent); assert.ok(told[0][1].title.endsWith(S.chats[a.parent].title)); S.app = false;
});

test("a line names the model an agent works with, also the usual one, which has no id", async () => {
  const { worksWith } = await import("../src/core/ais.js"), was = S.claude.models; S.claude.models = [{ id: "opus", name: "Opus 5.5" }, { id: "haiku", name: "Haiku 5.5" }];
  assert.equal(worksWith(""), "Opus 5.5"); assert.equal(worksWith("haiku"), "Haiku 5.5"); assert.equal(worksWith("codex:gpt-6-luna"), "GPT-6 Luna"); assert.equal(worksWith("gone"), "Opus 5.5", "what is gone is not asked: the usual one answers"); { const ais = S.ais; S.ais = { codex: { state: "ok", models: [{ id: "codex:gpt-6", name: "GPT-6" }] } }; assert.equal(worksWith("codex:gpt-4"), "GPT-6"); S.ais = ais; } S.claude.models = []; assert.equal(worksWith(""), ""); S.claude.models = was;
});

test("an agent that is gone leaves its place to the leading chat", async () => {
  const a = Object.values(S.chats).find((c) => c.parent); await A.openAgent(a.parent, a.id); assert.equal(near.value.id, a.id); A.onEvent("chat.gone", { id: a.id }); assert.equal(near.value.id, a.parent);
});
