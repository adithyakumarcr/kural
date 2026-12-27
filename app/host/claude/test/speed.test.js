// What rests costs nothing: programs of chats nobody writes to, and the texts of a search.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), { make, wait, until } = require("./help");
test("of the programs that rest two stay, and a chat whose program ended goes on in the same conversation", async (t) => {
  const { k, call, chat, project, starts, ctx } = await make(t); const l = [k]; for (let i = 0; i < 4; i++) l.push(chat((await call("chat.new", { project })).id)); for (const x of l) { await x.say("hello"); await x.idle(); }
  const run = () => { const pids = JSON.parse(fs.readFileSync(`${ctx.data}/claude-pids.json`, "utf8")); return pids.filter(([p]) => { try { process.kill(p, 0); return true; } catch { return false; } }).length; }; await until(() => run() === 2, "two programs"); await wait(100); assert.equal(run(), 2); const n = starts().length; assert.equal(n, 5);
  await l[4].say("again"); await l[4].idle(); assert.equal(starts().length, 5, "one of the last two is still there"); const id = l[0].c().claude.id; await l[0].say("again"); await l[0].idle(); assert.equal(starts().length, 6); assert.ok(starts().at(-1).start.includes("--resume")); assert.equal(l[0].c().claude.id, id); assert.equal(l[0].items("ans").length, 2);
});
test("one that works or has a command in the background is never one of those that go", async (t) => {
  const { k, call, chat, project, ctx } = await make(t); await k.send("think 300 one two three four five six;;say done"); await until(() => k.c().status === "run", "the start"); const l = []; for (let i = 0; i < 3; i++) { const x = chat((await call("chat.new", { project })).id); l.push(x); await x.say("hello"); await x.idle(); } await wait(50); assert.equal(k.c().status, "run"); await k.idle(); assert.ok(!k.items("stop").length, JSON.stringify(k.items("stop"))); assert.ok(ctx.chats.all().every((c) => !c.cut));
});
test("search keeps the texts for ten minutes after the last one, and finds the same afterwards", async () => {
  const chats = [{ id: "c-1", title: "Weld", at: 2 }, { id: "c-2", title: "Other", at: 1 }], fsp = fs.promises, read = fsp.readFile, os = require("os"), path = require("path"), data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-find-")); let n = 0; fsp.readFile = (...a) => { n++; return read(...a); };
  try {
    for (const [id, t] of [["c-1", "the Arc is long\nlong before the arc"], ["c-2", "Before an arc\nArc before all"]]) { fs.mkdirSync(path.join(data, "chats", id), { recursive: true }); fs.writeFileSync(path.join(data, "chats", id, "events.jsonl"), JSON.stringify({ k: "add", item: { id: "i", k: "me", t } }) + "\n"); } const find = require("../find-chats")({ data, options: { forget: 60 }, S: { chats: Object.fromEntries(chats.map((c) => [c.id, c])) }, chats: { all: () => chats } }), lines = async (q) => (await find({ q })).list.map((x) => x.line);
    assert.deepEqual(await lines("arc before"), ["long before the arc", "Arc before all"]); assert.equal(n, 2); assert.deepEqual(await lines("ARC BEFORE"), ["long before the arc", "Arc before all"]); assert.equal(n, 2); await wait(150); assert.deepEqual(await lines("arc before"), ["long before the arc", "Arc before all"]); assert.equal(n, 4); assert.deepEqual(await lines("weld"), [""]);
  } finally { fsp.readFile = read; fs.rmSync(data, { recursive: true, force: true }); }
});
