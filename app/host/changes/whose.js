// The last two checks, before Kural writes a file and before a commit. They ask the texts and the records again, not what was worked out on the way
// there: what can't be proven is asked about, and never gone or committed by itself (fifth test, 5C).
//   written(abs)             the lines a chat really wrote in this file: not the ones a tool only moved here out of another file, nor the ones an undo brought back
//   loses(l)                 which files of a step [{p, abs, dir, sub, from, to}] would take a line from the disk that no chat wrote and Git hasn't got
//   twice(f, recs)           would this put a block of lines there that stands there already?
//   fits(shown, from, to)    is this commit of a file what the review shows?
const G = require("./git"), { ops, words, tally, kept } = require("./merge");
const end = (x) => (x.endsWith("\n") ? x : x + "\n"), real = (x) => x.trim().length > 5;

module.exports = (store, L) => {
  const plain = (s) => s && !s.x && !s.b && !s.l, ended = new WeakMap(), steps = kept(5000);
  /** The lines of a text, the last one with an end too. L keeps them. */
  const text = (s) => { const l = L.textOf(s); if (!l.length || l.at(-1).endsWith("\n")) return l; let t = ended.get(l); if (!t) ended.set(l, (t = l.map(end))); return t; };
  /** One record's lines, worked out once: a text never changes under its hash. plus: more often after than before (x -> the same line with other spaces that it stood as before), minus: less often. */
  const stepOf = (r) => steps(`${r.b?.h} ${r.a?.h}`, () => { const b = tally(text(r.b)), a = tally(text(r.a)), trim = new Map(), plus = new Map(); for (const y of b.keys()) if (y.trim()) (trim.get(y.trim()) || trim.set(y.trim(), []).get(y.trim())).push(y); for (const [x, c] of a) if (c > (b.get(x) || 0)) plus.set(x, b.has(x) ? [] : trim.get(x.trim()) || []); return { plus, minus: [...b].filter(([x, n]) => n > (a.get(x) || 0)).map(([x]) => x) }; });
  const recsOf = (abs) => L.tell(abs).flatMap(({ k, recs }) => recs.filter((r) => r.st !== "wait" && !L.isShut(abs, r.n)).map((r) => ({ k, r })));
  /** known: what Git has of it. A line of his that a chat only indented is still his. */
  const written = (abs, known = new Set(), memo = new Map()) => new Set(brought(abs, known, memo).keys());
  /** The same as Map line -> the record it came with. A line that was moved here counts when it was written where it came from by then, and so on, eight files deep. Each file is worked out
      once for all its records (memo: one for one set of known): asked anew for each of them, the walk doubled with every command that puts the same line into other files. */
  function brought(abs, known, memo, deep = 0) {
    const key = `${deep} ${abs}`, had = memo.get(key); if (had) return had; const out = new Map(); memo.set(key, out); let list = memo.get(abs); if (!list) memo.set(abs, (list = recsOf(abs).sort((a, b) => a.r.n - b.r.n)));
    for (const { k, r } of list) {
      if (r.of || r.pl || (r.u && r.u !== "own")) continue; const his = new Set(text(r.hl)), moved = new Set(text(r.cr)), from = deep < 8 ? r.cf || [] : [], wrote = (x) => from.some((p) => { const a = L.at(k.id, p), n = a && brought(a.abs, known, memo, deep + 1).get(x); return n !== undefined && n !== null && n < r.n; });
      for (const [x, was] of stepOf(r).plus) if (!out.has(x) && !his.has(x) && was.every((y) => out.has(y) || known.has(y)) && (!moved.has(x) || wrote(x))) out.set(x, r.n);
    } return out;
  }
  /** The file as Git has it: where he stands, where the chats wrote, and in their commits. */
  async function inGit(f, recs) {
    const out = []; if (!f.dir || !f.sub) return out; const g = await G.where(f.dir).catch(() => null), head = g && (await G.head(f.dir).catch(() => "")); if (!g) return out;
    for (const c of new Set([head, ...recs.flatMap((r) => [r.hd, r.c])])) if (c) { for (const q of new Set([f.sub, ...recs.filter((r) => r.was).map((r) => r.was.slice(r.was.indexOf("/") + 1))])) { const s = await L.inGit(f.dir, c, g.pre + q).catch(() => null); if (s) out.push(s); } } return out;
  }
  /** Is this line one of these with other words in it that stay (put)? Then nothing of his goes with it. */
  const madeOf = (x, known, put) => { const w = words(x).filter((q) => q.trim()); for (const t of known) { const had = new Map(t); if (w.every((q) => { const n = had.get(q) || 0; if (n) had.set(q, n - 1); return n || put.has(q); })) return true; } return false; };
  async function loses(l) {
    const out = [], step = l.filter((f) => !store.same(f.from, f.to)), was = tally(step.flatMap((f) => text(f.from))), then = tally(step.flatMap((f) => text(f.to))), gone = new Map(); for (const [x, n] of was) if (n > (then.get(x) || 0)) gone.set(x, n - (then.get(x) || 0));
    for (const f of step) {
      if (!f.from) continue; const recs = recsOf(f.abs), git = await inGit(f, recs.map((x) => x.r));
      if (!plain(f.from) || (f.to && !plain(f.to))) { if (!recs.some(({ r }) => store.same(r.a, f.from) && !r.hl && !r.cf && !r.of && !r.pl) && !step.some((g) => store.same(g.to, f.from)) && !git.some((s) => store.same(s, f.from))) out.push({ path: f.p, t: `${L.base(f.p)} is not from this chat, and would be gone.`, lost: true }); continue; }
      const inG = new Set(git.flatMap(text)), known = new Set([...written(f.abs, inG), ...inG]), F = text(f.from), at = [], ways = new Set(recs.flatMap(({ k, r }) => (r.cf || []).map((p) => L.at(k.id, p)?.abs))); for (const g of step) ways.delete(g.abs); let there = null, inWords = null;
      for (const o of ops(F, text(f.to))) {
        const put = new Set(o.l.flatMap(words)); for (let i = o.s; i < o.e; i++) {
          const x = F[i], n = gone.get(x) || 0; if (!x.trim() || !n || known.has(x) || (o.l.length && madeOf(x, (inWords ??= [...known].map((z) => tally(words(z)))), put))) continue; gone.set(x, n - 1);
          there ??= new Set((await Promise.all([...ways].filter(Boolean).map((a) => store.snap(a).catch(() => null)))).flatMap(text)); if (!there.has(x)) at.push(i + 1);      // copied: it still stands where it came from
        }
      }
      if (at.length) out.push({ path: f.p, t: `${at.length > 1 ? `${at.length} lines` : `Line ${at[0]}`} of ${L.base(f.p)} ${at.length > 1 ? "are" : "is"} not from this chat, and would be gone too.`, lost: true });
    } return out;
  }
  /** The lines a step puts in stand there already (Git brought them back, or he did): once more would be twice. A file that had them twice before may have them so again. */
  function twice(f, recs) {
    if (![f.from, f.to].every(plain)) return ""; const F = text(f.from), has = tally(F), T = tally(text(f.to)), old = { t: null, n: (x) => Math.max(0, ...(old.t ??= recs.flatMap((r) => [r.b, r.a]).map((s) => tally(text(s)))).map((t) => t.get(x) || 0)) };
    for (const o of ops(F, text(f.to))) { const l = o.l.filter(real); if (l.length && l.filter((x) => T.get(x) > Math.max(1, has.get(x) || 0) && T.get(x) > old.n(x)).length * 2 >= l.length) return `${l.length > 1 ? "These lines are" : "This line is"} in ${L.base(f.p)} already.`; } return "";
  }
  const net = (a, b) => { const minus = [], plus = []; for (const o of ops(a, b)) { for (let i = o.s; i < o.e; i++) if (a[i].trim()) minus.push(a[i]); for (const x of o.l) if (x.trim()) plus.push(x); } const n = tally(minus), gone = new Map(), stay = []; for (let i = plus.length; i--;) { const x = plus[i], c = gone.get(x) || 0; if (c < (n.get(x) || 0)) gone.set(x, c + 1); else stay.push(x); } return [minus.filter((x) => { const c = gone.get(x) || 0; if (c) gone.set(x, c - 1); return !c; }), stay.reverse()]; };      // counted, not searched for: a file of 30,000 new lines too
  /**
   * shown: {before, after} of the review. from, to: the file in the commit before and after. The branch can have a file that reads differently from the one
   * he has: a line the review adds may be there already, one it takes out may not be there, or read differently.
   */
  function fits({ before, after }, from, to) {
    if ([before, after, from, to].some((s) => s && !plain(s))) return true; if (!to !== !after) return false; const [m1, p1] = net(text(before), text(after)), [m2, p2] = net(text(from), text(to)), has = tally(text(from));
    const rest = (l, k) => { const n = tally(k); return l.filter((x) => { const c = n.get(x) || 0; if (c) n.set(x, c - 1); return !c; }); }; if (rest(p2, p1).length || rest(p1, p2).some((x) => !has.get(x))) return false; const other = rest(m1, m2); return other.every((x) => !has.get(x) || tally(text(to)).get(x) < has.get(x)) && rest(m2, m1).length <= other.length;
  }
  /** Lines a commit or a review adds that no chat wrote and Git hasn't got: he sees it said at the file. */
  function strange(abs, before, after, git) { if (!plain(after)) return false; const G1 = git instanceof Set ? git : new Set(text(git)), known = written(abs, G1); return net(text(before), text(after))[1].some((x) => !known.has(x) && !G1.has(x)); }
  /** Is anything between Git and the file from him: a line that no chat wrote, or one gone that no chat took out? The merge can't say it where everything was written over (tester 5C10). */
  async function his(f, git, now) { const { abs } = f, all = new Set((await inGit(f, recsOf(abs).map((x) => x.r))).flatMap(text));
    const cut = new Set(recsOf(abs).flatMap(({ r }) => stepOf(r).minus)), [minus] = net(text(git), text(now)); return !now !== !git && !recsOf(abs).some(({ r }) => !r.a === !now && !r.b !== !r.a) ? true : strange(abs, git, now, all) || minus.some((x) => !cut.has(x)); }
  /** Do lines stand there (now) that these records of the chat wrote, nobody else did, and Git hasn't got? */
  function left(abs, id, list, git, now) { if (!plain(now)) return false; const mine = new Set(list.flatMap((s) => s.recs).filter((r) => !r.u && !r.of && !r.pl).flatMap((r) => [...stepOf(r).plus.keys()])), there = new Set(text(now)), G1 = new Set(text(git)), others = new Set(recsOf(abs).filter((x) => x.k.id !== id && x.r.st !== "undone" && !x.r.of && !x.r.pl).flatMap(({ r }) => { const moved = new Set(text(r.cr)); return [...stepOf(r).plus.keys()].filter((y) => !moved.has(y)); })); return [...mine].some((x) => real(x) && there.has(x) && !G1.has(x) && !others.has(x)); }
  /** Lines the review would add although another chat wrote them and has committed them: they stand in the text before it already. */
  function there(abs, id, before, after) {
    if (!plain(before) || !plain(after) || !before) return before; const plus = (l) => new Set(l.flatMap(({ r }) => [...stepOf(r).plus.keys()])), all = recsOf(abs), theirs = plus(all.filter((x) => x.k.id !== id && x.r.st === "done")), mine = plus(all.filter((x) => x.k.id === id)), out = [...text(before)]; let hit = false;
    for (const o of ops(text(before), text(after)).reverse()) if (o.s === o.e && o.l.every((x) => real(x) && theirs.has(x) && !mine.has(x))) { out.splice(o.s, 0, ...o.l); hit = true; } return hit ? store.ofText(out.join(""), before.m) : before;
  }
  /** Does a commit (from -> to) add a line that stands neither on the disk nor in the commit he is on? Not: one that another chat wrote over since, and that waits for this commit. */
  function nowhere(abs, id, from, to, now, head) {
    if (![from, to, now, head].every((s) => !s || plain(s))) return false; const D = tally(text(now)), H = tally(text(head)), over = new Set(recsOf(abs).filter((x) => x.k.id !== id && x.r.st !== "undone").flatMap(({ r }) => stepOf(r).minus)); return net(text(from), text(to))[1].some((x) => !D.has(x) && !H.has(x) && !over.has(x));
  }
  /** b is a with some lines fewer, the others in their order */
  const only = (a, b) => (!b && !!a) || (plain(a) && plain(b) && ops(text(a), text(b)).every((o) => !o.l.length));
  return { there, nowhere, only, his, left, written, inGit, loses, twice, fits, strange, madeOf, text, plain };
};
