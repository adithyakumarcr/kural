// The disk is full while ChatGPT works: the same as with Claude (../../claude/test/disk.test.js).
const test = require("node:test"), assert = require("node:assert"), { start, until, wait } = require("./help"), { noRoom } = require("../../claude/test/help");
const full = (m) => m.ctx.S.faults.some((f) => f.id === "disk");
test("full in the middle, and when it ends: the answer ends, Stop works, the next message too", async (t) => {
  const m = await start(t); await m.k.send("slow 400;;run echo hi;;say The end."); await until(() => m.k.last("ans")?.t, "text"); let go = noRoom(m.w.data); t.after(() => go()); await m.k.idle(); assert.equal(m.k.last("ans").live, false); assert.ok(full(m)); go(); await until(() => !full(m), "room");
  await m.k.send("slow 20000"); await until(() => m.k.items("ans").length > 1 && m.k.c().status === "run", "text"); go = noRoom(m.w.data); await wait(100); await m.k.do("stop"); assert.equal(m.k.c().status, "idle"); go(); await until(() => !full(m), "room"); await m.k.say("say again"); assert.equal(m.said().at(-1), "again");
});
test("full before it starts: it waits, and goes on by itself", async (t) => {
  const m = await start(t), real = m.ctx.chats.add; let go = () => {}; t.after(() => go()); m.ctx.chats.add = (...a) => { const r = real(...a); if (a[1].k === "me") go = noRoom(m.w.data); return r; }; await m.k.send("say two"); m.ctx.chats.add = real; await m.k.idle(); assert.match(m.k.last("stop").t, /^The disk is full/);
  go(); await until(() => m.said().length, "the answer"); await m.k.idle(); assert.equal(m.k.last("stop").over, true);
});
