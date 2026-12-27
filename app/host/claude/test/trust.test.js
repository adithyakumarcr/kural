// "Do you trust the authors?" (repos[].trust): without a yes nothing of a folder's own Claude settings may run, and nothing is changed
// there (review 1, 9). The same with the real program, without a request: node app/host/claude/test/trust-real.mjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, until } = require("./help"), { gitSafe } = require("../process");
const strange = (l) => { const s = l.start; return s.includes("--setting-sources") && s[s.indexOf("--setting-sources") + 1] === "user" && s.includes("--strict-mcp-config") && l.mcp.join() === "kural"; }, dirs = (l) => l.start.filter((_, i) => l.start[i - 1] === "--add-dir");
const trust = (m, o) => m.ctx.set("projects", m.ctx.S.projects.map((p) => ({ ...p, repos: p.repos.map((r) => ({ ...r, trust: o[r.id] })) })));
test("Claude starts without the hooks, servers and skills of a folder he hasn't said yes to", async (t) => {
  const m = await make(t, { trust: null }), { ctx, k, starts, w } = m, pid = () => ctx.areas.claude.chat(k.id).p?.pid, last = () => starts().at(-1);
  await k.say("say One."); assert.ok(strange(last()), "not asked yet counts as no"); let was = pid();
  trust(m, { a: "no", b: "no" }); await k.say("say Two."); assert.equal(pid(), was, "still no: the same process"); assert.equal(starts().length, 1);
  trust(m, { a: "yes", b: "yes" }); await until(() => !pid(), "the idle process to end"); await k.say("say Three."); assert.equal(starts().length, 2); assert.ok(!strange(last())); assert.ok(last().start.includes("--resume"), "the same conversation"); assert.deepEqual([last().cwd, ...dirs(last())], [w.a, w.b]);
  await k.send("slow 400"); await until(() => k.last("ans")?.live, "text"); was = pid(); trust(m, { a: "yes", b: "no" }); assert.equal(pid(), was, "not in the middle of an answer"); await k.idle();
  await k.say("say Four."); assert.equal(starts().length, 3); assert.ok(!strange(last()), "a works as always"); assert.deepEqual([last().cwd, ...dirs(last())], [w.a], "b is not named");
  trust(m, { a: "no", b: "yes" }); await k.say("say Five."); assert.ok(!strange(last())); assert.deepEqual([last().cwd, ...dirs(last())], [w.b], "Claude doesn't stand in the folder without a yes");
});
test("an untrusted folder inside a trusted one: nobody's settings", async (t) => {
  const m = await make(t), inner = path.join(m.w.a, "vendor"); fs.mkdirSync(inner); m.ctx.set("projects", m.ctx.S.projects.map((p) => ({ ...p, repos: p.repos.map((r) => (r.id === "b" ? { ...r, dir: inner, trust: "no" } : r)) }))); await m.k.say("say One."); assert.ok(strange(m.starts().at(-1)));
});
test("nothing is changed or run in it, in no mode, and a line says why; the other folder works", async (t) => {
  const m = await make(t), { k, w } = m; trust(m, { a: "yes", b: "no" });
  for (const mode of ["agent", "auto"]) {
    await k.do("set", { set: { mode } }); await k.say(`read ../b/x.txt;;edit ../b/x.txt one>bad;;write ../b/new.txt hi;;run cd ../b && touch ran;;run echo x > ../b/ran;;edit x.txt ${mode === "agent" ? "one>two" : "two>three"};;say Done.`);
    assert.equal(k.items("ask").length, 0, "no card offers it"); assert.equal(fs.readFileSync(path.join(w.b, "x.txt"), "utf8"), "one\n"); assert.deepEqual(fs.readdirSync(w.b), ["x.txt"]); const l = k.items("line"); assert.equal(l.length, mode === "agent" ? 1 : 2, "once in an answer"); assert.equal(l.at(-1).t, "Kural only reads b: you haven’t said that you trust the authors. You can change that on the project’s page."); assert.ok(k.items("step").some((i) => i.f.includes("b/x.txt")), "reading goes on");
  }
  assert.equal(fs.readFileSync(path.join(w.a, "x.txt"), "utf8"), "three\n"); trust(m, { a: "no", b: "no" }); await k.say("run touch y;;run ls;;say Done."); assert.ok(!fs.existsSync(path.join(w.a, "y"))); assert.equal(k.items("ask").length, 0); trust(m, { a: "yes", b: "yes" }); await k.say("edit ../b/x.txt one>two"); assert.equal(fs.readFileSync(path.join(w.b, "x.txt"), "utf8"), "two\n");
});
test("Git in Claude's commands opens no folder that only looks like a repository, and keeps what he set himself", () => {
  assert.deepEqual(gitSafe({ GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "a.b", GIT_CONFIG_VALUE_0: "c" }), { GIT_CONFIG_KEY_1: "safe.bareRepository", GIT_CONFIG_VALUE_1: "explicit", GIT_CONFIG_KEY_2: "core.fsmonitor", GIT_CONFIG_VALUE_2: "false", GIT_CONFIG_COUNT: "3" });
});
