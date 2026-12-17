// Voice mode's history (extension/lib/voice-mode/history.js): Kural's turns only as far as you heard them. Truncation
// with and without word timings, a word still being said isn't counted, chunks out of order, nothing heard stores nothing,
// the caps, retracting your last turn, notes and late chunks.
const assert = require("assert");
const { History, CUT } = require("../extension/lib/voice-mode/history");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

// Word timings like a voice gives them: each word 200 ms, 50 ms apart.
const timed = (text) => text.split(/\s+/).filter(Boolean).map((w, i) => ({ word: w.replace(/[.,!?]$/, ""), startMs: i * 250, endMs: i * 250 + 200 }));

check("heardAll stores the whole turn, chunks in order", () => {
  const h = new History();
  h.addUser("What does the build script do?");
  h.addChunk(1, 0, "It installs the app.", timed("It installs the app."));
  h.addChunk(1, 1, "Then it signs it.");
  assert.strictEqual(h.heardAll(1), "It installs the app. Then it signs it.");
  assert.deepStrictEqual(h.messages(), [{ role: "user", text: "What does the build script do?" }, { role: "assistant", text: "It installs the app. Then it signs it." }]);
});

check("truncate with word timings: chunks before whole, then the words that had finished (exact)", () => {
  const h = new History();
  h.addChunk(2, 0, "First, it fetches the source.", timed("First, it fetches the source."));
  h.addChunk(2, 1, "Then it applies the patches, in order.", timed("Then it applies the patches, in order."));
  h.addChunk(2, 2, "Finally it builds.", timed("Finally it builds."));
  // chunk 1: words end at 200, 450, 700, 950 … → 3 words by 720 ms
  assert.deepStrictEqual(h.truncate(2, 1, 720), { text: "First, it fetches the source. Then it applies", exact: true });
  assert.deepStrictEqual(h.messages(), [{ role: "assistant", text: "First, it fetches the source. Then it applies" + CUT, cut: true }]);
  assert.strictEqual(CUT, " —");
});

check("a word still being said isn't counted (endMs > heardUpToMs); exactly at its end it is", () => {
  const h = new History();
  h.addChunk(3, 0, "one two three", timed("one two three"));
  assert.deepStrictEqual(h.truncate(3, 0, 449), { text: "one", exact: true });   // "two" ends at 450
  const g = new History();
  g.addChunk(3, 0, "one two three", timed("one two three"));
  assert.deepStrictEqual(g.truncate(3, 0, 450), { text: "one two", exact: true });
});

check("truncate without word timings: only the whole chunks before it, exact false", () => {
  const h = new History();
  h.addChunk(4, 0, "The tests pass.");
  h.addChunk(4, 1, "But the linter complains about two files.");
  assert.deepStrictEqual(h.truncate(4, 1, 1800), { text: "The tests pass.", exact: false });
  assert.deepStrictEqual(h.messages(), [{ role: "assistant", text: "The tests pass." + CUT, cut: true }]);
});

check("stopped right at a chunk's start (heardUpToMs 0) is exact even without timings", () => {
  const h = new History();
  h.addChunk(4, 0, "The tests pass.");
  h.addChunk(4, 1, "But the linter complains.");
  assert.deepStrictEqual(h.truncate(4, 1, 0), { text: "The tests pass.", exact: true });
});

check("the chunk's own words are used when they match the timings (punctuation kept), else the timings' words", () => {
  const h = new History();
  h.addChunk(5, 0, "It costs 25 dollars.", [{ word: "It", startMs: 0, endMs: 100 }, { word: "costs", startMs: 100, endMs: 300 },
    { word: "twenty", startMs: 300, endMs: 500 }, { word: "five", startMs: 500, endMs: 700 }, { word: "dollars", startMs: 700, endMs: 900 }]);
  assert.deepStrictEqual(h.truncate(5, 0, 750), { text: "It costs twenty five", exact: true });
  const g = new History();
  g.addChunk(5, 0, "Hello, world. Again!", timed("Hello, world. Again!"));
  assert.deepStrictEqual(g.truncate(5, 0, 460), { text: "Hello, world.", exact: true });
});

check("chunks that arrive out of order are put back in order (heardAll and truncate)", () => {
  const h = new History();
  h.addChunk(6, 2, "three.");
  h.addChunk(6, 0, "one.");
  h.addChunk(6, 1, "two.", timed("two."));
  assert.deepStrictEqual(h.pending(6).map((c) => c.chunkId), [0, 1, 2]);
  assert.strictEqual(h.heardAll(6), "one. two. three.");
  const g = new History();
  g.addChunk(7, 3, "d", timed("d"));
  g.addChunk(7, 1, "b");
  g.addChunk(7, 0, "a");
  g.addChunk(7, 2, "c", timed("c"));
  assert.deepStrictEqual(g.truncate(7, 3, 300), { text: "a b c d", exact: true });
});

check("a missing chunk in the middle is skipped; the same chunk id again replaces it", () => {
  const h = new History();
  h.addChunk(8, 0, "zero");
  h.addChunk(8, 2, "two");
  h.addChunk(8, 0, "ZERO");
  assert.strictEqual(h.heardAll(8), "ZERO two");
});

check("nothing heard stores nothing (interrupted in the first word, or no chunks at all)", () => {
  const h = new History();
  h.addUser("hi");
  h.addChunk(9, 0, "Hello there friend", timed("Hello there friend"));
  assert.deepStrictEqual(h.truncate(9, 0, 150), { text: "", exact: true });
  assert.deepStrictEqual(h.truncate(10, 0, 500), { text: "", exact: true });
  assert.strictEqual(h.heardAll(11), "");
  h.addChunk(12, 0, "   ");
  assert.strictEqual(h.heardAll(12), "");
  assert.deepStrictEqual(h.messages(), [{ role: "user", text: "hi" }]);
});

check("heardUpToChunk past the last chunk: every chunk was heard whole (still marked as cut)", () => {
  const h = new History();
  h.addChunk(13, 0, "a.");
  h.addChunk(13, 1, "b.");
  assert.deepStrictEqual(h.truncate(13, 5, 100), { text: "a. b.", exact: true });
  assert.ok(h.messages()[0].cut);
});

check("a chunk that arrives after its turn was stored is ignored (no leftovers for that turn)", () => {
  const h = new History();
  h.addChunk(14, 0, "first.", timed("first."));
  h.addChunk(14, 1, "second.", timed("second."));
  h.truncate(14, 1, 0);
  h.addChunk(14, 2, "late chunk still coming from the voice.");
  assert.deepStrictEqual(h.pending(14), []);
  assert.deepStrictEqual(h.messages(), [{ role: "assistant", text: "first." + CUT, cut: true }]);
  h.drop(15);
  h.addChunk(15, 0, "never heard");
  assert.deepStrictEqual(h.pending(15), []);
});

check("retractUser takes back the last user turn (also with a note after it)", () => {
  const h = new History();
  h.addUser("one");
  h.addChunk(1, 0, "reply");
  h.heardAll(1);
  h.addUser("two");
  h.addNote("Claude Code started: fix the tests");
  assert.strictEqual(h.retractUser(), "two");
  assert.deepStrictEqual(h.messages().map((m) => m.text), ["one", "reply", "(Claude Code started: fix the tests)"]);
  assert.strictEqual(h.retractUser(), "one");
  assert.strictEqual(h.retractUser(), "");
});

check("empty user turns aren't stored; whitespace is tidied", () => {
  const h = new History();
  h.addUser("   ");
  h.addUser(null);
  h.addUser("  what\n about   this ");
  assert.deepStrictEqual(h.messages(), [{ role: "user", text: "what about this" }]);
});

check("notes are assistant turns in parentheses, marked note", () => {
  const h = new History();
  h.addNote("Claude Code finished: 2 files changed");
  h.addNote("(already in parentheses)");
  h.addNote("");
  assert.deepStrictEqual(h.messages(), [{ role: "assistant", text: "(Claude Code finished: 2 files changed)", note: true },
    { role: "assistant", text: "(already in parentheses)", note: true }]);
});

check("caps: at most 40 turns, oldest dropped first", () => {
  const h = new History();
  for (let i = 0; i < 50; i++) h.addUser(`turn ${i}`);
  const m = h.messages();
  assert.strictEqual(m.length, 40);
  assert.strictEqual(m[0].text, "turn 10");
  assert.strictEqual(m[39].text, "turn 49");
});

check("caps: at most ~12 000 characters, oldest dropped first; a single huge turn keeps its end", () => {
  const h = new History();
  for (let i = 0; i < 20; i++) h.addUser(`${String(i).padStart(2, "0")} ` + "x".repeat(997));   // 1000 characters each
  assert.ok(h.size() <= 12000, String(h.size()));
  assert.strictEqual(h.messages().length, 12);
  assert.ok(h.messages()[0].text.startsWith("08 "));
  const g = new History({ maxChars: 1000 });
  g.addUser("short");
  g.addChunk(1, 0, "a".repeat(500) + "END".repeat(400));
  g.heardAll(1);
  const m = g.messages();
  assert.strictEqual(m.length, 1);
  assert.strictEqual(m[0].text.length, 1000);
  assert.ok(m[0].text.startsWith("…") && m[0].text.endsWith("END"));
});

check("clear() forgets turns and waiting chunks", () => {
  const h = new History();
  h.addUser("x"); h.addChunk(1, 0, "y");
  h.clear();
  assert.deepStrictEqual(h.messages(), []);
  assert.deepStrictEqual(h.pending(1), []);
  h.addChunk(1, 0, "y again");   // a cleared history accepts turn 1 again
  assert.strictEqual(h.heardAll(1), "y again");
});

check("bad input never throws", () => {
  const h = new History();
  h.addChunk("x", 0, "a"); h.addChunk(1, -1, "a"); h.addChunk(1, 0.5, "a"); h.addChunk(1, 0, undefined, "nope");
  h.addChunk(2, 0, "a b", [{ word: "a" }, null, { word: "b", endMs: 10 }]);
  assert.deepStrictEqual(h.truncate(2, 0, 20), { text: "b", exact: true });   // (the timing list without endMs is ignored)
  assert.deepStrictEqual(h.truncate(undefined, undefined, undefined), { text: "", exact: true });
  assert.strictEqual(h.heardAll(1), "");
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("voice-mode-history: ALL PASS");
