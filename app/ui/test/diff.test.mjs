// The page's diff and the host's are the same way of comparing, or the numbers beside a file don't agree with the lines below it.
import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module"; import { lines, ops } from "../src/views/changes/diff.js";
const M = createRequire(import.meta.url)("../../host/changes/merge.js");
test("random texts: the page and the host find the same differences, and they make b out of a", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, text = (n) => Array.from({ length: n }, () => "abcde"[rnd(5)] + (rnd(9) ? "\n" : "\r\n")).join("") + (rnd(3) ? "" : "end");
  for (let i = 0; i < 600; i++) { const a = text(rnd(40)), b = rnd(2) ? text(rnd(40)) : a.replace(/a\n/g, () => (rnd(2) ? "x\n" : "a\n")), A = lines(a), o = ops(A, lines(b)); assert.deepEqual(A, M.lines(a)); assert.deepEqual(o, M.ops(M.lines(a), M.lines(b))); const out = []; let p = 0; for (const x of o) { out.push(...A.slice(p, x.s), ...x.l); p = x.e; } assert.equal([...out, ...A.slice(p)].join(""), b); }
});

test("5A9: CSS has colours in Changes as in the editor, and not a letter gets lost", async () => {
  const { paint } = await import("../src/views/changes/paint.js"), of = (l) => { const p = paint(l, "a.css"); assert.equal(p.map((x) => x[1]).join(""), l); return Object.fromEntries(p.filter((x) => x[0]).map(([c, t]) => [t, c])); };
  assert.deepEqual(of(".card, a:hover {"), { ".card": "ty", "a:hover": "ty" }); assert.deepEqual(of("  margin: 0 12px auto; /* x */"), { margin: "fn", 0: "nm", "12px": "nm", auto: "sr", "/* x */": "cm" }); assert.deepEqual(of("  color: var(--red);"), { color: "fn", var: "kw", "--red": "ty" });
  assert.deepEqual(of("#head{color:#fff;top:0}"), { "#head": "ty", color: "fn", "#fff": "nm", top: "fn", 0: "nm" }); assert.deepEqual(of("@media (max-width: 40em) {"), { "@media": "kw", "max-width": "fn", "40em": "nm" }); assert.equal(of("  --gap: 4px;")["--gap"], "ty");
});
