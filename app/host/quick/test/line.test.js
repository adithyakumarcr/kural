// The line for the terminal: what is asked with, what is shown of the answer, and what never leaves.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), { execFileSync } = require("child_process");
const { createHost } = require("../../host"), L = require("../line"), ollama = require("./fake-ollama");
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-l-"))), until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (f()) return; throw new Error("never: " + f); };

test("what the model wrote: the whole line or nothing", () => {
  const t = (raw, line, more = {}, seen) => L.tidy(raw, { line, cwd: "/p", ...more }, more.from || "local", seen), w = { words: true };
  assert.equal(t(" origin main\nls", "git push "), "git push origin main"); assert.equal(t("sh origin", "git pu"), "git push origin"); assert.equal(t(" origin", "git pu"), "", "a word that isn't finished"); assert.equal(t("", "ls "), "");
  assert.equal(t("us", "git stas"), "", "no such git command"); assert.equal(t("h pop", "git stas"), "git stash pop"); assert.equal(t("us", "npm test && git stas"), ""); assert.equal(t("us -s", "git stat"), "git status -s"); assert.equal(t("foo", "git "), ""); assert.equal(t(" --all", "git lg"), "", "half a word"); assert.equal(t("--all", "git lg "), "git lg --all", "an alias he wrote whole"); assert.equal(t("sion", "git --ver"), "git --version"); assert.equal(t("ck", "git add sta"), "git add stack");
  assert.equal(t("rm -rf build", "delete the folder build", w), "rm -r build"); assert.equal(t("git reset --hard HEAD", "throw it all away", w), ""); assert.equal(t("sudo rm x", "delete x", w), "");
  for (const x of ["ssh pi@10.0.0.4 reboot", "ros2 topic pub /cmd_vel x"]) assert.equal(t(x, "start the robot", w), "", x);
  assert.equal(t("ls\x1b[A", "show the files", w), ""); assert.equal(t("a\rrm -r b", "show the files", w), "");
  const c = { from: "claude" }; assert.equal(t("Sure!", "git ", c), ""); assert.equal(t("<cmd>git status</cmd>", "git ", c), "git status"); assert.equal(t("<cmd>ls</cmd>", "git ", c), ""); assert.equal(t('<cmd>git commit -m "Add x</cmd>', "git commit ", c), 'git commit -m "Add x"');
  const s = { changes: "file a\n+b" }; assert.equal(t(" Add $(rm x) `b`", "git commit -m \"", {}, s), 'git commit -m "Add (rm x) b"', "nothing in a message runs"); assert.equal(t(" Add b", "git commit", {}, s), 'git commit -m "Add b"'); assert.equal(t(" round it", "git commit -am 'scale: ", {}, s), "git commit -am 'scale: round it'"); assert.equal(t(" Add b", "commit everything", w, s), 'git commit -am "Add b"');
});
test("through the bridge: the state of Git and the changes, without passwords; only in folders of the project; off is off", async (t) => {
  let say = "sh origin main"; const o = await ollama.start({ token: 1, say: () => say }); const data = tmp(), repo = tmp(), git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=a", "-c", "user.email=a@b", ...a]);
  git("init", "-q", "-b", "feat"); fs.writeFileSync(path.join(repo, "a.py"), "x = 1\n"); git("add", "."); git("commit", "-qm", "First one"); fs.writeFileSync(path.join(repo, "a.py"), "x = 2\n"); fs.writeFileSync(path.join(repo, ".env"), "KEY=hunter2\n");
  const h = await createHost({ data, areas: ["projects", "quick"], options: { claude: { bin: "" }, quick: { ollama: { url: o.url } } } }), { id } = await h.handlers["project.add"]({ folders: [repo] }); await h.handlers["project.trust"]?.({ id, repo: path.basename(repo), yes: true });
  const info = JSON.parse(fs.readFileSync(path.join(data, "bridge.json"))), s = net.connect(info.socket), got = []; let rest = "", n = 0; t.after(async () => { s.destroy(); await h.stop?.(); await o.close(); });
  s.setEncoding("utf8"); s.on("data", (d) => { const l = (rest + d).split("\n"); rest = l.pop(); got.push(...l.map((x) => JSON.parse(x))); });
  const send = (name, args) => s.write(JSON.stringify({ name, args }) + "\n"), ask = async (line, more) => { const a = ++n, mine = () => got.find((m) => m.name === "answer" && m.args.a === a); send("ai.line", { a, line, cwd: repo, shell: "bash", ...more }); await until(mine); return mine().args; }, prompts = () => o.seen.filter((x) => x.url === "/api/generate").map((x) => x.body.prompt);
  send("hello", { token: info.token, project: id, pid: 1 });
  assert.equal((await ask("git pu", { last: ["git status", "export TOKEN=abc123"] })).v.text, "git push origin main"); assert.match(prompts().at(-1), /## feat/); assert.match(prompts().at(-1), /\$ git status\n\$ git pu$/); assert.ok(!prompts().at(-1).includes("abc123"));
  say = " Set x to two"; assert.equal((await ask('git commit -m "')).v.text, 'git commit -m "Set x to two"'); assert.match(prompts().at(-1), /\+x = 2/); assert.ok(prompts().at(-1).includes(".env") && !prompts().at(-1).includes("hunter2"));
  say = "git push origin HEAD"; assert.equal((await ask("push this branch", { words: true })).v.text, "git push origin HEAD"); await ask("git pu", { cwd: os.tmpdir() }); assert.ok(!prompts().at(-1).includes("git status:"), "outside the project Git isn't asked");
  const before = prompts().length; for (const l of ["export API_KEY=1 ", "ssh pi@robot ", "ros2 topic pub "]) assert.equal((await ask(l)).ok, false, l);
  await h.handlers["prefs.set"]({ set: { tabTerm: false } }); await until(() => got.some((m) => m.name === "tab" && m.args.term === false)); assert.equal((await ask("git pu")).ok, false); assert.equal(prompts().length, before);
});
