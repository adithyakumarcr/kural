// The host as it is on Windows (claude/test/windows.js), with paths by every program's own spelling: VS Code's c:\, Git Bash's /c/, the letters he typed himself.
const { fs, path, to } = require("../claude/test/windows"), test = require("node:test"), assert = require("node:assert/strict"), { createHost } = require("../host");
const P = "C:\\Users\\Ö Ä\\Cell", small = "c:\\users\\ö ä\\cell"; for (const f of ["api\\.git\\HEAD", "web\\.git\\HEAD", "docs\\a.md", "api\\src\\A.js"]) { fs.mkdirSync(path.dirname(`${P}\\${f}`), { recursive: true }); fs.writeFileSync(`${P}\\${f}`, "x\n"); }
const start = async (t, data, more = {}) => { const h = await createHost({ data, areas: ["projects", "import"], log() {}, ...more }); t.after(() => h.close().catch(() => {})); return h; }, repos = (h, i = 0) => h.ctx.S.projects[i].repos.map((r) => r.dir);

test("a folder has one spelling, whoever names it: it is added once, and what he took out can come back", async (t) => {
  const h = await start(t, "C:\\D1"), H = h.handlers, { id } = await H["project.add"]({ folders: [small] }), p = () => h.ctx.S.projects[0]; assert.deepEqual(repos(h), [`${P}\\api`, `${P}\\web`]); assert.equal(p().folder, P); assert.equal(p().name, "Cell");
  for (const f of [P, "C:/Users/Ö Ä/Cell/", `${small}\\`]) assert.equal((await H["project.add"]({ folders: [f] })).id, id, f);
  await H["project.removeRepo"]({ id, repo: "api" }); assert.equal(p().folder, undefined); await H["project.addRepo"]({ id, folder: `${small}\\API` }); assert.equal(p().folder, P, "nothing is left out"); assert.equal(repos(h).length, 2);
  const one = await H["project.add"]({ folders: ["c:\\users\\Ö Ä\\cell\\docs"] }), q = h.ctx.S.projects.find((x) => x.id === one.id); assert.equal(q.repos[0].dir, `${P}\\docs`); assert.equal(q.folder, undefined, "the folder is the repository itself");
});
test("a file beside the repositories opens by VS Code's spelling; his unsaved text is saved also when the editor has the file by other letters", async (t) => {
  const h = await start(t, "C:\\D2"), { id } = await h.handlers["project.add"]({ folders: [P] }), { bridge } = h.ctx.areas.projects, asked = []; await h.handlers["files.open"]({ project: id, path: `${P.replace("C:", "c:")}\\docs\\a.md` });
  await assert.rejects(async () => h.handlers["files.open"]({ project: id, path: "C:\\Temp\\x.md" })); bridge.dirty = () => new Set(["api/src/a.js"]); bridge.ask = async (_, n, a) => { asked.push([n, a.paths]); return { ok: true, v: true }; };
  assert.equal(await bridge.save(id, [`${P}\\api\\src\\A.js`]), true); assert.deepEqual(asked, [["save", ["api/src/a.js"]]]);
});
test("the list of projects is lost: folders that VS Code wrote as seen from the workspace file are found, also beside one on another drive", async (t) => {
  let h = await createHost({ data: "C:\\D3", areas: ["projects"], log() {} }); const { id } = await h.handlers["project.add"]({ folders: [P] }), f = h.ctx.S.projects[0].workspace, w = JSON.parse(fs.readFileSync(f, "utf8")); await h.close();
  w.folders = [{ name: "api", path: "../../../Users/Ö Ä/Cell/api" }, { name: "web", path: "d:\\web" }]; fs.writeFileSync(f, JSON.stringify(w)); for (const n of fs.readdirSync("C:\\D3").filter((n) => n.startsWith("state.json"))) fs.rmSync(`C:\\D3\\${n}`);
  h = await start(t, "C:\\D3"); const p = h.ctx.S.projects.find((x) => x.id === id); assert.deepEqual(p.repos.map((r) => [r.dir, r.missing]), [[`${P}\\api`, false], ["d:\\web", true]]);
});
test("a chat of 1.x goes on with its conversation: VS Code had its folder with a small letter", async (t) => {
  const old = "C:\\Old\\config\\User\\globalStorage\\kural.kural\\chats", ws = { key: `c:${P.slice(2)}\\docs`, name: "docs" }; fs.mkdirSync(old, { recursive: true }); const c = { id: "one", title: "One", sessionId: "s-one", started: true, model: "sonnet", mode: "agent", createdAt: 1, updatedAt: 2, workspace: ws, messages: [{ role: "user", segments: [{ t: "text", v: "Hi" }] }] };
  fs.writeFileSync(`${old}\\one.json`, JSON.stringify(c)); fs.writeFileSync(`${old}\\one.meta.json`, JSON.stringify({ id: "one", title: "One", workspace: ws })); const h = await start(t, "C:\\D4", { options: { import: { env: { KURAL_TEST_OLD: "C:\\Old" }, extensions: "C:\\Ext" } } });
  await h.handlers["project.add"]({ folders: [`${P}\\docs`] }); h.handlers["import.run"]({ what: ["chats"] }); await h.ctx.areas.import.idle(); const [x] = h.ctx.chats.all(); assert.ok(x, JSON.stringify(h.ctx.S.import)); assert.equal(h.ctx.chats.get(x.id).claude.id, "s-one");
});
test("what the AI names is the file in the project, however it writes it", () => {
  const { Chat } = require("../claude/chat"), S = require("../claude/steps"), k = Object.create(Chat.prototype, { repos: { value: [{ id: "cell", dir: P }, { id: "api", dir: `${P}\\api` }] }, folder: { value: "" } });
  for (const f of [`${P}\\api\\src\\A.js`, `${small}\\api\\src\\A.js`, "C:/Users/Ö Ä/Cell/api/src/A.js", "/c/Users/Ö Ä/Cell/api/src/A.js", "~/../Ö Ä/Cell/api/src/A.js", "src\\A.js"]) { assert.equal(k.where(f, `${P}\\api`), "api/src/A.js", f); assert.equal(k.full(f, `${P}\\api`).toLowerCase(), `${small}\\api\\src\\a.js`, f); assert.equal(k.place(f, `${P}\\api`).out, undefined, f); }
  assert.equal(k.where(small), "cell"); assert.equal(k.inRepo(P), ""); assert.equal(Object.create(Chat.prototype, { repos: { value: [{ id: "k", dir: process.cwd() }] } }).inRepo("api\\a.js"), "", "no whole path: not read as seen from where Kural was started"); assert.equal(k.inRepo(`${small}\\docs\\a.md`), "cell/docs/a.md"); assert.equal(k.where("\\\\server\\share\\a.js"), "\\\\server\\share\\a.js"); assert.equal(k.where("c:\\users\\JO BÄR\\x.txt"), "~\\x.txt"); assert.match(k.place("/c/Windows/x", P).out, /outside/);
  assert.deepEqual(S.command('cd "/c/Users/Ö Ä/Cell/api" && npm test', P), { cwd: `${P}\\api`, cmd: "npm test" });
  const { check } = require("../chatgpt/tools"); assert.equal(check("Read", { file_path: "/c/Users/Ö Ä/Cell/docs/a.md" }, P).file_path, `${P}\\docs\\a.md`);
  const { allowed } = require("../ai/agy-hook"); assert.ok(allowed("view_file", { AbsolutePath: `${small}\\docs\\a.md` }, [P])); assert.ok(!allowed("view_file", { AbsolutePath: "c:\\users\\jo bär\\x" }, [P]));
});
test("a list from before, or made again from VS Code's file, has folders by other letters: what he took out stays out, and nothing of the project is offered to him as new", async (t) => {
  const h = await start(t, "C:\\D5"), { id } = await h.handlers["project.add"]({ folders: [P] }), p = () => h.ctx.S.projects[0], Q = h.ctx.areas.projects; fs.mkdirSync(`${P}\\plain`, { recursive: true }); fs.writeFileSync(`${P}\\plain\\x.md`, "x\n");
  Object.assign(p(), { folder: undefined, top: P, repos: p().repos.map((r) => ({ ...r, dir: `${small}\\${r.id.toUpperCase()}` })), out: [`${small}\\PLAIN`] }); await Q.look();
  assert.deepEqual((await Q.find({ project: id, q: "x.md" })), []); assert.deepEqual(p().beside.repos, []); assert.deepEqual(p().beside.out, [`${small}\\PLAIN`]); assert.ok(!p().beside.files.some((f) => /^(api|web|plain)$/i.test(f)), String(p().beside.files));
});
test("Ask in Search: a file with a secret's name stays closed by whichever letters it is asked for", () => {
  const { refuse } = require("../quick/find"), D = `${P}\\docs`; fs.writeFileSync(`${D}\\plain.txt`, "x"); fs.symlinkSync("plain.txt", to(`${D}\\.env`)); for (const d of [D, `${small}\\docs`]) assert.match(refuse("Read", { file_path: `${d}\\.env` }, [D], D), /password/, d); assert.equal(refuse("Read", { file_path: `${small}\\docs\\a.md` }, [D], D), "");
});
test("a folder is back, and the first the AI writes there by other letters is copied before", async (t) => {
  const looked = [], ctx = { S: { projects: [{ id: "p", repos: [{ id: "api", dir: `${P}\\api`, missing: true }] }], chats: { c: { id: "c", project: "p" } } }, data: "C:\\D6", on() {}, log() {}, areas: { projects: { look: async () => looked.push(1), rel: () => null } } }; fs.mkdirSync("C:\\D6", { recursive: true });
  const L = require("../changes/ledger")(ctx, require("../changes/store")("C:\\D6", () => "git")); await L.before({ chat: "c", turn: 1, paths: [`${small}\\API\\src\\A.js`] }); assert.equal(looked.length, 1);
});
test("ChatGPT read the file by other letters than it changes it: it was read", async () => {
  const { check, TOOLS } = require("../chatgpt/tools"), run = (n, i, x) => TOOLS[n].run(i, x), D = `${P}\\docs`, f = `${D}\\seen.txt`, seen = new Map(), x = { cwd: D, seen }; fs.writeFileSync(f, "one\n");
  await run("Read", check("Read", { file_path: `${small}\\docs\\SEEN.txt` }, D), x); await run("Edit", check("Edit", { file_path: "/c/Users/Ö Ä/Cell/docs/seen.txt", old_string: "one", new_string: "two" }, D), x); assert.equal(fs.readFileSync(f, "utf8"), "two\n");
});
