// Review 21: a full disk. "ulimit -f" is one for files over so many KB: the write that crosses it is cut short and says so only in its result.
const test = require("node:test"), assert = require("node:assert/strict"), { start, tmp, why, spawnSync, fs, path } = require("./kit"), here = path.join(__dirname, "..");
const small = (kb, script, ...a) => { const r = spawnSync("bash", ["-c", `ulimit -S -f ${kb}; exec "$0" -e "$@"`, process.execPath, script, ...a], { encoding: "utf8", cwd: here }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
// A Mac doesn't hold a file that is only appended to against that limit: there the same write is cut by hand.
const APPENDS = process.platform === "darwin" ? `{ const fs = require("fs"), w = fs.writeFileSync; fs.writeFileSync = (f, t, ...a) => { const room = typeof f === "number" ? Math.max(0, 20480 - fs.fstatSync(f).size) : Infinity, b = Buffer.from(t); if (b.length <= room) return w(f, t, ...a); fs.writeSync(f, b.subarray(0, room)); throw Object.assign(new Error("EFBIG"), { code: "EFBIG" }); }; } ` : "";
const big = (n) => Array.from({ length: n }, (_, i) => `line ${i} of a long file\n`).join("");

test("21: a copy that doesn't fit is an error, not a copy, and leaves nothing behind", () => {
  const d = tmp(), r = small(100, `const s = require("./store")(process.argv[1]); let e = ""; try { s.put(Buffer.alloc(300000, "a")); } catch (x) { e = x.code; } console.log(JSON.stringify({ e, tmp: require("fs").readdirSync(s.tmp).length }));`, d); assert.ok(r.e, "it said nothing"); assert.equal(r.tmp, 0);
  const s = require("../store")(d), h = s.put(Buffer.alloc(300000, "a")); assert.equal(fs.statSync(s.blob(h)).size, 300000);
});
test("21: a damaged copy is not used again, and undo doesn't write it over his file", async () => {
  const w = await start({ api: { "a.js": big(2000), "b.js": "1\n" } }), c = w.chat("Long"), was = w.read("api/a.js"); await w.edit(c, { "api/a.js": null, "api/b.js": "2\n" }); const s = require("../store")(w.data), h = require("crypto").createHash("sha256").update(was).digest("hex"); fs.truncateSync(s.blob(h), 500);
  assert.equal((await why(w.undo(c))).why, "copy"); assert.deepEqual([w.read("api/a.js"), w.read("api/b.js")], [null, "2\n"]); s.put(Buffer.from(was)); await w.undo(c); assert.deepEqual([w.read("api/a.js"), w.read("api/b.js")], [was, "1\n"]); await w.close();
});
test("21: the book of a chat keeps whole lines, and what it could not write it doesn't believe", () => {
  const d = tmp(); fs.mkdirSync(path.join(d, "chats/c1"), { recursive: true }); const r = small(20, `${APPENDS}const B = require("./book")({ data: process.argv[1], S: { chats: { c1: {} } }, log() {}, no: (a, b) => new Error(b) }), k = B.book("c1"); let bad = 0; for (let i = 0; i < 300; i++) try { B.line(k, { k: "v", p: "api/" + "x".repeat(200) + i, on: true, n: i + 1 }); } catch { bad++; } console.log(JSON.stringify({ bad, n: Object.keys(k.viewed).length }));`, d);
  const t = fs.readFileSync(path.join(d, "chats/c1/changes.jsonl"), "utf8"); assert.ok(r.bad > 100, `${r.bad} errors`); assert.ok(t.endsWith("\n")); assert.equal(t.trim().split("\n").map((l) => JSON.parse(l)).length, r.n);
});
test("21: his hard-linked file stays whole when the disk is full during an undo", () => {
  const d = tmp(), f = path.join(d, "his.txt"); fs.writeFileSync(f, "short\n"); fs.linkSync(f, f + "2"); const s = require("../store")(path.join(d, "k")), to = s.make(Buffer.from(big(20000)), 0o644);
  const r = small(100, `const s = require("./store")(process.argv[1]), to = JSON.parse(process.argv[3]); (async () => { const from = await s.snap(process.argv[2]); let e = ""; try { await s.write(process.argv[2], from, to); } catch (x) { e = x.code; } console.log(JSON.stringify({ e })); })();`, path.join(d, "k"), f, JSON.stringify(to)); assert.ok(r.e); assert.equal(fs.readFileSync(f, "utf8"), "short\n");
});

const shut = (w, on) => { for (const d of ["blobs", "tmp"]) for (const x of [path.join(w.data, d), ...fs.readdirSync(path.join(w.data, d)).map((y) => path.join(w.data, d, y))]) if (fs.statSync(x).isDirectory()) fs.chmodSync(x, on ? 0o500 : 0o700); };
test("23: no copy, no edit: the tool is refused with a reason, nothing stays held, and later it works again", { skip: process.getuid?.() === 0 }, async () => {
  const w = await start({ api: { "a.js": "1\n", "b.js": "1\n" } }), c = w.chat("Edit"), d = w.chat("Other"), t = (paths) => ({ chat: c, turn: "t1", paths: paths.map(w.abs), tool: "Edit" }); w.write("api/a.js", "1\nhis\n"); shut(w, true);
  const e = await why(w.C.before(t(["api/a.js"]))); assert.equal(e.why, "copy"); assert.match(e.t, /^Kural can’t keep a copy of a\.js: it has no permission for that\. So nothing was changed\.$/); const b = await why(w.C.bashBefore({ chat: c, turn: "t1", cwd: w.top, command: "ls" })); assert.equal(b.why, "copy"); assert.deepEqual(fs.readdirSync(path.join(w.data, "chats", c)).filter((f) => /^command/.test(f)), []);
  shut(w, false); assert.deepEqual((await w.C.turnEnd({ chat: c, turn: "t1" })).files, []); const at = Date.now(); await w.edit(d, { "api/a.js": "2\nhis\n" }); assert.ok(Date.now() - at < 1500, "the file was still held"); await w.edit(c, { "api/a.js": "3\nhis\n" }); await w.undo(c); await w.undo(d); assert.equal(w.read("api/a.js"), "1\nhis\n"); await w.close();
});
test("23: one of two files can't be read: neither is begun", { skip: process.getuid?.() === 0 }, async () => {
  const w = await start({ api: { "a.js": "1\n", "b.js": "1\n" } }), c = w.chat("Edit"), a = { chat: c, turn: "t1", paths: ["api/a.js", "api/b.js"].map(w.abs), tool: "Edit" }; fs.chmodSync(w.abs("api/b.js"), 0); assert.equal((await why(w.C.before(a))).why, "copy"); fs.chmodSync(w.abs("api/b.js"), 0o644); w.write("api/a.js", "his\n"); await w.C.after(a); await w.C.turnEnd(a); assert.deepEqual((await w.of(c)).files, []); assert.deepEqual((await w.of(c)).mine, ["api/a.js"]); await w.close();
});
test("23: what never fails: a file outside the project, a repository Git can't read, and the end of a tool on a full disk", { skip: process.getuid?.() === 0 }, async () => {
  const w = await start({ api: { "a.js": "1\n", "b.js": "1\n" } }), c = w.chat("Edit"); assert.equal(await w.C.before({ chat: c, turn: "t1", paths: ["/etc/hostname"], tool: "Edit" }), undefined);
  const a = { chat: c, turn: "t1", paths: [w.abs("api/a.js")], tool: "Edit" }; await w.C.before(a); w.write("api/a.js", "2\n"); shut(w, true); await w.C.after(a); shut(w, false); await w.C.turnEnd(a); const f = (await w.of(c)).files; assert.deepEqual(f.map((x) => [x.path, !!x.why]), [["api/a.js", true]]);
  const index = path.join(w.dir("api"), ".git/index"), was = fs.readFileSync(index); fs.writeFileSync(index, "broken"); const k = await w.C.bashBefore({ chat: c, turn: "t2", cwd: w.top, command: "true" }); fs.writeFileSync(index, was); w.write("api/b.js", "2\n"); await w.C.bashAfter(k); assert.deepEqual((await w.of(c)).files.map((x) => x.path), ["api/a.js", "api/b.js"]); await w.close();
});
test("23: the disk is full when a command ends: the next start still finds what it changed, and says it isn't sure", { skip: process.getuid?.() === 0 }, async () => {
  const w = await start({ api: { "a.js": "1\n", "b.js": "1\n" } }), c = w.chat("Command"), k = await w.C.bashBefore({ chat: c, turn: "t1", cwd: w.top, command: "node x.js" }); w.write("api/a.js", "2\n"); w.write("api/b.js", "3\n"); shut(w, true); await w.C.bashAfter(k); shut(w, false); await w.close();
  const v = await start({}, { data: w.data, top: w.top }); assert.deepEqual((await v.of(c)).files.map((f) => [f.path, !!f.why]), [["api/a.js", true], ["api/b.js", true]]); await v.close();
});
// The disk refuses the nth write of an undo, also the ones to his files; "from": every one after it, the way back too
function refuse(dir, n, once) {
  const nth = require("../../claude/test/full-every"), r = nth(dir, n, once), P = fs.promises, was = {}; for (const k of ["writeFile", "rename", "unlink"]) { was[k] = P[k]; P[k] = async (f, ...a) => { if (String(f).startsWith(dir)) fs.writeFileSync(path.join(dir, `asks-${k}`), ""); return was[k](f, ...a); }; }
  const end = r.end; r.end = () => { Object.assign(P, was); r.go(); end(); }; return r;
}
for (const once of [true, false]) test(`a full disk at every write of an undo (${once ? "that one only" : "from then on"}): the book knows what was really written, a second Undo finishes it, Redo brings everything back`, async () => {
  const A = { "api/a.js": "1\n2\n3\n", "api/b.js": "b\n", "api/c.js": "gone\n", "api/n.js": null }, B = { "api/a.js": "1\nX\n3\n", "api/b.js": "bb\n", "api/c.js": null, "api/n.js": "n\n" }; let n = 1;
  for (; n < 60; n++) {
    const top = tmp(), data = path.join(top, "kural"); fs.mkdirSync(data); let w = await start({ api: { "a.js": A["api/a.js"], "b.js": "b\n", "c.js": "gone\n" } }, { top, data }); const c = w.chat("Edit"), is = (m) => Object.keys(m).every((f) => w.read(f) === m[f]); await w.edit(c, B);
    const f = refuse(top, n, once); let e = null; try { await w.undo(c).catch((x) => { e = x; }); } finally { f.end(); } const half = !is(A) && !is(B); if (once) assert.ok(!half, `${n}: ${f.at}`); if (!e) assert.ok(is(A), `${n}: ${f.at}`);
    if (half) { await w.close(); w = await start({ api: {} }, { top, data }); }      // and what it could not write is not done behind his back at the next start
    if (!is(A)) await w.undo(c); assert.ok(is(A), `${n}: ${f.at}`); await w.H["changes.redo"]({ id: c }); if (half) await w.H["changes.redo"]({ id: c }); assert.ok(is(B), `${n}: back, ${f.at}`); await w.close(); if (!f.at) break;
  }
  assert.ok(n > 10 && n < 60, `${n} writes`);
});
test("an undo that failed on a full disk is not done by itself at the next start", async () => {
  const top = tmp(), data = path.join(top, "kural"); fs.mkdirSync(data); let w = await start({ api: { "a.js": "1\n" } }, { top, data }); const c = w.chat("Edit"); await w.edit(c, { "api/a.js": "2\n" }); const f = refuse(top, 3, false); let e; try { e = await w.undo(c).catch((x) => x); } finally { f.end(); }
  // on a busy computer the third write is one of Kural's own notes now and then: core/disk.js says that one in plain words
  assert.match(e.message, /^a\.js can’t be written: the disk is full\. Nothing was changed\.$|^ENOSPC: no space left on device/); assert.equal(w.read("api/a.js"), "2\n"); w.h.ctx.fire("disk:free"); await w.close(); w = await start({ api: {} }, { top, data }); assert.equal(w.read("api/a.js"), "2\n"); await w.undo(c); assert.equal(w.read("api/a.js"), "1\n"); await w.close();
});
test("a file he has no right to write: Undo says which and why, and that nothing was changed; with the right it goes", { skip: (process.platform === "win32" || process.getuid?.() === 0) && "no such rights here" }, async () => {
  const w = await start({ api: { "a.js": "1\n", "sub/b.js": "1\n" } }), c = w.chat("No right"); await w.edit(c, { "api/a.js": "2\n", "api/sub/b.js": "2\n" }); fs.chmodSync(w.abs("api/sub/b.js"), 0o444); fs.chmodSync(w.abs("api/sub"), 0o555);
  try { await assert.rejects(w.undo(c), /^Error: b\.js can’t be written: you have no right to write there\. Nothing was changed\.$/); assert.deepEqual([w.read("api/a.js"), w.read("api/sub/b.js")], ["2\n", "2\n"]); } finally { fs.chmodSync(w.abs("api/sub"), 0o755); fs.chmodSync(w.abs("api/sub/b.js"), 0o644); }
  await w.undo(c); assert.deepEqual([w.read("api/a.js"), w.read("api/sub/b.js")], ["1\n", "1\n"]); await w.close();
});
