// Windows as far as another computer can stand in for it: its short names, its cmd.exe, and what it says about a process.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { identity, tree, unknown } = require("../apps"), { refuse } = require("../../quick/find"), { Repo } = require("../../enhance/repo-tools"), { createHost } = require("../../host");
const tmp = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-w-")));
/** Every file has a second, short name there: "ENV~1" is .env. Only the system itself knows whose it is. */
function short(x, names) {
  const long = (f) => String(f).split(path.sep).map((p) => names[p] || p).join(path.sep); for (const n of ["existsSync", "statSync"]) { const was = fs[n]; x.mock.method(fs, n, (f, ...a) => was(long(f), ...a)); }
  const js = fs.realpathSync, native = js.native, mine = Object.assign((f, ...a) => { js(long(f), ...a); return String(f); }, { native: (f, ...a) => native(long(f), ...a) }); x.mock.method(fs, "realpathSync", mine); fs.realpathSync.native = mine.native;
}

test("a secret file asked for by its short name stays closed, and a drive in a pattern leads outside", (x) => {
  const dir = tmp(); fs.writeFileSync(path.join(dir, ".env"), "K=1"); fs.writeFileSync(path.join(dir, "a.js"), "x"); const r = new Repo([{ id: "r", dir }]); short(x, { "ENV~1": ".env" });
  assert.match(refuse("Read", { file_path: "ENV~1" }, [dir], dir), /passwords/); assert.match(refuse("Grep", { pattern: "K", path: path.join(dir, "ENV~1") }, [dir], dir), /passwords/); assert.equal(refuse("Read", { file_path: "a.js" }, [dir], dir), "");
  assert.ok(r.resolve("r/ENV~1").error); assert.ok(r.resolve("r/a.js").abs); for (const pattern of ["C:/Users/**", "d:\\*"]) assert.ok(refuse("Glob", { pattern }, [dir], dir), pattern); assert.equal(refuse("Glob", { pattern: "src/**" }, [dir], dir), "");
});
test("the same folder by its short name is the project that is there", async (x) => {
  const top = tmp(), d = path.join(top, "weld-planner"); fs.mkdirSync(path.join(d, ".git"), { recursive: true }); const h = await createHost({ data: tmp(), areas: ["projects"], log() {} }); x.after(() => h.close());
  const { id } = await h.handlers["project.add"]({ folders: [d] }); short(x, { "WELD-P~1": "weld-planner" }); assert.equal((await h.handlers["project.add"]({ folders: [path.join(top, "WELD-P~1")] })).id, id); assert.equal(h.ctx.S.projects.length, 1);
});
test("which process it is: its start and its command, so that an app a killed host left behind can be stopped; nothing is said, nothing is stopped", async () => {
  const asked = [], say = (e, out) => (bin, args, o, done) => { asked.push([bin, args.at(-1)]); done(e, out); };
  assert.deepEqual(await identity(4711, { win: true, run: say(null, '2026-12-27T08:00:00.0000000Z\r\nC:\\Windows\\system32\\cmd.exe /d /s /c "node server.js"\r\n') }), { started: "2026-12-27T08:00:00.0000000Z", command: 'C:\\Windows\\system32\\cmd.exe /d /s /c "node server.js"' });
  assert.equal(asked[0][0], "powershell.exe"); assert.match(asked[0][1], /ProcessId=4711'/); for (const [e, out] of [[new Error("no"), ""], [null, ""], [null, "2026-12-27T08:00:00Z\r\n"]]) assert.equal(await identity(1, { win: true, run: say(e, out) }), null);
});
test("an app's whole family is in the list: the server that cmd.exe started outlives a killed host", async () => {
  const one = (n, c) => `\x01${n}\r\n2026-12-27T08:00:0${n % 10}.0000000Z\r\n${c}\r\n`, asked = [], say = (e, out) => (bin, args, o, done) => { asked.push(args.at(-1)); done(e, out); };
  assert.deepEqual(await tree(41, { run: say(null, one(41, 'cmd.exe /c "npm start"') + one(42, "node npm-cli.js start\r\nx") + one(43, "") + one(44, "node server.js")) }), { 41: { started: "2026-12-27T08:00:01.0000000Z", command: 'cmd.exe /c "npm start"' }, 42: { started: "2026-12-27T08:00:02.0000000Z", command: "node npm-cli.js start\nx" }, 44: { started: "2026-12-27T08:00:04.0000000Z", command: "node server.js" } });
  assert.match(asked[0], /-eq 41\)/); assert.deepEqual(await tree(41, { run: say(new Error("no"), one(41, "x")) }), {});
});
test("a command that isn't there, in the words of cmd.exe", () => {
  const no = ["$ vit", "'vit' is not recognized as an internal or external command,", "operable program or batch file."]; assert.ok(unknown(1, no, true)); assert.ok(unknown(9009, [no[0]], true)); assert.ok(!unknown(1, ["$ npm run dev", "> vite", no[1]], true)); assert.ok(!unknown(1, no, false)); assert.ok(!unknown(0, no, true));
});
