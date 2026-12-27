// Lines: how two texts differ. The same way as app/host/changes/merge.js, so the numbers beside a file and the lines below it always
// agree (ui/test/diff.test.mjs compares them). A line keeps its end: "a\r\n" and "a\n" are two different lines.
export const lines = (t) => t.match(/[^\n]*\n|[^\n]+/g) || [];
const MOST = 3000;                       // more differences than this: the middle counts as one change

/** What turns a into b: [{s, e, l}] = lines s to e of a are replaced by l (Myers: the shortest way). */
export function ops(a, b) {
  let s = 0, x = a.length, y = b.length; while (s < x && s < y && a[s] === b[s]) s++; while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
  if (s === x && s === y) return []; if (s === x || s === y) return [{ s, e: x, l: b.slice(s, y) }];
  const ids = new Map(), id = (l) => { let i = ids.get(l); if (i === undefined) ids.set(l, (i = ids.size)); return i; }, A = Int32Array.from(a.slice(s, x), id), B = Int32Array.from(b.slice(s, y), id), n = A.length, m = B.length, off = MOST + 1;
  let V = new Int32Array(2 * off + 1), D = -1; const was = [];
  for (let d = 0; d <= Math.min(n + m, MOST) && D < 0; d++) {
    was.push(V.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) { let i = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]) ? V[off + k + 1] : V[off + k - 1] + 1, j = i - k; while (i < n && j < m && A[i] === B[j]) { i++; j++; } V[off + k] = i; if (i >= n && j >= m) { D = d; break; } }
  }
  if (D < 0) return [{ s, e: x, l: b.slice(s, y) }];
  const out = []; let i = n, j = m;
  const step = (i0, j0, i1, j1) => { const o = out.at(-1); if (o && o.s === s + i1 && o.t === s + j1) { o.s = s + i0; o.t = s + j0; } else out.push({ s: s + i0, e: s + i1, t: s + j0, u: s + j1 }); };
  for (let d = D; d > 0; d--) { const v = was[d], at = (k) => v[k + d + 1], k = i - j, down = k === -d || (k !== d && at(k - 1) < at(k + 1)), pi = at(down ? k + 1 : k - 1), pj = pi - (down ? k + 1 : k - 1); step(pi, pj, down ? pi : pi + 1, down ? pj + 1 : pj); i = pi; j = pj; }
  return out.reverse().map((o) => ({ s: o.s, e: o.e, l: b.slice(o.t, o.u) }));
}
/** [{t: " " | "-" | "+", a: old line, b: new line, s: text}] */
export function diff(from, to) {
  const x = lines(from), y = lines(to), out = [], cut = (l) => l.replace(/\r?\n$/, ""); let i = 0, j = 0;
  const same = (n) => { while (i < n) { out.push({ t: " ", a: i + 1, b: j + 1, s: cut(x[i]) }); i++; j++; } };
  for (const o of ops(x, y)) { same(o.s); for (; i < o.e; i++) out.push({ t: "-", a: i + 1, s: cut(x[i]) }); for (const l of o.l) out.push({ t: "+", b: ++j, s: cut(l) }); } same(x.length); return out;
}
/** The part of a changed line that is really different: [from, to] in a and in b, or null when the lines have little in common. */
export function within(a, b) {
  let s = 0, e = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const w = /[\w$]/; while (s > 0 && w.test(a[s - 1]) && (w.test(a[s] || "") || w.test(b[s] || ""))) s--; while (e > 0 && w.test(a[a.length - e]) && (w.test(a[a.length - e - 1] || "") || w.test(b[b.length - e - 1] || ""))) e--;
  return a.trim() && (s + e) * 2 >= Math.min(a.trim().length, b.trim().length) ? [[s, a.length - e], [s, b.length - e]] : null;
}
