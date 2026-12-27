// He commits by hand and takes it back at once, while a look at the chat is still on its way.
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T } = require("./kit");
test("a commit he takes back while Kural looks at it: the change is there again", async () => {
  const w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Race"), d = w.dir("api"); await w.edit(c, { "api/a.js": T("one", "TWO") });
  for (let i = 0; i < 25; i++) {
    git(d, "commit", "-qam", `by hand ${i}`); const looks = [w.of(c), w.C.turnEnd({ chat: c, turn: `t${i}` })]; await new Promise((r) => setTimeout(r, i * 3)); git(d, "reset", "-q", "HEAD~1"); looks.push(w.of(c)); await Promise.all(looks);
    assert.deepEqual((await w.of(c)).files.map((f) => f.path), ["api/a.js"], `round ${i}`);
  }
  git(d, "commit", "-qam", "stays"); assert.deepEqual((await w.of(c)).files, []); assert.equal(w.S.chats[c].did, 0); await w.close();
});
test("a slow look that began before he took the commit back doesn't have the last word", async () => {
  const G = require("../git"), real = G.branch, w = await start({ api: { "a.js": T("one", "two") } }), c = w.chat("Slow"), d = w.dir("api"); await w.edit(c, { "api/a.js": T("one", "TWO") }); let go, held; const stopped = new Promise((r) => { held = r; });
  G.branch = async (dir) => { const b = await real(dir); if (!go) await new Promise((r) => { go = r; held(); }); return b; };
  try {
    git(d, "commit", "-qam", "by hand"); const slow = w.of(c); await stopped; const next = w.of(c); await new Promise((r) => setTimeout(r, 200)); go(); assert.deepEqual((await next).files, [], "a look that came second"); await slow;
    git(d, "reset", "-q", "HEAD~1"); assert.equal((await w.of(c)).files.length, 1); go = null; git(d, "commit", "-qam", "again"); const late = w.of(c); await new Promise((r) => { const t = setInterval(() => go && (clearInterval(t), r()), 5); }); git(d, "reset", "-q", "HEAD~1"); go(); await late;
    assert.deepEqual((await w.of(c)).files.map((f) => f.path), ["api/a.js"]);
  } finally { G.branch = real; await w.close(); }
});
