// A large file he added: ChatGPT's Grep looks into it when it is named (a search of a folder still leaves large files out).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { search } = require("../search");

test("a 30 MB log named by itself is searched", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kural-large-")), f = path.join(d, "server.log"), o = { pattern: "needle", flags: "", glob: "", mode: "content", before: 0, after: 0, max: 10, numbers: true };
  fs.writeFileSync(f, "weld started\n".repeat(2400000) + "needle here\n");
  assert.deepEqual((await search({ ...o, root: f, one: true, files: ["server.log"] })).out, [`${f}:2400001:needle here`]);
  assert.deepEqual((await search({ ...o, root: d, one: false, files: ["server.log"] })).out, []);
  fs.rmSync(d, { recursive: true, force: true });
});

test("Read opens a file of any size in parts, and does not let it be changed", async () => {
  const { TOOLS } = require("../tools"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "k-big-")), f = path.join(dir, "weld.log"), seen = new Map(), line = (i) => `${i} arc ä ${"x".repeat(90)}`;
  try {
    fs.writeFileSync(f, Array.from({ length: 230000 }, (_, i) => line(i + 1)).join("\n") + "\n"); assert.ok(fs.statSync(f).size > 20 << 20);
    const r = await TOOLS.Read.run({ file_path: f, offset: 200001, limit: 3 }, { seen });
    assert.deepEqual(r.text.split("\n").slice(0, 3).map((x) => x.split("\t")[1]), [200001, 200002, 200003].map(line)); assert.match(r.text, /Go on with offset 200004/);
    const end = await TOOLS.Read.run({ file_path: f, offset: 229999 }, { seen }); assert.equal(end.response.file.numLines, 2); assert.doesNotMatch(end.text, /Go on/);
    await assert.rejects(TOOLS.Read.run({ file_path: f, offset: 300000 }, { seen }), /fewer than/); assert.equal(seen.size, 0);
  } finally { fs.rmSync(dir, { recursive: true }); }
});
