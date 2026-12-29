// A role in a chat: with the stand-ins of Claude and ChatGPT.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, until } = require("../../claude/test/help");
const lines = (k) => k.items("line").map((i) => i.t);

test("a chat begun with a role hears it at the start; its answers carry the sign, and no line says so", async (t) => {
  const m = await make(t), { id } = await m.call("chat.new", { project: m.project, role: "teacher" }), k = m.chat(id); await k.say("say Hello.");
  const s = m.starts()[0]; assert.match(s.append, /Your role in this chat is "Teacher"/); assert.ok(!m.got()[0].includes("kural_role"), "not twice"); assert.equal(k.items("ans")[0].as.name, "Teacher"); assert.deepEqual(lines(k), []);
});
test("changed in the middle it travels with the next message, once; taken off the same way", async (t) => {
  const m = await make(t), k = m.k; await k.say("say One."); assert.equal(k.items("ans")[0].as, undefined);
  await k.do("set", { set: { role: "critic" } }); await k.say("say Two."); assert.match(m.got()[1], /Your role in this chat is "Critic"[\s\S]*Begin with your verdict/); assert.deepEqual(lines(k), ["Critic answers from here."]); assert.equal(k.items("ans").at(-1).as.name, "Critic");
  await k.say("say Three."); assert.ok(!m.got()[2].includes("role")); await k.do("set", { set: { role: "" } }); await k.say("say Four."); assert.match(m.got()[3], /Your role "Critic" is over/); assert.equal(k.items("ans").at(-1).as, undefined); assert.match(lines(k).at(-1), /^Kural answers from here/);
  assert.equal(m.starts().length, 1, "one and the same conversation");
});
test("a role whose text he changes is told again, without a line", async (t) => {
  const m = await make(t), k = m.k, r = { name: "Pirate", sign: "globe", color: 2, does: "", instructions: "Say arr." }, { id } = await m.call("role.save", { role: r }); await k.do("set", { set: { role: id } }); await k.say("say One."); await m.call("role.save", { id, role: { ...r, name: "Sailor", instructions: "Say ahoy." } }); assert.equal(k.c().role.name, "Sailor"); await k.say("say Two."); assert.match(m.got()[1], /Say ahoy\./);
  await m.call("role.delete", { id }); await k.say("say Three."); assert.ok(!m.got()[2].includes("role"), "deleted: the chat keeps what it has");
});
test("a role changes no mode: what the chat may do stays what he chose, and Build it keeps the role", async (t) => {
  const m = await make(t), k = m.k; await k.do("set", { set: { mode: "auto" } }); await k.do("set", { set: { role: "explorer" } }); await k.say("write new.txt hello"); assert.ok(fs.existsSync(path.join(m.w.a, "new.txt"))); assert.doesNotMatch(m.got()[0], /The mode is Plan/);
  await k.do("set", { set: { mode: "plan" } }); await k.say("plan"); const p = k.items("plan")[0]; assert.ok(p); await k.do("build", { item: p.id }); await k.idle(); assert.equal(k.c().role.name, "Explorer"); assert.equal(k.c().mode, "auto"); /* where he was before Plan */ assert.match(m.got().at(-1), /do this plan now/);
});
test("a role brings its model, and takes it away again", async (t) => {
  const m = await make(t), k = m.k; await k.do("set", { set: { model: "sonnet" } }); m.ctx.S.claude.models = []; const { id } = await m.call("role.save", { role: { name: "Quick", instructions: "Be quick.", model: "haiku", sign: "bolt", color: 1, does: "" } });
  await k.do("set", { set: { role: id } }); assert.equal(k.c().model, "haiku"); await k.say("say One."); await k.do("set", { set: { role: "critic" } }); assert.equal(k.c().model, "sonnet");  await k.do("set", { set: { role: id } }); await k.do("set", { set: { model: "opus" } }); await k.do("set", { set: { role: "" } }); assert.equal(k.c().model, "opus", "his own choice stays");
  m.ctx.S.ais = { ...m.ctx.S.ais, codex: { ...m.ctx.S.ais?.codex, models: [{ id: "codex:x" }] } }; await k.do("set", { set: { role: id } }); assert.equal(k.c().model, "haiku", "ChatGPT's list says nothing about a model of Claude");
});
test("a copy of the chat has the role, too", async (t) => { const m = await make(t), k = m.k; await k.do("set", { set: { role: "critic" } }); await k.say("say One."); const { id } = await k.do("fork", {}); assert.equal(m.chat(id).c().role.name, "Critic"); await m.chat(id).say("say Two."); assert.match(m.starts().at(-1).append, /"Critic"/); });
test("an agent with a role: it hears it, and one that was made up can stay", async (t) => {
  const m = await make(t), R = m.ctx.areas.roles, create = m.ctx.chats.create, got = { Tax: R.get("a tax lawyer"), Look: R.get("explorer") }; m.ctx.chats.create = (o, ...r) => create(o.parent ? { ...o, ...R.wear(got[o.title]) } : o, ...r);
  await m.k.say("agents: Tax= say Paid., Look= write new.txt hello"); const [tax, look] = m.k.items("agents")[0].list.map((r) => m.chat(r.chat)), at = (id) => m.starts().find((s) => s.append.includes(`Your role as this agent is "${id}"`));
  assert.ok(at("Tax lawyer")); assert.ok(at("Explorer")); assert.ok(fs.existsSync(path.join(m.w.a, "new.txt")), "it may what the chat that leads it may");
  const { id } = await m.call("role.keep", { chat: tax.id }); assert.ok(m.ctx.S.roles.some((r) => r.id === id && r.from === "mine")); assert.equal(tax.c().role.id, id); assert.equal((await m.call("role.keep", { chat: tax.id })).id, id, "once");
  look.c().agent.role = { name: "Dentist", instructions: "Say aah." }; m.ctx.chats.get(look.id).role = null; m.ctx.chats.get(look.id).acts = null; const d = await m.call("role.keep", { chat: look.id }); assert.equal(m.ctx.S.roles.find((r) => r.id === d.id).name, "Dentist", "also one that only the agent's own chat knows");
  await assert.rejects(look.do("set", { set: { role: "critic" } }), /An agent/);
});
test("ChatGPT hears a role in the same words, also in the middle", async (t) => {
  const m = await require("../../chatgpt/test/help").start(t), k = m.k; await k.say("say One."); await k.do("set", { set: { role: "critic" } }); await k.say("say Two."); assert.match(m.got()[1], /Your role in this chat is "Critic"/); assert.deepEqual(lines(k), ["Critic answers from here."]);
  const { id } = await m.call("chat.new", { project: m.project, role: "teacher" }), n = m.chat(id); await n.do("set", { set: { model: k.c().model } }); await n.say("say Three."); assert.match(JSON.stringify(m.chats().at(-1)), /Your role in this chat is ..Teacher/);
});
test("work given away by voice never runs in Auto: in the chat, and in an agent he speaks to; typed words do again", async (t) => {
  const m = await make(t), k = m.k, there = (f) => fs.existsSync(path.join(m.w.a, f)), by = (id, text) => m.call("chat.send", { id, text, by: "voice" }); await k.do("set", { set: { mode: "auto" } });
  await by(k.id, "run touch v.txt"); const c = await k.card(); assert.ok(!there("v.txt")); await k.do("answer", { item: c.id, key: "no" }); await k.idle(); assert.equal(k.c().mode, "auto", "what he chose stays");
  await k.say("run touch t.txt"); assert.ok(there("t.txt")); assert.match(m.got()[1], /The mode is Auto now/); await k.say("agents: A= run touch a.txt"); assert.ok(there("a.txt"));
  const a = m.chat(k.items("agents")[0].list[0].chat); await by(a.id, "run touch s.txt"); const d = await a.card(); assert.ok(!there("s.txt")); await a.do("answer", { item: d.id, key: "no" }); await k.idle(); assert.ok(!there("s.txt"));
});
