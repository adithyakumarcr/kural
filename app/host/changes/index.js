// What each chat changed, taking it back, and sending it to the team. NOBODY LOSES WORK: in doubt a line is the user's, a question
// comes before anything is written, and what is replaced stays in the blobs.
//
// For the engine (ctx.areas.changes), all async. before and bashBefore throw {why: "copy", message} when Kural
// can't keep what stood there: then the tool must not run. after, bashAfter, turnEnd and recover never throw:
//   before({chat, turn, paths, tool}), after({chat, turn, paths, tool}) -> [paths it changed]     around a file tool, when it really runs
//   after({..., again: true})                                               once more, when his own hooks (a formatter) ran after it
//   bashBefore({chat, turn, cwd, command}) -> token, bashAfter(token) -> [paths it changed]       around a command
//   bashBehind(token) it runs on in the background, planAfter(token) -> {back: [path], left: [{path, t}]}     a command in Plan: what it changed goes back
//   who: "..."  with all of them: an agent of this chat did it (claude/agents.js), agentFiles({chat, turn, who}) -> [[path, add, rem]] is its part
//   turnEnd({chat, turn}) -> {files: [[path, add, rem]]}                    always, also after Stop or an error
//   recover() -> [{chat, turn, files}]                                      answers a crash cut, that have no "files" item
//   filesSince({chat, item}) -> {files}, undoSince({chat, item, force}) -> {files, left}      "Go back to here"
//   place(project, {path, key?, what: "undo" | "keep", force?})             one place in a file, from the editor (places.js); no key: the whole file, keep is then "Viewed" too. It throws refusals
// store.js contents, merge.js lines, book.js the records of a chat, ledger.js who changed what, undo.js, commit.js, forge.js, words.js
const path = require("path"), fs = require("fs"), G = require("./git"), { ops, lines } = require("./merge"), { real } = require("../projects/paths"), { gitPath } = require("../projects/git"), { look: glance } = require("../core/files");
module.exports = (ctx) => {
  const store = require("./store")(ctx.data, () => gitPath()), L = require("./ledger")(ctx, store), U = require("./undo")(ctx, store, L), Q = require("./places")(ctx, store, L, U, (id, path) => viewed({ id, path, on: true })), C = require("./commit")(ctx, store, L, U, require("./forge")(ctx.options?.forge)), { B } = L;
  L.hooks.places = Q.of; ctx.on("bridge:saved", (x) => L.marks(x?.project)); ctx.on("repo:changed", (x) => L.marks(x?.project));      // his own typing moves the places, or makes one his
  /** The folder of the project that this one is in decides; a repository around it counts as the folder. */
  const guard = (dir) => { const real = L.realOf, d = real(dir), l = ctx.S.projects.flatMap((p) => p.repos.map((r) => r.dir)), under = (a, b) => a === b || a.startsWith(b + path.sep), at = l.filter((x) => under(d, real(x))).sort((a, b) => real(b).length - real(a).length)[0]; return at ? ctx.areas.projects.trust(at) === "yes" : l.some((x) => under(real(x), d) && ctx.areas.projects.trust(x) === "yes"); }; G.guards.add(guard);
  const safe = (name, f, none) => async (a) => { try { return await f(a); } catch (e) { ctx.log(`changes.${name}: ${e.stack}`); return none; } };
  const TEXT = 4 << 20, version = (...l) => l.map((s) => (s ? (s.h || s.sig).slice(0, 12) + (s.m & 0o100) : "-")).join(" "), texts = (s) => (s ? store.get(s).toString("utf8") : "");

  // An open page asks changes.of again after everything that can change its answer: every record, his saves, and Git
  const told = new Map(), moves = new Map(), tell = (project) => { if (project) moves.set(project, (moves.get(project) || 0) + 1); if (!project || told.has(project)) return; const t = setTimeout(() => { told.delete(project); if (ctx.S.projects.some((p) => p.id === project)) ctx.emit("changes", { project }); }, 200); t.unref(); told.set(project, t); }, line = B.line;
  B.line = (k, ...a) => { tell(ctx.S.chats[k.id]?.project); return line(k, ...a); }; ctx.on("repo:changed", (x) => tell(x?.project)); ctx.on("bridge:saved", (x) => tell(x?.project));

  // He put a chat in Done on the Board: a message or a change since then opens it again. Both end in an answer
  ctx.on("chat:idle", (id) => { if (ctx.S.chats[id]?.closed) ctx.chats.set(id, { closed: false }); });

  // The chat he has open says at its answers and on the Board what the records and the files say, also after his own edits
  const looks = new Map(), fresh = (project, ms = 0) => {
    clearTimeout(looks.get(project)); const t = setTimeout(() => { looks.delete(project); const id = ctx.S.projects.find((p) => p.id === project)?.lastChat; if (ctx.S.chats[id]?.project === project && ctx.S.chats[id].status !== "run") of({ id }).catch((e) => e.why === "gone" || ctx.log(`changes: ${e.message}`)); }, ms); t.unref(); looks.set(project, t);
  }, opened = new Map(), shut = new Set(ctx.S.projects.filter((p) => p.closed).map((p) => p.id));      // shut: closed projects, nobody reads their folders
  L.hooks.fresh = fresh; ctx.on("bridge:saved", (x) => x?.project && fresh(x.project, 400)); ctx.on("state", (key) => { if (key === "projects") for (const p of ctx.S.projects) if (p.closed) { opened.delete(p.id); shut.add(p.id); } else if (shut.delete(p.id)) { opened.set(p.id, p.lastChat); moved(p.id); } else if (opened.get(p.id) !== p.lastChat) { opened.set(p.id, p.lastChat); fresh(p.id, 100); } });
  /** Git moved under the chats: the answers, the Board, the marks in Code and an open page say what stands there now, whether Changes is open or not. */
  const moved = (project) => L.alone(`git ${project}`, async () => {
    const l = B.all().filter((k) => ctx.S.chats[k.id]?.project === project && ctx.S.chats[k.id].status !== "run" && L.openRecs(k).length).map((k) => k.id); await L.hooks.settleAll(l); for (const id of l) if (B.alive(id)) { await L.did(id); await L.items(id); }
  }).catch((e) => ctx.log(`git: ${e.message}`)).then(() => { L.marks(project); tell(project); fresh(project); }), eyes = require("./watch")(ctx, moved);
  /** An answer that changed nothing in a chat whose work is committed: it stays what it was, "pushed", and in Done on the Board. */
  ctx.on("chat:idle", async (id) => { try { if (!ctx.S.chats[id]) return; await of({ id }); const c = ctx.S.chats[id], l = ctx.chats.get(id)?.items.findLast((i) => i.k === "prs")?.list; if (c && l && !c.did && !c.cut && !c.sub) C.sub(id, l); } catch (e) { if (e.why !== "gone") ctx.log(`idle: ${e.message}`); } });

  /** The files of a chat for the page. One look at a chat at a time, and one that waits for all who ask meanwhile. An Undo in between goes first, and then it looks again. */
  const asks = new Map(), AGAIN = {}, calm = async () => { if (await L.calm()) throw AGAIN; }; function of({ id }) {
    const q = asks.get(id) || asks.set(id, {}).get(id), nil = () => {}, go = () => { q.next = null; const p = look(id).finally(() => { if (!q.next) asks.delete(id); q.on = null; }); return (q.on = p); }; return q.next || (q.on ? (q.next = q.on.then(nil, nil).then(go)) : go());
  }
  async function look(id) { for (;;) try { return await B.still(id, () => glance(() => look1({ id }))); } catch (e) { if (e !== AGAIN) throw e; } }
  /**
   * For a page that is opened (soon): what is known already, at once, and the whole answer right after. With hundreds of files a look takes seconds, and he sees nothing until then.
   * soon: true: the last answer, and nothing was said to be different since. part: n: the files that were looked at until now, of n. Each of them is right as it stands there; whether it
   * can go into a commit is said by the whole answer only.
   */
  const lasts = new Map(), parts = new Map(), stand = (id) => [B.turn, ctx.chats.gen, moves.get(ctx.S.chats[id]?.project) || 0].join(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let opens = 0; L.hooks.page = async () => { for (const end = Date.now() + 5000; opens > Date.now() - 1000 && Date.now() < end;) await wait(50); };
  async function soon(id) {
    opens = Date.now();
    ctx.chats.need(id); const good = () => { const l = lasts.get(id); return l?.at === stand(id) ? { ...l.v, soon: true } : null; }, had = good(); if (had) return had;
    let v = null, p = parts.get(id), go = () => { of({ id }).then((x) => { v = { ...x }; }, (e) => { v = { e }; }); }; if (!p || p.at !== stand(id)) { p = { files: [], n: 0, at: stand(id), first: [] }; parts.set(id, p); await glance(() => quick(id, p)).catch(() => {}); if (p.first.length) { go(); p.job = glance(() => early(id, p)).catch(() => {}); return { files: p.first, mine: [], left: [], part: p.n }; } p.job = glance(() => early(id, p)).catch(() => {}); }
    go(); const n = p.files.length, t = Date.now(); while (!v && Date.now() < t + 1500 && (p.files.length < 2 * n + 30 || Date.now() < t + 300)) await wait(30); if (v) parts.delete(id); if (v?.e) throw v.e; return v || { files: p.files.length < p.first.length ? p.first : [...p.files], mine: [], left: [], part: p.n };
  }
  /** The first screenful of very many, before Git and the other chats are asked: files that stand exactly as this chat left them, on the commit it wrote them on, and that nobody else wrote in. Nothing can be different about those. */
  async function quick(id, p) {
    const k = B.book(id), all = L.openOf(k), l = []; if (all.size < 60) return; p.n = all.size; for (const [path, steps] of [...all].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 300)) {
      if (l.length >= 60) break; const x = L.at(id, path), t = x && L.tell(x.abs), recs = steps.flatMap((s) => s.recs); if (!x || t.length !== 1 || t[0].moves.length || steps.length !== 1 || t[0].recs.some((r) => !recs.includes(r) || r.of || r.pl || r.u)) continue;
      const g = await G.where(x.dir).catch(() => null), head = g && await G.head(x.dir); if (!head || recs.some((r) => r.hd !== head)) continue; const now = await store.snap(x.abs).catch(() => null); if (now && store.same(now, recs.at(-1).a)) l.push([path, steps, x]);
    }
    await L.ahead(l.map(([, , x]) => x)); for (const [path, steps] of l) { const f = await one(id, k, path, steps, new Map()); if (f) p.first.push(f); }
  }
  async function early(id, p) {
    await calm(); await L.hooks.settle(id); const stays = await L.hooks.stays(id), k = B.book(id), l = [...L.openOf(k)].sort((a, b) => (a[0] < b[0] ? -1 : 1)); p.n = l.length; for (const [path, steps] of l) { if (await calm() || !B.alive(id)) { p.at = ""; return; } const f = await one(id, k, path, steps, stays); if (f) p.files.push(f); }
  }
  /** One file of a chat as the page shows it, or null: nothing of the chat is in it now. */
  async function one(id, k, path, steps, stays) {
    const x = L.at(id, path); if (!x || await L.away(id, path)) return null; const { now, before, after, his, went } = await L.view(id, path, steps); if (store.same(before, after) && !stays.has(path)) return null;     // he took it out himself
    const [add, rem] = L.diffOf(before, after), n = steps.at(-1).recs.at(-1).n, u = steps.flatMap((s) => s.recs).find((r) => r.u); return { path, add, rem, isNew: !steps[0].b, gone: !now, viewed: (k.viewed[path] || 0) > n, undone: false, also: L.others(id, x.abs).map((o) => L.meta(o.k.id).title), binary: !!(now?.b || before?.b), big: !!(now?.x || before?.x), his, ...(went ? { went } : {}), v: version(before, after), ...(stays.has(path) ? { out: stays.get(path) } : u ? { why: U.UNSURE[u.u](path) } : {}) };
  }
  async function look1({ id }) {
    ctx.chats.need(id); const at = stand(id); await calm(); await L.hooks.settle(id); await parts.get(id)?.job; /* what it found needn't be found again */ await calm(); const k = B.book(id), files = [], stays = await L.hooks.stays(id), waits = await L.hooks.waits(id, stays);
    for (const [path, steps] of L.openOf(k)) { await calm(); const f = await one(id, k, path, steps, stays), w = f && !f.out && waits.get(path); if (w) { delete f.why; f.wait = w.t; f.waitFor = w.by; } if (f) files.push(f); }
    // a change of this chat that stands there, that Git calls changed and that is in no list: it is said, whatever the reason is (tester 6C3)
    for (const p of new Set(k.recs.filter((r) => r.st === "open" && !r.u).map((r) => r.p))) {
      const x = !files.some((f) => f.path === p) && L.at(id, p); if (!x || await L.away(id, p)) continue; const r = k.recs.filter((r) => r.st === "open" && r.p === p && !L.isShut(x.abs, r.n)), g = r.length && await G.where(x.dir).catch(() => null); if (!g) continue; const git = await L.inGit(x.dir, await G.head(x.dir), g.pre + x.sub).catch(() => null), now = await store.snap(x.abs).catch(() => undefined);
      if (now === undefined || now?.d || store.same(git, now) || !(now ? U.W.left(x.abs, id, [{ recs: r }], git, now) : git && !r.at(-1).a)) continue; const [add, rem] = L.diffOf(git, now); files.push({ path: p, add, rem, isNew: !git, gone: !now, viewed: false, undone: false, also: [], binary: false, big: false, his: false, v: version(git, now), out: `Kural can’t tell which lines of ${L.base(p)} are from this chat. Commit it in Source Control.` });
    }
    const last = Math.max(0, ...k.recs.filter((r) => r.st !== "undone").map((r) => r.n), ...k.commits.map((c) => c.id)); for (const u of k.undos) if (u.st === "done" && u.u > last) for (const f of u.files) if (!files.some((x) => x.path === f.p) && L.at(id, f.p)) { const [add, rem] = L.diffOf(f.to, f.from); files.push({ path: f.p, add, rem, isNew: !f.to, gone: !f.from, viewed: false, undone: true, also: [], binary: !!(f.to?.b || f.from?.b), big: false, his: false, v: version(f.to, f.from) }); }
    await calm(); await L.did(id, files.filter((f) => !f.undone && !f.out).map((f) => f.path)); await L.items(id); const abs = files.slice(0, 300).map((f) => L.at(id, f.path)?.abs).filter(Boolean); if (watched?.id !== id || watched.files.join() !== abs.join()) watched = { id, project: ctx.S.chats[id]?.project, files: abs }; files.sort((a, b) => (a.path < b.path ? -1 : 1)); const v = { files, ...(await mine(id)) }; lasts.delete(id); lasts.set(id, { at, v }); if (lasts.size > 20) lasts.delete(lasts.keys().next().value); return v;
  }
  /** Is this file, which Git calls changed, in the list of no chat and in no commit of one? Then it is in his, whoever wrote it: nothing is in nobody's list (tester 6C3). */
  async function nobody(id, p, abs, dir, sub, now, git) {
    const plus = L.added(git, now).filter((x) => x.trim()), minus = L.added(now, git).filter((x) => x.trim()), has = new Set(), off = new Set(); let some = false; for (const { k, recs } of L.tell(abs)) for (const q of new Set(recs.filter((r) => r.st === "open" || r.st === "done").map((r) => r.p))) {
      const steps = L.openOf(k, (r) => r.p === q).get(q); if (steps) { const v = await L.view(k.id, q, steps); if (!store.same(v.before, v.after)) return false; }
      for (const c of new Set(k.recs.filter((r) => r.st === "done" && r.p === q && r.c).map((r) => r.c))) { const s = await L.inGit(dir, c, sub).catch(() => null); if (store.same(s, now)) return false; if (!s || !now) continue; some = true; const T = new Set(L.textOf(s)); T.forEach((x) => has.add(x)); minus.forEach((x) => T.has(x) || off.add(x)); }
    } return !(some && plus.every((x) => has.has(x)) && minus.every((x) => off.has(x)));
  }
  /** What he changed himself: everything Git calls changed that is not explained by the lines of chats. left: of chats he deleted since, their lines are still there. */
  async function mine(id) {
    const out = [], left = []; await Promise.all((L.projectOf(id)?.repos || []).map(async (r) => {
      const dir = real(r.dir), g = await G.where(dir).catch(() => null); if (!g) return; const head = await G.head(dir), known = { has: (abs) => L.tell(abs).some(({ recs }) => recs.some((x) => x.st === "open" || x.st === "done")) }, inside = new Map();
      for (const sub of (await G.changed(dir, g.pre)).slice(0, 2000)) {
        await calm(); const abs = path.join(dir, sub), p = `${r.id}/${sub}`, recs = known.has(abs) ? await openIn(dir, head, abs, inside) : [], old = L.past(abs), dead = (await L.buried(id, p)).flatMap((x) => x.recs), git = recs.length || old.length || dead.length ? await L.inGit(dir, head, g.pre + sub) : null; let was = recs.length || old.length || dead.length ? await store.snap(abs).catch(() => null) : null;
        if ([git, was].every((s) => !s || U.W.plain(s)) && (recs.length || old.length) && !dead.length) { if (await U.W.his({ abs, dir, sub }, git, was) || await nobody(id, p, abs, dir, g.pre + sub, was, git)) out.push(p); continue; }
        if (recs.length) { was = (await L.without(L.steps(recs), was, "theirs")).to; if (store.same(was, git)) continue; } if (old.length) { const w = await L.without(old, was, "ours"); if (!w.clash) was = w.to; if (store.same(was, git)) continue; }
        if (dead.length && store.same((await L.without(L.steps(dead), was, "theirs")).to, git)) { left.push(p); continue; } out.push(p);
      }
    })); return { mine: out.sort(), left: left.sort() };
  }
  async function diff({ id, path, mine }) {
    ctx.chats.need(id); if (mine) return show(id, path, await hisOwn(id, path)); const k = B.book(id), steps = L.openOf(k).get(path), x = L.at(id, path); if (!x) throw ctx.no("gone", "This file is not in the project any more."); let was, now;
    if (steps) { const v = await L.view(id, path, steps); was = v.before; now = v.after; shown.set(`${id} ${path}`, hunks(was, now)); } else { const f = k.undos.filter((u) => u.st === "done").flatMap((u) => u.files).findLast((f) => f.p === path); if (!f && k.recs.some((r) => r.st === "open" && r.p === path)) return show(id, path, await hisOwn(id, path)); if (!f) throw ctx.no("gone", "This chat has no open changes in this file."); was = f.to; now = f.from; } return show(id, path, [was, now]);
  }
  // What the page showed him last of a file, as the lines that go out and come in. A commit that would take others doesn't happen (4C4)
  const shown = new Map(), hunks = (a, b) => { const t = (s) => (s && !s.x && !s.b && !s.l ? lines(store.text(s)) : null), A = a ? t(a) : [], C = b ? t(b) : []; return A && C ? JSON.stringify(ops(A, C).map((o) => [A.slice(o.s, o.e), o.l])) : version(a, b); };
  /** The files of these repositories that are others now than he saw them. They are told once: he looks at them again, then he can commit. */
  L.hooks.seen = async (id, repos) => {
    const out = [], no = await L.hooks.stays(id), wait = await L.hooks.waits(id, no); for (const [p, steps] of L.openOf(B.book(id))) { const key = `${id} ${p}`; if (!repos.includes(p.split("/")[0]) || !shown.has(key) || no.has(p) || wait.has(p)) continue; const v = await L.view(id, p, steps); if (hunks(v.before, v.after) !== shown.get(key)) { shown.delete(key); out.push(p); } } if (out.length) tell(ctx.S.chats[id]?.project); return out;
  };
  // The files of the chat whose changes were asked for last: another program can write there, and no editor tells us
  let watched = null; const watcher = setInterval(async () => {
    const w = watched; if (!w || w.busy) return; w.busy = true; try { const sig = (await Promise.all(w.files.map((f) => fs.promises.lstat(f, { bigint: true }).then((s) => `${s.ino} ${s.size} ${s.mtimeNs}`, () => "-")))).join("|"); if (w.sig !== undefined && w.sig !== sig) tell(w.project); w.sig = sig; } finally { w.busy = false; }
  }, 1000); watcher.unref();
  function show(id, path, [was, now]) {
    const secret = ctx.areas.projects.secret?.(L.projectOf(id).id, path), big = !!(was?.x || now?.x) || (was?.z || 0) + (now?.z || 0) > TEXT, binary = !!(was?.b || now?.b), no = big || binary || secret; return { path, before: no ? "" : texts(was), after: no ? "" : texts(now), isNew: !was, gone: !now, binary, big, ...(secret ? { secret: true } : {}) };
  }
  /** His own lines in a file: from what Git has to what stands there without the open lines of all chats. */
  async function hisOwn(id, path) {
    const x = L.at(id, path); if (!x) throw ctx.no("gone", "This file is not in the project any more."); const g = await G.where(x.dir).catch(() => null); if (!g) throw ctx.no("gone", "This folder is not in Git."); const head = await G.head(x.dir), recs = await openIn(x.dir, head, x.abs, new Map()), now = await store.snap(x.abs).catch(() => null);
    return [await L.inGit(x.dir, head, g.pre + x.sub), recs.length ? await L.sweep(x.abs, now, (await L.without(L.steps(recs), now, "theirs")).to) : now];
  }
  /** The records of all chats in a file that explain why it differs from Git: open, or committed on a branch he doesn't stand on. */
  async function openIn(dir, head, abs, inside) {
    const recs = []; for (const { k, recs: l } of L.tell(abs)) for (const x of l) if ((x.st === "open" || x.st === "done") && !L.isShut(abs, x.n)) { if (x.st === "done") { if (!inside.has(x.c)) inside.set(x.c, await G.inside(dir, x.c, head)); if (inside.get(x.c)) continue; if (k.recs.some((y) => y.c === x.c && y.p === x.p && (y.pl || y.of) && L.isShut(abs, y.n))) continue; } recs.push(x); } return recs;      // that commit holds it without a place he had undone; now that stands here again, by his hand
  }
  function viewed({ id, path, on }) { ctx.chats.need(id); const k = B.book(id), recs = L.openRecs(k, path); B.line(k, { k: "v", p: path, on, n: B.next() }); if (on && recs.some((r) => r.u)) B.line(k, { k: "ok", recs: recs.map((r) => r.r) }); return {}; }

  // ---------- notes on lines
  function note({ id, note: n }) {
    const c = ctx.chats.need(id), t = String(n.t || "").trim(), key = n.id || ctx.chats.uid("n"), l = c.notes.filter((x) => x.id !== key), i = c.notes.findIndex((x) => x.id === key), x = { id: key, path: String(n.path || ""), line: +n.line || 0, old: !!n.old, t: t.slice(0, 8000), ...(typeof n.code === "string" ? { code: n.code.slice(0, 400) } : {}) }; if (t && !L.at(id, x.path)) throw ctx.no("path", "This file is not in the project."); if (t) l.splice(i < 0 ? l.length : i, 0, x); ctx.chats.set(id, { notes: l }); return { id: key };
  }
  /** The notes as one message in the chat. Which code sends it is the engine's business. */
  const say = (id, text) => { const f = ctx.areas.claude?.send || ctx.areas.claude?.handlers?.["chat.send"]; if (!f) throw ctx.no("later", "The chat can’t take messages yet."); return f({ id, text, chips: [], keep: true }); };
  async function sendNotes({ id }) {
    const c = ctx.chats.need(id), l = c.notes.filter((n) => !n.sent); if (!l.length) throw ctx.no("none", "There are no notes."); const text = l.map((n) => `${n.path} L${n.line}${n.old ? " (a line you took out)" : ""}${n.code ? `\n> ${n.code}` : ""}\n${n.t}`).join("\n\n");
    const r = await say(id, text); if (r?.ok === false) throw ctx.no(r.why || "error", r.t || "The notes were not sent."); const gone = new Set(l.map((n) => n.id)); ctx.chats.set(id, { notes: ctx.chats.get(id).notes.filter((n) => !gone.has(n.id)) }); return {};
  }

  return {
    ledger: L, rested: L.rested,      // for the tests
    before: L.before, after: safe("after", L.after), bashBefore: L.bashBefore, bashAfter: safe("bashAfter", (t) => L.bashAfter(t)), bashBehind: L.bashBehind,
    planAfter: safe("planAfter", async (t) => { let v = { back: [], left: [] }; await L.bashAfter(t, async (id, recs) => { v = await U.putBack(id, recs); }); return v; }), turnEnd: safe("turnEnd", L.turnEnd, { files: [] }), agentFiles: safe("agentFiles", L.agentFiles, []), recover: safe("recover", L.recover, []), filesSince: U.filesSince, undoSince: U.undoSince, place: Q.place, marks: L.marks,
    /** Commits a repository of the project is known to have, from the records of its chats: is a folder he shows us the same one? */
    commitsOf: (project, repo) => [...new Set(B.all().filter((k) => L.meta(k.id)?.project === project).flatMap((k) => k.recs.filter((r) => r.hd && r.p.startsWith(`${repo}/`)).map((r) => r.hd).reverse()))],
    /** What this folder doesn't have although the chats of the project know it from this repository: "feature/x isn’t", or "". */
    async lacks(project, repo, dir) {
      const has = async (c) => !!(await G.tip(dir, c)), brs = new Set(); let some = false;
      for (const k of B.all()) { if (L.meta(k.id)?.project !== project) continue; for (const c of k.commits) if (c.st === "done" && c.repo === repo && !(await has(c.hash))) c.br ? brs.add(c.br) : (some = true); const open = k.recs.filter((r) => r.st === "open" && r.hd && r.p.startsWith(`${repo}/`)); if (open.length && !(await has(open.at(-1).hd))) some = true; }
      const [one, ...more] = brs, rest = more.length ? ` and ${more.length} more ${more.length > 1 ? "branches" : "branch"}` : ""; let old = false; for (const b of brs) old ||= !!(await G.tip(dir, `refs/heads/${b}`) || await G.tip(dir, `refs/remotes/origin/${b}`));      // the branch is there, without its last commits
      return one ? (old ? `Commits of ${one}${rest} aren’t` : `${one}${rest ? `${rest} aren’t` : " isn’t"}`) : some ? "Commits that the chats build on aren’t" : "";
    },
    handlers: { "changes.of": (a) => (a.soon ? soon(a.id) : of(a)), "changes.diff": (a) => B.still(a.id, () => diff(a)), "changes.undo": ({ id, paths, item, force }) => U.undo({ id, paths, item, force }), "changes.redo": U.redo, "changes.viewed": viewed, "changes.note": note, "changes.sendNotes": sendNotes, ...C.handlers },
    async start() { await L.recover(); }, stop() { clearInterval(watcher); eyes.stop(); G.guards.delete(guard); for (const t of [...told.values(), ...looks.values()]) clearTimeout(t); L.stop(); C.stop(); },
  };
};
