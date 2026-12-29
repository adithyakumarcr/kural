// The last lines of a file that is being written, out of half a request.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { Written } = require("../written"), { makeHide } = require("../hide"), { make } = require("./help");
const cut = (s, n) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, "g")), feed = (tool, input, n) => { const w = new Written(tool), all = []; for (const p of cut(JSON.stringify(input), n)) { w.add(p); all.push(w.tail()); } return { w, all }; };

test("cut anywhere, also inside an escape: the same lines, and never half a letter", () => {
  const content = "a\t\"b\"\nC:\\new\\u\n\u00fc \u{1F600} end\n\nlast", want = content.replace(/\n$/, "");
  for (const n of [1, 2, 3, 5, 7, 400]) { const { w, all } = feed("Write", { file_path: "/p/x \"1\".txt", content }, n); assert.equal(w.file, "/p/x \"1\".txt"); assert.equal(w.tail(), want, `pieces of ${n}`); assert.equal(w.lines, 5); assert.ok(all.every((x) => want.startsWith(x.trimEnd())), `pieces of ${n}`); }
});
test("only the last eight lines, long ones are cut, and an edit shows what comes, not what goes", () => {
  const { w } = feed("Write", { file_path: "a", content: Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n") + "\n" }, 9); assert.equal(w.lines, 30); assert.deepEqual(w.tail().split("\n"), [23, 24, 25, 26, 27, 28, 29, 30].map((i) => `line ${i}`));
  assert.equal(feed("Write", { file_path: "a", content: "x".repeat(9000) }, 500).w.tail().length, 200);
  const e = feed("Edit", { file_path: "a", old_string: "old\nold", new_string: "new", replace_all: false }, 4); assert.equal(e.w.tail(), "new"); assert.equal(e.w.lines, 1); assert.equal(Written.of("Edit", { file_path: "a", old_string: "o", new_string: "n\nm" }).tail(), "n\nm"); assert.equal(Written.of("Write", {}).tail(), "");
});
test("the content before the name: it waits for the name, then it is all there", () => { const { w } = feed("Write", { content: "one\ntwo", file_path: "/p/a.txt" }, 3); assert.equal(w.file, "/p/a.txt"); assert.equal(w.tail(), "one\ntwo"); });
test("a value of a secret file is never seen, not even its beginning", async (t) => {
  const { w: place } = await make(t), token = "tok-" + "9aB".repeat(300), f = path.join(place.a, ".env"); fs.writeFileSync(f, `API_TOKEN=${token}\n`); const hide = makeHide(); hide.look([], [f]); assert.match(hide.text(token), /API_TOKEN from \.env/);
  const w = new Written("Write"); for (const p of cut(JSON.stringify({ file_path: "/p/a.py", content: `key = "${token}"\ndone` }), 37)) { w.add(p); assert.doesNotMatch(w.tail(hide), /tok-|9aB/); } assert.match(w.tail(hide), /^key = "API_TOKEN from \.env"\ndone$/);
});
test("a secret file that is being written: its name, never its lines", async (t) => {
  const { k, w, events } = await make(t); await k.do("set", { set: { mode: "auto" } }); await k.say(`slowwrite ${path.join(w.a, ".env")} 12 40;;say ok`).catch(() => {}); assert.ok(events.every((e) => !e[1]?.e?.set?.tail));
});
