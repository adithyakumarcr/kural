const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { added } = require("../added"), P = require("../prompt");

test("a pasted file and a very long paste become files of the chat; a file of a repository gets its name there", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-added-")), long = "line\n".repeat(60000);
  const [bin, paste, again, near, far, small] = added([{ k: "file", t: "a.mp3", data: "data:audio/mpeg;base64,AAEC", keep: true }, { k: "paste", t: "Pasted text, 60001 lines", data: long }, { k: "file", t: "a.mp3", data: "data:;base64,AA==", keep: true }, { k: "file", t: "x.js", path: "/repo/x.js", disk: true }, { k: "file", t: "o.log", path: "/else/o.log", disk: true }, { k: "paste", t: "p", data: "short" }], { dir, rel: (f) => (f.startsWith("/repo/") ? "r/" + f.slice(6) : "") });
  assert.equal(path.basename(bin.path), "a.mp3"); assert.deepEqual([...fs.readFileSync(bin.path)], [0, 1, 2]); assert.equal(bin.data, undefined); assert.notEqual(bin.path, again.path);
  assert.equal(fs.readFileSync(paste.path, "utf8"), long); assert.equal(paste.data, undefined);
  assert.deepEqual(near, { k: "file", t: "x.js", path: "r/x.js" }); assert.equal(far.path, "/else/o.log"); assert.equal(small.data, "short");
  fs.rmSync(dir, { recursive: true, force: true });
});
test("what the AI reads: the name as he wrote it and which path it means; a name he took out means nothing", () => {
  assert.ok(P.mentioned("see @a.py.", "a.py")); assert.ok(!P.mentioned("see @a.pyc and x@a.py", "a.py"));
  const { text } = P.chipsOf([{ k: "file", t: "cell/a.py", path: "cell/a.py", in: true }, { k: "file", t: "gone.log", path: "/x/gone.log", gone: true }]);
  assert.match(text, /file: `cell\/a\.py` \(written as @cell\/a\.py\)/); assert.match(text, /gone\.log` \(there is no such file now/);
});
