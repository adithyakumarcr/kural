// How soon Kural answers, and that nothing gets worse for it: the helper's decisions without a model (helper_quick.py), what is made ahead, and what is asked.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { talk, until, wait } = require("./stub"), S = require("../says");
const PY = process.env.KURAL_VOICE_PYTHON, skip = PY && fs.existsSync(PY) ? false : "the voice's Python is not here"; let got = null;
/** What Whisper wrote -> what he said. */
const ONCE = { "Open preflow, Open preflow, Open": "Open preflow", "Open preflow, Open": "Open preflow", "Open main.py, open main.py": "Open main.py", "Open preflow, open panel": "", "Open preflow, Open preflow, Open preflow, Open preflow, Open preflow, Open pre": "Open preflow", "No, no, no, no, no, stop the tests?": "No, stop the tests?", "That is very very very very very good, keep it.": "", "Again and again and again.": "", "No, no, no.": "", "Is it late, or is it early?": "", "Yes, do it.": "", "Open preflow.": "", "The first, the second": "" };
 const helper = () => (got ||= JSON.parse(execFileSync(PY, [path.join(__dirname, "helper_quick.py"), JSON.stringify(Object.keys(ONCE))], { encoding: "utf8" })));

test("he has finished, and it sounds like it: his words go out with the first silence, the turn ends after 0.3 s", { skip }, () => {
  const { told, passes } = helper().sure; assert.deepEqual(told.map((l) => l[0]), ["early", "turn_end"]); assert.ok(told[0][1] <= 64, `${told[0][1]} ms`); assert.ok(told[1][1] >= 300 && told[1][1] < 400, `${told[1][1]} ms`); assert.equal(told[0][2], told[1][2]); assert.ok(passes <= 4, `${passes} passes`);
});
test("he goes on after a short pause: one turn with all of his words", { skip }, () => {
  const { told } = helper().on; assert.deepEqual(told.filter((l) => l[0] === "turn_end").map((l) => l[2]), ["Is that right for aluminium?"]); assert.deepEqual(told.filter((l) => l[0] === "early").map((l) => l[2]), ["Is that right", "Is that right for aluminium?"]);
});
test("it is not sure that he has finished: nothing is asked early, and he gets more time, the more it doubts", { skip }, () => {
  const { minds, later, open, trails } = helper(); for (const x of [minds, later, open, trails]) assert.deepEqual(x.told.map((l) => l[0]).slice(-1), ["turn_end"]); for (const x of [minds, open, trails]) assert.equal(x.told.length, 1);
  assert.ok(minds.told[0][1] >= 1500 && minds.told[0][1] < 1600, `in two minds ${minds.told[0][1]}`); assert.ok(later.told.at(-1)[1] >= 480 && later.told.at(-1)[1] < 600, `sure later ${later.told.at(-1)[1]}`); assert.ok(open.told[0][1] >= 2400, `not finished ${open.told[0][1]}`); assert.ok(trails.told[0][1] >= 2400, `"change the" ${trails.told[0][1]}`); assert.ok(open.asked.length >= 4 && open.asked.length <= 6, `asked ${open.asked}`);
});
test("the voice's models with smaller weights: the same result, a third of the size; a damaged one is left alone", { skip }, () => {
  const m = helper().model; assert.equal(m.n, 1); assert.ok(m.off < 0.02, `${m.off}`); assert.ok(m.offFast < 0.03, `${m.offFast}`); assert.ok(m.sizes[1] < m.sizes[0] / 3); assert.equal(m.made.length, 1, `${m.made}`); assert.equal(m.said, 1); assert.ok(m.bad); assert.deepEqual(m.left, []);
});
test("what an answer begins with is made ahead, only while nobody waits, and is there at once", { skip }, () => {
  const o = helper().openers; assert.deepEqual(o.made, ["not now", ["F1", "Yes.", 8], ["F1", "I don't know.", 8], ["M1", "Yes.", 6]]); assert.ok(o.sound); assert.equal(o.todo, 1); assert.equal(o.kept, 0, "another voice: the old ones go");
});
test("a short command that Whisper began to repeat is heard once; what a person repeats stays", { skip }, () => {
  for (const [t, want] of Object.entries(ONCE)) assert.equal(helper().once[t], want || t, t);
});
test("the helper hears once what to make ahead, and again when he takes another voice", async (t) => {
  const x = await talk(t), sent = () => x.helper().sent.filter((s) => s[0] === "openers").map((s) => s[1]), f = await x.free(); await until(() => sent().length, "openers"); assert.deepEqual(sent()[0].texts, S.OPENERS); for (const w of S.WAITS) assert.ok(S.OPENERS.includes(w)); await f.end(); await x.free(); await wait(20); assert.equal(sent().length, 1); await x.call("voice.set", { set: { name: "M1" } }); await until(() => sent().length === 2, "the new voice"); assert.equal(sent()[1].voice, "M1");
});
test("yes comes first, the reason behind it", async (t) => {
  const x = await talk(t), f = await x.free(); x.model.say = () => "Yes, but only when the panel is restarted."; await f.say("Can I change the limits?"); await until(() => x.spoken().length === 2, "both"); assert.deepEqual(x.spoken(), ["Yes,", "but only when the panel is restarted."]); assert.ok(x.helper().sent.filter((s) => s[0] === "speak").every((s) => s[1].first), "nothing sounds behind the first: the second is made as quickly");
});
test("a long first sentence is said as it comes: up to where one takes a breath, then the rest", () => {
  const { Prose } = require("../prose"), said = (t, quick = true) => { const p = new Prose({ quick }); return [...t.split(/(?<= )/).flatMap((w) => p.push(w)), ...p.end()].map((x) => x.spoken); };
  assert.deepEqual(said("Watch checks the pressure every second. Then it stops."), ["Watch checks the pressure,", "every second.", "Then it stops."]); assert.deepEqual(said("The arc waits a moment because the gas is slow and the valve too."), ["The arc waits a moment,", "because the gas is slow and the valve too."]);
  assert.deepEqual(said("It stops when it fails."), ["It stops when it fails."]); assert.deepEqual(said("Watch checks the pressure every second.", false), ["Watch checks the pressure every second."]);
});
test("an answer that was thrown away is never heard and does nothing", async (t) => {
  const x = await talk(t), f = await x.free(); x.model.say = (p) => (/aluminium/.test(p) ? "For steel only." : "It starts. <work>delete it</work>"); f.start(); f.h.emit("transcript_partial", { utt: 1, text: "Is that right", early: true }); await until(() => x.model.asked.length === 1, "asked"); await wait(60); assert.deepEqual(x.spoken(), []); assert.deepEqual(f.thinks(), []);
  f.h.emit("transcript_partial", { utt: 1, text: "Is that right for aluminium?", early: true }); await wait(20); f.h.emit("turn_end", { utt: 1, text: "Is that right for aluminium?", silenceMs: 300, reason: "smart" }); await until(() => x.spoken().length, "the answer"); await wait(60); assert.deepEqual(x.spoken(), ["For steel only."]); assert.equal(x.k.items("me").length, 0); assert.ok(!x.page.did.some((d) => d[0] === "job")); assert.equal(x.model.asked.length, 2, "one thrown away, one heard"); assert.ok(!/It starts/.test(x.model.asked[1]), "it never happened");
});
