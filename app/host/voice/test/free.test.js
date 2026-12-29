// A conversation: the microphone stays open while Kural speaks, and he may speak over it.
const test = require("node:test"), assert = require("node:assert/strict"), { Fake, talk, until, wait } = require("./stub"), { echoes } = require("../ear");
Fake.samples = 3000;         // three seconds a piece
const LONG = "The pre-flow time is checked before the arc starts. Then the gas valve opens and stays open for half a second.";
async function speaking(t) { const x = await talk(t), f = await x.free(); x.page.list = []; await x.call("voice.sample", {}); await until(() => x.speak().length, "Kural speaks"); await wait(120); return { x, f, quiet: () => x.events.filter((e) => e[0] === "voice.quiet").length }; }

test("one sentence after the other under one microphone", async (t) => {
  const x = await talk(t), f = await x.free(); assert.equal((await f.say("Go to the chat.")).what, "did"); assert.equal((await f.say("Why does the arc start late?")).what, "talk"); assert.equal(f.done().length, 2); assert.equal(f.h.sent.filter((s) => s[0] === "begin").length, 1); await until(() => f.h.sent.some((s) => s[0] === "hint"), "new words to expect");
  await x.call("voice.set", { set: { on: false } }); assert.equal(f.done().at(-1).over, true, "the page closes its microphone");
});
test("he speaks over Kural: quieter at the first sign, silent when it is speech, and cut when there are words", async (t) => {
  const { x, f, quiet } = await speaking(t), n = quiet(); f.h.emit("stir", { on: true }); assert.deepEqual(f.shown(), ["maybe"]); f.h.emit("vad", { speaking: true }); assert.deepEqual(f.shown(), ["maybe", "yes"]); assert.equal(quiet(), n, "not cut yet"); f.h.emit("transcript_partial", { utt: 1, text: "Wait, tell me" }); assert.ok(quiet() > n);
  f.h.emit("turn_end", { utt: 1, text: "Wait, tell me about the tests.", silenceMs: 250, reason: "smart" }); const w = await until(() => f.done()[0], "his words"); assert.equal(w.t, "Wait, tell me about the tests."); assert.equal(w.what, "talk"); assert.equal(x.k.c().status, "idle");
});
test("a cough, a nod, Kural's own voice: it goes on, and nothing is done", async (t) => {
  const { f, quiet } = await speaking(t), n = quiet(); await f.say("", { drop: true }); assert.deepEqual(f.shown(), ["maybe", "yes", "no"]);
  for (const text of ["Mm-hmm.", "Okay.", "This is how I sound."]) { f.start(); f.h.emit("transcript_partial", { utt: 1, text }); f.h.emit("turn_end", { utt: 1, text, silenceMs: 250, reason: "smart" }); await wait(10); assert.equal(f.shown().at(-1), "no", text); } assert.deepEqual([quiet() - n, f.done()], [0, []]);
});
test("Kural's own words are known, his are not", () => {
  for (const t of ["the gas valve opens and stays open", "Then the gas valve opens", "time is checked before the arc"]) assert.ok(echoes(t, LONG), t); for (const t of ["Open the gas valve file", "Wait, stop.", "What does the arc do then?", "yes"]) assert.ok(!echoes(t, LONG), t);
});
test("a yes to a question that Kural is still asking counts; one that Kural said itself doesn't", async (t) => {
  const x = await talk(t), f = await x.free(); x.page.list = [{ id: 3, t: "Delete chat" }]; assert.equal((await f.say("Delete chat.")).what, "ask"); await until(() => x.speak().length, "it asks"); assert.equal((await f.say("Yes.")).say, "Delete chat."); assert.deepEqual(x.page.did.filter(([n]) => n === "act"), [["act", { id: 3, t: "Delete chat" }]]);
  x.page.list = [{ id: 0, t: "Delete the yes chat" }]; x.events.length = 0; await f.say("Delete the yes chat."); await until(() => x.speak().length, "it asks"); const n = f.done().length; f.start(); f.h.emit("turn_end", { utt: 1, text: "Yes.", silenceMs: 250, reason: "smart" }); await wait(20); assert.equal(f.done().length, n); assert.equal(x.page.did.filter(([k]) => k === "act").length, 1);
});
test("a word or two hardly heard: he reads what was heard, and it goes no further", async (t) => {
  const x = await talk(t), f = await x.free(), had = x.k.items.length, r = await f.say("Open.", { sure: -0.84 }); assert.deepEqual([r.what, r.say], ["did", "I heard only “Open”."]); assert.equal(x.model.asked.length, 0); assert.equal(x.spoken().length, 0); assert.equal(x.k.items.length, had);
});
test("what Whisper makes of a cough over Kural's voice is no sentence; the same without Kural is asked for", async (t) => {
  const { f, quiet } = await speaking(t), n = quiet(); f.start(); f.h.emit("transcript_partial", { utt: 1, text: "I have to hide my name.", sure: -1.26 }); f.h.emit("turn_end", { utt: 1, text: "I have to hide my name.", sure: -1.26, silenceMs: 250, reason: "smart" }); await wait(10); assert.equal(f.done().length, 0); assert.equal(quiet(), n); assert.equal(f.shown().at(-1), "no");
});
test("a loud loudspeaker: one or two words Kural doesn't know are no sentence over its voice, a command is", async (t) => {
  const { f, quiet } = await speaking(t), n = quiet(); for (const [text, sure] of [["Use", -0.5], ["What happened?", -0.85]]) { f.start(); f.h.emit("turn_end", { utt: 1, text, sure, silenceMs: 250, reason: "smart" }); await wait(10); assert.deepEqual([quiet() - n, f.done()], [0, []], text); }
  f.start(); f.h.emit("turn_end", { utt: 1, text: "Go back.", sure: -0.5, silenceMs: 250, reason: "smart" }); assert.equal((await until(() => f.done()[0], "a command")).what, "did");
});
test("signs nobody says never reach the page, in no word", async (t) => {
  const { clean } = require("../ear"); for (const [a, b] of [["Answer in ████████", "Answer in"], ["█████", ""], ["♪ Open main. ♪", "Open main."], ["It\uFFFDs 5 °C, 3 × 4 = 12 & 50 % (“über”) – “no”?", "It s 5 °C, 3 × 4 = 12 & 50 % (“über”) – “no”?"], ["Use a_b + c#1, €5; it’s fine…", "Use a_b + c#1, €5; it’s fine…"]]) assert.equal(clean(a), b);
  const x = await talk(t), f = await x.free(); f.start(); f.h.emit("transcript_partial", { utt: 1, text: "████" }); f.h.emit("transcript_partial", { utt: 1, text: "Answer in ████" }); f.h.emit("turn_end", { utt: 1, text: "Answer in ██ two.", silenceMs: 250, reason: "smart" }); await until(() => f.done().length, "words");
  assert.deepEqual([...new Set(x.events.filter((e) => e[0] === "voice.words").map((e) => e[1].t))], ["Answer in", "Answer in two."]);
});
test("the helper ends in the middle of a conversation: it goes on with the next one", async (t) => {
  const x = await talk(t), f = await x.free(), h = x.helper(); f.start(); f.h.emit("transcript_partial", { utt: 1, text: "Open the" }); h.kill(); await until(() => Fake.last !== h && Fake.last.sent.some((s) => s[0] === "begin"), "the next one"); assert.equal(f.done().at(-1).say, "Please say that again."); assert.equal(x.ctx.S.voice.state, "ready");
  const n = f.done().length; Fake.last.emit("vad", { speaking: true }); Fake.last.emit("turn_end", { utt: 1, text: "Go to the settings.", silenceMs: 250, reason: "smart" }); await until(() => f.done().length > n, "his words"); assert.equal(f.done().at(-1).what, "did");
});
test("he goes on after a pause just when the answer is there: not one sound of it over his words; after a cough it comes", async (t) => {
  for (const cough of [true, false]) {
    const x = await talk(t), f = await x.free(); x.model.wait = 60; x.model.say = () => "Half a second is enough."; await f.say("Is half a second"); f.start(); await wait(200); assert.equal(x.model.asked.length, 1); assert.equal(x.speak().length, 0, "it is ready and waits");
    if (cough) { f.h.emit("utterance_dropped", {}); await until(() => x.speak().length, "the answer"); } else { await f.say("enough for the gas?"); await until(() => x.speak().length, "the answer"); assert.match(x.model.asked.at(-1), /Is half a second enough for the gas\?/); assert.equal(x.spoken().at(-1), "Half a second is enough."); }
  }
});
