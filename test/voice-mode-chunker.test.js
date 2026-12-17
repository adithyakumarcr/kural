// Voice mode's chunker (extension/lib/voice-mode/chunker.js): the talker's streaming text → pieces for the voice.
// Table-driven: [text, [piece texts]]. Every row is fed four ways (all at once, one character at a time, and two seeded
// random splits) and must give the same pieces each time: where the deltas happen to break never changes a piece.
const assert = require("assert");
const { Chunker } = require("../extension/lib/voice-mode/chunker");
const { CODE_SENTENCE } = require("../extension/lib/voice-mode/normalize");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.message); } };

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function splits(text, seed) {
  if (seed === "all") return [text];
  if (seed === "chars") return text.split("");
  const r = rng(seed), out = [];
  for (let i = 0; i < text.length;) { const n = 1 + Math.floor(r() * 12); out.push(text.slice(i, i + n)); i += n; }
  return out;
}
function feed(parts, opts) {
  const c = new Chunker(opts), out = [];
  for (const p of parts) out.push(...c.push(p));
  out.push(...c.end());
  return out;
}

const TABLE = [
  ["Sure. I can do that.", ["Sure.", "I can do that."]],
  ["Is it done? Yes! Great.", ["Is it done?", "Yes!", "Great."]],
  ["Hmm... let me think. Okay.", ["Hmm...", "let me think.", "Okay."]],
  ["He said \"stop.\" Then he left.", ["He said \"stop.\"", "Then he left."]],
  // the first piece may end at its first clause boundary once it has 4 words
  ["Okay so the first thing, is the config. Then we go, fine.", ["Okay so the first thing,", "is the config.", "Then we go, fine."]],
  ["Yes, that works, I think. Done.", ["Yes, that works, I think.", "Done."]],
  ["Right, so here is the plan: we test it. Then ship.", ["Right, so here is the plan:", "we test it.", "Then ship."]],
  ["The tests all pass now - but one is slow. Okay.", ["The tests all pass now -", "but one is slow.", "Okay."]],
  // later pieces split at a clause only past 20 words
  ["First. One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty, and the rest of it here.",
    ["First.", "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty,", "and the rest of it here."]],
  ["First. Short, so no split here, still going.", ["First.", "Short, so no split here, still going."]],
  // never inside numbers, versions, paths, URLs, inline code, abbreviations
  ["Pi is 3.14 and that is it. Next.", ["Pi is 3.14 and that is it.", "Next."]],
  ["We have 1,000 users now. Next.", ["We have 1,000 users now.", "Next."]],
  ["Update to v1.2.3 today. Next.", ["Update to v1.2.3 today.", "Next."]],
  ["Open src/app.ts and look. Next.", ["Open src/app.ts and look.", "Next."]],
  ["See https://example.com/a.b?x=1. Next.", ["See https://example.com/a.b?x=1.", "Next."]],
  ["Run `a. b? c!` here. Next.", ["Run `a. b? c!` here.", "Next."]],
  ["Use a tool, e.g. grep. Next.", ["Use a tool, e.g. grep.", "Next."]],
  ["That is, i.e. this. Next.", ["That is, i.e. this.", "Next."]],
  ["Ask Mr. Smith or Dr. Jones. Next.", ["Ask Mr. Smith or Dr. Jones.", "Next."]],
  ["Tabs vs. spaces again. Next.", ["Tabs vs. spaces again.", "Next."]],
  ["Apples, pears, etc. and more. Next.", ["Apples, pears, etc. and more.", "Next."]],
  ["We need apples, pears, etc. Then we cook.", ["We need apples, pears,", "etc.", "Then we cook."]],
  // lines and lists
  ["Steps:\n1. Open it.\n2. Save it.", ["Steps:", "1. Open it.", "2. Save it."]],
  ["Two things\n- one\n- two", ["Two things", "- one", "- two"]],
  // fenced code is one piece of its own, held until it closes
  ["Here it is:\n```js\nconst a = 1. b = 2;\n```\nThat's all.", ["Here it is:", "```js\nconst a = 1. b = 2;\n```", "That's all."]],
  ["Look.\n```\nnever. closed", ["Look.", "```\nnever. closed"]],
  // the end flushes what's left
  ["No full stop at the end", ["No full stop at the end"]],
  ["Ends with a number 3.", ["Ends with a number 3."]],
];

check(`the table (${TABLE.length} rows, four ways each)`, () => {
  const bad = [];
  for (const [text, want] of TABLE) {
    for (const how of ["all", "chars", 1, 2]) {
      const got = feed(splits(text, how)).map((p) => p.text);
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${JSON.stringify(text)} (${how})\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`);
    }
  }
  assert.ok(!bad.length, `${bad.length} differ:\n     ${bad.join("\n     ")}`);
});

check("the first piece comes out as soon as its boundary is known (before the rest arrives)", () => {
  const c = new Chunker();
  assert.deepStrictEqual(c.push("Okay so the first thing to check"), []);
  assert.deepStrictEqual(c.push(","), []);                 // the next character might not be a space
  assert.deepStrictEqual(c.push(" i").map((p) => p.text), ["Okay so the first thing to check,"]);
  assert.deepStrictEqual(c.push("s the config"), []);
  assert.deepStrictEqual(c.push(". ").map((p) => p.text), ["is the config."]);
});

check("a mark at the very end waits for the next character (it may be 3.14)", () => {
  const c = new Chunker();
  assert.deepStrictEqual(c.push("It is 3."), []);
  assert.deepStrictEqual(c.push("14 now. ").map((p) => p.text), ["It is 3.14 now."]);
});

check("spoken text is normalised; code becomes one sentence, once per reply; empty pieces are dropped", () => {
  const out = feed(["It needs 3.5 GB.\n```\na\n```\n- \n```\nb\n```\nDone."]);
  assert.deepStrictEqual(out.map((p) => p.spoken), ["It needs three point five gigabytes.", CODE_SENTENCE, "Done."]);
});

check("reset() starts a new reply (the first-piece rule and the code sentence again)", () => {
  const c = new Chunker();
  c.push("```\na\n```\nOkay one two three four, five. ");
  c.end();
  c.reset();
  // (The code sentence is the reply's first piece, so the clause rule no longer applies after it.)
  assert.deepStrictEqual([...c.push("```\nb\n```\nOkay one two three four, five. "), ...c.end()].map((p) => p.spoken), [CODE_SENTENCE, "Okay one two three four, five."]);
  c.reset();
  assert.deepStrictEqual([...c.push("Okay one two three four, five. "), ...c.end()].map((p) => p.spoken), ["Okay one two three four,", "five."]);
});

check("a piece with no boundary at all is cut between words past 45 words", () => {
  const words = Array.from({ length: 100 }, (_, i) => `w${i}`).join(" ");
  const out = feed([words]);
  assert.ok(out.length >= 2, `${out.length} pieces`);
  for (const p of out) assert.ok(p.text.split(/\s+/).length <= 46, p.text);
  assert.strictEqual(out.map((p) => p.text).join(" "), words);
});

check("options: firstMinWords and clauseWords", () => {
  const out = feed(["Well, okay then, sure. a b c d e, f g."], { firstMinWords: 1, clauseWords: 3 });
  assert.deepStrictEqual(out.map((p) => p.text), ["Well,", "okay then, sure.", "a b c d e,", "f g."]);
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
