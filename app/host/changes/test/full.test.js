// The disk is full for a moment, at each write in turn. What had begun ends, what is over counts, and with room again everything goes on without a restart.
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T, fs, path } = require("./kit"), nth = require("../../claude/test/full-every");
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), room = (w) => w.h.ctx.fire("disk:free"), names = async (w, c) => (await w.of(c)).files.map((f) => f.path);
/** f with the n-th write (and, without once, all after it) refused. Returns [the error, the path that was refused]. */
async function full(dir, n, once, f) { const x = nth(dir, n, once); let e = null; try { await f().catch((y) => { e = y; }); } finally { x.go(); x.end(); } return [e, x.at]; }

test("the note that a commit runs can't be written: this commit and every later one goes on", async () => {
  const w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Change the word"), write = fs.writeFileSync, open = fs.openSync, no = (f) => (p, ...a) => { if (/commit\.json/.test(String(p))) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC", syscall: "open" }); return f(p, ...a); };
  const commit = async () => { const p = await w.H["commit.plan"]({ id: c }); await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: { api: "Change" }, repos: ["api"] }); return w.h.ctx.chats.get(c).items.findLast((i) => i.k === "prs").list[0].state; };
  await w.edit(c, { "api/a.js": T("one", "TWO") }); await w.C.turnEnd({ chat: c, turn: "t1" }); fs.writeFileSync = no(write); fs.openSync = no(open); try { assert.equal(await commit(), "committed"); } finally { fs.writeFileSync = write; fs.openSync = open; }
  await w.edit(c, { "api/a.js": T("ONE", "TWO") }, "t2"); await w.C.turnEnd({ chat: c, turn: "t2" }); assert.equal(await commit(), "committed"); await w.close();
});
test("a commit that is made is never told as not made", async () => {
  for (let n = 1, at = "x"; at && n < 40; n++) {
    const w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Change the word"), d = w.dir("api"); await w.edit(c, { "api/a.js": T("one", "TWO") }); await w.C.turnEnd({ chat: c, turn: "t1" }); const p = await w.H["commit.plan"]({ id: c }), was = git(d, "rev-parse", p.branch);
    [, at] = await full(path.join(w.data, "chats"), n, true, () => w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: { api: "Change" }, repos: ["api"] })); room(w); await wait(20);
    const row = w.h.ctx.chats.get(c).items.findLast((i) => i.k === "prs")?.list[0]; if (git(d, "rev-parse", p.branch) !== was) { assert.equal(row.state, "committed", `write ${n}`); assert.equal(w.C.ledger.B.book(c).commits.at(-1).st, "done", `write ${n}`); } await w.close();
  }
});
test("a tool that a full disk refused leaves nothing behind: what he writes then is his, also after a restart", async () => {
  for (let n = 1, e = 1; e && n < 20; n++) {
    const w = await start({ api: { "a.js": T("one", "two"), "b.js": T("b") } }), c = w.chat("Change the word"); let at; [e, at] = await full(w.data, n, false, () => w.C.before({ chat: c, turn: "t1", paths: [w.abs("api/a.js"), w.abs("api/b.js")], tool: "Edit" })); room(w); if (!e) { await w.close(); break; }
    w.put("api/a.js", "two", "HIS LINE"); assert.deepEqual(await names(w, c), [], `write ${n}, ${at}`); await w.close(); const v = await start({}, { data: w.data, top: w.top }); assert.deepEqual(await names(v, c), [], `write ${n} after a restart, ${at}`); assert.match(v.read("api/a.js"), /HIS LINE/); await v.close();
  }
});
test("a tool that ends while the disk is full: its change is the chat's, his line after it is his", async () => {
  for (const wrote of [false, true]) for (const restart of [false, true]) {
    const w = await start({ api: { "a.js": T("one", "2", "3", "4", "5", "six") } }), c = w.chat("Change the word"); await w.C.before({ chat: c, turn: "t1", paths: [w.abs("api/a.js")], tool: "Edit" }); if (wrote) w.put("api/a.js", "one", "ONE");
    await full(path.join(w.data, "chats"), 1, false, async () => { await w.C.after({ chat: c, turn: "t1", paths: [w.abs("api/a.js")], tool: "Edit" }).catch(() => {}); await w.C.turnEnd({ chat: c, turn: "t1" }).catch(() => {}); }); room(w); w.put("api/a.js", "six", "HIS LINE"); let v = w; if (restart) { await w.close(); v = await start({}, { data: w.data, top: w.top }); }
    assert.deepEqual((await v.of(c)).files.map((f) => [f.path, f.add]), wrote ? [["api/a.js", 1]] : [], `${wrote} ${restart}`); if (wrote) await v.undo(c); assert.equal(v.read("api/a.js"), T("one", "2", "3", "4", "5", "HIS LINE")); await v.close();
  }
});
test("he commits by hand and the look at it is cut short: the next look says it", async () => {
  for (let n = 1, at = "x"; at && n < 14; n++) { const w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Look"); await w.edit(c, { "api/a.js": T("one", "TWO") }); git(w.dir("api"), "commit", "-qam", "by hand"); [, at] = await full(w.data, n, true, () => w.of(c)); room(w); assert.deepEqual(await names(w, c), [], `write ${n}`); assert.equal(w.S.chats[c].did, 0, `write ${n}`); await w.close(); }
});
test("the branch Kural made is the first chat's, also when its line had no room: a second chat gets its own name", async () => {
  for (let n = 1, at = "x"; at && n < 30; n++) {
    const w = await start({ api: { "a.js": T("one", "two"), "b.js": T("b") } }), c = w.chat("Change the word"), d = w.chat("Second thing"); let e; [e, at] = await full(w.data, n, true, async () => { await w.edit(c, { "api/a.js": T("one", "TWO") }); await w.C.turnEnd({ chat: c, turn: "t1" }); }); room(w); if (e) { await w.close(); continue; }
    await w.edit(c, { "api/a.js": (t) => t + "more\n" }, "t2"); await w.C.turnEnd({ chat: c, turn: "t2" }); await w.edit(d, { "api/b.js": T("bb") }, "t3"); await w.C.turnEnd({ chat: d, turn: "t3" }); assert.notEqual((await w.H["commit.plan"]({ id: d })).branch, w.S.chats[c].branch, `write ${n}, ${at}`); await w.close();
  }
});
test("a commit on a full disk says that the disk is full, and goes with Try again", async () => {
  const w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Change the word"), copy = fs.copyFileSync; await w.edit(c, { "api/a.js": T("one", "TWO") }); await w.C.turnEnd({ chat: c, turn: "t1" }); const p = await w.H["commit.plan"]({ id: c }), row = () => w.h.ctx.chats.get(c).items.findLast((i) => i.k === "prs").list[0];
  fs.copyFileSync = () => { throw Object.assign(new Error("ENOSPC: no space left on device, copyfile"), { code: "ENOSPC" }); }; let item; try { ({ item } = await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: { api: "Change" }, repos: ["api"] })); } finally { fs.copyFileSync = copy; }
  assert.deepEqual([row().state, row().text], ["refused", "not committed, the disk is full"]); await w.H["commit.again"]({ id: c, item, repo: "api" }); assert.equal(row().state, "committed"); await w.close();
});
