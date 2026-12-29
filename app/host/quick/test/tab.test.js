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

test("in a comment: words on this line, after a complete one the code; no formula and no code where words belong", () => {
  const t = (raw, before, after = "", file = "a.py") => fim.tidy(raw, { path: file, before, after }), py = "x = 1\n\n";
  assert.equal(t(" area of a rectangle\ndef area(w, h):", `${py}#`), " area of a rectangle"); assert.equal(t("area\nb", `${py}# `), "area"); assert.equal(t("gest side", `${py}# the lon`), "gest side");
  assert.equal(t("\ndef area(w, h):\n    return w * h\n\nx", `${py}# area of a rectangle`), "\ndef area(w, h):\n    return w * h", "a complete one: the code below it");
  assert.equal(t("area of it", `${py}#`), " area of it", "with the space he left out"); assert.equal(t("# area of it", `${py}#`), " area of it", "not a second sign");
  for (const bad of ["return w * h", "import os", "a.b = 3", "api:", "Copyright 2020 Somebody", "-*- coding: utf-8 -*-", "geo.py", "!/bin/bash"]) assert.equal(t(bad, `${py}#`), "", bad);
  assert.equal(t("gitude = 11.2", `${py}# lon`), ""); assert.equal(t("\n# b = 2", `${py}# the first of it`), ""); assert.equal(t("\n# b = 2", `${py}# a = 1`), "\n# b = 2"); assert.equal(t("\n# and the second", `${py}# the first`), "", "after a finished comment comes code"); assert.equal(t(" to the origin", `${py}# move `), "to the origin"); assert.equal(t("\n# and the third", `${py}# the first\n# the second`), "\n# and the third", "several lines of comment go on");
  assert.equal(t("return the width of it", `${py}# `), "return the width of it", "these are words");
  assert.equal(t("!/bin/bash", "#", "", "run.sh"), "!/bin/bash"); assert.equal(t("!/bin/bash", "#", "", "a.yaml"), ""); assert.equal(t("!/bin/bash", "#", "", "a.md"), ""); assert.equal(t("Kural", "#", "", "a.md"), " Kural"); assert.equal(t("# Use", "# Kural\n\n#", "", "a.md"), "# Use");
  for (const [file, sign] of [["a.js", "//"], ["a.sql", "--"], ["a.yaml", "#"], ["Dockerfile", "#"], [".gitignore", "#"], ["requirements.txt", "#"], ["a.html", "<!--"], ["a.css", "/*"], ["a.lisp", ";;"], ["a.tex", "%"]]) assert.equal(t("what it does\nx", `a\n${sign}`, "", file), " what it does", file);
  assert.equal(t("what it does */", "a;\n/*", " */\nb", "a.js"), " what it does"); assert.equal(t("include <vector>", "#", "", "a.cpp"), "include <vector>");
  assert.equal(fim.spot("run", "#!/bin/sh\n#", "").note, true, "a script without an ending"); assert.equal(fim.spot("a.js", "a\n  *b", "").note, false);
  // a docstring that was just opened
  const d = 'def f(a):\n    """'; assert.equal(t("\n    Adds one.\n    ", d, '"""\n    return a'), "Adds one."); assert.equal(t("\n    Adds one.\n", d, "\n    return a"), 'Adds one."""'); assert.equal(t("x = 1", `${d}Adds one."""`, ""), "x = 1");
  assert.match(fim.prompt({ path: "a.py", before: "x\n#", after: "" }), /x\n# <\|fim_suffix/); assert.match(fim.prompt({ path: "a.sh", before: "#", after: "" }), /<\|fim_prefix\|>#<\|fim_suffix/);
});

test("an answer that Kural ends itself is an answer; without words for a comment it asks once more; taken back is taken back", async (t) => {
  let say = () => "";
  const o = await ollama.start({ token: 1, say: (b) => say(b) }), local = require("../local")({ url: o.url }), model = "qwen2.5-coder:1.5b-base"; t.after(() => o.close());
  const ask = (before, more) => local.complete(model, { path: "a.py", before, after: "", calm: true, ...more }, new AbortController().signal), long = Array.from({ length: 40 }, (_, i) => `line${i} = 1`).join("\n");
  say = () => ` area of it\n${long}`; assert.deepEqual(await ask("x = 1\n#"), { text: " area of it" });
  say = () => `\ndef f():\n    return 1\n\n\ndef g():\n${long}`; assert.deepEqual(await ask("x = 1\n# area of it"), { text: "\ndef f():\n    return 1" });
  say = () => `def f():\n    return 1\n\ny = 2\n${long}`; assert.deepEqual(await ask("x = 1\n\n"), { text: "def f():\n    return 1" }); assert.equal(o.seen.filter((x) => x.url === "/api/generate").length, 3);
  say = (b) => (b.endsWith("# The ") ? "width of it" : "import os"); assert.deepEqual(await ask("x = 1\n#"), { text: " The width of it" }); assert.equal(o.seen.filter((x) => x.url === "/api/generate").length, 5);
  // a finished comment: the model ends the line, or goes on with one more comment; asked once more from the next line on, the code comes
  for (const first of ["\n", "", "\n# and then the height"]) { say = (b) => (b.endsWith("# area of it\n") ? "def area(w, h):\n    return w * h\n\nx = 1" : first); assert.deepEqual(await ask("x = 1\n# area of it"), { text: "\ndef area(w, h):\n    return w * h" }, JSON.stringify(first)); }
  const asks = () => o.seen.filter((x) => x.url === "/api/generate").length, n = asks(); assert.deepEqual(await ask("x = 1\n# area of it", { after: "\nw * h" }), { text: "" }, "its code stands there already"); assert.equal(asks(), n + 1);
  say = () => "\n# second line"; assert.deepEqual(await ask("# first line\n# and more"), { text: "\n# second line" }, "several lines of comment go on");
  say = () => "\u8fd4\u56de\u9762\u79ef"; assert.deepEqual(await ask("x = 1\n# "), { text: "\u8fd4\u56de\u9762\u79ef" }, "words in other scripts");
  assert.equal(fim.enough("wide wid", { path: "a.py", before: "x = 1\n#", after: "", start: fim.START }, true), false, "no half words");
  const stop = new AbortController(), p = local.complete(model, { path: "a.py", before: "SLOWLY\n#", after: "" }, stop.signal); await until(() => /SLOWLY/.test(o.seen.at(-1).body.prompt)); stop.abort(); assert.deepEqual(await p, { cancelled: true }); await until(() => o.seen.at(-1).url === "cancelled");
});

test("a comment gets words, not the first line of a script once more and not a step of a workflow", () => {
  const w = (path, before, l) => fim.words(l, { path, before, after: "\nset -e\n" });
  assert.equal(w("run.sh", "#!/bin/sh\n# ", "!/bin/sh"), ""); assert.equal(w("run.sh", "#", "!/bin/sh"), "!/bin/sh"); assert.equal(w("run.sh", "#!/bin/sh\n# ", "Runs the tests"), "Runs the tests");
  assert.equal(w("ci.yaml", "steps:\n  # ", "- uses: actions/setup-python@v4"), ""); assert.equal(w("ci.yaml", "steps:\n  # ", "- name: Set up Python"), ""); assert.equal(w("ci.yaml", "steps:\n  # ", "The tests"), "The tests");
});
test("Markdown: a title's signs once, something for an empty line, never only signs; a block of code counts as its language", async (t) => {
  const m = (raw, before, after = "") => fim.tidy(raw, { path: "a.md", before, after }), doc = "# Kural\n\n## Use\n\nStart it.\n\n";
  for (const [raw, line, want] of [["#", "##", ""], ["## Install", "##", " Install"], [" Install\nx", "##", " Install"], ["## Install", "## ", "Install"], ["Install", "#", "# Install"], ["# Use", "#", ""], ["Copyright (c) 2019", "## ", ""], ["-", "- ", ""], ["- a thing", "- ", "a thing"], ["a thing", "- ", "a thing"], ["`", "```bash", ""], ["|---|", "", "|---|"]]) assert.equal(m(raw, doc + line), want, `${line} + ${raw}`);
  assert.equal(m("# Other", "# Kural\n"), "", "no second title for the whole file"); assert.equal(m("\nIt does this.", "# Kural\n", "\nMore."), "\nIt does this.\n", "what stands below stays a paragraph of its own");
  assert.match(fim.prompt({ path: "a.md", before: `${doc}#`, after: "" }), /\n## <\|fim_suffix/); assert.match(fim.prompt({ path: "a.md", before: `${doc}##`, after: "" }), /\n## <\|fim_suffix/);
  assert.equal(fim.spot("a.md", "```bash\n# copy", "").note, true); assert.equal(fim.spot("a.md", "```js\n// copy", "").note, true); assert.equal(fim.spot("a.md", "```bash\nls\n```\n# copy", "").note, false);
  assert.equal(fim.words("## Install", { path: "a.md", before: `${doc}##`, after: "" }), " Install", "Claude's answers too");
  // nothing for an empty line: asked once more, with a beginning
  let say = () => ""; const o = await ollama.start({ token: 1, say: (b) => say(b) }), local = require("../local")({ url: o.url }); t.after(() => o.close());
  const ask = (before, after = "") => local.complete("qwen2.5-coder:1.5b-base", { path: "a.md", before, after, calm: true }, new AbortController().signal);
  say = (b) => (b.endsWith("## Use\n\nThis ") ? "starts it." : ""); assert.deepEqual(await ask("# Kural\n\n## Use\n", "\nStart it."), { text: "\nThis starts it.\n" });
  say = (b) => (b.endsWith("Start it.\n\n## ") ? "Stop" : "\n"); assert.deepEqual(await ask("# Kural\n\nStart it.\n"), { text: "\n## Stop" });
  const n = o.seen.length; say = () => ""; assert.deepEqual(await ask("# Kural\n\nOne.\n", "\nTwo."), { text: "" }); assert.equal(o.seen.length, n + 1, "between two paragraphs nothing is made up");
});

test("values in brackets: whole entries, the closing bracket stays, a closed string is not left", async (t) => {
  const f = (raw, before, after = "", cut = false, file = "a.sql") => fim.tidy(raw, { path: file, before, after }, cut), into = "INSERT INTO parts (name, weight) VALUES (";
  assert.equal(f("'bolt', 0.5), ('nut', 0.3), ('scr", into, "", true), "'bolt', 0.5), ('nut', 0.3)"); assert.equal(f("'bolt', 0.5);", into), "'bolt', 0.5);"); assert.equal(f("'bolt', 0.5);", into, ")"), "'bolt', 0.5");
  const py = '    db.execute("INSERT INTO parts VALUES ('; assert.equal(f('?, ?)", (name, weight))', py, '")\n', false, "a.py"), "?, ?)"); assert.equal(f('?, ?)", (name, weight))', py, "", false, "a.py"), '?, ?)", (name, weight))');
  assert.equal(f("a, b);", "  run(", "\n});\n", false, "a.js"), "a, b);", "what stands below may close more than is known here");
  const o = await ollama.start({ token: 40, say: () => "'a', 1), ('b', 2), ('c', 3), ('d', 4), ('e', 5), ('f', 6), ('g', 7)" }), local = require("../local")({ url: o.url }); t.after(() => o.close());
  const { text } = await local.complete("qwen2.5-coder:1.5b-base", { path: "a.sql", before: into, after: "" }, new AbortController().signal); assert.match(text, /^'a', 1\)(, \('\w', \d\))+$/, text);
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
