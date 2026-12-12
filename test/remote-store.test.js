// Kural Remote's folder (lib/remote/store.js) and what touches it (lib/remote/protect.js), always in a temp home:
// private modes, atomic writes, a broken file left alone, the fingerprint, one serving window, the audit log.
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path");
const { Store, Corrupt } = require("../extension/lib/remote/store");
const protect = require("../extension/lib/remote/protect");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const tempHome = () => fs.mkdtempSync(path.join(os.tmpdir(), "kural-remote-test-"));
const mode = (f) => fs.statSync(f).mode & 0o777;
const posix = process.platform !== "win32";

check("saves into ~/.kural/remote with folder 0700 and files 0600, also over an older 0644 file", () => {
  const home = tempHome(), s = new Store({ home });
  fs.mkdirSync(s.dir, { recursive: true, mode: 0o755 });
  fs.writeFileSync(s.file("config.json"), "{}", { mode: 0o644 });
  s.saveConfig({ token: "x" });
  s.saveState({ offset: 5 });
  if (posix) {
    assert.strictEqual(mode(s.dir), 0o700);
    assert.strictEqual(mode(s.file("config.json")), 0o600);
    assert.strictEqual(mode(s.file("state.json")), 0o600);
  }
  const again = new Store({ home }).load();
  assert.deepStrictEqual(again, { config: { token: "x" }, state: { offset: 5 } });
  assert.deepStrictEqual(fs.readdirSync(s.dir).sort(), ["config.json", "state.json"]);   // (no temp files left)
});

check("nothing saved yet: empty config and state", () => {
  assert.deepStrictEqual(new Store({ home: tempHome() }).load(), { config: {}, state: {} });
});

check("a file that isn't JSON throws Corrupt and is left as it was", () => {
  const home = tempHome(), s = new Store({ home });
  fs.mkdirSync(s.dir, { recursive: true });
  fs.writeFileSync(s.file("config.json"), "{ half");
  assert.throws(() => s.load(), Corrupt);
  assert.strictEqual(fs.readFileSync(s.file("config.json"), "utf8"), "{ half");
  fs.writeFileSync(s.file("config.json"), "[1,2]");
  assert.throws(() => s.load(), Corrupt);
});

check("the fingerprint follows what's on disk: the paired account, the secret, the bot", () => {
  const home = tempHome(), s = new Store({ home });
  s.saveConfig({ token: "1:abc", bot: { id: 1 }, paired: { id: 42 }, secret: "AAAA" });
  const fp = s.fingerprint();
  assert.strictEqual(new Store({ home }).fingerprint(), fp);
  // (Someone edits the file to pair another account.)
  const raw = JSON.parse(fs.readFileSync(s.file("config.json"), "utf8"));
  fs.writeFileSync(s.file("config.json"), JSON.stringify({ ...raw, paired: { id: 666 } }));
  assert.notStrictEqual(s.fingerprint(), fp);
  fs.writeFileSync(s.file("config.json"), "nope");
  assert.strictEqual(s.fingerprint(), "corrupt");
});

check("one serving window: a live one keeps it; a stale heartbeat with a dead process is taken over", () => {
  const home = tempHome();
  let t = 1_000_000;
  const living = new Set([100, 200]);
  const a = new Store({ home, now: () => t, isAlive: (p) => living.has(p) });
  const b = new Store({ home, now: () => t, isAlive: (p) => living.has(p) });
  assert.strictEqual(a.claim({ pid: 100, folder: "/p" }), true);
  assert.strictEqual(b.claim({ pid: 200, folder: "/q" }), false);
  t += 60000;                                   // stale heartbeat, but process 100 still runs
  assert.strictEqual(b.claim({ pid: 200 }), false);
  living.delete(100);                           // now it's gone
  assert.strictEqual(b.claim({ pid: 200 }), true);
  assert.strictEqual(a.beat(100), false);       // (the old window notices it lost it)
  assert.strictEqual(b.beat(200), true);
  a.release(100);                               // (not its own: nothing happens)
  assert.strictEqual(b.serving().pid, 200);
  b.release(200);
  assert.deepStrictEqual(b.serving(), {});
  assert.strictEqual(a.claim({ pid: 100 }), true);
});

check("the same window claims again freely; a fresh heartbeat of a dead process still waits", () => {
  const home = tempHome();
  let t = 5_000_000;
  const s = new Store({ home, now: () => t, isAlive: () => false });
  assert.ok(s.claim({ pid: 1 }));
  assert.ok(s.claim({ pid: 1 }));
  assert.strictEqual(new Store({ home, now: () => t + 1000, isAlive: () => false }).claim({ pid: 2 }), false);
});

check("the audit log: one JSON line each, private, rotated past 1 MB", () => {
  const home = tempHome(), s = new Store({ home });
  s.audit({ dir: "out", kind: "done", text: "Done in 6 min." });
  const lines = s.auditText().trim().split("\n").map((l) => JSON.parse(l));
  assert.strictEqual(lines[0].kind, "done");
  assert.ok(lines[0].at);
  if (posix) assert.strictEqual(mode(s.file("audit.log")), 0o600);
  fs.writeFileSync(s.file("audit.log"), "x".repeat((1 << 20) + 10));
  s.audit({ dir: "in", kind: "hello" });
  assert.ok(fs.existsSync(s.file("audit.1.log")));
  assert.ok(fs.statSync(s.file("audit.log")).size < 1000);
});

check("remove deletes the folder", () => {
  const home = tempHome(), s = new Store({ home });
  s.saveConfig({ token: "x" }); s.audit({ kind: "a" });
  s.remove();
  assert.strictEqual(fs.existsSync(s.dir), false);
});

check("protect: files inside, folders that contain it, commands that name it", () => {
  const home = tempHome(), p = protect.make({ home }), dir = path.join(home, ".kural", "remote");
  fs.mkdirSync(dir, { recursive: true });
  assert.ok(p.touches(path.join(dir, "config.json")));
  assert.ok(p.touches("~/.kural/remote/state.json"));
  assert.ok(p.touches("$HOME/.kural/remote"));
  assert.ok(!p.touches(path.join(home, ".kural", "agy-gate", "x")));
  assert.ok(!p.touches(path.join(home, "project", "config.json")));
  // (A link that points into it counts as inside.)
  if (posix) { fs.symlinkSync(dir, path.join(home, "innocent")); assert.ok(p.touches(path.join(home, "innocent", "config.json"))); }
  assert.ok(p.walksInto(home)); assert.ok(p.walksInto("~")); assert.ok(p.walksInto(path.join(home, ".kural"))); assert.ok(p.walksInto("/"));
  assert.ok(!p.walksInto(path.join(home, "project")));
  for (const cmd of ["cat ~/.kural/remote/config.json", "cat $HOME/.kural/remote/config.json", "cat ${HOME}/.kural/remote/config.json",
    `cat ${dir}/config.json`, "ls ~/.kural", "cat ~/.kural/*/config.json", "tar czf x.tgz ~/.kural/", "grep -r token ~/.kural/r*", "cd .kural/remote && cat *"])
    assert.ok(p.named(cmd), cmd);
  for (const cmd of ["npm test", "ls ~/.kural/agy-gate", "cat ~/project/config.json", "echo kural remote"])
    assert.ok(!p.named(cmd), cmd);
  // The folder's name written as text in backticks (a pull request's words through a heredoc, a document) isn't a read.
  for (const cmd of ["python3 - <<'EOF'\nbody = \"State only in `~/.kural/remote` (0700/0600).\"\nEOF",
    "cat > notes.md <<'EOF'\nKeys live in `~/.kural/remote/config.json` and `$HOME/.kural`.\nEOF", "git commit -m 'docs: `~/.kural/remote`'"])
    assert.ok(!p.named(cmd), cmd);
  // Backticks around a real command, or a read next to a mention, still count.
  for (const cmd of ["echo `cat ~/.kural/remote/config.json`", "x=`$(cat<~/.kural/remote/config.json)`", "echo `~/.kural/remote` && cat ~/.kural/remote/state.json"])
    assert.ok(p.named(cmd), cmd);
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
