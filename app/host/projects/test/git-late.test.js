// Git is installed while Kural runs: it is found then, without a new start.
const test = require("node:test"), assert = require("node:assert/strict"), os = require("os"), fs = require("fs"), path = require("path"), { gitPath, noGit } = require("../git");
test("a Git that wasn't there is looked for again; one that was found stays", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); let here = null, n = 0; const find = async () => { n++; return here; };
  assert.equal(await gitPath(find), null); await gitPath(find); assert.equal(n, 1, "not for every question"); here = "/x/git"; t.mock.timers.tick(3001);
  assert.equal(await gitPath(find), "/x/git"); here = null; t.mock.timers.tick(9999); assert.equal(await gitPath(find), "/x/git"); assert.equal(n, 2);
  assert.match(noGit("darwin"), /xcode-select --install/); assert.match(noGit("linux"), /: sudo apt install git$/); assert.match(noGit("linux", ", then clone again"), /^Git is not installed\. Install it, then clone again\. .*: sudo apt install git$/, "the command stands at the end, he copies it"); assert.match(noGit("win32"), /git-scm\.com/);
});
test("two changes of one line without a Git: they clash, and nothing breaks", async () => {
  const S = require("../../changes/store")(fs.mkdtempSync(path.join(os.tmpdir(), "kural-ng-")), async () => null), of = (t) => S.ofText(t, 0o644), r = await S.three(of("a\nb\nc\n"), of("a\nB\nc\n"), of("a\nX\nc\n")); assert.ok(r.clash);
});
