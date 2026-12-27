// What of an answer is spoken, and where it is cut. Every text is fed whole, letter by letter and in uneven parts: the same comes out.
const test = require("node:test"), assert = require("node:assert/strict"), { Prose, PAUSE, PARAGRAPH } = require("../prose"), { Chunker } = require("../chunker");
function feed(text, step) { const p = new Prose(), l = []; for (let i = 0, k = 0; i < text.length; k++) { const n = step === "uneven" ? 1 + ((k * 7) % 11) : step || text.length; l.push(...p.push(text.slice(i, i + n))); i += n; } l.push(...p.end()); return { l, left: p.left }; }
const says = (text, want, left = false) => { for (const step of [0, 1, "uneven"]) { const r = feed(text, step); assert.deepEqual(r.l.map((x) => x.spoken), want, `${text} (${step})`); assert.equal(r.left, left, `left: ${text} (${step})`); } };
const FENCE = "```";

test("whole sentences, not fragments", () => {
  says("The tests pass now. The build is green.", ["The tests pass now.", "The build is green."]);
  says("Hmm... let me think. Okay.", ["Hmm...", "Let me think.", "Okay."]);
  says("It needs v1.2.3, e.g. on Ubuntu 22.04. Next.", ["It needs version one point two point three, for example, on Ubuntu twenty-two oh four.", "Next."]);
  says("Yes, that works, I think. Done.", ["Yes, that works, I think.", "Done."]);
  says("I changed `a. b? c!` here. Next.", ["I changed the code on screen here.", "Next."]);
});
test("only the very first piece may be a clause, and only a long one: the sound comes sooner", () => {
  says("The gas valve opened too early in every run, because the timer started first. Later on, when the pressure drops again, it closes, and that is right.", ["The gas valve opened too early in every run,", "because the timer started first.", "Later on, when the pressure drops again, it closes, and that is right."]);
  const p = new Prose(); assert.deepEqual(p.push("The gas valve opened too early in every run, b").map((x) => [x.spoken, x.few, x.pause]), [["The gas valve opened too early in every run,", true, PAUSE[","]]]);
});
test("code, tables, headings, pictures and long lists stay on the screen", () => {
  says(`It works.\n\n${FENCE}py\nx = 1. y = 2.\n${FENCE}\n\nTry it.`, ["It works.", "Try it."], true);
  says("Here:\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nThat is all.", ["That is all."], true);
  says("## What changed\n\nThe timer waits.", ["The timer waits."]); says("Look.\n\n![x](y.png)", ["Look."], true); says("One.\n\n---\n\nTwo.", ["One.", "Two."]);
  says("These changed:\n- one\n- two\n- three\n- four\n\nDone.", ["Done."], true);
  says(`Look.\n${FENCE}\nnever closed. `, ["Look."], true);
});
test("a bare heading is never spoken alone: left out, or said with what stands under it", () => {
  says(`That is the example below.\n\n**Steps**\n\n1. a\n2. b\n3. c\n4. d\n\n**Example:**\n${FENCE}\nx\n${FENCE}\n\nThe first test checks it.`, ["That is the example below.", "The first test checks it."], true);
  says(`Look.\n\nExample\n\n${FENCE}\nx\n${FENCE}\nSteps:\n1. a\n2. b\n3. c\n4. d\n`, ["Look."], true); says("__What I did__\nI fixed it.", ["I fixed it."]);
  says("Two things:\n- a door\n- a key", ["Two things:", "a door,", "a key."]); says("Yes\n\nI fixed it.", ["Yes", "I fixed it."]); says("**Done**", ["Done"]); says("**It is fixed.** Try it.", ["It is fixed.", "Try it."]); says("**It works now.**\n\nTry it.", ["It works now.", "Try it."]); says("**Done:** the tests pass.", ["Done: the tests pass."]);
});
test("a short list is spoken as a list", () => { says("Two things:\n- the timer waits\n- the panel is red\n\nDone.", ["Two things:", "the timer waits,", "the panel is red.", "Done."]); says("1. Open it.\n2. Save it.", ["Open it.", "Save it."]); });
test("pauses follow the signs, and a new paragraph is a longer one", () => {
  const p = feed("One. Is it two? Three!\n\nFour.").l.map((x) => x.pause); assert.deepEqual(p, [PAUSE["."], PAUSE["?"], PARAGRAPH, PARAGRAPH]);
});
test("a sentence comes out the moment it is complete", () => { const p = new Prose(); assert.equal(p.push("The tests pass now").length, 0); assert.equal(p.push(".").length, 0, "it may be 3.14"); assert.equal(p.push(" T").length, 1); });
test("an endless sentence is cut between words", () => { const c = new Chunker(), w = Array.from({ length: 100 }, (_, i) => `w${i}`).join(" "), l = [...c.push(w), ...c.end()]; assert.ok(l.length > 1); for (const x of l) assert.ok(x.text.split(" ").length <= 46); assert.equal(l.map((x) => x.text).join(" "), w); });
