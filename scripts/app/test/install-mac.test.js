// scripts/app/install-mac.sh for real, on folders that look like Kural.app, with stand-ins for what only a Mac has. The rules: a build
// that doesn't start is never installed; one that doesn't start in Applications goes away again; 1.x is kept and nothing writes over it.
const assert = require("node:assert"), { test } = require("node:test"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../../.."), skip = process.platform === "win32" && "needs links";
const put = (f, text, mode = 0o644) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text, { mode }); };
function app(dir, mark, two = true) {
  const C = path.join(dir, "Contents"), fw = path.join(C, "Frameworks/Electron Framework.framework"); put(path.join(C, "MacOS/Kural"), mark, 0o755); put(path.join(fw, "Versions/A/Electron Framework"), "x");
  fs.symlinkSync("A", path.join(fw, "Versions/Current")); fs.symlinkSync("Versions/Current/Electron Framework", path.join(fw, "Electron Framework"));
  for (const h of ["", " (GPU)", " (Renderer)", " (Plugin)"]) put(path.join(C, `Frameworks/Kural Helper${h}.app/Contents/MacOS/Kural Helper${h}`), "x"); put(path.join(C, `Resources/app/bin/${two ? "kural-2" : "kural"}`), "x");
}
function place(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "k2-inst-")), R = path.join(d, "repo"), bin = path.join(d, "bin"), A = path.join(d, "Applications/Kural.app"); t.after(() => fs.rmSync(d, { recursive: true, force: true })); fs.mkdirSync(path.dirname(A), { recursive: true });
  for (const f of ["scripts/app/install-mac.sh", "extension/lib/mac-swap.sh"]) { fs.mkdirSync(path.dirname(path.join(R, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(R, f)); }
  put(path.join(R, "scripts/vscode/fetch.sh"), "#!/bin/sh\n", 0o755); put(path.join(R, "scripts/app/build.sh"), "#!/bin/sh\necho built\n", 0o755);
  // starts what FAILS doesn't name: "new" = the build, "app" = the one in Applications
  put(path.join(R, "scripts/app/start-check.js"), 'const p = process.argv[2], w = /Applications/.test(p) ? "app" : "new"; process.exit((process.env.FAILS || "").includes(w) ? 1 : 0);');
  const sh = (n, s) => put(path.join(bin, n), `#!/bin/sh\n${s}\n`, 0o755); sh("uname", 'case "$1" in -m) echo arm64;; *) echo Darwin;; esac'); sh("ditto", 'exec cp -a "$1" "$2"'); sh("open", `echo "$1" >> ${d}/opened`);
  for (const n of ["xcode-select", "osascript"]) sh(n, "exit 0"); sh("pgrep", "exit 1");
  const run = (args = [], env = {}) => spawnSync("bash", [path.join(R, "scripts/app/install-mac.sh"), ...args], { encoding: "utf8", env: { PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: path.join(d, "home"), KURAL_MAC_APP: A, ...env } });
  const mark = (a = A) => { try { return fs.readFileSync(path.join(a, "Contents/MacOS/Kural"), "utf8"); } catch { return null; } }, build = (m) => { const n = path.join(R, "build/kural-2/darwin-arm64/Kural.app"); fs.rmSync(n, { recursive: true, force: true }); app(n, m); };
  return { d, A, run, mark, build, kept: (k) => mark(path.join(R, "build/packages", `Kural ${k}.app`)), opened: () => fs.existsSync(path.join(d, "opened")) };
}
const ok = (r) => assert.equal(r.status, 0, r.stdout + r.stderr);

test("over 1.x: 1.x is kept, later versions don't write over it, and both ways back work", { skip }, (t) => {
  const p = place(t); app(p.A, "one", false); p.build("two-a"); ok(p.run()); assert.equal(p.mark(), "two-a"); assert.equal(p.kept("1.x"), "one"); assert.equal(p.kept("before"), null); assert(p.opened());
  p.build("two-b"); ok(p.run(["--quick"])); assert.deepEqual([p.mark(), p.kept("1.x"), p.kept("before")], ["two-b", "one", "two-a"]);
  ok(p.run(["--back"])); assert.equal(p.mark(), "two-a"); ok(p.run(["--back-to-1"])); assert.deepEqual([p.mark(), p.kept("1.x"), p.kept("before")], ["one", "one", "two-a"]);
  ok(p.run(["--back"])); assert.equal(p.mark(), "two-a"); assert.deepEqual(fs.readdirSync(path.dirname(p.A)), ["Kural.app"]);
});
test("a build that doesn't start is not installed", { skip }, (t) => { const p = place(t); app(p.A, "one", false); p.build("bad"); const r = p.run([], { FAILS: "new" }); assert.equal(r.status, 1); assert.match(r.stderr, /Nothing was installed/); assert.equal(p.mark(), "one"); assert(!p.opened()); });
test("one that doesn't start in Applications goes away again, and what was there comes back", { skip }, (t) => {
  const p = place(t); app(p.A, "one", false); p.build("two-a"); let r = p.run([], { FAILS: "app" }); assert.equal(r.status, 1); assert.equal(p.mark(), "one");
  ok(p.run()); assert.equal(p.mark(), "two-a"); p.build("two-b"); r = p.run([], { FAILS: "app" }); assert.equal(r.status, 1); assert.equal(p.mark(), "two-a");
});
test("on a new Mac, and what isn't there", { skip }, (t) => { const p = place(t); p.build("two"); let r = p.run(["--back"]); assert.equal(r.status, 1); assert.match(r.stderr, /no kept version/); ok(p.run()); assert.equal(p.mark(), "two"); r = p.run(["--what"]); assert.equal(r.status, 1); });
