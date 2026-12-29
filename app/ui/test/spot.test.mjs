// The search box: what fits how well, and that every row of Settings it names is on its page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { SETTINGS, first, score, fileScore, fits, lineOf, places, inPlaces, isQuestion, marks, settingsIn, asTold } from "../src/core/spot.js";

const row = (q) => SETTINGS.map((r) => [score(q, r.row, `${r.group} ${r.words}`), r.row]).filter(([p]) => p).sort((a, b) => b[0] - a[0]).map(([, t]) => t);

test("a setting is found by its name and by other words for it", () => {
  assert.equal(row("text size")[0], "Text size");
  for (const [q, want] of [["font", "App font"], ["dark", "Theme"], ["voice speed", "Speed"], ["autocomplete", "Tab completion"], ["speed of the voice", "Speed"], ["make it dark", "Theme"], ["sound when finished", "Notifications"]]) assert.ok(row(q).includes(want), `${q}: ${row(q)}`);
  assert.deepEqual(row("zzzz"), []);
});

test("an exact file name comes first, a typed line goes along", () => {
  const q = "preflow.py";
  assert.ok(fileScore(q, "a/preflow.py") > fileScore(q, "a/preflow.py.bak"));
  assert.ok(fileScore(q, "a/preflow.py") > score(q, "preflow.py notes chat") - 1);
  assert.ok(fileScore("preflow", "a/preflow.py") > fileScore("preflow", "a/test_preflow_of_all.py"));
  assert.deepEqual(lineOf("preflow.py:12"), { q: "preflow.py", line: 12 });
  assert.deepEqual(lineOf("arc current"), { q: "arc current", line: 0 });
  assert.deepEqual(lineOf("preflow.py L12"), { q: "preflow.py", line: 12 }); for (const s of ["preflow.py L12-L14", "preflow.py L12-14", "preflow.py:12-14"]) assert.deepEqual(lineOf(s), { q: "preflow.py", line: 12, to: 14 }); assert.deepEqual(lineOf("preflow.py:12:3"), { q: "preflow.py", line: 12 }); assert.deepEqual(lineOf("model L"), { q: "model L", line: 0 });
});

test("a short form of a file's name stands before the question to Kural, letters scattered over its path don't", () => {
  const file = (q, path) => fits({ kind: "File", points: fileScore(q, path) });
  for (const [q, path] of [["serverjs", "a/server.js"], ["srv", "src/server.js"], ["setjs", "a/settings.js"], ["test pre", "tests/test_preflow.py"], ["api readme", "cell-api/README.md"], ["readme api", "cell-api/README.md"]]) assert.ok(file(q, path), q);
  assert.ok(!file("srv", "src/very/a.js")); assert.ok(!fits({ kind: "Chat", points: 50 })); assert.ok(fits({ kind: "Text", code: true }));
  assert.ok(fits({ kind: "Command", points: score("rename", "Manage project...", "rename access trust") - 1 }), "a command found by another word comes before Ask");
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
  const src = (p) => fs.readFileSync(new URL(`../src/views/settings/${p === "AI" ? "Ai" : p}.vue`, import.meta.url), "utf8") + (p === "AI" ? fs.readFileSync(new URL("../src/core/ais.js", import.meta.url), "utf8") : p === "KuralRules" ? fs.readFileSync(new URL("../src/views/Rules.vue", import.meta.url), "utf8") : "");
  for (const r of SETTINGS) assert.ok(src(r.page).includes(r.row), `${r.page}: ${r.row}`);
  const about = createRequire(import.meta.url)("../../host/quick/about.js")();
  for (const l of about.split("\n").filter((l) => /^Settings > .+: /.test(l))) for (const t of l.split(": ")[1].replace(/\.$/, "").split(", ")) assert.ok(SETTINGS.some((r) => r.row === t), t);
});

test("a row that is not on the page yet leads to what has to be turned on first", () => {
  const r = (row) => SETTINGS.find((x) => x.page === "Voice" && x.row === row);
  assert.deepEqual(["Speed", "Microphone", "Voice mode"].map((x) => [first(r(x), false), first(r(x), true)]), [["Voice mode", ""], ["Voice mode", ""], ["", ""]]);
});

test("the mouse reaches the search box: no style of the whole page takes it away from one of the box's own classes", () => {
  const src = new URL("../src/", import.meta.url), box = fs.readFileSync(new URL("core/QuickBox.vue", src), "utf8"), own = [...box.matchAll(/class="([^"{]+)"|:class="\{ ?(\w+):/g)].flatMap((m) => (m[1] || m[2]).split(" "));
  assert.ok(own.includes("qv") && own.includes("dim"));
  for (const f of fs.readdirSync(src, { recursive: true }).filter((f) => /\.(vue|css)$/.test(f))) { const s = fs.readFileSync(new URL(f.replaceAll("\\", "/"), src), "utf8"), css = f.endsWith(".css") ? s : [...s.matchAll(/<style>([^]*?)<\/style>/g)].map((m) => m[1]).join("\n");
    for (const [, sel] of css.matchAll(/([^{}]+)\{[^{}]*pointer-events:none[^{}]*\}/g)) for (const one of sel.split(",")) { const m = /^\s*\.([\w-]+)\s*$/.exec(one); assert.ok(!m || !own.includes(m[1]), `${f}: .${m?.[1]}`); } }
});

test("lines are written L12-L14 everywhere, also what voice says as words", () => {
  assert.equal(places(12), "L12"); assert.equal(places(12, 12), "L12"); assert.equal(places(12, 14), "L12-L14");
  assert.equal(inPlaces("preflow.py, line 12 to 14"), "preflow.py L12-L14"); assert.equal(inPlaces("preflow.py, line 12"), "preflow.py L12"); assert.equal(inPlaces("Line 12."), "L12."); assert.equal(inPlaces("2 lines changed, 3 headlines 4"), "2 lines changed, 3 headlines 4"); assert.equal(inPlaces(undefined), "");
});
test("the search box opens at once with thousands of chats, and says each of them once", async () => {
  const { page } = await import("./page.mjs"), { QuickBox, S, nextTick, draw } = await page("core/QuickBox.vue"), n = 3000;
  S.projects = [{ id: "p", name: "P", repos: [], folders: [] }]; S.projectId = "p"; S.chats = Object.fromEntries(Array.from({ length: n }, (_, i) => ["c" + i, { id: "c" + i, project: "p", title: `Seam ${i}`, status: "idle", at: i + 1 }])); S.open = {};
  const d = draw(QuickBox, {}), t = performance.now(); S.quick = { chats: true }; await nextTick(); await nextTick(); assert.ok(performance.now() - t < 1500, `${Math.round(performance.now() - t)} ms`); const l = d.el.textContent.match(/Seam \d+/g); assert.equal(l[0], "Seam 2999"); assert.equal(l.length, 40); assert.equal(new Set(l).size, 40); S.quick = null; await nextTick(); d.end();
});

test("Continue in a chat takes all questions of the box along", () => {
  assert.equal(asTold([{ q: "a?", a: "one\ntwo" }], "Kural"), "I asked about Kural: a?\nThe quick answer was:\n\n> one\n> two\n\n");
  assert.match(asTold([{ q: "a?", a: "1" }, { q: "b?", a: "2" }], "the project"), /the project: a\?[\s\S]*> 1\n\nThen I asked: b\?[\s\S]*> 2/);
});
