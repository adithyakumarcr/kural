// How hard a model works, Ultracode, and the older models under "More models".
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, until, place } = require("./help");
const { modelsOf, moreOf, KNOWN } = require("../models"), E = require("../../../protocol/efforts.mjs"), { kindOf } = require("../account"), G = require("../../chatgpt/test/help");
const opt = (m, n = -1) => { const a = m.starts().at(n).start, i = a.indexOf("--effort"); return i < 0 ? "" : a[i + 1]; }, changes = (m) => m.log().filter((l) => l.control?.subtype === "apply_flag_settings").map((l) => l.control.settings.effortLevel), ready = (m) => until(() => m.ctx.S.claude.more?.length, "its models");
const FIVE = ["low", "medium", "high", "xhigh", "max"];

test("a model works with what he chose, else with the next lower one it has; without a choice with its usual one", () => {
  const m = { efforts: FIVE, usual: "medium" }, four = { efforts: ["low", "medium", "high", "max"], usual: "high" }; assert.equal(E.effortOf(m), "medium"); assert.equal(E.effortOf(m, "max"), "max"); assert.equal(E.effortOf(four, "xhigh"), "high"); assert.equal(E.effortOf(four), "high"); assert.equal(E.effortOf({ efforts: [] }, "high"), ""); assert.equal(E.effortOf(undefined, "high"), ""); assert.equal(E.effortOf({ efforts: ["high"] }, "low"), "high");
  assert.equal(E.topOf(m), "xhigh"); assert.equal(E.topOf(four), "high"); assert.deepEqual(FIVE.map(E.effortName), ["Low", "Medium", "High", "Extra", "Max"]);
});
test("the older models: exact names, only below the one of the menu, none that is retired, nothing of a family he doesn't have", () => {
  const r = { models: [{ value: "default", resolvedModel: "claude-sonnet-5-6" }, { value: "opus", displayName: "Opus", description: "Opus 5.6 · For hard work", supportedEffortLevels: FIVE }, { value: "sonnet", displayName: "Sonnet 5.6", supportedEffortLevels: FIVE }, { value: "haiku", displayName: "Haiku", resolvedModel: "claude-haiku-4-5-20251001" }] }, l = modelsOf(r), ids = (now) => moreOf(l, now).map((m) => m.id);
  assert.deepEqual(l.map((m) => [m.id, m.is, m.usual, m.efforts.length, !!m.def]), [["sonnet", "sonnet 5.6", "medium", 5, true], ["opus", "opus 5.6", "medium", 5, false], ["haiku", "haiku 4.5", "medium", 0, false]]);
  const now = Date.parse("2026-12-29"); assert.deepEqual(ids(now), ["claude-opus-5-5", "claude-opus-5", "claude-opus-4-8", "claude-opus-4-7", "claude-opus-4-6", "claude-opus-4-5", "claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6"]); assert.ok(!ids(Date.parse("2027-01-22")).includes("claude-opus-4-5")); assert.equal(moreOf(l, now).find((m) => m.id === "claude-opus-4-5").s, "Until 22 January");
  assert.deepEqual(moreOf(l, now).find((m) => m.id === "claude-opus-4-6").efforts, ["low", "medium", "high", "max"]); assert.deepEqual(moreOf([{ id: "opus", name: "Opus" }]), []); assert.ok(KNOWN.every((k) => /^claude-(fable|opus|sonnet|haiku)-\d(-\d)?$/.test(k.id)));
  const old = modelsOf({ models: [{ value: "opus", displayName: "Opus 5.6" }] }); assert.deepEqual(old[0].efforts, []); assert.ok(moreOf(old, now).every((m) => !m.efforts.length), "an older Claude Code that says nothing of efforts gets none");
});
test("the effort goes along at the start and is changed in the running program, without losing the conversation", async (t) => {
  const m = await make(t); await ready(m); await m.k.do("set", { set: { model: "opus" } }); await m.k.say("say one"); assert.equal(opt(m), "medium", "the usual one, said"); await m.k.do("set", { set: { effort: "max" } }); await m.k.say("say two"); assert.equal(m.starts().length, 1, "the same program"); assert.deepEqual(changes(m), ["max"]); await m.k.say("say three"); assert.deepEqual(changes(m), ["max"], "said once"); assert.equal(m.k.c().effort, "max");
  await assert.rejects(async () => m.k.do("set", { set: { effort: "x y" } }), { why: "wrong" });
});
test("an older Claude Code: one that can't change it is started anew with the conversation; one that doesn't know it is never told", async (t) => {
  const m = await make(t); m.flag("oldeffort"); await ready(m); await m.k.do("set", { set: { model: "opus" } }); await m.k.say("say one"); await m.k.do("set", { set: { effort: "low" } }); await m.k.say("say two"); assert.equal(m.starts().length, 2); assert.equal(opt(m), "low"); assert.ok(m.starts()[1].start.includes("--resume"));
  const w = place(t); fs.mkdirSync(w.fake, { recursive: true }); fs.writeFileSync(path.join(w.fake, "oldflags"), ""); const o = await make(t, { w }); await until(() => o.ctx.S.claude.models[0]?.is, "its models"); await o.k.do("set", { set: { model: "opus", effort: "high", ultra: true } }); await o.k.say("say one"); assert.equal(opt(o), ""); assert.deepEqual(changes(o), []); assert.doesNotMatch(o.got().at(-1), /Ultracode/);
});
test("agents work as hard as the chat that leads them, now and after a change", async (t) => {
  const m = await make(t); await ready(m); await m.k.do("set", { set: { model: "opus", effort: "high" } }); await m.k.say("agents: A= say 1, B= say 2"); await m.k.idle(); const l = m.starts(); assert.equal(l.length, 3); assert.deepEqual(l.map((_, i) => opt(m, i)), ["high", "high", "high"]);
});
test("Ultracode is said once, again after it was off, and gives no permission; a fork keeps both", async (t) => {
  const m = await make(t); await ready(m); await m.k.do("set", { set: { model: "opus", ultra: true, effort: "xhigh" } }); await m.k.say("say one"); assert.match(m.got()[0], /Ultracode is on[\s\S]*start_agents/); await m.k.say("say two"); assert.doesNotMatch(m.got()[1], /Ultracode/); await m.k.do("set", { set: { ultra: false } }); await m.k.say("say three"); assert.match(m.got()[2], /Ultracode is off/); await m.k.do("set", { set: { ultra: true } });
  m.k.do("send", { text: "run touch z.txt", chips: [] }); const c = await m.k.card(); assert.ok(c, "a command still asks"); await m.k.do("answer", { item: c.id, key: "no" }); await m.k.idle(); const f = m.ctx.chats.get((await m.k.do("fork", {})).id); assert.deepEqual([f.effort, f.ultra], ["xhigh", true]);
});
test("a model his account doesn't have: one sentence, the message isn't lost, and the usual model answers it", async (t) => {
  assert.equal(kindOf("There's an issue with the selected model (claude-opus-4-8). It may not exist or you may not have access to it."), "model"); const m = await make(t); await ready(m); fs.writeFileSync(path.join(m.w.fake, "notmine"), "claude-opus-4-8"); await m.k.do("set", { set: { model: "claude-opus-4-8" } }); await m.k.say("say hello"); assert.ok(m.starts().at(-1).start.includes("claude-opus-4-8"), "asked for by its exact name");
  const s = m.k.last("stop"); assert.deepEqual([s.why, s.t], ["model", "Your account doesn’t have Opus 4.8."]); assert.equal(m.k.c().cut, true); await m.k.do("set", { set: { model: "opus" } }); await m.k.do("goOn"); await m.k.idle(); assert.equal(m.k.last("ans").t, "hello"); assert.equal(m.k.items("me").length, 1);
});
test("ChatGPT: its own efforts and its further models, and an effort for the next message", async (t) => {
  const m = await G.start(t), a = m.ctx.S.ais.codex; assert.deepEqual(a.more.map((x) => [x.id, x.efforts]), [["codex:gpt-5.4", ["low", "medium", "high"]]]); assert.deepEqual([a.models[0].usual, a.models[0].def, a.models[0].efforts.at(-1)], ["medium", true, "xhigh"]); const last = () => m.tells().filter((l) => l.model).at(-1);
  await m.k.say("say one"); assert.equal(last().effort, "medium"); await m.k.do("set", { set: { effort: "max", ultra: true } }); await m.k.say("say two"); assert.equal(last().effort, "xhigh", "the next lower one it has"); assert.match(m.got().at(-1), /Ultracode is on/); await m.k.do("set", { set: { model: "codex:gpt-5.4" } }); await m.k.say("say three"); assert.deepEqual([last().model, last().effort], ["gpt-5.4", "high"]);
});
