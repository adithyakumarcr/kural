// Which records of a file still count? When the file jumps to a text of Git's (checkout, switch, restore, stash) or to one made from it, what the
// chats did before is closed for this path: it explains nothing, claims nothing, blocks nothing and marks nothing. When a text comes back that a record
// left (he switches back), what was alive then is alive again (sixth test, 6C1 to 6C6).
//   closed(l, now, gits, headOf) -> Set of the events of l that don't count
//     l     everything the books saw of the file in its order: {n, b, a, r?: a record, re?: a Redo}
//     gits  the texts that commits have at this path. at(x): the one of the commit he was on when x was written, or now (no x); null: Git has none there
const { ops, words } = require("./merge");
const real = (x) => x.trim().length > 5, count = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return m; }, key = (s) => (s ? s.h || s.sig || "-" : "");

module.exports = ({ same, plain, textOf, added }) => {
  const far = new Map(); /** How many lines are different. */
  const dist = (a, b) => { const k = `${key(a)} ${key(b)}`; let n = far.get(k); if (n === undefined) { n = ops(textOf(a), textOf(b)).reduce((q, o) => q + o.e - o.s + o.l.length, 0); far.set(k, n); if (far.size > 5000) far.delete(far.keys().next().value); } return n; };
  const said = (l) => new Set(l.flatMap(words).filter((w) => /[A-Za-z0-9_\u0080-\uffff]/.test(w)));
  /** Is something of this change in the text s? g: the text of Git's that s was made from, when it isn't that itself: then a line he only reworded counts too. */
  function stands(x, s, g, cur) {
    if (!x.a) return !s; if (!s) return false; if (![x.a, s].every(plain) || (x.b && !plain(x.b))) return same(x.a, s); const S = textOf(s), N = count(S), B = count(textOf(x.b)), pick = (l) => (l.some(real) ? l.filter(real) : l.filter((y) => y.trim())), plus = pick(added(x.b, x.a));
    if (!plus.length) return pick(added(x.a, x.b)).some((y) => (N.get(y) || 0) < (B.get(y) || 0)); if (plus.some((y) => (N.get(y) || 0) > (B.get(y) || 0))) return true; if (!g) return false;
    const old = said([...textOf(x.b), ...textOf(g)]), my = new Set([...said(plus)].filter((w) => !old.has(w))), G = new Set(textOf(g)), new_ = (y) => y.trim() && !G.has(y); if (S.some((y) => new_(y) && words(y).some((w) => my.has(w)))) return true;
    // or where its line stood there is another one that begins like it: "echo done" is "echo later" now
    const C = textOf(cur), P = new Set(plus), first = (y) => words(y).find((w) => /\w/.test(w)); return ops(C, S).some((o) => o.s < o.e && o.l.length && C.slice(o.s, o.e).some((p) => P.has(p) && o.l.some((y) => new_(y) && first(y) === first(p))));
  }
  function closed(l, now, gits, at) {
    const out = new Set(); if (!l.length) return out; let cur = l[0].b, live = new Set(); const seen = new Map([[key(cur), live]]);
    const jump = (s, git) => {
      const was = seen.get(key(s)); if (was) { live = new Set(was); return; } let g = git !== undefined && same(s, git) ? git : gits.find((q) => same(s, q)), near = null; const drop = (f) => { live = new Set([...live].filter((x) => stands(x, s, f, cur))); };
      if (g !== undefined || !s || !plain(s)) { if (g !== undefined) drop(null); return; } if (!cur || !plain(cur)) { if (!cur) drop(null); return; }
      const have = new Set(textOf(s)), T = textOf(cur).filter((y) => y.trim()); if (T.length > 2 && !T.some((y) => have.has(y))) { drop(null); return; }      // another text altogether
      let n = dist(cur, s); for (const q of gits) if (q && plain(q) && textOf(q).some((y) => y.trim() && have.has(y)) && dist(q, s) < n) { n = dist(q, s); near = q; } if (near) drop(near);      // Git's text with something of his in it: he threw the rest away first
    };
    for (const x of l) { if (!same(cur, x.b)) jump(x.b, at(x)); live = new Set(live).add(x); if (x.re) for (const y of l) if (y.r && x.re.includes(y.r.r)) live.add(y); cur = x.a; if (!(x.r ? x.r.of || x.r.pl : !x.re) || !seen.has(key(cur))) seen.set(key(cur), live); }
    if (now && !same(cur, now)) jump(now, at()); for (const x of l) if (!live.has(x)) out.add(x); return out;
  }
  return { closed, stands };
};
