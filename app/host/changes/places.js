// The places in a file that belong to a chat, for the red and green in the editor (features-code.md 4.4). One can be taken back or kept.
// Keep only means "I have seen it": the colour goes, nothing else changes. A place that is in a commit is none.
//   of(project, path, abs, now) -> [{key, chat, from, to, old, two?}]    lines from..to are new (to < from: none, only gone lines), old: what stood there
//   place(project, {path, key?, what: undo | keep, force?})              no key: the whole file. Refusals as anywhere: {why, t}
const path = require("path"), crypto = require("crypto"), { ops, lines, words, merge } = require("./merge");

module.exports = (ctx, store, L, U, seenAll) => {
  const { B } = L, plain = (s) => s && !s.x && !s.b && !s.l, hits = (o, q) => (o.from <= q.to || o.to < o.from) && (q.from <= o.to || q.to < q.from) && Math.min(o.to, q.to) - Math.max(o.from, q.from) >= (o.to < o.from || q.to < q.from ? -1 : 0);
  const regions = (was, cur) => { const A = lines(was ? store.text(was) : ""); let d = 0; return ops(A, lines(cur ? store.text(cur) : "")).map((o) => { const from = o.s + d + 1; d += o.l.length - (o.e - o.s); return { from, to: from + o.l.length - 1, old: A.slice(o.s, o.e), l: o.l }; }); }, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** What differs when these records are taken out of the file. A place he wrote in himself since (his) is still one as long as a word of Kural stands
      there; made: how Kural left it, when that is known. What another chat wrote over is a place of that chat only. */
  async function parts(id, p, recs, now) {
    const steps = L.steps(recs), { abs } = L.at(id, p), clean = async (how) => { const w = await L.without(steps, now, how); return { clash: w.clash, to: await L.sweep(abs, now, w.to) }; }, ours = await clean("ours"); if (ours.to && !plain(ours.to)) return []; const l = regions(ours.to, now);
    if (!ours.clash || !(await L.apart(id, p, steps, now))) return l; const all = (await clean("theirs")).to, end = recs.at(-1).a, start = plain(end) ? (await L.without(steps, end, "ours")).to : null; if (all && !plain(all)) return l; const ref = plain(end) && (!start || plain(start)) ? regions(start, end).filter((x) => !l.some((y) => eq([x.old, x.l], [y.old, y.l]))) : [];
    for (const x of regions(all, now)) {
      if (l.some((y) => y.from === x.from && y.to === x.to)) continue; const i = ref.findIndex((y) => eq(y.old, x.old)), made = i < 0 ? null : ref.splice(i, 1)[0].l, had = new Set(words(x.old.join(""))), put = new Set(steps.flatMap((s) => regions(s.b, s.a)).flatMap((o) => o.l).flatMap(words).filter((w) => /\w/.test(w) && !had.has(w)));
      if (words(x.l.join("")).some((w) => put.has(w))) { for (let n = l.length - 1; n >= 0; n--) if (hits(l[n], x)) l.splice(n, 1); l.push({ ...x, his: true, made }); }
    } return l.sort((a, b) => a.from - b.from);
  }
  /** With keys: made of the lines themselves, so edits elsewhere don't change them, nor what he writes into the place. The same lines twice are counted, and a number that was undone is not given again: a second click can't hit the next place. */
  async function all(project, p, now) {
    const out = [], seen = {}, where = L.place(ctx.S.projects.find((x) => x.id === project), p); if (where && L.asGit(where.abs, now)) return out;      // exactly as in Git: nothing is new here (tester 6C9)
    for (const k of B.all()) if (L.meta(k.id)?.project === project) { const recs = L.openRecs(k, p).filter((r) => !L.dropped(k.id, r)); if (recs.length) for (const x of await parts(k.id, p, recs, now)) { const h = crypto.createHash("sha1").update(JSON.stringify([k.id, p, x.old, x.made || x.l])).digest("hex").slice(0, 16); do seen[h] = (seen[h] || 0) + 1; while (k.past.has(`${h}-${seen[h]}`)); out.push({ ...x, chat: k.id, key: `${h}-${seen[h]}` }); } }
    // gone lines that stand in the file again (Git brought them back): nothing is missing there (tester 5C4)
    if (plain(now)) { const cur = lines(store.text(now)), at = L.at(out[0]?.chat, p); for (let i = out.length; i--;) { const x = out[i]; if (!x.old.length) continue; const t = [...cur.slice(0, x.from - 1), ...x.old, ...cur.slice(x.to)].join(""); if (at && t && U.twice({ p, ...at, from: now, to: store.ofText(t, now.m) })) { if (x.to < x.from) out.splice(i, 1); } } }
    for (const x of out) if (out.some((y) => y.chat !== x.chat && hits(x, y))) x.two = true; return out.sort((a, b) => a.from - b.from);
  }
  const of = async (project, p, now) => (plain(now) && !ctx.areas.projects.secret(project, p) ? (await all(project, p, now)).filter((x) => !B.book(x.chat).kept.has(x.key)).map(({ key, chat, from, to, old, two }) => ({ key, chat, from, to, old: Buffer.from(old.join(""), "latin1").toString("utf8"), ...(two ? { two } : {}) })) : []);

  async function place(project, { path: p, key, what, force }) {
    const pr = ctx.S.projects.find((x) => x.id === project), at = pr && L.place(pr, p); if (!at) throw ctx.no("gone", "This file is not in the project any more."); const gone = () => ctx.no("gone", "These lines are different now. Look again.");
    const chats = B.all().filter((k) => L.meta(k.id)?.project === project && L.openRecs(k, p).length), read = async () => { const now = await store.snap(at.abs); if (!plain(now)) throw gone(); return { now, l: await all(project, p, now) }; };
    if (what === "keep") { const { l } = await read(), mine = l.filter((x) => !key || x.key === key); if (key && !mine.length) throw gone(); for (const k of chats) { const keys = mine.filter((x) => x.chat === k.id).map((x) => x.key); if (keys.length) B.line(k, { k: "kp", keys }, true); if (!key) seenAll(k.id, p); } L.marks(project); return {}; }
    // text he has not saved: the file on the disk is not what he sees. Nothing is saved behind his back, so he says it first
    const open = !!ctx.areas.projects.bridge?.dirty?.(project)?.has(p); if (open && !force) throw ctx.no("ask", `${L.base(p)} has text of yours that is not saved. Undo saves it first.`, { path: p });
    if (!key) { const left = []; for (const k of chats) left.push(...(await U.undo({ id: k.id, paths: [p], force }).catch((e) => { if (e.why !== "stays") throw e; return { left: [{ path: p, t: e.message }] }; })).left); return { left }; }
    const { l } = await read(), hit = l.find((x) => x.key === key); if (!hit) throw gone(); if (hit.two) throw ctx.no("two", "Two chats changed these lines. Undo it in the chat."); const k = B.book(hit.chat);
    const did = await U.work(k.id, [p], async () => {
      const { now, l } = await read(), x = l.find((q) => q.key === key); if (!x) throw gone();
      // he wrote in it: word by word Kural's go and his stay. The same words: only with his yes to this, not to the saving
      let back = x.old.join(""), apart = false; if (x.his) { const m = x.made && merge(x.made.join(""), x.l.join(""), back, { how: "words" }); if (m && !m.clash) { back = m.text; apart = true; } else if (!force || open) throw ctx.no("ask", `You changed the same words here since. Undo takes your words out too.`, { path: p }); }
      const cur = lines(store.text(now)), recs = L.openRecs(k, p); let end = back; if (end && !end.endsWith("\n") && x.to < cur.length) end += "\n"; let t = cur.slice(0, x.from - 1).join(""); if (end && t && !t.endsWith("\n")) t += "\n"; t += end + cur.slice(x.to).join(""); const to = !t && !recs[0].b ? null : store.ofText(t, now.m);
      if (!to && x.from === 1 && x.to >= cur.length) return "whole";      // the file goes altogether: that is Undo of the file, with the name it had before and a Redo in the chat (tester 5C1, 5C8)
      const step = { p, ...at, from: now, to }, lost = force && !open ? [] : await U.loses([step]); if (lost.length) throw ctx.no("ask", lost[0].t, { path: p });      // his yes to saving is none to this
      const n = (s, y) => (plain(s) && s ? lines(store.text(s)).filter((q) => q.trim() === y).length : 0), had = [now, ...recs.map((r) => r.b)], again = lines(end).map((y) => y.trim()).find((y) => y.length > 5 && n(to, y) > Math.max(...had.map((s) => n(s, y))));      // a line that stands in the file already never comes a second time (tester 6C9)
      if (again && !apart && x.from > x.to) throw ctx.no("stays", `These lines are in ${L.base(p)} already. Nothing was undone.`, { path: p });
      const dup = U.twice(step); if (dup) throw ctx.no("stays", `${dup} Nothing was undone.`, { path: p });
      let turn = recs.at(-1).turn; for (const c of [...new Set(recs.map((r) => r.turn))].reverse()) if ((await parts(k.id, p, recs.filter((r) => r.turn === c), now)).some((q) => hits(q, x))) { turn = c; break; }      // the answer it came with: undoing that one takes this back too
      const r = B.next(); // his words are not the chat's: then the record says it in the lines as Kural left them
      let b = now, a = to; if (apart) { const e = recs.at(-1).a, A = lines(store.text(e)), was = regions((await L.without(L.steps(recs), e, "ours")).to, e).find((q) => eq([q.old, q.l], [x.old, x.made])); if (was) { b = e; const t = [...A.slice(0, was.from - 1), ...was.old, ...A.slice(was.to)].join(""); a = !t && !recs[0].b ? null : store.ofText(t, e.m); } }
      B.line(k, { k: "b", r, at: Date.now(), turn, tool: "Undo", p, b, pl: 1 }, true); let ok = false; try { ok = await U.writeAll([{ p, ...at, from: now, to }], force); } finally { if (!ok) B.over(k, { k: "x", r }); } if (!ok) return null;
      B.over(k, { k: "a", r, n: B.next(), a, u: "", hd: recs.at(-1).hd }, true); B.over(k, { k: "kp", keys: [], past: [key] }); await L.touched(k.id, [p], false); return {};
    }); if (did !== "whole") return did;
    // one path, the one he has open: what else the chat did to this file is undone in the chat (tester 7C6)
    const from = [...new Set(L.openRecs(k, p).flatMap((r) => r.cf || []))].filter((q) => L.openRecs(k, q).some((r) => !r.a)); if (from.length) throw ctx.no("stays", `“${L.meta(k.id).title}” made ${L.base(p)} out of ${L.base(from[0])}. Undo it in the chat, so both come back. Nothing was undone.`, { path: p }); await U.undo({ id: k.id, paths: [p], force: force && !open }); return {};
  }
  return { of, place };
};
