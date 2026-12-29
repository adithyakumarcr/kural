// The disk is full at any moment of an answer: the chat never works for ever, Stop works, what comes afterwards is not refused, and when there is
// room again everything is on the disk and what was stopped goes on by itself.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { make, until, wait, noRoom, place } = require("./help"), { words } = require("../../core/disk");
const saved = (m, id) => fs.readFileSync(path.join(m.w.data, "chats", id, "events.jsonl"), "utf8"), full = (m) => m.ctx.S.faults.some((f) => f.id === "disk");

test("full while it writes: it ends as always, he reads why nothing is written, and later it is", async (t) => {
  const m = await make(t), { k } = m; await k.send("slow 400;;write made.txt hi;;say The end."); await until(() => /w2/.test(k.last("ans")?.t || ""), "text"); const go = noRoom(m.w.data); t.after(go);
  await k.idle(); assert.equal(k.last("ans").t, "The end."); assert.equal(k.last("ans").live, false); assert.equal(k.last("stop"), undefined); assert.match(m.ctx.S.faults[0].t, /^The disk is full\. Make some room/); assert.doesNotMatch(saved(m, k.id), /"live":false/);
  await assert.rejects(async () => k.send("say more"), { why: "disk" }); assert.equal(k.items("me").length, 1); go(); await until(() => !full(m), "room"); await until(() => /"live":false/.test(saved(m, k.id)), "the disk"); assert.equal((await k.say("say more")).t, "more");
});
test("full when it starts: nothing is started, it waits and goes on by itself", async (t) => {
  const m = await make(t), { k } = m; await k.say("say one"); m.h.ctx.areas.claude.chat(k.id).free(); const real = m.ctx.chats.add; let go = null; m.ctx.chats.add = (...a) => { const r = real(...a); if (a[1].k === "me") { go = noRoom(m.w.data); t.after(go); } return r; };
  await k.send("say two"); m.ctx.chats.add = real; await k.idle(); assert.match(k.last("stop").t, /^The disk is full/); assert.equal(k.c().cut, true); await wait(250); assert.equal(k.c().status, "idle"); go(); await until(() => k.items("ans").length === 2, "the rest"); await k.idle(); assert.equal(full(m), false); assert.equal(k.last("stop").over, true);
});
test("Stop while it is full: at once, and the next message is worked on", async (t) => {
  const m = await make(t), { k } = m; await k.send("slow 20000"); await until(() => /w2/.test(k.last("ans")?.t || ""), "text"); const go = noRoom(m.w.data); t.after(go); await wait(200); await k.do("stop"); assert.equal(k.c().status, "idle"); assert.equal(k.last("stop").why, "user"); go(); await until(() => !full(m), "room"); await wait(50); assert.equal(k.c().status, "idle", "he stopped it"); assert.equal((await k.say("say again")).t, "again");
});
test("the end itself goes wrong: the chat isn't left at work, and the next message doesn't get the old error", async (t) => {
  const m = await make(t), { k } = m, x = m.h.ctx.areas.claude.chat(k.id), end = x.end; x.end = async () => { throw new Error("boom"); }; await k.send("say one"); await k.idle(); assert.equal(k.last("stop").t, "Kural made a mistake. Your message is kept."); assert.equal(x.busy, false); x.end = end; await k.do("stop"); assert.equal((await k.say("say two")).t, "two");
});
test("a program that runs into it says so, too; after three times in a row he decides", async (t) => {
  const m = await make(t), { k } = m, x = m.h.ctx.areas.claude.chat(k.id); assert.equal(x.noRoom("something else"), null); assert.deepEqual([1, 2, 3, 4].map(() => { const r = x.noRoom("write failed: no space left on device"); return [r.t.length > 20, !!r.held]; }), [[true, true], [true, true], [true, true], [false, false]]);
});
test("agents: they end too, their lines and the lead say it, nothing waits for ever", async (t) => {
  const m = await make(t), { k } = m; await k.send("agents: slow 1500 & say A done, slow 1500 & say B done"); await until(() => k.last("agents")?.list.every((r) => r.state === "run"), "both"); await wait(300); const go = noRoom(m.w.data); t.after(go); await k.idle(); assert.deepEqual(k.last("agents").list.map((r) => r.state), ["ok", "ok"]); assert.equal(k.last("agents").state, "done"); go(); await until(() => !full(m), "room"); await until(() => /"done"/.test(saved(m, k.id)), "the disk");
});
test("agents: Stop while it is full stops all", async (t) => {
  const m = await make(t), { k } = m; await k.send("agents: slow 20000, slow 20000"); await until(() => k.last("agents")?.list.every((r) => r.state === "run"), "both"); await wait(200); const go = noRoom(m.w.data); t.after(go); await wait(150); await k.do("stop"); assert.equal(k.c().status, "idle"); assert.deepEqual(k.last("agents").list.map((r) => r.state), ["stopped", "stopped"]);
});
test("Kural starts on a full disk, and what a crash left is closed", async (t) => {
  const w = place(t), one = await make(null, { w }); await one.k.say("say one"); await one.h.close(); w.ends.length = 0; const lock = require("../../core/files"), was = lock.lock; lock.lock = () => () => {}; const go = noRoom(w.data); t.after(() => { go(); lock.lock = was; }); const m = await make(t, { w }); assert.equal(m.chat(one.k.id).last("ans").t, "one");
});
test("the words", () => {
  const e = (code, o = {}) => Object.assign(new Error(code), { code, ...o }); for (const [x, re] of [[e("ENOSPC"), /^The disk is full/], [e("EDQUOT"), /^The disk is full/], [e("EROFS"), /only be read/], ["OSError: [Errno 28] No space left on device", /^The disk is full/], [e("EACCES", { syscall: "open", path: "/k/data/x" }), /can’t write to its folder \/k\/data \(EACCES\)/]]) assert.match(words(x, "/k/data"), re);
  for (const x of [e("EACCES", { syscall: "open", path: "/his/repo/x" }), e("EACCES", { syscall: "spawn", path: "/k/data/x2" }) && e("ENOENT"), new Error("boom"), null]) assert.equal(words(x, "/k/data"), "");
});
test("the disk refuses every single write of an answer in turn: it always ends, goes on, and nothing of it is lost (full-every.js)", async () => {
  const { execFile } = require("child_process"), env = { ...process.env }; delete env.NODE_TEST_CONTEXT; const go = (...a) => new Promise((ok) => execFile(process.execPath, [path.join(__dirname, "full-every.js"), ...a.map(String)], { env, timeout: 240000, maxBuffer: 1e8 }, (e, out) => ok(out)));
  const out = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => go("plain", i, 62, 6, i % 2 ? "from" : "once")).concat([3, 19].map((i) => go("agents", i, 148, 32, "from")))); for (const o of out) assert.match(o, /: 0 bad\s*$/, o.split("\n").filter((l) => /BAD/.test(l)).join("\n") || o.slice(-500));
});
test("a chat deleted while the disk is full is gone everywhere, or still whole", async (t) => {
  const nth = require("./full-every"); let at = "x";
  for (let n = 1; at && n < 12; n++) {
    const m = await make(t, { real: true }), { k, ctx } = m; await k.send("say hello"); await k.idle(); await wait(350); const f = nth(m.w.data, n, false); m.events.length = 0; let e = null; try { await m.call("chat.delete", { id: k.id }).catch((x) => { e = x; }); } finally { ({ at } = f); f.go(); f.end(); }
    const there = fs.existsSync(path.join(m.w.data, "chats", k.id)); assert.equal(!!ctx.S.chats[k.id], there, `write ${n}`); assert.equal(m.events.some((x) => x[0] === "chat.gone"), !there, `write ${n}`);
    if (e) { await m.call("chat.delete", { id: k.id }); assert.equal(fs.existsSync(path.join(m.w.data, "chats", k.id)), false); }
  }
});
