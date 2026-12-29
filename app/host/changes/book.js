// The book of one chat: <data>/chats/<id>/changes.jsonl, one line per thing that happened. Written before Kural does it, so a
// crash loses nothing; the state is always the sum of the lines (take), as with the chat itself.
//
// A record: what a chat did to one file in one go. {r, n, at, turn, tool, p: "repo/path", b, a, u, hd, st}
//   b, a  what stood there before and after (snaps of store.js). Between two records others may have written: their lines are in b
//   n     the order in which it reached the disk, over all chats
//   u     "" or why we are not sure that all of it is from this chat: "cut" (a crash), "two" (commands of two chats at once),
//         "cmd" (a long command, or he worked in the editor meanwhile), "own" (it holds lines of somebody else out of another file)
//   hl    "own": the lines in it that are not from this chat, as one text. They stay known after he looked (u is "" then)
//   cr    lines in it that this command didn't write but moved here out of other files (cf: which ones). Whose they are, these files know (whose.js)
//   ex    b with the line ends that really stood on the disk, when Git has other ones: a whole Undo writes this one
//   was   the name it had in Git: he renamed the file himself since (mv)
//   hd    the commit the repository stood on
//   of    this record takes these records back, because they are in a commit already
//   pl    this record took one place of a file back (places.js)
//   cl    it could not take everything back: somebody changed some of the lines since, and they stay. A file of an undo has it too
//   op    one click on Undo: everything it took back has the same number, and Redo brings back what the last one took
//   moves what every Undo and Redo wrote, in its order, also those that were taken back since: the story of a file (ledger.js, tale)
//   by    the agent of this chat that did it (claude/agents.js). None: the chat itself
//   st    wait (a tool runs) | open | undone | done (committed: c)
// Lines: b begin, rb what stood there is somebody else's now, a finished, x nothing happened, r a whole record (commands), end the
//   answer is over, mv he renamed a file and its records go along, u/ud undo begun/done, e/ed redo, v viewed, ok we are sure now, c/cd/cx/cb a commit: begun, done, not, taken back (said: his own message, for the next one), cm the same commit has another hash now (pull --rebase),
//   st the branch the chat stands for in a repository, nm its name comes from the change now, kp places in the editor he has seen, or took back (past)
const fs = require("fs"), path = require("path"), { again } = require("../core/files");
const MOVES = new Set(["b", "x", "r", "mv", "ud", "ed"]);      // the lines after which a name has other records or moves than before
const SEEN = new Set(["v", "kp", "end", "nm"]);      // what only says that he looked, or that an answer is over
let last = 0; const next = () => (last = Math.max(last + 1, Date.now() * 1000));

function take(k, l) {
  const rec = (r) => k.recs.find((x) => x.r === r), set = (ids, st, more) => { for (const x of k.recs) if (ids.includes(x.r)) Object.assign(x, { st }, more); }; if (l.n > last) last = l.n;
  if (l.k === "b") k.recs.push({ r: l.r, n: l.r, at: l.at, turn: l.turn, tool: l.tool, p: l.p, b: l.b, a: null, u: "", mk: l.mk, st: "wait", ...(l.of ? { of: l.of } : {}), ...(l.pl ? { pl: 1 } : {}), ...(l.cl ? { cl: 1 } : {}), ...(l.op ? { op: l.op } : {}), ...(l.by ? { by: l.by } : {}) });
  else if (l.k === "rb") { const x = rec(l.r); if (x) x.b = l.b; } else if (l.k === "a") { const x = rec(l.r); if (x) { Object.assign(x, { a: l.a, n: l.n, u: l.u || "", hd: l.hd, st: "open" }); if (l.b !== undefined) x.b = l.b; } } else if (l.k === "x") k.recs = k.recs.filter((x) => x.r !== l.r);
  else if (l.k === "r") k.recs.push({ r: l.n, n: l.n, at: l.at, turn: l.turn, tool: l.tool, p: l.p, b: l.b, a: l.a, u: l.u || "", hd: l.hd, st: "open", ...(l.ex ? { ex: l.ex } : {}), ...(l.hl ? { hl: l.hl } : {}), ...(l.cr ? { cr: l.cr, cf: l.cf } : {}), ...(l.by ? { by: l.by } : {}) }); else if (l.k === "mv") { if (l.b) { const y = rec(l.r); if (y) { y.b = l.b; delete y.ex; delete y.cr; delete y.cf; } k.recs = k.recs.filter((x) => x.r !== l.x); } for (const x of k.recs) if (x.p === l.from && x.n < l.n) { x.was ??= x.p; x.p = l.to; if (x.was === x.p) delete x.was; } for (const u of k.undos) for (const f of u.files) if (f.p === l.from) f.p = l.to; for (const m of k.moves) if (m.p === l.from) m.p = l.to; if (k.viewed[l.from]) k.viewed[l.to] = k.viewed[l.from]; } else if (l.k === "end") k.ended.add(String(l.turn)); else if (l.k === "ok") { for (const x of k.recs) if (l.recs.includes(x.r)) x.u = ""; }
  else if (l.k === "u") k.undos.push({ u: l.n, op: l.op || l.n, files: l.files, ...(l.re ? { re: 1 } : {}), st: "wait" }); else if (l.k === "ud") { const u = k.undos.find((x) => x.u === l.u); u.files = u.files.filter((f) => l.ok.includes(f.p)); u.st = "done"; for (const f of u.files) { set(f.recs, "undone"); k.moves.push({ n: u.u, p: f.p, b: f.from, a: f.to }); } }
  else if (l.k === "e") k.redo = l; else if (l.k === "ed") { for (const q of k.redo.files) if (l.ok.includes(q.p)) { const u = k.undos.find((x) => x.u === q.u), f = u.files.find((x) => x.p === q.p); u.files = u.files.filter((x) => x !== f); set(f.recs, "open"); k.moves.push({ n: k.redo.n, p: q.p, b: q.was || q.to, a: q.is || q.from, re: f.recs }); } k.redo = null; }
  else if (l.k === "v") k.viewed[l.p] = l.on ? l.n : 0; else if (l.k === "st") k.stood[l.repo] = l.br; else if (l.k === "nm") k.named = true; else if (l.k === "kp") { for (const x of l.keys) k.kept.add(x); for (const x of l.past || []) k.past.add(x); }
  else if (l.k === "c") k.commits.push({ ...l, id: l.n, st: "wait" }); else if (l.k === "cd") { const c = k.commits.find((x) => x.id === l.id); c.st = "done"; delete k.said[c.repo]; set(c.recs, "done", { c: c.hash }); } else if (l.k === "cm") { const c = k.commits.find((x) => x.id === l.id); for (const x of k.recs) if (c.recs.includes(x.r) && x.c === c.hash) x.c = l.hash; Object.assign(c, { hash: l.hash, parent: l.parent, old: l.parent }); } else if (l.k === "cx") k.commits = k.commits.filter((x) => x.id !== l.id); else if (l.k === "cb") { const c = k.commits.find((x) => x.id === l.id); c.st = "back"; if (l.said) k.said[c.repo] = l.said; for (const x of k.recs) if (c.recs.includes(x.r) && x.c === c.hash) { x.st = "open"; x.c = ""; } }
}

/** Is what this record did taken back? By an undo, or by a record that took it back and still stands. */
const gone = (k, x) => x.st === "undone" || k.recs.some((y) => y.of?.includes(x.r) && y.st !== "wait" && !gone(k, y));

module.exports = (ctx) => {
  const books = new Map(), dirty = new Set(), places = new Map(); let list = null, gen = -1, turn = 0 /* one more with every line that can change what a file is made of */; const file = (id) => path.join(ctx.data, "chats", id, "changes.jsonl"), alive = (id) => !!ctx.S.chats[id];
  function book(id) {
    let k = books.get(id); if (k) return k; k = { id, recs: [], undos: [], moves: [], commits: [], viewed: {}, stood: {}, said: {}, kept: new Set(), past: new Set(), ended: new Set(), redo: null }; let t = ""; try { t = again(() => fs.readFileSync(file(id), "utf8")); } catch (e) { if (e.code !== "ENOENT") { ctx.log(`changes ${id}: ${e.message}`); return k; } /* it changed nothing yet. One that can't be read now is not kept as an empty one */ }
    if (t && !t.endsWith("\n")) fs.appendFileSync(file(id), "\n");      // the line that was being written when it crashed
    for (const l of t.split("\n")) if (l) { let o; try { o = JSON.parse(l); } catch { continue; } try { take(k, o); } catch (e) { ctx.log(`changes ${id}: ${e.message}`); } } books.set(id, k); dirty.add(k); turn++; return k;
  }
  /** safe: on the disk before it returns, also when the power goes. */
  function line(k, l, safe) {
    if (!alive(k.id)) throw ctx.no("gone", "This chat is not there any more."); pay(k); raw(k, JSON.stringify(l) + "\n", safe); take(k, l); if (!SEEN.has(l.k)) turn++; if (MOVES.has(l.k)) dirty.add(k); return l;
  }
  /** The last line of something that is over (ud, ed, x, a). When the disk refuses it, it counts all the same and is written before the next line, or when
   *  there is room: without it the next start would take the work for cut off and go on with it. */
  function over(k, l, safe) { try { return line(k, l, safe); } catch (e) { if (e.why) throw e; if (!ctx.disk?.failed(e)) ctx.log(`changes ${k.id}: ${e.message}`); take(k, l); turn++; if (MOVES.has(l.k)) dirty.add(k); (k.owed ||= []).push(JSON.stringify(l) + "\n"); return l; } }
  function pay(k) { if (k.owed) { raw(k, k.owed.join(""), true); k.owed = null; } }
  ctx.on?.("disk:free", () => { for (const k of books.values()) if (k.owed && alive(k.id)) try { pay(k); } catch (e) { ctx.disk?.failed(e); } });
  function raw(k, t, safe) {
    const f = file(k.id), fd = again(() => fs.openSync(f, "a", 0o600)), was = fs.fstatSync(fd).size;
    try { fs.writeFileSync(fd, (k.torn ? "\n" : "") + t); if (safe) fs.fdatasyncSync(fd); k.torn = false; } catch (e) { try { fs.ftruncateSync(fd, was); } catch { k.torn = true; /* half a line stays: the next one begins on a line of its own */ } throw e; } finally { fs.closeSync(fd); }
  }
  /** The book of a chat that was deleted, only to know which lines were its own. */
  function read(dir) {
    const k = { id: "", recs: [], undos: [], moves: [], commits: [], viewed: {}, stood: {}, said: {}, kept: new Set(), past: new Set(), ended: new Set(), redo: null }; let title = "", project = "";
    try { for (const l of fs.readFileSync(path.join(dir, "changes.jsonl"), "utf8").split("\n")) if (l) take(k, JSON.parse(l)); } catch { /* none, or half a line at the end */ }
    if (k.recs.length) try { for (const l of fs.readFileSync(path.join(dir, "events.jsonl"), "utf8").split("\n")) { if (!l) continue; const o = JSON.parse(l), c = o.k === "chat" ? o.set || o.chat || o : o.chat; if (c?.title) title = c.title; if (c?.project) project = c.project; } } catch { /* the same */ } return { title: title || "New chat", project, recs: k.recs };
  }
  /** Every book, in the order of the chats. */
  function all() { if (list && gen === ctx.chats.gen) return list; const g = ctx.chats.gen, l = Object.keys(ctx.S.chats).map(book); l.forEach((k, i) => { k.pos = i; }); if (l.every((k) => books.get(k.id) === k)) { list = l; gen = g; } return l; }
  function sorted() {
    for (const k of dirty) { k.by = new Map(); const at = (q) => { const n = path.posix.normalize(q); let x = k.by.get(n); if (!x) { k.by.set(n, (x = { recs: [], moves: [] })); if (!places.has(n)) places.set(n, new Set()); places.get(n).add(k); } return x; }; for (const r of k.recs) at(r.p).recs.push(r); for (const m of k.moves) at(m.p).moves.push(m); } dirty.clear();
  }
  /** The records of one book under this name. */
  const recsOf = (k, p) => { if (dirty.size) sorted(); return k.by?.get(p)?.recs || []; };
  /** What the books have under this name ("repo/path"), in the order of the chats: [{k, recs, moves}]. Found by the name and not by walking through the history, which grows for ever. */
  function under(p) {
    all(); sorted();
    const out = []; for (const k of places.get(p) || []) { const x = k.by.get(p); if (x && books.get(k.id) === k && alive(k.id)) out.push({ k, ...x }); } return out.sort((a, b) => a.k.pos - b.k.pos);
  }
  /** Its line could not be written: the record goes without one. */
  const drop = (k, rec) => { k.recs = k.recs.filter((x) => x !== rec); dirty.add(k); turn++; };
  /** A look at a chat takes a moment, and he can delete the chat meanwhile: whatever goes wrong then says only that. */
  const still = async (id, f) => { try { return await f(); } catch (e) { throw alive(id) ? e : ctx.no("gone", "This chat is not there any more."); } };
  return { get turn() { return turn; }, gone, still, read, book, line, over, all, under, recsOf, drop, next, alive, dir: (id) => path.dirname(file(id)), forget: (id) => { list = null; turn++; return books.delete(id); } };
};
