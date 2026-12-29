const test = require("node:test"), assert = require("node:assert/strict"), paths = require("../paths");
test("a path from VS Code is the one Kural knows, also with Windows' other letter for the drive", () => {
  const w = paths("win32"), l = paths("linux"); assert.ok(w.same("d:\\a\\Kural 2\\p.code-workspace", "D:\\a\\Kural 2\\p.code-workspace")); assert.ok(w.same("C:/Users/ö/x", "c:\\users\\ö\\x")); assert.ok(!w.same("C:\\a", "D:\\a")); assert.ok(l.same("/a/b/", "/a/b")); assert.ok(!l.same("/a/B", "/a/b"));
  assert.equal(w.ours("d:\\a\\b"), "D:\\a\\b"); assert.equal(w.theirs("D:\\A\\b"), "d:\\A\\b"); assert.equal(w.ours("\\\\server\\share"), "\\\\server\\share"); assert.equal(l.ours("d:/x"), "d:/x"); assert.equal(l.theirs("/D"), "/D");
  assert.deepEqual(w.once(["C:\\Ö Ä\\p", "c:/ö ä/P/", "D:\\p", "\\\\Srv\\s\\p", "\\\\srv\\S\\p"]), ["C:\\Ö Ä\\p", "D:\\p", "\\\\Srv\\s\\p"], "a folder is asked about once"); assert.ok(w.has(["C:\\a"], "c:\\A")); assert.deepEqual(l.once(["/a", "/A", "/a/"]), ["/a", "/A"]);
});
test("the frame compares folders with it: the ones he trusts, and the ones he is asked about", () => {
  const t = require("fs").readFileSync(require("path").join(__dirname, "..", "main.js"), "utf8"); assert.match(t, /no = folders\.filter\(\(x\) => !write\.has\(ok, x\)\)/); assert.match(t, /folders = write\.once\(\[\.\.\.folders, \.\.\.all\]\)/);
});
test("what isn't there is told apart from what is", async () => {
  const w = paths("linux"), no = require("path").join(__dirname, "none", "x.js"); assert.deepEqual(await w.split([__dirname, no, __filename + "/y"]), { there: [__dirname], missing: [no, __filename + "/y"] }); assert.deepEqual(await w.split([]), { there: [], missing: [] });
});
