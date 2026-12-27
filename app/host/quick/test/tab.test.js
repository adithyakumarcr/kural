const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), net = require("net");
const { createHost } = require("../../host"), fim = require("../fim"), ollama = require("./fake-ollama");

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-t-")));
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (f()) return; throw new Error("never: " + f); };

test("what the model on this computer wrote: only what belongs at the cursor", () => {
  const t = (raw, before, after = "", file = "a.py") => fim.tidy(raw, { path: file, before, after });
  assert.equal(t("xs)\nprint(1)", "total = sum(", ""), "xs)");
  assert.equal(t("h: float) -> float:", "def area(", ")"), "h: float", "closes no more than is open");
  assert.equal(t("foo(a))", "x = ", ""), "foo(a)");
  assert.equal(t('f"Hello, {name}")', "    print(", ")"), 'f"Hello, {name}"');
  assert.equal(t("a + b  # add them", "    return ", ""), "a + b");
  assert.equal(t("# and now we do it", "x = 1\n", ""), "", "chatter");
  assert.equal(t("    return a\n\n\ndef other():", "def f(a):\n    # add one\n    ", ""), "return a");
  assert.equal(t("\n    x = 1\n    return x\ny = 2", "def f():", ""), "\n    x = 1\n    return x");
  assert.equal(t("\n  a();\n}\nfoo();", "function f() {", "", "a.js"), "\n  a();\n}");
  assert.equal(t("total = 0\n    return total", "def f():\n    ", "\n    return total"), "total = 0");
  // broken off by the length limit
  const cut = (raw, before, file = "a.py") => fim.tidy(raw, { path: file, before, after: "" }, true), many = Array.from({ length: 12 }, (_, i) => `offset${i + 2}`).join(", ");
  assert.equal(cut(`\n    def __init__(self, name, diameter, length, offset, ${many}, offset1`, "class Tool:"), "\n    def __init__(self, name, diameter, length, offset");
  assert.equal(cut("def a(self):\n        return 1\n\n    def list_to", "class Tool:\n    "), "def a(self):\n        return 1");
  assert.equal(cut("0, 0, 0, 0, 0, 0, 0, 0, 0", "x = ["), "0, 0"); assert.equal(cut("2, 3, 5, 7, 11, 1", "primes = ["), "2, 3, 5, 7, 11"); assert.equal(cut("used to create a new fi", "The tool is ", "a.md"), "used to create a new"); assert.equal(cut("offsetoffsetoff", "x = "), "");
  assert.equal(cut("0xffffffff, 0x1", "MASK = ["), "0xffffffff", "a number stays the number it is"); assert.equal(cut("1000000000, 20", "x = ["), "1000000000"); assert.equal(cut("ein längeres Gemüs", "Das ist ", "a.md"), "ein längeres");
  assert.equal(cut("width, height, width, height, width, height, width, hei", "f("), "width, height, width");
  assert.equal(t("x1, x2, x3, x4, x5)", "f("), "x1, x2, x3, x4, x5)", "a list that ends is his to take");
  assert.equal(fim.spot("a.py", "x = 1", "").block, false); assert.equal(fim.spot("a.py", "if x:", "").block, true); assert.equal(fim.spot("a.js", "f(", ")").block, false);
});

test("on a Mac: Ollama is opened as the app it is, only at its usual address; Apple's chips have room for the larger model", () => {
  const { opener, apple } = require("../local"), at = (u) => new URL(u), app = "/Applications/Ollama.app/Contents/Resources/ollama", usual = at("http://127.0.0.1:11434");
  assert.deepEqual(opener(app, usual, "darwin"), ["/usr/bin/open", ["-g", "-j", "-a", "/Applications/Ollama.app"]]); assert.equal(opener("/opt/homebrew/bin/ollama", usual, "darwin"), null); assert.equal(opener(app, at("http://127.0.0.1:11500"), "darwin"), null); assert.equal(opener("/usr/bin/ollama", usual, "linux"), null);
  const fs = require("fs"), path = require("path"), top = fs.realpathSync(fs.mkdtempSync(path.join(require("os").tmpdir(), "kural-ol-"))), inApp = path.join(top, "Ollama.app/Contents/Resources/ollama"), link = path.join(top, "ollama"); fs.mkdirSync(path.dirname(inApp), { recursive: true }); fs.writeFileSync(inApp, ""); fs.symlinkSync(inApp, link);      // the app's link in /usr/local/bin
  assert.deepEqual(opener(link, usual, "darwin")?.[1].at(-1), path.join(top, "Ollama.app")); fs.rmSync(top, { recursive: true });
  assert.ok(apple("arm64", 16 * 2 ** 30)); assert.ok(!apple("arm64", 8 * 2 ** 30)); assert.ok(!apple("x64", 64 * 2 ** 30));
});
test("Tab completion on this computer: the offer, the download, the files around, one request at a time", async (t) => {
  const o = await ollama.start({ models: [], token: 2, pull: 300 }), data = tmp(), repo = tmp(), r = path.basename(repo);
  process.env.KURAL_TEST_OLLAMA = o.url; process.env.FAKE_QUICK_LOG = path.join(tmp(), "log"); process.env.FAKE_QUICK_DELAY = "450";
  fs.writeFileSync(path.join(repo, "a.py"), "x"); fs.writeFileSync(path.join(repo, ".env"), "KEY=1"); fs.writeFileSync(path.join(repo, "b.py"), "def helper():\n    pass\n");
  const h = await createHost({ data, areas: ["projects", "quick"], options: { claude: { bin: require.resolve("./fake-claude.js") }, quick: { ollama: { vram: 5000, bin: "/bin/ollama" } } } });
  t.after(async () => { await h.close(); await o.close(); delete process.env.KURAL_TEST_OLLAMA; delete process.env.FAKE_QUICK_DELAY; });
  const { id } = await h.handlers["project.add"]({ folders: [repo] });
  const info = JSON.parse(fs.readFileSync(path.join(data, "bridge.json"))), s = net.connect(info.socket), got = []; let rest = ""; t.after(() => s.destroy());
  s.setEncoding("utf8"); s.on("data", (d) => { const l = (rest + d).split("\n"); rest = l.pop(); got.push(...l.map((x) => JSON.parse(x))); });
  const send = (name, args) => s.write(JSON.stringify({ name, args }) + "\n");
  send("hello", { token: info.token, project: id, pid: 1 });
  let n = 0;
  const ask = async (args) => { const a = ++n, mine = () => got.find((m) => m.name === "answer" && m.args.a === a); send("ai.tab", { a, path: `${r}/a.py`, after: "", ...args }); await until(mine); return mine().args; };
  const tab = () => h.ctx.S.tab, generated = () => o.seen.filter((x) => x.url === "/api/generate" && x.body.prompt);

  // no model: Claude answers, slowly, and the faster way is offered
  assert.deepEqual((await ask({ before: "total = sum(", after: ")" })).v, { text: "xs" });
  await until(() => tab()?.ask); assert.equal(tab().n, undefined, "by itself: no dialog"); assert.equal(tab().local, "nomodel"); assert.equal(tab().big, false, "5 GB free: only the small one");
  assert.equal(o.seen.filter((x) => x.url === "/api/pull").length, 0, "nothing is fetched by itself");
  await h.handlers["tab.do"]({ what: "download", model: "qwen2.5-coder:1.5b-base" });
  await until(() => tab().job?.percent > 0); await until(() => tab().local === "ready" && !tab().job);
  assert.equal(tab().engine, "local"); assert.equal(h.ctx.S.prefs.tabAsked, true);
  await until(() => got.some((m) => m.name === "tab" && m.args.engine === "local"));

  const v = (await ask({ before: "total = sum(", top: "import math", others: [{ path: `${r}/b.py`, text: "def helper():" }, { path: `${r}/.env`, text: "KEY=1" }] })).v;
  assert.deepEqual(v, { text: "xs)", by: "local" });
  const p = generated().at(-1).body;
  assert.match(p.prompt, /^<\|repo_name\|>[^\n]*\n<\|file_sep\|>[^\n]*b\.py\ndef helper\(\):\n<\|file_sep\|>[^\n]*a\.py\n<\|fim_prefix\|>import math\ntotal = sum\(<\|fim_suffix\|><\|fim_middle\|>$/);
  assert.doesNotMatch(p.prompt, /KEY=1/); assert.equal(p.raw, true); assert.ok(p.keep_alive); assert.ok(p.options.stop.includes("\n"));

  assert.equal((await ask({ before: "NAMES = [" })).v.text, "name1", "a list without an end");

  // he types on: the old request is broken off at once
  const before = o.seen.filter((x) => x.url === "cancelled").length;
  send("ai.tab", { a: 700, path: `${r}/a.py`, before: "SLOWLY = (", after: "" }); await until(() => generated().at(-1).body.prompt.includes("SLOWLY")); send("ai.stop", { a: 700 });
  await until(() => o.seen.filter((x) => x.url === "cancelled").length > before); assert.equal(got.some((m) => m.name === "answer" && m.args.a === 700), false);
  assert.equal((await ask({ path: `${r}/.env`, before: "KEY=" })).ok, false);

  // Claude chosen: the model leaves the memory; off: nothing
  await h.handlers["tab.do"]({ what: "claude" }); assert.deepEqual((await ask({ before: "total = sum(", after: ")" })).v, { text: "xs" }); await until(() => o.seen.some((x) => x.body.keep_alive === 0));
  await h.handlers["tab.do"]({ what: "off" }); assert.match((await ask({ before: "x" })).t, /off/);
});

test("Not now is remembered; a failed download says why; Ollama that doesn't answer", async (t) => {
  const o = await ollama.start({ models: [] }); process.env.KURAL_TEST_OLLAMA = o.url;
  const h = await createHost({ data: tmp(), areas: ["quick"], options: { quick: { ollama: { vram: 9000, bin: "" } } } });
  t.after(async () => { await h.close(); delete process.env.KURAL_TEST_OLLAMA; });
  const tab = () => h.ctx.S.tab;
  await h.handlers["tab.do"]({ what: "local" }); assert.equal(tab().ask, true); assert.equal(tab().n, 1, "asked for: it may come in the middle of the window"); assert.equal(tab().big, true); assert.equal(tab().engine, "local");
  await h.handlers["tab.do"]({ what: "no" }); assert.equal(tab().ask, false); assert.equal(h.ctx.S.prefs.tabAsked, true);
  h.ctx.areas.quick.tabLook(); await h.handlers["tab.do"]({ what: "check" }); assert.equal(tab().ask, false);
  await o.close();
  await h.handlers["tab.do"]({ what: "offer" }); assert.equal(tab().local, "missing");
});
