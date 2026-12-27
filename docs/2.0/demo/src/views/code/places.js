// Which lines of a file are Kural's, place by place, for the colours and the small buttons in the editor. S.pending[path] = {before, after}, see core/changes.js:
// after = the text as Kural left it. Everything he typed since then is after -> now, and those lines are his: no colour, no undo. Owner: code-edit
import { S, files } from "../../core/store.js";
import { diff, takeBack } from "../../core/diff.js";
const rows = (t) => t.split(/\r?\n/), eol = (t) => (t.includes("\r\n") ? "\r\n" : "\n"), lf = (t) => t.replace(/\r/g, "");

/** The changed places from a to b: [{a, b, dels, adds}], line numbers from 0. Lines that only look moved are joined to the place before. */
export function parts(a, b) {
  const out = [], now = rows(b); let h = null, ia = 0, ib = 0;
  for (const l of diff(lf(a), lf(b))) { if (l.t === " ") { h = null; ia++; ib++; continue; } if (!h) out.push((h = { a: ia, b: ib, dels: [], adds: [] })); if (l.t === "-") { h.dels.push(l.s); ia++; } else { h.adds.push(l.s); ib++; } }
  for (let i = out.length - 1; i > 0; i--) { const p = out[i - 1], q = out[i], from = p.b + p.adds.length, k = q.b - from; if (q.dels.length || !p.adds.length || k > 3 || k > q.adds.length) continue; const mid = now.slice(from, q.b), all = [...mid, ...q.adds]; if (mid.join("\n") === all.slice(-k).join("\n")) { p.adds.push(...all.slice(0, -k)); out.splice(i, 1); } }
  return out;
}
/** Kural's places as they stand in the text now: [{h, a, dels, adds: [line numbers now, from 1], words, top, line}]. A line that he changed since is his and not in adds. */
export function places(path) {
  const p = S.pending[path], now = files.value[path]?.text; if (!p || now === undefined) return []; const after = p.after ?? now, at = []; let i = 0, j = 0;
  for (const l of diff(lf(after), lf(now))) { if (l.t === " ") at[i++] = j++; else if (l.t === "-") at[i++] = -1; else j++; } at[i] = j;
  const next = (n) => { while (n < i && at[n] < 0) n++; return at[n] ?? j; };
  return parts(p.before, after).map((h) => { const rowsNow = h.adds.map((_, k) => at[h.b + k]), adds = rowsNow.filter((x) => x >= 0).map((x) => x + 1), top = adds.length ? adds[0] - 1 : next(h.b); return { h, a: h.a, dels: h.dels, adds, words: h.adds.filter((_, k) => rowsNow[k] >= 0), top, line: adds[0] || Math.max(1, top), whole: adds.length === h.adds.length, lost: !!h.adds.length && !adds.length }; }).filter((x) => !x.lost);
}
const put = (t, h, from, take) => { const l = rows(t); l.splice(from, take, ...h); return l.join(eol(t)); };
/** One place: keep it, or take back only what Kural did there. */
export function keepPlace(path, x) { const p = S.pending[path]; p.before = put(p.before, x.h.adds, x.h.a, x.h.dels.length); if (p.before === (p.after ?? files.value[path].text)) delete S.pending[path]; }
export function undoPlace(path, x) {
  const p = S.pending[path], f = files.value[path], after = p.after ?? f.text, back = put(after, x.h.dels, x.h.b, x.h.adds.length), k = f.kural; f.text = takeBack(after, f.text, back).text; p.after = back; if (k?.after === after) k.after = back;
  if (p.before === back) delete S.pending[path]; if (k && k.before === k.after) delete f.kural;
}
/** Words that are really different in a changed line: [letters the same at the start, at the end], or null when the lines have little in common */
export function pair(x, y) { let a = 0; while (a < x.length && a < y.length && x[a] === y[a]) a++; let z = 0; while (z < Math.min(x.length, y.length) - a && x[x.length - 1 - z] === y[y.length - 1 - z]) z++; while (a > 0 && /\w/.test(x[a - 1] || "") && /\w/.test(x[a] || y[a] || "")) a--; while (z > 0 && /\w/.test(x[x.length - z] || "") && /\w/.test(x[x.length - z - 1] || y[y.length - z - 1] || "")) z--; const same = x.slice(0, a).trim().length + x.slice(x.length - z).trim().length; return same && same >= Math.min(x.trim().length, y.trim().length) * 0.35 ? [a, z] : null; }
