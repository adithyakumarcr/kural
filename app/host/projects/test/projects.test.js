const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), net = require("net");
const { execFileSync } = require("child_process");
const { createHost } = require("../../host"), { ask, pair } = require("../../../protocol/link.mjs");
const { search, entry } = require("../files"), { addressIn, portIn, localUrl } = require("../apps"), { isSecret } = require("../../core/secrets");

const WIN = process.platform === "win32", sh = (p) => p.split(path.sep).join("/");
const tmp = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-p-")));
const put = (dir, f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.email=t@t", "-c", "user.name=t", ...a], { stdio: "pipe" }).toString();
const repo = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); git(dir, "init", "-q", "-b", "main"); for (const [f, t] of Object.entries(files)) put(dir, f, t); git(dir, "add", "-A"); git(dir, "commit", "-qm", "first"); };
/** Windows lets nobody rename a folder in which Kural watches a repository: there it is copied and deleted. */
const move = (a, b) => { if (!WIN) return fs.renameSync(a, b); fs.cpSync(a, b, { recursive: true }); fs.rmSync(a, { recursive: true, maxRetries: 9 }); };
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 25))) { const v = await f(); if (v) return v; } throw new Error("never happened: " + f); };
const SERVER = `require("http").createServer((q,a)=>a.end("hello")).listen(0,"127.0.0.1",function(){console.log("Local: \\u001b[36mhttp://localhost:"+this.address().port+"/\\u001b[0m")})`;

/** A host with only the projects area, and a page on it. */
async function start(data = tmp(), options = {}) {
  const h = await createHost({ data, areas: ["projects"], options }), [p, w] = pair(); h.connect(w); const events = [];
  return { h, data, events, P: h.ctx.areas.projects, S: h.ctx.S, call: ask(p, { onEvent: (n, a) => events.push([n, a]) }) };
}
/** Stands in for the bridge extension. */
function fakeBridge(data, project, token) {
  const info = JSON.parse(fs.readFileSync(path.join(data, "bridge.json"))), s = net.connect(info.socket), got = []; let rest = "", closed = false;
  s.setEncoding("utf8"); s.on("data", (d) => { const l = (rest + d).split("\n"); rest = l.pop(); got.push(...l.map((x) => JSON.parse(x))); }); s.on("close", () => { closed = true; }); s.on("error", () => {});
  const send = (name, args) => s.write(JSON.stringify({ name, args }) + "\n");
  send("hello", { token: token ?? info.token, project, pid: 1 });
  return { send, got, closed: () => closed, end: () => s.destroy() };
}

test("a folder with several repositories becomes a project with several, and its workspace file", async () => {
  const top = tmp(); repo(path.join(top, "cell", "api"), { "package.json": JSON.stringify({ dependencies: { express: "1" } }) }); repo(path.join(top, "cell", "panel"), { "package.json": JSON.stringify({ devDependencies: { vue: "3" } }) });
  const t = await start(); const { id, ok } = await t.call("project.add", { folders: [path.join(top, "cell")] }); assert.ok(ok);
  const p = t.P.get(id); assert.deepEqual(p.repos.map((r) => [r.id, r.kind, r.access]), [["api", "Node backend", "edit"], ["panel", "Vue app", "edit"]]); assert.equal(p.name, "cell"); assert.equal(p.color, 1); assert.equal(p.folder, path.join(top, "cell"));
  await until(() => t.P.get(id).repos.every((r) => r.branch === "main" && r.git && !r.missing));
  const ws = () => JSON.parse(fs.readFileSync(t.P.get(id).workspace)); assert.deepEqual(ws().folders.map((f) => f.path), p.repos.map((r) => r.dir)); assert.equal(ws().settings["scm.repositories.selectionMode"], undefined);
  // the same name again gets another id, the next project another colour
  repo(path.join(top, "other", "api"), { "main.py": "x" }); assert.ok((await t.call("project.addRepo", { id, folder: path.join(top, "other", "api") })).ok); assert.deepEqual(t.P.get(id).repos.map((r) => r.id), ["api", "panel", "api-2"]); assert.equal(ws().folders.length, 3);
  const two = await t.call("project.add", { folders: [path.join(top, "other", "api")], name: "Second" }); assert.equal(t.P.get(two.id).color, 2);
  await t.call("project.tabs", { ids: [two.id, "p-none", id] }); assert.deepEqual(t.S.tabs, [two.id, id]);
  await t.call("project.set", { id, set: { name: "Weld", color: 7, repos: [{ id: "api", access: "context" }, { id: "panel", access: "root" }] } }); assert.deepEqual([t.P.get(id).name, t.P.get(id).color, ...t.P.get(id).repos.map((r) => r.access)], ["Weld", 7, "context", "edit", "edit"]);
  await t.call("chat.folders", { project: id, folders: [" Bugs ", "Bugs", ""] }); assert.deepEqual(t.P.get(id).folders, ["Bugs"]);
  await t.call("project.removeRepo", { id, repo: "api-2" }); assert.ok(fs.existsSync(path.join(top, "other", "api", "main.py"))); assert.equal(ws().folders.length, 2);
  for (const bad of [os.homedir(), path.dirname(os.homedir()), "/", "relative", path.join(top, "nothing")]) { const r = await t.call("project.add", { folders: [bad] }); assert.equal(r.ok, false, bad); assert.ok(r.t.length > 10); }
  if (process.platform !== "win32" && process.getuid() !== 0) { const shut = path.join(top, "shut"); fs.mkdirSync(shut); fs.chmodSync(shut, 0); const r = await t.call("project.add", { folders: [shut] }); fs.chmodSync(shut, 0o700); assert.equal(r.ok, false); assert.match(r.t, /may not read shut/); fs.rmdirSync(shut); }
  await t.h.close();
});

test("a folder that holds one repository is that repository, unless files of his own stand beside it", async () => {
  const top = tmp(), t = await start(); repo(path.join(top, "scanner", "core"), { "main.py": "x" }); repo(path.join(top, "firmware", "library"), { "a.c": "x" }); put(path.join(top, "firmware"), "main.c", "his");
  const one = await t.call("project.add", { folders: [path.join(top, "scanner")] }), two = await t.call("project.add", { folders: [path.join(top, "firmware")] });
  assert.deepEqual(t.P.get(one.id).repos.map((r) => [r.id, r.git]), [["core", true]]); assert.equal(t.P.get(one.id).name, "scanner"); assert.deepEqual(t.P.get(two.id).repos.map((r) => [r.id, r.git]), [["firmware", false]]); assert.equal(t.P.get(one.id).folder, path.join(top, "scanner")); assert.equal(t.P.get(two.id).folder, undefined); await t.h.close();
});

test("paths stay inside the repository, secrets are not read", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "src/a.js": "one", ".env": "KEY=1", ".env.example": "KEY=" }); put(top, "outside.txt", "no"); fs.symlinkSync(path.join(top, "outside.txt"), path.join(r, "out")); fs.symlinkSync(".env", path.join(r, "sly.txt")); fs.symlinkSync(path.join(top, "later"), path.join(r, "dangling")); fs.writeFileSync(path.join(r, "bin"), Buffer.from([1, 0, 2]));
  const t = await start(), { id } = await t.call("project.add", { folders: [r] });
  assert.equal(t.P.abs(id, "r/src/a.js"), path.join(r, "src/a.js"));
  for (const bad of ["r/../outside.txt", "/etc/passwd", "r/out", "r/dangling", "x/a", "", "r/src/../../outside.txt"]) assert.throws(() => t.P.abs(id, bad), /outside the project/, bad);
  assert.deepEqual(t.P.rel(path.join(r, "src/a.js")), { project: id, repo: "r", sub: "src/a.js", path: "r/src/a.js" }); assert.equal(t.P.rel(path.join(top, "outside.txt")), null);
  assert.equal((await t.call("files.read", { project: id, path: "r/src/a.js" })).text, "one"); assert.equal((await t.call("files.read", { project: id, path: "r/.env.example" })).text, "KEY=");
  for (const s of ["r/.env", "r/sly.txt", "r/.git/config"]) assert.equal((await t.call("files.read", { project: id, path: s })).why, "secret", s);
  assert.equal((await t.call("files.read", { project: id, path: "r/bin" })).binary, true); assert.equal((await t.call("files.read", { project: id, path: "r/none" })).why, "missing");
  for (const s of ["a/.env", ".ENV.local", "k/id_rsa", "x.pem", "my_credentials.json", ".git/config", ".env ", "secrets.yaml"]) assert.ok(isSecret(s), s);
  for (const s of ["src/env.js", ".env.example", "tokens.css", "README.md"]) assert.ok(!isSecret(s), s);
  // a folder that is gone says so
  fs.rmSync(r, { recursive: true }); assert.equal((await t.call("files.read", { project: id, path: "r/src/a.js" })).why, "missing"); await t.P.refresh(id); assert.equal(t.P.get(id).repos[0].missing, true); assert.deepEqual((await t.call("files.find", { project: id, q: "a" })).list, []); await t.h.close();
  const u = await start(t.data); assert.equal(u.S.projects.length, 1); await u.h.close();
});

test("Git state: changed, branch, ahead and behind, seen without being told", async () => {
  const top = tmp(), far = path.join(top, "far"); repo(far, { a: "1" }); const r = path.join(top, "r"); execFileSync("git", ["clone", "-q", far, r]); git(r, "remote", "set-url", "origin", "https://me:tok123@example.com/x.git");
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), x = () => t.P.get(id).repos[0];
  await until(() => x().remote); assert.equal(x().remote, "https://example.com/x.git"); assert.equal(x().changed, 0);
  put(r, "a", "2"); put(r, "d/new", "n"); await t.P.refresh(id); assert.equal(x().changed, 2);
  git(r, "add", "-A"); git(r, "commit", "-qm", "two"); await until(() => x().changed === 0 && x().ahead === 1);     // the watch
  git(r, "checkout", "-qb", "feature/y"); await until(() => x().branch === "feature/y");
  assert.ok(t.events.some(([n, a]) => n === "state" && a.set.projects)); await t.h.close();
});

test("files are found fast, ignored ones are left out", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { ".gitignore": "skip/\n", "src/preflow.py": "", "src/gas/flow.py": "", "README.md": "" }); put(r, "skip/preflow.py", ""); put(r, "new.py", "");
  put(top, "plain/node_modules/x/preflow.js", ""); put(top, "plain/lib/preflow.js", "");
  const t = await start(), { id } = await t.call("project.add", { folders: [r, path.join(top, "plain")] });
  assert.deepEqual((await t.call("files.find", { project: id, q: "preflow" })).list, ["r/src/preflow.py", "plain/lib/preflow.js"].sort((a, b) => a.length - b.length));
  assert.equal((await t.call("files.find", { project: id, q: "newpy" })).list[0], "r/new.py");
  t.P.bridge; await t.call("files.open", { project: id, path: "r/README.md" }); assert.equal((await t.call("files.find", { project: id, q: "" })).list[0], "r/README.md");
  await t.h.close();
  const big = []; for (let i = 0; i < 20000; i++) big.push(entry(`repo-${i % 4}/src/feature${i % 97}/deep/er/component_number_${i}.test.tsx`)); big.push(entry("repo-1/src/preflow.py"));
  // Counted, not timed: a busy computer is slow for everybody. Each entry is asked for its texts a few times, and nothing walks through all the others for it
  let n = 0; const seen = big.map((e) => new Proxy(e, { get: (o, k) => { n++; return o[k]; } }));
  for (const q of ["p", "pre", "preflow", "cmpnt19", "zzzz"]) { n = 0; search(seen, q, 50); assert.ok(n < big.length * 30, `${q}: ${n / big.length} looks at each file`); }
  assert.equal(search(big, "preflow")[0], "repo-1/src/preflow.py");
  const two = ["cell-api/README.md", "cell-panel/README.md"].map(entry); assert.deepEqual(search(two, "readme api"), ["cell-api/README.md"]); assert.deepEqual(search(two, "api readme"), ["cell-api/README.md"]);
});

test("the address of a server", () => {
  assert.equal(addressIn("  Local:   http://localhost:5173/"), "http://localhost:5173/"); assert.equal(addressIn("Running on http://0.0.0.0:8000."), "http://localhost:8000"); assert.equal(addressIn("see https://example.com"), "");
  assert.equal(portIn("cell-api on 8080"), 8080); assert.equal(portIn("Listening on port 3000"), 3000); assert.equal(portIn("ready in 1234 ms"), 0); assert.equal(portIn("Port 5173 is in use, trying another one..."), 0);
  assert.equal(localUrl("3000"), "http://localhost:3000/"); assert.equal(localUrl("http://example.com"), ""); assert.equal(localUrl("file:///etc"), "");
});

test("of several apps in folders the web page comes first, the server last", () => {
  const { below } = require("../apps"), of = (l) => { const r = tmp(); for (const [n, more] of Object.entries(l)) put(r, `${n}/package.json`, JSON.stringify({ scripts: { dev: "x" }, ...more })); return below(r).map((x) => x.name); };
  assert.deepEqual(of({ api: {}, docs: {}, web: {} }), ["web", "docs", "api"]); assert.deepEqual(of({ backend: {}, dashboard: { devDependencies: { vite: "7" } }, frontend: {} }), ["dashboard", "frontend", "backend"]);
  assert.deepEqual(of({ "api-client": {}, "shop-server": {}, "shop-ui": {}, zeta: { dependencies: { next: "16" } } }), ["zeta", "shop-ui", "api-client", "shop-server"]); assert.deepEqual(of({ b: {}, a: {} }), ["a", "b"]);
  const many = Object.fromEntries([..."abcdefghijklmn"].map((n) => [n, {}])), l = of({ ...many, web: {} }); assert.equal(l.length, 12); assert.equal(l[0], "web");
});

test("apps in the folders of a repository that has none at its top", async () => {
  const { below } = require("../apps"), top = tmp(), r = path.join(top, "shop"), pkg = (dev, more) => JSON.stringify({ scripts: dev ? { dev } : { build: "x" }, ...more });
  repo(r, { "web/package.json": pkg("node ../server.js"), "api/package.json": pkg("node ../server.js"), "lib/package.json": pkg(""), "report/index.html": "x", "old/package.json": pkg("x"), ".tool/package.json": pkg("x"), "deep/er/package.json": pkg("x"), "desk/package.json": pkg("x", { devDependencies: { electron: "1" } }), "server.js": SERVER, "pnpm-lock.yaml": "", ".gitignore": "/old/\n" });
  put(r, "node_modules/package.json", pkg("x")); put(top, "far/package.json", pkg("x")); if (!WIN) fs.symlinkSync(path.join(top, "far"), path.join(r, "far"));
  assert.deepEqual(below(r).map((x) => [x.name, x.found.cmd]), [["web", "pnpm run dev"], ["api", "pnpm run dev"]]); fs.rmSync(path.join(r, "pnpm-lock.yaml"));
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), list = () => (t.S.apps[id] || []).map((a) => a.id), app = (a) => t.S.apps[id].find((x) => x.id === a); await until(() => list().length); assert.deepEqual(list(), ["shop/web", "shop/api"]); assert.ok(t.S.apps[id].every((a) => a.state === "off"), "nothing starts by itself");
  assert.equal((await t.call("app.start", { project: id, app: "shop/web" })).why, "trust"); await t.call("project.trust", { id, yes: true });
  for (const bad of ["shop/lib", "shop/../far", "shop/far", "shop/web/x", "other/web"]) { assert.equal((await t.call("app.start", { project: id, app: bad })).why, "gone", bad); assert.equal((await t.call("app.set", { project: id, app: bad, set: { cmd: "x" } })).why, "gone", bad); }
  await t.call("app.set", { project: id, app: "shop/web", set: { cmd: "node ../server.js" } }); assert.ok((await t.call("app.start", { project: id, app: "shop/web" })).ok); await until(() => app("shop/web").state === "run", 20000); assert.equal(await (await fetch(app("shop/web").url)).text(), "hello");      // (its own folder is where it runs)
  await t.call("app.set", { project: id, app: "shop", set: { cmd: "node server.js" } }); assert.deepEqual(list(), ["shop", "shop/web"], "his own command for all of it, and what still runs"); await t.call("app.stop", { project: id, app: "shop/web" }); assert.deepEqual(list(), ["shop"]);
  await t.call("app.set", { project: id, app: "shop", set: { cmd: "" } }); assert.deepEqual(list(), ["shop/web", "shop/api"]); assert.equal(app("shop/web").cmd, "node ../server.js"); await t.h.close();
});

test("an app starts, shows its address, stops with its whole group; a broken one crashes", async () => {
  const top = tmp(), r = path.join(top, "web"), page = path.join(top, "page");
  repo(r, { "package.json": JSON.stringify({ scripts: { dev: "node server.js" } }), "server.js": SERVER }); repo(page, { "index.html": "<h1>One</h1>", ".env": "K=1" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r, page] }), app = (a) => t.S.apps[id]?.find((x) => x.id === a);
  await until(() => app("web") && app("page")); assert.equal(app("web").cmd, "npm run dev"); assert.equal(app("web").state, "off");
  for (const a of ["web", "page"]) assert.equal((await t.call("app.start", { project: id, app: a })).why, "trust", a);      // nothing of a folder runs without his yes
  await t.call("project.trust", { id, yes: true });
  assert.ok((await t.call("app.start", { project: id, app: "web" })).ok); await until(() => app("web").state === "run", 20000); const url = app("web").url;
  assert.equal(await (await fetch(url)).text(), "hello"); assert.ok(app("web").out[0].startsWith("$ npm run dev"));
  await t.call("app.stop", { project: id, app: "web" }); assert.equal(app("web").state, "off"); await assert.rejects(fetch(url));
  await t.call("app.start", { project: id, app: "page" }); await until(() => app("page").state === "run"); const at = app("page").url; assert.match(at, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.equal(await (await fetch(at)).text(), "<h1>One</h1>"); for (const bad of [".env", ".git/config", "..%2fweb/server.js", "%2e%2e/web/server.js"]) assert.equal((await fetch(at + bad)).status, 404, bad);
  await t.call("app.set", { project: id, app: "web", set: { cmd: "no-such-program-x" } }); await t.call("app.start", { project: id, app: "web" }); await until(() => app("web").state === "crash"); assert.match(app("web").note, /wasn't found/);
  await t.call("app.set", { project: id, app: "web", set: { cmd: `node -e "console.log(process.env.PYTHONUNBUFFERED + ' for Python')"` } }); await t.call("app.start", { project: id, app: "web" }); await until(() => app("web").out.includes("1 for Python") && app("web").state === "crash");      // a Python server says its address at once
  assert.equal((await t.call("app.set", { project: id, app: "web", set: { url: "http://example.com" } })).why, "url");
  // the host ends: nothing is left running
  await t.call("app.set", { project: id, app: "web", set: { cmd: WIN ? "node server.js" : `node -e '${SERVER.replace(/\\\\u001b\[\d*m/g, "")}' & wait` } }); await t.call("app.start", { project: id, app: "web" }); await until(() => app("web").state === "run", 20000); const last = app("web").url;
  await t.h.close(); await assert.rejects(fetch(last)); await assert.rejects(fetch(at));
});

test("a page served as it is: a file it had that changes is told once, a file it never had isn't", async () => {
  const dir = tmp(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); put(dir, "index.html", "<script src=a.js></script>"); put(dir, "a.js", "1"); put(dir, "b.js", "1"); let n = 0; const s = await require("../static").serveFolder(dir, () => {}, () => n++, 40);
  try { for (const f of ["", "a.js"]) await (await fetch(s.url + f)).text(); await wait(120); assert.equal(n, 0); put(dir, "b.js", "22"); await wait(120); assert.equal(n, 0); put(dir, "a.js", "22"); await wait(150); assert.equal(n, 1); fs.rmSync(path.join(dir, "a.js")); await wait(100); assert.equal(n, 1, "taken away for a moment"); put(dir, "a.js", "333"); await wait(150); assert.equal(n, 2); } finally { s.close(); }
});

test("Run beside a command: to the terminal of its Code, also when that only starts now; for another machine it only stands there", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1" }); const t = await start(), { id } = await t.call("project.add", { folders: [r] }), B = t.P.bridge, run = (cmd) => t.call("code.run", { project: id, cmd }).then((x) => x || {}, (e) => ({ why: e.why || e.message }));
  assert.ok(!(await run("git switch x\r\ngit stash pop\n")).wait); assert.ok(t.events.some(([n]) => n === "code.open")); const br = fakeBridge(t.data, id), got = () => br.got.filter((m) => m.name === "terminal").map((m) => m.args); await until(() => got().length === 1); assert.deepEqual(got()[0], { repo: "r", cmd: "git switch x\ngit stash pop", run: true });
  await run("npm test"); await until(() => got().length === 2); assert.equal((await run("ssh cell-robot.invalid reboot")).wait, true); await until(() => got().length === 3); assert.equal(got()[2].run, false);
  for (const c of ["ls\nssh cell-robot.invalid x", "ls\u001b[A", "  "]) assert.ok((await run(c)).why, c); await new Promise((r) => setTimeout(r, 50)); assert.equal(got().length, 3); br.end();
});
test("the bridge: token, dirty and save, drafts, a lost one comes back", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1", ".env": "K" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), B = t.P.bridge, fired = [];
  for (const n of ["bridge:saved", "bridge:dirty"]) t.h.ctx.on(n, (x) => fired.push([n, x]));
  if (!WIN) assert.equal(fs.statSync(path.join(t.data, "bridge.json")).mode & 0o777, 0o600);      // (Windows has no such rights: his profile folder is his alone, and the token counts)
  if (!WIN) assert.equal(fs.statSync(JSON.parse(fs.readFileSync(path.join(t.data, "bridge.json"))).socket).mode & 0o777, 0o600);
  const wrong = fakeBridge(t.data, id, "guess"); await until(() => wrong.closed()); assert.ok(!B.connected(id));
  await t.call("files.open", { project: id, path: "r/a.py", line: 3 }); assert.ok(t.events.some(([n]) => n === "code.open"));
  const br = fakeBridge(t.data, id); await until(() => B.connected(id)); assert.equal(t.S.bridge[id], true); await until(() => br.got.some((m) => m.name === "open" && m.args.line === 3));
  br.send("dirty", { paths: ["r/a.py"] }); await until(() => B.dirty(id).has("r/a.py"));
  const saving = B.save(id, [path.join(r, "a.py")]); const m = await until(() => br.got.find((x) => x.name === "save")); assert.deepEqual(m.args.paths, ["r/a.py"]); br.send("done", { r: m.args.r, ok: true }); assert.equal(await saving, true);
  assert.equal(await B.save(id, [path.join(r, "b.py")]), true);
  br.send("saved", { path: "r/a.py" }); await until(() => fired.some(([n]) => n === "bridge:saved"));
  br.send("editor", { path: "r/.env", line: 1, text: "K" }); await until(() => B.editor(id)); assert.equal(B.editor(id).text, undefined);
  br.send("draft", { text: "Why?", chips: [{ k: "lines", t: "a.py 1", data: { path: "r/a.py", text: "1" } }, { k: "lines", t: ".env 1", data: { path: "r/.env", text: "K" } }] });
  br.send("draft", { text: "And this." }); br.send("chat.send", { id: "x", text: "do it" }); br.send("editor", { nonsense: 1 });
  const c = await until(() => t.h.ctx.chats.all().find((c) => c.project === id)); await until(() => t.h.ctx.chats.get(c.id).draft.text.includes("And this."));
  const d = t.h.ctx.chats.get(c.id).draft; assert.equal(d.text, "Why?\nAnd this."); assert.deepEqual(d.chips.map((x) => x.data.text), ["1", undefined]); assert.equal(t.h.ctx.chats.get(c.id).items.length, 0);
  br.send("ui.end", { a: 7 }); await until(() => t.events.some(([n, x]) => n === "bridge.ui.end" && x.a === 7 && x.project === id));      // the editor doesn't wait for this answer any more
  br.send("focusChat", {}); br.send("review", { path: "r/a.py" }); await until(() => t.events.some(([n, x]) => n === "go" && x.to === "review" && x.path === "r/a.py" && x.chat === c.id)); assert.ok(t.events.filter(([n, x]) => n === "go" && x.to === "box").length >= 3);
  assert.ok(B.send(id, "marks", { files: { "r/a.py": { add: [[1, 1]], rem: [] } } })); assert.throws(() => B.send(id, "nothing", {}));
  br.end(); await until(() => !B.connected(id)); assert.equal(t.S.bridge[id], undefined); assert.equal(B.dirty(id).size, 0);
  const again = fakeBridge(t.data, id); await until(() => again.got.some((x) => x.name === "marks"));
  await t.h.close(); await until(() => again.closed()); assert.ok(!fs.existsSync(path.join(t.data, "bridge.json")));
});

test("the workspace file has the project's name, and keeps it once its Code was open", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { a: "1" }); const t = await start(), { id } = await t.call("project.add", { folders: [r], name: "Weld: cell/1" }), ws = () => t.P.get(id).workspace;
  assert.equal(ws(), path.join(t.data, "workspaces", id, "Weld- cell-1.code-workspace")); assert.ok(fs.existsSync(ws()));
  await t.call("project.set", { id, set: { name: "Two" } }); assert.equal(path.basename(ws()), "Two.code-workspace"); assert.deepEqual(fs.readdirSync(path.dirname(ws())), ["Two.code-workspace"]);
  const br = fakeBridge(t.data, id); await until(() => t.P.get(id).opened); br.end();
  await t.call("project.set", { id, set: { name: "Three" } }); assert.equal(path.basename(ws()), "Two.code-workspace"); await t.h.close();
  const u = await start(t.data), file = u.P.get(id).workspace, read = () => JSON.parse(fs.readFileSync(file)).settings; assert.equal(path.basename(file), "Two.code-workspace");
  assert.equal(read()["kural.name"], "Three"); await u.call("project.set", { id, set: { name: "  " } }); assert.equal(u.P.get(id).name, "Three");
  await u.call("project.set", { id, set: { name: "Two" } }); assert.equal(read()["kural.name"], undefined, "the file says it already"); await u.h.close();
});

test("Source Control shows every repository: the single one Kural wrote goes once, his own stays", async () => {
  const top = tmp(); for (const n of ["a", "b"]) repo(path.join(top, "x", n), { f: "1" }); const t = await start(), { id } = await t.call("project.add", { folders: [path.join(top, "x")] }), file = t.P.get(id).workspace; await t.h.close();
  const key = "scm.repositories.selectionMode", edit = (f) => { const w = JSON.parse(fs.readFileSync(file)); f(w.settings); fs.writeFileSync(file, JSON.stringify(w)); }, read = () => JSON.parse(fs.readFileSync(file)).settings;
  edit((s) => { delete s["kural.scm"]; s[key] = "single"; }); let u = await start(t.data); assert.equal(read()[key], undefined); await u.h.close();
  edit((s) => { s[key] = "single"; }); u = await start(t.data); assert.equal(read()[key], "single"); await u.h.close();
});

test("an app left behind by a killed host is stopped at the next start, and only that one", async () => {
  const top = tmp(), r = path.join(top, "web"), data = tmp(); repo(r, { "server.js": SERVER });
  const script = `require(${JSON.stringify(require.resolve("../../host"))}).createHost({data:${JSON.stringify(data)},areas:["projects"]}).then(async(h)=>{const {id}=await h.handlers["project.add"]({folders:[${JSON.stringify(r)}]});await h.handlers["project.trust"]({id,yes:true});await h.handlers["app.set"]({project:id,app:"web",set:{cmd:"node server.js"}});await h.handlers["app.start"]({project:id,app:"web"});setInterval(()=>{const a=h.ctx.S.apps[id]?.[0];if(a?.state==="run")console.log(a.url)},200)})`;
  const { spawn } = require("child_process"), host = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "inherit"] });
  const url = await new Promise((done) => host.stdout.once("data", (d) => done(String(d).split("\n")[0])));
  const ledger = path.join(data, "apps-running.json"); await until(() => { try { return Object.values(JSON.parse(fs.readFileSync(ledger))).some((x) => x.command.includes("server.js") && !/cmd\.exe/i.test(x.command)); } catch { return false; } }, 30000);      // (on Windows the cmd.exe of an app ends with the host: what it started has to be in the list)
  await new Promise((done) => { host.once("exit", done); host.kill("SIGKILL"); });
  // somebody else's process under a number in the list stays
  const other = spawn(process.execPath, ["-e", "setTimeout(()=>{},30000)"], { detached: true, stdio: "ignore" }), list = JSON.parse(fs.readFileSync(ledger)); list[other.pid] = { started: "another", command: "node" }; fs.writeFileSync(ledger, JSON.stringify(list));
  const t = await start(data); await assert.rejects(fetch(url)); assert.equal(other.exitCode, null); assert.doesNotThrow(() => process.kill(other.pid, 0)); assert.deepEqual(JSON.parse(fs.readFileSync(ledger)), {});
  other.kill(); await t.h.close();
});

test("the list of running apps can't be opened: Kural starts, writes nothing over it, and stops what was left behind once it can", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (x) => {
  const data = tmp(), ledger = path.join(data, "apps-running.json"), { spawn } = require("child_process"), app = spawn("sleep", ["60"], { detached: true, stdio: "ignore" }); x.after(() => { try { app.kill("SIGKILL"); } catch { /* gone */ } });
  fs.writeFileSync(ledger, JSON.stringify({ [app.pid]: await require("../apps").identity(app.pid) })); fs.chmodSync(ledger, 0);
  const t = await start(data), top = tmp(), r = path.join(top, "web"); repo(r, { "server.js": SERVER }); const { id } = await t.call("project.add", { folders: [r] }); await t.call("project.trust", { id, yes: true }); await t.call("app.set", { project: id, app: "web", set: { cmd: "node server.js" } }); await t.call("app.start", { project: id, app: "web" }); await until(() => t.S.apps[id]?.[0]?.state === "run"); const { url } = t.S.apps[id][0]; assert.equal(app.signalCode, null);
  fs.chmodSync(ledger, 0o600); assert.ok(JSON.parse(fs.readFileSync(ledger))[app.pid], "written over"); await until(() => app.signalCode === "SIGTERM"); await until(() => { const l = Object.values(JSON.parse(fs.readFileSync(ledger))); return l.length === 1 && l[0].command.includes("server.js"); }); assert.equal(await (await fetch(url)).text(), "hello", "his new one goes on"); await t.h.close(); assert.deepEqual(JSON.parse(fs.readFileSync(ledger)), {});
});
test("trust: nothing is answered for him, one answer per real folder, and Git runs nothing of an untrusted one", async () => {
  const top = tmp(), r = path.join(top, "zip"), other = path.join(top, "other"), marker = path.join(top, "ran"); repo(r, { "a.c": "x\n", ".gitattributes": "*.c filter=x\n" }); repo(other, { b: "1" });
  git(r, "config", "filter.x.clean", `sh -c 'echo ran >> ${sh(marker)}; cat'`); const touch = () => fs.utimesSync(path.join(r, "a.c"), new Date(), new Date(Date.now() + Math.random() * 1e7)); touch();
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), x = () => t.P.get(id).repos[0];
  await until(() => x().branch === "main"); touch(); await t.P.refresh(id); assert.equal(x().trust, ""); assert.ok(!fs.existsSync(marker), "a filter of an unpacked folder ran");
  assert.ok((await t.P.quietGit(r)).includes("filter.x.clean="));
  await t.call("project.trust", { id, yes: false }); assert.equal(x().trust, "no"); assert.equal(x().access, "context", "no trust: context only"); touch(); await t.P.refresh(id); assert.ok(!fs.existsSync(marker));
  // the folder that is new in the project has no answer; answering then is only for it
  await t.call("project.addRepo", { id, folder: other }); assert.equal(t.P.get(id).repos[1].trust, ""); await t.call("project.trust", { id, yes: true }); assert.deepEqual(t.P.get(id).repos.map((y) => y.trust), ["no", "yes"]);
  // the same folder in a second project, also through a link, isn't asked again
  fs.symlinkSync(other, path.join(top, "link")); const two = await t.call("project.add", { folders: [path.join(top, "link")] }); assert.equal(t.P.get(two.id).repos[0].trust, "yes");
  await t.call("project.trust", { id, yes: true }); assert.deepEqual(t.P.get(id).repos.map((y) => y.trust), ["yes", "yes"]); touch(); await t.P.refresh(id); assert.ok(fs.existsSync(marker), "a trusted folder is read in full");
  let sets = 0; t.h.ctx?.on("state", (k) => { if (k === "projects") sets++; }); const [one, sec] = t.P.get(id).repos; await t.call("project.trust", { id, yes: false, repo: sec.id }); assert.deepEqual(t.P.get(id).repos.map((y) => y.trust), ["yes", "no"], "one folder"); assert.equal(t.P.get(two.id).repos[0].trust, "no"); assert.equal((await t.call("project.trust", { id, yes: true, repo: "nothing" })).ok, false); assert.equal(t.P.get(id).repos[0].id, one.id); await t.call("project.trust", { id, yes: true, repo: sec.id });
  await t.call("project.trust", { id, yes: false }); assert.equal(t.P.get(two.id).repos[0].trust, "no"); await t.h.close();
  const u = await start(t.data); assert.equal(u.P.get(id).repos[0].trust, "no"); assert.equal(u.P.trust(other), "no"); await u.h.close();
});

test("a folder on a disk that hangs stops nothing: it is away, asked only once, and comes back", async () => {
  const top = tmp(), r = path.join(top, "far"), near = path.join(top, "near"); repo(r, { a: "1" }); repo(near, { b: "1" });
  let hang = false; const held = []; const real = fs.promises.stat;
  const stat = (f) => (hang && f.startsWith(r) ? new Promise((done) => held.push(() => done(real(f)))) : real(f));
  const t = await start(tmp(), { stat, round: 100 }), { id } = await t.call("project.add", { folders: [r, near] }), x = () => t.P.get(id).repos[0];
  await until(() => x().branch === "main"); hang = true;
  await until(() => x().missing, 8000); await new Promise((d) => setTimeout(d, 400)); assert.equal(held.filter(Boolean).length <= 2, true, `asked ${held.length} times`);
  const sync = ["existsSync", "statSync", "realpathSync", "readFileSync", "readdirSync"], was = sync.map((n) => fs[n]), touched = [];
  sync.forEach((n, i) => { fs[n] = Object.assign((f, ...a) => { if (String(f).startsWith(r)) touched.push(`${n} ${f}`); return was[i](f, ...a); }, was[i]); });
  try {
    assert.equal((await t.call("files.read", { project: id, path: "far/a" })).why, "missing"); assert.equal((await t.call("files.read", { project: id, path: "near/b" })).text, "1");
    assert.deepEqual(t.P.rel(path.join(near, "b")).path, "near/b"); assert.equal((await t.call("files.find", { project: id, q: "b" })).list[0], "near/b");
    await t.P.refresh(id); await new Promise((d) => setTimeout(d, 400));
  } finally { sync.forEach((n, i) => { fs[n] = was[i]; }); }
  assert.deepEqual(touched, []);
  hang = false; held.splice(0).forEach((f) => f()); await until(() => !x().missing); await t.h.close();
});

test("a start with a project on a drive that doesn't answer: not one read there, and the project opens when the drive is back", { skip: process.platform === "win32" }, async () => {
  const top = path.join(tmp(), "far"), data = tmp(), real = fs.promises.stat; repo(top, { a: "1" }); put(top, ".git/refs/remotes/origin/HEAD", "ref: refs/remotes/origin/trunk\n"); let t = await start(data); const { id } = await t.call("project.add", { folders: [top] }); await until(() => t.P.get(id).repos[0].branch); await t.h.close();
  let hang = true; const read = [], held = [], was = fs.readFileSync; fs.readFileSync = (f, ...a) => { if (hang && String(f).startsWith(top)) read.push(f); return was(f, ...a); };
  try { t = await start(data, { stat: (f) => (hang && String(f).startsWith(top) ? new Promise((r) => held.push(() => r(real(f)))) : real(f)), round: 100 }); assert.equal(t.P.get(id).repos[0].missing, true); await t.call("project.set", { id, set: { closed: true } }); await t.call("project.set", { id, set: { closed: false } }); assert.deepEqual(read, []); } finally { fs.readFileSync = was; }
  hang = false; held.splice(0).forEach((f) => f()); await until(() => !t.P.get(id).repos[0].missing); await t.h.close();
});
test("a folder of several repositories on a disk that hangs: its list isn't read again and again, and Try again answers", async () => {
  const top = path.join(tmp(), "cell"); repo(path.join(top, "a"), { a: "1" }); repo(path.join(top, "b"), { b: "1" }); put(top, "notes.txt", "x"); let hang = false, read = 0; const real = fs.promises.stat, dir = fs.promises.readdir;
  const t = await start(tmp(), { stat: (f) => (hang && f.startsWith(top) ? new Promise(() => {}) : real(f)), round: 100 }), { id } = await t.call("project.add", { folders: [top] }); await until(() => t.P.get(id).beside?.files.length); assert.deepEqual(await t.call("project.look", { id }), { ok: true, there: true });
  fs.promises.readdir = (f, ...a) => { if (hang && String(f) === top) { read++; return new Promise(() => {}); } return dir(f, ...a); };
  try { hang = true; await until(() => t.P.get(id).repos.every((r) => r.missing), 8000); read = 0; assert.deepEqual(await t.call("project.look", { id }), { ok: true, there: false }); assert.equal(read, 0, "a file thread for each"); } finally { fs.promises.readdir = dir; } await t.h.close();
});

test("a repository made later, and one that was made anew, are followed again", async () => {
  const top = tmp(), r = path.join(top, "r"); put(r, "a", "1"); const t = await start(tmp(), { round: 100 }), { id } = await t.call("project.add", { folders: [r] }), x = () => t.P.get(id).repos[0];
  assert.equal(x().git, false); git(r, "init", "-q", "-b", "main"); git(r, "add", "-A"); git(r, "commit", "-qm", "first"); await until(() => x().git && x().branch === "main");
  git(r, "checkout", "-qb", "one"); await until(() => x().branch === "one");
  const copy = path.join(top, "copy"); fs.cpSync(r, copy, { recursive: true }); fs.rmSync(r, { recursive: true }); fs.renameSync(copy, r);      // cloned again, faster than a round
  await new Promise((d) => setTimeout(d, 1000)); git(r, "checkout", "-qb", "two"); await until(() => x().branch === "two");
  move(r, copy); await until(() => x().missing); fs.cpSync(copy, r, { recursive: true }); await until(() => !x().missing); await new Promise((d) => setTimeout(d, 500));
  git(r, "checkout", "-qb", "three"); await until(() => x().branch === "three"); await t.h.close();
});

test("the bridge: a long first place in the same piece as the hello is taken; an endless line before it is not", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1" }); const t = await start(), { id } = await t.call("project.add", { folders: [r] }), B = t.P.bridge;
  const info = JSON.parse(fs.readFileSync(path.join(t.data, "bridge.json"))), line = (name, args) => JSON.stringify({ name, args }) + "\n";
  const s = net.connect(info.socket); s.on("error", () => {}); let closed = false; s.on("close", () => { closed = true; });
  s.write(line("hello", { token: info.token, project: id, pid: 1 }) + line("editor", { path: "r/a.py", line: 1, text: "x".repeat(8000) }));
  await until(() => B.editor(id)?.text.length === 8000); assert.ok(!closed); s.destroy();
  for (const big of ["x".repeat(5000), line("hello", { token: "x".repeat(5000), project: id, pid: 1 })]) { const e = net.connect(info.socket); e.on("error", () => {}); let gone = false; e.on("close", () => { gone = true; }); e.write(big); await until(() => gone, 3000); }
  await t.h.close();
});

test("the open file reaches the page, a secret one by its name only; the marked lines are given for that marking only; the same chip is added once", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1\n2\n3\n", ".env": "K" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), br = fakeBridge(t.data, id), said = () => t.events.filter(([n]) => n === "editor").map(([, a]) => a);
  await until(() => t.P.bridge.connected(id));
  br.send("editor", { path: "r/a.py", line: 2, from: 1, to: 2, text: "1\n2" }); await until(() => said().length === 1);
  assert.deepEqual(said()[0], { project: id, path: "r/a.py", from: 1, to: 2 });
  assert.equal(t.P.marked(id, "r/a.py", 1, 2), "1\n2"); assert.equal(t.P.marked(id, "r/a.py", 2, 3), ""); assert.equal(t.P.marked(id, "r/a.py"), "");
  await t.call("app.hello", {}); await until(() => said().length === 2);
  br.send("editor", { path: "r/.env", line: 1, from: 1, to: 1, text: "K" }); await until(() => said().length === 3);
  assert.deepEqual(said()[2], { project: id, path: "r/.env", off: true }); assert.equal(t.P.marked(id, "r/.env", 1, 1), "");
  br.send("editor", {}); await until(() => said().length === 4); assert.deepEqual(said()[3], { project: id });
  br.send("editor", { path: "r/a.py", line: 1 }); await until(() => said().length === 5); br.end(); await until(() => said().length === 6); assert.deepEqual(said()[5], { project: id });

  const again = fakeBridge(t.data, id); await until(() => t.P.bridge.connected(id));
  const fix = { text: "Fix this.", chips: [{ k: "lines", t: "a.py 1-3", data: { path: "r/a.py", from: 1, to: 3, text: "1" } }] }, gos = () => t.events.filter(([n, x]) => n === "go" && x.to === "box").length;
  again.send("draft", fix); again.send("draft", fix); await until(() => gos() === 2);
  const d = t.h.ctx.chats.get(t.h.ctx.chats.all()[0].id).draft; assert.equal(d.text, "Fix this."); assert.equal(d.chips.length, 1);
  again.end(); await t.h.close();
});

test("going to Code after a chat changed a file opens it at the first changed line, once", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1\n2\n3\n" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), br = fakeBridge(t.data, id); await until(() => t.P.bridge.connected(id));
  const chat = t.h.ctx.chats.create({ project: id });
  t.h.ctx.areas.changes = { handlers: { "changes.of": async () => ({ files: [{ path: "r/a.py" }] }), "changes.diff": async () => ({ before: "1\n2\n3\n", after: "1\n2\nx\n" }) } };
  t.h.ctx.fire("chat:idle", chat.id, "done", [["r/a.py", 1, 1]]);
  await t.call("project.set", { id, set: { lastPage: "code" } }); await until(() => br.got.some((m) => m.name === "open"));
  assert.deepEqual(br.got.find((m) => m.name === "open").args, { path: "r/a.py", line: 3, self: true });
  await t.call("project.set", { id, set: { lastPage: "code" } }); assert.equal(br.got.filter((m) => m.name === "open").length, 1);
  t.h.ctx.fire("chat:idle", chat.id); await t.call("project.set", { id, set: { lastPage: "code" } }); await new Promise((r) => setTimeout(r, 100));      // an answer that changed nothing
  assert.equal(br.got.filter((m) => m.name === "open").length, 1);
  // his own edit of a file the chat changed earlier is no news; of two files the one this answer changed opens
  t.h.ctx.areas.changes = { handlers: { "changes.of": async () => ({ files: [{ path: "r/a.py" }, { path: "r/z.py" }] }), "changes.diff": async () => ({ before: "1\n", after: "his\n" }) } }; const code = async (files) => { t.h.ctx.fire("chat:idle", chat.id, "done", files); await t.call("project.set", { id, set: { lastPage: "chat" } }); await t.call("project.set", { id, set: { lastPage: "code" } }); await new Promise((r) => setTimeout(r, 100)); return br.got.filter((m) => m.name === "open").map((m) => m.args.path); };
  assert.deepEqual(await code([]), ["r/a.py"]); assert.deepEqual(await code([["r/z.py", 1, 0]]), ["r/a.py", "r/z.py"]);
  br.end(); await t.h.close();
});

test("the change that takes its time never opens over the file he has chosen or typed in since", async () => {
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1\n", "b.py": "1\n" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), br = fakeBridge(t.data, id); await until(() => t.P.bridge.connected(id)); const chat = t.h.ctx.chats.create({ project: id }), nap = (ms) => new Promise((r) => setTimeout(r, ms)), opened = () => br.got.filter((m) => m.name === "open").map((m) => m.args.path);
  let ms = 150, n = 0; t.h.ctx.areas.changes = { handlers: { "changes.of": async () => { await nap(ms); return { files: [{ path: "r/a.py" }] }; }, "changes.diff": async () => ({ before: "1\n", after: `${++n}x\n` }) } };
  const go = async (then) => { t.h.ctx.fire("chat:idle", chat.id, "done", [["r/a.py", 1, 1]]); await t.call("project.set", { id, set: { lastPage: "code" } }); await nap(50); await then?.(); await nap(ms + 100); }; br.send("editor", { path: "r/b.py", line: 1 }); await until(() => t.P.bridge.editor(id));
  await go(() => t.call("files.open", { project: id, path: "r/b.py" })); await go(() => br.send("editor", { path: "r/b.py", line: 2 })); await go(() => br.send("editor", { path: "r/a.py", line: 1 })); await go(() => br.send("dirty", { paths: ["r/b.py"] })); assert.deepEqual(opened(), ["r/b.py"], "only his own");
  await go(() => t.call("project.set", { id, set: { lastPage: "chat" } })); assert.equal(opened().length, 1, "he left"); await t.call("project.set", { id, set: { lastPage: "code" } }); await nap(250); assert.deepEqual(opened(), ["r/b.py", "r/a.py"], "and came back");
  ms = 700; await go(); assert.equal(opened().length, 2, "too late"); ms = 10; await go(); assert.equal(opened().length, 3); br.end(); await t.h.close();
});

test("a taken port: the app moves to the next one when its command can, else one plain sentence and no stack", async (test_) => {
  delete process.env.PORT;
  const taken = require("http").createServer(); await new Promise((r) => taken.listen(0, "127.0.0.1", r)); const port = taken.address().port;
  const server = (p) => `require("http").createServer().listen(${p},"127.0.0.1",function(){console.log("on http://localhost:"+this.address().port+"/")})`;
  const top = tmp(), can = path.join(top, "can"), cannot = path.join(top, "cannot"), slow = path.join(top, "slow");
  repo(can, { "s.js": server(`process.env.PORT||${port}`), "package.json": '{"scripts":{"start":"node s.js"}}' }); repo(cannot, { "s.js": server(port), "package.json": '{"scripts":{"start":"node s.js"}}' });
  // (it says so and ends only a second later, as npm on Windows does: what answers there meanwhile is the other program)
  repo(slow, { "s.js": server(`process.env.PORT||${port}`).replace(".listen(", '.on("error",(e)=>{console.error(e);setTimeout(()=>process.exit(1),1500)}).listen('), "package.json": '{"scripts":{"start":"node s.js"}}' });
  const t = await start(), { id } = await t.call("project.add", { folders: [can, cannot, slow] }); await t.call("project.trust", { id, yes: true });
  test_.after(async () => { taken.close(); await t.h.close(); });      // also after a failure: nothing may stay running
  const app = (n) => (t.S.apps[id] || []).find((a) => a.id === n);
  for (const n of ["can", "slow"]) { await t.call("app.start", { project: id, app: n }); await until(() => app(n)?.state === "run", 15000); assert.match(app(n).note, new RegExp(`^Port ${port} was taken, so it runs on \\d+\\.$`), n); assert.ok(!app(n).url.includes(`:${port}/`)); await t.call("app.stop", { project: id, app: n }); }
  await t.call("app.start", { project: id, app: "cannot" }); await until(() => app("cannot")?.state === "crash", 15000);
  assert.equal(app("cannot").note, `Port ${port} is already used by another program. Stop that program, then start again.`); assert.ok(app("cannot").out.length === 2);
});

test("an app that ends and leaves a program holding its output is seen as ended, and that program is stopped", async (test_) => {
  const top = tmp(), r = path.join(top, "left"); repo(r, { "s.js": `require("child_process").spawn(process.execPath,["-e","setTimeout(()=>{},20000)"],{stdio:"inherit"}).unref(); setTimeout(()=>process.exit(3),200)`, "package.json": '{"scripts":{"start":"node s.js"}}' });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }); test_.after(() => t.h.close());
  await t.call("project.trust", { id, yes: true }); await t.call("app.start", { project: id, app: "left" });
  await until(() => (t.S.apps[id] || [])[0]?.state === "crash", 6000);
});

test("2D10: a folder that was moved is found again, only the same repository, and others that moved with it come along", async () => {
  const top = tmp(), was = path.join(top, "work"), now = path.join(top, "moved"), [a, b, c] = ["api", "panel", "docs"].map((n) => path.join(was, n)); repo(a, { x: "1" }); repo(b, { y: "1" }); fs.mkdirSync(c, { recursive: true }); put(c, "z", "1"); git(b, "remote", "add", "origin", "https://mira@example.com/cell/panel.git");
  const t = await start(tmp(), { round: 100 }), { id } = await t.call("project.add", { folders: [a, b, c] }), of = (n) => t.P.get(id).repos.find((r) => r.id === n), find = (n, dir) => t.call("repo.find", { id, repo: n, dir }); await t.call("project.trust", { id, yes: true }); await t.call("project.set", { id, set: { repos: [{ id: "api", access: "ask" }] } }); await until(() => of("api").head && of("panel").home);
  assert.deepEqual((({ why, t: s }) => [why, s])(await find("api", a)), ["there", "api is where it was."]); assert.equal((await find("api", b)).why, "in");
  move(was, now); await until(() => ["api", "panel", "docs"].every((n) => of(n).missing)); const other = path.join(top, "other"), clone = path.join(top, "clone"); repo(other, { x: "1", q: "other" });
  assert.deepEqual((({ why, t: s }) => [why, s])(await find("api", other)), ["other", "other is not the same repository as api."]); assert.equal((await find("api", path.join(top, "nowhere"))).why, "missing"); assert.equal((await find("docs", other)).why, "other"); assert.equal(of("api").missing, true);
  assert.equal((await find("api", path.join(now, "api"))).ok, true); assert.deepEqual(["api", "panel", "docs"].map((n) => [of(n).dir, of(n).missing]), ["api", "panel", "docs"].map((n) => [path.join(now, n), false])); assert.equal(of("api").access, "ask"); assert.equal(of("api").trust, "", "a new place: he is asked again");
  { const br = fakeBridge(t.data, id), told = () => br.got.find((m) => m.name === "moved"); await until(told); const { list } = told().args; assert.deepEqual(list.map((m) => [m.from, m.to]), ["api", "panel", "docs"].map((n) => [path.join(was, n), path.join(now, n)])); br.send("moved", { list }); await until(() => !t.P.get(id).moved); br.end(); }
  await until(() => of("api").branch === "main");
  const ws = JSON.parse(fs.readFileSync(t.P.get(id).workspace)); assert.deepEqual(ws.folders.map((f) => f.path), ["api", "panel", "docs"].map((n) => path.join(now, n))); assert.equal((await t.call("files.read", { project: id, path: "api/x" })).text, "1"); put(path.join(now, "api"), "x", "2"); git(path.join(now, "api"), "commit", "-qam", "two"); await until(() => of("api").head === git(path.join(now, "api"), "rev-parse", "HEAD").trim());
  // a fresh copy from the same server, without Kural's last commit, under another spelling of the address
  put(path.join(now, "panel"), "y", "2"); git(path.join(now, "panel"), "commit", "-qam", "only here"); await until(() => of("panel").head === git(path.join(now, "panel"), "rev-parse", "HEAD").trim()); fs.rmSync(path.join(now, "panel"), { recursive: true }); await until(() => of("panel").missing); repo(clone, { y: "9" }); assert.equal((await find("panel", clone)).why, "other"); git(clone, "remote", "add", "origin", "git@example.com:cell/panel"); assert.equal((await find("panel", clone)).ok, true); assert.equal((await find("panel", clone)).why, "there"); await t.h.close();
});
test("3D8, 3B8: an older copy without the chats' branch is asked about first; Find it works again later; every page shows the folder's name, the id stays", async () => {
  const top = tmp(), a = path.join(top, "cell-panel"), old = path.join(top, "old-copy"), t = await start(tmp(), { round: 100 }); repo(a, { x: "1" }); execFileSync("git", ["clone", "-q", a, old]);
  const { id } = await t.call("project.add", { folders: [a] }), r = () => t.P.get(id).repos[0], find = (dir, force) => t.call("repo.find", { id, repo: "cell-panel", dir, ...(force ? { force } : {}) }), ch = t.h.ctx.areas.changes ||= {}, known = () => { ch.commitsOf = () => [git(a, "rev-parse", "main").trim()]; ch.lacks = async (p, n, dir) => (dir === old ? "feature/x isn’t" : ""); }; known(); assert.deepEqual([r().id, r().name], ["cell-panel", "cell-panel"]);
  let e = await find(old); assert.deepEqual([e.why, e.t], ["ask", "feature/x isn’t in this folder. Use it anyway?"]); assert.equal(r().dir, a); assert.equal((await find(a)).why, "there"); assert.equal((await find(old, true)).ok, true); assert.deepEqual([r().id, r().name, r().dir, r().missing], ["cell-panel", "old-copy", old, false]);
  assert.equal(JSON.parse(fs.readFileSync(t.P.get(id).workspace)).folders[0].name, "old-copy"); assert.equal((await find(a)).ok, true, "back again, although nothing is missing"); assert.equal(r().name, "cell-panel"); await t.h.close();
});

test("words from the editor reach the page's box: the host's number and the page's rule, together", async () => {
  const { createDrafts, takes } = await import("../../../ui/src/core/drafts.js");
  const top = tmp(), r = path.join(top, "r"); repo(r, { "a.py": "1\n" });
  const t = await start(), { id } = await t.call("project.add", { folders: [r] }), br = fakeBridge(t.data, id); await until(() => t.P.bridge.connected(id));
  const c = t.h.ctx.chats.create({ project: id }), page = { dn: 0, draft: { text: "", chips: [] } };
  const drafts = createDrafts({ send: async () => ({}), num: () => page.dn }); let seen = 0;
  const read = () => { for (const [, a] of t.events.slice(seen)) if (a?.id === c.id && a.e?.k === "chat" && a.e.set.draft && takes(page, a.e.set)) { drafts.newer(c.id, a.e.set.draft); page.dn = a.e.set.dn; page.draft = a.e.set.draft; } seen = t.events.length; };
  br.send("draft", { text: "First", chips: [{ k: "lines", t: "a.py 1", data: { path: "r/a.py", text: "1" } }] });
  await until(() => { read(); return page.draft.chips.length === 1; });
  br.send("draft", { text: "Second", chips: [{ k: "lines", t: "a.py 2", data: { path: "r/a.py", from: 2, text: "2" } }] });
  await until(() => { read(); return page.draft.chips.length === 2; }); assert.equal(page.draft.text, "First\nSecond");
  br.end(); await t.h.close();
});

test("a folder that is a project opens that project; what lies beside several repos is said", async () => {
  const top = tmp(), folder = path.join(top, "mixed"); repo(path.join(folder, "a"), { "x.txt": "1\n" }); repo(path.join(folder, "b"), { "y.txt": "1\n" }); fs.writeFileSync(path.join(folder, "compose.yml"), "x\n");
  const t = await start(), { id } = await t.call("project.add", { folders: [folder] });
  assert.equal((await t.call("project.add", { folders: [folder] })).id, id); assert.equal(t.h.ctx.S.projects.length, 1);
  await until(() => t.P.get(id).beside); assert.deepEqual(t.P.get(id).beside, { files: ["compose.yml"], repos: [] });
  await t.h.close();
});

test("several folders make one project named after the folder they share; a repo nobody was asked about waits outside Code", async () => {
  const top = tmp(), a = path.join(top, "shop", "feeder"), b = path.join(top, "shop", "gripper"), c = path.join(top, "other", "belt"); for (const d of [a, b, c]) repo(d, { "x.js": "1\n" });
  const t = await start(), { id } = await t.call("project.add", { folders: [a, b] }), shown = () => JSON.parse(fs.readFileSync(t.P.get(id).workspace)).folders.map((f) => f.name);
  assert.equal(t.P.get(id).name, "shop"); assert.equal((await t.call("project.add", { folders: [b, a] })).id, id);
  await t.call("project.trust", { id, yes: true });
  await t.call("project.addRepo", { id, folder: c }); assert.deepEqual(shown(), ["feeder", "gripper"]);
  await t.call("project.trust", { id, yes: false, repo: "belt" }); assert.deepEqual(shown(), ["feeder", "gripper", "belt"]);
  await t.h.close();
});

test("a repo taken out: the files beside the repos stay findable in Code, the repo is offered again, chats don't read the folder around", async () => {
  const top = tmp(), dir = path.join(top, "pair"); for (const n of ["one", "two", "three"]) repo(path.join(dir, n), { "x.js": "1\n" }); fs.writeFileSync(path.join(dir, "NOTES.md"), "n\n");
  const t = await start(), { id } = await t.call("project.add", { folders: [dir] }), ws = () => JSON.parse(fs.readFileSync(t.P.get(id).workspace)).settings;
  await t.call("project.removeRepo", { id, repo: "two" });
  assert.equal(t.P.get(id).folder, undefined); assert.equal(ws()["kural.folder"], dir); assert.deepEqual(ws()["kural.out"], [path.join(dir, "two")]);
  await until(() => t.P.get(id).beside?.out); assert.deepEqual(t.P.get(id).beside, { files: ["NOTES.md"], repos: [], out: [path.join(dir, "two")] });
  await t.call("project.addRepo", { id, folder: path.join(dir, "two") });
  assert.equal(t.P.get(id).folder, dir); assert.equal(ws()["kural.out"], undefined); await until(() => !t.P.get(id).beside?.out);
  await t.h.close();
});

test("@ finds the files beside the repos, and only those open by their whole path", async () => {
  const top = tmp(), dir = path.join(top, "pair"); for (const n of ["one", "two"]) repo(path.join(dir, n), { "x.js": "1\n" }); fs.writeFileSync(path.join(dir, "NOTES.md"), "n\n"); fs.writeFileSync(path.join(dir, ".env"), "k=1\n");
  const t = await start(), { id } = await t.call("project.add", { folders: [dir] }), find = async (q) => (await t.call("files.find", { project: id, q, max: 8 })).list;
  assert.deepEqual(await find("notes"), [path.join(dir, "NOTES.md")]); assert.deepEqual(await find("env"), []);
  assert.ok((await t.call("files.open", { project: id, path: path.join(dir, "NOTES.md") })).ok); assert.equal((await t.call("files.open", { project: id, path: path.join(dir, ".env") })).ok, false);
  await t.h.close();
});

test("a closed project loses its tab, stays with its folders, and opens again; its colour is kept", async () => {
  const top = tmp(); repo(path.join(top, "shut"), { "main.py": "x" });
  const t = await start(), { id } = await t.call("project.add", { folders: [path.join(top, "shut")] });
  assert.deepEqual(t.S.tabs, [id]); const wf = t.P.get(id).workspace, K = "workbench.colorCustomizations", own = () => JSON.parse(fs.readFileSync(wf, "utf8")).settings;
  { const w = JSON.parse(fs.readFileSync(wf, "utf8")); w.settings[K] = { "editor.foreground": "#eeeeee", "[Kural Light]": { "tab.border": "#111111" } }; fs.writeFileSync(wf, JSON.stringify(w)); }
  await t.call("project.set", { id, set: { tint: 3 } });
  { const c = own()[K]; assert.notEqual(c["[Kural Dark]"]["activityBar.background"], c["[Kural Light]"]["activityBar.background"]); assert.equal(c["[Kural Light]"]["tab.border"], "#111111"); c["activityBar.background"] = c["[Kural Dark]"]["activityBar.background"]; c["activityBar.foreground"] = "#ffffff"; const w = JSON.parse(fs.readFileSync(wf, "utf8")); w.settings[K] = c; fs.writeFileSync(wf, JSON.stringify(w)); }      // as alpha.2 left it
  await t.call("project.set", { id, set: { tint: 0 } }); assert.deepEqual(own()[K], { "editor.foreground": "#eeeeee", "[Kural Light]": { "tab.border": "#111111" } }); await t.call("project.set", { id, set: { tint: 3 } });
  assert.ok((await t.call("project.close", { id })).ok);
  assert.equal(t.P.get(id).closed, true); assert.deepEqual(t.S.tabs, []); assert.equal(t.P.get(id).repos.length, 1); assert.equal(t.P.get(id).tint, 3);
  await t.h.close();
  // a restart keeps it closed
  const again = await start(t.data); assert.equal(again.P.get(id).closed, true);
  await again.call("project.set", { id, set: { off: true } }); assert.equal(again.P.get(id).off, true); assert.equal((await again.call("project.add", { folders: [path.join(top, "shut")] })).id, id, "taken off the list, the folder brings the same project back");
  await again.call("project.set", { id, set: { closed: false, off: false } }); assert.equal(again.P.get(id).closed, false);
  await again.h.close();
});

test("the folder dialog's .git means the repository it belongs to", async () => {
  const top = tmp(); for (const n of ["a", "b"]) repo(path.join(top, n), { "main.py": "x" });
  const t = await start(), { id } = await t.call("project.add", { folders: [path.join(top, "a", ".git")] }); assert.equal(t.P.get(id).name, "a"); assert.deepEqual(t.P.get(id).repos.map((r) => r.dir), [path.join(top, "a")]);
  assert.ok((await t.call("project.addRepo", { id, folder: path.join(top, "b", ".git") })).ok); assert.deepEqual(t.P.get(id).repos.map((r) => r.dir), [path.join(top, "a"), path.join(top, "b")]);
  await t.h.close();
});

test("a folder he said no to and trusts later may be changed again; context only that he chose himself stays", async () => {
  const dir = path.join(tmp(), "r"); repo(dir, { x: "1" }); const t = await start(), { id } = await t.call("project.add", { folders: [dir] }), of = () => t.P.get(id).repos[0], say = (yes) => t.call("project.trust", { id, yes, repo: "r" });
  await say(false); await say(false); assert.equal(of().access, "context"); await say(true); assert.deepEqual([of().trust, of().access, of().was], ["yes", "edit", undefined]);
  await t.call("project.set", { id, set: { repos: [{ id: "r", access: "context" }] } }); await say(false); await say(true); assert.equal(of().access, "context"); await t.h.close();
});
test("Access from the Explorer: the folders' signs go to Code, a trusted folder changes at once, another asks on the page", async () => {
  const top = tmp(), a = path.join(top, "c", "a"), b = path.join(top, "c", "b"); repo(a, { x: "1" }); repo(b, { x: "1" });
  const t = await start(), { id } = await t.call("project.add", { folders: [a, b] }), of = (n) => t.P.get(id).repos.find((r) => r.id === n);
  await t.call("project.trust", { id, yes: true, repo: "a" }); await t.call("project.trust", { id, yes: false, repo: "b" }); assert.equal(of("b").access, "context");
  const br = fakeBridge(t.data, id), last = () => br.got.filter((m) => m.name === "access").at(-1)?.args.folders;
  await until(last); assert.deepEqual(last(), [{ dir: a, access: "edit", trusted: true }, { dir: b, access: "context", trusted: false }]);
  br.send("access", { dir: a, access: "ask" }); await until(() => last()[0].access === "ask"); assert.equal(of("a").access, "ask");
  br.send("access", { dir: b, access: "edit" }); await until(() => t.events.some(([n, x]) => n === "do" && x.name === "access" && x.repo === "b" && x.access === "edit")); assert.equal(of("b").access, "context", "no trust, no change");
  br.send("access", { dir: a, access: "root" }); br.send("access", { dir: top, access: "edit" }); br.send("focusChat", {}); await until(() => t.events.some(([n]) => n === "go")); assert.equal(of("a").access, "ask");
  br.end(); await t.h.close();
});

test("Undo of a folder taken out: its place, name and access are as before, and nothing is asked again", async () => {
  const top = tmp(), dir = path.join(top, "trio"); for (const n of ["one", "two", "three"]) repo(path.join(dir, n), { "x.js": "1\n" });
  const t = await start(), { id } = await t.call("project.add", { folders: [dir] }); await t.call("project.trust", { id, yes: true });
  await t.call("project.set", { id, set: { repos: [{ id: "three", access: "ask" }] } });
  const before = t.P.get(id);
  await t.call("project.removeRepo", { id, repo: "three" });
  assert.ok((await t.call("project.putBack", { id, repo: "three" })).ok);
  const p = t.P.get(id); assert.deepEqual(p.repos.map((r) => [r.id, r.access, r.trust]), before.repos.map((r) => [r.id, r.access, r.trust])); assert.equal(p.repos[1].id, "three"); assert.equal(p.repos[1].access, "ask"); assert.equal(p.folder, dir); assert.deepEqual(p.out, []);
  assert.equal((await t.call("project.putBack", { id, repo: "three" })).ok, false);
  await t.h.close();
});

test("every open project has a tab; what was saved as pins is its order", async () => {
  const top = tmp(); for (const n of ["a", "b", "c"]) repo(path.join(top, n), { "x.js": "1\n" });
  const t = await start(), ids = []; for (const n of ["a", "b", "c"]) ids.push((await t.call("project.add", { folders: [path.join(top, n)] })).id);
  assert.deepEqual(t.S.tabs, ids); await t.h.close();
  const file = path.join(t.data, "state.json"), s = JSON.parse(fs.readFileSync(file)); delete s.tabs; s.pins = [ids[2], ids[0]]; fs.writeFileSync(file, JSON.stringify(s));
  const again = await start(t.data); assert.deepEqual(again.S.tabs, [ids[2], ids[0], ids[1]]); await again.h.close();
  assert.equal(JSON.parse(fs.readFileSync(file)).pins, undefined);
});

test("a closed project is left alone: nothing reads its folder until he opens it, and then what happened there is seen", async () => {
  const top = tmp(), a = path.join(top, "a"), b = path.join(top, "b"), data = tmp(), pkg = { "package.json": JSON.stringify({ scripts: { dev: "vite" } }), "x.txt": "x\n" }; repo(a, pkg); repo(b, pkg);
  const looked = [], real = {}; for (const [o, l] of [[fs, ["statSync", "existsSync", "readFileSync", "readdirSync", "watch", "openSync"]], [fs.promises, ["stat", "readdir", "readFile"]]]) for (const n of l) { const f = o[n]; (real[n] ||= []).push(() => { o[n] = f; }); o[n] = function (p, ...r) { if (String(p).startsWith(b)) looked.push(`${n} ${p}`); return f.call(this, p, ...r); }; }
  try {
    let t = await start(data, { round: 40 }); await t.call("project.add", { folders: [a] }); const { id } = await t.call("project.add", { folders: [b] }), of = () => t.P.get(id).repos[0]; await t.call("project.trust", { id, yes: true }); await until(() => of().branch === "main" && t.S.apps[id]);
    await t.call("project.close", { id }); await until(() => !t.S.apps[id]); await new Promise((r) => setTimeout(r, 200)); looked.length = 0; put(b, "x.txt", "y\n"); await new Promise((r) => setTimeout(r, 300)); assert.deepEqual(looked, []); assert.equal(of().changed, 0); await t.h.close();
    t = await start(data, { round: 40 }); await until(() => t.P.get(t.S.projects[0].id).repos[0].branch === "main"); await new Promise((r) => setTimeout(r, 200)); assert.deepEqual(looked, [], "nor at a start");
    await t.call("project.set", { id, set: { closed: false } }); await until(() => of().changed === 1 && t.S.apps[id]); assert.equal(of().missing, false); git(b, "commit", "-qam", "his"); await until(() => of().changed === 0);
    await t.call("project.close", { id }); fs.renameSync(b, `${b}2`); await t.call("project.set", { id, set: { closed: false } }); await until(() => of().missing); await t.h.close();
  } finally { for (const l of Object.values(real)) for (const f of l) f(); }
});

test("Finder's notes are no files of his; a Mac's way to write an umlaut is Git's; port 5000 there", async () => {
  const { junk } = require("../../core/files"), { nfc } = require("../paths"), { airplay } = require("../apps"), { status } = require("../git"), r = path.join(tmp(), "r"), plain = tmp(); repo(r, { "a.txt": "a" }); put(r, ".DS_Store", "x"); put(r, "src/.DS_Store", "x"); put(plain, "b.txt", "b"); put(plain, "sub/.DS_Store", "x");
  assert.equal((await status(r, { trusted: true })).changed, 0); put(r, "new.txt", "n"); assert.equal((await status(r, { trusted: true })).changed, 1);
  const t = await start(), { id } = await t.call("project.add", { folders: [r, plain] }); assert.deepEqual((await t.call("files.find", { project: id, q: "ds_store" })).list, []); await t.h.close();
  assert.ok(junk("a/._b.txt", "darwin")); assert.ok(!junk("a/._b.txt", "linux")); assert.ok(!junk("a/x.DS_Store"));
  assert.equal(nfc("U\u0308.md", "darwin"), "\u00dc.md"); assert.equal(nfc("U\u0308.md", "linux"), "U\u0308.md"); assert.match(airplay(5000, "darwin"), /AirPlay/); assert.equal(airplay(5000, "linux") + airplay(5173, "darwin"), "");
});
test("a file that came a moment ago is found at once by who waits for the new list (voice), the others get the old one", async () => {
  const dir = tmp(); put(dir, "a.py", ""); const t = await start(), { id } = await t.call("project.add", { folders: [dir] }), now = Date.now, names = (l) => l.map((x) => (typeof x === "string" ? x : x.path || x.p || JSON.stringify(x))).join(); await t.P.index(id);
  put(dir, "timer.py", ""); try { Date.now = () => now() + 60000; assert.match(names(await t.P.index(id, true)), /timer\.py/); } finally { Date.now = now; await t.h.close(); }
});
