// How full the conversation is, and "Compact now".
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { make, until } = require("./help"), { read } = require("../context");

test("what Claude Code says becomes the card's numbers", () => {
  const r = read({ totalTokens: 500, maxTokens: 2000, isAutoCompactEnabled: true, autoCompactThreshold: 1500, categories: [{ id: "free_space", tokens: 1300, kind: "free" }, { id: "mcp_instructions", tokens: 20, kind: "used" }, { id: "mcp_tools", tokens: 30, kind: "used" }, { id: "messages", tokens: 450, kind: "used" }, { id: "system_tools_deferred", tokens: 9, kind: "deferred" }, { id: "autocompact_buffer", tokens: 200, kind: "buffer" }] });
  assert.deepEqual(r, { used: 500, window: 2000, compactAt: 1500, parts: [{ t: "Messages", n: 450 }, { t: "MCP tools", n: 50 }, { t: "Free space", n: 1300 }, { t: "Kept for compacting", n: 200 }] });
  assert.equal(read(null), null); assert.equal(read({}), null);
});
test("Compact now right after a start: the ring keeps the window that counts, with the new numbers; another model brings its own", async (t) => {
  const one = await make(t), { w } = one; fs.mkdirSync(w.fake, { recursive: true }); fs.writeFileSync(path.join(w.fake, "context"), "50000"); one.flag("wide"); await one.k.say("say ok"); await until(() => one.k.c().context?.parts, "parts"); assert.equal(one.k.c().context.window, 200000); await one.h.close();
  const { k } = await make(t, { w }); await k.do("compact"); await k.idle(); await until(() => k.c().context.used === 7000, "the new numbers"); const c = k.c().context; assert.equal(c.window, 200000); assert.equal(c.compactAt, 167000); assert.equal(c.parts.find((x) => x.t === "Free space").n, 160000); assert.equal(c.parts.reduce((s, x) => s + x.n, 0), 200000);
  await k.do("set", { set: { model: "haiku" } }); await until(() => k.c().context.window === 1e6, "what the other model says"); await k.say("say after"); await until(() => k.c().context.window === 200000, "and what it says after an answer");
});
test("after an answer the parts are kept with the chat; Compact now is no message and no answer", async (t) => {
  const { k, got, w } = await make(t); fs.mkdirSync(w.fake, { recursive: true }); fs.writeFileSync(path.join(w.fake, "context"), "1000");
  await assert.rejects(() => k.do("compact"), { why: "none" });
  await k.say("say ok"); await until(() => k.c().context?.parts, "parts"); assert.equal(k.c().context.used, 1000); assert.equal(k.c().context.compactAt, 167000);
  const before = k.items().length, spent = k.c().spent;
  await k.do("compact"); assert.equal(k.c().status, "run"); await assert.rejects(() => k.do("compact"), { why: "busy" }); await k.idle();
  assert.equal(k.items().length, before + 1); assert.equal(k.last("line").t, "You compacted the conversation."); assert.equal(k.c().spent, spent); assert.equal(got().length, 1);
  await until(() => k.c().context.used === 7000, "the new numbers");
  await k.say("say after"); assert.equal(k.last("ans").t, "after");
  fs.writeFileSync(path.join(w.fake, "offline"), ""); await k.do("compact"); await k.idle(); assert.equal(k.last("line").t, "Couldn’t compact the conversation. There is no internet.");      // (one plain sentence, not what the program says)
});
