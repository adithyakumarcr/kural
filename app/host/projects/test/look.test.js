// Cloning.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const cloner = require("../clone");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "kural-look-"));

test("only https and SSH addresses are cloned", () => {
  for (const u of ["https://github.com/a/b.git", "https://u@host:8443/a/b", "ssh://git@host:2222/a/b.git", "git@github.com:a/b.git"]) assert.equal(cloner.refused(u), "", u);
  for (const u of ["", "-u", "--upload-pack=x", "http://h/a", "file:///tmp/a", "/tmp/a", "ext::sh -c id", "git://h/a", "ssh://-oProxyCommand=x/a", "ssh://git@-x/a", "git@host:-x", "-x@host:a", "https://h/a b"]) assert.notEqual(cloner.refused(u), "", u);
  assert.equal(cloner.nameOf("git@github.com:a/my-app.git"), "my-app"); assert.equal(cloner.nameOf("https://h/a/b/"), "b"); assert.equal(cloner.nameOf("git@h:.."), "repository");
  assert.equal(cloner.percent("Receiving objects:  50% (1/2)"), 43); assert.equal(cloner.percent("hello"), null);
  const end = "fatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n"; assert.equal(cloner.why(`error: cannot spawn ssh: No such file or directory\n${end}`, "git@h:a/b"), "Git couldn't clone it: cannot spawn ssh: No such file or directory"); assert.equal(cloner.why(end, "git@h:a/b"), "Git couldn't clone it: Could not read from remote repository."); assert.equal(cloner.why("Cloning into 'x'...\nerror: unable to create file a/b: Filename too long\nfatal: unable to checkout working tree\nwarning: Clone succeeded, but checkout failed.", "https://h/a"), "Git couldn't clone it: unable to create file a/b: Filename too long");
});

test("a clone over a stand-in ssh: progress, the folder, and a half clone removed", async () => {
  const root = tmp(), src = path.join(root, "src"), into = path.join(root, "into"), ssh = path.join(root, "ssh.sh");
  // (the stand-in runs in Git's own sh, on Windows too: the path of the repository is /c/... there)
  const sh = (p) => (process.platform === "win32" ? p.replace(/^([a-z]):/i, (_, d) => `/${d.toLowerCase()}`).replace(/\\/g, "/") : p);
  const g = (...a) => execFileSync("git", ["-C", src, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "ignore" });
  fs.mkdirSync(src); g("init", "-q"); fs.writeFileSync(path.join(src, "a.txt"), "hello\n"); g("add", "."); g("commit", "-qm", "a");
  // ssh host "git-upload-pack 'path'": the command runs here; a path with "private" in it is refused
  fs.writeFileSync(ssh, `#!/bin/sh\nfor c; do :; done\ncase "$c" in *private*) echo "Permission denied (publickey)." >&2; exit 255;; esac\nexec sh -c "$c"\n`, { mode: 0o700 });
  const was = process.env.GIT_SSH_COMMAND; process.env.GIT_SSH_COMMAND = ssh.replaceAll("\\", "/");      // (Git itself starts this one, and it doesn't know /c/...)
  const seen = [], c = cloner({ set: (k, v) => seen.push(v), no: (why, t) => Object.assign(new Error(t), { why }) });
  try {
    const r = await c.clone({ url: `git@stand.in:${sh(src)}`, into });
    assert.equal(r.folder, path.join(into, "src")); assert.equal(fs.readFileSync(path.join(r.folder, "a.txt"), "utf8"), "hello\n");
    assert.equal(seen[0].state, "run"); assert.equal(seen.at(-1), null);
    await assert.rejects(c.clone({ url: `git@stand.in:${sh(src)}`, into }), { why: "exists" });
    assert.ok(fs.existsSync(path.join(r.folder, "a.txt")), "the folder that was there stays");
    await assert.rejects(c.clone({ url: "git@stand.in:/private/x", into }), /SSH key is not accepted/);
    assert.equal(seen.at(-1).state, "bad"); assert.ok(!fs.existsSync(path.join(into, "x")));
    await assert.rejects(c.clone({ url: "file:///tmp/x", into }), { why: "address" });
  } finally { if (was === undefined) delete process.env.GIT_SSH_COMMAND; else process.env.GIT_SSH_COMMAND = was; fs.rmSync(root, { recursive: true, force: true }); }
});
