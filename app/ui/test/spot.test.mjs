// The search box: what fits how well, and that every row of Settings it names is on its page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { SETTINGS, first, score, fileScore, fits, lineOf, isQuestion, marks, settingsIn } from "../src/core/spot.js";

const row = (q) => SETTINGS.map((r) => [score(q, r.row, `${r.group} ${r.words}`), r.row]).filter(([p]) => p).sort((a, b) => b[0] - a[0]).map(([, t]) => t);

test("a setting is found by its name and by other words for it", () => {
  assert.equal(row("text size")[0], "Text size");
  for (const [q, want] of [["font", "App font"], ["dark", "Theme"], ["voice speed", "Speed"], ["privacy", "What leaves this computer"], ["autocomplete", "Tab completion"]]) assert.ok(row(q).includes(want), `${q}: ${row(q)}`);
  assert.deepEqual(row("zzzz"), []);
});

test("an exact file name comes first, a typed line goes along", () => {
  const q = "preflow.py";
  assert.ok(fileScore(q, "a/preflow.py") > fileScore(q, "a/preflow.py.bak"));
  assert.ok(fileScore(q, "a/preflow.py") > score(q, "preflow.py notes chat") - 1);
  assert.ok(fileScore("preflow", "a/preflow.py") > fileScore("preflow", "a/test_preflow_of_all.py"));
  assert.deepEqual(lineOf("preflow.py:12"), { q: "preflow.py", line: 12 });
  assert.deepEqual(lineOf("arc current"), { q: "arc current", line: 0 });
});

test("a short form of a file's name stands before the question to Kural, letters scattered over its path don't", () => {
  const file = (q, path) => fits({ kind: "File", points: fileScore(q, path) });
  for (const [q, path] of [["serverjs", "a/server.js"], ["srv", "src/server.js"], ["setjs", "a/settings.js"], ["test pre", "tests/test_preflow.py"]]) assert.ok(file(q, path), q);
  assert.ok(!file("srv", "src/very/a.js")); assert.ok(!fits({ kind: "Chat", points: 50 })); assert.ok(fits({ kind: "Text", code: true }));
});

test("a question is told from something to find", () => {
  for (const s of ["where is the arc started?", "how do I rename a project", "what can Kural do"]) assert.ok(isQuestion(s), s);
  for (const s of ["preflow.py", "start_arc", "text size"]) assert.ok(!isQuestion(s), s);
});

test("the typed words are marked, and an answer's settings become buttons", () => {
  assert.deepEqual(marks("def start_arc(self):", "start_arc"), [["def ", false], ["start_arc", true], ["(self):", false]]);
  assert.deepEqual(settingsIn("Open `Settings > Voice > Speed`, or Settings > Colours and themes > Text size.").map((r) => r.row), ["Speed", "Text size"]);
});

test("every row in the list stands on its page of Settings, and Ask names only those", () => {
  const src = (p) => fs.readFileSync(new URL(`../src/views/settings/${p === "AI" ? "Ai" : p}.vue`, import.meta.url), "utf8") + (p === "AI" ? fs.readFileSync(new URL("../src/core/ais.js", import.meta.url), "utf8") : "");
  for (const r of SETTINGS) assert.ok(src(r.page).includes(r.row), `${r.page}: ${r.row}`);
  const about = createRequire(import.meta.url)("../../host/quick/about.js")();
  for (const l of about.split("\n").filter((l) => /^Settings > .+: /.test(l))) for (const t of l.split(": ")[1].replace(/\.$/, "").split(", ")) assert.ok(SETTINGS.some((r) => r.row === t), t);
});

test("a row that is not on the page yet leads to what has to be turned on first", () => {
  const r = (row) => SETTINGS.find((x) => x.page === "Voice" && x.row === row);
  assert.deepEqual(["Speed", "Microphone", "Talk to Kural"].map((x) => first(r(x), { aloud: true }, false)), ["Talk to Kural", "Talk to Kural", ""]);
  assert.deepEqual(["Speed", "Microphone"].map((x) => first(r(x), { aloud: false }, true)), ["Answer aloud", ""]); assert.equal(first(r("Speed"), { aloud: true }, true), "");
});
