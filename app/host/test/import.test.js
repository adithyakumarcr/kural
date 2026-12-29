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
  const host = async () => { const h = await createHost({ data, areas: ["projects", "import", "shortcuts"], options: { import: { env: { KURAL_TEST_OLD: o }, extensions: extDir } } }); h.ctx.areas.devices = { bring: (l) => brought.push(...l) }; t.after(() => h.close().catch(() => {})); return h; };
  return { base, o, work, lost, ks, data, userDir, extDir, host, brought, chat };
}
/** He read what the last run brought, then brings over again. */
const run = async (h, what = ["chats", "settings", "extensions", "devices"]) => { await h.handlers["import.do"]({ what: "done" }); h.handlers["import.run"]({ what }); await h.ctx.areas.import.idle(); return h.ctx.S.import; };

test("everything comes along once, and 1.x stays as it was", async (t) => {
  const f = fixture(t), h = await f.host(), before = print(f.o);
  const seen = await h.handlers["import.look"]();
  assert.equal(seen.have, true); assert.equal(seen.version, "1.3.0"); assert.equal(seen.chats, 5); assert.deepEqual(seen.devices, ["pi"]); assert.equal(seen.extensions.length, 2); assert.equal(seen.keys, 2); assert.equal(seen.done, 0);
  const open = []; h.ctx.on("state", (k) => { if (k === "projects") open.push(...h.ctx.S.projects.filter((p) => !p.closed)); });
  const r = await run(h);
  assert.equal(r.state, "done"); assert.deepEqual(open, [], "a project that comes over is never open, not even for a moment"); assert.deepEqual(r.done, { chats: 4, settings: 6, texts: 1, extensions: 1, devices: 1, roles: 0 }, JSON.stringify(r)); assert.deepEqual(h.ctx.S.shortcuts.list, [{ name: "x", text: "y" }]);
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
  h.ctx.chats.remove(id("five")); f.chat("five", { updatedAt: 9000 }); assert.equal((await h.handlers["import.look"]()).fresh.chats, 0, "deleted here, it isn't called new because 1.3 went on with it");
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
  assert.deepEqual(await fresh(), { chats: 5, settings: 7, extensions: 1, devices: 1, roles: 0 }); await run(h, ["chats"]);
  assert.deepEqual(await fresh(), { chats: 0, settings: 7, extensions: 1, devices: 1, roles: 0 }, "what he switched off is still there; a broken chat is not offered for ever"); await run(h, ["settings", "extensions", "devices"]);
  assert.deepEqual(await fresh(), { chats: 0, settings: 0, extensions: 0, devices: 0, roles: 0 }); f.chat("six", {}); assert.equal((await fresh()).chats, 1, "he went back to 1.3 for a while"); assert.deepEqual((await h.handlers["import.look"]()).folders.filter((x) => x.fresh).map((x) => [x.name, x.fresh]), [["weld", 1]]);
  // a full disk: said so, nothing half left, and there is a second try
  const cp = fs.promises.cp; t.after(() => { fs.promises.cp = cp; }); fs.promises.cp = async (a, b) => { fs.mkdirSync(b); throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" }); };
  const x = path.join(f.extDir, "extensions.json"), list = fs.readFileSync(x, "utf8"); fs.writeFileSync(x, "[]"); fs.rmSync(path.join(f.data, "import.json")); fs.rmSync(path.join(f.data, "import.json.old"), { force: true }); for (const n of fs.readdirSync(f.extDir)) if (n !== "extensions.json") fs.rmSync(path.join(f.extDir, n), { recursive: true });
  const r = await run(h, ["extensions"]); assert.ok(r.hands.some((x) => x.k === "again" && x.what === "extensions" && /pub.tool \(the disk is full\)/.test(x.s)), JSON.stringify(r)); assert.equal(r.page, true, "there has to be another time"); assert.deepEqual(fs.readdirSync(f.extDir).filter((n) => /importing/.test(n)), []); assert.equal((await fresh()).extensions, 2);
  fs.writeFileSync(x, list);
});

test("rules and profiles of 1.3 are named, not lost without a word", async (t) => {
  const f = fixture(t), { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(path.join(f.o, "config/User/globalStorage/state.vscdb"));
  db.prepare("UPDATE ItemTable SET value = ? WHERE key = 'kural.kural'").run(JSON.stringify({ "kural.profiles.v1": { active: "default", list: [{ id: "default", name: "Personal" }, { id: "work-1", name: "Work" }] } })); db.close();
  put(path.join(f.work, ".kural/rules/poses.md"), "Never change poses.yaml"); put(path.join(f.work, ".cursor/rules/deep/style.mdc"), "x"); put(path.join(f.work, ".cursor/rules/notes.txt"), "x");
  f.chat("shared", { profile: "work-1" }); put(path.join(f.ks, "profiles/work-1/chats/own.json"), { id: "own", title: "Chat own", model: "claude-sonnet-5", started: true, sessionId: "s", messages: [{ role: "user", segments: [{ t: "text", v: "hi" }] }], workspace: { key: f.work, name: "weld" } });
  const h = await f.host(), r = await run(h, ["chats"]);
  assert.ok(r.left.some((s) => /rules in \.kural\/rules and \.cursor\/rules count .*weld \(2 rules\)/.test(s)), r.left.join("\n")); assert.ok(r.left.some((s) => /one Claude account\. 2 chats of the profile Work go on/.test(s)), r.left.join("\n"));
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
  assert.ok(r.hands.some((x) => x.k === "again" && x.what === "chats" && x.s === "Chat one: Kural may not read this file."), JSON.stringify(r)); assert.ok(!/EACCES/.test(JSON.stringify(r)));
  let l = await look(); assert.equal(l.lost, 2); assert.equal(l.fresh.chats, 0);
  fs.chmodSync(file, 0o600); l = await look(); assert.equal(l.fresh.chats, 1, "without this the page to bring it over is gone from Settings"); assert.equal(l.lost, 1); assert.equal((await run(h, ["chats"])).done.chats, 1); l = await look(); assert.equal(l.lost, 1); assert.equal(l.fresh.chats, 0);
});

test("a chat of ChatGPT stays there when Kural 2 has it; what goes on with Claude is counted", async (t) => {
  const f = fixture(t); f.chat("own", { model: "ollama:qwen3" }); f.chat("exact", { model: "codex:gpt-b" }); const model = (h, n) => h.ctx.chats.all().find((c) => c.title === `Chat ${n}`).model;
  let h = await f.host(), r = await run(h, ["chats", "devices"]); assert.equal(model(h, "two"), ""); assert.ok(r.left.includes("1 chat was on a model on this computer in 1.3 and goes on with Claude."), r.left.join("\n")); assert.equal(r.hands.find((x) => x.k === "ai").t, "2 chats were on ChatGPT"); await h.close();
  const g = fixture(t); g.chat("own", { model: "ollama:qwen3" }); g.chat("exact", { model: "codex:gpt-b" }); h = await g.host(); h.ctx.S.ais = { codex: { state: "look" } }; h.ctx.areas.ai = { look: async () => { h.ctx.S.ais = { codex: { state: "ok", models: [{ id: "codex:gpt-a" }, { id: "codex:gpt-b" }] } }; } };
  r = await run(h, ["chats"]); assert.equal(model(h, "two"), "codex:gpt-a", "the usual one"); assert.equal(model(h, "exact"), "codex:gpt-b"); assert.equal(model(h, "one"), "sonnet"); assert.ok(r.left.includes("1 chat was on a model on this computer in 1.3 and goes on with Claude."), r.left.join("\n"));
});
test("a chat whose folder is gone keeps its project when both copies of the list are damaged later", async (t) => {
  const f = fixture(t), of = (h) => { const c = h.ctx.chats.all().find((c) => c.title === "Chat three"); return h.ctx.S.projects.find((p) => p.id === c.project); }; let h = await f.host(); await run(h); const id = of(h).id; await h.close(); h = await f.host(); await h.close(); for (const n of ["state.json", "state.json.old"]) fs.writeFileSync(path.join(f.data, n), "\0\0");
  h = await f.host(); assert.deepEqual([of(h)?.id, of(h)?.name, of(h)?.repos.map((r) => [r.dir, r.missing])], [id, "gone", [[f.lost, true]]]); await h.close();
});

// ---------- the wizard: it comes by itself once, and done is done. With the folders of a Mac, where 1.3's updater put Kural 2 in its place
function mac(t, areas = ["projects", "devices", "import"]) {
  const f = fixture(t), home = path.join(f.base, "home"), was = path.join(home, "Library/Application Support/Kural"), extDir = path.join(home, ".kural-2/extensions"); fs.mkdirSync(path.dirname(was), { recursive: true });
  fs.renameSync(path.join(f.o, "config"), was); fs.renameSync(path.join(f.o, "dotkural"), path.join(home, ".kural")); const set = path.join(was, "User/settings.json"), data = path.join(home, "Library/Application Support/Kural 2/kural");
  const host = async (roles) => { const h = await createHost({ data, areas, options: { import: { env: {}, platform: "darwin", home, extensions: extDir } } }); if (roles) h.ctx.areas.roles = roles; h.told = []; h.ctx.areas.shortcuts ||= { theirs: () => null, came: (x) => h.told.push(x) }; t.after(() => h.close().catch(() => {})); await h.ctx.areas.import.first(); await h.ctx.areas.import.idle(); return h; };
  return { ...f, home, was, set, data, extDir, ks: path.join(was, "User/globalStorage/kural.kural"), host, go: async (h, what = ["chats", "settings", "extensions", "devices"]) => { h.handlers["import.run"]({ what }); await h.ctx.areas.import.idle(); return h.ctx.S.import; }, say: (h, what) => h.handlers["import.do"]({ what }) };
}
test("the first start on a Mac: the wizard comes by itself, and what is done leaves at once, for good", async (t) => {
  const f = mac(t), before = print(f.was); let h = await f.host(); const s = () => h.ctx.S.import;
  assert.equal(s().state, "new"); assert.equal(s().raise, true); assert.equal(s().page, true); assert.equal(s().found.chats, 5);
  const seen = []; h.ctx.on("state", (k) => k === "import" && seen.push([s().state, s().page])); const r = await f.go(h);
  assert.deepEqual(seen.at(-1), ["done", false], "the page goes with the same event that says it is done"); assert.ok(r.left.length > 0, "also when there is something to read"); assert.deepEqual(r.hands.map((x) => [x.k, x.t]), [["ai", "1 chat was on ChatGPT"], ["device", "pi"]]); assert.equal(r.hands[1].id, h.ctx.S.devices[0].id);
  // closed before he read it: it is shown once more, because a computer wants its password. Then never again, whatever is still there or comes later
  await h.close(); h = await f.host(); assert.equal(s().state, "done"); assert.equal(s().raise, true); assert.equal(s().page, false); assert.equal(s().done.chats, 4); await f.say(h, "done"); assert.deepEqual(s(), { state: "over", page: false });
  await h.close(); put(path.join(f.ks, "chats/later.json"), { id: "later", title: "Later", messages: [{ role: "user", segments: [{ t: "text", v: "x" }] }] }); h = await f.host(); assert.deepEqual(s(), { state: "over", page: false }); fs.rmSync(path.join(f.ks, "chats/later.json"));
  assert.equal(print(f.was).split("\n").filter((l) => !/ dir$/.test(l)).join("\n"), before.split("\n").filter((l) => !/ dir$/.test(l)).join("\n"), "1.x was touched");
});
test("nothing of 1.x: no wizard, no page; and a test copy never looks into his own folders", async (t) => {
  const f = mac(t); fs.rmSync(f.was, { recursive: true }); fs.rmSync(path.join(f.home, ".kural"), { recursive: true }); const h = await f.host(); assert.equal(h.ctx.S.import, null);
  assert.ok(!old.where({ KURAL_TEST_COPY: "1", HOME: "/h" }, "linux").config.startsWith(os.homedir())); assert.equal(old.where({ KURAL_TEST_COPY: "1" }, "linux", "/h").config, "/h/.config/Kural");
});
test("Not now: it doesn't come back by itself, the page stays until it is done", async (t) => {
  const f = mac(t); let h = await f.host(); await f.say(h, "later"); assert.deepEqual([h.ctx.S.import.state, h.ctx.S.import.page, !!h.ctx.S.import.raise], ["later", true, false]);
  await h.close(); h = await f.host(); assert.deepEqual([h.ctx.S.import.state, h.ctx.S.import.page, !!h.ctx.S.import.raise], ["later", true, false]); assert.equal((await f.go(h)).page, false); await f.say(h, "done"); assert.equal(h.ctx.S.import.state, "over");
});
test("what he took off, and an extension that can't be copied, don't keep the page; Try again adds to what came", async (t) => {
  const f = mac(t), h = await f.host(), cp = fs.promises.cp; t.after(() => { fs.promises.cp = cp; }); fs.promises.cp = async () => { throw Object.assign(new Error("no"), { code: "EACCES" }); };
  let r = await f.go(h, ["chats", "extensions"]); assert.equal(r.page, false); assert.deepEqual(r.hands.filter((x) => x.k === "again").map((x) => [x.what, x.t]), [["extensions", "2 extensions couldn’t be copied"]]);
  fs.promises.cp = cp; r = await f.go(h, ["extensions"]); assert.deepEqual([r.done.chats, r.done.extensions], [4, 2]); assert.ok(!r.hands.some((x) => x.k === "again")); assert.ok(r.hands.some((x) => x.k === "ai"), "what else needs him still stands there");
  await f.say(h, "done"); fs.writeFileSync(path.join(f.extDir, "extensions.json"), "[]"); r = await f.go(h, ["extensions"]); assert.equal(r.done.extensions, 0, "an extension he took out of Kural 2 stays out");
});
test("the disk was full: there has to be another time, so the page stays", async (t) => {
  const f = mac(t); let h = await f.host(); const make = h.ctx.chats.create; h.ctx.chats.create = () => { throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" }); }; let r = await f.go(h);
  assert.equal(r.page, true); assert.match(r.hands.find((x) => x.k === "again").t, /^The disk is full: \d chats are still to come$/); h.ctx.chats.create = make; await f.say(h, "done"); assert.deepEqual([h.ctx.S.import.state, h.ctx.S.import.page], ["later", true]);
  await h.close(); h = await f.host(); assert.equal(h.ctx.S.import.state, "later"); r = await f.go(h); assert.equal(r.done.chats, 4); assert.equal(r.page, false);
});
test("Kural was closed in the middle: the next start goes on by itself, and nothing is there twice", async (t) => {
  const f = mac(t); for (let i = 0; i < 40; i++) { const c = JSON.parse(fs.readFileSync(path.join(f.ks, "chats/one.json"))); put(path.join(f.ks, `chats/n${i}.json`), { ...c, id: `n${i}`, title: `Chat n${i}` }); }
  let h = await f.host(); h.handlers["import.run"]({ what: ["chats", "settings"] }); while (h.ctx.chats.all().length < 5) await new Promise((r) => setImmediate(r)); await h.close();
  h = await f.host(); const s = h.ctx.S.import; assert.equal(s.state, "done"); assert.equal(s.done.chats, 44, "both parts counted"); assert.equal(s.done.settings, 6); assert.equal(new Set(h.ctx.chats.all().map((c) => c.title)).size, 44); assert.equal(h.ctx.chats.all().length, 44);
  // the power went: two chats were made and not written down. They are counted, and not made again
  await h.close(); { const memo = path.join(f.data, "import.json"), m = JSON.parse(fs.readFileSync(memo)); delete m.unseen; delete m.chats.n1; delete m.chats.n2; delete m.seen.n1; delete m.seen.n2; m.run = { what: ["chats"], n: 1, done: { ...s.done, chats: 42 } }; fs.writeFileSync(memo, JSON.stringify(m)); }
  h = await f.host(); assert.equal(h.ctx.S.import.done.chats, 44); assert.equal(h.ctx.chats.all().length, 44);
  // one that breaks Kural down each time doesn't do so for ever
  await h.close(); const memo = path.join(f.data, "import.json"), m = JSON.parse(fs.readFileSync(memo)); delete m.unseen; fs.writeFileSync(memo, JSON.stringify({ ...m, decided: "", run: { what: ["chats"], n: 3 } })); h = await f.host(); assert.notEqual(h.ctx.S.import?.state, "done"); assert.ok(!h.ctx.S.import?.raise);
});
test("his own preferences become roles, once; also for one who brought everything over before there were roles", async (t) => {
  const f = mac(t), his = { ...old.jsonc(fs.readFileSync(f.set, "utf8")), "kural.chat.moods": [{ id: "a", name: "Critic", hint: "h", instructions: "Find faults" }, { id: "b", name: "Empty", instructions: " " }] }, got = [], roles = { fromMoods: (l) => { got.push(...l); return { done: l.length, left: [] }; } }; put(f.set, his);
  let h = await f.host(); assert.equal(h.ctx.S.import.found.fresh.roles, 0, "no roles in this Kural: not offered"); let r = await f.go(h); assert.ok(r.left.some((x) => /1 preference of yours/.test(x)), r.left.join("\n")); await f.say(h, "done"); await h.close();
  h = await f.host(roles); assert.deepEqual(got, [{ id: "a", name: "Critic", hint: "h", instructions: "Find faults" }]); assert.deepEqual(h.ctx.S.import, { state: "over", page: false }); assert.deepEqual(h.told, [{ roles: 1, renamed: [], left: ["1 preference of 1.3 couldn't become a role: Empty, which has no text."] }]); await h.close(); h = await f.host(roles); assert.equal(got.length, 1); assert.deepEqual(h.told, []);
  const g = mac(t); put(g.set, his); got.length = 0; h = await g.host(roles); assert.deepEqual(h.ctx.S.import.found.roles, ["Critic"]); r = await g.go(h, ["settings", "roles"]); assert.equal(r.done.roles, 1); assert.deepEqual(r.left.filter((x) => /preference/.test(x)), ["1 preference of 1.3 couldn't become a role: Empty, which has no text."]);
  // a damaged settings.json: the whole ones still come. One without a text is named, two of one name both come
  const b = mac(t); put(b.set, '{ "editor.tabSize": 2,, // {\n "kural.chat.moods": [ {"id":"1","name":"Critic","instructions":"Say \\"no\\" to } and ]"}, {"id":"2","name":"Empty"}, /* } */ {"id":"3","name":"Critic","instructions":"Other"}, {"instructions":"x"} ], "x": [{"name":"no","instructions":"no"}] }'); got.length = 0; h = await b.host(roles); r = await b.go(h, ["chats", "roles"]);
  assert.deepEqual(got.map((m) => [m.name, m.instructions]), [["Critic", 'Say "no" to } and ]'], ["Critic", "Other"]]); assert.ok(r.left.includes("2 preferences of 1.3 couldn't become a role: Empty, which has no text; one without a name."), r.left.join("\n"));
  // one of that name is here already: what it is called now is said, in the wizard's list and in the quiet line
  const other = { fromMoods: () => ({ done: 1, renamed: [["Critic", "Critic 2"]], left: [] }) }, said = /“Critic” of 1\.3 is called “Critic 2” here/, c = mac(t); put(c.set, his); h = await c.host(other); r = await c.go(h, ["roles"]); assert.match(r.named, said);
  const d = mac(t); put(d.set, his); h = await d.host(); await d.go(h); await d.say(h, "done"); await h.close(); h = await d.host(other); assert.deepEqual(h.told[0].renamed, [["“Critic”", "“Critic 2”"]]); await h.close();
  const n = mac(t); put(n.set, his); got.length = 0; h = await n.host(roles); await n.go(h, ["chats"]); await h.close(); h = await n.host(roles); assert.equal(got.length, 0, "he took them off");
});
test("who brought everything over with alpha.5 never sees the wizard or the page, also without chats in 1.x", async (t) => {
  const f = mac(t); fs.rmSync(path.join(f.ks, "chats"), { recursive: true }); put(path.join(f.data, "import.json"), { at: 5, parts: { settings: 5 }, chats: {}, seen: {}, bad: {}, exts: {} });      // his computers and extensions were not taken: that was his answer
  let h = await f.host(); assert.deepEqual(h.ctx.S.import, { state: "over", page: false }); await h.close();
  const g = mac(t); put(path.join(g.data, "import.json"), { at: 5, parts: { settings: 5 }, chats: {}, seen: {}, bad: {}, exts: {} }); h = await g.host(); assert.deepEqual([h.ctx.S.import.state, h.ctx.S.import.page, !!h.ctx.S.import.raise], ["later", true, false], "chats are still to come: the page has them, nothing pops up");
});
test("a computer that has its password by now doesn't bring the wizard back", async (t) => {
  const f = mac(t); let h = await f.host(); await f.go(h); h.ctx.set("devices", h.ctx.S.devices.map((d) => ({ ...d, state: "ok" }))); const now = h.ctx.S.devices; await h.close(); h = await f.host(); if (h.ctx.S.devices[0].state !== now[0].state) { h.ctx.set("devices", now); await h.ctx.areas.import.first(); }
  assert.deepEqual(h.ctx.S.import, { state: "over", page: false });
});
test("his shortcuts for messages go to the area that has them, and are counted by themselves in what came", async (t) => {
  const f = mac(t), h = await f.host(), got = []; h.ctx.areas.shortcuts = { theirs: () => [{ name: "x", text: "y" }], fromOld: (l) => { got.push(...l); return { n: 1, renamed: [["/x", "/x-2"]], left: ["1 shortcut stayed."] }; } };
  const was = (await h.handlers["import.look"]({})); assert.equal(was.texts, 1); const r = await f.go(h, ["settings"]); assert.deepEqual(got, [{ name: "x", text: "y" }]); assert.equal(r.done.settings + r.done.texts, was.fresh.settings); assert.equal(r.done.texts, 1); assert.match(r.named, /^Your \/x of 1\.3 is called \/x-2 here/); assert.ok(r.left.includes("1 shortcut stayed."));
});
test("with the real shortcuts and roles, after alpha.5: one line for both, with the names that changed, until he closes it; Not now brings neither", async (t) => {
  const his = { "kural.chat.shortcuts": [{ name: "a", text: "A {x}" }, { name: "b", text: "B" }], "kural.chat.moods": [{ id: "1", name: "Critic", instructions: "Find faults" }] }, ALL = ["projects", "devices", "import", "shortcuts", "roles"], ALPHA5 = { at: 5, parts: { chats: 5, settings: 5 }, chats: {}, seen: {}, bad: {}, exts: {} };
  const f = mac(t, ALL); put(f.set, his); put(path.join(f.data, "import.json"), ALPHA5); put(path.join(f.data, "shortcuts.json"), { list: [{ name: "b", text: "mine" }] }); let h = await f.host(); const s = () => h.ctx.S.shortcuts;
  assert.equal(h.ctx.S.import.state, "over"); assert.equal(s().say, "2 shortcuts for messages came over from Kural 1.3, and your preference is a role now. Some of yours have another name here, because Kural 2 had theirs already: /b is /b-2, “Critic” is “Critic 2”."); assert.equal(s().at, "Shortcuts"); assert.deepEqual(s().list.map((x) => x.name), ["b", "a", "b-2"]);
  await h.close(); h = await f.host(); assert.match(s().say, /^2 shortcuts/, "he hasn't read it yet"); await h.handlers["shortcut.seen"](); await h.handlers["role.delete"]({ id: h.ctx.S.roles.find((r) => r.name === "Critic 2").id }); await h.close(); h = await f.host(); assert.equal(s().say, ""); assert.ok(!h.ctx.S.roles.some((r) => r.name === "Critic 2"), "a deleted role stays away"); await h.close();
  const g = mac(t, ALL); put(g.set, { "kural.chat.moods": his["kural.chat.moods"] }); put(path.join(g.data, "import.json"), ALPHA5); h = await g.host(); assert.match(s().say, /^1 preference of Kural 1\.3 is a role now\. Your “Critic”/); assert.equal(s().at, "Roles"); await h.close();
  const n = mac(t, ALL); put(n.set, his); h = await n.host(); await n.say(h, "later"); await h.close(); h = await n.host(); assert.deepEqual([s().list, s().say, h.ctx.S.roles.filter((r) => r.from === "mine")], [[], "", []]); const r = await n.go(h, ["settings", "roles"]); assert.deepEqual([r.done.texts, r.done.roles, s().say], [2, 1, ""]); assert.match(r.named, /“Critic 2”/);
});
test("a settings.json with nothing in it is no damaged one; one he may not open is asked again at the next start", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  for (const empty of ["", " \n", "// mine\n"]) { const f = mac(t); put(f.set, empty); put(path.join(path.dirname(f.data), "User/settings.json"), empty); const h = await f.host(); assert.equal(h.ctx.S.import.found.unread.settings, false); const r = await f.go(h, ["settings"]); assert.ok(!r.left.some((x) => /can't be read/.test(x)), r.left.join("\n")); await h.close(); }
  const f = mac(t, ["projects", "devices", "import", "shortcuts", "roles"]); put(f.set, { "kural.chat.shortcuts": [{ name: "a", text: "A" }], "kural.chat.moods": [{ name: "M", instructions: "I" }] }); put(path.join(f.data, "import.json"), { at: 5, parts: { chats: 5, settings: 5 }, chats: {} }); fs.chmodSync(f.set, 0); let h = await f.host(); assert.equal(h.ctx.S.shortcuts.say, ""); await h.close();
  fs.chmodSync(f.set, 0o600); h = await f.host(); assert.equal(h.ctx.S.shortcuts.say, "1 shortcut for messages came over from Kural 1.3, and your preference is a role now.");
});
