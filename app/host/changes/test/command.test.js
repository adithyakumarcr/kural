// Review 5, 25, 41: whose lines are these, when a command ran and somebody else worked at the same time?
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, why, tmp, fs, path } = require("./kit"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const files = async (w, c) => Object.fromEntries((await w.of(c)).files.map((f) => [f.path, f])), commit = (w, c, o = {}) => w.H["commit.run"]({ id: c, branch: "feature/x", what: "commit", msgs: {}, repos: ["api"], ...o }), shown = (w, f, b = "feature/x") => git(w.dir("api"), "show", `${b}:${f}`);
const HIS = { "a.js": "const a = 1;\nconst b = 2;\n", "old.js": "const old = 1;\n", "gen.js": "const gen = 1;\n" };

test("5: a long command: what changed meanwhile is not sure, undo asks and a commit waits; a formatter with the file in its words is", async () => {
  const w = await start({ api: HIS }), c = w.chat("Tests"), d = w.chat("Format"); await w.command(c, async () => { await wait(3150); w.write("api/a.js", HIS["a.js"] + "const his = 3;\n"); fs.unlinkSync(w.abs("api/old.js")); }, "t1", "npm test");
  const f = await files(w, c); assert.match(f["api/a.js"].why, /changed while a command ran/); assert.ok(f["api/old.js"].why); const p = await w.H["commit.plan"]({ id: c }); assert.deepEqual(p.repos.flatMap((r) => r.files), []); assert.equal((await why(w.undo(c))).why, "ask"); assert.match(w.read("api/a.js"), /his/);
  await w.command(d, async () => { await wait(3150); w.write("api/gen.js", "const gen = 1\n"); }, "t2", "npx prettier --write api"); assert.equal((await files(w, d))["api/gen.js"].why, undefined); await w.undo(d); assert.equal(w.read("api/gen.js"), HIS["gen.js"]); await w.close();
});
test("5: a short command: only the files the editor names are not sure, and what he did last there is his", async () => {
  const w = await start({ api: HIS }), c = w.chat("Tests"); await w.command(c, async () => {
    w.write("api/gen.js", "const gen = 2;\n"); fs.unlinkSync(w.abs("api/old.js")); w.said("api/old.js"); w.write("api/new.js", "const his = 1;\n"); w.said("api/new.js"); w.write("api/a.js", HIS["a.js"] + "const his = 3;\n"); w.said("api/a.js"); await wait(60); w.write("api/a.js", HIS["a.js"] + "const his = 3;\nconst made = 4;\n");
  }, "t1", "node gen.js"); const f = await files(w, c); assert.deepEqual(Object.keys(f), ["api/a.js", "api/gen.js"]); assert.equal(f["api/gen.js"].why, undefined); assert.match(f["api/a.js"].why, /while a command ran/); assert.deepEqual([f["api/a.js"].add, f["api/a.js"].rem], [1, 0]);
  await w.undo(c, { force: true }); assert.deepEqual([w.read("api/a.js"), w.read("api/old.js"), w.read("api/new.js"), w.read("api/gen.js")], [HIS["a.js"] + "const his = 3;\n", null, "const his = 1;\n", HIS["gen.js"]]); await w.close();
});
for (const [how, run] of [["git mv", (w) => git(w.dir("api"), "mv", "a.js", "b.js")], ["cp", (w) => fs.copyFileSync(w.abs("api/a.js"), w.abs("api/b.js"))], ["mv and sed", (w) => { fs.renameSync(w.abs("api/a.js"), w.abs("api/b.js")); w.put("api/b.js", "const a = 1;", "const first = 1;"); }]]) test(`25: ${how} of a file with his open lines: both files wait until he looked`, async () => {
  const w = await start({ api: HIS }), c = w.chat("Rename"); w.write("api/a.js", HIS["a.js"] + "const his = 3;\n"); await w.command(c, () => run(w), "t1", "git mv api/a.js api/b.js"); await w.edit(c, { "api/gen.js": "const gen = 2;\n" });
  const f = await files(w, c), gone = how !== "cp"; assert.match(f["api/b.js"].why, /b\.js was renamed or copied with lines in it that are not from this chat/); assert.equal(!!f["api/a.js"]?.why, gone); await commit(w, c); assert.equal(shown(w, "gen.js"), "const gen = 2;"); assert.throws(() => shown(w, "b.js")); assert.match(shown(w, "a.js"), /const b/);
  assert.equal((await why(w.undo(c))).why, "ask"); for (const p of ["api/b.js", ...(gone ? ["api/a.js"] : [])]) w.H["changes.viewed"]({ id: c, path: p, on: true }); await commit(w, c); assert.match(shown(w, "b.js"), /his/); await w.close();
});
test("25: the chat's own file, or one that is as in Git, is renamed without a question", async () => {
  const w = await start({ api: HIS }), c = w.chat("Rename"); await w.edit(c, { "api/a.js": HIS["a.js"] + "const mine = 3;\n" }); await w.command(c, () => { git(w.dir("api"), "mv", "a.js", "b.js"); git(w.dir("api"), "mv", "old.js", "older.js"); }, "t1", "git mv api/a.js api/b.js");
  for (const f of (await w.of(c)).files) assert.equal(f.why, undefined, f.path); await commit(w, c); assert.match(shown(w, "b.js"), /mine/); assert.throws(() => shown(w, "a.js")); await w.close();
});
test("41: a command ends while another chat's edit is written but not reported: the edit stays with its chat", async () => {
  const w = await start({ api: HIS }), a = w.chat("Tests"), b = w.chat("Edit"), C = w.C, paths = [w.abs("api/a.js")], k = await C.bashBefore({ chat: a, turn: "t1", cwd: w.top, command: "true" }); await C.before({ chat: b, turn: "t2", paths, tool: "Edit" }); w.write("api/a.js", "const b = 9;\n");
  const end = C.bashAfter(k); await wait(200); await C.after({ chat: b, turn: "t2", paths, tool: "Edit" }); await end; assert.deepEqual(Object.keys(await files(w, a)), []); assert.deepEqual(Object.keys(await files(w, b)), ["api/a.js"]); await w.undo(b); assert.equal(w.read("api/a.js"), HIS["a.js"]); await w.close();
});
test("41: an edit that never ends doesn't hold the command for ever, and then nobody is sure", async () => {
  const w = await start({ api: HIS }), a = w.chat("Tests"), b = w.chat("Edit"), k = await w.C.bashBefore({ chat: a, turn: "t1", cwd: w.top, command: "true" }); await w.C.before({ chat: b, turn: "t2", paths: [w.abs("api/a.js")], tool: "Edit" }); w.write("api/a.js", "const b = 9;\n"); await w.C.bashAfter(k); assert.ok((await files(w, a))["api/a.js"].why); await w.close();
});
test("his formatter runs after the tool: its lines belong to the edit, unless he saved the file in between", async () => {
  const w = await start({ api: HIS }), c = w.chat("Edit"), again = (t, f) => w.C.after({ chat: c, turn: t, paths: [w.abs(f)], tool: "Edit", again: true }), t = await w.edit(c, { "api/a.js": "const a=1\n" }); w.write("api/a.js", "const a = 1;\n"); await again(t, "api/a.js"); let f = await files(w, c); assert.equal(f["api/a.js"].his, false); assert.equal((await w.of(c)).mine.length, 0);
  await again(t, "api/a.js"); await again(t, "api/old.js"); await w.undo(c); assert.equal(w.read("api/a.js"), HIS["a.js"]); const t2 = await w.edit(c, { "api/gen.js": "const gen=2\n" }); w.write("api/gen.js", "const gen=2\nconst his = 1;\n"); w.said("api/gen.js"); await again(t2, "api/gen.js"); await w.undo(c); assert.match(w.read("api/gen.js"), /his/); await w.close();
});
test("a command that begins in the folder by another name of it, a link or a short name of Windows: its words still say which file", async () => {
  const w = await start({ api: HIS }), c = w.chat("Format"), link = path.join(tmp(), "link"); fs.symlinkSync(w.top, link, "junction"); const k = await w.C.bashBefore({ chat: c, turn: "t", cwd: link, command: "npx prettier --write api" }); await wait(3150); w.write("api/gen.js", "const gen = 1\n"); await w.C.bashAfter(k); assert.equal((await files(w, c))["api/gen.js"].why, undefined); await w.close();
});
test("format on save: what VS Code did to lines a chat wrote stays that chat's, and Undo takes them back; his own lines stay, with his words", async () => {
  const OLD = "const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;\n", MADE = OLD.replace("const c = 3;\n", "const c={x:1,y:2}\nconst c2=[1,2]\n"), save = async (w, f, was, now) => { w.write(f, now); w.h.ctx.fire("bridge:saved", { project: w.pid, path: f, before: was, at: Date.now() }); await wait(150); };
  const w = await start({ api: { "a.js": OLD, "b.js": OLD, "d.js": OLD } }), c = w.chat("Edit"), d = w.chat("Second"); await w.edit(c, { "api/a.js": MADE, "api/b.js": MADE, "api/d.js": MADE });
  // he only saves
  const TIDY = OLD.replace("const c = 3;\n", "const c = { x: 1, y: 2 };\nconst c2 = [1, 2];\n"); await save(w, "api/a.js", MADE, TIDY); let f = (await files(w, c))["api/a.js"]; assert.equal(f.his, false); assert.equal((await w.of(c)).mine.length, 0);
  // he wrote a line of his own, and changed one of the chat's: these two are his, whatever VS Code did to them
  await save(w, "api/b.js", MADE.replace("const e = 5;\n", "const e = 5;\nlet his=1\n"), TIDY.replace("const e = 5;\n", "const e = 5;\nlet his = 1;\n"));
  // two chats in one file: to each its own
  await w.edit(d, { "api/d.js": (t) => t.replace("const e = 5;\n", "const e={z:5}\n") }); await save(w, "api/d.js", MADE.replace("const e = 5;\n", "const e={z:5}\n"), TIDY.replace("const e = 5;\n", "const e = { z: 5 };\n"));
  await w.undo(c); assert.equal(w.read("api/a.js"), OLD); assert.equal(w.read("api/b.js"), OLD + "let his = 1;\n"); assert.equal(w.read("api/d.js"), OLD.replace("const e = 5;\n", "const e = { z: 5 };\n")); await w.undo(d); assert.equal(w.read("api/d.js"), OLD); await w.close();
});
test("format on save: his new line right beside the chat's ones, and one of the chat's that he changed", async () => {
  const w = await start({ api: { "a.js": "const a = 1;\n", "b.js": "const a = 1;\n" } }), c = w.chat("Edit"), was = "const a = 1;\n", save = async (f, before, now) => { w.write(f, now); w.h.ctx.fire("bridge:saved", { project: w.pid, path: f, before, at: Date.now() }); await wait(150); };
  await w.edit(c, { "api/a.js": was + "const k=1\nconst m=2\n" }); await save("api/a.js", was + "const k=1\nconst m=2\nlet his=3\n", was + "const k = 1;\nconst m = 2;\nlet his = 3;\n"); await w.undo(c); assert.equal(w.read("api/a.js"), was + "let his = 3;\n");
  await w.edit(c, { "api/b.js": was + "const k=1\nconst m=2\n" }); await save("api/b.js", was + "const k=111\nconst m=2\n", was + "const k = 111;\nconst m = 2;\n"); assert.match((await why(w.undo(c))).t || "", /Your words stay/); assert.match(w.read("api/b.js"), /k = 111;/); await w.close();
});
