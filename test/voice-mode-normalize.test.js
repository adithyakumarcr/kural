// Voice mode's normaliser (extension/lib/voice-mode/normalize.js): what the voice says for a piece of the talker's text.
// Table-driven: [written, spoken]. A row with a state object checks the per-reply code sentence.
const assert = require("assert");
const { normalize, cardinal, ordinal, year, numberWords, fileWords, CODE_SENTENCE } = require("../extension/lib/voice-mode/normalize");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.message); } };

const TABLE = [
  // plain text stays
  ["Sure, I can do that.", "Sure, I can do that."],
  ["Yes.", "Yes."],
  // markdown
  ["**Done:** the tests pass.", "Done: the tests pass."],
  ["This is *really* _important_ here.", "This is really important here."],
  ["## Summary", "Summary"],
  ["- first item", "first item"],
  ["* second item", "second item"],
  ["3. third item", "third item"],
  ["> a quoted line", "a quoted line"],
  ["See [the docs](https://example.com/docs) for more.", "See the docs for more."],
  ["![a picture](pic.png)", ""],
  ["| Name | Size |", "Name, Size"],
  ["|---|---|", ""],
  ["~~old~~ new", "old new"],
  ["snake_case_name stays", "snake case name stays"],
  ["Rename parseTokens to tokenize.", "Rename parse tokens to tokenize."],
  ["It runs on macOS and JavaScript.", "It runs on macOS and JavaScript."],
  // numbers
  ["It has 1,000 lines.", "It has one thousand lines."],
  ["It has 1000000 lines.", "It has one million lines."],
  ["Pi is 3.14.", "Pi is three point one four."],
  ["About 0.5 of it.", "About zero point five of it."],
  ["It costs 42 now.", "It costs forty-two now."],
  ["Agent 007 is here.", "Agent zero zero seven is here."],
  ["It is -4 outside.", "It is minus four outside."],
  ["Ten to 15 minutes.", "Ten to fifteen minutes."],
  ["Use 3-5 retries.", "Use three to five retries."],
  ["It ran 3x faster.", "It ran three times faster."],
  ["The 1st and 22nd and 3rd and 100th.", "The first and twenty-second and third and one hundredth."],
  ["Issue #105 is fixed.", "Issue number one hundred five is fixed."],
  // units
  ["It holds 10 kN.", "It holds ten kilonewtons."],
  ["It needs 3.5 GB.", "It needs three point five gigabytes."],
  ["Only 1 GB left.", "Only one gigabyte left."],
  ["About 42% done.", "About forty-two percent done."],
  ["It took 250 ms.", "It took two hundred fifty milliseconds."],
  ["Wait 5s please.", "Wait five seconds please."],
  ["At 44.1 kHz.", "At forty-four point one kilohertz."],
  ["It is 20 °C today.", "It is twenty degrees Celsius today."],
  ["Set it to 16px.", "Set it to sixteen pixels."],
  ["A 5 m cable.", "A five metres cable."],
  ["It weighs 2.5 kg.", "It weighs two point five kilograms."],
  // money
  ["It costs $5.", "It costs five dollars."],
  ["It costs $1.", "It costs one dollar."],
  ["It costs $3.50.", "It costs three dollars and fifty cents."],
  ["Revenue was $2.5M.", "Revenue was two point five million dollars."],
  ["It costs €10.", "It costs ten euros."],
  // years, dates, times, versions
  ["It started in 1999.", "It started in nineteen ninety-nine."],
  ["Since 2026, it works.", "Since twenty twenty-six, it works."],
  ["Back in 2005 it was new.", "Back in two thousand five it was new."],
  ["In 1905 nobody had one.", "In nineteen oh five nobody had one."],
  ["In 2000 it began.", "In two thousand it began."],
  ["In March 2026 we shipped.", "In March twenty twenty-six we shipped."],
  ["From 2019-2026 it grew.", "From twenty nineteen to twenty twenty-six it grew."],
  ["Music of the 1990s.", "Music of the nineteen nineties."],
  ["It shipped on 2026-12-17.", "It shipped on December seventeenth, twenty twenty-six."],
  ["Meet at 10:30.", "Meet at ten thirty."],
  ["Meet at 9:05.", "Meet at nine oh five."],
  ["Meet at 10:00.", "Meet at ten o'clock."],
  ["Version v1.2.3 is out.", "Version one point two point three is out."],
  ["Update to v1.3.0-beta.1 first.", "Update to version one point three point zero beta one first."],
  ["Node 22.23.5 is installed.", "Node twenty-two point twenty-three point five is installed."],
  // paths and links
  ["I changed src/app.ts for you.", "I changed the file app dot T S for you."],
  ["Open app.ts now.", "Open the file app dot T S now."],
  ["The app.ts file is long.", "The app dot T S file is long."],
  ["Look in ~/projects/kural/ first.", "Look in the folder kural first."],
  ["It is in package.json.", "It is in the file package dot jason."],
  ["Edit extension/lib/voice-mode/chunker.js.", "Edit the file chunker dot J S."],
  ["Read /etc/hosts please.", "Read the file hosts please."],
  ["Use and/or here.", "Use and/or here."],   // (Supertonic's own clean-up reads "/" as a pause)
  ["See https://example.com/a?b=1 for it.", "See the link on your screen for it."],
  ["Go to www.example.com.", "Go to the link on your screen."],
  ["Visit <https://example.com>.", "Visit the link on your screen."],
  // code
  ["Call `parse()` first.", "Call parse first."],
  ["Set `kural.voiceMode.enabled` to true.", "Set kural voice mode enabled to true."],
  ["Run `npm install --save-dev foo` first.", "Run the command on screen first."],
  ["It is `const x = items.map((i) => i * 2)` there.", "It is the code on screen there."],
  ["Look at `src/app.ts` now.", "Look at the file app dot T S now."],
  ["```js\nconst a = 1;\n```", CODE_SENTENCE],
  ["Here it is:\n```\nx = 1\n```", `Here it is: ${CODE_SENTENCE}`],
  // abbreviations and symbols
  ["Use a tool, e.g. grep.", "Use a tool, for example, grep."],
  ["Words, i.e. text.", "Words, that is, text."],
  ["Apples, pears, etc.", "Apples, pears, et cetera."],
  ["Tabs vs. spaces.", "Tabs versus spaces."],
  ["Mr. Smith and Dr. Jones.", "Mister Smith and Doctor Jones."],
  ["Salt & pepper.", "Salt and pepper."],
  ["Input -> output.", "Input to output."],
  ["It took ~5 minutes.", "It took about five minutes."],
  // nothing to say
  ["", ""],
  ["---", ""],
  ["- ", ""],
  ["42", "forty-two"],
  ["...", ""],
];

check(`the table (${TABLE.length} rows)`, () => {
  const bad = [];
  for (const [input, want] of TABLE) {
    const got = normalize(input, {});
    if (got !== want) bad.push(`${JSON.stringify(input)}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`);
  }
  assert.ok(!bad.length, `${bad.length} rows differ:\n     ${bad.join("\n     ")}`);
});

check("only the first code block of a reply is mentioned", () => {
  const state = {};
  assert.strictEqual(normalize("```\na\n```", state), CODE_SENTENCE);
  assert.strictEqual(normalize("```\nb\n```", state), "");
  assert.strictEqual(normalize("Then this.", state), "Then this.");
  assert.strictEqual(normalize("```\nc\n```", {}), CODE_SENTENCE);   // a new reply: a new state
});

check("long inline code counts as the reply's code (no sentence for a later block)", () => {
  const state = {};
  assert.strictEqual(normalize("Run `npm run build -- --watch` now.", state), "Run the command on screen now.");
  assert.strictEqual(normalize("```\nx\n```", state), "");
});

check("number words", () => {
  assert.strictEqual(cardinal(0), "zero");
  assert.strictEqual(cardinal(13), "thirteen");
  assert.strictEqual(cardinal(101), "one hundred one");
  assert.strictEqual(cardinal(1234567), "one million two hundred thirty-four thousand five hundred sixty-seven");
  assert.strictEqual(cardinal(-3), "minus three");
  assert.strictEqual(ordinal(1), "first"); assert.strictEqual(ordinal(20), "twentieth"); assert.strictEqual(ordinal(43), "forty-third");
  assert.strictEqual(year(1999), "nineteen ninety-nine"); assert.strictEqual(year(2010), "twenty ten"); assert.strictEqual(year(1800), "eighteen hundred");
  assert.strictEqual(numberWords("1,5"), "one, five");   // not a thousands separator
  assert.strictEqual(numberWords("1234567890123456789"), "one two three four five six seven eight nine zero one two three four five six seven eight nine");
});

check("file names", () => {
  assert.strictEqual(fileWords("src/voiceModePlayer.test.js"), "voice mode player dot test dot J S");
  assert.strictEqual(fileWords(".env"), "env");
  assert.strictEqual(fileWords("README.md"), "README dot markdown");
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
