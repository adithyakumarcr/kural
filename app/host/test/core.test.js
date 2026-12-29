const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { createHost } = require("../host"), { ask, pair } = require("../../protocol/link.mjs"), { newChat, apply } = require("../../protocol/chat.mjs");
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "kural-host-"));
/** Tidying up is no part of a test: Windows may hold a folder a moment after everything in it was closed, and app/test.mjs empties the whole temp folder anyway. */
const away = (d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 9 }); } catch (e) { console.log(`still held: ${e.message}`); } };
test("a chat is the same after a restart, also when the last line was cut and the list is old", async () => {
  const data = dir(); let h = await createHost({ data }); const { chats } = h.ctx, c = chats.create({ project: "p" }); chats.add(c, { k: "me", t: "Hi" }); const a = chats.add(c, { k: "ans", t: "", live: true }); for (const w of ["One ", "two"]) chats.ev(c, { k: "text", id: a, add: w }); chats.set(c, { title: "Mine" });
  const was = structuredClone(chats.get(c.id)); await h.close(); const f = path.join(data, "chats", c.id, "events.jsonl"); fs.appendFileSync(f, '{"k":"add","item":{"k":"me"'); fs.rmSync(path.join(data, "chats.json")); fs.rmSync(path.join(data, "chats.json.old"), { force: true });
  h = await createHost({ data }); assert.deepEqual(h.ctx.chats.get(c.id), was); assert.equal(h.ctx.S.chats[c.id].title, "Mine"); h.ctx.chats.add(c.id, { k: "me", t: "Again" }); await h.close();
  h = await createHost({ data }); assert.equal(h.ctx.chats.get(c.id).items.at(-1).t, "Again"); await h.close();
});
test("a page that comes late or misses events has the same chat", async () => {
  const h = await createHost({ data: dir() }), [p, w] = pair(); h.connect(w); let mine; const call = ask(p, { onEvent: (n, a) => { if (n === "chat.event" && mine) { assert.equal(a.n, ++mine.n); apply(mine.chat, a.e); } } }), c = h.ctx.chats.create({ project: "p" }); h.ctx.chats.add(c, { k: "me", t: "before" });
  await new Promise((r) => setTimeout(r, 5)); mine = await call("chat.open", { id: c.id }); h.ctx.chats.add(c, { k: "me", t: "after" }); await new Promise((r) => setTimeout(r, 10)); assert.deepEqual(mine.chat, h.ctx.chats.get(c.id)); assert.equal((await call("chat.open", { id: "c-../../x" })).why, "gone"); await h.close();
});
test("deleted and back; one host per folder", async () => {
  const data = dir(), h = await createHost({ data }), c = h.ctx.chats.create({ title: "x" }); h.ctx.chats.remove(c.id); assert.equal(h.ctx.chats.get(c.id), null); h.ctx.chats.restore(c.id); assert.equal(h.ctx.chats.get(c.id).title, "x");
  const { spawnSync } = require("child_process"), r = spawnSync(process.execPath, ["-e", `require(${JSON.stringify(require.resolve("../host"))}).createHost({data:${JSON.stringify(data)}}).then(()=>process.exit(0),(e)=>{console.log(e.message);process.exit(3)})`], { encoding: "utf8" }); assert.equal(r.status, 3); assert.match(r.stdout, /already runs/); await h.close();
});

test("a chat that is newer than the list (the host was killed) is read from its own file", async () => {
  const data = fs.mkdtempSync(path.join(require("os").tmpdir(), "kural-core-")), make = () => createHost({ data, areas: [], log() {} });
  try {
    let h = await make(); const c = h.ctx.chats.create({ title: "Old" }), list = path.join(data, "chats.json"); await h.close(); const old = fs.readFileSync(list);
    h = await make(); h.ctx.chats.set(c.id, { title: "New", status: "working" }); await h.close();
    fs.writeFileSync(list, old); fs.utimesSync(list, 1, 1); h = await make(); assert.equal(h.ctx.S.chats[c.id].title, "New"); await h.close();
  } finally { fs.rmSync(data, { recursive: true, force: true }); }
});

test("chats newer than the list are only read at a start: written then, they were newer again and every start read and wrote them all", async () => {
  const data = dir(), make = () => createHost({ data, log() {}, options: { claude: { bin: process.execPath, args: ["-e", "0"] } } }), at = (id) => fs.readFileSync(path.join(data, "chats", id, "events.jsonl"), "utf8"); let h = await make(); const ids = [1, 2, 3].map((n) => h.ctx.chats.create({ title: `Chat ${n}` }).id); await h.close();
  const was = ids.map(at); fs.rmSync(path.join(data, "chats.json")); fs.rmSync(path.join(data, "chats.json.old"), { force: true });
  h = await make(); await new Promise((r) => setTimeout(r, 600)); assert.deepEqual(ids.map((id) => h.ctx.S.chats[id].title), ["Chat 1", "Chat 2", "Chat 3"]); await h.close(); assert.deepEqual(ids.map(at), was); away(data);
});

test("a lock left by a power cut holds nobody up, also when somebody else has the number now", { skip: process.platform !== "linux" }, async () => {
  const { lock } = require("../core/files"), f = path.join(dir(), "host.lock"), boot = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
  for (const old of ["1", "1 another-start 5", `1 ${boot} 999999999`, `${process.ppid}`, "", "rubbish"]) { fs.writeFileSync(f, old); const go = lock(f); go(); assert.equal(fs.existsSync(f), false, old); }
  const t = fs.readFileSync(`/proc/${process.ppid}/stat`, "utf8"); fs.writeFileSync(f, `${process.ppid} ${boot} ${t.slice(t.lastIndexOf(")") + 2).split(" ")[19]}`); assert.throws(() => lock(f), /already runs/);
});
test("the same on a Mac and on Windows, where the system is asked when that process began", () => {
  const { lock, began } = require("../core/files"), f = path.join(dir(), "host.lock"), made = Date.parse("2026-12-26T21:09:10Z"), it = process.ppid;
  for (const [platform, say] of [["darwin", (ms) => `${new Date(ms).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) (\S+) GMT$/, "$1 $3 $2 $5 $4")}\n`], ["win32", (ms) => `${new Date(ms).toISOString().replace("Z", "0000Z")}\r\n`]]) {
    const asked = [], at = (ms) => ({ platform, run: (cmd, args) => { asked.push([cmd, ...args].join(" ")); if (ms === null) throw new Error("no answer"); return say(ms); } });
    const go = lock(f, at(0)); assert.deepEqual(asked, [], "a first start asks nobody"); assert.match(fs.readFileSync(f, "utf8"), /^\d+ \d{13}$/); go(); assert.equal(fs.existsSync(f), false);
    assert.equal(began(it, platform, at(made - 1000).run), made - 1000);
    const left = `${it} ${made}`; fs.writeFileSync(f, left); assert.throws(() => lock(f, at(made - 1000)), /already runs/, "it runs"); assert.throws(() => lock(f, at(null)), /already runs/, "nobody can say: never two"); assert.equal(fs.readFileSync(f, "utf8"), left);
    for (const [old, ms] of [[left, made + 60000], [left, made - 864e5], ["999999999 " + made, made], [`${it}`, made], ["", made]]) { fs.writeFileSync(f, old); lock(f, at(ms))(); assert.equal(fs.existsSync(f), false, `${platform} ${old}`); }
    // one that this Kural may not touch: Kural as administrator still holds the folder; a program of the system, about which Windows says nothing, doesn't
    const kill = () => { throw Object.assign(new Error("EPERM"), { code: "EPERM" }); }; fs.writeFileSync(f, left); assert.throws(() => lock(f, { ...at(made - 1000), kill }), /already runs/); lock(f, { ...at(null), kill })(); fs.writeFileSync(f, left); lock(f, { ...at(made + 60000), kill })(); assert.equal(fs.existsSync(f), false);
  }
});
test("a chat with big pictures in the draft stays small on disk and can be opened; one that can't be read is not called gone", async () => {
  const data = dir(); let h = await createHost({ data, areas: [], log() {} }); const c = h.ctx.chats.create({ title: "Big" }), f = path.join(data, "chats", c.id, "events.jsonl"), big = "x".repeat(2.8e6); let most = 0;
  for (let i = 0; i < 40; i++) { h.ctx.chats.set(c.id, { draft: { text: `t${i}`, chips: [{ k: "pic", data: big }] } }); most = Math.max(most, fs.statSync(f).size); } assert.ok(most < 15e6, String(most)); await h.close();
  h = await createHost({ data, areas: [], log() {} }); assert.equal(h.ctx.chats.get(c.id).draft.text, "t39"); await h.close(); if (process.getuid) fs.chmodSync(f, 0); h = await createHost({ data, areas: [], log() {} }); if (process.getuid?.()) assert.throws(() => h.ctx.chats.get(c.id), /could not be read/); assert.equal(h.ctx.S.chats[c.id].title, "Big"); await h.close();
});
test("a full disk: nothing is half written, the text comes later", async () => {
  const data = dir(); let h = await createHost({ data, areas: [], log() {} }); const c = h.ctx.chats.create({ title: "Full" }), a = h.ctx.chats.add(c, { k: "ans", t: "", live: true }), real = fs.writeFileSync;
  fs.writeFileSync = (x, t, ...o) => { if (typeof x === "number") { fs.writeSync(x, String(t).slice(0, 9)); throw Object.assign(new Error("no space left"), { code: "ENOSPC" }); } return real(x, t, ...o); };
  try { h.ctx.chats.ev(c, { k: "text", id: a, add: "One " }); assert.throws(() => h.ctx.chats.add(c, { k: "me", t: "not taken, and he is told" }, true), { why: "disk", message: /^The disk is full/ }); h.ctx.chats.set(c, { sub: "it ends all the same" }); assert.equal(h.ctx.S.faults[0].id, "disk"); await new Promise((r) => setTimeout(r, 300)); assert.throws(() => require("../core/files").write(path.join(data, "x.json"), "0123456789012345"), /no space/); assert.equal(fs.existsSync(path.join(data, "x.json")), false); } finally { fs.writeFileSync = real; }
  h.ctx.chats.add(c, { k: "me", t: "after" }); const was = structuredClone(h.ctx.chats.get(c.id)); assert.deepEqual([was.items.map((i) => i.t), was.sub], [["One ", "after"], "it ends all the same"]); await h.close();
  h = await createHost({ data, areas: [], log() {} }); assert.deepEqual(h.ctx.chats.get(c.id), was); await h.close();
});

test("a draft without chips keeps the pictures that are in the box", async () => {
  const h = await createHost({ data: dir(), areas: [], log() {} }), c = h.ctx.chats.create({ title: "x" }), chips = [{ k: "pic", data: "abc" }]; h.ctx.chats.set(c.id, { draft: { text: "a", chips } }); h.ctx.chats.set(c.id, { draft: { text: "ab" } });
  assert.deepEqual(h.ctx.chats.get(c.id).draft, { text: "ab", chips }); assert.equal(h.ctx.S.chats[c.id].wrote, true); h.ctx.chats.set(c.id, { draft: { text: "ab", chips: [] } }); assert.deepEqual(h.ctx.chats.get(c.id).draft.chips, []); await h.close();
});
test("a host that the frame ended is gone for the lock, also while a dead drive keeps it in the list", { skip: process.platform !== "linux" }, () => {
  const { lock, born, dying } = require("../core/files"), f = path.join(dir(), "host.lock"), it = process.ppid; fs.writeFileSync(f, `${it} ${born(it)}`); assert.throws(() => lock(f), /already runs/); process.env.KURAL_GONE = String(it); try { lock(f)(); } finally { delete process.env.KURAL_GONE; }
  const said = (own, all) => () => `Name:\tx\nSigPnd:\t${own}\nShdPnd:\t${all}\nSigBlk:\t0000000000000100\n`; assert.equal(dying(1, said("0000000000000000", "0000000000000100")), true); assert.equal(dying(1, said("0000000000000000", "0000000000004000")), false); assert.equal(dying(process.pid), false);
});
test("half a line that can't be taken back from a full disk (Windows) spoils only itself", async () => {
  const data = dir(), h = await createHost({ data, areas: [], log() {} }), c = h.ctx.chats.create({ title: "x" }), file = path.join(data, "chats", c.id, "events.jsonl"), write = fs.writeFileSync, cut = fs.ftruncateSync; h.ctx.chats.add(c, { k: "me", t: "one" });
  fs.writeFileSync = (f, t, ...a) => { if (typeof f !== "number" || !/"two"/.test(t)) return write(f, t, ...a); write(f, t.slice(0, 9)); throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC", syscall: "write" }); }; fs.ftruncateSync = () => { throw Object.assign(new Error("EPERM"), { code: "EPERM" }); };
  try { h.ctx.chats.add(c, { k: "me", t: "two" }); } finally { fs.writeFileSync = write; fs.ftruncateSync = cut; } h.ctx.chats.add(c, { k: "me", t: "three" }); await h.close(); const again = await createHost({ data, areas: [], log() {} }); assert.deepEqual(again.ctx.chats.get(c.id).items.map((i) => i.t), ["one", "two", "three"], fs.readFileSync(file, "utf8")); await again.close();
});
test("a file that can't be written for hours says so once in the log, not every three seconds", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); const said = [], err = console.error; let bad = true, done = 0; const save = require("../core/files").later(() => { if (bad) throw new Error("ENOSPC"); done++; }, 10); console.error = (x) => said.push(x);
  try { save(); t.mock.timers.tick(10); for (let i = 0; i < 50; i++) t.mock.timers.tick(3000); assert.equal(said.length, 1); bad = false; t.mock.timers.tick(3000); assert.equal(done, 1); bad = true; save(); t.mock.timers.tick(10); assert.equal(said.length, 2); } finally { console.error = err; }
});
test("the list of chats is not written for what a chat does right now, and a host that was killed loses nothing of it", async (x) => {
  const data = dir(), make = () => createHost({ data, areas: [], log() {} }), list = path.join(data, "chats.json"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), saved = () => JSON.parse(fs.readFileSync(list, "utf8")); let h = await make(), n = 0; const c = h.ctx.chats.create({ title: "At work" }), d = h.ctx.chats.create({ title: "Other" }), rename = fs.renameSync; x.after(() => { fs.renameSync = rename; });
  h.ctx.chats.set(c.id, { status: "run", sub: "Thinking" }); await wait(400); fs.renameSync = (a, b) => { if (b === list) n++; return rename(a, b); }; for (let i = 0; i < 40; i++) h.ctx.chats.set(c.id, { sub: `Reads ${i}` }); await wait(400); assert.equal(n, 0); assert.equal(h.ctx.S.chats[c.id].sub, "Reads 39");
  h.ctx.chats.set(d.id, { title: "Renamed" }); await wait(400); assert.equal(n, 1); assert.equal(saved()[c.id].sub, "Reads 39"); h.ctx.chats.set(c.id, { sub: "Reads 40" }); await wait(20);
  // killed: another host on a copy of the folder as it stands on the disk now
  const copy = dir(); fs.cpSync(data, copy, { recursive: true, preserveTimestamps: true }); fs.rmSync(path.join(copy, "host.lock")); const k = await createHost({ data: copy, areas: [], log() {} }); assert.equal(k.ctx.S.chats[c.id].sub, "Reads 40"); assert.equal(k.ctx.S.chats[d.id].title, "Renamed"); await k.close();
  h.ctx.chats.set(c.id, { status: "idle", sub: "Done" }); await wait(400); assert.equal(n, 2); assert.equal(saved()[c.id].status, "idle"); h.ctx.chats.set(c.id, { status: "run" }); await wait(400); h.ctx.chats.set(c.id, { sub: "last" }); await h.close(); assert.equal(saved()[c.id].sub, "last");
});
test("the list can't be read: its older copy is taken, and what is newer than what stands in it comes from the chats", async () => {
  const data = dir(), make = () => createHost({ data, areas: [], log() {} }), list = path.join(data, "chats.json"); let h = await make(); const c = h.ctx.chats.create({ title: "One" }); await h.close(); await new Promise((r) => setTimeout(r, 30)); h = await make(); h.ctx.chats.set(c.id, { title: "Two" }); const d = h.ctx.chats.create({ title: "New" }); await h.close(); assert.ok(fs.existsSync(`${list}.old`)); fs.writeFileSync(list, '{"half'); h = await make(); assert.equal(h.ctx.S.chats[c.id].title, "Two"); assert.equal(h.ctx.S.chats[d.id].title, "New"); await h.close();
});
test("a deleted chat goes from the disk after 30 days, with the copies only it had; until then it can come back", async () => {
  const data = dir(), make = () => createHost({ data, areas: ["projects", "changes"], log() {} }), at = (id) => path.join(data, "deleted", id); let h = await make(); const l = ["old", "young", "before"].map((title) => h.ctx.chats.create({ title }).id), store = require("../changes/store")(data), hash = l.map((id) => { const s = store.ofText(`text of ${id}\n`); fs.writeFileSync(path.join(data, "chats", id, "changes.jsonl"), JSON.stringify({ k: "r", n: 5, at: 1, turn: "t", tool: "Edit", p: "a/b.txt", b: s, a: s, u: "", hd: "" }) + "\n"); const past = new Date(Date.now() - 5 * 864e5); fs.utimesSync(store.blob(s.h), past, past); return s.h; });
  for (const id of l) h.ctx.chats.remove(id); await h.close(); const mark = (id) => path.join(at(id), "deleted-at"); assert.ok(+fs.readFileSync(mark(l[0]), "utf8") > Date.now() - 6e4); fs.writeFileSync(mark(l[0]), String(Date.now() - 31 * 864e5)); fs.writeFileSync(mark(l[1]), String(Date.now() - 29 * 864e5)); fs.rmSync(mark(l[2])); fs.rmSync(path.join(data, "blobs", "cleaned"), { force: true });
  h = await make(); await h.ctx.areas.changes.rested(); assert.deepEqual(l.map((id) => fs.existsSync(at(id))), [false, true, true]); assert.ok(+fs.readFileSync(mark(l[2]), "utf8") > Date.now() - 6e4, "one from before counts from now"); assert.deepEqual(hash.map((x) => fs.existsSync(store.blob(x))), [false, true, true]);
  h.ctx.chats.restore(l[1]); assert.equal(h.ctx.S.chats[l[1]].title, "young"); assert.ok(!fs.existsSync(path.join(data, "chats", l[1], "deleted-at"))); await h.close();
});
test("both copies of the list of projects are damaged: they are kept, he hears of it, and projects and chats are there again under their ids", async () => {
  const data = dir(), at = fs.mkdtempSync(path.join(os.tmpdir(), "kural-repos-")), logs = [], make = () => createHost({ data, areas: ["projects"], log: (t) => logs.push(t) }), kept = () => fs.readdirSync(data).filter((n) => /\.damaged-\d+$/.test(n)); for (const r of ["top/a", "top/b", "solo", "away"]) fs.mkdirSync(path.join(at, r, ".git"), { recursive: true });
  let h = await make(); assert.deepEqual([h.ctx.S.faults, kept()], [[], []], "the first start says nothing"); const H = () => h.handlers, one = (await H()["project.add"]({ folders: [path.join(at, "top")] })).id, two = (await H()["project.add"]({ folders: [path.join(at, "solo")] })).id, gone = (await H()["project.add"]({ folders: [path.join(at, "away")] })).id;
  await H()["project.trust"]({ id: one, yes: true }); await H()["project.set"]({ id: one, set: { repos: [{ id: "b", access: "context" }], tint: 3 } }); await H()["project.set"]({ id: two, set: { name: "My name" } }); const c = h.ctx.chats.create({ project: two, title: "Old chat", folder: "Ideas" }), d = h.ctx.chats.create({ project: one, title: "Newer", at: Date.now() + 1000 }); const was = structuredClone(h.ctx.S.projects); await h.close(); fs.rmSync(path.join(at, "away"), { recursive: true });
  for (const n of ["state.json", "state.json.old"]) fs.writeFileSync(path.join(data, n), '{"projects":[{"id":"p-'); for (const n of ["chats.json", "chats.json.old"]) fs.writeFileSync(path.join(data, n), "\0\0\0");
  h = await make(); const S = h.ctx.S, of = (id) => S.projects.find((p) => p.id === id), before = (id) => was.find((p) => p.id === id); assert.equal(kept().filter((n) => n.startsWith("state.json")).length, 2); assert.match(S.faults[0].t, /^Damaged on the disk: the list of your projects.*found your projects and chats again/); assert.ok(logs.some((l) => /^damaged: .*state\.json/.test(l)));
  for (const [id, keys] of [[one, ["name", "folder", "tint"]], [two, ["name"]], [gone, ["name"]]]) for (const k of keys) assert.deepEqual(of(id)[k], before(id)[k], k); for (const id of [one, two]) assert.deepEqual(of(id).repos.map((r) => [r.id, r.dir, r.access, r.trust, r.missing]), before(id).repos.map((r) => [r.id, r.dir, r.access, r.trust, r.missing])); assert.equal(of(gone).repos[0].missing, true);
  assert.deepEqual([of(one).closed, of(two).closed, S.place.projectId, S.place.chatId, of(two).folders], [false, true, one, d.id, ["Ideas"]]); assert.equal((await H()["project.add"]({ folders: [path.join(at, "solo")] })).id, two); assert.equal(S.chats[c.id].project, two); assert.equal(S.projects.length, 3);
  await H()["fault.act"]({ id: "damaged" }); assert.deepEqual(S.faults, []); await h.close(); h = await make(); assert.deepEqual([h.ctx.S.projects.length, h.ctx.S.faults], [3, []]); await h.close(); away(at);
});
test("a damaged file is kept, also when the older copy is read; one of his is named, a small one only written down", async () => {
  const data = dir(), files = require("../core/files"), f = path.join(data, "x.json"); files.writeJson(f, { a: 1 }); files.writeJson(f, { a: 2 }); fs.writeFileSync(f, "{"); assert.deepEqual(files.readJson(f), { a: 1 }); files.writeJson(f, { a: 3 }); files.writeJson(f, { a: 4 }); assert.equal(fs.readdirSync(data).filter((n) => /^x\.json\.damaged-/.test(n)).length, 1); assert.deepEqual(files.readJson(f), { a: 4 });
  for (const n of ["trust.json", "apps-running.json"]) fs.writeFileSync(path.join(data, n), "nonsense"); const h = await createHost({ data, areas: ["projects"], log() {} }); assert.equal(h.ctx.S.faults.length, 1); assert.match(h.ctx.S.faults[0].t, /the folders you trust\. Please set this again/); await h.close(); assert.equal(fs.readdirSync(data).filter((n) => /^(trust|apps-running)\.json\.damaged-/.test(n)).length, 2);
});
test("a line in the middle of a chat that can't be read: the file is kept as it is", async () => {
  const data = dir(); let h = await createHost({ data, areas: [] }); const c = h.ctx.chats.create({ title: "x" }); for (const t of ["one", "two", "three"]) h.ctx.chats.add(c, { k: "me", t }); await h.close(); const f = path.join(data, "chats", c.id, "events.jsonl"), l = fs.readFileSync(f, "utf8").split("\n"); l[2] = l[2].slice(0, 20); fs.writeFileSync(f, l.join("\n"));
  h = await createHost({ data, areas: [], log() {} }); assert.deepEqual(h.ctx.chats.get(c.id).items.map((i) => i.t), ["one", "three"]); await h.close(); assert.equal(fs.readFileSync(`${f}.damaged`, "utf8"), l.join("\n"));
});
test("a file that can't be opened only now is not taken for damaged: it stays where it is", () => {
  const files = require("../core/files"), f = path.join(dir(), "x.json"), real = fs.readFileSync; files.writeJson(f, { a: 0 }); files.writeJson(f, { a: 1 }); for (const code of ["EMFILE", "EBUSY", "EPERM", "EACCES"]) { fs.readFileSync = (p, ...a) => { if (p === f) throw Object.assign(new Error(`${code}: no`), { code }); return real(p, ...a); }; try { assert.throws(() => files.readJson(f), (e) => e.code === code && e.message === `${f} can’t be opened (${code}).`); } finally { fs.readFileSync = real; } assert.deepEqual(files.readJson(f), { a: 1 }); }
});
test("the list of projects may not be read just now: the host says so and starts when it may again, with the newest list", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const data = dir(), f = path.join(data, "state.json"), make = () => createHost({ data, areas: [], log() {} }); for (const about of ["old", "new"]) require("../core/files").writeJson(f, { projects: [{ id: "p-1", name: "P", about, repos: [] }] }); fs.chmodSync(f, 0); await assert.rejects(make, /state\.json can’t be opened \(EACCES\)/); fs.chmodSync(f, 0o600);
  const h = await make(); assert.deepEqual([h.ctx.S.projects[0].about, h.ctx.S.faults], ["new", []]); await h.close();
});
test("a project's workspace file may not be read just now: his own settings in it are not written over", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const data = dir(), at = fs.mkdtempSync(path.join(os.tmpdir(), "kural-repos-")), make = () => createHost({ data, areas: ["projects"], log() {} }); fs.mkdirSync(path.join(at, "one", ".git"), { recursive: true }); let h = await make(); const { id } = await h.handlers["project.add"]({ folders: [path.join(at, "one")] }), f = h.ctx.S.projects[0].workspace, w = JSON.parse(fs.readFileSync(f, "utf8")); w.settings["editor.tabSize"] = 3; fs.writeFileSync(f, JSON.stringify(w));
  fs.chmodSync(f, 0); await h.handlers["project.set"]({ id, set: { tint: 2 } }); await h.close(); h = await make(); await h.close(); fs.chmodSync(f, 0o600); h = await make(); await h.close(); const { settings } = JSON.parse(fs.readFileSync(f, "utf8")); assert.equal(settings["editor.tabSize"], 3); assert.equal(settings["kural.scm"], "all"); away(at);
});
test("the small file about thinking may not be read: Claude is asked instead, and no message fails for it", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const f = path.join(dir(), "thinks.json"), thinks = require("../claude/thinks"); fs.writeFileSync(f, "{}"); fs.chmodSync(f, 0); assert.equal(typeof await thinks(f, process.env)(process.execPath), "boolean");
});
test("a closed project of an earlier version: that Kural may only read there survives a damaged list, too", async () => {
  const data = dir(), at = fs.mkdtempSync(path.join(os.tmpdir(), "kural-repos-")), make = () => createHost({ data, areas: ["projects"], log() {} }); fs.mkdirSync(path.join(at, "one", ".git"), { recursive: true }); let h = await make(); const { id } = await h.handlers["project.add"]({ folders: [path.join(at, "one")] }); await h.handlers["project.trust"]({ id, yes: true }); await h.handlers["project.set"]({ id, set: { repos: [{ id: "one", access: "context" }] } }); await h.handlers["project.close"]({ id }); const file = h.ctx.S.projects[0].workspace; await h.close();
  const w = JSON.parse(fs.readFileSync(file, "utf8")); delete w.settings["kural.access"]; fs.writeFileSync(file, JSON.stringify(w)); h = await make(); assert.equal(h.ctx.S.projects[0].closed, true); await h.close(); for (const n of ["state.json", "state.json.old"]) fs.writeFileSync(path.join(data, n), "{"); h = await make(); assert.equal(h.ctx.S.projects[0].repos[0].access, "context"); await h.close(); away(at);
});
test("a chat whose file can't be read at all: he hears which one, once, and the file is kept", async () => {
  const data = dir(), make = () => createHost({ data, areas: ["projects"], log() {} }), at = (c, n = "events.jsonl") => path.join(data, "chats", c.id, n); let h = await make(); const l = ["Zeros", "Noise", "Fine"].map((title) => h.ctx.chats.create({ project: "p", title })); await h.close(); const text = ["\0".repeat(900), "\x01no\nnonsense\n"], later = new Date(Date.now() + 5000);
  for (const i of [0, 1]) { fs.writeFileSync(at(l[i]), text[i]); fs.utimesSync(at(l[i]), later, later); } fs.writeFileSync(at(l[1], "events.jsonl.damaged"), "from another time"); h = await make(); assert.deepEqual(Object.keys(h.ctx.S.chats), [l[2].id]); assert.equal(h.ctx.S.faults.length, 1); assert.match(h.ctx.S.faults[0].t, /^Damaged on the disk: 2 chats \(“(Zeros”, “Noise|Noise”, “Zeros)”\)\. The damaged files are kept\.$/);
  assert.equal(fs.readFileSync(at(l[0], "events.jsonl.damaged"), "utf8"), text[0]); assert.ok(fs.readdirSync(path.dirname(at(l[1]))).some((n) => /damaged-\d+$/.test(n) && fs.readFileSync(at(l[1], n), "utf8") === text[1])); await h.handlers["fault.act"]({ id: "damaged" }); assert.deepEqual(h.ctx.S.faults, []); await h.close();
  // its list is newer: only read when he opens it
  h = await make(); assert.deepEqual(h.ctx.S.faults, []); await h.close(); const past = new Date(Date.now() - 6e4); fs.writeFileSync(at(l[2]), text[0]); fs.utimesSync(at(l[2]), past, past); h = await make(); assert.ok(h.ctx.S.chats[l[2].id]); assert.throws(() => h.handlers["chat.open"]({ id: l[2].id }), { why: "gone" }); assert.deepEqual(h.ctx.S.chats, {}); assert.match(h.ctx.S.faults[0].t, /the chat “Fine”\. The damaged file is kept/); await h.close();
});
test("only the line that says what a chat is can't be read, and the list knows it: the rest of the chat stays, he hears of it once, and the file is kept", async () => {
  const data = dir(), make = () => createHost({ data, areas: ["projects"], log() {} }); let h = await make(); const { id } = h.ctx.chats.create({ project: "p", title: "Half" }), at = path.join(data, "chats", id, "events.jsonl"); h.ctx.chats.add(id, { k: "me", t: "one" }); h.ctx.chats.add(id, { k: "ans", t: "two" }); await h.close();
  if (process.platform === "linux") assert.ok(!fs.readdirSync("/proc/self/fd").some((n) => { try { return fs.readlinkSync(`/proc/self/fd/${n}`) === at; } catch { return false; } }), "a closed Kural holds no chat open: Windows would not let anybody replace it");
  const b = fs.readFileSync(at); b.fill(0, 0, 60); fs.writeFileSync(at, b); for (const s of [5, -60]) { const t = new Date(Date.now() + s * 1000); fs.writeFileSync(at, b); fs.utimesSync(at, t, t); fs.rmSync(`${at}.damaged`, { force: true }); h = await make(); const { chat } = h.handlers["chat.open"]({ id }); assert.deepEqual([chat.title, chat.project, chat.items.map((i) => i.t)], ["Half", "p", ["one", "two"]]); assert.match(h.ctx.S.faults[0].t, /^Damaged on the disk: the chat “Half”\. The damaged file is kept\.$/); assert.deepEqual(fs.readFileSync(`${at}.damaged`), b); await h.close(); }
  fs.rmSync(path.join(data, "chats.json")); fs.rmSync(path.join(data, "chats.json.old"), { force: true }); h = await make(); assert.deepEqual([h.ctx.S.chats[id].title, h.ctx.S.faults], ["Half", []], "it is whole again without the list"); await h.close();
});
test("a small file that can't be opened now counts as not there and stays where it is: it doesn't keep Kural from starting", { skip: process.platform === "win32" || process.getuid?.() === 0 }, () => {
  const files = require("../core/files"), f = path.join(dir(), "usage.json"); files.writeJson(f, { a: 1 }); fs.chmodSync(f, 0); assert.throws(() => files.readJson(f), { code: "EACCES" }); assert.equal(files.readJson(f, true), null); fs.chmodSync(f, 0o600); assert.deepEqual(files.readJson(f, true), { a: 1 });
});

test("a hundred chats that write at once take turns at the disk; what counts is written at once, and nothing is lost", async () => {
  const data = dir(), h = await createHost({ data, areas: [], log() {} }), { chats } = h.ctx, l = Array.from({ length: 100 }, () => { const c = chats.create({ title: "Agent", status: "run", parent: "c-lead" }); return [c.id, chats.add(c, { k: "ans", t: "", live: true })]; }), real = fs.writeFileSync; let n = 0;
  fs.writeFileSync = (f, ...a) => { if (typeof f === "number") n++; return real(f, ...a); };
  try { for (let i = 0; i < 20; i++) { for (const [c, a] of l) { chats.ev(c, { k: "text", id: a, add: `${i} ` }); chats.set(c, { sub: `Writes ${i}` }); chats.ev(c, { k: "set", id: chats.add(c, { k: "ans", t: "A step", live: true }), set: { live: false } }); } await new Promise((r) => setTimeout(r, 50)); } } finally { fs.writeFileSync = real; }
  assert.ok(n < 120, `${n} writes in a second`); const [c] = l[50], file = path.join(data, "chats", c, "events.jsonl"); chats.add(c, { k: "me", t: "Mine" }); assert.match(fs.readFileSync(file, "utf8"), /19 .*Mine/s);
  const was = l.map(([id]) => structuredClone(chats.get(id))); await h.close(); const again = await createHost({ data, areas: [], log() {} }); assert.deepEqual(l.map(([id]) => again.ctx.chats.get(id)), was); await again.close();
});
