// More than one Git, and the PATH of his terminal that comes a moment after the start (the eleventh round: a Mac started from the Dock).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync, execFile } = require("child_process"), makeGuard = require("../guard"), { bash } = require("../find");
const GIT = execFileSync("sh", ["-c", "command -v git"]).toString().trim(), base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-gits-"))), brew = path.join(base, "brew/bin"), conda = path.join(base, "conda/bin"), p = path.join(base, "api"), srv = path.join(base, "srv.git"); test.after(() => fs.rmSync(base, { recursive: true, force: true }));
for (const d of [brew, conda, p]) fs.mkdirSync(d, { recursive: true }); for (const [d, x] of [[brew, "one"], [conda, "two"]]) { fs.copyFileSync(fs.realpathSync(GIT), `${d}/git`); fs.appendFileSync(`${d}/git`, x); fs.chmodSync(`${d}/git`, 0o755); }
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_EXEC_PATH: execFileSync(GIT, ["--exec-path"]).toString().trim() }, G = (d, ...a) => execFileSync(GIT, ["-c", "user.name=T", "-c", "user.email=t@example.com", ...a], { cwd: d, stdio: "pipe", env: ENV }).toString().trim();
G(base, "init", "-q", "--bare", "-b", "main", srv); G(p, "init", "-q", "-b", "main"); fs.writeFileSync(`${p}/a`, "1"); G(p, "add", "."); G(p, "commit", "-qm", "one"); G(p, "remote", "add", "origin", srv); G(p, "push", "-q", "origin", "main"); G(p, "switch", "-qc", "feat/x");
fs.writeFileSync(`${p}/.git/hooks/post-commit`, "#!/bin/sh\ngit push -q origin HEAD:main\n", { mode: 0o755 });
async function guard(t, name, PATH) { const stopped = [], g = makeGuard({ data: path.join(base, name), log() {} }, { ...(PATH ? { PATH } : {}), repos: () => [p], temp: [], lib: "/none", stopped: (id, why) => stopped.push(why) }); t.after(() => g.stop()); await g.start(); g.ensure();
  return { g, stopped, sh: (c, at) => new Promise((ok) => execFile("/bin/sh", ["-c", c], { cwd: p, env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", ...g.env("c", { PATH: at }), HOME: base } }, (e, out, err) => ok({ code: e?.code || 0, out: out + err }))) }; }
const COMMIT = "git -c user.name=T -c user.email=t@example.com commit --allow-empty -qm x", main = () => G(srv, "rev-parse", "main");

test("a hook that pushes to main is stopped with each of his gits, also one that the guard hasn't met", async (t) => {
  const was = main(), sys = "/usr/bin:/bin"; for (const [n, own] of [["his", `${brew}:${conda}:${sys}`], ["short", sys]]) { const { g, sh, stopped } = await guard(t, n, own);
    for (const at of [`${brew}:${sys}`, `${conda}:${sys}`, `${brew}/:${sys}`, sys]) { const k = stopped.length, r = await sh(COMMIT, at); assert.equal(main(), was, `${n}, ${at}`); assert.equal(stopped.length, k + 1, r.out); assert.match(stopped.at(-1).main, /main/); }
    for (const at of [`${brew}:${sys}`, `${conda}:${sys}`]) { const r = await sh("git status --short && git log --oneline | head -1 && git stash list && git rev-parse HEAD", at); assert.equal(r.code, 0, r.out); } g.ensure(); const r = await sh(`${COMMIT}; git push -q origin HEAD:feat/y && echo sent`, `${brew}:${sys}`); assert.match(r.out, /sent/); assert.equal(main(), was); }
});
test("the guard reads the PATH when it needs it, not when Kural starts", async (t) => {
  const old = process.env.PATH; t.after(() => { process.env.PATH = old; }); process.env.PATH = "/usr/bin:/bin"; const { g } = await guard(t, "late"); const own = path.join(base, "own"); fs.mkdirSync(own); fs.writeFileSync(`${own}/rclone`, "#!/bin/sh\n", { mode: 0o755 }); const has = () => fs.readdirSync(g.bin).includes("rclone"), before = has();
  process.env.PATH = `${own}:/usr/bin:/bin`; g.ensure(); assert.ok(has()); assert.ok(g.env("c").PATH.includes(`${own}:`)); if (!fs.existsSync("/usr/bin/rclone")) assert.ok(!before);
});
test("the bash of Git for Windows: for everybody, for him alone, beside the git in PATH, or none", () => {
  const at = (l, env = {}) => bash({ win: true, env: { ProgramFiles: "C:\\Program Files", LOCALAPPDATA: "C:\\Users\\Jo Bär\\AppData\\Local", ...env }, is: (f) => l.includes(f) }), own = "C:\\Users\\Jo Bär\\AppData\\Local\\Programs\\Git\\bin\\bash.exe";
  assert.equal(at(["C:\\Program Files\\Git\\bin\\bash.exe", own]), "C:\\Program Files\\Git\\bin\\bash.exe"); assert.equal(at([own]), own); assert.equal(at(["D:\\Git\\cmd\\git.exe", "D:\\Git\\bin\\bash.exe"], { PATH: "C:\\Windows;D:\\Git\\cmd" }), "D:\\Git\\bin\\bash.exe"); assert.equal(at(["C:\\U\\scoop\\shims\\git.exe", "C:\\U\\scoop\\apps\\git\\current\\bin\\bash.exe"], { PATH: "C:\\U\\scoop\\shims" }), "C:\\U\\scoop\\apps\\git\\current\\bin\\bash.exe"); assert.equal(at(["C:\\Windows\\System32\\bash.exe"], { PATH: "C:\\Windows\\System32" }), "");
});
test("closed while his shell still answers: the guard doesn't open afterwards", async () => {
  const data = path.join(base, "closed"), code = `const { hisPath } = require(${JSON.stringify(require.resolve("../../core/path"))}); process.env.SHELL = ${JSON.stringify(path.join(base, "slow"))}; hisPath(); const g = require(${JSON.stringify(require.resolve("../guard"))})({ data: ${JSON.stringify(data)}, log() {} }, { repos: () => [], temp: [], lib: "/none" }); g.start().then(() => console.log("over")); g.stop();`;
  fs.writeFileSync(path.join(base, "slow"), `#!/bin/sh\nsleep 0.5\nexec /bin/sh -c 'printf "__KURAL__/usr/bin:/bin__KURAL__"'\n`, { mode: 0o755 }); const r = await new Promise((ok) => execFile(process.execPath, ["-e", code], { timeout: 8000 }, (e, out) => ok({ e, out }))); assert.equal(r.e, null); assert.match(r.out, /over/);
});
test("with several gits the guard writes nothing again before a command: a hook of another chat would find the real one meanwhile", async (t) => {
  const { g } = await guard(t, "calm", `${brew}:${conda}:/usr/bin:/bin`), scripts = () => fs.readdirSync(g.dir, { recursive: true }).filter((f) => /(^|\/)git$/.test(f) && fs.statSync(path.join(g.dir, f)).isFile()); g.ensure(); const l = scripts(); assert.ok(l.length > 3, l.join()); for (const f of l) fs.utimesSync(path.join(g.dir, f), 1, 1);
  g.ensure(); assert.deepEqual(scripts().filter((f) => fs.statSync(path.join(g.dir, f)).mtimeMs !== 1000), []);
});
