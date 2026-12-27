// What the AI may touch without asking (policy/paths.js). Moved from 1.x: test/paths.test.js.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { within, isProtected, isHomeOrAbove, hasControl, privateTmp, real } = require("../policy/paths");

let fail = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e.message); } };
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-paths-test-")));
const proj = path.join(tmp, "proj");
fs.mkdirSync(path.join(proj, "src"), { recursive: true });

check("inside the project: yes; outside or ../ tricks: no", () => {
  assert.ok(within(path.join(proj, "src/a.js"), [proj]));
  assert.ok(within(path.join(proj, "new/folder/b.js"), [proj]));   // (not there yet)
  assert.ok(within(proj, [proj]));
  assert.ok(!within(path.join(proj, "../other.js"), [proj]));
  assert.ok(!within(path.join(tmp, "proj2/x"), [proj]));
  assert.ok(!within("~/.zshrc", [proj]));
  assert.ok(!within("", [proj]));
});
check("a link inside the project that points outside counts as outside", () => {
  const outside = path.join(tmp, "secret.txt"); fs.writeFileSync(outside, "x");
  fs.symlinkSync(outside, path.join(proj, "link.txt"));
  assert.ok(!within(path.join(proj, "link.txt"), [proj]));
  // (the real path: on Windows the temp folder's short name, "RUNNER~1", comes back long)
  assert.strictEqual(real(path.join(proj, "link.txt")), fs.realpathSync.native(outside));
});
check("macOS-guarded folders and other people's homes are protected", () => {
  for (const n of ["Desktop", "Documents", "Downloads", "Music", "Pictures", "Movies", "Library"]) assert.ok(isProtected(path.join(os.homedir(), n)), n);
  assert.ok(isProtected(path.join(os.homedir(), "Music") + path.sep));    // (a trailing slash too)
  if (process.platform !== "win32") assert.ok(isProtected("/Volumes") && isProtected("/Users") && isProtected("/home"));
  assert.ok(isProtected(path.dirname(os.homedir())), "everyone's homes (C:\\Users on Windows)");
  assert.ok(!isProtected(path.join(os.homedir(), "code")));
  // (the root of the home folder's own drive: on Windows "/" is the current drive, which can be another one)
  assert.ok(isHomeOrAbove(os.homedir()) && isHomeOrAbove(path.parse(os.homedir()).root) && !isHomeOrAbove(path.join(os.homedir(), "code")));
});
check("Kural's own temp folder is private", () => {
  const d = privateTmp("x");
  assert.ok(fs.existsSync(d));
  if (process.platform !== "win32") assert.strictEqual(fs.statSync(path.dirname(d)).mode & 0o077, 0);
});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `paths: ${fail} FAILED` : "paths: ALL PASS");
process.exit(fail ? 1 : 0);
