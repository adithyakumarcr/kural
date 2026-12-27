// Text in files for the search box: the hit's place, no secret files, at most MAX.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const { search, MAX } = require("../text");

const rg = [process.env.KURAL_RG, ...["../../../../build", "../../../../../kural/build"].map((b) => path.resolve(__dirname, b, "vscode-src/node_modules/@vscode/ripgrep-universal/bin", `${process.platform}-${process.arch}`, process.platform === "win32" ? "rg.exe" : "rg"))].find((f) => f && fs.existsSync(f))
  || (cp.spawnSync("rg", ["--version"]).status === 0 ? "rg" : "");

test("hits with line and column, secret files left out, not more than a few", { skip: !rg && "no ripgrep" }, async () => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-t-")));
  fs.writeFileSync(path.join(dir, "a.py"), "x = 1\n    ü = start_arc(now)\n");
  fs.writeFileSync(path.join(dir, ".env"), "KEY=start_arc"); fs.writeFileSync(path.join(dir, "server.pem"), "start_arc");
  for (let i = 0; i < 20; i++) fs.writeFileSync(path.join(dir, `f${i}.txt`), "many\nmany\nmany\nmany\n");
  const got = [], repos = [{ id: "cell", dir }];
  const hits = await search({ rg, repos, q: "start_arc", more: (l) => got.push(...l) });
  assert.deepEqual(hits.map((h) => h.path), ["cell/a.py"]); assert.deepEqual(got, hits);
  const [h] = hits; assert.equal(h.line, 2); assert.equal(h.col, 8); assert.equal(h.len, 9); assert.equal(h.text.slice(h.at, h.at + h.len), "start_arc");
  assert.equal((await search({ rg, repos, q: "many" })).length, MAX);
  const stop = new AbortController(); stop.abort(); assert.deepEqual(await search({ rg, repos, q: "many", signal: stop.signal }), []);
});
