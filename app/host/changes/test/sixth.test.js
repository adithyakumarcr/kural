// What the sixth test found, in the real program (2.0): changes that Git threw away or left on another branch, and made once more.
const { test } = require("node:test"), assert = require("node:assert"), { start, git, T, why, fs } = require("./kit"), { ops, lines } = require("../merge");
const F = "api/a.js", M = "api/b.js", TEXT = T("const one = 1111;", "const two = 2222;", "const three = 3333;", "const four = 4444;", "const five = 5555;"), HIS = T("his one = 1;", "his two = 2;", "his three = 3;"), X = T("made one = 1;", "made two = 2;");
const mv = (w, c, a, b, more = "") => w.command(c, () => { fs.renameSync(w.abs(a), w.abs(b)); if (more) fs.appendFileSync(w.abs(b), more); }, undefined, `mv ${a} ${b}`), rm = (w, c, f) => w.command(c, () => fs.unlinkSync(w.abs(f)), undefined, `rm ${f}`), open = async (w, c) => (await w.of(c)).files.filter((f) => !f.undone), list = async (w, c) => (await open(w, c)).map((f) => [f.path, f.add, f.rem, f.wait || f.out || f.why || ""]);
const marks = async (w, f) => { const b = w.h.ctx.areas.projects.bridge, send = b.send; return (await new Promise((ok) => { const t = setTimeout(() => { b.send = send; ok({}); }, 2500); b.send = (p, n, a) => { if (n !== "marks") return send(p, n, a); clearTimeout(t); b.send = send; ok(a.files); }; w.C.marks(w.pid); }))[f] || { add: [], rem: [], places: [] }; };
const place = async (w, f, force) => w.C.place(w.pid, { path: f, key: (await marks(w, f)).places[0].key, what: "undo", ...(force ? { force } : {}) });
const commit = async (w, c) => { const p = await w.H["commit.plan"]({ id: c }), r = p.repos[0]; if (!r || r.stop) return { plan: p }; const { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: {} }), x = w.item(c, item).list[0]; return { plan: p, item, x, went: x.id ? git(w.dir("api"), "show", "--format=", "--no-renames", "-U0", x.id).split("\n").filter((l) => /^[+-]([^+-]|$)/.test(l)).map((l) => l.trim()).sort() : [] }; };
const main = (w) => { git(w.dir("api"), "switch", "-q", "main"); git(w.dir("api"), "checkout", "-q", "--", "."); };

test("6C1: thrown away with Git, he changed a line, the chat wrote it new: Undo in the editor gives his file", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Yves"); await rm(w, c, F); git(w.dir("api"), "checkout", "--", "a.js"); w.put(F, "2222", "2229"); const his = w.read(F); await w.command(c, () => w.write(F, "new\n"), undefined, "echo new > a.js"); assert.equal((await marks(w, F)).places[0].old, his); await place(w, F); assert.equal(w.read(F), his); await w.close();
});
test("6C1: a chat renames, he renames it back and writes on top, the chat deletes it and writes it new: no line twice", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Xenia"); await mv(w, c, F, M, "chat line = 1;\n"); fs.renameSync(w.abs(M), w.abs(F)); w.write(F, "his line = 1;\n" + w.read(F)); const his = w.read(F); await w.command(c, () => w.write(F, "new\n"), undefined, "rm a.js; echo new > a.js"); await place(w, F).catch((e) => assert.ok(e.why, e.stack)); const l = lines(w.read(F)); assert.equal(new Set(l).size, l.length, w.read(F)); assert.ok(w.read(F) === "new\n" || w.read(F) === TEXT || w.read(F) === his || w.read(F) === "his line = 1;\n" + TEXT, w.read(F)); await w.close();
});
test("6C2: another chat deleted the file on its own branch: a rename is committed with both halves", async () => {
  for (const kept of [true, false]) { const w = await start({ api: { "a.js": TEXT } }), [n, o] = ["Nils", "Olga"].map((x) => w.chat(x)); await rm(w, n, F); if (kept) await commit(w, n); main(w); await mv(w, o, F, M); assert.deepEqual(await list(w, o), [[F, 0, 5, ""], [M, 5, 0, ""]]); await commit(w, o); assert.equal(git(w.dir("api"), "ls-tree", "--name-only", w.S.chats[o].branch), "b.js"); await w.close(); }
});
test("6C3: the same change that another chat made before is this chat's, in Changes and in its commit", async () => {
  for (const how of ["commit", "throw"]) for (const [f, change, went] of [[F, (t) => t.replace("two = 2222", "two = 2020"), ["+const two = 2020;", "-const two = 2222;"]], [F, (t) => t.replace("const two = 2222;\n", ""), ["-const two = 2222;"]], ["api/new.js", () => X, ["+made one = 1;", "+made two = 2;"]]]) {
    const w = await start({ api: { "a.js": TEXT } }), [a, b] = ["Piet", "Resi"].map((x) => w.chat(x)); await w.edit(a, { [f]: change }); if (how === "commit") { await commit(w, a); main(w); } else if (f === F) main(w); else fs.unlinkSync(w.abs(f)); await w.edit(b, { [f]: change }); assert.deepEqual((await open(w, b)).map((x) => [x.path, x.wait, x.out]), [[f, undefined, undefined]]); assert.deepEqual((await open(w, a)).length, 0); assert.deepEqual((await commit(w, b)).went, went); await w.close();
  }
});
test("he switches back to the branch of a chat: what stood there then counts again", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [a, b] = ["Piet", "Resi"].map((x) => w.chat(x)); await w.edit(a, { [F]: (t) => t.replace("2222", "2020") }); git(w.dir("api"), "stash", "-q"); assert.deepEqual(await list(w, a), []); git(w.dir("api"), "stash", "pop", "-q"); assert.deepEqual(await list(w, a), [[F, 1, 1, ""]]);
  await w.edit(b, { [F]: (t) => t.replace("5555", "5050") }); assert.deepEqual(await list(w, b), [[F, 1, 1, ""]]); git(w.dir("api"), "stash", "-q"); assert.deepEqual([await list(w, a), await list(w, b)], [[], []]); git(w.dir("api"), "stash", "pop", "-q"); assert.deepEqual([await list(w, a), await list(w, b)], [[[F, 1, 1, ""]], [[F, 1, 1, ""]]]); await w.close();
});
test("6C4: a commit makes no file that is not there", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [a, b] = ["Ada", "Ben"].map((x) => w.chat(x)); await w.edit(a, { "api/x.txt": () => X }); await rm(w, b, "api/x.txt"); w.write("api/x.txt", HIS); await rm(w, a, "api/x.txt"); const r = await commit(w, a); assert.ok(!r.x?.id || !git(w.dir("api"), "ls-tree", "--name-only", r.x.id).includes("x.txt")); for (const l of r.went || []) assert.ok(l[0] === "-", l); await w.close();
});
test("6C5: his line in the file is said, also when another chat once changed it", async () => {
  for (const away of [true, false]) { const w = await start({ api: { "a.js": TEXT } }), [a, v] = ["Anna", "Vera"].map((x) => w.chat(x)); await w.edit(a, { [F]: (t) => t.replace("5555", "5050") }); if (away) git(w.dir("api"), "checkout", "--", "a.js"); w.write(F, w.read(F) + "his = 1;\n"); const { item } = await w.end(v, await rm(w, v, F)); await commit(w, v); git(w.dir("api"), "switch", "-q", w.S.chats[v].branch); await w.undo(v, { item, force: true }); await w.edit(v, { [F]: (t) => t.replace("2222", "2020") });
    const f = (await open(w, v)).find((x) => x.path === F), r = await commit(w, v); if (r.went?.includes("+his = 1;")) assert.equal(f.his, true); await w.close(); }
});
test("6C6: a chat renames a file and adds a line, he renames it back: the line is the chat's", async () => {
  for (const [a, b] of [[F, M], [M, F]]) { const w = await start({ api: { [a.slice(4)]: TEXT } }), z = w.chat("Zita"), { item } = await w.end(z, await mv(w, z, a, b, "zita = 1;\n")); fs.renameSync(w.abs(b), w.abs(a)); assert.deepEqual(await list(w, z), [[a, 1, 0, ""]]); assert.deepEqual((await w.of(z)).mine, []); assert.deepEqual((await marks(w, a)).add, [[6, 6]]); await w.undo(z, { item }); assert.equal(w.read(a), TEXT); await w.H["changes.redo"]({ id: z, item }); assert.equal(w.read(a), TEXT + "zita = 1;\n"); assert.deepEqual((await commit(w, z)).went, ["+zita = 1;"]); await w.close(); }
});
test("6C8: he renames a file that a chat changed: the marks go along", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Rename"); await w.edit(c, { [F]: (t) => t.replace("2222", "2020") }); await marks(w, F); fs.renameSync(w.abs(F), w.abs(M)); const m = await marks(w, M); assert.deepEqual(m.add, [[2, 2]]); assert.equal(m.places.length, 1); await w.close();
});
test("6C9: a file as it is in Git has no marks", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [a, b] = ["Mint", "Mirko"].map((x) => w.chat(x)); await rm(w, a, F); await commit(w, a); git(w.dir("api"), "switch", "-q", "main"); fs.rmSync(w.abs(F), { force: true }); await w.command(b, () => w.write(F, TEXT), undefined, "git show main:a.js > a.js"); const m = await marks(w, F); assert.deepEqual([m.add, m.places], [[], []]); await w.close();
});
test("6C10: he wrote the file new: a line of the chat that is nowhere any more is in no commit", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Tobi"); await w.edit(c, { [F]: (t) => t.replace("const two = 2222", "MAX_S = 6.1") }); w.write(F, HIS); const r = await commit(w, c); assert.deepEqual(r.went || [], []); await w.close();
});
test("6C7: Undo anyway writes no line beside its changed version", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [c, d] = ["Carlo", "Dora"].map((x) => w.chat(x)), { item } = await w.end(c, await w.edit(c, { [F]: (t) => t.replace("const one = 1111;\n", "").replace("const four = 4444;\n", "") })); git(w.dir("api"), "checkout", "--", "a.js"); w.put(F, "const one = 1111;\n", ""); await w.edit(d, { [F]: (t) => t.replace("const four", "const FOUR") }); await w.undo(c, { item, force: true }); assert.equal(w.read(F), TEXT.replace("const four", "const FOUR")); await w.close();
});
test("6C3: what a chat wrote and nobody lists any more is his, never nobody's", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [c, a] = ["Carlo", "Anna"].map((x) => w.chat(x)); await w.edit(c, { "api/new.js": () => X }); const { item } = await w.end(a, await w.edit(a, { "api/new.js": () => HIS })); await w.undo(c, {}).catch(() => {}); await w.undo(a, { item, force: true }).catch(() => {});
  if (fs.existsSync(w.abs("api/new.js"))) { const all = [...(await w.of(c)).files, ...(await w.of(a)).files].filter((f) => !f.undone).map((f) => f.path); assert.ok(all.includes("api/new.js") || (await w.of(c)).mine.includes("api/new.js")); } await w.close();
});
test("6C11: the review of a deleted file shows what the commit takes out, and says that a line of his went with it", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Mara"); w.write(F, TEXT + "his = 1;\n"); const { item } = await w.end(c, await rm(w, c, F)), f = (await open(w, c))[0]; assert.deepEqual([f.add, f.rem, f.went], [0, 5, true]); assert.equal((await w.H["changes.diff"]({ id: c, path: F })).before, TEXT); await w.undo(c, { item }); assert.equal(w.read(F), TEXT + "his = 1;\n");
  await w.H["changes.redo"]({ id: c, item, force: true }); assert.equal((await commit(w, c)).went.length, 5); await w.close();
});
test("he rewords the only line a chat added: it stays the chat's change, with his word in it", async () => {
  const w = await start({ api: { "d.sh": "#!/bin/sh\necho deploy\n" } }), c = w.chat("Mara"), D = "api/d.sh"; await w.edit(c, { [D]: (t) => t + "echo done\n" }); w.put(D, "echo done", "echo later"); const f = (await open(w, c))[0]; assert.deepEqual([f?.path, f?.add, f?.his], [D, 1, true]); assert.deepEqual((await commit(w, c)).went, ["+echo later"]); await w.close();
});
