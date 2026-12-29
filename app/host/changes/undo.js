// Take back what a chat did, and put it back. First everything is worked out, then written: a question means nothing was written,
// and when a file changes under our hands the ones already written go back too (audit D1, D6).
const path = require("path"), G = require("./git"), { ops, tally } = require("./merge");

module.exports = (ctx, store, L) => {
  const { B } = L, plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, big = (p) => `${L.base(p)} is over 10 MB. Kural can’t undo it.`;
  /** Which records an item of the chat means (several "files" items: their ids with a space between): a "files" item its answer, `since` everything from there on. */
  function pickOf(id, item, since) {
    if (!item) return () => true; if (item.includes(" ")) { const l = item.split(" ").map((i) => pickOf(id, i, since)); return (r) => l.some((f) => f(r)); } const c = ctx.chats.get(id), n = c?.items.findIndex((i) => i.id === item) ?? -1; if (n < 0) throw ctx.no("gone", "This answer is not there any more."); const i = c.items[n], turns = (l) => new Set(l.filter((x) => x.k === "files" && x.turn !== undefined).map((x) => String(x.turn)));
    if (!since) { const t = i.k === "files" ? String(i.turn) : null; if (t === null || !B.book(id).recs.some((r) => String(r.turn) === t)) throw ctx.no("none", "These changes belong to the chat this one was copied from."); return (r) => String(r.turn) === t; }
    const old = turns(c.items.slice(0, n)), now = turns(c.items.slice(n)); return (r) => now.has(String(r.turn)) || (!old.has(String(r.turn)) && r.at >= i.at);
  }
  /** Whose later change is in the way, committed or not, as [who, what they did, again]. It is the one without whose lines it would work. What no chat did is his. */
  async function why(id, p, steps, all, now) {
    const recs = steps.flatMap((s) => s.recs), n = recs[0].n, { abs } = L.at(id, p), clear = async (l) => l.length && !(await L.without(steps, (await L.without(L.steps(l), now, "theirs")).to, "ours")).clash;
    for (const o of L.others(id, abs, ["open", "done"])) if (await clear(o.recs.filter((r) => r.n > n))) return [`“${L.meta(o.k.id).title}”`, "since"]; return await clear(all.filter((r) => r.n > n && !recs.includes(r))) ? ["This chat", "again later"] : ["You", "since"];
  }
  const UNSURE = { cut: (p) => `Kural was cut off while it worked on ${L.base(p)}. Perhaps not all of it is from this chat.`, two: (p) => `Commands of two chats ran while ${L.base(p)} changed. Perhaps not all of it is from this chat.`,
    cmd: (p) => `${L.base(p)} changed while a command ran. Perhaps you or another program changed it.`, own: (p) => `${L.base(p)} was renamed or copied with lines in it that are not from this chat.` };

  const W = require("./whose")(store, L); L.hooks.written = W.written; L.hooks.strange = W.strange; L.hooks.there = W.there;
  /** The gate before Kural writes or deletes a file (Undo, Redo, a place in the editor): what would be lost, asked of the texts (whose.js). [{path, t, lost: true}] */
  const { loses } = W;
  const twice = (f) => W.twice(f, L.tell(f.abs).flatMap(({ recs }) => recs.filter((r) => r.st !== "wait")));
  /** Writes a list of {p, abs, dir, from, to} or nothing at all. yes: he was asked about what would be gone (loses). */
  async function writeAll(l, yes = false) {
    const lost = yes ? [] : (await loses(l)).filter((x) => !l.some((f) => f.same && f.p === x.path)); if (lost.length) throw ctx.no("ask", lost[0].t, { path: lost[0].path, paths: lost.map((x) => x.path), lost: true }); for (const f of l) { const t = f.exact ? "" : twice(f); if (t) throw ctx.no("clash", `${t} Nothing was written.`, { path: f.p }); } const done = []; for (const f of l) { let ok = false, err = null; try { ok = await store.write(f.abs, f.from, f.to, path.join(f.dir, ".git")); } catch (e) { err = e; } if (ok) { done.push(f); continue; } for (const d of done.reverse()) d.wrote = !(await store.write(d.abs, d.to, d.from, path.join(d.dir, ".git")).catch((e) => ctx.log(`undo: ${d.p}: ${e.message}`))) && store.same(await store.snap(d.abs).catch(() => undefined), d.to);      // wrote: it could not go back either, so the book says it was done
      if (err?.why) throw err; if (err) { const kept = done.filter((d) => d.wrote); throw ctx.no("disk", `${L.base(f.p)} can’t be written: ${/^(ENOSPC|EDQUOT)$/.test(err.code) ? "the disk is full" : /^(EACCES|EPERM)$/.test(err.code) ? "you have no right to write there" : err.code === "EROFS" ? "the disk can only be read" : err.code === "EBUSY" ? "another program holds it" : err.code || err.message}. ${kept.length ? `${L.base(kept[0].p)}${kept.length > 1 ? ` and ${plural(kept.length - 1, "more file")} are` : " is"} done, the rest stays as it was.` : "Nothing was changed."}`); } return false; } for (const f of l) L.foreign(f.abs, f.to); return true;
  }
  /** Holds the files, saves what is open and unsaved in the editor, and tries again when somebody writes in between. */
  async function work(id, paths, f, click = {}) {
    const project = L.projectOf(id); if (!project) throw ctx.no("gone", "The project of this chat is not there any more.");
    if ((await Promise.all(paths.map((p) => L.away(id, p)))).some(Boolean)) await ctx.areas.projects.look?.();      // it may be back since the last look
    for (const p of paths) if (await L.away(id, p)) throw ctx.no("away", `${L.nameOf(id, p.split("/")[0])} isn’t where it was.`);
    click.at = 0; return L.alone(`files ${project.id}`, async () => {
      click.at = Date.now(); const abs = paths.map((p) => L.at(id, p)?.abs).filter(Boolean), me = { id: `undo ${id}` }; const saved = abs.length ? await ctx.areas.projects.bridge?.save(project.id, abs).catch(() => true) : true; if (typeof saved === "string") throw ctx.no("unsaved", saved); await Promise.all(abs.map((a) => L.free(a, me.id))); const go = abs.map((a) => L.hold(a, me));
      try { for (let i = 0; i < 4; i++) { const r = await f(); if (r) return r; } throw ctx.no("busy", "The files are being changed right now. Try again."); } finally { go.forEach((x) => x()); }
    });
  }

  /** Lines this Undo would bring back that came back since without it (git checkout) and that somebody else changed then: they aren't written a second time (tester 6C7). */
  function notTwice(k, abs, p, steps, now, to) {
    if (![now, to].every(L.plain)) return to; const counts = new Map(), n = (s, y) => { if (!L.plain(s) || !s) return 0; let m = counts.get(s); if (!m) counts.set(s, (m = tally(L.textOf(s)))); return m.get(y) || 0; }, recs = new Set(steps.flatMap((s) => s.recs).map((r) => r.r)), last = Math.max(...steps.flatMap((s) => s.recs).map((r) => r.n), ...k.moves.filter((m) => m.p === p && m.re?.some((r) => recs.has(r))).map((m) => m.n)), since = L.told(abs).filter((q) => q.n > last && q.r && q.b && q.r.st !== "undone" && !recs.has(q.r.r));
    if (!since.length) return to; let hit = false; const l = ops(L.textOf(now), L.textOf(to)).map((o) => ({ ...o, l: o.l.filter((y) => { const two = y.trim() && since.some((q) => n(q.b, y) >= Math.max(1, ...steps.map((s) => n(s.b, y))) && n(q.a, y) < n(q.b, y)); hit ||= !!two; return !two; }) })).filter((o) => o.s < o.e || o.l.length); return hit ? L.put(now, l) : to;
  }

  /**
   * What is in a commit stays there: its lines are taken out of the files by a record of its own (`of`), which he can commit, or undo.
   * only: these records, for a redo.
   */
  async function undo({ id, paths, item, force = false, since = false, only }, click) {
    ctx.chats.need(id); if (L.unseen(id).length) await ctx.areas.projects.look?.(); await L.sift(id); const k = B.book(id), by = pickOf(id, item, since), pick = (r) => (only ? only.includes(r.r) : by(r) && !(item && r.of)), here = ([p]) => (!paths || paths.includes(p)) && L.at(id, p);
    const ask1 = item && !since && !only;
    const want = () => { const m = new Map([...L.openOf(k, pick)].filter(here)); if ((item && !since) || only) for (const p of new Set(k.recs.filter((r) => r.st === "done" && pick(r) && !B.gone(k, r)).map((r) => r.p))) if (here([p])) { const s = L.steps(k.recs.filter((r) => r.p === p && (r.st === "done" || r.st === "open") && pick(r) && !B.gone(k, r))); if (s.length) m.set(p, s); } return m; };
    // a write whose end Kural could not see: nothing is said to be undone there
    const dark = await Promise.all(L.unseen(id).filter((r) => pick(r) && here([r.p])).map(async ({ p }) => ({ path: p, t: (await L.away(id, p)) ? `${L.nameOf(id, p.split("/")[0])} isn’t where it was.` : `Kural can’t read ${L.base(p)} now, so it can’t undo it.` })));
    if (!want().size) { if (dark.length) throw ctx.no("away", dark[0].t, { path: dark[0].path }); if ((item && !since) || only) throw ctx.no("none", "There is nothing left to undo here."); return { files: [], left: [] }; }
    return work(id, [...want().keys()], async () => {
      const l = [], asks = [], left = [...dark], stuck = [], brs = new Set();
      for (const [p, steps] of want()) {
        const x = L.at(id, p), now = await store.snap(x.abs), recs = steps.flatMap((s) => s.recs), unsure = recs.find((r) => r.u), sent = recs.find((r) => r.st === "done"); if ([now, ...steps.flatMap((s) => [s.b, s.a])].some((s) => s?.x)) { left.push({ path: p, t: now?.d ? `${L.base(p)} is a folder now.` : big(p) }); continue; }
        if (sent && ask1) {      // it is in a commit: only where that commit is, or the lines of another branch would be taken out of this one (tester 3C15)
          const c = k.commits.findLast((q) => q.hash === sent.c), head = await G.head(x.dir); if (c && !(head && await G.inside(x.dir, c.hash, head))) { const on = await G.branch(x.dir), repo = L.nameOf(id, p.split("/")[0]); left.push({ path: p, t: c.br ? `This is committed on ${c.br}, and ${repo} is ${on ? `on ${on}` : "not on a branch"} now. Switch to ${c.br} to undo it.` : `This is in a commit that ${repo} doesn’t stand on now.` }); continue; } brs.add(c?.br || "");
        }
        // one step forth and back gives the same bytes: nobody wrote here since the Undo (only) or the Redo of these records
        const set = new Set(recs.map((r) => r.r)), back = only ? (recs.length === 1 && store.same(recs[0].a, now) ? recs[0].b : undefined) : (() => { const m = k.moves.findLast((q) => q.p === p); return m?.re?.length === set.size && m.re.every((q) => set.has(q)) && store.same(m.a, now) && !store.same(m.a, m.b) ? m.b : undefined; })(), exact = back !== undefined;
        const r = exact ? { to: back, clash: 0 } : await L.without(steps, now, "ours"); if (sent && !r.clash && store.same(r.to, now) && !unsure) { const br = k.commits.find((c) => c.hash === sent.c)?.br; left.push({ path: p, t: `These lines are not in ${L.base(p)} any more${br ? `. They are in a commit on ${br}` : ""}.` }); continue; }
        let to = r.to, clash = r.clash, by = null, at = "", ask = ""; if (clash) {
          by = await why(id, p, steps, k.recs.filter((r) => r.p === p && (r.st === "open" || r.st === "done") && !B.gone(k, r)), now); at = L.lineOf(now, (await L.without(steps, now, "theirs")).to, r.to); ask = `${by[0]} changed the same lines in ${L.base(p)} ${by[1]}${at ? `: ${at}` : ""}.`;
          const w = by[0] === "You" ? await L.apart(id, p, steps, now) : null; if (w && !store.same(w.to, now)) { to = w.to; clash = w.clash; if (only && !clash) ask = ""; else ask += " Your words stay."; }      // he wrote in Kural's line: word by word it can go
        }
        if (!exact && !only && now && to) { const t = notTwice(k, x.abs, p, steps, now, to); if (t !== to) { to = t; if (store.same(to, now) && !clash) { left.push({ path: p, t: `These lines are in ${L.base(p)} already.` }); continue; } } }
        if (clash && now && steps[0].b && !steps.at(-1).a && L.plain(to) && L.textOf(to).length >= L.textOf(now).length + L.textOf(steps[0].b).length) to = now;      // it deleted the file and another one stands there: one of them, never both in one file
        if (!clash && store.same(to, now)) { left.push({ path: p, t: now ? `These lines are not in ${L.base(p)} any more.` : `${L.base(p)} is not there any more.` }); continue; }      // nothing to write is nothing undone: its lines can come back with another Undo
        if (!exact) { const swept = await L.sweep(x.abs, now, to, recs); if (!(steps.length === 1 && store.same(steps[0].a, now)) || W.only(to, swept)) to = swept; }      // nobody wrote since: lines may go with it, but none changes its place
        const dup = exact ? "" : twice({ p, ...x, from: now, to }); if (dup) { stuck.push({ path: p, t: dup }); continue; } const stay = !clash ? "" : () => { const s = L.lineOf(to, theirs) || "Some lines"; return `${s[0].toUpperCase()}${s.slice(1)} of ${L.base(p)} ${/^line /i.test(s) ? "stays" : "stay"}: ${by[0] === "This chat" ? "this chat" : by[0] === "You" ? "you" : by[0]} changed ${/^line /i.test(s) ? "it" : "them"} ${by[1]}.`; }, theirs = clash ? (await L.without(steps, to, "theirs")).to : null;
        const none = !!clash && store.same(to, now), chat = none && !sent && by[0][0] === "“"; if (none && !chat) { stuck.push({ path: p, t: stay() }); continue; }      // nothing of it can go: then nothing is said to be undone either
        if (!now && to && !exact && !ask) { const f = L.tale(x.abs, now).from.at(-1); if (f?.n === Infinity && f.was) ask = `${L.base(p)} is not there any more. Undo makes it again.`; }      // he deleted or moved it since
        if (!clash && steps[0].recs[0].ex && store.same(to, steps[0].b)) to = steps[0].recs[0].ex;      // all of it is back: with the line ends that were there
        if (ask || unsure) asks.push({ path: p, t: ask || UNSURE[unsure.u](p) }); l.push({ p, ...x, exact, from: now, to, none, stay: none ? `${stay()} ${/^Line /.test(stay()) ? "It belongs" : "They belong"} to that chat now.` : clash ? `${stay()} The rest is undone.` : "", recs: recs.map((q) => q.r), turn: recs.at(-1).turn, sent: !!sent, mk: steps[0].recs[0].mk, clash });
      }
      for (const x of await loses(l)) if (!asks.some((a) => a.path === x.path)) asks.push(x);
      if (!l.length && stuck.length) { if (since && !force) throw ctx.no("ask", stuck[0].t, { path: stuck[0].path, paths: stuck.map((a) => a.path) }); if (since) return { files: [], left: [...stuck, ...left] }; throw ctx.no(only ? "ask" : "stays", `Nothing was undone. ${stuck[0].t}`, { path: stuck[0].path, paths: stuck.map((a) => a.path) }); }
      const sentOnes = ask1 ? l.filter((f) => f.sent) : []; if (sentOnes.length && !force) {
        const q = [...asks, ...stuck], on = [...brs].filter(Boolean).join(" and "), who = sentOnes.length === l.length ? "This is" : sentOnes.length === 1 ? `${L.base(sentOnes[0].p)} is` : `${sentOnes.length} of ${l.length} files are`;
        throw ctx.no("ask", `${who} committed${on ? ` on ${on}` : ""}. ${sentOnes.every((f) => !f.from && f.to) ? `Undo brings the file${sentOnes.length > 1 ? "s" : ""} back; the commit stays.` : "Undo takes the lines out of the files again; the commit stays."}${q.length ? ` ${q[0].t}` : ""}`, { path: (q[0] || { path: sentOnes[0].p }).path, paths: [...new Set([...sentOnes.map((f) => f.p), ...q.map((a) => a.path)])], sent: true });
      }
      if ((asks.length || stuck.length) && !force) { const q = [...asks, ...stuck]; throw ctx.no("ask", q[0].t, { path: q[0].path, paths: q.map((a) => a.path), ...(q.every((a) => a.lost) ? { lost: true } : {}) }); } left.unshift(...stuck); if (!l.length && !left.length) { if ((item && !since) || only) throw ctx.no("none", "There is nothing left to undo here."); return { files: [], left: [] }; } if (!l.length) throw ctx.no("big", left[0].t, { path: left[0].path });
      const u = B.next(), mine = l.filter((f) => !f.sent), back = l.filter((f) => f.sent), hd = new Map(); for (const f of back) if (!hd.has(f.dir)) hd.set(f.dir, await G.head(f.dir));
      if (mine.length) B.line(k, { k: "u", n: u, op: u, ...(only ? { re: 1 } : {}), files: mine.map(({ p, from, to, recs, clash }) => ({ p, from, to, recs, ...(clash ? { cl: 1 } : {}) })) }, true); let ok = false, begun = [];
      try { L.writing(id); for (const f of back) { f.r = B.next(); B.line(k, { k: "b", r: f.r, at: Date.now(), turn: f.turn, tool: "Undo", p: f.p, b: f.from, of: f.recs, op: u, ...(f.clash ? { cl: 1 } : {}) }, true); begun.push(f); } ok = await writeAll(l, force); } finally { L.writing(id); if (!ok) { L.items(id); if (mine.length) B.over(k, { k: "ud", u, ok: mine.filter((f) => f.wrote).map((f) => f.p) }); for (const f of begun) B.over(k, f.wrote ? { k: "a", r: f.r, n: B.next(), a: f.to, u: "", hd: hd.get(f.dir) } : { k: "x", r: f.r }); } } if (!ok) return null;
      if (mine.length) B.over(k, { k: "ud", u, ok: mine.map((f) => f.p) }, true); for (const f of back) B.over(k, { k: "a", r: f.r, n: B.next(), a: f.to, u: "", hd: hd.get(f.dir) }, true);
      for (const f of l) if (!f.to && f.mk) for (let d = path.dirname(f.abs), top = path.join(f.dir, f.mk); d === top || d.startsWith(top + path.sep); d = path.dirname(d)) try { require("fs").rmdirSync(d); } catch { break; }   // folders the chat made, when they are empty
      await L.touched(id, l.map((f) => f.p), false); return { files: l.filter((f) => !f.none).map((f) => f.p), left: [...l.filter((f) => f.clash).map((f) => ({ path: f.p, t: f.stay })), ...left] };
    }, click);
  }

  /** Brings back what the last Undo here took, and only that: a file he had thrown away on its own before stays away (tester 3C1). */
  async function redo({ id, paths, item, force = false }, click) {
    ctx.chats.need(id); const k = B.book(id), pick = pickOf(id, item), rec = (r) => k.recs.find((x) => x.r === r), op = L.lastUndo(k, pick, paths); if (!op) return { files: [] };
    let too = []; const want = () => k.undos.filter((u) => u.st === "done" && u.op === op).sort((a, b) => b.u - a.u).flatMap((u) => u.files.filter((f) => f.recs.every((r) => rec(r)?.st === "undone") && (f.recs.some((r) => pick(rec(r)) && !rec(r).of && !rec(r).pl) || (!u.re && f.recs.every((r) => (rec(r).pl || rec(r).of) && pick(rec(r))))) && (!paths || paths.includes(f.p)) && L.at(id, f.p)).map((f) => ({ ...f, u: u.u })));
    const back = k.recs.filter((r) => (r.op || r.r) === op && !B.gone(k, r) && (!paths || paths.includes(r.p)) && ((r.pl && (r.st === "open" || (item && r.st === "done")) && pick(r)) || (item && r.of && (r.st === "open" || r.st === "done") && r.of.some((q) => rec(q) && !rec(q).of && pick(rec(q))))));      // one place of a file, or a change that is in a commit: what took it back goes away again
    if (back.length) { let r; try { const only = back.map((x) => x.r); r = await undo({ id, only }, click).catch((e) => { if (force && e.why === "ask" && e.more?.lost) return undo({ id, only, force }, click); throw e; }); } catch (e) { throw e.why === "ask" && !e.more?.lost ? ctx.no("clash", `${e.message} It can’t come back by itself.`, { path: e.more?.path }) : e; } if (!want().length) return { files: r.files }; too = r.files; }
    if (!want().length) return { files: [] };
    return work(id, want().map((f) => f.p), async () => {
      const l = new Map(), files = []; for (const f of want()) { const x = L.at(id, f.p), o = l.get(f.p) || { p: f.p, ...x, from: await store.snap(x.abs) }, cur = "to" in o ? o.to : o.from, r = await store.three(f.to, cur, f.from); o.exact = o.exact !== false && store.same(f.to, cur); if (r.clash) throw ctx.no("clash", `You changed the same lines in ${L.base(f.p)} since. It can’t come back by itself.`, { path: f.p }); o.to = r.to; l.set(f.p, o); files.push({ u: f.u, p: f.p, from: f.from, to: f.to, was: cur, is: r.to }); }
      B.line(k, { k: "e", n: B.next(), files }, true); let ok = false; try { L.writing(id); for (const o of l.values()) o.same = o.exact && !!o.to; /* nobody wrote there since the Undo, and it has the text as it is: nothing is gone */ ok = await writeAll([...l.values()], force); } finally { L.writing(id); if (!ok) L.items(id); if (!ok) B.over(k, { k: "ed", ok: [...l.values()].filter((f) => f.wrote).map((f) => f.p) }); } if (!ok) return null; B.over(k, { k: "ed", ok: [...l.keys()] }, true); await L.touched(id, [...l.keys()], false); return { files: [...new Set([...too, ...l.keys()])] };
    }, click);
  }
  const first = { undo: (a) => L.first((c) => undo(a, c)), redo: (a) => L.first((c) => redo(a, c)) };
  /** Plan: what this command changed in the code goes back (records: numbers), and only that. What Kural isn't sure of, or what somebody changed since, stays: he can undo
   *  it himself. -> {back: [path], left: [{path, t}]} */
  async function putBack(id, records) {
    const k = B.book(id), back = [], left = [], list = k.recs.filter((r) => records.includes(r.r) && r.st === "open"), sure = [], say = (l, t) => { for (const r of l) left.push({ path: r.p, t }); };
    // (every file still stands as the command left it: then the old bytes lose nobody's work, also where it moved lines of his to another file)
    const still = async (r) => store.same(await store.snap(L.at(id, r.p)?.abs).catch(() => undefined), r.a); let all = true; for (const r of list) if (r.u && r.u !== "own") say([r], UNSURE[r.u](r.p)); else { sure.push(r); all &&= await still(r); }
    const go = async (l) => { const r = await first.undo({ id, only: l.map((x) => x.r), force: all }); back.push(...r.files); left.push(...r.left); };
    if (sure.length) try { await go(sure); } catch { for (const r of sure) if (r.st === "open") try { await go([r]); } catch (e) { say([r], e.message); } }
    // folders it made for its files, when they are empty now
    for (const r of sure) if (!r.b && r.st === "undone") { const x = L.at(id, r.p), fs = require("fs"); for (let d = x && path.dirname(x.abs); d && d.startsWith(x.dir + path.sep); d = path.dirname(d)) try { if (fs.statSync(d).birthtimeMs < r.at - 50) break; fs.rmdirSync(d); } catch { break; } }
    return { back, left };
  }
  const filesSince = async ({ chat, item }) => { const id = typeof chat === "string" ? chat : chat.id; await L.sift(id); return { files: L.numbers(B.book(id), pickOf(id, item, true)) }; };
  const undoSince = ({ chat, item, force }) => first.undo({ id: typeof chat === "string" ? chat : chat.id, item, force, since: true });
  return { ...first, putBack, W, twice, filesSince, undoSince, work, writeAll, loses, UNSURE, plural };
};
