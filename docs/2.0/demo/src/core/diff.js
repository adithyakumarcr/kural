// A small line diff (LCS). diff(a, b) -> [{t:" "|"+"|"-", a:oldLine, b:newLine, s:text}]
export function diff(a = "", b = "") {
  const x = a === "" ? [] : a.replace(/\n$/, "").split("\n"), y = b === "" ? [] : b.replace(/\n$/, "").split("\n");
  let s = 0, e = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const p = x.slice(s, x.length - e), q = y.slice(s, y.length - e), out = [];
  for (let i = 0; i < s; i++) out.push({ t: " ", a: i + 1, b: i + 1, s: x[i] });
  if (p.length * q.length > 4e6) { p.forEach((l, i) => out.push({ t: "-", a: s + i + 1, s: l })); q.forEach((l, i) => out.push({ t: "+", b: s + i + 1, s: l })); }
  else {
    const m = Array.from({ length: p.length + 1 }, () => new Uint32Array(q.length + 1));
    for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) m[i][j] = p[i] === q[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    let i = 0, j = 0;
    while (i < p.length || j < q.length) {
      if (i < p.length && j < q.length && p[i] === q[j]) { out.push({ t: " ", a: s + i + 1, b: s + j + 1, s: p[i] }); i++; j++; }
      else if (i < p.length && (j >= q.length || m[i + 1][j] >= m[i][j + 1])) { out.push({ t: "-", a: s + i + 1, s: p[i] }); i++; }
      else { out.push({ t: "+", b: s + j + 1, s: q[j] }); j++; }
    }
  }
  for (let i = 0; i < e; i++) out.push({ t: " ", a: x.length - e + i + 1, b: y.length - e + i + 1, s: x[x.length - e + i] });
  return out;
}
export const count = (a, b) => { let add = 0, rem = 0; for (const l of diff(a, b)) l.t === "+" ? add++ : l.t === "-" && rem++; return { add, rem }; };
// only the changed parts with `n` lines around them; a gap is {t:"…"}
export function hunks(a, b, n = 3) {
  const d = diff(a, b), keep = d.map((l, i) => d.slice(Math.max(0, i - n), i + n + 1).some((o) => o.t !== " ")), out = [];
  d.forEach((l, i) => { if (keep[i]) { if (i && !keep[i - 1] && out.length) out.push({ t: "…", s: "" }); out.push(l); } });
  return out;
}
// ---------- merging, so that Kural never throws away what the user typed
const linesOf = (t) => (t === "" ? [] : t.replace(/\n$/, "").split("\n")), textOf = (l) => (l.length ? l.join("\n") + "\n" : "");
function ops(a, b) { const out = []; let i = 0, o = null; for (const l of diff(a, b)) { if (l.t === " ") { i++; o = null; continue; } if (!o) out.push((o = { at: i, del: 0, add: [] })); if (l.t === "-") { o.del++; i++; } else o.add.push(l.s); } return out; }
const apply = (base, list) => { const x = linesOf(base), out = []; let pos = 0; for (const o of list) { out.push(...x.slice(pos, Math.max(pos, o.at)), ...o.add); pos = Math.max(pos, o.at + o.del); } return textOf([...out, ...x.slice(pos)]); };
// base -> mine (the user) and base -> his (Kural), both in one text. Where both changed the same line, Kural's line wins and the user's added lines stay.
export function merge(base, mine, his) {
  if (mine === base || mine === his) return his; const k = ops(base, his), m = [], twin = (o) => k.some((q) => q.at === o.at && q.del === o.del && q.add.join("\n") === o.add.join("\n"));   // twin: both did the same
 
  for (const o of ops(base, mine)) { if (twin(o)) continue; const hit = k.find((q) => (o.del ? o.at < q.at + q.del && o.at + o.del > q.at : o.at > q.at && o.at < q.at + q.del)); if (!hit) m.push(o); else if (o.add.length && (!o.del || o.add.length > o.del)) m.push({ at: hit.at, del: 0, add: o.del ? o.add.slice(o.del) : o.add }); }
  return apply(base, [...m.map((o) => [o, 0]), ...k.map((o) => [o, 1])].sort((a, b) => a[0].at - b[0].at || a[1] - b[1]).map((x) => x[0]));
}
// good lines come back, but added lines (of a changed place only the comments) stay
export const mend = (good, mine) => apply(good, ops(good, mine).map((o) => (o.del ? { at: o.at, del: 0, add: o.add.filter((l) => /^\s*(#|\/\/|<!--)/.test(l)) } : o)));
// ---------- taking back what Kural did, also when he typed on in the same file
// base = the text right after Kural, mine = the text now, his = the text without Kural's lines. Both ways lead away from base:
// lines only one side touched follow that side. Where both changed the same line there is a clash: {line, lines} in the text now.
// force = false: his line stays, true: Kural's line goes there too.
export function takeBack(base, mine, his, force = false) {
  if (mine === base) return { text: his, clash: [] };
  const b = linesOf(base), M = ops(base, mine), K = ops(base, his).flatMap((o) => (o.del > 1 && o.del === o.add.length ? o.add.map((s, i) => ({ at: o.at + i, del: 1, add: [s], pair: true })) : [{ ...o, pair: o.del === 1 && o.add.length === 1 }]));
  // a changed block of the same length is changed line by line
  const m = M.flatMap((o) => (o.del > 1 && o.del === o.add.length ? o.add.map((s, i) => ({ at: o.at + i, del: 1, add: [s] })).filter((x) => b[x.at] !== x.add[0]) : [o]));
  const hit = (o) => o.del && o.add.length ? K.filter((k) => k.del && o.at < k.at + k.del && k.at < o.at + o.del && !(k.at === o.at && k.del === o.del && k.add.join("\n") === o.add.join("\n"))) : [], same = (o) => K.some((k) => k.at === o.at && k.del === o.del && k.add.join("\n") === o.add.join("\n"));
  const bad = new Map(m.map((o) => [o, hit(o)]).filter((x) => x[1].length)), clash = []; let shift = 0; for (const o of m) { if (bad.has(o)) clash.push({ line: o.at + shift + 1, lines: o.add.length }); shift += o.add.length - o.del; }
  const skip = new Set(); if (!force) for (const l of bad.values()) for (const k of l) if (k.pair) skip.add(k);
  const gone = new Set(), put = Array.from({ length: b.length + 1 }, () => [[], []]);
  for (const o of m) { if (same(o) || (force && bad.has(o))) continue; for (let i = 0; i < o.del; i++) gone.add(o.at + i); put[o.at][o.del ? 1 : 0].push(...o.add); }
  for (const k of K) { for (let i = 0; i < k.del; i++) gone.add(k.at + i); if (!skip.has(k)) put[k.at][1].unshift(...k.add); }
  const out = []; for (let i = 0; i <= b.length; i++) { out.push(...put[i][0], ...put[i][1]); if (i < b.length && !gone.has(i)) out.push(b[i]); }
  let text = textOf(out); if (text && !/\n$/.test(mine) && !/\n$/.test(his)) text = text.slice(0, -1); return { text, clash };
}
// the part of a changed line that is really different: [from, to] in a and in b, or null when the lines have little in common
export function within(a, b) {
  let s = 0, e = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const w = /[\w$]/; while (s > 0 && w.test(a[s - 1]) && (w.test(a[s] || "") || w.test(b[s] || ""))) s--; while (e > 0 && w.test(a[a.length - e]) && (w.test(a[a.length - e - 1] || "") || w.test(b[b.length - e - 1] || ""))) e--;
  return a.trim() && (s + e) * 2 >= Math.min(a.trim().length, b.trim().length) ? [[s, a.length - e], [s, b.length - e]] : null;
}
// does the change base -> his touch lines that are not in mine? Then it can't stand there alone
export function leans(base, mine, his) { const M = ops(base, mine).filter((o) => o.del); return ops(base, his).some((k) => M.some((m) => (k.del ? k.at < m.at + m.del && m.at < k.at + k.del : m.at < k.at && k.at < m.at + m.del))); }
