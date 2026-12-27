// What the fifth test found, in the real program (2.0): files that are renamed, deleted and made again by chats, by him and by Git.
const { test } = require("node:test"), assert = require("node:assert"), { start, git, T, why, fs, spawnSync } = require("./kit"), { ops, lines } = require("../merge");
const F = "api/a.js", M = "api/b.js", N = "api/c.js", TEXT = T("const one = 1111;", "const two = 2222;", "const three = 3333;", "const four = 4444;", "const five = 5555;", "const six = 6666;", "const seven = 7777;"), HIS = T("his one = 1;", "his two = 2;", "his three = 3;");
const mv = (w, c, a, b) => w.command(c, () => fs.renameSync(w.abs(a), w.abs(b)), undefined, `mv ${a} ${b}`), rm = (w, c, f) => w.command(c, () => fs.unlinkSync(w.abs(f)), undefined, `rm ${f}`), open = async (w, c) => (await w.of(c)).files.filter((f) => !f.undone);
const marks = async (w, f) => { const b = w.h.ctx.areas.projects.bridge, send = b.send; return (await new Promise((ok) => { const t = setTimeout(() => { b.send = send; ok({}); }, 2500); b.send = (p, n, a) => { if (n !== "marks") return send(p, n, a); clearTimeout(t); b.send = send; ok(a.files); }; w.C.marks(w.pid); }))[f] || { add: [], rem: [], places: [] }; };
const place = async (w, f, force) => w.C.place(w.pid, { path: f, key: (await marks(w, f)).places[0].key, what: "undo", ...(force ? { force } : {}) });
/** Commits, and says what the review showed and what went in: {shown, went}, lines with + and -. */
const commit = async (w, c) => { const p = await w.H["commit.plan"]({ id: c }), r = p.repos[0], D = (a, b) => ops(lines(a), lines(b)).flatMap((o) => [...lines(a).slice(o.s, o.e).map((l) => "-" + l), ...o.l.map((l) => "+" + l)]).map((l) => l.trim()).sort(); if (!r || r.stop) return { plan: p }; const shown = []; for (const f of r.files) { const d = await w.H["changes.diff"]({ id: c, path: f }); shown.push(...D(d.before, d.after)); }
  const { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: {} }), x = w.item(c, item).list[0]; return { plan: p, item, x, shown: shown.sort(), went: x.id ? git(w.dir("api"), "show", "--format=", "--no-renames", "-U0", x.id).split("\n").filter((l) => /^[+-]([^+-]|$)/.test(l)).map((l) => l.trim()).sort() : [] }; };

test("5C1: a file of his that a chat moved over a name Git knows: Undo in the editor asks", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [t, u] = ["Tara", "Ute"].map((x) => w.chat(x)); await mv(w, t, F, M); await commit(w, t); await mv(w, u, M, N); w.write(M, HIS); await mv(w, t, M, F);
  const m = await marks(w, F); assert.ok(m.places.length); for (const x of m.places) { const e = await why(w.C.place(w.pid, { path: F, key: x.key, what: "undo" })); assert.match(e.why, /^(ask|two|stays)$/); } assert.equal(w.read(F), HIS); assert.equal(w.read(M), null); await w.close();
});
test("5C2: a file that came and went under other names never stops the page or the other files", async () => {
  const w = await start({ api: { "a.js": TEXT, "p.css": "p {}\n", "x.js": "x\n" } }), [p, q] = ["Pear", "Quince"].map((x) => w.chat(x)); await mv(w, p, F, M); await mv(w, q, M, F); w.write(M, HIS); await mv(w, p, M, "api/p.css"); await w.edit(p, { "api/x.js": "y\n" });
  const l = await w.of(p); assert.ok(l.files.length); const r = await commit(w, p); assert.ok(r.plan.repos[0].files.includes("api/x.js"), JSON.stringify(r.plan)); assert.equal(r.x.state, "committed"); assert.ok(r.went.includes("+y")); assert.deepEqual(w.logs.filter((x) => /Error/.test(x)), []); await w.close();
});
test("5C3: made again after another chat deleted it, and he took a line out: the commit is what the review showed", async () => {
  const w = await start({ api: { "a.js": T("x = 1", "old = 2") } }), [o, p, k] = ["Olive", "Pine", "Keeps"].map((x) => w.chat(x)); await rm(w, o, F); await commit(w, o); git(w.dir("api"), "switch", "-q", "main"); if (w.read(F) !== null) fs.unlinkSync(w.abs(F)); void k; await w.edit(p, { [F]: T("x = 1", "y = 2", "z = 3") }); w.write(F, T("y = 2", "z = 3"));
  const r = await commit(w, p); if (r.x) { assert.deepEqual(r.went.filter((l) => l[0] === "+"), r.shown.filter((l) => l[0] === "+")); assert.ok(!r.went.includes("+x = 1")); } else assert.ok(r.plan.repos[0].why); await w.close();
});
test("5C4: a deleted file that Git brought back: nothing is missing in it, and no Undo writes it twice", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [q, o] = ["Quail", "Other"].map((x) => w.chat(x)); await rm(w, q, F); git(w.dir("api"), "checkout", "--", "a.js"); await w.edit(o, { [F]: (t) => t.replace("2222", "2020") });
  const m = await marks(w, F); assert.deepEqual(m.places.map((x) => [x.from, x.to]), [[2, 2]], JSON.stringify(m)); await w.undo(q, { force: true }).catch((e) => assert.ok(e.why)); assert.equal(w.read(F), TEXT.replace("2222", "2020")); await place(w, F); assert.equal(w.read(F), TEXT); await w.close();
});
test("5C5: he renames a file of the chat, also with a line of his in it: Changes, Undo and Commit go on under the new name", async () => {
  for (const more of ["", "his = 9;\n"]) {
    const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Odd"), { item } = await w.end(c, await w.edit(c, { [F]: (t) => t.replace("1111", "1010") })); fs.renameSync(w.abs(F), w.abs(M)); if (more) fs.appendFileSync(w.abs(M), more);
    const l = await open(w, c); assert.deepEqual(l.map((f) => [f.path, f.add, f.rem]), [[M, 1, 1]]); assert.equal(w.item(c, item).none, false); await w.undo(c, { item }); assert.equal(w.read(M), TEXT + more); assert.equal(w.read(F), null); await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read(M), TEXT.replace("1111", "1010") + more);
    const r = await commit(w, c); assert.deepEqual(r.went, ["+const one = 1010;", "-const one = 1111;"]); assert.deepEqual(r.shown, r.went); assert.equal(w.read(M), TEXT.replace("1111", "1010") + more); await w.close();
  }
});
test("5C5: two files that could be it: nothing is moved, and it says so", async () => {
  const w = await start({ api: { "a.js": TEXT, "x.js": "x\n" } }), c = w.chat("Odd"); await w.edit(c, { [F]: (t) => t.replace("1111", "1010"), "api/x.js": "y\n" }); const t = w.read(F); fs.unlinkSync(w.abs(F)); w.write(M, t); w.write(N, t);
  const p = await w.H["commit.plan"]({ id: c }); assert.match(JSON.stringify(p.repos[0].left), /a\.js is not there any more\. Perhaps it is [bc]\.js or [bc]\.js now\./); await w.close();
});
test("5C6, 5C7: his uncommitted line in a file a chat deleted and committed: Redo asks, and a commit after the Undo says it", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Readme"), full = TEXT + "meine Zeile\n"; w.write(F, full); const { item } = await w.end(c, await rm(w, c, F)); await commit(w, c); await w.undo(c, { item, force: true }); assert.equal(w.read(F), full);
  const e = await why(w.H["changes.redo"]({ id: c, item })); assert.equal(e.why, "ask"); assert.match(e.t, /^Line 8 of a\.js is not from this chat/); assert.equal(w.read(F), full); const f = (await open(w, c)).find((x) => x.path === F); assert.ok(!f || f.his || f.why || f.wait, JSON.stringify(f));
  await w.H["changes.redo"]({ id: c, item, force: true }); assert.equal(w.read(F), null); await w.undo(c, { item, force: true }); assert.equal(w.read(F), full); await w.close();
});
test("5C8: Undo in the chat of a renamed file brings the old name back, and one Redo does it again; Undo in the editor writes one file only, so it says where to go (7C6)", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Leiste"), full = TEXT + "mine = 1;\n"; w.write(F, full); const { item } = await w.end(c, await mv(w, c, F, M)); assert.match((await why(place(w, M, true))).t, /Undo it in the chat, so both come back/); assert.equal(w.read(M), full); assert.equal(w.read(F), null); await w.undo(c, { item, force: true }); assert.equal(w.read(F), full); assert.equal(w.read(M), null); await w.of(c); assert.equal(w.item(c, item).undone, true); await w.H["changes.redo"]({ id: c, item, force: true }); assert.equal(w.read(M), full); assert.equal(w.read(F), null); await w.close();
});
test("5C9: a file another chat deleted and committed: the first one has nothing open in it", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [a, b] = ["Ash", "Bay"].map((x) => w.chat(x)); await w.edit(a, { [F]: (t) => t + "ash1 = 1;\nash2 = 2;\n" }); await rm(w, b, F); await w.H["changes.viewed"]({ id: b, path: F, on: true }); await commit(w, b);
  for (const f of await open(w, a)) assert.ok(f.wait || f.out, JSON.stringify(f)); await w.close();
});
test("5C10: a committed line that the next chat changed is no change of his", async () => {
  const w = await start({ api: { "a.js": TEXT } }), l = ["Ada", "Bob", "Umber", "Violet"].map((x) => w.chat(x)), to = (n) => (t) => t.replace(/one = \d+/, `one = ${n}`); await w.edit(l[0], { [F]: to(480) }); await w.edit(l[1], { [F]: to(490) }); git(w.dir("api"), "checkout", "--", "."); await w.edit(l[2], { [F]: to(501) }); await commit(w, l[2]); await w.edit(l[3], { [F]: to(556) }); for (const c of l) assert.deepEqual((await w.of(c)).mine, []); await w.close();
});
test("5C11: a file Git put back is not green, only the line a chat changed", async () => {
  for (const how of ["clean", "force"]) {
    const w = await start({ api: { "a.js": TEXT } }), [m, n, i] = ["Mint", "Nova", "Iris"].map((x) => w.chat(x)), d = w.dir("api"); await rm(w, m, F); await commit(w, m); git(d, "checkout", "-q", "-f", (git(d, "branch", "--format=%(refname:short)").split("\n").find((b) => b !== "main"))); await w.edit(n, { [F]: T("n1 = 1;", "n2 = 2;") }); await w.of(n);
    if (how === "clean") { git(d, "clean", "-fdq"); await w.of(n); git(d, "switch", "-q", "main"); } else git(d, "switch", "-q", "-f", "main"); await w.of(n); await w.command(i, () => w.put(F, "7777", "7070"), undefined, "sed -i a.js"); await w.of(i); const x = await marks(w, F); assert.deepEqual([x.add, x.places.map((q) => [q.from, q.to])], [[[7, 7]], [[7, 7]]], how + JSON.stringify(x)); await w.close();
  }
});
test("5C12: Undo of a new file that he renamed takes it away under its new name", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("New"), { item } = await w.end(c, await w.edit(c, { [N]: T("new one = 1;", "new two = 2;", "new three = 3;") })), t = w.read(N); fs.renameSync(w.abs(N), w.abs("api/d.js")); const r = await w.undo(c, { item }); assert.equal(w.read("api/d.js"), null); assert.deepEqual(r.files, ["api/d.js"]); await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read("api/d.js"), t); await w.close();
});
test("5C13: he put a text of his own in the place of the file: nothing of the chat is offered", async () => {
  const w = await start({ api: { "a.js": T("A = 1", "MAX_S = 5.0", "C = 3") } }), c = w.chat("Max"); await w.edit(c, { [F]: (t) => t.replace("5.0", "6.1") }); w.write(F, T("alpha", "B = 2", "omega")); assert.deepEqual((await open(w, c)).filter((f) => !f.wait), []); const r = await commit(w, c); assert.ok(!r.x?.id); await w.close();
});
test("a place undone after the commit, Undo and Redo of everything: the same bytes", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Place"); await w.edit(c, { [F]: (t) => t.replace("2222", "2020") }); await commit(w, c); git(w.dir("api"), "switch", "-q", w.item(c, w.h.ctx.chats.get(c).items.at(-1).id).branch); await w.edit(c, { [F]: (t) => t.replace("5555", "5050") }); git(w.dir("api"), "commit", "-qam", "his"); await new Promise((ok) => setTimeout(ok, 800)); await w.edit(c, { [F]: (t) => t.replace("6666", "6060") });
  await place(w, F); const was = w.read(F); await w.undo(c, {}); const undone = w.read(F); if (undone !== was) { await w.H["changes.redo"]({ id: c }); assert.equal(w.read(F), was); } await w.close();
});
test("an undo that changes nothing marks nothing undone: his lines can't come back unlisted", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Two"), { item: one } = await w.end(c, await w.edit(c, { [F]: (t) => t.replace("2222", "2020") })), { item: two } = await w.end(c, await rm(w, c, F)); assert.ok(await why(w.undo(c, { item: one }))); await w.undo(c, { item: two }); assert.equal(w.read(F), TEXT.replace("2222", "2020")); assert.deepEqual((await open(w, c)).map((f) => [f.path, f.add, f.rem]), [[F, 1, 1]]); await w.close();
});
test("Undo asked again after a Redo that found its lines written over: it says so, and doesn't call it gone", async () => {
  const w = await start({ api: { "a.js": TEXT } }), a = w.chat("Short"), b = w.chat("Mm"), { item } = await w.end(a, await w.edit(a, { [F]: (t) => t.replace("2222", "2020") })); await w.edit(b, { [F]: (t) => t.replace("2020", "3030") }); await w.undo(a, { item, force: true }); await w.H["changes.redo"]({ id: a, item }); const e = await why(w.undo(a, { item })); assert.match(e.t, /“Mm” changed the same lines/); await w.close();
});
test("a look while his work is in git stash: what a chat wrote on this commit is not called committed", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Stash"), d = w.dir("api"); await w.edit(c, { [F]: (t) => t.replace("2222", "2020") }); git(d, "commit", "-qam", "his"); await w.edit(c, { [F]: (t) => t.replace("5555", "5050") }); git(d, "stash", "-u", "-q"); await w.of(c); git(d, "stash", "pop", "-q"); assert.deepEqual((await open(w, c)).map((f) => [f.path, f.add, f.rem]), [[F, 1, 1]]); const r = await commit(w, c); assert.deepEqual(r.went, ["+const five = 5050;", "-const five = 5555;"]); await w.close();
});
