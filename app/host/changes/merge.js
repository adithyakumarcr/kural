// Lines: how two texts differ, and a three-way merge that says where it can't. Texts are "latin1" strings, one character per
// byte, so any encoding survives. A line keeps its end: "a\r\n" and "a\n" are two different lines, "a" at the end of a file too.
//
// Git merges first (store.js, three). It calls lines that only TOUCH a conflict: his new line right under Kural's block could
// then never be undone without a question. This merge is exact there: only the same line, changed by both, is a clash.
const lines = (t) => t.match(/[^\n]*\n|[^\n]+/g) || [];
const MOST = 3000;                       // more differences than this: the middle counts as one change (it asks more, it never loses)

/** How often each line is there. */
const tally = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return m; };

/** Remembers the last `max` answers, those that were asked for again longest. room: how much of lines they may hold together (each one counts 40 more than its letters). */
function kept(max, room = 0) {
  const m = new Map(), size = (l) => l.reduce((n, x) => n + x.length + 40, 0); let sum = 0; const out = () => { const [k, v] = m.entries().next().value; m.delete(k); if (room) sum -= size(v); };
  return (key, make) => { let v = m.get(key); if (v === undefined) { v = make(); if (room) sum += size(v); } else m.delete(key); m.set(key, v); while (m.size > max || (sum > room && m.size > 1)) out(); return v; };
}
/** What turns a into b: [{s, e, l}] = lines s to e of a are replaced by l. Sorted, never overlapping. For the same two lists (texts that somebody keeps) it is found once:
 *  one look at a file asks for it a dozen times. */
const found = new WeakMap(); function ops(a, b) {
  let m = found.get(a); if (!m) found.set(a, (m = new WeakMap())); let r = m.get(b); if (!r) m.set(b, (r = ops1(a, b))); return [...r];
}
function ops1(a, b) {
  let s = 0, x = a.length, y = b.length; while (s < x && s < y && a[s] === b[s]) s++; while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
  if (s === x && s === y) return []; if (s === x || s === y) return [{ s, e: x, l: b.slice(s, y) }];
  // a line that only one side has is in no pair: left out first, the shortest way stays as short, and a file rewritten from top to bottom takes no time
  const ids = new Map(), both = new Uint8Array(x - s + 1); for (let i = s; i < x; i++) if (!ids.has(a[i])) ids.set(a[i], ids.size);
  const A = [], B = [], ia = [], jb = []; for (let j = s; j < y; j++) { const i = ids.get(b[j]); if (i !== undefined) { both[i] = 1; B.push(i); jb.push(j); } } for (let i = s; i < x; i++) { const n = ids.get(a[i]); if (both[n]) { A.push(n); ia.push(i); } }
  const n = A.length, m = B.length, off = MOST + 1, pairs = []; let V = new Int32Array(2 * off + 1), D = -1; const was = [];
  for (let d = 0; d <= Math.min(n + m, MOST) && D < 0; d++) {      // Myers: the shortest way from a to b
    was.push(V.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) { let i = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]) ? V[off + k + 1] : V[off + k - 1] + 1, j = i - k; while (i < n && j < m && A[i] === B[j]) { i++; j++; } V[off + k] = i; if (i >= n && j >= m) { D = d; break; } }
  }
  if (D < 0) return [{ s, e: x, l: b.slice(s, y) }];
  let i = n, j = m; for (let d = D; d >= 0; d--) { const v = was[d], at = (k) => v[k + d + 1], k = i - j, down = k === -d || (k !== d && at(k - 1) < at(k + 1)), pi = d ? at(down ? k + 1 : k - 1) : 0, pj = d ? pi - (down ? k + 1 : k - 1) : 0, i1 = d ? (down ? pi : pi + 1) : 0; while (i > i1) pairs.push([ia[--i], jb[--j]]); i = pi; j = pj; }
  const out = []; let p = s, q = s; for (const [i, j] of [...pairs.reverse(), [x, y]]) { if (i > p || j > q) out.push({ s: p, e: i, l: b.slice(q, j) }); p = i + 1; q = j + 1; }
  return out;
}
/** [added, removed] */
const count = (a, b) => ops(lines(a), lines(b)).reduce((n, o) => [n[0] + o.l.length, n[1] + o.e - o.s], [0, 0]);

// three lines replaced by three: line by line, so one line that somebody changed doesn't hold the others back
const fine = (l) => l.flatMap((o) => o.e - o.s > 1 && o.l.length === o.e - o.s ? o.l.map((x, i) => ({ s: o.s + i, e: o.s + i + 1, l: [x] })) : [o]);
/** [i, j]: so many characters at the start and at the end of these two texts are the same. Never between the two characters of a line end or of an emoji:
 * there is no such place in an editor, it would put half of the new one in the place of the whole old one. */
function ends(old, put) {
  let i = 0, j = 0; while (i < old.length && i < put.length && old[i] === put[i]) i++; while (j < old.length - i && j < put.length - i && old[old.length - 1 - j] === put[put.length - 1 - j]) j++;
  if (old[i - 1] === "\r" && old[i] === "\n") i--; if (/[\ud800-\udbff]/.test(old[i - 1])) i--; if (j && /[\udc00-\udfff]/.test(old[old.length - j])) j--; if (j && old[old.length - j] === "\n" && old[old.length - j - 1] === "\r") j--; return [i, j];
}
const put = (B, list, s, e) => { const out = []; let p = s; for (const o of list) { out.push(...B.slice(p, o.s), ...o.l); p = o.e; } return [...out, ...B.slice(p, e)]; };
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), cuts = (l) => l.every((o) => !o.l.length);
/**
 * A line in words, for a line that he and Kural both wrote in: "MAX = 7  # mine" can go back to "MAX = 5  # mine". A word is never cut, or a merge
 * would write one that nobody wrote (7.0 -> 5.0 and 7.0 -> 7.5 gave 5.5): a number with its sign, decimals (5.0 and 5,0), exponent and unit ("5.0 mm"), a version,
 * an address, a name with its dots and dashes, a text in quotes. In doubt it is one word: then it asks, and never invents.
 */
const UNIT = "(?:[kKmMcnuµμ]?[mgslLVAWJNKhB]|[kmMG]?(?:Hz|Pa|bar|Nm|Wh|Ah|VA|eV|Ohm)|[kKMGT]i?B|°[CF]?|%|‰|deg|rad|rpm|psi|min|sec|ms|us|ns|in|ft|px|em|rem|pt|Ω|[kM]Ω|bit|bytes?)(?:[/*^·][\\w²³]+|[²³\\d])*";
const RUN = "(?:[^\\s()\\[\\]{},;=<>&|\"'`]|(?<=\\p{L})'(?=\\p{L}))+", WORD = new RegExp(`"(?:\\\\.|[^"\\\\\\r\\n])*"|'(?:\\\\.|[^'\\\\\\r\\n])*'|\`(?:\\\\.|[^\`\\\\\\r\\n])*\`|[-+±]?\\.?\\d(?:${RUN}|(?<=\\d),(?=\\d))*(?:[^\\S\\r\\n]${UNIT}(?![\\p{L}\\p{N}_]))?|${RUN}|\\r?\\n|[^\\S\\n]+|[^]`, "gu");
// the texts are latin1, one character per byte: to find the letters of a word they are read as UTF-8, and cut at the same places
const words = (t) => { const u = Buffer.from(t, "latin1").toString("utf8"); return Buffer.from(u, "utf8").equals(Buffer.from(t, "latin1")) ? (u.match(WORD) || []).map((w) => Buffer.from(w, "utf8").toString("latin1")) : t.match(WORD) || []; };
/** Lines as one text. A last line without an end gets one when something follows it: two lines never become one. */
function join(l) { const nl = l.some((x) => x.endsWith("\r\n")) ? "\r\n" : "\n"; return l.map((x, i) => (i < l.length - 1 && x && !x.endsWith("\n") ? x + nl : x)).join(""); }
/** Are these lines in the text in this order? */
const inOrder = (l, t) => { let i = 0; for (const x of t) if (i < l.length && x === l[i]) i++; return i === l.length; };

/**
 * base -> ours and base -> theirs, both in one text. {text, clash: number of places where both changed the same line}.
 * how, for these places: "ours" (default) leaves our lines, and takes only away what theirs takes away and we didn't touch;
 * "theirs" takes theirs, but lines we added stay; "words" is "ours", after a try word by word where one line stands
 * against one line: in a block with more or fewer lines the words of two lines get mixed up, and one of his would be gone. hint: a text that knows the order when both added at the same place.
 */
function merge(base, ours, theirs, { how = "ours", hint = null, cut = lines } = {}) {
  const B = cut(base), O = fine(ops(B, cut(ours))), T = fine(ops(B, cut(theirs))), H = hint === null ? null : lines(hint), out = []; let p = 0, i = 0, j = 0, clash = 0;
  const hits = (o, s, e) => (s === e ? (o.s === o.e ? o.s === s : o.s < s && s < o.e) : o.s === o.e ? s < o.s && o.s < e : o.s < e && o.e > s);
  while (i < O.length || j < T.length) {
    const a = O[i], b = T[j], ourTurn = !b || (a && (a.s < b.s || (a.s === b.s && a.e <= b.e))), first = ourTurn ? a : b, o = [], t = []; let { s, e } = first; ourTurn ? (o.push(a), i++) : (t.push(b), j++);
    for (let more = true; more;) {
      more = false; const grow = (x) => { s = Math.min(s, x.s); e = Math.max(e, x.e); more = true; };
      if (i < O.length && (t.length && t.some((q) => hits(O[i], q.s, q.e)))) { o.push(O[i]); grow(O[i++]); } if (j < T.length && (o.length && o.some((q) => hits(T[j], q.s, q.e)))) { t.push(T[j]); grow(T[j++]); }
    }
    out.push(...B.slice(p, s)); p = e; const x = put(B, o, s, e), y = put(B, t, s, e);
    if (!t.length) out.push(...x); else if (!o.length || eq(x, y)) out.push(...y);
    else {
      if (how === "words" && cut === lines && e - s === 1 && x.length === 1 && y.length === 1) { const l = [B.slice(s, e), x, y].map(join), w = merge(...l, { how, cut: words }), had = new Set(l.flatMap(words)); if (!w.clash && words(w.text).every((q) => had.has(q) || !q.trim())) { out.push(...lines(w.text)); continue; } }
      const gone = (l, n) => l.some((q) => q.s <= n && n < q.e), rest = () => { const r = []; let n = s; for (const q of [...o, null]) { for (const to = q ? q.s : e; n < to; n++) if (!gone(t, n)) r.push(B[n]); if (q) { r.push(...q.l); n = q.e; } } return r; };
      if (cuts(o) && cuts(t)) out.push(...rest());       // both only took lines away
      else if (s === e) { const l = [[...x, ...y], [...y, ...x]], k = H && inOrder(l[0], H) !== inOrder(l[1], H) ? l.find((q) => inOrder(q, H)) : null; if (!k) clash++; out.push(...(k || l[1])); }   // both added here
      else { clash++; out.push(...(how === "theirs" ? [...y, ...o.filter((q) => q.s === q.e).flatMap((q) => q.l)] : cuts(t) ? rest() : x)); }
    }
  }
  const all = [...out, ...B.slice(p)]; return { text: cut === lines ? join(all) : all.join(""), clash };
}
module.exports = { kept, words, lines, tally, ops, fine, ends, count, merge, inOrder };
