// What Kural starts for itself ends with it (claude/kids.js), an installer runs only whole and only from its company (core/installer.js), and a test copy
// installs and signs in nothing (core/hold.js). Only stand-ins, in a home folder and a PATH of their own: nothing here can reach a real program or installer.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), { fork, execFileSync } = require("child_process"), { make, place, ends, until, wait } = require("../claude/test/help");
const ROOT = path.join(__dirname, "../../.."), UNIX = { skip: process.platform === "win32" }, LINUX = { skip: process.platform !== "linux" }, was = { ...process.env };
test.afterEach(() => { for (const k of Object.keys(process.env)) if (!(k in was)) delete process.env[k]; Object.assign(process.env, was); });
const sh = (f, text) => { fs.writeFileSync(f, `#!/bin/sh\n${text}\n`, { mode: 0o755 }); return f; }, read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const up = (pid) => { try { process.kill(pid, 0); return !/^State:\s+Z/m.test(read(`/proc/${pid}/status`)); } catch { return false; } };
/** A home folder and a PATH with nothing of his in them. */
function own(t) {
  const w = place(t), bin = path.join(w.base, "bin"), home = path.join(w.base, "home"), at = (n) => path.join(w.base, n), pids = (n = "pids") => read(at(n)).trim().split("\n").filter(Boolean).map(Number); for (const d of [bin, home]) fs.mkdirSync(d);
  for (const n of ["bash", "sh", "script", "stty", "sleep", "cat", "ps", "touch", "stat", "setsid"]) for (const d of ["/bin", "/usr/bin"]) if (fs.existsSync(`${d}/${n}`)) { fs.symlinkSync(`${d}/${n}`, path.join(bin, n)); break; }
  // (what a test that failed left: after the hosts have closed, and before the folder with the list of them goes)
  w.ends.push(() => w.ends.push(() => { for (const p of [...pids(), ...pids("browser")]) try { process.kill(p, "SIGKILL"); } catch { /* gone */ } }));
  return { w, bin, home, at, pids, env: { HOME: home, PATH: bin, SHELL: "/bin/sh", KURAL_TEST_CODEX: at("none"), KURAL_TEST_AGY: at("agy") } };
}
/** Google's program: its screen and its check go on for a minute, and it doesn't listen when it is asked to end. */
const AGY = (o) => sh(o.at("agy"), `[ "$1" = --version ] && { echo 1.4.2; exit; }\n[ "$1" = --print ] && [ ! -e '${o.at("second")}' ] && { touch '${o.at("second")}'; echo "not logged in" >&2; exit 1; }\necho $$ >> '${o.at("pids")}'; trap '' TERM HUP INT; echo hello; while [ -e '${o.at("pids")}' ]; do sleep 1 || :; done`);

test("Gemini's sign-in screen and its check end when Kural closes, also when they don't listen, and nothing new begins", LINUX, async (t) => {
  const o = own(t); AGY(o); Object.assign(process.env, o.env); const m = await make(t, { w: o.w }); await m.call("ai.signIn", { ai: "agy" }); await until(() => o.pids().length > 1, "the screen and the check", 20000); assert.ok(o.pids().every(up));
  await m.h.close(); assert.deepEqual(o.pids().filter(up), []); const n = o.pids().length; await wait(400); assert.equal(o.pids().length, n);
});
test("Cancel ends them, too, and at once", LINUX, async (t) => {
  const o = own(t); AGY(o); Object.assign(process.env, o.env); const m = await make(t, { w: o.w }); await m.call("ai.signIn", { ai: "agy" }); await until(() => o.pids().length > 1, "the screen and the check", 20000);
  await m.call("ai.cancel", { ai: "agy" }); await until(() => !m.ctx.S.ais.agy.job, "its end", 5000); assert.deepEqual(o.pids().filter(up), []);
});
test("a crash: the next start ends what the last one had started, and nobody else's program", LINUX, async (t) => {
  const o = own(t); AGY(o); fs.writeFileSync(o.at("host.js"), `require(${JSON.stringify(path.join(ROOT, "app/host/host.js"))}).createHost({ data: ${JSON.stringify(o.w.data)}, options: { ai: { quiet: true }, claude: { bin: ${JSON.stringify(o.at("none"))} } } }).then((h) => { h.handlers["ai.signIn"]({ ai: "agy" }); });`);
  const p = fork(o.at("host.js"), [], { env: { ...process.env, ...o.env }, silent: true }); ends(o.w, p); await until(() => o.pids().length > 1, "the screen and the check", 20000); const dead = new Promise((r) => p.once("exit", r)); p.kill("SIGKILL"); await dead; assert.ok(o.pids().some(up));
  const l = JSON.parse(read(path.join(o.w.data, "kids.json"))); fs.writeFileSync(path.join(o.w.data, "kids.json"), JSON.stringify([...l, { id: "kid-other", pid: process.pid, t: 1 }])); const m = await make(t, { w: o.w }); await until(() => !o.pids().some(up), "their end", 20000); await until(() => !/kid-other/.test(read(path.join(o.w.data, "kids.json"))), "the list");
});
test("a crash in the very moment in which a program was started: the next start ends that one, too", LINUX, async (t) => {
  const o = own(t); AGY(o); fs.writeFileSync(o.at("host.js"), `const cp = require("child_process"), spawn = cp.spawn; require(${JSON.stringify(path.join(ROOT, "app/host/claude/kids.js"))}).open(${JSON.stringify(o.w.data)});\ncp.spawn = (...a) => { const p = spawn(...a); while (!require("fs").existsSync(${JSON.stringify(o.at("pids"))})); process.kill(process.pid, "SIGKILL"); return p; }; require(${JSON.stringify(path.join(ROOT, "app/host/claude/kids.js"))}).spawn(${JSON.stringify(o.at("agy"))}, []);`);
  fs.mkdirSync(o.w.data, { recursive: true }); const p = fork(o.at("host.js"), [], { env: { ...process.env, ...o.env }, silent: true }); ends(o.w, p); await new Promise((r) => p.once("exit", r)); await until(() => o.pids().length, "it runs"); assert.ok(o.pids().every(up)); await make(t, { w: o.w }); await until(() => !o.pids().some(up), "its end", 20000);
});
test("an installer and Claude's own sign-in end when Kural closes; the browser it opened stays", LINUX, async (t) => {
  const o = own(t); Object.assign(process.env, o.env, { KURAL_TEST_AGY_INSTALL: `echo $$ >> '${o.at("pids")}'; sleep 60` });
  const claude = sh(o.at("claude"), `case "$1" in --version) echo 2.1.326;; auth) [ "$2" = login ] || { echo '{"loggedIn": false}'; exit 1; }; bash -c "echo \\$\\$ > '${o.at("browser")}'; sleep 30; :" x https://claude.ai/oauth & echo $$ >> '${o.at("pids")}'; sleep 60;; esac`);
  const m = await make(t, { w: o.w, claude: { bin: claude } }); await until(() => m.ctx.S.faults.some((f) => f.id === "login")); await m.call("ai.add", { ai: "agy" }); await m.call("ai.signIn", { ai: "claude" }); await until(() => o.pids().length > 1 && o.pids("browser").length, "all three");
  await m.h.close(); assert.deepEqual(o.pids().filter(up), []); assert.ok(up(o.pids("browser")[0]), "his browser");
});
test("Cancel while Kural still looks: no installer begins", UNIX, async (t) => {
  const o = own(t); sh(o.at("agy"), "sleep 0.6; echo 0.1.0"); Object.assign(process.env, o.env, { KURAL_TEST_AGY_INSTALL: `echo 1 > '${o.at("ran")}'` }); const m = await make(t, { w: o.w });
  await m.call("ai.add", { ai: "agy" }); await wait(100); await m.call("ai.cancel", { ai: "agy" }); await until(() => !m.ctx.S.ais.agy.job); await wait(200); assert.equal(read(o.at("ran")), "");
});

test("what went its own way ends, too, although its parent is told first: when Kural closes, and with Cancel", LINUX, async (t) => {
  for (const how of ["close", "cancel"]) {
    const o = own(t); sh(o.at("own"), `echo $$ >> '${o.at("pids")}'; sleep 60`); Object.assign(process.env, o.env, { KURAL_TEST_AGY_INSTALL: `setsid '${o.at("own")}' & '${o.at("own")}'` });
    const m = await make(t, { w: o.w }); await m.call("ai.add", { ai: "agy" }); await until(() => o.pids().length > 1, "both"); if (how === "cancel") { await m.call("ai.cancel", { ai: "agy" }); await until(() => !m.ctx.S.ais.agy.job, "its end", 5000); await until(() => !o.pids().some(up), "nothing left", 3000); } await m.h.close(); assert.deepEqual(o.pids().filter(up), [], how);
  }
});
test("his shell starts a program that holds the output open: Kural doesn't wait for it, and leaves it alone", LINUX, async (t) => {
  const o = own(t), kids = require("../claude/kids"); kids.open(o.w.data); const shell = sh(o.at("shell"), `setsid sh -c 'echo $$ >> "${o.at("pids")}"; sleep 60' &\nsleep 0.2; echo /x/claude`); const r = await Promise.race([kids.run(shell, [], { ms: 700 }), wait(4000)]); const [his] = o.pids(), there = up(his); process.kill(-his, "SIGKILL"); assert.equal(r?.out.trim(), "/x/claude"); assert.ok(there);
});

// ---------- the installers. curl is a stand-in: `to` is where the address ends, `body` what comes, `code` how it ends
const curl = (o, { to = "", body, code = 0 }) => { fs.writeFileSync(o.at("body"), body); return sh(path.join(o.bin, "curl"), `echo "$@" >> '${o.at("asked")}'; f=; while [ $# -gt 0 ]; do [ "$1" = -o ] && f=$2; u=$1; shift; done\nif [ -n "$f" ]; then cat '${o.at("body")}' > "$f"; printf %s "${to || "$u"}"; else cat '${o.at("body")}'; fi; exit ${code}`); };
const bad = async (m) => { const f = () => m.ctx.S.faults.find((x) => x.id === "claude"); await until(() => f()?.button === "Install"); await m.call("fault.act", { id: "claude" }); await until(() => f()?.button === "Try again", "how it went"); return f(); };
test("an installer that arrives half is not begun, and one from another company neither; over https only", UNIX, async (t) => {
  for (const [c, says] of [[{ code: 18 }, /could not be installed/], [{ to: "https://claude.ai.evil.example/x" }, /led to claude\.ai\.evil\.example, which is another company’s\. Nothing was run/], [{ to: "https://claude.ai@evil.example/x" }, /another company/], [{ to: "http://claude.ai/x" }, /another company/]]) {
    const o = own(t); curl(o, { ...c, body: `echo 1 > '${o.at("ran")}'\n` }); process.env.HOME = o.home; const m = await make(t, { w: o.w, claude: { bin: o.at("none"), env: { PATH: o.bin, HOME: o.home } } });
    const f = await bad(m); assert.equal(read(o.at("ran")), "", JSON.stringify(c)); assert.match(f.t, says); assert.match(read(o.at("asked")), /--proto =https --proto-redir =https/); await m.h.close();
  }
});
test("a whole one runs in a folder only he can read, and nothing of it stays; without curl he reads what to do", UNIX, async (t) => {
  const o = own(t); curl(o, { to: "https://downloads.claude.ai/x/bootstrap.sh", body: `echo "$TMPDIR" > '${o.at("ran")}'; ls -ld "$TMPDIR" >> '${o.at("ran")}'; exit 3\n` }); fs.symlinkSync("/bin/ls", path.join(o.bin, "ls")); process.env.HOME = o.home; const claude = { bin: o.at("none"), env: { PATH: o.bin, HOME: o.home } }, m = await make(t, { w: o.w, claude });
  assert.match((await bad(m)).t, /could not be installed/); const [dir, mode] = read(o.at("ran")).split("\n"); assert.match(path.basename(dir), /^kural-install-/); assert.match(mode, /^drwx------/); await until(() => !fs.existsSync(dir), "the folder is gone"); await m.h.close();
  fs.rmSync(path.join(o.bin, "curl")); const n = await make(t, { w: o.w, claude }); assert.match((await bad(n)).t, /^Installing needs curl/);
});
test("Windows: the same rules in PowerShell, and no double quote that the command line could break", () => {
  const { win } = require("../core/installer"), { INSTALL } = require("../ai/agy"), s = win(`${INSTALL.url}.ps1`, INSTALL.hosts); assert.match(s, /-Uri 'https:\/\/antigravity\.google\/cli\/install\.ps1'/); assert.match(s, /\$u\.Scheme -ne 'https' -or \$u\.Host -notmatch '\^\(\[a-z0-9-\]\+\\\.\)\*\(antigravity\\\.google\|google\\\.com\)\$'/); assert.ok(s.indexOf("exit 9") < s.indexOf("Invoke-Expression")); assert.doesNotMatch(s, /["’]/); assert.equal((s.match(/'/g) || []).length % 2, 0);
});

// ---------- a test copy
test("a test copy installs nothing and signs in nowhere, whatever is clicked; a stand-in still may", UNIX, async (t) => {
  const o = own(t), HELD = /This is a test copy of Kural/; curl(o, { body: `echo 1 > '${o.at("ran")}'\n` }); const his = path.join(o.bin, "claude"); fs.copyFileSync(path.join(ROOT, "app/host/claude/test/fake-claude.js"), his); fs.chmodSync(his, 0o755); fs.symlinkSync(process.execPath, path.join(o.bin, "node")); fs.symlinkSync("/usr/bin/env", path.join(o.bin, "env"));
  sh(path.join(o.bin, "agy"), `echo "$@" >> '${o.at("agy-asked")}'; [ "$1" = --version ] && echo 1.4.2 || { echo "not logged in" >&2; exit 1; }`); sh(path.join(o.bin, "ollama"), `echo 1 > '${o.at("ollama")}'`);
  Object.assign(process.env, o.env, { KURAL_TEST_COPY: "1", KURAL_TEST_AGY: "" }); const claude = { bin: "", env: { FAKE_DIR: o.w.fake } }, m = await make(t, { w: o.w, claude }), ais = () => m.ctx.S.ais;
  for (const ai of ["codex", "agy"]) { await m.call("ai.add", { ai }); await until(() => ais()[ai].job?.bad, ai); assert.match(ais()[ai].job.t, HELD); } await m.call("ai.signOut", { ai: "agy" }); await until(() => ais().agy.job?.what === "out" && ais().agy.job.bad); assert.match(ais().agy.job.t, HELD); assert.doesNotMatch(read(o.at("agy-asked")), /logout/);
  assert.equal(m.ctx.S.claude.state, "ok"); await assert.rejects(m.call("ai.signOut", { ai: "claude" }), HELD); assert.ok(!m.log().some((l) => JSON.stringify(l).includes("logout")));
  await assert.rejects(require("../voice/fetch")({ dir: o.at("voice"), env: {}, free: () => 0 /* or it would really fetch */ }).get(), HELD); assert.ok(!fs.existsSync(o.at("voice"))); const local = require("../quick/local")(); assert.match(await local.pull("x", () => {}, AbortSignal.abort()), HELD); assert.equal(await local.start(), false); assert.equal(read(o.at("ollama")), ""); await m.h.close();
  const n = await make(t, { w: o.w, claude: { bin: o.at("none") } }); assert.match((await bad(n)).t, HELD); assert.equal(read(o.at("ran")) + read(o.at("asked")), ""); await n.h.close();
  // naming his own program is no stand-in, another one is
  const { held } = require("../core/hold"); fs.symlinkSync(his, o.at("link")); assert.equal(held(o.at("link"), his), true); assert.equal(held(o.at("agy"), his), false); delete process.env.KURAL_TEST_COPY; assert.equal(held(), false);
});
test("the host in a browser (dev.js) is a test copy", async (t) => { const h = await require("../dev").createDev({ data: path.join(place(t).base, "dev"), areas: [] }); await h.close(); assert.equal(require("../core/hold").held(), true); });
test("whoever starts a test copy says so, and nothing from outside takes it away", UNIX, () => {
  const dev = read(path.join(ROOT, "scripts/app/dev.sh")); assert.ok(dev.indexOf("ENV+=(KURAL_TEST_COPY=1)") > dev.indexOf("KURAL_(TEST|FAKE)_"), "after what comes from outside"); assert.equal(execFileSync("env", ["-i", "A=", "A=1", "/bin/sh", "-c", "echo $A"], { encoding: "utf8" }), "1\n"); assert.match(read(path.join(ROOT, "scripts/app/start-check.js")), /Object\.assign\(env, \{[^\n]*KURAL_TEST_COPY: "1"/);
});
