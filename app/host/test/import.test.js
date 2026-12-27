// Bringing over Kural 1.x (host/import). The fixtures are made up, in the shapes lib/chat, lib/devices and VS Code write.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { createHost } = require("../host"), old = require("../import/old"), convert = require("../import/convert");

const put = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === "string" ? v : JSON.stringify(v)); };
/** Every file under a folder with its contents and time: 1.x must be exactly the same afterwards. */
const print = (d) => fs.readdirSync(d, { recursive: true }).sort().map((n) => { const f = path.join(d, n), s = fs.statSync(f); return `${n} ${s.mtimeMs} ${s.isFile() ? crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex") : "dir"}`; }).join("\n");

function fixture(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-import-"))); t.after(() => setTimeout(() => fs.rmSync(base, { recursive: true, force: true }), 500));
  const work = path.join(base, "weld"), lost = path.join(base, "gone"), o = path.join(base, "old"), ks = path.join(o, "config/User/globalStorage/kural.kural"), user = path.join(o, "config/User"), ext = path.join(o, "dotkural/extensions");
  put(path.join(work, "src/a.py"), "x = 1\n");
  const chat = (id, extra, card = {}) => { const c = { id, title: `Chat ${id}`, sessionId: `s-${id}`, started: true, model: "claude-sonnet-5", mode: "auto", createdAt: 1000, updatedAt: 2000, workspace: { key: work, name: "weld" }, messages: [
    { role: "user", segments: [{ t: "text", v: "Look at " }, { t: "pill", ctx: { kind: "selection", path: "src/a.py", startLine: 1, endLine: 1, code: "x = 1" } }], contexts: [], sentText: "Look" },
    { role: "assistant", ms: 41000, t0: 1500, blocks: [{ k: "think", text: "hm", ms: 3000 }, { k: "tool", name: "Read", detail: "src/a.py" }, { k: "tool", name: "Bash", detail: "npm test" }, { k: "perm", tool: "Bash" }, { k: "new-kind" }, null, { k: "question", questions: [{ question: "Which?", options: [{ label: "A" }] }], answers: { "Which?": "A" }, state: "answered" }, { k: "text", text: "Done." }], changes: [{ file: path.join(work, "src/a.py"), rel: "src/a.py" }] },
  ], ...extra }; put(path.join(ks, "chats", `${id}.json`), c); put(path.join(ks, "chats", `${id}.meta.json`), { id, title: c.title, workspace: c.workspace, ...card }); return c; };
  chat("one", {}, { pinned: true }); chat("two", { model: "codex:default" }); chat("three", { workspace: { key: lost, name: "gone" } }); chat("four", { workspace: { key: "", name: "No folder" } }); chat("dead", {}); put(path.join(ks, "chats/dead.deleted"), ""); put(path.join(ks, "chats/broken.json"), "{nope");
  put(path.join(user, "settings.json"), '{\n  // mine\n  "editor.fontSize": 17, "editor.fontFamily": "\\"Fira Code\\", monospace", "editor.tabSize": 2, "kural.chat.mode": "auto", "workbench.colorTheme": "Kural Dark", "security.workspace.trust.enabled": false,\n  "kural.chat.shortcuts": [{"name":"x","text":"y"}], "a": "//not a comment",\n}');
  put(path.join(user, "keybindings.json"), '// keys\n[{"key":"ctrl+1","command":"one"},{"key":"ctrl+l","command":"kural.chat.open"},]');
  put(path.join(user, "snippets/python.json"), "{}");
  put(path.join(ext, "pub.tool-1.2.0/package.json"), {}); put(path.join(ext, "pub.old-1.0.0/package.json"), {}); put(path.join(ext, "pub.off-1.0.0/package.json"), {});
  const entry = (id, v) => ({ identifier: { id }, version: v, relativeLocation: `${id}-${v}`, location: { $mid: 1, path: path.join(ext, `${id}-${v}`), scheme: "file" } });
  put(path.join(ext, "extensions.json"), [entry("pub.tool", "1.2.0"), entry("pub.old", "1.0.0"), entry("pub.off", "1.0.0")]);
  fs.mkdirSync(path.join(user, "globalStorage"), { recursive: true }); const { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(path.join(user, "globalStorage/state.vscdb"));
  db.exec("CREATE TABLE ItemTable (key TEXT UNIQUE, value BLOB)"); db.prepare("INSERT INTO ItemTable VALUES (?, ?)").run("extensionsIdentifiers/disabled", JSON.stringify([{ id: "Pub.Off" }, { id: "github.copilot-chat" }])); db.prepare("INSERT INTO ItemTable VALUES (?, ?)").run("kural.kural", JSON.stringify({ "kural.whatsNew.seen": "1.3.0", "kural.devices.v1": [{ id: "d1", name: "pi", host: "10.0.0.9", port: 22, user: "pi", auth: "key" }] })); db.close();
  // 2.0's side
  const data = path.join(base, "new/Kural 2/kural"), userDir = path.join(base, "new/Kural 2/User"), extDir = path.join(base, "new/extensions");
  put(path.join(userDir, "settings.json"), { "editor.fontSize": 13 }); put(path.join(userDir, "keybindings.json"), [{ key: "ctrl+2", command: "two" }]); put(path.join(extDir, "extensions.json"), [entry("pub.old", "2.0.0")]);
  const brought = [];
  const host = async () => { const h = await createHost({ data, areas: ["projects", "import"], options: { import: { env: { KURAL_TEST_OLD: o }, extensions: extDir } } }); h.ctx.areas.devices = { bring: (l) => brought.push(...l) }; t.after(() => h.close().catch(() => {})); return h; };
  return { base, o, work, lost, ks, data, userDir, extDir, host, brought, chat };
}
const run = async (h, what = ["chats", "settings", "extensions", "devices"]) => { h.handlers["import.run"]({ what }); await h.ctx.areas.import.idle(); return h.ctx.S.import; };

test("everything comes along once, and 1.x stays as it was", async (t) => {
  const f = fixture(t), h = await f.host(), before = print(f.o);
  const seen = await h.handlers["import.look"]();
  assert.equal(seen.have, true); assert.equal(seen.version, "1.3.0"); assert.equal(seen.chats, 5); assert.deepEqual(seen.devices, ["pi"]); assert.equal(seen.extensions.length, 2); assert.equal(seen.keys, 2); assert.equal(seen.done, 0);
  const open = []; h.ctx.on("state", (k) => { if (k === "projects") open.push(...h.ctx.S.projects.filter((p) => !p.closed)); });
  const r = await run(h);
  assert.equal(r.state, "done"); assert.deepEqual(open, [], "a project that comes over is never open, not even for a moment"); assert.deepEqual(r.done, { chats: 4, settings: 6, extensions: 1, devices: 1 }, JSON.stringify(r));
  assert.ok(r.left.some((s) => /broken/.test(s)), r.left.join("\n"));
  assert.equal(print(f.o), before, "1.x was touched");

  const chats = h.ctx.chats.all(), by = (n) => h.ctx.chats.get(chats.find((c) => c.title === `Chat ${n}`).id), one = by("one");
  assert.equal(one.from, "1.x"); assert.equal(one.pinned, true); assert.equal(one.model, "sonnet"); assert.equal(one.mode, "agent", "nothing starts in Auto"); assert.equal(one.seen, true);
  assert.deepEqual(one.claude, { id: "s-one", ok: true, cwd: f.work, turn: 0, told: { mode: "agent" } });
  assert.deepEqual(one.items.map((i) => i.k), ["me", "step", "ask", "ans"]);
  assert.equal(one.items[0].t, "Look at"); assert.equal(one.items[0].chips[0].path, "weld/src/a.py"); assert.equal(one.items[0].spent, 41000);
  assert.match(one.items[1].t, /^Read 1 file, ran 1 command, thought for 3 s$/); assert.deepEqual(one.items[1].f, ["weld/src/a.py"]); assert.equal(one.items[2].done, "A"); assert.deepEqual(one.items[1].w, ["weld/src/a.py"], "the change stands in the step");
  assert.ok(!one.items.some((i) => i.k === "files"), "no Undo for old changes");
  const two = by("two"); assert.equal(two.claude.id, undefined); assert.equal(two.model, ""); assert.equal(two.items.at(-1).k, "line");

  const projects = h.ctx.S.projects; assert.equal(projects.length, 3); assert.ok(projects.every((p) => p.closed));
  const p = (c) => projects.find((x) => x.id === c.project);
  assert.equal(p(one).repos[0].dir, f.work); assert.equal(p(by("three")).repos[0].missing, true); assert.equal(p(by("three")).repos[0].dir, f.lost); assert.equal(p(by("four")).name, "Chats without a folder");

  const s = JSON.parse(fs.readFileSync(path.join(f.userDir, "settings.json"))); assert.deepEqual(s, { "editor.tabSize": 2, a: "//not a comment", "editor.fontSize": 13 }); assert.equal(h.ctx.S.look.size, 17); assert.equal(h.ctx.S.look.code, "Fira Code");      // Kural's own, bridge/look.js writes them into the editor
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.userDir, "settings.json.before-import")))["editor.fontSize"], 13);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.userDir, "keybindings.json"))).map((k) => k.command), ["one", "two"]);
  const x = JSON.parse(fs.readFileSync(path.join(f.extDir, "extensions.json")));
  assert.deepEqual(x.map((e) => `${e.identifier.id} ${e.version}`), ["pub.old 2.0.0", "pub.tool 1.2.0"]); assert.equal(x[1].location.path, path.join(f.extDir, "pub.tool-1.2.0")); assert.ok(fs.existsSync(path.join(x[1].location.path, "package.json")));
  assert.deepEqual(f.brought, [{ id: "d1", name: "pi", host: "10.0.0.9", port: 22, user: "pi", moves: true, state: "setup", t: "", at: 0 }]);
  assert.ok(r.left.includes("Not brought over, because it was switched off in 1.3: pub.off."), r.left.join("\n"));
  assert.ok(r.left.some((s) => /open it again/.test(s)) && r.left.some((s) => /shortcut of yours/.test(s)));
});

test("a second time brings only what is new or went on, never a double, and leaves what he went on with in 2.0", async (t) => {
  const f = fixture(t), h = await f.host(); await run(h, ["chats"]); const n = h.ctx.chats.all().length;
  assert.equal((await run(h, ["chats"])).done.chats, 0); assert.equal(h.ctx.chats.all().length, n);
  const id = (name) => h.ctx.chats.all().find((c) => c.title === `Chat ${name}`).id;
  const more = [{ role: "user", segments: [{ t: "text", v: "more" }] }];
  for (const name of ["one", "two"]) { const file = path.join(f.ks, "chats", `${name}.json`), c = JSON.parse(fs.readFileSync(file)); put(file, { ...c, updatedAt: 3000, messages: [...c.messages, ...more] }); }
  h.ctx.chats.add(id("two"), { k: "me", t: "said in 2.0" }); f.chat("five", {});
  const r = await run(h, ["chats"]); assert.equal(r.done.chats, 2); assert.equal(h.ctx.chats.all().length, n + 1);
  assert.equal(h.ctx.chats.get(id("one")).items.at(-1).t, "more"); assert.equal(h.ctx.chats.get(id("two")).items.at(-1).t, "said in 2.0");
  assert.ok(r.left.includes("1 chat was continued in 1.3 and in Kural 2: Chat two. The one of Kural 2 stayed as it is."), r.left.join("\n"));
});

test("where 1.x is, JSONC, and model names", () => {
  assert.equal(old.where({}, "linux", "/h").config, "/h/.config/Kural"); assert.equal(old.where({}, "darwin", "/h").config, "/h/Library/Application Support/Kural"); assert.equal(old.where({ APPDATA: "/a" }, "win32", "/h").config, path.join("/a", "Kural"));
  assert.deepEqual(old.jsonc('{"a":"/*x*/,}", /* y */ "b":[1,2,],}'), { a: "/*x*/,}", b: [1, 2] });
  assert.equal(convert.model("opus"), "opus"); assert.equal(convert.model("ollama:qwen"), ""); assert.equal(convert.isClaude({ model: "agy:default" }), false);
});

test("going on: a Claude chat opens its session again; another AI's chat hands the talk over", async (t) => {
  const f = fixture(t), fake = path.join(f.base, "fake"), FAKE = path.join(__dirname, "../claude/test/fake-claude.js"), log = () => { try { return fs.readFileSync(path.join(fake, "log.jsonl"), "utf8"); } catch { return ""; } };
  fs.chmodSync(FAKE, 0o755);
  const h = await createHost({ data: f.data, areas: ["projects", "claude", "changes", "import"], options: { import: { env: { KURAL_TEST_OLD: f.o }, extensions: f.extDir }, claude: { bin: FAKE, env: { FAKE_DIR: fake }, title: false, reach: async () => true } } }); t.after(() => h.close().catch(() => {}));
  await run(h, ["chats"]);
  const until = async (re) => { for (let i = 0; i < 600 && !re.test(log()); i++) await new Promise((r) => setTimeout(r, 10)); assert.match(log(), re); };
  const id = (name) => h.ctx.chats.all().find((c) => c.title === `Chat ${name}`).id;
  h.handlers["chat.send"]({ id: id("one"), text: "say hello" }); await until(/"--resume","s-one"/);
  h.handlers["chat.send"]({ id: id("two"), text: "say hello" }); await until(/<kural_conversation>[^\n]*USER: Look at/);
});

test("settings of the window stay in 1.3, and he reads how many", async (t) => {
  const f = fixture(t), set = old.jsonc(fs.readFileSync(path.join(f.o, "config/User/settings.json"), "utf8"));
  put(path.join(f.o, "config/User/settings.json"), { ...set, "window.titleBarStyle": "custom", "window.commandCenter": true, "chat.disableAIFeatures": false, "workbench.activityBar.location": "top", "workbench.statusBar.visible": false, "window.zoomLevel": 2, "workbench.preferredDarkColorTheme": "Monokai" });
  const h = await f.host(), r = await run(h, ["settings"]), now = JSON.parse(fs.readFileSync(path.join(f.userDir, "settings.json")));
  assert.deepEqual(Object.keys(now).sort(), ["a", "editor.fontSize", "editor.tabSize"]); assert.ok(r.left.includes("7 settings of the window stayed in 1.3: Kural 2 has a window of its own."), r.left.join("\n"));
  const patch = fs.readFileSync(path.join(__dirname, "../../../patches/kural/0110-defaults.patch"), "utf8"), ours = [...patch.matchAll(/^\+\t\t'([^']+)':/gm)].map((m) => m[1]);
  assert.deepEqual(old.lookOf({ "editor.fontSize": 22.5, "editor.fontFamily": "monospace" }), { size: 18 }); assert.deepEqual(old.lookOf({ "editor.fontFamily": '"Iosevka Term"' }), { code: "Iosevka Term" }); assert.deepEqual(old.lookOf({}), {});
  h.handlers["look.set"]({ set: { size: 12 } }); await run(h, ["settings"]); assert.equal(h.ctx.S.look.size, 12, "his of Kural 2 stays");
  assert.ok(ours.length > 20); for (const k of ours) assert.equal(old.takes(k, "x"), false, `${k} holds Kural 2's window together`);
});

test("a run that was cut off makes no doubles, and a chat it was renewing is whole", async (t) => {
  const f = fixture(t), h = await f.host(); await run(h, ["chats"]); const n = h.ctx.chats.all().length, memo = path.join(f.data, "import.json");
  const gone = () => { fs.rmSync(memo, { force: true }); fs.rmSync(`${memo}.old`, { force: true }); };
  gone(); assert.equal((await run(h, ["chats"])).done.chats, 0); assert.equal(h.ctx.chats.all().length, n, "the chats know where they came from");
  // he went on in 1.x, it came along, and Kural died before it was written down
  const was = fs.readFileSync(memo), file = path.join(f.ks, "chats/one.json"), c = JSON.parse(fs.readFileSync(file)); put(file, { ...c, updatedAt: 3000, messages: [...c.messages, { role: "user", segments: [{ t: "text", v: "more" }] }] });
  const one = h.ctx.chats.all().find((x) => x.title === "Chat one").id, seen = []; h.ctx.on("chat:event", (id, e) => seen.push(e.k)); await run(h, ["chats"]);
  assert.deepEqual(seen, ["chat"], "in one event: never half a chat"); assert.equal(h.ctx.chats.get(one).items.at(-1).t, "more");
  fs.writeFileSync(memo, was); fs.rmSync(`${memo}.old`, { force: true }); const r = await run(h, ["chats"]); assert.equal(r.done.chats, 0); assert.ok(!r.left.some((s) => /continued in 1.3 and/.test(s)), r.left.join("\n"));
});

test("closing Kural stops the run at once; the rest comes the next time", async (t) => {
  const f = fixture(t); for (let i = 0; i < 40; i++) f.chat(`n${i}`, {}); const h = await f.host();
  h.handlers["import.run"]({ what: ["chats", "extensions"] }); while (!h.ctx.chats.all().length) await new Promise((r) => setImmediate(r)); await h.close();
  const some = fs.readdirSync(path.join(f.data, "chats")).length; assert.ok(some > 0 && some < 44, `${some}`); fs.mkdirSync(path.join(f.extDir, "x.importing/deep"), { recursive: true });
  const g = await f.host(); assert.ok(!fs.existsSync(path.join(f.extDir, "x.importing")), "half a folder is cleared away"); assert.ok((await g.handlers["import.look"]()).fresh.chats > 0);
  await run(g); assert.equal(g.ctx.chats.all().length, 44); assert.equal(new Set(g.ctx.chats.all().map((c) => c.title)).size, 44);
});

test("it is offered again while something didn't come along", async (t) => {
  const f = fixture(t), h = await f.host(), fresh = async () => (await h.handlers["import.look"]()).fresh;
  assert.deepEqual(await fresh(), { chats: 5, settings: 6, extensions: 1, devices: 1 }); await run(h, ["chats"]);
  assert.deepEqual(await fresh(), { chats: 0, settings: 6, extensions: 1, devices: 1 }, "what he switched off is still there; a broken chat is not offered for ever"); await run(h, ["settings", "extensions", "devices"]);
  assert.deepEqual(await fresh(), { chats: 0, settings: 0, extensions: 0, devices: 0 }); f.chat("six", {}); assert.equal((await fresh()).chats, 1, "he went back to 1.3 for a while");
  // a full disk: said so, nothing half left, and there is a second try
  const cp = fs.promises.cp; t.after(() => { fs.promises.cp = cp; }); fs.promises.cp = async (a, b) => { fs.mkdirSync(b); throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" }); };
  const x = path.join(f.extDir, "extensions.json"), list = fs.readFileSync(x, "utf8"); fs.writeFileSync(x, "[]"); fs.rmSync(path.join(f.data, "import.json")); fs.rmSync(path.join(f.data, "import.json.old"), { force: true }); for (const n of fs.readdirSync(f.extDir)) if (n !== "extensions.json") fs.rmSync(path.join(f.extDir, n), { recursive: true });
  const r = await run(h, ["extensions"]); assert.ok(r.left.some((s) => /pub.tool \(the disk is full\)/.test(s)), r.left.join("\n")); assert.deepEqual(fs.readdirSync(f.extDir).filter((n) => /importing/.test(n)), []); assert.equal((await fresh()).extensions, 2);
  fs.writeFileSync(x, list);
});

test("rules and profiles of 1.3 are named, not lost without a word", async (t) => {
  const f = fixture(t), { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(path.join(f.o, "config/User/globalStorage/state.vscdb"));
  db.prepare("UPDATE ItemTable SET value = ? WHERE key = 'kural.kural'").run(JSON.stringify({ "kural.profiles.v1": { active: "default", list: [{ id: "default", name: "Personal" }, { id: "work-1", name: "Work" }] } })); db.close();
  put(path.join(f.work, ".kural/rules/poses.md"), "Never change poses.yaml"); put(path.join(f.work, ".cursor/rules/deep/style.mdc"), "x"); put(path.join(f.work, ".cursor/rules/notes.txt"), "x");
  f.chat("shared", { profile: "work-1" }); put(path.join(f.ks, "profiles/work-1/chats/own.json"), { id: "own", title: "Chat own", model: "claude-sonnet-5", started: true, sessionId: "s", messages: [{ role: "user", segments: [{ t: "text", v: "hi" }] }], workspace: { key: f.work, name: "weld" } });
  const h = await f.host(), r = await run(h, ["chats"]);
  assert.ok(r.left.some((s) => /rules in \.kural\/rules and \.cursor\/rules.*CLAUDE\.md.*weld \(2 rules\)/.test(s)), r.left.join("\n")); assert.ok(r.left.some((s) => /one Claude account\. 2 chats of the profile Work go on/.test(s)), r.left.join("\n"));
  const own = h.ctx.chats.get(h.ctx.chats.all().find((c) => c.title === "Chat own").id); assert.equal(own.claude.id, undefined); assert.match(own.items.at(-1).t, /profile Work.*signed in with now/);
});

test("the folder of a brought-over chat is gone: he shows where it is now, also when it is a Git repository", async (t) => {
  const f = fixture(t), h = await f.host(); await run(h, ["chats"]); const p = () => h.ctx.S.projects.find((x) => x.repos[0].dir === f.lost || x.repos[0].dir.endsWith("moved")), to = path.join(f.base, "moved"); fs.mkdirSync(to); require("child_process").execFileSync("git", ["init", "-q", to]);
  await h.handlers["project.set"]({ id: p().id, set: { closed: false } }); assert.equal(p().repos[0].missing, true); await h.handlers["repo.find"]({ id: p().id, repo: p().repos[0].id, dir: to }); assert.equal(p().repos[0].dir, to); assert.equal(p().repos[0].missing, false); 
});

test("the same for a chat that an earlier alpha brought over", async (t) => {
  const f = fixture(t); let h = await f.host(); await run(h, ["chats"]); const to = path.join(f.base, "moved"); fs.mkdirSync(to); require("child_process").execFileSync("git", ["init", "-q", to]); await h.close(); const file = path.join(f.data, "state.json"), s = fs.readFileSync(file, "utf8").replace(/"unknown":\s*true,?/g, ""); fs.writeFileSync(file, s);
  h = await f.host(); const p = h.ctx.S.projects.find((x) => x.repos[0].dir === f.lost); await h.handlers["project.set"]({ id: p.id, set: { closed: false } }); await h.handlers["repo.find"]({ id: p.id, repo: p.repos[0].id, dir: to }); assert.equal(h.ctx.S.projects.find((x) => x.id === p.id).repos[0].dir, to);
});

test("many new chats reach the page together, with everything it needs, and before the run is over", async (t) => {
  const f = fixture(t); for (let i = 0; i < 300; i++) f.chat(`n${i}`, {}); const h = await f.host(), got = []; h.connect({ send: (m) => m.ev && got.push(m), on() {} });
  await run(h, ["chats"]); const one = got.filter((m) => m.ev === "chat.meta"), many = got.filter((m) => m.ev === "chat.metas"), l = many.flatMap((m) => m.args.list);
  assert.equal(one.length, 0, "a message for each chat keeps the window busy for minutes"); assert.equal(l.length, 304); assert.ok(many.length < 60, `${many.length}`); assert.deepEqual(l.find((c) => c.title === "Chat n7"), h.ctx.S.chats[l.find((c) => c.title === "Chat n7").id]);
  assert.ok(got.indexOf(many.at(-1)) < got.findIndex((m) => m.ev === "state" && m.args.set.import?.state === "done")); const id = h.ctx.chats.create({ title: "New" }).id; assert.equal(got.at(-1).ev, "chat.meta"); assert.equal(got.at(-1).args.id, id, "an ordinary new chat is told at once");
  // he went on with them in 1.x: the second time they are told together too
  for (let i = 0; i < 300; i++) f.chat(`n${i}`, { updatedAt: 3000, title: `More ${i}` }); got.length = 0; await run(h, ["chats"]); assert.ok(!got.some((m) => m.ev === "chat.meta")); assert.equal(got.filter((m) => m.ev === "chat.metas").flatMap((m) => m.args.list).filter((c) => /^More/.test(c.title)).length, 300);
});

test("what is there but can't be read is said, not shown as nothing", async (t) => {
  const f = fixture(t), user = path.join(f.o, "config/User"), h = await f.host(), look = () => h.handlers["import.look"]();
  assert.deepEqual((await look()).unread, { settings: false, keys: false, extensions: false, database: false, chats: false });
  for (const n of ["settings.json", "keybindings.json", "globalStorage/state.vscdb"]) put(path.join(user, n), "{nope"); put(path.join(f.o, "dotkural/extensions/extensions.json"), "{nope");
  assert.deepEqual((await look()).unread, { settings: true, keys: true, extensions: true, database: true, chats: false });
  for (const n of ["settings.json", "keybindings.json", "globalStorage/state.vscdb"]) fs.rmSync(path.join(user, n)); fs.rmSync(path.join(f.o, "dotkural/extensions/extensions.json")); assert.ok(!Object.values((await look()).unread).some(Boolean), "not there is no damage");
});

test("the folder of the chats can't be read: said, not \"0 chats\"", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  const f = fixture(t), h = await f.host(), dir = path.join(f.ks, "chats"); fs.chmodSync(dir, 0); t.after(() => fs.chmodSync(dir, 0o700)); const l = await h.handlers["import.look"](); assert.equal(l.chats, 0); assert.equal(l.unread.chats, true); assert.equal(l.have, true);
});

test("a chat file he may not read: plain words, counted, not called new; it comes when he may", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  const f = fixture(t), h = await f.host(), file = path.join(f.ks, "chats/one.json"), look = () => h.handlers["import.look"](); fs.chmodSync(file, 0); const r = await run(h, ["chats"]);
  assert.ok(r.left.some((s) => /^2 chats couldn't be brought over: .*Chat one: Kural may not read this file/.test(s)), r.left.join("\n")); assert.ok(!r.left.some((s) => /EACCES/.test(s)));
  let l = await look(); assert.equal(l.lost, 2); assert.equal(l.fresh.chats, 0);
  fs.chmodSync(file, 0o600); l = await look(); assert.equal(l.fresh.chats, 1, "without this the page to bring it over is gone from Settings"); assert.equal(l.lost, 1); assert.equal((await run(h, ["chats"])).done.chats, 1); l = await look(); assert.equal(l.lost, 1); assert.equal(l.fresh.chats, 0);
});

test("a chat of ChatGPT stays there when Kural 2 has it; what goes on with Claude is counted", async (t) => {
  const f = fixture(t); f.chat("own", { model: "ollama:qwen3" }); f.chat("exact", { model: "codex:gpt-b" }); const model = (h, n) => h.ctx.chats.all().find((c) => c.title === `Chat ${n}`).model;
  let h = await f.host(), r = await run(h, ["chats", "devices"]); assert.equal(model(h, "two"), ""); assert.ok(r.left.includes("3 chats were on ChatGPT and a model on this computer in 1.3 and go on with Claude. For ChatGPT, add it under Settings, AI, and choose it in the chat."), r.left.join("\n"));
  assert.ok(r.left.some((s) => /^1 computer wants its password once more, under Computers\./.test(s)), r.left.join("\n")); await h.close();
  const g = fixture(t); g.chat("own", { model: "ollama:qwen3" }); g.chat("exact", { model: "codex:gpt-b" }); h = await g.host(); h.ctx.S.ais = { codex: { state: "look" } }; h.ctx.areas.ai = { look: async () => { h.ctx.S.ais = { codex: { state: "ok", models: [{ id: "codex:gpt-a" }, { id: "codex:gpt-b" }] } }; } };
  r = await run(h, ["chats"]); assert.equal(model(h, "two"), "codex:gpt-a", "the usual one"); assert.equal(model(h, "exact"), "codex:gpt-b"); assert.equal(model(h, "one"), "sonnet"); assert.ok(r.left.includes("1 chat was on a model on this computer in 1.3 and goes on with Claude."), r.left.join("\n"));
});
test("a chat whose folder is gone keeps its project when both copies of the list are damaged later", async (t) => {
  const f = fixture(t), of = (h) => { const c = h.ctx.chats.all().find((c) => c.title === "Chat three"); return h.ctx.S.projects.find((p) => p.id === c.project); }; let h = await f.host(); await run(h); const id = of(h).id; await h.close(); h = await f.host(); await h.close(); for (const n of ["state.json", "state.json.old"]) fs.writeFileSync(path.join(f.data, n), "\0\0");
  h = await f.host(); assert.deepEqual([of(h)?.id, of(h)?.name, of(h)?.repos.map((r) => [r.dir, r.missing])], [id, "gone", [[f.lost, true]]]); await h.close();
});
