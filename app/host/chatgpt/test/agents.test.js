// Agents led by a chat of ChatGPT, and agents of the other AI (../../claude/agents.js).
const test = require("node:test"), assert = require("node:assert/strict"), { start, fs, path, until, wait } = require("./help");
const lead = async (t, o = {}) => { const m = await start(t, { ...o, make: { real: true } }); return { ...m, rows: () => m.k.last("agents")?.list || [], of: (n) => m.chat(m.k.last("agents").list[n].chat), file: (f) => { try { return fs.readFileSync(path.join(m.w.a, f), "utf8"); } catch { return null; } } }; };
test("ChatGPT leads: three agents, a question of one, their files are its answer's", async (t) => {
  const m = await lead(t, { mode: "agent" }); await m.k.send("agents: count 1, write one.txt 1 & say Wrote it, run rm x.txt"); const c = await m.yes(); assert.equal(c.agent.t, "Agent 3"); await m.k.idle(); assert.deepEqual(m.rows().map((r) => r.state), ["ok", "ok", "ok"]); assert.equal(m.file("one.txt"), "1\n"); assert.equal(m.file("x.txt"), null); assert.deepEqual(m.k.last("files").f.map((f) => f[0]), ["a/one.txt", "a/x.txt"]); assert.match(m.said().at(-1), /Agent "Agent 2": done/); assert.equal(m.of(0).c().model, m.k.c().model);
  const own = m.chats().at(-1); assert.deepEqual(own.dynamicTools.map((x) => x.name).filter((n) => /agent|conversation|AskUser/.test(n)), ["message_agents"]); assert.match(own.developerInstructions, /You are an agent here/);
});
test("he writes meanwhile, and Stop ends all", async (t) => {
  const m = await lead(t); await m.k.send("agents: count 8, long"); await until(() => m.rows().filter((r) => r.state === "run").length === 2, "both"); await wait(300); await m.k.send("Hello there"); await until(() => m.said().some((x) => /Also: Hello there/.test(x)), "its answer", 2000); assert.ok(m.rows().every((r) => r.state === "run")); await m.k.do("stop"); assert.equal(m.k.c().status, "idle"); assert.ok(m.rows().every((r) => r.state === "stopped"));
});
test("an agent of the other AI, by the name of its model; an unknown name is said", async (t) => {
  const m = await lead(t); await m.k.say('call start_agents {"agents":[{"name":"A","task":"say Hi","model":"haiku"},{"name":"B","task":"say Ho","model":"gpt 5.6 luna"},{"name":"C","task":"say Hu","model":"nonsense"}]}'); assert.deepEqual(m.rows().map((r) => [r.model, r.state]), [["haiku", "ok"], ["codex:gpt-5.6-luna", "ok"], [m.k.c().model, "ok"]]); assert.equal(m.of(0).last("ans").t, "Hi"); assert.match(JSON.stringify(m.tools().at(-1).result), /no model \\"nonsense\\"|no model \\\\"nonsense/);
});
test("ChatGPT's limit is used up while its agents work: said on their lines, and Continue later", async (t) => {
  const m = await lead(t, { model: false }); await m.k.do("set", { set: { model: "haiku" } }); m.f.flag("full"); await m.k.say('lead start_agents {"agents":[{"name":"A","task":"say Hi","model":"gpt-6-luna"},{"name":"B","task":"count 2"}]}'); assert.deepEqual(m.rows().map((r) => r.state), ["stopped", "ok"]); assert.match(m.rows()[0].why, /limit/); m.f.flag("full", false); await m.call("fault.act", { id: "codex-limit" }); await until(() => !m.ctx.S.faults.length, "free"); await m.of(0).do("goOn"); await m.k.idle(); assert.equal(m.rows()[0].state, "ok");
});

test("ChatGPT starts thirty in one call, each named on its own, and all of them work and report", { timeout: 60000 }, async (t) => {
  const m = await lead(t), agents = Array.from({ length: 30 }, (_, i) => ({ name: `N${i + 1}`, task: `say Part ${i + 1}` })); await m.k.say(`call start_agents ${JSON.stringify({ agents })}`); assert.equal(m.rows().length, 30); assert.deepEqual([...new Set(m.rows().map((r) => r.state))], ["ok"]);
});
