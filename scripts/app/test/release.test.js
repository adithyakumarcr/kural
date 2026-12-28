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

test("a tag releases the programs of the green run that built its source, and of no other", { skip }, async (t) => {
  const { find } = require(path.join(ROOT, "scripts/release-built.js")), d = fs.mkdtempSync(path.join(os.tmpdir(), "k2 built-")); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const git = (...a) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const commit = (f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); git("add", "-A"); git("commit", "-qm", f); return git("rev-parse", "HEAD"); };
  git("init", "-qb", "main"); commit("app/a.js", "1"); git("switch", "-qc", "release-2.0"); const built = commit("app/a.js", "2"); git("switch", "-q", "main"); git("merge", "-q", "--no-ff", "-m", "merge", "release-2.0"); const merged = git("rev-parse", "HEAD"), tag = commit(".github/workflows/build-2.yml", "x");
  const names = ["first", "test (ubuntu-24.04)", "test (macos-15)", "linux", "linux-check (ubuntu-22.04)", "linux-check (ubuntu-24.04)", "macos", "windows", "windows-check"], run = (o) => ({ id: 13, run_number: 13, path: ".github/workflows/build-2.yml", conclusion: "success", event: "push", head_sha: built, head_repository: { full_name: "me/kural" }, ...o });
  const ask = (o, { sha = tag, red = "", gone = "", none = "" } = {}) => find({ sha, repo: "me/kural", cwd: d, get: async (p) => p.includes("/jobs") ? { jobs: names.map((name) => ({ name, conclusion: name === red ? "failure" : "success" })) } : p.includes("/artifacts") ? { artifacts: ["linux", "macos", "windows", "picture-macos"].filter((n) => n !== none).map((name) => ({ name, expired: name === gone })) } : { workflow_runs: [run(o)] } });
  const yes = async (...a) => assert.equal((await ask(...a)).run?.id, 13), no = async (re, ...a) => { const r = await ask(...a); assert.equal(r.run, null); assert.match(r.said.join(), re); };
  await yes({}); await yes({ event: "pull_request" }); await yes({ event: "workflow_dispatch" }); await yes({}, { sha: merged });
  await no(/isn't a green run/, { conclusion: "failure" }); await no(/isn't a green run/, { path: ".github/workflows/build.yml" }); await no(/another repository/, { head_repository: { full_name: "you/kural" } }); await no(/another repository/, { head_repository: null }); await no(/started by/, { event: "pull_request_target" });
  await no(/is gone/, { head_sha: "0".repeat(40) }); await no(/names no commit/, { head_sha: "--output=x" });
  for (const red of ["first", "test (macos-15)", "linux-check (ubuntu-22.04)", "macos", "windows-check"]) await no(/no green job/, {}, { red });
  await no(/"macos" isn't there/, {}, { gone: "macos" }); await no(/"windows" isn't there/, {}, { none: "windows" });
  for (const f of ["app/b.js", "scripts/app/build.sh", "patches/kural/0100-x.patch", "app/package.json"]) { const other = commit(f, "3"); await no(new RegExp(`differs, such as ${f.replace(/[.]/g, "\\.")}`), {}, { sha: other }); git("reset", "-q", "--hard", tag); }
  // main had something the pull request's commit didn't have: what GitHub tried was another source
  git("reset", "-q", "--hard", merged + "^1"); commit("app/late.js", "1"); git("merge", "-q", "--no-ff", "-m", "merge", built); fs.rmSync(path.join(d, "app/late.js")); git("add", "-A"); git("commit", "-qm", "gone again");
  await no(/main had something/, { event: "pull_request" }, { sha: git("rev-parse", "HEAD") }); await no(/isn't merged/, { event: "pull_request" }, { sha: built });
  // the same source with another workflow, on a branch nobody merged
  git("reset", "-q", "--hard", tag); git("switch", "-qc", "stray"); const stray = commit(".github/workflows/build-2.yml", "uploads anything"); git("switch", "-q", "main"); await no(/isn't merged into the tag's/, { head_sha: stray });
});

test("the tag's own run builds nothing, waits for no Mac, and the key stays in the job that only a tag starts", () => {
  const y = fs.readFileSync(path.join(ROOT, ".github/workflows/build-2.yml"), "utf8"), job = (n) => y.split(`\n  ${n}:\n`)[1].split(/\n  [a-z-]+:\n/)[0];
  for (const n of ["test", "linux", "macos", "windows"]) assert.match(job(n), /^    if: \$\{\{ !startsWith\(github\.ref, 'refs\/tags\/'\) \}\}$/m, n);
  const r = job("release"); assert.match(r, /^    needs: first\b/m); assert.match(r, /^    environment: release$/m); assert.match(r, /startsWith\(github\.ref, 'refs\/tags\/v2\.'\)/); assert.ok(r.indexOf("release-built.js") < r.indexOf("download-artifact")); assert.match(r, /run-id: "\$\{\{ steps\.built\.outputs\.run \}\}"/); assert.equal(y.split("secrets.").length, 2);
});
