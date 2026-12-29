// What a reply shows while it is made (thinking, a file being written), its summary, and Fork.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { make, until } = require("./help");

test("what it thinks is kept with the answer, between its steps, and the newest part of a long one", async (t) => {
  const { k, starts } = await make(t); await k.say("think First I look.\\nThen I read.;;read x.txt;;say Done");
  assert.ok(starts()[0].start.includes("--thinking-display")); assert.deepEqual(k.items().map((i) => i.k), ["me", "think", "step", "ans"]); assert.equal(k.last("think").t, "First I look.\n\nThen I read.");
  await k.say(`think ${"word ".repeat(3000)}the end;;say ok`); const mine = k.items("think").slice(1), all = mine.map((i) => i.t).join(""); assert.ok(all.length <= 10000 && all.length > 6000, String(all.length)); assert.ok(all.endsWith("the end"));
});
test("a Claude Code that does not know the option is started without it, and works", async (t) => {
  const m = await make(t); m.flag("oldflags"); await m.k.say("think hidden;;say ok"); assert.ok(!m.starts()[0].start.includes("--thinking-display")); assert.equal(m.k.items("think").length, 0); assert.equal(m.k.last("ans").t, "ok");
});
test("while a file is written: its name and the lines so far, then nothing", async (t) => {
  const { k, w, events } = await make(t); await k.do("set", { set: { mode: "auto" } }); await k.say(`slowwrite ${path.join(w.a, "long.txt")} 30 40;;say ok`);
  const told = events.filter((e) => e[0] === "chat" && e[1].writing !== undefined).map((e) => e[1].writing), seen = told.length ? told : events.map((e) => JSON.stringify(e[1])).join().match(/Writing long\.txt, \d+ lines?/g) || [];
  assert.ok(seen.some((s) => /^Writing long\.txt, [2-9]\d* lines|^Writing long\.txt, 1\d lines/.test(s)), JSON.stringify(seen)); assert.equal(k.c().writing, ""); assert.ok(fs.existsSync(path.join(w.a, "long.txt")));
  const tails = events.filter((e) => e[1]?.e?.set?.tail !== undefined).map((e) => e[1].e.set.tail), on = tails.filter(Boolean); assert.ok(on.length > 1, "the last lines are told while it writes"); assert.ok(on.every((x) => x.split("\n").length <= 8)); assert.ok(on.at(-1).includes(fs.readFileSync(path.join(w.a, "long.txt"), "utf8").trimEnd().split("\n").at(-1)), "to the last one"); assert.equal(tails.at(-1), "", "and are gone with its answer"); assert.equal(k.c().tail, "");
});
test("a notification says the summary of an answer, not its first words", async (t) => {
  const { k, w, events } = await make(t); fs.writeFileSync(path.join(w.a, "a.md"), "**In short:** The tests pass now.\n\n## Details\n\nMuch more.\n"); await k.say(`tell ${path.join(w.a, "a.md")}`); assert.equal(events.findLast((e) => e[0] === "tell")[1].t, "The tests pass now.");
});
test("fork: all of it, or up to an answer; files changed after that are asked about", async (t) => {
  const { k, call, chat, calls, ctx } = await make(t); await k.say("say one"); await k.say("edit x.txt one>two;;say changed"); await k.say("say three");
  const [one, two, three] = k.items("ans");
  const all = await call("chat.fork", { id: k.id }); assert.equal(chat(all.id).items("ans").length, 3); assert.equal(ctx.chats.get(all.id).title, `${k.c().title} 2`);
  const late = await call("chat.fork", { id: k.id, item: three.id }); assert.equal(chat(late.id).items("ans").length, 3, "after the last answer nothing changed: no question"); assert.equal(ctx.chats.get(late.id).draft.text, "");
  assert.ok(two);
  await assert.rejects(() => call("chat.fork", { id: k.id, item: one.id }), (e) => e.why === "ask" && /changed after this/.test(e.message));
  const kept = await call("chat.fork", { id: k.id, item: one.id, files: "keep" }); assert.deepEqual(chat(kept.id).items("ans").map((i) => i.t), ["one"]); assert.ok(!calls.some((c) => c[0] === "undoSince"));
  await call("chat.fork", { id: k.id, item: one.id, files: "undo" }); assert.equal(calls.filter((c) => c[0] === "undoSince").length, 1); assert.equal(k.items("ans").length, 3, "the old chat keeps its words"); assert.ok(three);
});
test("a chat he put aside is quiet until something new happens in it", async (t) => {
  const { k } = await make(t); await k.say("say one"); await k.do("set", { set: { closed: true } }); assert.equal(k.c().closed, true); await k.say("say two"); assert.equal(k.c().closed, false);
});
