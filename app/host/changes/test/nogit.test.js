// A computer without Git: chats, changes and undo work, and only the commit says that Git isn't installed and how to get it.
const P = require("../../projects/git"); P.gitPath = async () => null;      // before the host is loaded
const test = require("node:test"), assert = require("node:assert/strict"), { start } = require("./kit");

test("a commit without Git on the computer says so, not that the repository is none; undo works", async () => {
  const w = await start({ api: { "a.js": "one\n" } }), c = w.chat("Say two"); await w.edit(c, { "api/a.js": "two\n" });
  const [r] = (await w.H["commit.plan"]({ id: c })).repos; assert.equal(r.stop, true); assert.match(r.why, /^can’t be committed\. Git is not installed\. ./);
  assert.equal((await w.of(c)).files.length, 1); await w.undo(c); assert.equal(w.read("api/a.js"), "one\n"); await w.close();
});
