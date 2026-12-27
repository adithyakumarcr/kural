// How full the conversation is, and "Compact now".
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { make, until } = require("./help"), { read } = require("../context");

test("what Claude Code says becomes the card's numbers", () => {
  const r = read({ totalTokens: 500, maxTokens: 2000, isAutoCompactEnabled: true, autoCompactThreshold: 1500, categories: [{ id: "free_space", tokens: 1300, kind: "free" }, { id: "mcp_instructions", tokens: 20, kind: "used" }, { id: "mcp_tools", tokens: 30, kind: "used" }, { id: "messages", tokens: 450, kind: "used" }, { id: "system_tools_deferred", tokens: 9, kind: "deferred" }, { id: "autocompact_buffer", tokens: 200, kind: "buffer" }] });
  assert.deepEqual(r, { used: 500, window: 2000, compactAt: 1500, parts: [{ t: "Messages", n: 450 }, { t: "MCP tools", n: 50 }, { t: "Free space", n: 1300 }, { t: "Kept for compacting", n: 200 }] });
  assert.equal(read(null), null); assert.equal(read({}), null);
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
});
