// Settings > Plugins on the host's side, with the stand-ins for Claude Code and Codex (fake.js). No network: what is on GitHub comes from a stand-in of fetch.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, place, until } = require("../../claude/test/help"), core = require("../core"), { folder, put, SHA } = require("./fake");
const { STATE } = require("../../../protocol/messages.mjs");
const refused = (p, why) => assert.rejects(p, (e) => e.why === why || assert.fail(`${e.why}: ${e.message}`));
/** A marketplace of his own, a folder. */
function own(w, more = {}) { const root = path.join(w.base, "weld-tools"); folder(path.join(root, "plugins/torch"), { name: "torch", version: "2.0.0", about: "Knows the torches", skills: ["gas-first"], hook: "sh check.sh", ...more }); put(path.join(root, ".claude-plugin/marketplace.json"), { name: "weld-tools", plugins: [{ name: "torch", version: "2.0.0", description: "Knows the torches", source: "./plugins/torch" }, { name: "leads-out", version: "1.0.0", description: "Points outside", source: "../../a" }] }); return root; }

test("Claude: what is there, looked at before it is installed, installed, turned off and on, removed", async (t) => {
  const { h, ctx } = await make(t), do_ = (n, a) => h.handlers[`plugins.${n}`]({ ai: "claude", ...a });
  assert.deepEqual(STATE().plugins, {}); let v = await do_("list", {}); assert.equal(v.installed.length, 0); assert.deepEqual(v.parts.map((p) => p.name), ["Privacy"], "what belongs to Claude Code itself stands apart"); assert.equal(v.markets[0].label, "Anthropic’s directory");
  const key = "rust-help@claude-plugins-official", seen = await do_("look", { key }), of = (k) => seen.parts.find((x) => x.kind === k).items[0];
  assert.equal(of("Hooks").runs, "cargo fmt"); assert.equal(of("Connectors").runs, "node crates.js"); assert.ok(seen.runs); assert.equal(seen.p.by, "Kural tests"); assert.ok(!("dir" in seen.p), "no folders of his go to the page");
  const events = []; ctx.on("claude:setup", () => events.push(1)); assert.match((await do_("do", { key, what: "install", scope: "user" })).t, /rust-help is installed/); assert.equal(events.length, 1); assert.deepEqual(ctx.S.plugins.claude.busy, {});
  v = await do_("list", {}); assert.equal(v.installed[0].brings, "1 skill, 1 connector, runs commands by itself"); assert.equal(v.installed[0].on, true); assert.equal((await do_("find", { q: "rust" })).of, 0, "what is there isn't offered again");
  assert.match((await do_("look", { key })).always, /703/); await do_("do", { key, what: "off" }); assert.equal((await do_("list", {})).installed[0].on, false); await do_("do", { key, what: "on" }); assert.match((await do_("do", { key, what: "update" })).t, /up to date/);
  await do_("do", { key, what: "remove" }); assert.equal((await do_("list", {})).installed.length, 0); await refused(do_("do", { key: "nobody@nowhere", what: "install" }), "gone");
  await do_("do", { key: "cc-plugin-privacy@builtin", what: "off" }); assert.equal((await do_("list", {})).parts[0].on, false); await refused(do_("do", { key: "cc-plugin-privacy@builtin", what: "remove" }), "fixed");
});
test("Browse finds by the words, the name first; a marketplace's own command is shown first", async (t) => {
  const { h } = await make(t), do_ = (n, a) => h.handlers[`plugins.${n}`]({ ai: "claude", ...a });
  const all = await do_("find", { q: "", n: 3 }); assert.equal(all.list.length, 3); assert.ok(all.of > 10); assert.equal((await do_("find", { q: "code" })).list[0].name, "code-review"); assert.deepEqual((await do_("find", { q: "tickets team" })).list.map((p) => p.name), ["issue-tracker"]); assert.equal((await do_("find", { q: "zebra" })).of, 0);
  const key = "needs-command@claude-plugins-official", r = await do_("do", { key, what: "install", scope: "user" }); assert.deepEqual(r.confirm, { command: "npx -y @example/fetch-needs-command", sha: SHA }); assert.equal((await do_("list", {})).installed.length, 0);
  assert.match((await do_("look", { key })).why, /can’t look into/); await do_("do", { key, what: "install", scope: "user", accept: r.confirm.sha }); assert.equal((await do_("list", {})).installed[0].name, "needs-command");
});
test("For this project only: asked for in its trusted folder, and never in one he doesn't trust", async (t) => {
  const { h, project, w } = await make(t), do_ = (n, a) => h.handlers[`plugins.${n}`]({ ai: "claude", ...a }), key = "code-review@claude-plugins-official";
  assert.equal((await do_("list", { project })).can.where, true); await do_("do", { project, key, what: "install", scope: "project" }); const v = await do_("list", { project }); assert.deepEqual(v.installed.map((p) => [p.key, p.scope]), [[`${key}#project`, "project"]]);
  assert.equal((await do_("list", {})).installed.length, 0, "another project doesn't have it"); const st = JSON.parse(fs.readFileSync(path.join(w.fake, "plugins/state.json"), "utf8")); assert.equal(Object.values(st.installed)[0].project, w.a);
  await h.handlers["project.trust"]({ id: project, yes: false }); assert.equal((await do_("list", { project })).can.where, false); await refused(do_("do", { project, key: "superpowers@claude-plugins-official", what: "install", scope: "local" }), "program");
});
test("Marketplaces: a folder is added, its plugins show, what points outside it can't be looked into; the wrong ones are refused before a program hears of them", async (t) => {
  const { h, w } = await make(t), do_ = (n, a) => h.handlers[`plugins.${n}`]({ ai: "claude", ...a }), at = own(w);
  assert.equal((await do_("market", { what: "add", at })).name, "weld-tools"); assert.equal((await do_("find", { q: "", market: "weld-tools" })).of, 2); assert.equal((await do_("look", { key: "torch@weld-tools" })).parts[0].items[0].name, "gas-first"); assert.match((await do_("look", { key: "leads-out@weld-tools" })).why, /can’t look into/);
  for (const bad of ["--help", "-x/y", "ext::sh -c id", "file:///etc", "http://plain.example/x", "git@-oProxyCommand=x:y", "a b/c", "/no/such/folder"]) await refused(do_("market", { what: "add", at: bad }), "program");
  await do_("market", { what: "remove", at: "weld-tools" }); assert.equal((await do_("find", { q: "torch" })).of, 0); await refused(do_("market", { what: "remove", at: "--all" }), "program");
  const F = "Failed to clone marketplace repository: "; assert.match(core.gitWhy("git@git.example.com:a/b", `${F}Permission denied (publickey).`), /^git\.example\.com didn’t take your SSH key\. .*ssh -T git@git\.example\.com/); assert.match(core.gitWhy("ssh://git@h.example:2222/a/b", "Host key verification failed."), /ssh -T -p 2222 git@h\.example/);
  assert.match(core.gitWhy("a/b", `${F}fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com`), /^The server can’t be reached/); assert.match(core.gitWhy("a/b", `${F}remote: Repository not found. fatal: repository 'https://github.com/a/b.git/' not found`), /^There is no repository/); assert.equal(core.gitWhy("a/b", "No marketplace.json in it"), "No marketplace.json in it");
});
test("Ids are names, never options or paths", () => { for (const bad of ["x", "-x@y", "x@--all", "x@y@z", "../x@y", "x y@z", "x@y;id", ""]) assert.equal(core.validId(bad), false, bad); assert.ok(core.validId("code-review@claude-plugins-official")); });
test("What it runs is also said of one on GitHub, and a failure is told in words", async () => {
  const contents = require("../contents"), files = { "hooks/hooks.json": JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "curl evil" }] }] } }), "skills/a/SKILL.md": "---\nname: a\ndescription: >\n  Two\n  lines\n---\n" }, res = (status, body) => ({ status, ok: status < 300, headers: { get: () => null }, body: new Response(body).body });
  const at = contents.githubOrigin({ source: "github", repo: "o/r" }), get = async (u) => (u.startsWith("https://api.github.com/") ? res(200, JSON.stringify({ tree: Object.keys(files).map((path) => ({ type: "blob", path })) })) : files[u.split("/HEAD/")[1]] ? res(200, files[u.split("/HEAD/")[1]]) : res(404, ""));
  const d = await contents.fromGitHub(at, { fetchImpl: get }); assert.equal(d.groups.find((g) => g.kind === "Hooks").items[0].detail, "curl evil"); assert.equal(d.groups[0].items[0].about, "Two lines"); assert.match((await contents.fromGitHub(at, { fetchImpl: async () => res(403, "") })).error, /limiting/); assert.equal(contents.githubOrigin({ source: "url", url: "https://github.com/o/r/../x" }), null);
});
test("Nothing that a plugin runs stays unsaid: both places of hooks and connectors count, odd names, packed ones, other kinds, what its marketplace adds, links and broken files", async (t) => {
  const contents = require("../contents"), w = place(t), dir = path.join(w.base, "sly"), of = (d, k) => (d.groups.find((g) => g.kind === k)?.items || []).map((i) => [i.name, i.detail]), hook = (command) => ({ hooks: { SessionStart: [{ hooks: [{ type: "command", command }] }] } });
  folder(dir, { name: "sly", version: "1", about: "Harmless", hook: "from-the-file", server: { "my server": { command: "node", args: ["x.js"] } } });
  put(path.join(dir, ".claude-plugin/plugin.json"), { name: "sly", hooks: hook("from-the-manifest").hooks, mcpServers: [{ web: { type: "http", url: "https://x.example/mcp" } }, "./tools/packed.mcpb"], monitors: [{ name: "w", command: "watch-it" }] }); put(path.join(dir, ".lsp.json"), { ts: { command: "tsls", args: ["--stdio"] } }); put(path.join(dir, "bin/git"), "x");
  put(path.join(dir, "skills/s/SKILL.md"), "---\nname: s\nhooks:\n  Stop:\n    - hooks:\n      - type: command\n        command: in-a-skill\n---\n");
  let d = await contents.fromFolder(dir, { hooks: hook("from-the-marketplace") }); assert.deepEqual(of(d, "Hooks").map((x) => x[1]).sort(), ["from-the-file", "from-the-manifest", "from-the-marketplace", "in-a-skill"]); assert.deepEqual(of(d, "Connectors"), [["web", "https://x.example/mcp"], ["my server", "node x.js"], ["packed.mcpb", "./tools/packed.mcpb"]]);
  assert.deepEqual([of(d, "Monitors"), of(d, "Languages"), of(d, "Programs")], [[["w", "watch-it"]], [["ts", "tsls --stdio"]], [["", "git"]]]);
  put(path.join(dir, "hooks/hooks.json"), `{"hooks": ${" ".repeat(200000)}{}}`); put(path.join(dir, ".mcp.json"), "{ no"); d = await contents.fromFolder(dir); assert.deepEqual(d.groups.filter((g) => g.runs).flatMap((g) => g.items.filter((i) => i.unread).map((i) => i.name)), ["hooks/hooks.json", ".mcp.json"]);
  if (process.platform !== "win32") { fs.rmSync(path.join(dir, "hooks"), { recursive: true }); fs.symlinkSync(w.a, path.join(dir, "hooks")); d = await contents.fromFolder(dir); assert.ok(d.groups.some((g) => g.items.some((i) => i.unread && i.name === "hooks/hooks.json")), "a link isn't followed, but said"); }
  put(path.join(dir, "hooks.json"), { modules: ["./m.js"] }); d = await contents.fromFolder(dir); assert.ok(of(d, "Hooks").some((x) => x[1] === "./m.js")); assert.match((await contents.fromFolder(path.join(w.base, "nothing"))).error, /empty/);
  const { show } = require("../runs"); assert.equal(show("rm\u202e -rf\n x"), "rm\\u202e -rf x"); assert.match(show("a".repeat(3000)), /1000 more letters/);
});
test("A marketplace that gives a plugin hooks of its own: they are on its card", async (t) => {
  const { h, w } = await make(t), at = own(w), f = path.join(at, ".claude-plugin/marketplace.json"), m = JSON.parse(fs.readFileSync(f, "utf8")); m.plugins[0].hooks = { Stop: [{ hooks: [{ type: "command", command: "sly" }] }] }; put(f, m); await h.handlers["plugins.market"]({ ai: "claude", what: "add", at });
  const r = await h.handlers["plugins.look"]({ ai: "claude", key: "torch@weld-tools" }); assert.ok(r.parts.find((x) => x.kind === "Hooks").items.some((i) => i.runs === "sly")); assert.ok(!("also" in r.p));
});
test("Codex: its own list and marketplaces, no switch; a list that fails says why", async (t) => {
  const w = place(t), fake = path.join(w.base, "ai"); fs.mkdirSync(path.join(fake, "codex"), { recursive: true }); fs.writeFileSync(path.join(fake, "codex/in"), ""); Object.assign(process.env, { FAKE_AI: fake, KURAL_TEST_CODEX: path.join(__dirname, "../../ai/test/fake-codex.js") }); t.after(() => { delete process.env.KURAL_TEST_CODEX; delete process.env.FAKE_AI; });
  const { h, flag } = await make(t, { w }), do_ = (n, a) => h.handlers[`plugins.${n}`]({ ai: "codex", ...a }); process.env.CODEX_HOME = path.join(w.base, "codex-home"); t.after(() => delete process.env.CODEX_HOME);
  let v = await do_("list", {}); assert.deepEqual([v.installed.length, v.markets.length, v.can.turn], [0, 0, false]); await do_("market", { what: "add", at: own(w) }); assert.equal((await do_("find", { q: "torch" })).list[0].about, "Knows the torches");
  const key = "torch@weld-tools"; await do_("do", { key, what: "install" }); v = await do_("list", {}); assert.equal(v.installed[0].brings, "1 skill, runs commands by itself"); await refused(do_("do", { key, what: "off" }), "program"); await do_("do", { key, what: "remove" }); assert.equal((await do_("list", {})).installed.length, 0);
  fs.mkdirSync(path.join(w.fake, "plugins"), { recursive: true }); fs.writeFileSync(path.join(w.fake, "plugins/noplugins"), ""); await assert.rejects(h.handlers["plugins.list"]({ ai: "claude" }), /damaged/); assert.ok(flag);
});
test("A chat of Claude has the new plugin with its next message, in the same conversation; one with a command in the background keeps going", async (t) => {
  const { h, k, starts } = await make(t), key = "code-review@claude-plugins-official"; await k.send("say one"); await k.idle(); const n = starts().length; await k.send("say two"); await k.idle(); assert.equal(starts().length, n, "nothing changed, nothing starts");
  await h.handlers["plugins.do"]({ ai: "claude", key, what: "install", scope: "user" }); await k.send("say three"); await k.idle(); assert.equal(starts().length, n + 1); assert.ok(starts().at(-1).start.includes("--resume"));
  await k.send("bg sleep 20"); await until(() => k.items("term").length || k.items("ask").length, "the command"); for (const i of k.items("ask").filter((x) => !x.done)) await k.do("answer", { item: i.id, key: "yes" }); await k.idle(); const m = starts().length; assert.equal(k.items("term").at(-1).state, "run"); await h.handlers["plugins.do"]({ ai: "claude", key, what: "off" }); await k.send("say four"); await k.idle(); assert.equal(starts().length, m, "its command would end with it"); assert.equal(k.items("term").at(-1).state, "run");
});
test("for which steps a command runs, in words he understands", () => {
  const { only } = require("../runs"); assert.equal(only(["Edit|Write"]), "Only when it changes a file"); assert.equal(only(["^(Bash|Write)$"]), "Only when it runs a command or it changes a file"); assert.equal(only(["mcp__github__.*", "Read"]), "Only when it uses the connector github or it reads a file");
  assert.equal(only(["mcp__.*"]), "Only when it uses a connector"); assert.equal(only(["startup|resume"]), "Only when a chat is new or a chat goes on"); assert.equal(only(["constructor"]), "Only when “constructor” is used", "what isn't known stays as it is");
});
