const test = require("node:test"), assert = require("node:assert/strict"), paths = require("../paths");
test("a path from VS Code is the one Kural knows, also with Windows' other letter for the drive", () => {
  const w = paths("win32"), l = paths("linux"); assert.ok(w.same("d:\\a\\Kural 2\\p.code-workspace", "D:\\a\\Kural 2\\p.code-workspace")); assert.ok(w.same("C:/Users/ö/x", "c:\\users\\ö\\x")); assert.ok(!w.same("C:\\a", "D:\\a")); assert.ok(l.same("/a/b/", "/a/b")); assert.ok(!l.same("/a/B", "/a/b"));
  assert.equal(w.ours("d:\\a\\b"), "D:\\a\\b"); assert.equal(w.theirs("D:\\A\\b"), "d:\\A\\b"); assert.equal(w.ours("\\\\server\\share"), "\\\\server\\share"); assert.equal(l.ours("d:/x"), "d:/x"); assert.equal(l.theirs("/D"), "/D");
});
