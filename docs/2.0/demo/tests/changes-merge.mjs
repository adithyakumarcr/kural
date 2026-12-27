// node tests/changes-merge.mjs   undo never takes away what he typed
import { takeBack, diff, within, count } from "../src/core/diff.js"; import { WELD_CELL as W, STORY as Y } from "../src/data/files.js";
let n = 0, f = 0; const eq = (t, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { f++; console.log("FAIL", t, "\n  is   ", JSON.stringify(a), "\n  want ", JSON.stringify(b)); } }, L = (...l) => l.join("\n") + "\n";
const A = L("a", "b", "c", "d", "e"), K = L("a", "b1", "c", "x", "y", "d", "e");   // Kural: b -> b1, added x y
eq("nothing typed", takeBack(K, K, A), { text: A, clash: [] });
eq("a line at the end", takeBack(K, K + "mine\n", A).text, A + "mine\n");
eq("a line at the start", takeBack(K, "mine\n" + K, A).text, "mine\n" + A);
eq("a line in his block", takeBack(K, L("a", "b1", "c", "x", "mine", "y", "d", "e"), A).text, L("a", "b", "c", "mine", "d", "e"));
eq("a line right after his line", takeBack(K, L("a", "b1", "mine", "c", "x", "y", "d", "e"), A).text, L("a", "b", "mine", "c", "d", "e"));
let r = takeBack(K, L("a", "b2", "c", "x", "y", "d", "e"), A); eq("same line, rest", r, { text: L("a", "b2", "c", "d", "e"), clash: [{ line: 2, lines: 1 }] });
eq("same line, all", takeBack(K, L("a", "b2", "c", "x", "y", "d", "e"), A, true).text, A);
r = takeBack(K, L("new", "a", "b1", "c", "x", "y2", "d", "e"), A); eq("an added line changed", r, { text: L("new", "a", "b", "c", "y2", "d", "e"), clash: [{ line: 6, lines: 1 }] });
eq("an added line changed, all", takeBack(K, L("new", "a", "b1", "c", "x", "y2", "d", "e"), A, true).text, L("new", "a", "b", "c", "d", "e"));
eq("he deleted an added line", takeBack(K, L("a", "b1", "c", "y", "d", "e"), A), { text: A, clash: [] });
eq("he took it back himself", takeBack(K, A, A), { text: A, clash: [] });
eq("he changed another line", takeBack(K, L("a", "b1", "c", "x", "y", "d", "E"), A), { text: L("a", "b", "c", "d", "E"), clash: [] });
eq("no line end", takeBack("a\nb1", "a\nb1\nmine", "a\nb").text, "a\nb\nmine");
eq("no line end, new", takeBack("a", "a", "").text, "");
// two of three changed lines are Kural's
const B = L("1", "2", "3"), C = L("1k", "2k", "3k"); eq("a block of pairs", takeBack(C, L("1k", "mine", "3k"), B), { text: L("1", "mine", "3"), clash: [{ line: 2, lines: 1 }] });
// the real story
for (const p of Object.keys(Y)) if (W[p]) { eq(p, takeBack(Y[p], Y[p], W[p]).text, W[p]); eq(p + " + mine", takeBack(Y[p], Y[p] + "# mine\n", W[p]).text, W[p] + "# mine\n"); eq(p + " + top", takeBack(Y[p], "# top\n" + Y[p], W[p]).text, "# top\n" + W[p]); }
const P = "weld-module/weld/preflow.py"; r = takeBack(Y[P], Y[P].replace("MAX_PREFLOW_MS = 5000", "MAX_PREFLOW_MS = 3000"), W[P]); eq("the maximum", [r.clash, r.text.includes("3000"), r.text.includes("elapsed"), r.text.includes("return Phase.IGNITION\n")], [[{ line: 8, lines: 1 }], true, false, true]);
eq("the maximum, all", takeBack(Y[P], Y[P].replace("MAX_PREFLOW_MS = 5000", "MAX_PREFLOW_MS = 3000"), W[P], true).text, W[P]);
// random: lines only he touched are never lost, lines only Kural touched are always gone
let seed = 7; const rnd = (k) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % k;
for (let t = 0; t < 4000; t++) {
  const base = Array.from({ length: 3 + rnd(8) }, (_, i) => "l" + i), k = [], added = []; for (const l of base) { const x = rnd(6); if (x === 0) { k.push("K" + added.length); added.push("K" + added.length); } else if (x === 1) { k.push(l, "K" + added.length); added.push("K" + added.length); } else if (x > 2 || l === "l0") k.push(l); }
  const now = [], own = []; for (const l of k) { now.push(l); if (rnd(4) === 0) { own.push("m" + own.length); now.push(own.at(-1)); } }
  const res = takeBack(L(...k), L(...now), L(...base)), out = res.text.split("\n"); n++; if (own.some((x) => !out.includes(x)) || added.some((x) => out.includes(x)) || base.some((x) => !out.includes(x)) || res.clash.length) { f++; if (f < 5) console.log("FAIL random", base, k, now, out, res.clash); }
}
eq("within", within("  current: { min: 40 }", "  current: { min: 50 }"), [[18, 20], [18, 20]]); eq("within, not alike", within("abc def", "xyz 123"), null);
console.log(`${n} checks, ${f} failed`); process.exit(f ? 1 : 0);
