// Agents: a chat leads others that work at the same time. Everything goes the real way: tool server, hooks, policy, ledger.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, until, wait, place, fork, ends } = require("./help");
const lead = async (t, o = {}) => { const m = await make(t, { real: true, ...o, claude: { room: 8 /* however little memory this computer has */, ...o.claude } }), { k } = m, card = () => k.last("agents"), rows = () => card()?.list || [], of = (n) => m.chat(rows()[n].chat), row = (n) => rows()[n]; return { ...m, card, rows, row, of, up: (n = 1) => until(() => rows().filter((r) => r.state !== "wait").length >= n && rows()[n - 1].chat, "the agents"), file: (f) => { try { return fs.readFileSync(path.join(m.w.a, f), "utf8"); } catch { return null; } }, told: () => m.log().filter((l) => l.device).map((l) => l.device).join("\n") }; };
test("three agents: a line each, a chat each, their files are the answer's", async (t) => {
  const m = await lead(t); await m.k.say("agents: count 1, write one.txt 1 & say Wrote it, say Three"); const c = m.card(); assert.equal(c.state, "done"); assert.equal(c.t0, 0); assert.deepEqual(c.list.map((r) => [r.t, r.state, r.t0]), [["Agent 1", "ok", 0], ["Agent 2", "ok", 0], ["Agent 3", "ok", 0]]); assert.equal(c.list[1].files, 1);
  assert.equal(m.file("one.txt"), "1\n"); assert.deepEqual(m.k.last("files").f.map((f) => f[0]), ["a/one.txt"]); const a = m.of(1); assert.equal(a.c().parent, m.k.id); assert.equal(a.c().status, "idle"); assert.equal(a.items("me")[0].by, "lead"); assert.deepEqual([a.last("files").own, a.last("files").turn], [true, undefined]); assert.equal(a.last("ans").t, "Wrote it");
  assert.match(m.told(), /Agent "Agent 2": done after 1 s\. It changed a\/one\.txt\./); assert.match(m.told(), /<kural_added name="report of Agent 3">\nThree/); assert.match(m.k.last("ans").t, /reported: .*Agent 3": done/); assert.equal(m.h.working?.().includes?.(a.id) || false, false);
});
test("a question of an agent stands in both chats, and one answer settles both", async (t) => {
  const m = await lead(t); await m.k.do("set", { set: { mode: "agent" } }); await m.k.send("agents: Rm= run rm x.txt, count 3"); const i = await m.k.card(); assert.equal(i.agent.t, "Rm"); const a = m.of(0); assert.equal(i.agent.chat, a.id); assert.equal((await a.card()).id, i.id); assert.equal(m.row(0).state, "ask"); assert.equal(m.row(0).t0, 0); assert.equal(m.k.c().status, "ask"); assert.match(m.k.c().sub, /^Rm: /);
  await m.k.do("answer", { item: i.id, key: "yes" }); await m.k.idle(); assert.ok(m.k.items("ask")[0].done); assert.ok(a.items("ask")[0].done); assert.equal(m.file("x.txt"), null); assert.deepEqual(m.rows().map((r) => r.state), ["ok", "ok"]);
  await m.k.send("agents: Rm= run rm one.txt"); const j = await m.k.card(); await m.of(0).do("answer", { item: j.id, key: "no" }); await m.k.idle(); assert.ok(m.k.items("ask").every((x) => x.done || x.off));
});
test("an agent's allow all is its own; the leading chat's counts for its agents", async (t) => {
  const m = await lead(t); await m.k.do("set", { set: { mode: "agent" } }); await m.k.send("agents: A= run rm x.txt & count 6, B= count 2 & run rm y.txt"); const i = await m.k.card(); assert.equal(i.buttons.find((b) => b[1] === "always")[0], "Always run commands for this agent"); await m.k.do("answer", { item: i.id, key: "always" });
  const j = await until(() => m.k.items("ask").find((x) => !x.done && !x.off && x.agent.t === "B"), "B asks too"); assert.equal(m.k.c().always?.kinds?.length || 0, 0); assert.ok(m.of(0).c().always.kinds.length); await m.k.do("answer", { item: j.id, key: "no" }); await m.k.idle();
  await m.k.send("run touch z.txt"); await m.k.do("answer", { item: (await m.k.card()).id, key: "always" }); await m.k.idle(); const n = m.k.items("ask").length; await m.k.say("agents: C= run rm z.txt"); assert.equal(m.k.items("ask").length, n); assert.equal(m.file("z.txt"), null);
});
test("the mode of the chat is the ceiling, also when it changes; plan only reads", async (t) => {
  const m = await lead(t); await m.k.do("set", { set: { mode: "plan" } }); await m.k.say("agents: write no.txt x, say Looked"); assert.equal(m.file("no.txt"), null); assert.equal(m.of(0).c().mode, "plan"); await assert.rejects(() => m.of(0).do("set", { set: { mode: "auto" } }));
  await m.k.do("set", { set: { mode: "agent" } }); await m.k.send("agents: run rm x.txt"); const i = await m.k.card(); await m.k.do("set", { set: { mode: "auto" } }); await m.k.idle(); assert.equal(m.file("x.txt"), null); assert.ok(m.k.items("ask").find((x) => x.id === i.id).done || m.k.items("ask").find((x) => x.id === i.id).off); assert.equal(m.of(0).c().mode, "auto");
});
test("a file belongs to one agent until all are done, also against a command", async (t) => {
  const m = await lead(t); await m.k.say("agents: First= write one.txt 1 & count 5, Second= count 2 & write one.txt 2 & say Left it, Third= count 2 & run sed -i s/1/3/ one.txt"); assert.equal(m.file("one.txt"), "1\n"); assert.match(m.told(), /Agent "Second": done[^\n]*It changed no file\.\nIt could not change these[^\n]*\n- a\/one\.txt \(the agent "First"\)/); assert.match(m.told(), /Agent "Third"[^\n]*\nIt could not change these/);
  await m.k.say("write one.txt 4"); assert.equal(m.file("one.txt"), "4\n");
});
test("several write at the same time: undo of the answer puts everything back exactly", async (t) => {
  const m = await lead(t); await m.k.do("set", { set: { mode: "auto" } }); fs.writeFileSync(path.join(m.w.a, "y.txt"), "his\n"); await m.k.say("write lead.txt 0;;agents: write one.txt 1 & edit x.txt one>two, run echo 2 > two.txt; echo more >> y.txt, run mkdir -p d; for i in 1 2 3; do echo $i > d/$i.txt; done"); assert.deepEqual(m.k.last("files").f.map((f) => f[0]).sort(), ["a/d/1.txt", "a/d/2.txt", "a/d/3.txt", "a/lead.txt", "a/one.txt", "a/two.txt", "a/x.txt", "a/y.txt"]);
  const u = m.k.last("files"); { const r = await m.call("changes.undo", { id: m.k.id, item: u.id }); assert.notEqual(r.ok, false); assert.ok(!r.left?.length, JSON.stringify(r)); } for (const f of ["one.txt", "two.txt", "lead.txt", "d/1.txt"]) assert.equal(m.file(f), null, f); assert.equal(m.file("x.txt"), "one\n"); assert.equal(m.file("y.txt"), "his\n");
});
test("he writes meanwhile: it reads that at once and then waits on", async (t) => {
  const m = await lead(t); await m.k.send("agents: count 8, count 8"); await m.up(2); await wait(200); await m.k.send("Hello there"); await until(() => m.k.items("ans").some((i) => /Also: Hello there/.test(i.t)), "its answer", 1500); assert.ok(m.rows().every((r) => r.state === "run")); await m.k.idle(); assert.equal(m.card().state, "done"); assert.match(m.k.last("ans").t, /reported: Agent 1|Agent "Agent 1": done/); assert.equal(m.k.items("agents").length, 1);
});
test("it ends its reply while they work: the answer stays open and goes on with the reports", async (t) => {
  const m = await lead(t); await m.k.send("agentsgo: count 6 & write late.txt 1"); await m.up(); await wait(150); await m.k.send("Hi"); await until(() => m.k.items("ans").some((i) => /No agents|reported/.test(i.t)), "its own end"); await wait(200); assert.equal(m.k.c().status, "run"); assert.equal(m.row(0).state, "run"); await m.k.idle(); assert.ok(m.got().some((g) => /What your agents report/.test(g))); assert.deepEqual(m.k.last("files").f.map((f) => f[0]), ["a/late.txt"]); assert.equal(m.k.items("files").length, 1);
});
test("Stop of the chat stops all, and Continue goes on with them", async (t) => {
  const m = await lead(t); await m.k.send("agents: run sleep 60, count 90, count 90, count 90, count 90"); await m.up(4); assert.equal(m.row(4).state, "wait"); await wait(200); const pids = m.starts().map((s) => s.pid); assert.equal(pids.length, 5); const t0 = Date.now(); await m.k.do("stop"); assert.ok(Date.now() - t0 < 3000); assert.equal(m.k.c().status, "idle"); assert.ok(m.rows().every((r) => r.state === "stopped" && !r.t0 && !r.why)); assert.equal(m.card().state, "stopped"); assert.ok(m.of(0).c().status === "idle");
  await until(() => pids.slice(1).every((p) => { try { process.kill(p, 0); return false; } catch { return true; } }), "the agents' programs"); await m.k.do("goOn"); await until(() => m.rows().some((r) => r.state === "run"), "they work again"); await m.k.do("stop"); assert.ok(m.rows().every((r) => r.state === "stopped"));
});
test("one is stopped, the others go on; Continue in its view is for this one only", async (t) => {
  const m = await lead(t); await m.k.send("agents: count 90, count 4, count 4"); await m.up(3); await wait(150); await m.call("agents.stop", { chat: m.k.id, agent: m.rows()[0].chat }); assert.deepEqual(m.rows().map((r) => r.state), ["stopped", "run", "run"]); await m.k.idle(); assert.equal(m.card().state, "stopped"); assert.match(m.told(), /Agent "Agent 1": stopped before it was done/);
  await m.of(0).do("goOn"); assert.equal(m.k.c().status, "run"); assert.equal(m.card().state, "run"); await m.k.idle(); assert.deepEqual(m.rows().map((r) => r.state), ["ok", "ok", "ok"]); assert.equal(m.of(0).last("ans").t, "I went on."); await assert.rejects(() => m.call("agents.go", { chat: m.k.id }), /No agent was stopped/);
});
test("a crash and a limit are said in the line, the others go on, and it is never called done", async (t) => {
  const m = await lead(t); await m.k.say("agents: crash, count 2 & write ok.txt 1"); assert.deepEqual(m.rows().map((r) => r.state), ["err", "ok"]); assert.ok(m.row(0).why); assert.equal(m.file("ok.txt"), "1\n"); assert.match(m.told(), /Agent "Agent 1": failed: .*Its part is not done/);
});
test("he writes to an agent: while it works, and when it is done", async (t) => {
  const m = await lead(t); await m.k.send("agents: count 5, count 9"); await m.up(2); await wait(150); await m.of(0).send("write told.txt 1"); await m.k.idle(); const a = m.of(0); assert.ok(a.items("ans").some((i) => /Also:/.test(i.t))); await a.send("write told.txt 2"); assert.equal(m.k.c().status, "run"); await m.k.idle(); assert.equal(m.file("told.txt"), "2\n"); assert.equal(m.row(0).state, "ok"); assert.deepEqual(m.k.last("files").f.map((f) => f[0]), ["a/told.txt"]); assert.equal(a.items("me").at(-1).by, undefined);
});
test("the lead tells and stops by name; an agent can lead nobody", async (t) => {
  const m = await lead(t); await m.k.say("agents: A= say One, B= lead start_agents {\"agents\":[{\"name\":\"C\",\"task\":\"say x\"}]}"); assert.equal(m.ctx.chats.all().length, 3); await m.k.say('lead tell_agent {"name":"a","message":"say Two"};;lead wait_for_agents {}'); assert.equal(m.of(0).last("ans").t, "Two"); assert.equal(m.of(0).items("me").at(-1).by, "lead"); await m.k.say('lead tell_agent {"name":"zz","message":"x"}'); assert.match(m.told(), /no agent of that name/); await m.k.say('lead start_agents {"agents":[]}'); assert.equal(m.ctx.chats.all().length, 3);
});
test("secrets are hidden in a task and in a report", async (t) => {
  const m = await lead(t), key = `zq${"a1B2".repeat(5)}`; fs.writeFileSync(path.join(m.w.a, ".env"), `API_TOKEN=${key}\n`); await m.k.say(`agents: say The key is ${key}`); assert.match(m.told(), /The key is/); assert.ok(!JSON.stringify(m.of(0).items()).includes(key)); assert.ok(!m.told().includes(key));
});
test("back to before them takes them away, a copy has none, deleting the chat deletes them", async (t) => {
  const m = await lead(t); await m.k.say("say First"); await m.k.say("agents: write one.txt 1"); const a = m.of(0).id, f = await m.k.do("fork", {}); const x = m.chat(f.id); assert.equal(x.last("agents").list[0].chat, ""); await m.k.do("backTo", { item: m.k.items("me")[1].id, files: "undo" }); assert.equal(m.ctx.chats.all().some((c) => c.id === a), false); assert.equal(m.file("one.txt"), null);
  await m.k.say("agents: say Hi"); const b = m.of(0).id; for (const c of ["delete", "fork"]) await assert.rejects(() => m.chat(b).do(c, {})); await m.k.do("delete"); assert.equal(m.ctx.chats.all().some((c) => c.id === b), false); await m.k.do("undelete"); assert.ok(m.ctx.chats.get(b));
});
test("deleted while they work: nothing is left behind", async (t) => {
  const m = await lead(t); await m.k.send("agents: run sleep 60, count 90"); await m.up(2); await wait(200); const pids = m.starts().map((s) => s.pid); await m.k.do("delete"); assert.equal(m.ctx.chats.all().length, 0); await until(() => pids.every((p) => { try { process.kill(p, 0); return false; } catch { return true; } }), "all programs");
});
test("Kural was closed in the middle: the lines say so, their files are the answer's, and it goes on", async (t) => {
  const w = place(t), m = await lead(t, { w }); await m.k.send("agents: write one.txt 1 & count 90, count 90"); await m.up(2); await until(() => m.file("one.txt"), "the file"); await wait(200); const pids = m.starts().map((s) => s.pid); await m.h.close(); await until(() => pids.every((p) => { try { process.kill(p, 0); return false; } catch { return true; } }), "all programs");
  const n = await lead(t, { w }), k = n.chat(m.k.id); await until(() => k.c().status === "idle" || k.items("stop").length, "found"); const c = k.last("agents"); assert.ok(c.list.every((r) => r.state !== "run" || k.c().status === "run"));
  if (k.c().status === "idle") { assert.ok(c.list.every((r) => r.state === "stopped" && r.why === "Kural was closed")); assert.deepEqual(k.last("files").f.map((f) => f[0]), ["a/one.txt"]); await n.call("agents.go", { chat: k.id }); } await k.idle(); assert.ok(k.last("agents").list.every((r) => r.state === "ok"), JSON.stringify(k.last("agents")));
});
test("Split is said to the AI, and only then", async (t) => { const m = await lead(t); await m.call("chat.send", { id: m.k.id, text: "/split say Hi" }); await m.k.idle(); assert.equal(m.k.last("me").agents, true); assert.equal(m.k.last("me").t, "say Hi"); assert.match(m.got()[0], /sent this with "Split"/); await m.k.say("say No"); assert.doesNotMatch(m.got()[1], /Split/); });
test("the limit is reached by all: nothing hangs, the lines say it, and it goes on when it is free", async (t) => {
  const m = await lead(t); await m.k.send("agents: limit 2, count 3"); await until(() => m.k.c().status === "idle", "the end", 9000); assert.equal(m.rows().every((r) => !["run", "wait", "ask"].includes(r.state)), true); assert.ok(m.rows()[0].why); assert.equal(m.card().t0, 0);
});
test("at most four at a time, and only so many over all chats", async (t) => {
  const m = await lead(t, { claude: { room: 3 } }), o = m.chat((await m.call("chat.new", { project: m.project })).id); let most = 0; const seen = setInterval(() => { most = Math.max(most, m.ctx.chats.all().filter((c) => c.parent && c.status === "run").length); }, 5); t.after(() => clearInterval(seen)); await Promise.all([m.k.say("agents: count 2, count 2, count 2"), o.say("agents: count 2, count 2, count 2")]); assert.ok(most <= 3 && most > 1, String(most)); assert.ok([m.k, o].every((k) => k.last("agents").list.every((r) => r.state === "ok")));
});
test("on a Mac the folder's name has capitals, and a command is kept from the file of another agent all the same", (t) => {
  const was = Object.getOwnPropertyDescriptor(process, "platform"), w = place(t), dir = path.join(w.base, "Users Mira"), file = path.join(dir, "One.txt"); fs.mkdirSync(dir); fs.writeFileSync(file, "1\n"); Object.defineProperty(process, "platform", { ...was, value: "darwin" });
  try {
    const g = Object.assign(new (require("../agents").Team)({ id: "lead", E: {} }), { live: () => [1], refuse: (x, owner, f) => `${owner} ${f}` }); assert.equal(g.mine({ id: "one" }, [file], true), "");
    assert.equal(g.spares({ id: "two" }, "sed -i '' s/1/3/ One.txt", dir), `one ${file}`); assert.equal(g.spares({ id: "one" }, "rm One.txt", dir), ""); assert.equal(g.mine({ id: "two" }, [path.join(dir, "one.TXT")], true).split(" ")[0], "one");
  } finally { Object.defineProperty(process, "platform", was); }
});
test("the host is killed in the middle: the times count up to then, and what an agent had changed is known after Continue", async (t) => {
  const w = place(t), p = fork(path.join(__dirname, "host-main.js"), [w.data, w.fake, `${w.a},${w.b}`], { silent: true }); ends(w, p); const { id } = await new Promise((r) => p.once("message", r)), one = path.join(w.a, "one.txt");
  p.send({ name: "chat.send", args: { text: "agents: Seam= write one.txt 1 & run sleep 60" } }); p.once("message", (m) => m.ok || console.error(m.t)); await until(() => fs.existsSync(one), "its file"); await wait(3000);
  const dead = new Promise((r) => p.once("exit", r)); p.kill("SIGKILL"); await dead; await wait(600); const m = await lead(t, { w }), k = m.chat(id), row = () => k.last("agents").list[0], a = m.chat(row().chat);
  for (const [what, ms] of [["the answer", k.last("stop").spent], ["the agent", row().ms], ["all agents", k.last("agents").ms], ["its own chat", a.last("stop").spent]]) assert.ok(ms >= 2500 && ms < 15000, `${what}: ${ms} ms`);
  assert.deepEqual([row().state, row().files, a.last("files").f.map((f) => f[0])], ["stopped", 1, ["a/one.txt"]]); await k.do("goOn"); await k.idle(); assert.equal(row().state, "ok"); assert.equal(row().files, 1); const told = [...m.got(), m.told()].join("\n"); assert.match(told, /Agent "Seam": done after (?!1 s)[^.]*\. It changed a\/one\.txt\./); assert.doesNotMatch(told, /changed no file/);
});
test("an agent that was stopped and went on: its report names what it changed before, too", async (t) => {
  const m = await lead(t); await m.k.send("agents: A= write one.txt 1 & count 90, B= count 3"); await m.up(2); await until(() => m.file("one.txt"), "its file"); await wait(100); await m.call("agents.stop", { chat: m.k.id, agent: m.rows()[0].chat }); await m.k.idle(); await m.of(0).do("goOn"); await m.k.idle(); assert.equal(m.row(0).files, 1); assert.match(m.got().join("\n"), /Agent "A": done[^\n]*It changed a\/one\.txt\./);
});
test("an agent gets a second task in the same answer: its line keeps its files, and a change of the same size is no less a change", async (t) => {
  const m = await lead(t); await m.k.send("agents: A= write one.txt 1, B= count 30"); await until(() => m.row(0)?.state === "ok", "the first"); await m.of(0).send("write one.txt 2"); await until(() => m.of(0).items("me").length > 1 && m.row(0).state === "ok" && m.file("one.txt") === "2\n", "the second"); assert.equal(m.row(0).files, 1);
  await m.of(0).send("say Nothing to do"); await until(() => m.of(0).last("ans")?.t === "Nothing to do" && m.row(0).state === "ok", "the third"); assert.equal(m.row(0).files, 1); await m.k.idle(); assert.match([...m.got(), m.told()].join("\n"), /Agent "A": done[^\n]*It changed no file/);
});
test("the report of a second task names the file that it changed again", async (t) => {
  const m = await lead(t); await m.k.send("agents: A= write one.txt 1, B= count 12"); await until(() => m.row(0)?.state === "ok", "the first"); await m.of(0).send("write one.txt 2"); await m.k.idle(); assert.match([...m.got(), m.told()].join("\n"), /Agent "A": done[^\n]*It changed a\/one\.txt\./);
});
test("a folder reached by a link: a command there is kept from the file of another agent, too", (t) => {
  const w = place(t), link = path.join(w.base, "way"), file = path.join(w.a, "one.txt"), g = Object.assign(new (require("../agents").Team)({ id: "lead", E: {} }), { live: () => [1], refuse: (x, owner) => owner }); fs.symlinkSync(w.a, link, "junction"); fs.writeFileSync(file, "1\n");
  assert.equal(g.mine({ id: "one" }, [file], true), ""); assert.equal(g.spares({ id: "two" }, "rm one.txt", link), "one"); assert.equal(g.spares({ id: "two" }, "rm two.txt", link), "");
});
