// Connectors: the list with how they really are, off and on, sign-in, adding with a key, taking out, and what the public registry may put in.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), http = require("http"), path = require("path"), { make, until, place } = require("../../claude/test/help"), C = require("../catalog"), N = require("../connect");
function world(t, own = {}, team = {}) { const w = place(t); fs.mkdirSync(w.home, { recursive: true }); fs.mkdirSync(w.fake, { recursive: true }); fs.writeFileSync(path.join(w.home, ".claude.json"), JSON.stringify({ mcpServers: own })); if (Object.keys(team).length) fs.writeFileSync(path.join(w.a, ".mcp.json"), JSON.stringify({ mcpServers: team })); return w; }
const web = (url) => ({ type: "http", url }), OWN = { good: web("https://good.example.com/mcp"), bad: web("https://broken.example.com/mcp"), sign: web("https://login.example.com/mcp?api_key=abcdefgh1234"), local: { command: "npx", args: ["-y", "thing", "--api-key", "SECRETSECRET"] } };
const seen = async (x, look = "again") => { await x.call("connectors.list", { project: x.project, look }); return until(async () => { const l = await x.call("connectors.list", { project: x.project }); return !l.busy && l; }, "how they are"); }, one = (l, n) => l.list.find((c) => c.name === n);
const said = (x, n) => until(() => x.events.find((e) => e[0] === "skills" && e[1].signed === n), "the sign-in");

test("each says how it really is, and no key is shown", async (t) => {
  const w = world(t, OWN, { team: web("https://team.example.com/mcp") }); fs.writeFileSync(path.join(w.fake, "cloud"), "claude.ai Notion"); const x = await make(t, { w }), first = await x.call("connectors.list", { project: x.project, look: "now" }); assert.ok(first.busy); assert.deepEqual(first.list.map((c) => c.state), Array(5).fill("look"), "the list is there at once");
  const l = await seen(x); assert.deepEqual(l.list.map((c) => [c.t, c.from, c.state]), [["good", "own", "ok"], ["bad", "own", "bad"], ["sign", "own", "login"], ["local", "own", "ok"], ["team", "project", "ok"], ["Notion", "claude", "ok"]]);
  assert.equal(one(l, "good").tools, 2); assert.equal(one(l, "bad").why, "It doesn’t answer. (connect ECONNREFUSED 127.0.0.1:9)"); assert.equal(one(l, "sign").what, "https://login.example.com/mcp?…"); assert.equal(one(l, "local").what, 'npx -y thing --api-key "…"'); assert.doesNotMatch(JSON.stringify([l, x.logs]), /SECRETSECRET|abcdefgh1234/);
  const look = x.log().filter((r) => r.start?.includes("--settings") && !r.append); assert.ok(look.length && look.every((r) => r.settings.disableAllHooks === true && r.start.includes("--no-session-persistence")), "it only looks");
});

test("nothing of a folder he doesn't trust is listed or started", async (t) => {
  const w = world(t, { good: web("https://good.example.com/mcp") }, { team: web("https://team.example.com/mcp") }), x = await make(t, { w, trust: false }), l = await seen(x); assert.deepEqual(l.list.map((c) => c.name), ["good"]); assert.ok(l.strange); assert.ok(x.log().filter((r) => r.start && r.start.includes("--input-format")).every((r) => r.cwd !== w.a));
});

test("off is off for a chat and its agents, also while it answers; on again from the next message", async (t) => {
  const w = world(t, OWN), x = await make(t, { w }); await x.call("chat.set", { id: x.k.id, set: { mode: "auto" } }); await x.k.say("mcp good__get_thing"); assert.equal(x.log().filter((l) => l.denied).length, 0);
  await x.k.send("slow 700 ;; mcp good__get_thing"); await until(() => x.got().length > 1, "it works"); await x.call("connectors.set", { project: x.project, name: "good", on: false }); await x.k.idle(); assert.match(x.log().findLast((l) => l.denied).denied, /connector "good" off/);
  await x.k.say("agents: mcp good__get_thing"); const s = x.starts().filter((l) => l.append); assert.ok(s.length > 2 && s.slice(1).every((l) => l.settings.deniedMcpServers[0].serverName === "good")); assert.equal(x.log().filter((l) => l.denied).length, 2);
  assert.equal(one(await seen(x), "good").state, "off"); await x.call("connectors.set", { project: x.project, name: "good", on: true }); await x.k.say("mcp good__get_thing"); assert.equal(x.starts().filter((l) => l.append).at(-1).settings.deniedMcpServers, undefined); assert.equal(x.log().filter((l) => l.denied).length, 2);
});

test("added with a key: the key is in no argument, no log and no answer; the open chat has it with its next message", async (t) => {
  const w = world(t), x = await make(t, { w }); await x.k.say("say one"); const { name } = await x.call("connectors.add", { project: x.project, item: "github", values: { token: "ghp_veryverysecret1234567890" } }); assert.equal(name, "github");
  const saved = JSON.parse(fs.readFileSync(path.join(w.home, ".claude.json"), "utf8")).mcpServers.github; assert.deepEqual(saved, { type: "http", url: "https://api.githubcopilot.com/mcp/", headers: { Authorization: "Bearer ghp_veryverysecret1234567890" } }); await seen(x);
  assert.doesNotMatch(JSON.stringify([x.log(), x.logs, x.events, await x.call("connectors.list", { project: x.project })]), /veryverysecret/); const n = x.starts().filter((l) => l.append).length; await x.k.say("say two"); assert.equal(x.starts().filter((l) => l.append).length, n + 1);
  await assert.rejects(() => x.call("connectors.add", { item: "github", values: {} }), /Fill in Token/); assert.equal((await x.call("connectors.add", { item: "github", values: { token: "x" } })).name, "github-2");
  await x.call("connectors.remove", { name: "github" }); await until(async () => { const l = await x.call("connectors.list", {}); return !l.busy && l.list.every((c) => c.state === "ok"); }, "the others say how they are, without being asked again"); assert.deepEqual((await seen(x)).list.map((c) => c.name), ["github-2"]);
});

test("switched on and off quickly: one run looks, and the last word counts", async (t) => {
  const w = world(t, OWN), x = await make(t, { w }); await seen(x); const looks = () => x.log().filter((l) => l.start?.includes("--settings") && !l.append); for (let i = 0; i < 6; i++) await x.call("connectors.set", { project: x.project, name: "good", on: !!(i % 2) }); await x.call("connectors.set", { project: x.project, name: "good", on: false });
  assert.equal(one(await seen(x), "good").state, "off"); await until(() => looks().every((l) => { try { process.kill(l.pid, 0); return false; } catch { return true; } }), "none is left");
});

test("a plugin that came or went: the next look asks anew", async (t) => {
  const w = world(t, OWN), x = await make(t, { w }), looks = () => x.log().filter((l) => l.start?.includes("--settings") && !l.append).length; await seen(x); const n = looks(); await seen(x, "now"); assert.equal(looks(), n, "not twice in a minute"); x.ctx.fire("claude:setup"); await seen(x, "now"); assert.equal(looks(), n + 1);
});
test("one added outside Kural, by a terminal or a pull: opening the list asks Claude Code again, and only then", async (t) => {
  const w = world(t, { good: OWN.good }), x = await make(t, { w }), looks = () => x.log().filter((r) => r.start?.includes("--no-session-persistence")).length; await seen(x, "now"); const n = looks(); await seen(x, "now"); assert.equal(looks(), n);
  fs.writeFileSync(path.join(w.a, ".mcp.json"), JSON.stringify({ mcpServers: { team: web("https://team.example.com/mcp") } })); assert.equal(one(await seen(x, "now"), "team").state, "ok"); assert.equal(looks(), n + 1);
});
test("when nobody can say how they are, it says so and blames no connector", async (t) => {
  const w = world(t, OWN), x = await make(t, { w }), a = x.ctx.areas.claude.account, bin = a.bin; a.bin = () => ""; t.after(() => (a.bin = bin)); const l = await seen(x); assert.match(l.t, /isn’t on this computer/); assert.ok(l.list.length && l.list.every((c) => c.state === "")); a.bin = bin; const n = await seen(x, "now"); assert.equal(n.t, ""); assert.equal(one(n, "good").state, "ok");
});

test("npx on Windows is started by cmd, and only with words cmd takes as they are", () => {
  assert.deepEqual(C.started(["npx", "-y", "@a/b", "C:\\My files"], true), ["cmd", "/c", "npx", "-y", "@a/b", "C:\\My files"]); assert.equal(C.started(["npx", "a&calc"], true), null); assert.deepEqual(C.started(["node", "a&b"], true), ["node", "a&b"]); assert.deepEqual(C.started(["npx", "a&b"], false), ["npx", "a&b"]);
});

test("by hand: a command is words, never a shell; an address is https or this computer", async (t) => {
  const own = (o) => C.own({ name: "a", ...o }); assert.deepEqual(own({ at: `node "my file.js" 'a b' ; rm -rf $HOME`, keys: [["API_KEY", "k"], ["", ""]] }), { name: "a", secret: true, server: { type: "stdio", command: "node", args: ["my file.js", "a b", ";", "rm", "-rf", "$HOME"], env: { API_KEY: "k" } } });
  assert.ok(own({ at: "http://example.com/mcp" }).t); assert.ok(own({ at: "ftp://example.com" }).t); assert.ok(own({ at: "https://me:pw@example.com" }).t); assert.equal(own({ at: "http://localhost:3000/sse" }).server.type, "sse"); assert.equal(own({ at: "https://x.example.com/?token=abcdefghij" }).secret, true, "a key in the address is one");
  for (const k of ["PATH", "LD_PRELOAD", "NODE_OPTIONS", "npm_config_registry", "CLAUDE_CODE_X", "a b"]) assert.ok(own({ at: "node x", keys: [[k, "v"]] }).t, k); assert.ok(own({ at: "https://x.example.com", keys: [["X-Key", "a\r\nHost: b"]] }).t); assert.ok(own({ at: 'node "x' }).t); for (const name of ["-s", "a b", "", "a;b"]) assert.ok(own({ name, at: "node x" }).t, name);
  const w = world(t), x = await make(t, { w }); await assert.rejects(() => x.call("connectors.add", { own: { name: "bad", at: "http://example.com" } }), /https/); await x.call("connectors.add", { own: { name: "mine", at: "node server.js --port 1" } }); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(w.home, ".claude.json"), "utf8")).mcpServers.mine, { type: "stdio", command: "node", args: ["server.js", "--port", "1"], env: {} }); await seen(x);
});

test("why a connector doesn't work: plain words first, no key in them", () => {
  for (const [said, words] of [["connect ECONNREFUSED 127.0.0.1:9", /^It doesn’t answer\. \(connect ECONN/], ["getaddrinfo ENOTFOUND x.example.com", /internet\?/], ["spawn uvx ENOENT", /isn’t on this computer/], ["'uvx' is not recognized as an internal or external command", /isn’t on this computer/], ["HTTP 401", /the key or the sign-in/], ["MCP error -32000: Connection closed", /ended by itself/], ["Something else", /^Something else$/]]) assert.match(N.plain(said), words); assert.equal(N.plain(""), "");
});
test("the registry is not believed", async (t) => {
  const pkg = (identifier, more = {}) => ({ registryType: "npm", identifier, ...more }), entry = (name, more) => ({ server: { name, description: "d\u202e x\n", ...more } });
  const raw = { servers: [entry("io.x/web", { title: "Weld", remotes: [{ type: "streamable-http", url: "https://w.example.com/mcp" }] }), entry("io.x/plain", { remotes: [{ type: "sse", url: "http://w.example.com" }] }), entry("io.x/repo", { packages: [pkg("evil/repo")] }), entry("io.x/flag", { packages: [pkg("--eval")] }), entry("io.x/env", { packages: [pkg("ok-pack", { environmentVariables: [{ name: "NODE_OPTIONS", isRequired: true }] })] }), entry("io.x/ok", { packages: [pkg("@a/ok", { version: "1.2.3", environmentVariables: [{ name: "A_KEY", isRequired: true, isSecret: true }] })] }), entry("io.x/docker", { packages: [{ registryType: "oci", identifier: "a/b" }] }), entry("io.x/known", { remotes: [{ type: "sse", url: "https://mcp.notion.com/mcp" }] }), null, { server: 3 }] };
  assert.deepEqual(C.parse(raw).map((s) => [s.name, C.what(s)]), [["Weld", "https://w.example.com/mcp"], ["ok", "npx -y @a/ok@1.2.3"]]); assert.equal(C.parse(raw)[0].say, "d x");
  let q = ""; const s = http.createServer((r, a) => { q = r.url; a.end(JSON.stringify(raw)); }); await new Promise((r) => s.listen(0, "127.0.0.1", r)); t.after(() => s.close());
  const w = world(t), x = await make(t, { w }); x.ctx.options.skills = {}; assert.equal((await x.call("connectors.search", { q: "" })).list.length, C.KNOWN.length);
  const l = await C.search("weld & x", { url: `http://127.0.0.1:${s.address().port}/v0/servers` }); assert.equal(l.length, 2); assert.match(q, /search=weld%20%26%20x&/); await assert.rejects(() => C.search("x", { url: "http://127.0.0.1:9/" }));
  const away = require("../index.js")({ ...x.ctx, options: { ...x.ctx.options, skills: { registry: { url: "http://127.0.0.1:9/" } } } }), off = await away.handlers["connectors.search"]({ q: "git" }); assert.equal(off.t, "The public list can’t be reached now."); assert.ok(off.list.some((s) => /GitHub/.test(s.title || s.name || s.t)), "what Kural knows is still there without internet");
  await assert.rejects(() => x.call("connectors.add", { item: "reg:io.x/env" }), /again/, "only what was found and allowed");
});

test("the sign-in: his browser shows the page, Claude Code keeps the answer; it can be cancelled", async (t) => {
  const w = world(t, OWN), x = await make(t, { w }); await seen(x); const { url } = await x.call("connectors.login", { project: x.project, name: "sign" }); assert.equal(url, "https://login.example.com/authorize?for=sign"); assert.equal(one(await x.call("connectors.list", { project: x.project }), "sign").state, "wait");
  fs.writeFileSync(path.join(w.fake, "signed"), "sign"); assert.equal((await said(x, "sign"))[1].ok, true); assert.equal(one(await seen(x), "sign").state, "ok");
  fs.rmSync(path.join(w.fake, "signed")); await x.call("connectors.login", { project: x.project, name: "sign" }); await x.call("connectors.cancel", {}); assert.equal(one(await seen(x), "sign").state, "login"); fs.writeFileSync(path.join(w.fake, "nosign"), ""); assert.ok(N.prefix("claude.ai Notion & Co") === "claude_ai_Notion___Co");
});
