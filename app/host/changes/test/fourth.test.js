// What the fourth test found, in the real program (2.0): an Undo in the editor that deleted a file with his line in it, sentences that weren't so, commits made by hand.
const { test } = require("node:test"), assert = require("node:assert"), { start, git, T, why, fs, path } = require("./kit"), { ops, lines } = require("../merge");
const TEN = T(..."abcdefghij"), F = "api/a.js", M = "api/b.js", set = (...l) => (t) => l.reduce((x, [a, b]) => x.replace(`${a}\n`, () => `${b}\n`), t), quiet = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const wait = async (w, c) => (await w.of(c)).files.filter((f) => !f.undone).map((f) => [f.path, f.wait || f.why || f.out]), places = async (w, f) => { const b = w.h.ctx.areas.projects.bridge, send = b.send; return (await new Promise((ok) => { b.send = (p, n, a) => { if (n !== "marks") return send(p, n, a); b.send = send; ok(a.files); }; w.C.marks(w.pid); }))[f]?.places || []; };
const commit = async (w, c, what = "commit") => { const p = await w.H["commit.plan"]({ id: c }), { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what, msgs: {} }); return { branch: p.branch, item, row: w.item(c, item).list[0] }; }, mv = (w) => fs.renameSync(w.abs(F), w.abs(M)), last = async (w, c, i) => { await w.of(c); await quiet(50); return w.item(c, i); };
const long = T("const one = 1111;", "const two = 2222;", "const three = 3333;", "const four = 4444;");
const server = (w) => { const bare = path.join(w.top, "server.git"), d = w.dir("api"); fs.mkdirSync(bare); git(bare, "init", "-q", "--bare"); git(d, "remote", "add", "origin", bare); git(d, "push", "-q", "-u", "origin", "main"); return bare; };

test("4C1: Undo at the place, on a file a chat renamed with his line in it: it is refused and says where to undo it (one file only, 7C6); Undo in the chat asks", async () => {
  for (const seen of [false, true]) {
    const w = await start({ api: { "a.js": long } }), c = w.chat("Rename"); w.write(F, long + "const his = 7777;\n"); await w.command(c, () => mv(w), undefined, "mv api/a.js api/b.js"); if (seen) await w.H["changes.viewed"]({ id: c, path: M, on: true }); const full = w.read(M), l = await places(w, M);
    for (const x of l) { const e = await why(w.C.place(w.pid, { path: M, key: x.key, what: "undo" })); assert.equal(e.why, "stays"); assert.match(e.t, /Undo it in the chat/); assert.equal(w.read(M), full); } assert.ok(l.length);
    const e = await why(w.undo(c, { paths: [M] })); assert.equal(e.why, "ask"); assert.equal(w.read(M), full); await w.undo(c, { force: true }); assert.equal(w.read(F), full); assert.equal(w.read(M), null); await w.H["changes.redo"]({ id: c }); assert.equal(w.read(M), full); await w.close();
  }
});
test("4C2, 4C9: Undo and Redo of a committed answer say what happened", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)), { item } = await w.end(a, await w.edit(a, { [F]: set(["b", "A1"], ["g", "A2"]) })); await commit(w, a); await w.edit(b, { [F]: set(["A1", "B1"]) });
  await w.undo(a, { item, force: true }); assert.equal(w.read(F), set(["b", "B1"])(TEN)); let i = await last(w, a, item); assert.deepEqual([i.undone, i.part], [true, true]); const r = await w.H["changes.redo"]({ id: a, item }); assert.equal(w.read(F), set(["b", "B1"], ["g", "A2"])(TEN)); assert.deepEqual(r.files, [F]); i = await last(w, a, item); assert.equal(!!i.undone, false); await w.close();
  const v = await start({ api: { "a.js": TEN } }), [p, q] = ["Alpha", "Beta"].map((x) => v.chat(x)), one = await v.end(p, await v.edit(p, { [F]: set(["b", "A1"]) })); await commit(v, p); await v.edit(q, { [F]: set(["A1", "B1"]) }); const e = await why(v.undo(p, { item: one.item, force: true })); assert.match(e.t, /^Nothing was undone\. Line 2 of a\.js stays/); assert.equal(!!(await last(v, p, one.item)).undone, false); await v.close();
});
test("4C3: a file committed by hand on main, deleted by another chat: the deletion goes in at once, and nothing of the first one is open", async () => {
  for (const look of [true, false]) {
    const w = await start({ api: { "a.js": TEN } }), d = w.dir("api"), [a, b] = ["EC", "ED"].map((x) => w.chat(x)), { item } = await w.end(a, await w.edit(a, { "api/new.ini": "one = 1\ntwo = 2\n" })); git(d, "add", "new.ini"); git(d, "commit", "-qm", "by hand"); if (look) await w.of(a);
    await w.edit(b, { "api/new.ini": null }); assert.deepEqual(await wait(w, b), [["api/new.ini", undefined]]); assert.deepEqual(await wait(w, a), []); const { row, branch } = await commit(w, b); assert.equal(row.state, "committed"); assert.equal(git(d, "ls-tree", "--name-only", branch, "new.ini"), ""); assert.ok(item); await w.close();
  }
});
test("4C4: the commit is what the review showed, or it doesn't happen; a change by another program is told to the page", async () => {
  const w = await start({ api: { "a.js": TEN } }), c = w.chat("Looks"); await w.edit(c, { [F]: set(["b", "0.9"]) }); await w.of(c); let d = await w.H["changes.diff"]({ id: c, path: F }); assert.match(d.after, /0\.9/); let told = 0; const emit = w.h.ctx.emit; w.h.ctx.emit = (n, x) => { if (n === "changes") told++; return emit(n, x); }; await quiet(); told = 0;
  w.put(F, "0.9", "0.95"); const e = await why(w.H["commit.run"]({ id: c, branch: "feature/x", what: "commit", msgs: {} })); assert.equal(e.why, "changed"); assert.match(e.t, /a\.js changed/); assert.deepEqual(e.paths, [F]); assert.equal(git(w.dir("api"), "for-each-ref", "refs/heads/feature/x"), "");
  await quiet(2600); assert.ok(told > 0, "the open review was not told"); d = await w.H["changes.diff"]({ id: c, path: F }); assert.match(d.after, /0\.95/); assert.equal((await commit(w, c)).row.state, "committed"); await w.close();
});
test("4C5: a renamed file with lines that repeat, and three edits of his at once: the chat's lines go in, his stay out", async () => {
  const body = T("const a = 1;", "function f() {", "  { x(); }", "}", "function g() {", "  { x(); }", "}", "function h() {", "  { x(); }", "}", "const z = 26;"), w = await start({ api: { "a.js": body } }), c = w.chat("Moves"); await w.command(c, () => mv(w), undefined, "mv api/a.js api/b.js");
  const l = lines(body); l.splice(4, 0, "const his = 5;\n"); l[9] = "  " + l[9]; l.push("const end = 9;\n"); w.write(M, l.join("")); assert.deepEqual(await wait(w, c), [[F, undefined], [M, undefined]]); const { row, branch } = await commit(w, c); assert.equal(row.state, "committed"); assert.doesNotMatch(git(w.dir("api"), "show", `${branch}:b.js`), /his|end = 9/); assert.equal(w.read(M), l.join("")); await w.close();
});
test("4C6: committed by hand, then another line that was thrown away: nothing is open, and nothing offers to undo a commit that Kural didn't make", async () => {
  for (const look of [true, false]) {
    const w = await start({ api: { "a.js": TEN } }), d = w.dir("api"), c = w.chat("Hand"); await w.edit(c, { [F]: set(["b", "520"]) }); if (look) await w.of(c); git(d, "commit", "-qam", "by hand"); if (look) await w.of(c); await w.edit(c, { [F]: set(["h", "10px"]) }); git(d, "checkout", "--", "a.js"); assert.deepEqual(await wait(w, c), []); assert.equal(git(d, "status", "--porcelain"), ""); assert.equal(w.S.chats[c].did, 0); await w.close();
  }
});
test("4C7: “was committed already” only names a branch that has it; a deletion of a file from another branch says why it can't go in", async () => {
  const w = await start({ api: { "a.js": TEN } }), d = w.dir("api"), [a, b] = ["CD three", "CD four"].map((x) => w.chat(x)); await w.edit(a, { "api/dup.js": long }); git(d, "add", "-A"); git(d, "commit", "-qm", "by hand"); await w.of(a); await w.edit(b, { "api/dup.js": null, [F]: set(["b", "B"]) }); const { row, branch } = await commit(w, b);
  assert.equal(git(d, "for-each-ref", "--format=%(refname:short)", `refs/heads/${branch}`), branch, "said committed to a branch that isn't there"); assert.ok(row.id); assert.equal(git(d, "ls-tree", "--name-only", branch, "dup.js"), ""); await w.close();
});
test("4C8: a commit that went to the server with another chat's push is pushed; without a server branch it isn't", async () => {
  const w = await start({ api: { "a.js": TEN } }); server(w); const [a, b] = ["XX", "ZZ"].map((x) => w.chat(x)); await w.edit(a, { [F]: set(["b", "One"]) }); const x = await commit(w, a); assert.equal(x.row.text, "1 file, not pushed"); await w.edit(b, { [F]: set(["One", "Two"]) }); const z = await commit(w, b, "push"); assert.equal(z.row.state, "pushed"); await quiet(); const row = (await last(w, a, x.item)).list[0]; assert.deepEqual([row.state, row.can || ""], ["pushed", ""]); assert.match(row.text, /^pushed/); assert.equal(w.S.chats[a].sub, "pushed"); await w.close();
});
test("4C11: a new file, one line only indented by him: the review and the commit hold the same lines", async () => {
  const w = await start({ api: { "a.js": TEN } }), c = w.chat("New"), t = T("function f()", "{", "  if (a)", "  {", "    x();", "  }", "}", "function g()", "{", "  y();", "}", "const end = 1;"); await w.edit(c, { [M]: t }); w.put(M, "function g()\n{", "function g()\n    {"); await w.of(c); const v = await w.H["changes.diff"]({ id: c, path: M }), { branch } = await commit(w, c), was = lines(v.before), show = ops(was, lines(v.after)).flatMap((o) => o.l).join("");
  assert.equal(git(w.dir("api"), "show", `${branch}:b.js`) + "\n", show); await w.close();
});
test("4D11: a line undone in the editor, his own words there: nothing of the chat is counted or offered", async () => {
  const w = await start({ api: { "a.js": TEN } }), c = w.chat("Sed"), one = await w.end(c, await w.command(c, () => w.put(F, "b\n", "B\n"), undefined, "sed -i s/b/B/ api/a.js")); const [x] = await places(w, F); await w.C.place(w.pid, { path: F, key: x.key, what: "undo" }); w.put(F, "b\n", "b // his\n"); await w.end(c, "t9"); assert.deepEqual(await wait(w, c), []); assert.equal(w.S.chats[c].did, 0); const i = await last(w, c, one.item); assert.equal(i.undone, true); assert.deepEqual(i.f, [[F, 1, 1]]); await w.close();
});
test("Redo of a deletion he had undone: a line of his that Git hasn't got is asked about, his yes does it, and Undo brings all of it back", async () => {
  for (const [tracked, mine] of [[true, true], [true, false], [false, false]]) {      // his line in a file of Git, none of his, a file that only he made
    const w = await start({ api: tracked ? { "a.js": long } : { "z.js": long } }), c = w.chat("Clean up"), full = mine ? long + "const his = 7777;\n" : long; w.write(F, full); const { item } = await w.end(c, await w.edit(c, { [F]: null })); await w.undo(c, { item }); assert.equal(w.read(F), full);
    if (mine || !tracked) { const e = await why(w.H["changes.redo"]({ id: c, item })); assert.equal(e.why, "ask"); assert.match(e.t, mine ? /^Line 5 of a\.js is not from this chat, and would be gone too\.$/ : /^4 lines of a\.js are not from this chat/); assert.equal(w.read(F), full); assert.deepEqual((await w.H["changes.redo"]({ id: c, item, force: true })).files, [F]); }
    else await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read(F), null); await w.undo(c, { item }); assert.equal(w.read(F), full); await w.close();
  }
});
test("Redo right after Undo asks nothing in a file Git doesn't know; when he wrote there since, it does", async () => {
  const w = await start({ api: { "z.js": long } }), c = w.chat("Tidy"), f = "api/new.txt"; w.write(f, "first of his\nsecond of his\nthird of his\n"); const { item } = await w.end(c, await w.edit(c, { [f]: (s) => s.replace("second of his", "from the chat") })), now = w.read(f);
  await w.undo(c, { item }); assert.deepEqual((await w.H["changes.redo"]({ id: c, item })).files, [f]); assert.equal(w.read(f), now); await w.undo(c, { item }); assert.match(w.read(f), /second of his/);
  w.write(f, w.read(f) + "fourth of his\n"); assert.equal((await why(w.H["changes.redo"]({ id: c, item }))).why, "ask"); assert.match(w.read(f), /second[\s\S]*fourth/); await w.close();
});
