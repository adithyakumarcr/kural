const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), net = require("net");
const { createHost } = require("../../host"), { main } = require("../../main");

process.env.KURAL_TEST_OLLAMA = "http://127.0.0.1:1";      // never the real Ollama of this computer
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-q-")));
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) if (f()) return; throw new Error("never: " + f); };

test("Ctrl+K and Tab: answered through the bridge, secret files and context folders are not sent, a limit per minute", async () => {
  const data = tmp(), repo = tmp(), log = path.join(tmp(), "log"); process.env.FAKE_QUICK_LOG = log;
  fs.writeFileSync(path.join(repo, "a.py"), "x"); fs.writeFileSync(path.join(repo, ".env"), "K=1");
  const h = await createHost({ data, areas: ["projects", "quick"], options: { claude: { bin: require.resolve("./fake-claude.js") }, quick: { ollama: { url: "http://127.0.0.1:1" } } } });
  const { id } = await h.handlers["project.add"]({ folders: [repo] }), r = path.basename(repo);
  const info = JSON.parse(fs.readFileSync(path.join(data, "bridge.json"))), s = net.connect(info.socket), got = []; let rest = "";
  s.setEncoding("utf8"); s.on("data", (d) => { const l = (rest + d).split("\n"); rest = l.pop(); got.push(...l.map((x) => JSON.parse(x))); });
  const send = (name, args) => s.write(JSON.stringify({ name, args }) + "\n");
  send("hello", { token: info.token, project: id, pid: 1 });
  let n = 0;
  const ask = async (name, args) => { const a = ++n, mine = () => got.find((m) => m.name === "answer" && m.args.a === a); send(name, { a, ...args }); await until(mine); return mine().args; };
  const asked = () => fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const edit = { path: `${r}/a.py`, text: "    return 1", before: "def f():", after: "", words: "return two" };
  assert.deepEqual(await ask("ai.tab", { path: `${r}/a.py`, before: "total = sum(", after: ")" }), { a: 1, ok: true, v: { text: "xs" } });
  assert.deepEqual((await ask("ai.edit", edit)).v, { text: "    return 2" });
  assert.deepEqual((await ask("ai.edit", { ...edit, say: true, words: "what?" })).v, { t: "It returns two." });
  for (const x of asked().filter((x) => x.start)) {
    assert.ok(x.args.includes("--safe-mode")); assert.equal(x.args[x.args.indexOf("--tools") + 1], ""); assert.equal(x.cwd, path.join(data, "quick", "empty")); assert.ok(!x.args.includes("--permission-mode"));
  }
  for (const [id, bin, t] of [["login", "x", /Sign in to Claude/], ["claude", "", /needs Claude Code/], ["limit", "x", /Limit reached/]]) {
    h.ctx.areas.claude = { account: { bin: () => bin, blocked: () => id } }; h.ctx.S.faults = [{ id: "limit", t: "Limit reached." }]; assert.match((await ask("ai.edit", edit)).t, t, "the box says why");
  }
  delete h.ctx.areas.claude; h.ctx.S.faults = [];
  assert.deepEqual(asked().filter((x) => x.ask).map((x) => x.model), ["haiku", "sonnet", "haiku"]);
  const count = asked().filter((x) => x.ask).length;
  for (const bad of [`${r}/.env`, "other/a.py", `${r}/../x`]) assert.equal((await ask("ai.tab", { path: bad, before: "K=", after: "" })).ok, false, bad);
  h.handlers["prefs.set"]({ set: { tab: false } }); assert.match((await ask("ai.tab", { path: `${r}/a.py`, before: "x", after: "" })).t, /off/); h.handlers["prefs.set"]({ set: { tab: true } });
  await h.handlers["project.set"]({ id, set: { repos: [{ id: r, access: "context" }] } });
  { const r = await ask("ai.edit", edit); assert.match(r.t, /context only/); assert.equal(r.never, true, "Try again would say the same"); }
  assert.equal(asked().filter((x) => x.ask).length, count, "nothing refused reached claude");
  assert.equal((await ask("ai.edit", { ...edit, say: true })).ok, true);
  await h.handlers["project.set"]({ id, set: { repos: [{ id: r, access: "edit" }] } });
  assert.match((await ask("ai.edit", { ...edit, words: "NOT LOGGED" })).t, /Sign in/);
  // no internet: said after some seconds, not after the ten tries of Claude Code
  assert.match((await ask("ai.edit", { ...edit, words: "AWAY" })).t, /can’t be reached/); assert.match((await ask("ai.edit", { ...edit, say: true, words: "CROWD" })).t, /too busy/); assert.deepEqual((await ask("ai.edit", { ...edit, words: "BLINK" })).v, { text: "    return 2" });
  // cancelled: no answer comes, and the process is free for the next
  send("ai.edit", { a: 500, ...edit, words: "SLOW" }); await until(() => asked().some((x) => x.ask?.includes("SLOW"))); send("ai.stop", { a: 500 });
  assert.equal((await ask("ai.edit", edit)).ok, true); assert.ok(!got.some((m) => m.args.a === 500));
  let refused = 0; for (let i = 0; i < 25; i++) if (/Too many/.test((await ask("ai.edit", edit)).t || "")) refused++;
  assert.ok(refused >= 5);
  s.destroy(); await h.close();
});

test("the host as main.js starts it: Ctrl+K and Tab find claude, and a claude that doesn't start stands in host.log", async (t) => {
  const data = tmp(), repo = tmp(), home = process.env.HOME; process.env.HOME = tmp(); process.env.KURAL_CLAUDE = require.resolve("./fake-claude.js"); process.env.FAKE_QUICK_LOG = path.join(tmp(), "log");
  fs.writeFileSync(path.join(repo, "a.py"), "x");
  const h = await main({ on() {}, postMessage() {} }, data, () => {});
  t.after(async () => { await h.close(); process.env.HOME = home; delete process.env.KURAL_CLAUDE; delete process.env.FAKE_QUICK_BROKEN; });
  const { id } = await h.handlers["project.add"]({ folders: [repo] }), r = path.basename(repo);
  const info = JSON.parse(fs.readFileSync(path.join(data, "bridge.json"))), s = net.connect(info.socket), got = []; let rest = ""; t.after(() => s.destroy());
  s.setEncoding("utf8"); s.on("data", (d) => { const l = (rest + d).split("\n"); rest = l.pop(); got.push(...l.map((x) => JSON.parse(x))); });
  const send = (name, args) => s.write(JSON.stringify({ name, args }) + "\n"); send("hello", { token: info.token, project: id, pid: 1 });
  const ask = async (a, name, args) => { send(name, { a, path: `${r}/a.py`, before: "", after: "", ...args }); const mine = () => got.find((m) => m.name === "answer" && m.args.a === a); await until(mine); return mine().args; };
  assert.deepEqual((await ask(1, "ai.tab", { before: "total = sum(", after: ")" })).v, { text: "xs" });
  assert.deepEqual((await ask(2, "ai.edit", { text: "    return 1", words: "return two" })).v, { text: "    return 2" });
  process.env.FAKE_QUICK_BROKEN = "1";
  assert.equal((await ask(3, "ai.edit", { text: "x", words: "what?", say: true })).ok, false);
  await until(() => /quick: claude ended.*broken on purpose/s.test(fs.readFileSync(path.join(data, "host.log"), "utf8")));
});

test("Ctrl+K in German on an English file: the words in the code stay English", () => {
  assert.match(require("../prompts").EDIT_SYSTEM, /stay in the language the file has, also when the instruction is in another one/);      // Claude wrote a German error message into it
});
test("lines around the region that the reply repeats are taken off", () => {
  const { trimEcho } = require("../prompts"), before = 'def gaps(p):\n    """Nothing seen."""', after = "\nprint(gaps([]))";
  assert.equal(trimEcho('def gaps(p):\n    """Nothing seen."""\n    return 2', "    return 1", before, after), "    return 2");
  assert.equal(trimEcho("    return 2\n\nprint(gaps([]))", "    return 1", before, after), "    return 2");
  assert.equal(trimEcho("    return 2", "    return 1", before, after), "    return 2");
  assert.equal(trimEcho("    }\n    x()", "    y()", "if (a) {\n    }", ""), "    }\n    x()");      // too little to be sure
});

test("the one who talks with him: streamed as it is written, light and without tools, and taken back at once", async () => {
  const data = tmp(), log = path.join(tmp(), "log"), was = process.env.FAKE_QUICK_LOG; process.env.FAKE_QUICK_LOG = log; const h = await createHost({ data, areas: ["quick"], options: { claude: { bin: require.resolve("./fake-claude.js") } } }), Q = h.ctx.areas.quick;
  try {
    const got = [], o = (stop) => ({ signal: stop.signal, more: (t) => got.push(t), thinks() {} }); assert.deepEqual(await Q.talk("What is it?", "You talk.", o(new AbortController())), { text: "It returns two." }); assert.deepEqual(got, ["It returns two."]);
    const s = new AbortController(), t = Date.now(), slow = Q.talk("SLOW", "You talk.", o(s)); setTimeout(() => s.abort(), 30); assert.deepEqual(await slow, { cancelled: true }); assert.ok(Date.now() - t < 2000); assert.equal((await Q.talk("NOT LOGGED", "You talk.", o(new AbortController()))).error, "login");
    for (const [q, error] of [["AWAY", "offline"], ["CROWD", "busy"], ["BLINK", undefined]]) assert.equal((await Q.talk(q, "You talk.", o(new AbortController()))).error, error, q);      // said at once, not after 25 s
    const first = fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)).find((x) => x.start), start = first.args, arg = (n) => start[start.indexOf(n) + 1]; assert.equal(first.title, "1", "no two more requests for a title with every question"); assert.equal(arg("--model"), "haiku"); assert.equal(arg("--effort"), "low"); assert.equal(arg("--tools"), ""); assert.ok(start.includes("--safe-mode"));
  } finally { process.env.FAKE_QUICK_LOG = was; await h.close(); }
});

test("why there is no answer: the last words of Claude Code name the reason, else the plain sentence", () => {
  const { why } = require(".."), raw = (t) => why({ error: "claude", raw: t });
  assert.match(raw("API Error: Unable to connect to API (ENOTFOUND)"), /Is the internet there/); assert.match(raw("Invalid API key · Please run /login"), /Sign in/); assert.match(raw("API Error: 529 Overloaded"), /too busy/);
  assert.match(raw("Something broke"), /can’t answer just now/); assert.match(raw(undefined), /can’t answer just now/); assert.match(why({ error: "slow" }), /too long/); assert.match(why({ error: "missing" }), /isn’t installed/);
});
