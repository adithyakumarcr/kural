// What a release depends on and nobody sees before the tag: the workflow's own look at the notes, and the start check's stand-in.
const assert = require("node:assert"), { test } = require("node:test"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../../.."), skip = process.platform === "win32" && "needs a shell script as a program";

test("the workflow finds this version's notes, and says so when there are none", { skip }, () => {
  const step = fs.readFileSync(path.join(ROOT, ".github/workflows/build-2.yml"), "utf8").split("- name: The tag is on main")[1].split("- name:")[0].split("run: |\n")[1], lines = step.split("\n").filter((l) => /release-notes\.sh|What's new/.test(l)).join("\n");
  assert.match(lines, /release-notes\.sh/); const run = (want) => spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", lines], { cwd: ROOT, encoding: "utf8", env: { ...process.env, want } });      // (as GitHub starts it)
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, "app/package.json"), "utf8")), r = run(version); assert.equal(r.status, 0, r.stdout + r.stderr);
  const none = run("2.99.0"); assert.equal(none.status, 1); assert.match(none.stdout, /has no "What's new in 2\.99\.0"/);
});

test("the start check's stand-in for Claude runs where no node is in the PATH, as on a Mac that only has the build's own", { skip }, (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "k2 start-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); fs.mkdirSync(path.join(d, "none"));
  const program = path.join(d, "kural"); fs.writeFileSync(program, `#!/bin/sh\n"$KURAL_CLAUDE" --version > "$FAKE_DIR/said" 2>&1\nexit 3\n`, { mode: 0o755 });
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/app/start-check.js"), program, path.join(d, "data")], { encoding: "utf8", env: { ...process.env, PATH: path.join(d, "none") }, timeout: 30000 });
  assert.equal(r.status, 1, "a program that ends by itself is a failure"); assert.match(r.stderr, /ended by itself/); assert.match(fs.readFileSync(path.join(d, "data/fake/said"), "utf8"), /Claude Code/);
});

test("Windows holds what has just run: the folder is moved a moment later, or copied, and no build ends over it", { skip }, (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "k2 move-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); const put = (n, s) => fs.writeFileSync(path.join(d, "bin", n), `#!/bin/sh\n${s}\n`, { mode: 0o755 }); fs.mkdirSync(path.join(d, "bin"));
  put("mv", `echo x >> "$D/tries"; if [ "$(wc -l < "$D/tries")" -le "$HELD" ]; then echo "mv: cannot move '$1' to '$2': Permission denied" >&2; exit 1; fi; exec /bin/mv "$@"`);
  const run = (system, held) => { put("uname", `echo ${system}`); for (const n of ["tries", "a", "b"]) fs.rmSync(path.join(d, n), { recursive: true, force: true }); fs.mkdirSync(path.join(d, "a")); fs.writeFileSync(path.join(d, "a/x"), "1"); const r = spawnSync("bash", ["-euo", "pipefail", "-c", `. "${ROOT}/scripts/vscode/lock.sh"; move "$D/a" "$D/b"; echo went on`], { encoding: "utf8", env: { ...process.env, PATH: `${path.join(d, "bin")}:${process.env.PATH}`, D: d, HELD: String(held), KURAL_MOVE_WAIT: "0" } }); return { ...r, tries: fs.readFileSync(path.join(d, "tries"), "utf8").length / 2, there: fs.existsSync(path.join(d, "b/x")) && !fs.existsSync(path.join(d, "a")) }; };
  for (const held of [0, 3, 99]) { const r = run("MINGW64_NT-10.0-20348", held); assert.equal(r.status, 0, r.stderr); assert.ok(r.there, `held ${held} times`); assert.match(r.stdout, /went on/); }
  // what can't go away stays where it is: nothing is put INTO it, and the build doesn't say "done" with the old program
  put("rm", 'case "$*" in *"/a") exit 1; esac; exec /bin/rm "$@"'); for (const n of ["tries", "a", "b", "new"]) fs.rmSync(path.join(d, n), { recursive: true, force: true }); fs.mkdirSync(path.join(d, "a")); fs.mkdirSync(path.join(d, "new")); put("uname", "echo MINGW64_NT-10.0-20348");
  const stuck = spawnSync("bash", ["-euo", "pipefail", "-c", `. "${ROOT}/scripts/vscode/lock.sh"; move "$D/a" "$D/b"; HELD=0; move "$D/new" "$D/a"; echo done`], { encoding: "utf8", env: { ...process.env, PATH: `${path.join(d, "bin")}:${process.env.PATH}`, D: d, HELD: "10", KURAL_MOVE_WAIT: "0" } });
  assert.equal(stuck.status, 1); assert.doesNotMatch(stuck.stdout, /done/); assert.match(stuck.stderr, /is still there/); assert.ok(!fs.existsSync(path.join(d, "a/new"))); fs.rmSync(path.join(d, "bin/rm"));
  const linux = run("Linux", 99); assert.equal(linux.status, 1, "elsewhere such an answer is final"); assert.equal(linux.tries, 1);
  // the stage of the setup and the program from before are only rubbish by then: what Windows still holds of them makes no failure of a finished build
  for (const [f, re] of [["scripts/app/make-win.sh", /trap '([^']+)' EXIT/], ["scripts/app/build.sh", /move "\$OUT\.new" "\$OUT"; (rm .*)$/m]]) { const last = re.exec(fs.readFileSync(path.join(ROOT, f), "utf8"))[1]; assert.equal(spawnSync("bash", ["-euo", "pipefail", "-c", `rm() { return 1; }; S=x OUT=y; trap '${last}' EXIT; true`]).status, 0, f); }
  for (const f of ["scripts/vscode/build.sh", "scripts/app/build.sh"]) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), "utf8"), /(^|[;&]\s*|then )mv "/m, f);
});
