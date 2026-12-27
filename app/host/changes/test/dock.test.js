const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T, tmp, fs, path } = require("./kit"), { hisPath } = require("../../core/path");

test("started from the Dock: a hook finds the programs of his terminal, and gh offers the pull request", { skip: process.platform === "win32" && "Windows has no login shell with a PATH of its own" }, async () => {
  const bin = tmp(), was = { PATH: process.env.PATH, SHELL: process.env.SHELL }, prog = (n, t) => fs.writeFileSync(path.join(bin, n), `#!/bin/sh\n${t}\n`, { mode: 0o755 }); prog("his-linter", "exit 0"); prog("gh", "exit 0"); prog("shell", `sleep 0.3\nPATH=${bin}:/usr/bin:/bin\neval "$2"`);
  const x = await start({ web: { "a.txt": T("one", "two") } }), d = x.dir("web"); fs.writeFileSync(path.join(d, ".git/hooks/pre-commit"), "#!/bin/sh\nhis-linter\n", { mode: 0o755 }); git(d, "remote", "add", "origin", "https://github.com/acme/web.git");
  try {
    process.env.PATH = "/usr/bin:/bin"; process.env.SHELL = path.join(bin, "shell"); hisPath();      // as main.js: nobody waits
    const id = x.chat("Change it", "please change the number there"); await x.end(id, await x.edit(id, { "web/a.txt": T("one", "TWO") })); const plan = await x.H["commit.plan"]({ id }); assert.equal(plan.what, "pr");
    const { item } = await x.H["commit.run"]({ id, branch: plan.branch, what: "commit", msgs: {} }), [row] = x.item(id, item).list; assert.equal(row.state, "committed", row.out?.join("\n"));
  } finally { Object.assign(process.env, was); await x.close(); }
});
