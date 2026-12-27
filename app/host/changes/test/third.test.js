// What the third test found (2.0): words that nobody wrote, Redo that brought back too much, chats that waited for ever, the way out for a chat that builds on another one.
const { test } = require("node:test"), assert = require("node:assert"), { start, git, T, why, fs, path } = require("./kit"), { words, merge, lines } = require("../merge");
const TEN = T(..."abcdefghij"), F = "api/a.js", G = "api/b.js", set = (...l) => (t) => l.reduce((x, [a, b]) => x.replace(`${a}\n`, () => `${b}\n`), t), b8 = (s) => Buffer.from(s).toString("latin1"), u8 = (s) => Buffer.from(s, "latin1").toString();
const wait = async (w, c) => (await w.of(c)).files.map((f) => [f.path, f.wait]), plan = async (w, c) => (await w.H["commit.plan"]({ id: c })).repos[0];
const commit = async (w, c, what = "commit") => { const p = await w.H["commit.plan"]({ id: c }), { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what, msgs: {} }), it = w.item(c, item); return { branch: p.branch, item, row: it.list[0] }; };

test("3D1: a number, a version, an address, a name and a text in quotes are one word", () => {
  for (const s of ["5.0", "-5.0", "1e-3", "-5.0e-3", "5.0mm", "5,0", "10,000.5", "v1.2.3-rc.1", "10.0.0.1:8080", "192.168.0.7/24", "MAX_S", "a.b-c", "\"a b, 5.0\"", "'x y'", "größe", "it’s", "0xFF", "±0.5", "50 %", "5.0 mm/s", "20 °C"]) assert.deepEqual(words(b8(s)).map(u8), [s], s);
  assert.deepEqual(words("f(a,b);"), ["f", "(", "a", ",", "b", ")", ";"]);
});
test("3D1: a merge never writes a word that stands in none of the three texts, and loses no byte of what it cuts", () => {
  let seed = 11; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, of = (l) => l[rnd(l.length)], num = () => `${of(["", "-", "+"])}${rnd(30)}${of(["", `.${rnd(10)}`, `.${rnd(100)}e-${rnd(9)}`, `,${rnd(9)}`])}${of(["", "mm", " mm", "%", " %", "V"])}`;
  const word = () => of([num, num, num, () => `v${rnd(3)}.${rnd(9)}.${rnd(9)}`, () => `10.0.${rnd(9)}.${rnd(200)}:${of([80, 8080])}`, () => `"${of(["a", "b c", "5.0"])} ${rnd(9)}"`, () => of(["max_s", "maxS", "a.b", "a.c", "größe", "größer", "it's"]), () => of(["(", ")", ",", "=", "+", ";", "[", "]", ":"])])(), text = (n) => Array.from({ length: n }, () => Array.from({ length: 1 + rnd(5) }, word).join(of([" ", " ", "", "  "]))).join("\n") + "\n";
  const other = (t) => t.split(/(\s+)/).map((x) => (rnd(5) ? x : /^\s*$/.test(x) ? x : rnd(4) ? word() : "")).join(""); let clean = 0;
  for (let i = 0; i < 6000; i++) {
    const base = b8(text(1 + rnd(3))), a = b8(other(u8(base))), t = b8(other(u8(base))); assert.equal(words(base).join(""), base);
    const r = merge(base, a, t, { how: "words" }), had = new Set([base, a, t].flatMap(words)); if (r.clash) continue; clean++; for (const x of words(r.text)) assert.ok(had.has(x) || !x.trim(), JSON.stringify([u8(x), base, a, t, r.text].map(u8)));
  } assert.ok(clean > 500, `${clean} merges without a clash`);
});
test("3D1: Undo anyway where he and Claude changed the same number: his stays, and Kural says so", async () => {
  for (const [base, claude, his] of [["MAX_S = 5.0", "MAX_S = 7.0", "MAX_S = 7.5"], ["DEFAULT_S = 0.5", "DEFAULT_S = 0.8", "DEFAULT_S = 1.8"], ["host = 10.0.0.1", "host = 10.0.0.7", "host = 10.2.0.7"], ["need v1.2.3", "need v1.4.3", "need v2.4.3"]]) {
    const w = await start({ api: { "a.js": set(["b", base])(TEN) } }), c = w.chat("Speed"), { item } = await w.end(c, await w.edit(c, { [F]: set([base, claude]) })); w.put(F, claude, his);
    for (const force of [undefined, true]) { const e = await why(w.undo(c, { item, ...(force ? { force } : {}) })); assert.match(e.t, /Line 2 of a\.js stays: you changed it since\./); } assert.equal(w.read(F), set(["b", his])(TEN)); await w.close();
  }
});
test("3D1: his word stays, the other word of the same line goes back", async () => {
  const w = await start({ api: { "a.js": set(["b", "go(5.0, 1.0)"])(TEN) } }), c = w.chat("Speed"), { item } = await w.end(c, await w.edit(c, { [F]: set(["go(5.0, 1.0)", "go(7.0, 1.0)"]) })); w.put(F, "1.0)", "1.5)"); await w.undo(c, { item, force: true }); assert.match(w.read(F), /^go\(5\.0, 1\.5\)$/m); await w.close();
});

test("3C1: Redo brings back what the last Undo took, not a file he had thrown away before; the answer counts the same", async () => {
  const w = await start({ api: { "a.js": TEN, "b.js": TEN } }), c = w.chat("Two files"), { item } = await w.end(c, await w.edit(c, { [F]: set(["b", "B"], ["c", "C"]), [G]: set(["b", "B"]) })), it = () => { const { f, undone, can } = w.item(c, item); return [f, undone, can]; };
  await w.undo(c, { paths: [G] }); assert.deepEqual(it(), [[[F, 2, 2]], false, true]); await w.undo(c, { item }); assert.deepEqual(it(), [[[F, 2, 2]], true, false]);
  await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read(G), TEN); assert.equal(w.read(F), set(["b", "B"], ["c", "C"])(TEN)); assert.deepEqual(it(), [[[F, 2, 2]], false, true]);
  await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read(G), set(["b", "B"])(TEN)); assert.deepEqual(it(), [[[F, 2, 2], [G, 1, 1]], false, true]); await w.close();      // the Undo before that one, when he asks once more
});

test("3D3: a line thrown away with git checkout holds nobody back, and is nobody's any more", async () => {
  const w = await start({ api: { "a.js": TEN } }), [p, q, r] = ["PP", "QQ", "RR"].map((x) => w.chat(x)); await w.edit(p, { [F]: set(["a", "Pits"]) }); git(w.dir("api"), "checkout", "--", "a.js"); await w.edit(q, { [F]: set(["a", "Quads"]) }); await w.edit(r, { [F]: set(["Quads", "Rings"]) });
  assert.deepEqual(await wait(w, p), []); assert.equal(w.S.chats[p].did, 0); assert.deepEqual(await wait(w, r), [[F, "a.js builds on “QQ”. That one goes first."]]); assert.deepEqual(await wait(w, q), [[F, undefined]]); assert.equal((await commit(w, q)).row.state, "committed");
  assert.deepEqual(await wait(w, p), []); assert.deepEqual(await wait(w, r), [[F, undefined]]); assert.equal((await commit(w, r)).row.state, "committed"); await w.close();
});
test("3D3: put back after git checkout, or corrected by him: the lines are the chat's as before", async () => {
  const w = await start({ api: { "a.js": TEN } }), c = w.chat("One"); await w.edit(c, { [F]: set(["a", "Pits"]) }); const mine = w.read(F); git(w.dir("api"), "checkout", "--", "a.js"); assert.deepEqual(await wait(w, c), []); w.write(F, mine); assert.deepEqual(await wait(w, c), [[F, undefined]]); w.put(F, "Pits", "Pits and more"); assert.deepEqual(await wait(w, c), [[F, undefined]]); await w.close();
});

test("3D4: “builds on” names the last chat whose words it wrote over, and that one's branch", async () => {
  const w = await start({ api: { "a.js": TEN } }), [o, a, b, c] = ["Other", "T1", "T2", "T3"].map((x) => w.chat(x)); await w.edit(o, { [F]: set(["h", "Else"]) }); await w.edit(a, { [F]: set(["a", "Loads"]) }); await w.edit(b, { [F]: set(["Loads", "Takes"]) }); await w.edit(c, { [F]: set(["Takes", "Gets"]) });
  const f = (await w.of(c)).files[0]; assert.deepEqual([f.wait, f.waitFor], ["a.js builds on “T1”. That one goes first.", a]); assert.deepEqual(await wait(w, b), [], "all of it is written over: nobody is sent there before it can go anywhere"); assert.equal((await plan(w, c)).left[0].by, a);
  await commit(w, a); assert.deepEqual(await wait(w, b), [[F, undefined]]); assert.equal((await wait(w, c))[0][1], "a.js builds on “T2”. That one goes first."); await commit(w, b); assert.equal((await plan(w, c)).why, "Builds on “T2”. Your branch starts from feature/t2."); await w.close();
});

test("3D5: the lines it builds on are committed on another branch: its own branch starts there, his files and his branch stay as they are", async () => {
  const w = await start({ api: { "a.js": TEN, "b.js": TEN } }), d = w.dir("api"), [z, a, b] = ["Zed", "Alpha", "Beta"].map((x) => w.chat(x)); await w.edit(z, { [G]: set(["d", "Zed"]) }); await w.edit(a, { [F]: set(["a", "Welder"]) }); await w.edit(b, { [F]: set(["Welder", "Robot"]) }); const p = await plan(w, b); assert.equal(p.stop, true); assert.equal(p.left[0].by, a);
  await commit(w, a); const q = await plan(w, b); assert.deepEqual([q.stop, q.files, q.why, q.left], [false, [F], "Builds on “Alpha”. Your branch starts from feature/alpha.", []]); const was = [git(d, "symbolic-ref", "HEAD"), git(d, "rev-parse", "HEAD"), w.read(F), w.read(G)], r = await commit(w, b); assert.equal(r.row.state, "committed");
  assert.deepEqual([git(d, "symbolic-ref", "HEAD"), git(d, "rev-parse", "HEAD"), w.read(F), w.read(G)], was); assert.equal(git(d, "rev-parse", `${r.branch}~1`), git(d, "rev-parse", "feature/alpha")); assert.equal(git(d, "show", `${r.branch}:a.js`) + "\n", set(["a", "Robot"])(TEN)); assert.equal(git(d, "show", `${r.branch}:b.js`) + "\n", TEN);
  await w.H["commit.takeBack"]({ id: b, item: r.item, repo: "api" }); assert.equal((await plan(w, b)).why, q.why); assert.equal((await commit(w, b)).row.state, "committed"); await w.close();
});
test("3D5: his branch has commits already: it moves on when the other one's holds them, otherwise a second branch starts there; a push says what it sends", async () => {
  for (const apart of [false, true]) {
    const w = await start({ api: { "a.js": TEN, "b.js": TEN } }), d = w.dir("api"), bare = path.join(w.top, "server.git"); fs.mkdirSync(bare); git(bare, "init", "-q", "--bare"); git(d, "remote", "add", "origin", bare); git(d, "push", "-q", "-u", "origin", "main"); const [z, b, a] = ["Zed", "Beta", "Alpha"].map((x) => w.chat(x));
    if (apart) await w.edit(z, { [G]: set(["a", "Zed"]) }); await w.edit(b, { [G]: set(["j", "Jot"]) }); await commit(w, b); await w.edit(a, { [F]: set(["a", "Welder"]) }); await w.edit(b, { [F]: set(["Welder", "Robot"]) }); await commit(w, a); const old = git(d, "rev-parse", "feature/beta");
    assert.deepEqual(await wait(w, b), [[F, undefined]]); const p = await plan(w, b); assert.equal(p.why, "Builds on “Alpha”. Your branch starts from feature/alpha, so a push sends its commits too."); const r = await commit(w, b, "push"); assert.deepEqual([r.branch, r.row.state], [apart ? "feature/beta-2" : "feature/beta", "pushed"]);
    assert.equal(git(d, "rev-parse", `${r.branch}~1`), git(d, "rev-parse", "feature/alpha")); assert.equal(git(bare, "rev-parse", r.branch), git(d, "rev-parse", r.branch)); if (apart) assert.equal(git(d, "rev-parse", "feature/beta"), old); else git(d, "merge-base", "--is-ancestor", old, "feature/beta"); await w.close();
  }
});
test("3D5: he stands on the empty branch of the chat: it gets the other one's commits, and git status shows nothing that isn't so", async () => {
  const w = await start({ api: { "a.js": TEN, "b.js": TEN } }), d = w.dir("api"), [b, a] = ["Beta", "Alpha"].map((x) => w.chat(x)); await w.edit(b, { [G]: set(["j", "Jot"]) }); await w.edit(a, { [F]: set(["a", "Welder"]) }); await w.edit(b, { [F]: set(["Welder", "Robot"]) }); assert.equal(git(d, "symbolic-ref", "--short", "HEAD"), "feature/beta"); await commit(w, a);
  const r = await commit(w, b); assert.equal(r.row.state, "committed"); assert.equal(git(d, "status", "--porcelain"), ""); assert.equal(git(d, "rev-parse", "HEAD~1"), git(d, "rev-parse", "feature/alpha"));
  await w.H["commit.takeBack"]({ id: b, item: r.item, repo: "api" }); assert.equal((await plan(w, b)).stop, false); assert.equal((await commit(w, b)).row.state, "committed"); assert.equal(git(d, "status", "--porcelain"), ""); await w.close();
});

test("3C15: Undo of a committed answer asks first, and refuses where that commit isn't", async () => {
  const w = await start({ api: { "a.js": TEN, "b.js": TEN }, web: { "a.js": TEN } }), d = w.dir("api"), c = w.chat("Sent"), { item } = await w.end(c, await w.edit(c, { [F]: set(["b", "K"]), [G]: set(["c", "K"]) })), { branch } = await commit(w, c), say = "Undo takes the lines out of the files again; the commit stays.";
  await w.of(c); assert.deepEqual(Object.keys(w.item(c, item).done), [F, G]); let e = await why(w.undo(c, { item })); assert.deepEqual([e.why, e.t, e.sent], ["ask", `This is committed on ${branch}. ${say}`, true]); assert.equal(w.read(F), set(["b", "K"])(TEN));
  git(d, "switch", "-q", "main"); for (const force of [false, true]) { e = await why(w.undo(c, { item, force })); assert.equal(e.t, `This is committed on ${branch}, and api is on main now. Switch to ${branch} to undo it.`); assert.notEqual(e.why, "ask"); } assert.equal(w.S.chats[c].did, 0);
  git(d, "switch", "-qc", "other", branch); await w.undo(c, { item, force: true }); assert.equal(w.read(F), TEN); await w.H["changes.redo"]({ id: c, item }); assert.equal(w.read(F), set(["b", "K"])(TEN));       // a branch that has the commit too
  const { item: two } = await w.end(c, await w.edit(c, { [F]: set(["h", "H"]), "web/a.js": set(["a", "W"]) })); assert.match((await why(w.undo(c, { item: `${item} ${two}` }))).t, /^2 of 3 files are committed on /); await w.undo(c, { item: two }); assert.equal(w.read("web/a.js"), TEN); await w.close();
});
test("3C15: what another chat changed and committed since is that chat's, not his", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)), { item } = await w.end(a, await w.edit(a, { [F]: set(["b", "A"]) })); await commit(w, a); await w.edit(b, { [F]: set(["A", "B"]) }); await commit(w, b); const br = w.S.chats[a].branch; git(w.dir("api"), "symbolic-ref", "HEAD", `refs/heads/${br}`);
  for (const force of [false, true]) assert.equal((await why(w.undo(a, { item, force }))).t, "Nothing was undone. Line 2 of a.js stays: “Beta” changed it since."); assert.equal(w.read(F), set(["b", "B"])(TEN)); await w.close();
});
test("3D8: what a folder lacks of the chats' work", async () => {
  const w = await start({ api: { "a.js": TEN } }), d = w.dir("api"), old = path.join(w.top, "old"), lacks = (dir) => w.C.lacks(w.pid, "api", dir); git(w.top, "clone", "-q", d, old); const [a, b, c] = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)); await w.edit(a, { [F]: set(["a", "A"]) }); assert.equal(await lacks(old), "", "nothing is committed yet"); await commit(w, a); assert.equal(await lacks(old), "feature/alpha isn’t"); assert.equal(await lacks(d), "");
  await w.edit(b, { [F]: set(["e", "B"]) }); await commit(w, b); await w.edit(c, { [F]: set(["i", "C"]) }); await commit(w, c); assert.equal(await lacks(old), "feature/alpha and 2 more branches aren’t"); git(old, "branch", "feature/alpha"); assert.equal(await lacks(old), "Commits of feature/alpha and 2 more branches aren’t"); git(old, "branch", "-D", "feature/alpha"); assert.equal((await why(w.H["repo.find"]({ id: w.pid, repo: "api", dir: old }))).t, "feature/alpha and 2 more branches aren’t in this folder. Use it anyway?"); await w.H["repo.find"]({ id: w.pid, repo: "api", dir: old, force: true });
  await w.H["project.trust"]({ id: w.pid, yes: true }); assert.equal(w.S.projects[0].repos[0].name, "old"); await w.of(a);
  // and back to the first one: what was committed there still is
  await w.H["repo.find"]({ id: w.pid, repo: "api", dir: d }); await w.H["project.trust"]({ id: w.pid, yes: true }); for (const x of [a, b, c]) assert.deepEqual((await w.of(x)).files, []); await w.close();
});
test("two chats that changed lines of each other: neither is sent to the other, and his own commit frees both", async () => {
  const w = await start({ api: { "a.js": TEN, "b.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)), put = (from, to) => (t) => t.replace(from, to);
  await w.edit(b, { [F]: (t) => t.replace("b\n", "").replace("d", "D") }); await w.edit(a, { [F]: put("c\n", "") }); await w.edit(b, { [F]: put("a\n", "a\nmine too\n"), "api/b.js": put("c", "C") }); await w.edit(a, { [F]: put("mine too", "mine 14 too") });
  const [x, y] = await Promise.all([a, b].map(async (c) => (await w.of(c)).files.find((f) => f.path === F))); assert.deepEqual([x.wait, x.waitFor, y.wait, y.waitFor], ["a.js: this chat and “Beta” changed the same lines, and Kural can’t tell them apart. Commit it in Source Control.", "", "a.js: this chat and “Alpha” changed the same lines, and Kural can’t tell them apart. Commit it in Source Control.", ""]);
  const p = (await w.H["commit.plan"]({ id: b })).repos[0]; assert.deepEqual([p.files, p.stop, p.left.map((l) => l.t)], [["api/b.js"], false, [y.wait]]);
  git(w.dir("api"), "commit", "-qm", "mine", "a.js"); assert.equal((await w.of(a)).files.length, 0); assert.deepEqual((await w.of(b)).files.map((f) => f.path), ["api/b.js"]); await w.close();
});
test("a word that Undo had to leave in the line of another chat goes only into that one's commit", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b, c] = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)); await w.edit(b, { [F]: set(["b", "b B1 x"]) }); await w.edit(c, { [F]: set(["f", "C1"]) }); await w.edit(a, { [F]: (t) => t.replace("B1", "A1") }); await w.undo(b, { paths: [F], force: true });
  await commit(w, c); assert.equal(git(w.dir("api"), "show", `${w.S.chats[c].branch}:a.js`), set(["f", "C1"])(TEN).trimEnd()); await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), set(["b", "b A1 x"])(TEN).trimEnd()); await w.close();
});
test("a line another chat wrote over and committed on its branch doesn't come back as this chat's", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)); await w.edit(a, { [F]: set(["d", "A0\nd"]) }); await w.edit(b, { [F]: set(["h", "B1 x y"]) }); await w.edit(a, { [F]: set(["B1 x y", "B1 x A1"]) }); await w.edit(a, { [F]: set(["A0\nd", "d"]) }); await w.edit(b, { [F]: set(["B1 x A1", "B1 B2 A1"]) });
  assert.equal((await w.of(a)).files.length, 0); await commit(w, b); assert.notEqual(git(w.dir("api"), "branch", "--show-current"), w.S.chats[b].branch); assert.deepEqual((await w.of(a)).files, []); await w.close();
});
test("a chat whose lines two others changed goes first, also when one of them has committed on its own branch", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b, c] = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)); await w.edit(c, { [F]: set(["d", "d\nC1 x\nC2 x"]) }); await w.edit(b, { [F]: set(["C2 x\ne", "e"], ["h", "H"]) }); await w.edit(a, { [F]: set(["C1 x", "C1 A1"]) }); await commit(w, b);
  const f = (await w.of(a)).files[0]; assert.equal(f.waitFor, c); assert.equal((await w.of(c)).files[0].path, F); await commit(w, c); assert.ok(!(await w.of(a)).files[0].wait); await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), set(["d", "d\nC1 A1\nC2 x"])(TEN).trimEnd()); await w.close();
});
test("Undo of lines he threw away with Git just before says that nothing is left", async () => {
  const w = await start({ api: { "a.js": TEN } }), a = w.chat("Alpha"), { item } = await w.end(a, await w.edit(a, { [F]: set(["c", "A1"]) })); git(w.dir("api"), "checkout", "--", "a.js");
  assert.deepEqual(await w.undo(a, { paths: [F] }), { files: [], left: [] }); assert.equal((await why(w.undo(a, { item }))).t, "There is nothing left to undo here."); assert.equal(w.read(F), TEN); await w.close();
});
test("a merge by words never mixes the words of two lines: every number he wrote is still there", () => {
  let x = 4711; const r = (n) => (x = (x * 1103515245 + 12345) & 0x7fffffff) % n, { merge } = require("../merge");
  const l = (t) => T(...t.split("|")), kural = l("line 6|line 7|line 9|line 10|line 11|line 12"), now = l("line 6|his 12|his 11|line 11|his 27"); assert.equal(merge(kural, now, l("line 6|line 7|line 8|line 9|line 10|line 11|line 12"), { how: "words" }).text, now);      // gave "his 8" for "his 11"
  for (let i = 0; i < 4000; i++) {
    let n = 100; const edit = (l, tag) => { const o = [...l]; for (let k = 0; k <= r(3); k++) { const at = r(o.length), how = r(3); how === 0 ? o.splice(at, 0, `${tag} ${++n}`) : how === 1 ? (o[at] = `${tag} ${++n}`) : o.length > 2 && o.splice(at, 1); } return o; }, before = Array.from({ length: 9 }, (_, k) => `line ${k + 1}`), base = edit(before, "alpha"); let his = base; for (let k = 0; k < 5; k++) his = edit(his, "his"); const got = merge(T(...base), T(...his), T(...before), { how: "words" }).text;
    for (const l of his) if (l.startsWith("his ")) assert.ok(new RegExp(`\\b${l.slice(4)}\\b`).test(got), `${l} is gone: ${JSON.stringify([base, his, before, got])}`);
  }
});
test("a file thrown away with Git is nobody's any more, however many chats wrote in each other's lines", async () => {
  const w = await start({ api: { "a.js": TEN } }), l = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)), [a, b, c] = l; w.put(F, "g\n", "mine\n"); await w.edit(a, { [F]: set(["a", "A1 x"], ["d", "A2 x"]) }); await w.edit(b, { [F]: set(["e", "B1"], ["mine", "mine B2"]) }); await w.edit(c, { [F]: (t) => t.replace("A1 x\n", "").replace("A2 x", "A2 C1") });
  const there = w.read(F); git(w.dir("api"), "checkout", "--", "a.js"); for (const x of l) assert.deepEqual((await w.of(x)).files, []); w.write(F, there); assert.equal((await w.of(c)).files.length, 1, "he took it back"); await w.close();
});
test("a line beside a word that Undo had to leave doesn't take that word along", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b, c] = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)); await w.edit(c, { [F]: (t) => t.replace("d\n", "").replace("h\n", "") }); const { item } = await w.end(c, await w.edit(c, { [F]: set(["a", "a C1 x"], ["b", "b C2 x"]) }));
  await w.edit(b, { [F]: (t) => t.replace("a C1", "a B1").replace("b C2", "B2 C2") }); await w.edit(b, { [F]: set(["a B1 x\nB2 C2 x", "B2 C2 x"]) }); await w.undo(c, { item, force: true }); await w.edit(a, { [F]: set(["c", "A1"], ["e", "A2"]) });
  const d = await w.H["changes.diff"]({ id: a, path: F }); assert.ok(!/C1|C2/.test(d.after.split("\n").filter((l) => !d.before.includes(l)).join()), d.after); await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), set(["c", "A1"], ["e", "A2"])(TEN).trimEnd()); await w.close();
});
test("after git checkout a new edit is shown alone: nothing of the one that was thrown away", async () => {
  const w = await start({ api: { "a.js": TEN } }), a = w.chat("Alpha"); w.put(F, "e\n", "mine e\n"); await w.edit(a, { [F]: set(["f", "A1\nf"], ["mine e", "mine e\nA0"], ["j", ""]) }); await w.edit(a, { [F]: set(["A1", "A1 A3"]) }); git(w.dir("api"), "checkout", "--", "a.js"); await w.edit(a, { [F]: set(["b", "A2"]) }); w.put(F, "i\n", "mine\n");
  const [f] = (await w.of(a)).files; assert.deepEqual([f.add, f.rem], [1, 1]); await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), set(["b", "A2"])(TEN).trimEnd()); await w.close();
});
test("a file thrown away with Git and written again before Kural looked: only the new edit counts, for every chat", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b, c] = ["Alpha", "Beta", "Gamma"].map((x) => w.chat(x)); await w.edit(c, { [F]: set(["b", "C1"], ["d", "d C2"]) }); await w.edit(b, { [F]: (t) => t.replace("d C2\n", "") });
  git(w.dir("api"), "checkout", "--", "a.js"); await w.edit(c, { [F]: set(["c", "c\nC3"]) }); assert.equal((await w.of(b)).files.length, 0); const [f] = (await w.of(c)).files; assert.deepEqual([f.add, f.rem], [1, 0]); assert.equal((await w.of(a)).files.length, 0);
  await commit(w, c); assert.equal(git(w.dir("api"), "show", `${w.S.chats[c].branch}:a.js`), set(["c", "c\nC3"])(TEN).trimEnd()); await w.close();
});
test("a line the chat took out and he put back is not shown as taken out", async () => {
  const w = await start({ api: { "a.js": TEN } }), a = w.chat("Alpha"); await w.edit(a, { [F]: (t) => t.replace("b\n", "").replace("h\n", "H1\n") }); w.put(F, "a\n", "a\nb\n"); const [f] = (await w.of(a)).files; assert.deepEqual([f.add, f.rem], [1, 1]);
  await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), set(["h", "H1"])(TEN).trimEnd()); await w.close();
});
test("Undo, git checkout, Redo of another chat: what was thrown away stays thrown away", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)), { item } = await w.end(b, await w.edit(b, { [F]: set(["b", "B1"]) })); await w.edit(a, { [F]: (t) => t.replace("h\n", "") }); await w.undo(b, { item }); git(w.dir("api"), "checkout", "--", "a.js");
  await w.H["changes.redo"]({ id: b, item }); assert.equal(w.read(F), set(["b", "B1"])(TEN)); assert.equal((await w.of(a)).files.length, 0); assert.equal((await w.of(b)).files.length, 1); await w.close();
});
test("thrown away with Git, then he typed, then another chat wrote there: it stays thrown away", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, c] = ["Alpha", "Gamma"].map((x) => w.chat(x)); await w.edit(a, { [F]: set(["a", "a A1"]) }); await w.edit(c, { [F]: (t) => t.replace("a A1\nb\n", "") }); git(w.dir("api"), "checkout", "--", "a.js"); w.put(F, "f\n", "mine\n"); await w.edit(a, { [F]: (t) => t.replace("a\nb\nc\n", "A2\n") });
  assert.equal((await w.of(c)).files.length, 0); const [f] = (await w.of(a)).files; assert.ok(!f.wait, f.wait); await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), TEN.replace("a\nb\nc\n", "A2\n").trimEnd()); await w.close();
});
test("git checkout can't bring back a line of his that was in no commit: what chats did around it is thrown away all the same", async () => {
  const w = await start({ api: { "a.js": TEN } }), [a, b] = ["Alpha", "Beta"].map((x) => w.chat(x)); w.put(F, "f\n", "f\nmine\n"); await w.edit(b, { [F]: (t) => t.replace("mine\n", "").replace("b\n", "b B1\n") }); await w.edit(a, { [F]: (t) => t.replace("b B1\n", "").replace("j\n", "A1\n") });
  git(w.dir("api"), "checkout", "--", "a.js"); w.put(F, "a\n", "a\nhis\n"); await w.edit(a, { [F]: (t) => t.replace("b\n", "") }); assert.equal((await w.of(b)).files.length, 0); const [f] = (await w.of(a)).files; assert.deepEqual([f.add, f.rem], [0, 1]);
  await commit(w, a); assert.equal(git(w.dir("api"), "show", `${w.S.chats[a].branch}:a.js`), TEN.replace("b\n", "").trimEnd()); await w.close();
});
test("he writes his own line in the place of a chat's: that is no throwing away, Undo asks, in Git or not", async () => {
  const w = await start({ api: { "a.js": TEN } }), a = w.chat("Alpha"); w.write("api/new.txt", "one\n"); w.put(F, "c\n", "mine\n"); const { item } = await w.end(a, await w.edit(a, { "api/new.txt": (t) => t.replace("one", "two"), [F]: (t) => t.replace("mine", "A1") })); w.write("api/new.txt", "his\n"); w.put(F, "A1\n", "his\n");
  for (const p of ["api/new.txt", F]) await assert.rejects(() => w.undo(a, { paths: [p] }), (e) => e.why === "ask" || e.why === "stays"); await assert.rejects(() => w.undo(a, { item }), (e) => e.why === "ask" || e.why === "stays"); assert.equal(w.read("api/new.txt"), "his\n"); assert.ok(w.read(F).includes("his\n")); await w.close();
});
