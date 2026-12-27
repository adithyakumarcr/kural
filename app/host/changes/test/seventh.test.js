// What the seventh test found, in the real program (2.0).
const { test } = require("node:test"), assert = require("node:assert"), { start, git, T, why, fs, spawnSync } = require("./kit"), { ops, lines } = require("../merge");
const F = "api/a.js", M = "api/b.js", N = "api/c.js", TEXT = T("const one = 1111;", "const two = 2222;", "const three = 3333;", "const four = 4444;", "const five = 5555;"), HIS = T("his one = 1;", "his two = 2;", "his three = 3;"), X = T("made one = 1;", "made two = 2;");
const mv = (w, c, a, b, more = "") => w.command(c, () => { fs.renameSync(w.abs(a), w.abs(b)); if (more) fs.appendFileSync(w.abs(b), more); }, undefined, `mv ${a} ${b}`), rm = (w, c, f) => w.command(c, () => fs.unlinkSync(w.abs(f)), undefined, `rm ${f}`), open = async (w, c) => (await w.of(c)).files.filter((f) => !f.undone), list = async (w, c) => (await open(w, c)).map((f) => [f.path, f.add, f.rem, f.wait || f.out || f.why || ""]);
const marks = async (w, f) => { const b = w.h.ctx.areas.projects.bridge, send = b.send; return (await new Promise((ok) => { const t = setTimeout(() => { b.send = send; ok({}); }, 2500); b.send = (p, n, a) => { if (n !== "marks") return send(p, n, a); clearTimeout(t); b.send = send; ok(a.files); }; w.C.marks(w.pid); }))[f] || { add: [], rem: [], places: [] }; };
const place = async (w, f, force) => w.C.place(w.pid, { path: f, key: (await marks(w, f)).places[0].key, what: "undo", ...(force ? { force } : {}) });
const commit = async (w, c) => { const p = await w.H["commit.plan"]({ id: c }), r = p.repos[0]; if (!r || r.stop) return { plan: p }; const { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: {} }), x = w.item(c, item).list[0]; return { plan: p, item, x, went: x.id ? git(w.dir("api"), "show", "--format=", "--no-renames", "-U0", x.id).split("\n").filter((l) => /^[+-]([^+-]|$)/.test(l)).map((l) => l.trim()).sort() : [] }; };
const main = (w) => { git(w.dir("api"), "switch", "-q", "main"); git(w.dir("api"), "checkout", "-q", "--", "."); };

const until = async (f, what) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((ok) => setTimeout(ok, 100)); } assert.fail(what); };
test("7C1: git stash and pop, switch away and back: the answer, the Board and the marks follow by themselves", async () => {
  for (const looks of [false, true]) {
    const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Pia"), g = (...a) => git(w.dir("api"), ...a), sent = [], b = w.h.ctx.areas.projects.bridge, send = b.send; b.send = (p, n, a) => { if (n === "marks") sent.push(a.files); return send(p, n, a); };
    const { item } = await w.end(c, await w.edit(c, { [F]: (t) => t.replace("2222", "2020") })), it = () => w.item(c, item), gone = () => until(() => it().none === true && !w.S.chats[c].did && sent.length && !sent.at(-1)[F], "gone"), here = () => until(() => !it().none && w.S.chats[c].did === 1 && sent.at(-1)?.[F]?.places.length === 1, "back"); await here(); if (looks) await w.of(c);
    g("stash", "-q"); await gone(); g("stash", "pop", "-q"); await here(); g("stash", "-q"); g("switch", "-qc", "other"); await gone(); g("switch", "-q", "main"); g("stash", "pop", "-q"); await here(); g("checkout", "--", "a.js"); await gone(); await w.close();
  }
});
test("7C1: nothing looks again and again: Kural's own looks don't move what it listens to", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Pia"); await w.edit(c, { [F]: (t) => t.replace("2222", "2020") }); let n = 0; w.h.ctx.on("bridge:none", () => {}); const eyes = require("../watch")(w.h.ctx, () => n++, 50); for (let i = 0; i < 5; i++) { await w.of(c); await w.H["commit.plan"]({ id: c }); } await new Promise((ok) => setTimeout(ok, 700)); assert.equal(n, 0); git(w.dir("api"), "stash", "-q"); await until(() => n === 1, "one look"); eyes.stop(); await w.close();
});
test("7C2: a file that was not in Git is said so, isn't counted and isn't called committed", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Uli"), L_ = "api/log.tmp"; w.write(L_, HIS); const { item } = await w.end(c, await w.command(c, () => { fs.unlinkSync(w.abs(L_)); fs.appendFileSync(w.abs(F), "uli = 1;\n"); }, undefined, "rm log.tmp && echo 'uli = 1;' >> a.js"));
  const f = (await open(w, c)).find((x) => x.path === L_); assert.match(f.out, /^log\.tmp was not in Git/); assert.equal(w.S.chats[c].did, 1); const p = await w.H["commit.plan"]({ id: c }); assert.deepEqual(p.repos[0].files, [F]); assert.deepEqual((await commit(w, c)).went, ["+uli = 1;"]);
  assert.deepEqual(Object.keys(w.item(c, item).done), [F]); assert.match((await open(w, c))[0].out, /^log\.tmp was not in Git/); await w.undo(c, { paths: [L_] }); assert.equal(w.read(L_), HIS); await w.close();
});
test("7C2: only a file that was not in Git: there is no commit to make", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Uli"), L_ = "api/note.txt"; w.write(L_, HIS); await rm(w, c, L_); assert.equal((await open(w, c)).length, 1); assert.equal(w.S.chats[c].did, 0); const p = await w.H["commit.plan"]({ id: c }); assert.deepEqual(p.repos.flatMap((r) => r.files), []); await w.close();
});
test("7C2: a file that Git has like this already is not called committed", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Uli"); fs.unlinkSync(w.abs(F)); await w.edit(c, { [F]: () => X }); w.write(F, TEXT); for (const f of await open(w, c)) assert.match(f.out, /in Git like this already/); assert.equal(w.S.chats[c].did || 0, 0); assert.deepEqual((await w.H["commit.plan"]({ id: c })).repos.flatMap((r) => r.files), []); await w.close();
});
test("7C4: the question before a committed deletion is undone says that the file comes back", async () => {
  const w = await start({ api: { "a.js": TEXT } }), c = w.chat("Jule"), { item } = await w.end(c, await rm(w, c, F)); await commit(w, c); git(w.dir("api"), "switch", "-q", w.S.chats[c].branch); const q = await why(w.undo(c, { item })); assert.match(q.t, /Undo brings the file back; the commit stays\.$/); await w.undo(c, { item, force: true }); assert.equal(w.read(F), TEXT); await w.close();
});
test("7C6: Undo of a place writes the file he has open and no other one", async () => {
  const w = await start({ api: { "a.js": TEXT } }), [b, c] = ["Bert", "Cara"].map((x) => w.chat(x)); w.write(N, HIS); await mv(w, c, N, M); const was = w.read(F); const q = await place(w, M).then(() => null, (e) => e); assert.equal(q?.why, "stays"); assert.match(q.message, /Undo it in the chat/); assert.equal(w.read(M), HIS); assert.equal(w.read(N), null); assert.equal(w.read(F), was); await w.close();
});
