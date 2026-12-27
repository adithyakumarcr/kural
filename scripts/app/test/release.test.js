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
