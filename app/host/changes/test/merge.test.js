const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const { lines, ops, count, merge } = require("../merge");
const rnd = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), T = (...l) => l.map((x) => x + "\n").join("");
const patch = (a, l) => { const x = lines(a), out = []; let p = 0; for (const o of l) { out.push(...x.slice(p, o.s), ...o.l); p = o.e; } return [...out, ...x.slice(p)].join(""); };

test("ops turns one text into the other, also at random, with CRLF and without a last line end", () => {
  const r = rnd(7), some = () => Array.from({ length: Math.floor(r() * 14) }, () => "abc}"[Math.floor(r() * 4)] + (r() < 0.1 ? "\r\n" : "\n")).join("") + (r() < 0.3 ? "z" : "");
  for (let i = 0; i < 4000; i++) { const a = some(), b = some(); assert.equal(patch(a, ops(lines(a), lines(b))), b); }
  assert.deepEqual(count(T("a", "b", "c"), T("a", "x", "c", "d")), [2, 1]); assert.deepEqual(count("", T("a")), [1, 0]);
  const big = Array.from({ length: 60000 }, (_, i) => `line ${i}\n`), t0 = Date.now(); assert.deepEqual(count(big.join(""), big.map((l, i) => i % 500 ? l : "x" + l).join("")), [120, 120]); assert.ok(Date.now() - t0 < 1500);
});
test("lines that only touch are no clash; the same line is", () => {
  const base = T("a", "k1", "k2", "z"), undo = T("a", "z");
  assert.deepEqual(merge(base, T("a", "k1", "k2", "u", "z"), undo), { text: T("a", "u", "z"), clash: 0 }); assert.deepEqual(merge(base, T("a", "u", "k1", "k2", "z"), undo), { text: T("a", "u", "z"), clash: 0 });
  assert.deepEqual(merge(base, T("a", "k1", "u", "k2", "z"), undo), { text: T("a", "u", "z"), clash: 1 }, "his line in the middle stays, but it asks");
  assert.deepEqual(merge(base, T("a", "k1", "K2", "z"), undo), { text: T("a", "K2", "z"), clash: 1 }); assert.deepEqual(merge(base, T("a", "k1", "z"), undo), { text: undo, clash: 0 }, "he took one of them away himself");
  assert.deepEqual(merge(T("a", "B", "c"), T("a", "B", "C"), T("a", "b", "c")), { text: T("a", "b", "C"), clash: 0 }); assert.deepEqual(merge(T("a", "B", "c"), T("a", "B2", "c"), T("a", "b", "c")), { text: T("a", "B2", "c"), clash: 1 }); assert.equal(merge(T("a", "B", "c"), T("a", "B2", "c"), T("a", "b", "c"), { how: "theirs" }).text, T("a", "b", "c"));
});
test("both added at one place: the order comes from the hint, else it asks", () => {
  const b = T("a", "z"), o = T("a", "u", "z"), t = T("a", "k", "z"); assert.equal(merge(b, o, t).clash, 1); assert.deepEqual(merge(b, o, t, { hint: T("a", "u", "k", "z") }), { text: T("a", "u", "k", "z"), clash: 0 }); assert.deepEqual(merge(b, o, t, { hint: T("a", "k", "u", "z") }), { text: T("a", "k", "u", "z"), clash: 0 });
});
test("two lines never become one when the last line had no end", () => { assert.equal(merge("a\nb\nc\n", "a\nb\nc\nu\n", "a\nb").text, "a\nb\nu\n"); assert.equal(merge("a\r\nb\r\nc\r\n", "a\r\nb\r\nc\r\nu\r\n", "a\r\nb").text, "a\r\nb\r\nu\r\n"); });
test("where git merges without a conflict, this gives the same", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kural-m-")), r = rnd(3); let n = 0;
  for (let i = 0; i < 250; i++) {
    const b = Array.from({ length: 12 }, (_, k) => `l${k}`), edit = (tag) => { const x = [...b]; for (let k = 0; k < 2; k++) { const p = Math.floor(r() * x.length); r() < 0.4 ? x.splice(p, 0, tag + k) : r() < 0.5 ? x.splice(p, 1) : (x[p] = tag + k + "x"); } return x; }, o = edit("o"), t = edit("t");
    for (const [f, x] of [["b", b], ["o", o], ["t", t]]) fs.writeFileSync(path.join(d, f), T(...x)); const g = spawnSync("git", ["merge-file", "-p", "-q", "o", "b", "t"], { cwd: d }), m = merge(T(...b), T(...o), T(...t)); if (g.status === 0) { n++; assert.deepEqual(m, { text: g.stdout.toString(), clash: 0 }); }
  }
  assert.ok(n > 60, String(n));
});
test("a big file with every second line new: each line is its own change, not one block, and one rewritten from top to bottom is one", () => {
  const { ops } = require("../merge"), a = Array.from({ length: 8000 }, (_, i) => `line ${i}\n`), b = a.map((x, i) => (i % 2 ? `new ${i}\n` : x)), l = ops(a, b); assert.equal(l.length, 4000); assert.ok(l.every((o) => o.e - o.s === 1 && o.l.length === 1 && o.s % 2 === 1 && o.l[0] === `new ${o.s}\n`));
  assert.deepEqual(ops(a, a.map((x) => "other " + x)).map((o) => [o.s, o.e, o.l.length]), [[0, 8000, 8000]]);
});
