const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { make } = require("../core/path");
const shell = (text) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-path-")), "sh"); fs.writeFileSync(f, `#!/bin/sh\n${text}\n`, { mode: 0o755 }); return f; };
const says = (p) => shell(`echo ${"$"}{KURAL_X}asked >> "$0.log"; echo "Welcome back"; PATH=${p}; [ "$1" = -ilc ] && eval "$2"; echo bye`);
const DOCK = "/usr/bin:/bin:/usr/sbin:/sbin";

test("started from the Dock: his shell is asked once, and everybody has the whole PATH then", { skip: process.platform === "win32" && "his shell is asked on Mac and Linux only: Windows gives every program the whole PATH" }, async () => {
  const SHELL = says("/his/nvm/bin:/usr/bin:/bin"), env = { PATH: DOCK, SHELL, KURAL_X: "leaks" }, p = make({ env, platform: "darwin" });
  await p.settled(); assert.equal(env.PATH, DOCK, "waiting asks nothing");
  const [a, b] = await Promise.all([p.hisPath(), p.hisPath(), p.settled()]); assert.equal(a, b); assert.equal(a, "/his/nvm/bin:/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin"); assert.equal(env.PATH, a);
  assert.equal(fs.readFileSync(`${SHELL}.log`, "utf8"), "asked\n");
});
test("started from a terminal its own order stays, and no shell, a broken one or one that hangs changes nothing", { skip: process.platform === "win32" && "his shell is asked on Mac and Linux only: Windows gives every program the whole PATH" }, async () => {
  const at = (PATH, SHELL, o) => make({ env: { PATH, SHELL }, platform: "linux", ...o }).hisPath();
  assert.equal(await at("/venv/bin:/his/bin:/usr/bin", says("/his/bin:/usr/bin")), "/venv/bin:/his/bin:/usr/bin");
  assert.equal(await at("/usr/bin", shell("exit 3")), "/usr/bin"); assert.equal(await at("/usr/bin", "/not/there"), "/usr/bin");
  const t0 = Date.now(); assert.equal(await at("/usr/bin", shell("sleep 60 & wait"), { ms: 300 }), "/usr/bin"); assert.ok(Date.now() - t0 < 20000);
});
test("on Windows no shell is asked", async () => {
  const env = { PATH: "C:\\Windows", SHELL: "/bin/bash" }; assert.equal(await make({ env, platform: "win32" }).hisPath(), "C:\\Windows");
});
