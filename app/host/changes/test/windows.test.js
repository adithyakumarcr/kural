// What Windows does and Linux doesn't, played: a file that somebody holds open can't be renamed or deleted, there is no x bit, and Git for Windows turns line ends round.
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T, tmp, fs, path } = require("./kit"), files = require("../../core/files"), { gitPath } = require("../../projects/git");
/** f() as on Windows. refuse(from, to): how often a rename is refused still. */
async function win(f, refuse = () => false) {
  await gitPath();      // (this one is Linux's)
  const was = Object.getOwnPropertyDescriptor(process, "platform"), sync = fs.renameSync, later = fs.promises.rename, no = () => Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
  Object.defineProperty(process, "platform", { ...was, value: "win32" }); fs.renameSync = (a, b) => { if (refuse(String(a), String(b))) throw no(); return sync(a, b); }; fs.promises.rename = async (a, b) => { if (refuse(String(a), String(b))) throw no(); return later(a, b); };
  try { return await f(); } finally { Object.defineProperty(process, "platform", was); fs.renameSync = sync; fs.promises.rename = later; }
}
const times = (re, n) => (a) => re.test(a) && n-- > 0;
const commit = async (w, id) => { const plan = await w.H["commit.plan"]({ id }), { item } = await w.H["commit.run"]({ id, branch: plan.branch, what: "commit", msgs: {} }); return { plan, row: w.item(id, item).list[0] }; };

test("a file held open for a moment is waited for; on Linux such an answer is final", async () => {
  const f = path.join(tmp(), "x.json"); await win(() => files.write(f, "1"), times(/\.new$/, 3)); assert.equal(fs.readFileSync(f, "utf8"), "1");
  let n = 0; const real = fs.renameSync; fs.renameSync = () => { n++; throw Object.assign(new Error("no"), { code: "EPERM" }); }; try { assert.throws(() => files.write(f, "2"), /no/); } finally { fs.renameSync = real; } assert.equal(n, 1); assert.deepEqual(fs.readdirSync(path.dirname(f)), ["x.json"], "nothing is left beside it");
  const w = await start({ web: { "a.txt": T("one", "two") } }), id = w.chat("Change it", "please change the number there"); await w.end(id, await win(() => w.edit(id, { "web/a.txt": T("one", "TWO") }), times(/data|kural-c-/, 2)));
  await win(() => w.undo(id), times(/\.kural-/, 3)); assert.equal(w.read("web/a.txt"), T("one", "two")); const c = await win(() => w.chat("Another"), times(/\.new$/, 2)); assert.ok(w.S.chats[c]); await w.close();
});
test("he writes in the file while Undo waits for it: his text stays", async () => {
  const w = await start({ web: { "a.txt": T("one", "two") } }), id = w.chat("Change it", "please change the number there"); await w.end(id, await w.edit(id, { "web/a.txt": T("one", "TWO") })); let n = 0;
  await win(() => w.undo(id, { force: true }), (a) => { if (!/\.kural-/.test(a) || n++) return false; w.write("web/a.txt", T("one", "TWO", "his")); return true; }); assert.equal(w.read("web/a.txt"), T("one", "two", "his")); await w.close();
});
test("somebody holds Git's index: the commit is made and said, his index has it a moment later or he is told", async () => {
  const w = await start({ web: { "a.txt": T("one", "two") } }), d = w.dir("web"), id = w.chat("Change it", "please change the number there"), st = () => git(d, "status", "--short"); await w.end(id, await w.edit(id, { "web/a.txt": T("one", "TWO") }));
  let { row } = await win(() => commit(w, id), times(/index\.lock$/, 3)); assert.equal(row.state, "committed", row.text); assert.equal(st(), ""); assert.equal(row.note, undefined);
  await w.end(id, await w.edit(id, { "web/a.txt": T("ONE", "TWO") })); const copy = fs.copyFileSync, before = git(d, "rev-parse", "HEAD"); fs.copyFileSync = (a, b, ...o) => { if (/index\.lock$/.test(a)) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" }); return copy(a, b, ...o); };
  try { ({ row } = await win(() => commit(w, id), times(/index\.lock$/, 1e9))); } finally { fs.copyFileSync = copy; }
  assert.equal(row.state, "committed", row.text); assert.match(row.note, /Unstage a\.txt before your next commit/); assert.notEqual(git(d, "rev-parse", "HEAD"), before); assert.equal(fs.existsSync(path.join(d, ".git/index.lock")), false); assert.deepEqual((await w.of(id)).files, []); await w.close();
});
const N4 = T("const a = 1;", "const b = 2;", "const c = 3;", "const d = 4;"), sed = (w, f, a, b) => () => w.put(f, a, b);
/** A repository as Git for Windows makes it: with autocrlf. */
const crlf = async (files) => { const w = await start({ web: files }), d = w.dir("web"); git(d, "config", "core.autocrlf", "true"); return [w, d]; };

test("autocrlf: Kural's file with LF ends is committed, changed by the next chat and by a command, one line each time, and Undo leaves its ends", async () => {
  const [w, d] = await crlf({ "readme.md": T("hi") }), a = w.chat("Make new", "please make the new file for me"); await w.end(a, await w.edit(a, { "web/new.js": N4 })); assert.equal((await commit(w, a)).row.state, "committed");
  const b = w.chat("Change it", "please change the number there"); await w.end(b, await w.edit(b, { "web/new.js": (t) => t.replace("b = 2", "b = 20") })); let f = (await w.of(b)).files; assert.deepEqual(f.map((x) => [x.path, x.add, x.rem, x.wait]), [["web/new.js", 1, 1, undefined]]);
  const { plan, row } = await commit(w, b); assert.equal(row.state, "committed", row.text); assert.deepEqual(plan.repos[0].left, []); assert.match(git(d, "show", "--stat", "--format="), /1 insertion\(\+\), 1 deletion/); assert.equal(git(d, "status", "--short"), "");
  const c = w.chat("With a command", "please change the last number"), had = w.read("web/new.js"); await w.end(c, await w.command(c, sed(w, "web/new.js", "d = 4", "d = 40"))); f = (await w.of(c)).files; assert.deepEqual(f.map((x) => [x.path, x.add, x.rem]), [["web/new.js", 1, 1]]);
  await w.undo(c, { force: true }); assert.equal(w.read("web/new.js"), had); assert.ok(!had.includes("\r")); await w.close();
});
test("autocrlf: a file as a checkout made it keeps its CRLF; a change of the ends that Git does see is still a change", async () => {
  const [w, d] = await crlf({ "a.js": N4, "b.txt": "x\n" }); fs.unlinkSync(path.join(d, "a.js")); git(d, "checkout", "--", "a.js"); const had = w.read("web/a.js"); assert.ok(had.includes("\r\n"));
  const a = w.chat("With a command", "please change the last number"); await w.end(a, await w.command(a, sed(w, "web/a.js", "d = 4", "d = 40"))); assert.deepEqual((await w.of(a)).files.map((x) => [x.path, x.add, x.rem]), [["web/a.js", 1, 1]]); await w.undo(a, { force: true }); assert.equal(w.read("web/a.js"), had); await w.close();
  const v = await start({ web: { "a.js": N4.replace(/\n/g, "\r\n") } }), b = v.chat("Ends", "please take the windows line ends out"); await v.end(b, await v.command(b, () => v.write("web/a.js", N4))); assert.deepEqual((await v.of(b)).files.map((x) => [x.path, x.add, x.rem]), [["web/a.js", 4, 4]]); assert.equal((await commit(v, b)).row.state, "committed"); assert.equal(git(v.dir("web"), "show", "HEAD:a.js") + "\n", N4); await v.close();
});
test("no x bit on Windows: a command that changes a script leaves it a program in Git", async () => {
  const w = await start({ web: { "deploy.sh": T("#!/bin/sh", "echo 1", "echo end"), "a.txt": T("one") } }), d = w.dir("web"); git(d, "config", "core.filemode", "false"); git(d, "update-index", "--chmod=+x", "deploy.sh"); git(d, "commit", "-qm", "chmod"); fs.chmodSync(path.join(d, "deploy.sh"), 0o644);
  for (const [n, as] of [["1", win], ["2", (f) => f()]]) { const id = w.chat(`Number ${n}`, "please change the number there"), row = await as(async () => { await w.end(id, await w.command(id, sed(w, "web/deploy.sh", `echo ${n}`, `echo ${+n + 1}`))); return (await commit(w, id)).row; }); assert.equal(row.state, "committed", row.text); assert.match(git(d, "ls-tree", "HEAD", "deploy.sh"), /^100755/); assert.equal(git(d, "show", "--summary", "--format="), ""); }
  await w.close();
});

test("Finder writes its .DS_Store while a command of the chat runs: that is no change", async () => {
  const w = await start({ web: { "a.txt": T("one", "two") } }), id = w.chat("With a command", "please change the last number"); await w.end(id, await w.command(id, () => { w.write("web/.DS_Store", "x"); w.write("web/src/.DS_Store", "x"); w.write("web/b.txt", "b\n"); })); assert.deepEqual((await w.of(id)).files.map((x) => x.path), ["web/b.txt"]); await w.close();
});
test("eol=crlf, on every system: a program turns the ends round while it changes one line. That is one line, it is committed, and Undo brings his ends back", async () => {
  const had = N4.replace(/\n/g, "\r\n"), w = await start({ web: { ".gitattributes": "*.bat text eol=crlf\n", "x.bat": had } }), d = w.dir("web"), python = () => w.write("web/x.bat", had.replace(/\r/g, "").replace("b = 2", "b = 20"));
  const a = w.chat("With a command", "please change the second number"); await w.end(a, await w.command(a, python)); const now = w.read("web/x.bat"); assert.deepEqual((await w.of(a)).files.map((x) => [x.path, x.add, x.rem, x.wait]), [["web/x.bat", 1, 1, undefined]]);
  await w.undo(a); assert.equal(w.read("web/x.bat"), had); await w.H["changes.redo"]({ id: a }); assert.equal(w.read("web/x.bat"), now); await w.undo(a); assert.equal(w.read("web/x.bat"), had); assert.equal(git(d, "status", "--short"), "");
  const b = w.chat("Another", "please change the second number"); await w.end(b, await w.command(b, python)); const { plan, row } = await commit(w, b); assert.deepEqual(plan.repos[0].left, []); assert.equal(row.state, "committed", row.text); assert.match(git(d, "show", "--stat", "--format="), /1 insertion\(\+\), 1 deletion/); await w.close();
});
test("Kural's own file is held open while it is read: waited for, and the older copy isn't taken for it", async () => {
  const f = path.join(tmp(), "state.json"); files.writeJson(f, { n: 1 }); files.writeJson(f, { n: 2 }); const read = fs.readFileSync; let n = 3; fs.readFileSync = (p, ...o) => { if (p === f && n-- > 0) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" }); return read(p, ...o); };
  try { assert.deepEqual(await win(() => files.readJson(f)), { n: 2 }); } finally { fs.readFileSync = read; }
});
