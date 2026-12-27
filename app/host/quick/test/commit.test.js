const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const C = require("../commit");

const repo = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-c-")));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir });
  const put = (n, t) => fs.writeFileSync(path.join(dir, n), t);
  git("init", "-q", "-b", "main"); return { dir, git, put };
};

test("staged changes only when something is staged; else everything, new files too; secret files by name only", async () => {
  const { dir, git, put } = repo(); put("a.py", "one\n"); put("b.py", "two\n"); put(".env", "KEY=old-value\n"); git("add", "-A"); git("commit", "-qm", "feat: the first");
  assert.equal(await C.changes(dir), "");
  put("a.py", "one changed\n"); put(".env", "KEY=hunter2\n"); put("new.py", "fresh line\n"); put("credentials.json", "{\"p\":\"topsecret\"}");
  let t = await C.changes(dir);
  assert.match(t, /\+one changed/); assert.match(t, /fresh line/); assert.match(t, /file \.env/); assert.match(t, /file credentials\.json \(new\)/);
  assert.ok(!/hunter2|old-value|topsecret/.test(t), t);
  git("add", "b.py"); put("b.py", "staged text\n"); git("add", "b.py"); t = await C.changes(dir);
  assert.match(t, /\+staged text/); assert.ok(!/one changed|fresh line/.test(t));
});

test("a secret file renamed to another name is not read; a link is not followed", async () => {
  const { dir, git, put } = repo(); put(".env", "KEY=hunter2\n"); git("add", "-A"); git("commit", "-qm", "x"); git("mv", ".env", "notes.txt");
  assert.ok(!/hunter2/.test(await C.changes(dir)));
  git("commit", "-qm", "y"); const far = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-c-")), "far.txt"); fs.writeFileSync(far, "words of far away\n"); fs.symlinkSync(far, path.join(dir, "link")); const t = await C.changes(dir);
  assert.match(t, /file link \(new\)/); assert.ok(!t.includes("words of far away"));
});

test("a long diff is cut, every file is still named; a repository without a commit works", async () => {
  const { dir, git, put } = repo(); for (let i = 0; i < 9; i++) put(`f${i}.txt`, "a long line of text here\n".repeat(400)); git("add", "-A");
  const t = await C.changes(dir);
  assert.ok(t.length < 16000, String(t.length)); for (let i = 0; i < 9; i++) assert.ok(t.includes(`file f${i}.txt`));
});

test("the message: the style goes along, the answer is tidied, nothing to commit is said", async () => {
  const { dir, git, put } = repo(); put("a.py", "one\n"); git("add", "-A"); git("commit", "-qm", "chore(x): begin here");
  assert.deepEqual(await C.message(dir, { go: () => { throw new Error("asked"); } }), { t: "There is nothing to commit." });
  put("a.py", "two\n"); let asked = "";
  assert.deepEqual(await C.message(dir, { not: "old words", go: async (p) => { asked = p; return "```\nfix(x): say two\n```"; } }), { text: "fix(x): say two" });
  assert.match(asked, /chore\(x\): begin here/); assert.match(asked, /<already_suggested>\nold words/);
  assert.equal((await C.message(dir, { go: async () => "" })).text, undefined);
  assert.equal(C.tidy('"Add a thing"'), "Add a thing");
});
