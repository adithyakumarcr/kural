// Commit, push and pull request for the lines of ONE chat. A commit is built beside the user's files: today's content is never
// read into it, only (the branch's own content) + (the chat's steps). His files are not touched, his index only gets the new
// base for these files. The branch moves with its old value in hand, so nobody's commit can be lost.
const { look: glance } = require("../core/files");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), G = require("./git"), files = require("../core/files"), W = require("./words"), { real } = require("../projects/paths"), { gitPath, noGit } = require("../projects/git"), { isSecret } = require("../core/secrets"), { settled } = require("../core/path");
const PROTECTED = new Set(["main", "master"]), TEN = 600000, ZERO = "0".repeat(40), NO_HOOKS = ["-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`];

module.exports = (ctx, store, L, U, forge) => {
  const { B } = L, s_ = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, running = path.join(ctx.data, "commit.json"), tail = (t, n = 12) => t.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").split(/\r?\n/).filter((l) => l.trim()).slice(-n);
  const no = (why, t, more) => ctx.no(why, t, more), dirOf = (id, repo) => { const r = L.projectOf(id)?.repos.find((x) => x.id === repo); return r && !r.missing && fs.existsSync(r.dir) ? L.realOf(r.dir) : ""; };
  const chatsIn = (dir, but) => B.all().filter((k) => k.id !== but && [...L.openOf(k).keys()].some((p) => L.at(k.id, p)?.dir === dir)), isMain = (b, m) => b === m || PROTECTED.has(b);
  /** The other chat whose branch Kural made in this repository. */
  const madeHere = (dir, b, but) => B.all().find((k) => k.id !== but && Object.entries(k.stood).some(([r, x]) => x?.made && x.name === b && dirOf(k.id, r) === dir));

  // ---------- the branch of a chat: with its first change, the same name in every repository
  async function freeName(id, name) {
    const taken = new Set(Object.values(ctx.S.chats).filter((c) => c.id !== id && c.project === ctx.S.chats[id].project && c.branch).map((c) => c.branch));
    for (const r of L.projectOf(id).repos) { const dir = dirOf(id, r.id); if (dir) for (const l of (await G.maybe(dir, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes"])).split("\n")) if (l) taken.add(l.replace(/^refs\/(heads|remotes\/[^/]+)\//, "")); }
    let n = name, i = 2; while ([...taken].some((t) => t === n || t.startsWith(n + "/") || n.startsWith(t + "/"))) n = `${name}-${i++}`; return n;
  }
  const saidIn = (id) => ctx.chats.get(id)?.items.findLast((i) => i.k === "me" && !i.wait && (i.t || "").trim().split(/\s+/).length > 2)?.t || "";
  const D = require("./describe")(ctx, store, L, {
    async log(id, repo) { const dir = dirOf(id, repo); return dir ? subjects(dir) : []; },
    async files(id) { const no = await L.hooks.stays(id), out = {}; for (const [p, t] of await L.hooks.waits(id, no)) no.set(p, t); for (const [repo, { paths }] of Object.entries(byRepo(id))) { const l = [...paths].filter(([p]) => !no.has(p)); if (l.length) out[repo] = new Map(l); } return out; },
    async told(id, d) { if (d.branch) await L.alone(`branch ${ctx.S.chats[id]?.project}`, () => better(id, d.branch)).catch((e) => ctx.log(`branch: ${e.message}`)); if (ctx.S.chats[id]) ctx.emit("changes", { project: ctx.S.chats[id].project }); },      // an open commit page asks for its plan again
  });
  const subjects = async (dir) => (await G.maybe(dir, ["log", "-30", "--no-merges", "--format=%s"])).split("\n").filter(Boolean);
  /** The branches of this chat that are still only a name of ours: made by Kural, empty, not on a server, nobody else on them. null: there is something else, the name stays. */
  async function ours(id) {
    const k = B.book(id), c = ctx.S.chats[id], l = Object.entries(k.stood).filter(([, x]) => x?.made && x.name === c?.branch); if (!l.length || k.commits.length || k.named || Object.values(ctx.S.chats).some((x) => x.id !== id && x.project === c.project && x.branch === c.branch)) return null;
    for (const [repo, x] of l) { const dir = dirOf(id, repo); if (!dir || !G.trusted(dir) || await G.tip(dir, `refs/heads/${x.name}`) !== x.at || await G.maybe(dir, ["for-each-ref", `refs/remotes/*/${x.name}`])) return null; } return l;
  }
  /** The branch gets the name of the change, once: from the first change on it had one from his words. */
  async function better(id, want) { const l = await ours(id), k = B.book(id); if (!l) return; B.line(k, { k: "nm" }); if (want === ctx.S.chats[id].branch) return; const name = await freeName(id, want), before = ctx.S.chats[id].branch; /* everywhere or nowhere: the chat has one branch */ for (const [repo] of l) await rename(k, repo, dirOf(id, repo), name); if (l.every(([repo]) => k.stood[repo].name === name)) return ctx.chats.set(id, { branch: name }); for (const [repo] of l) await rename(k, repo, dirOf(id, repo), before); }
  ctx.on("chat:idle", async (id) => { try { if (ctx.S.chats[id]?.did && await ours(id)) await D.of(id); } catch (e) { if (B.alive(id)) ctx.log(`describe: ${e.message}`); } });
  const nameOf = async (id) => ctx.S.chats[id].branch || freeName(id, W.branchName(saidIn(id), ctx.S.chats[id].title));
  const stands = new Set();
  L.hooks.first = (id, repo) => L.alone(`branch ${ctx.S.chats[id]?.project}`, async () => {
    const key = `${id} ${repo}`; if (stands.has(key)) return; const dir = dirOf(id, repo), g = dir && await G.where(dir); if (!g) return; stands.add(key); try {
    const k = B.book(id), h = await G.branch(dir), m = await G.main(dir), set = (b) => { if (ctx.S.chats[id].branch !== b) ctx.chats.set(id, { branch: b }); }; if (h && h === ctx.S.chats[id].branch) return;
    if (h && !isMain(h, m) && !madeHere(dir, h, id)) { if (!ctx.S.chats[id].branch) set(h); B.line(k, { k: "st", repo, br: { name: h } }); return; }   // he stands on a branch of his own: the work goes there
    // A stash, a pull or a switch changes files too, but nothing of it waits for a commit: he asked for that branch, so he stays on it (29 Dec 2026)
    if (h) { const now = new Set(await G.changed(dir, g.pre)); if (![...L.openOf(k).keys()].some((p) => { const x = L.at(id, p); return x?.repo === repo && now.has(x.sub); })) { stands.delete(key); return; } }
    const name = await nameOf(id); set(name); if (!h || G.middle(g.gitDir) || chatsIn(dir, id).length || await G.tip(dir, `refs/heads/${name}`)) return;
    const from = await G.head(dir), r = await G.run(dir, [...NO_HOOKS, "switch", "-q", "-c", name]); if (r.code) return ctx.log(`branch ${name} in ${repo}: ${r.err.trim()}`); B.over(k, { k: "st", repo, br: { name, made: true, from: h, at: from } });
    } catch (e) { stands.delete(key); throw e; }
  });

  // ---------- what a commit would hold
  /** A repository of its own between the project's repository and the file (a clone inside it, a submodule): the nearest .git counts.
      The file never goes into the outer one. */
  const inner = ({ dir, abs }) => { for (let d = path.dirname(abs); d.length > dir.length; d = path.dirname(d)) if (fs.existsSync(path.join(d, ".git"))) return d; return ""; };
  /** Files of a chat by repository: {repo: {paths: Map path -> steps, left: [{path, t}]}}. left: we are not sure whose lines these are. */
  function byRepo(id, only) {
    const out = {}; for (const [p, steps] of L.openOf(B.book(id))) { const x = L.at(id, p); if (!x || (only && !only.includes(x.repo))) continue; const o = (out[x.repo] ||= { paths: new Map(), left: [] }), u = steps.flatMap((s) => s.recs).find((r) => r.u); u ? o.left.push({ path: p, t: `${U.UNSURE[u.u](p)} Look at it and mark it as viewed.` }) : o.paths.set(p, steps); } return out;
  }
  /** Which of these files never go into a commit of this repository, and why: Map path -> reason. They stay in Changes and can be undone, but nothing waits for them. */
  async function stays(id, dir, g, l) {
    const m = new Map(), rest = [], sub = (p) => g.pre + L.at(id, p).sub; for (const p of l) inner(L.at(id, p)) ? m.set(p, `${L.base(p)} is in a repository of its own. Commit it there.`) : rest.push(p);
    const links = await G.inLinks(dir, await G.head(dir), rest.map(sub)), { fresh, ignored } = await G.strange(g.top, rest.map(sub).filter((s) => !links.has(s)));
    for (const p of rest) { const s = sub(p); if (links.has(s)) m.set(p, `${L.base(p)} is in a submodule that is not set up here.`); else if (ignored.has(s)) m.set(p, `Git ignores ${L.base(p)}, so it stays on this computer.`); else if (fresh.has(s) && isSecret(s)) m.set(p, `${L.base(p)} can hold keys or passwords, so it stays on this computer.`); }
    const hd = await G.head(dir), all = L.openOf(B.book(id)), moved = new Set(await G.changed(dir, g.pre).catch(() => [])); for (const p of rest) if (!m.has(p) && all.has(p) && !moved.has(L.at(id, p).sub)) try { const t = await nothing(id, p, all.get(p), dir, hd, sub(p)); if (t && !(await blind(id, p, all.get(p)))) m.set(p, t); } catch (e) { ctx.log(`changes ${p}: ${e.message}`); }
    // the last look: the review would show nothing, and lines that only this chat wrote stand there and are in no Git. Then it is said, never left out
    const head = await G.head(dir), open = L.openOf(B.book(id)); for (const p of rest) if (!m.has(p) && open.has(p)) try { if (await blind(id, p, open.get(p)) && U.W.left(L.at(id, p).abs, id, open.get(p), await L.inGit(dir, head, sub(p)).catch(() => null), await store.snap(L.at(id, p).abs).catch(() => null))) m.set(p, `Lines of this chat stand in ${L.base(p)}, and Kural can’t tell them apart from the others. Commit it in Source Control.`); } catch (e) { ctx.log(`changes ${p}: ${e.message}`); }
    return m;
  }
  /** Why Git has nothing to take from this file, or "": it was never in Git and is gone, or it stands there as Git has it (tester 7C2). */
  async function nothing(id, p, steps, dir, head, sub) {
    const { abs } = L.at(id, p), now = await store.snap(abs).catch(() => undefined); if (now === undefined || now?.d || (!now && !steps[0].b)) return ""; const at = (c) => (c ? L.inGit(dir, c, sub).catch(() => undefined) : null);
    if (!store.same(await at(head), now)) return ""; const base = await L.hooks.base(id, dir); if (base !== head && !store.same(await at(base), now)) return ""; if (now) return L.others(id, abs).length ? "" : `${L.base(p)} is in Git like this already.`;      // it turned back the lines of another chat: that one goes first
    for (const c of new Set(L.tell(abs).flatMap(({ recs }) => recs.filter((r) => r.st === "done" && r.c).map((r) => r.c)))) if (await at(c)) return "";      // on the branch of another chat it is in Git
    return `${L.base(p)} was not in Git, so there is nothing to commit. Undo brings it back.`;
  }
  const blind = async (id, p, steps) => { const v = await L.view(id, p, steps); return store.same(v.before, v.after); };
  /** Of all open files of a chat. */
  L.hooks.stays = async (id) => {
    const by = {}, m = new Map(); for (const p of L.openOf(B.book(id)).keys()) { const x = L.at(id, p); if (x) (by[x.repo] ||= { dir: x.dir, l: [] }).l.push(p); }
    await Promise.all(Object.values(by).map(async ({ dir, l }) => { const g = await G.where(dir).catch(() => null); if (g) for (const [p, t] of await stays(id, dir, g, l).catch((e) => { if (B.alive(id)) ctx.log(`changes: ${e.message}`); return []; })) m.set(p, t); })); return m;
  };
  /** Which open files can't go into the next commit yet, and why: Map path -> {t: sentence, by: the chat that goes first, or ""}. no: those that never do (stays). */
  L.hooks.waits = async (id, no) => {
    const m = new Map(), branch = await nextName(id); await Promise.all(Object.entries(byRepo(id)).map(async ([repo, { paths }]) => { const dir = dirOf(id, repo), g = dir && await G.where(dir).catch(() => null); if (!g || G.middle(g.gitDir)) return; for (const p of no.keys()) paths.delete(p); try { if (!paths.size) return; const t = await target(id, dir, g, branch, paths); begins.set(`${id} ${dir}`, { parent: t.parent, at: await standing(dir, branch) }); for (const x of [...(await rings(id, t.wait)), ...goneOf(t.gone, id)]) m.set(x.path, { t: x.t, by: x.by || "" }); } catch (e) { if (B.alive(id)) ctx.log(`changes: ${e.message}`); } })); return m;
  };
  /** Two chats that changed lines of each other in a file: neither can go first, and sending him from one to the other helps nobody. The same with a chat that has nothing left there itself. wait: what build says. */
  async function rings(id, wait) {
    const known = new Map(), of = async (k) => { const m = new Map(), name = await nextName(k); for (const repo of Object.keys(byRepo(k))) { const dir = dirOf(k, repo), g = dir && await G.where(dir).catch(() => null), o = g && !G.middle(g.gitDir) && await sorted(k, repo, dir, g); if (o && o.paths.size) for (const w of (await target(k, dir, g, name, o.paths)).wait) m.set(L.at(k, w.path).abs, { by: w.by, out: !w.by && /Source Control/.test(w.t) }); } return m; };
    return Promise.all(wait.map(async (w) => { const abs = w.by && L.at(id, w.path).abs, way = [id]; let k = w.by; while (k && !way.includes(k)) { way.push(k); if (!known.has(k)) known.set(k, of(k).catch((e) => { if (B.alive(k)) throw e; return new Map(); })); k = (await known.get(k)).get(abs)?.by; } if (!w.by) return w; if ((await known.get(w.by))?.get(abs)?.out) return { path: w.path, t: `${L.base(w.path)} builds on ${named(w.by)}, and Kural can’t commit it there. Commit it in Source Control.` }; const first = B.book(w.by), q = [...L.openOf(first).keys()].find((p) => L.at(w.by, p)?.abs === abs), stuck = k === id ? way.slice(1) : q && (await blind(w.by, q, L.openOf(first).get(q))) ? [w.by] : !known.has(w.by) || (await known.get(w.by)).has(abs) || (q && !(await blank(first, q))) ? null : [w.by]; return stuck ? { path: w.path, t: `${L.base(w.path)}: this chat and ${stuck.map(named).join(" and ")} changed the same lines, and Kural can’t tell them apart. Commit it in Source Control.` } : w; }));
  }
  /** byRepo for one repository, after a look at Git: what never goes in doesn't get in the way of the rest. */
  async function sorted(id, repo, dir, g) {
    await L.sift(id);
    const o = byRepo(id, [repo])[repo]; if (!o) return null; for (const [p, t] of await stays(id, dir, g, [...o.paths.keys(), ...o.left.map((x) => x.path)])) { o.paths.delete(p); o.left = [...o.left.filter((x) => x.path !== p), { path: p, t }]; } return o;
  }
  /** Files of the chat that are not on the disk any more although it did not delete them: he renamed or deleted them. Not committed, and not done. */
  const goneOf = (l, id) => l.map((p) => ({ path: p, t: `${L.base(p)} is not there any more.${id ? L.perhaps(L.at(id, p)?.abs) : ""}` })), reasons = (l) => [...new Set(l.map((x) => x.t))].slice(0, 3).join(" ");
  /**
   * The chat's lines on top of a commit: what Changes shows, so a line of Kural he corrected goes in as he left it and one he took
   * out stays out; every other line of his and of other chats stays uncommitted. {list: [{p, sub, abs, from, to}], wait: [{path, t}] files that can't go in yet and why, gone, same: in there already}
   * One that waits holds back nothing else. Changes shows the same (hooks.waits).
   */
  /** Something under the chat's lines is in no commit of this branch and of no chat: his own lines, and which ones, or those of a chat he deleted. */
  async function under(id, p, o, base) {
    const at = L.beneath(base, o.from, o.to, o.now), dead = (await L.buried(id, p)).find((x) => x.recs.length), t = dead ? `changes of “${dead.title}”, a chat you deleted,` : "your own changes"; return `${L.base(p)} builds on ${t} ${dead ? "" : "that are not committed"}${at ? `${dead ? "" : ","} ${at}` : ""}. Commit those first${dead ? " in Source Control" : ""}.`.replace(/ +/g, " ").replace(" .", ".");
  }
  const named = (id) => (ctx.S.chats[id] ? `“${ctx.S.chats[id].title}”` : "a chat you deleted");
  /** Others wrote over everything of this chat, and there is no commit it could go on: it has nothing to commit now, so nobody is sent to it. */
  async function blank(k, p) { const l = L.openOf(k).get(p); if (!l) return true; const v = await L.view(k.id, p, l).catch(() => null); return !!v && store.same(v.before, v.after); }
  /** The chat this file waits for: the last one whose lines it wrote over, and that isn't in this commit yet. {k, c: its commit, if there is one} or null: it stands on something of his own. */
  async function onWhom(id, p, dir, commit, o, steps, from, other) {
    const commitOf = (k, r) => r.st === "done" && k.commits.findLast((x) => x.hash === r.c), b = L.below(id, p, steps, o.now), l0 = [...b.l], seen = new Set();
    for (const { k, rec } of l0) { if (seen.has(rec)) continue; seen.add(rec); const c = commitOf(k, rec); if (!c && await blank(k, rec.p)) { l0.push(...L.below(k.id, rec.p, [{ recs: [rec] }], o.now).l.filter((x) => x.k.id !== id)); continue; } if (!c || !commit || !(await inside(dir, c.hash, commit))) return { k, c }; }
    if (!other && b.his && L.beneath(from, o.from, o.to, o.now)) return null; const last = steps.at(-1).recs.at(-1).n, l = L.others(id, o.abs, ["open", "done"]).filter((x) => x.recs.some((r) => r.n < last)).sort((x, y) => y.recs.at(-1).n - x.recs.at(-1).n), q = other || l.find((x) => x.recs.some((r) => r.st === "open")) || l[0]; if (!q) return null; return { k: q.k, c: !q.recs.some((r) => r.st === "open") && commitOf(q.k, q.recs.at(-1)) };
  }
  /** The lines stand on what this chat committed itself on another branch: not "his own changes", there is nothing he could commit first. */
  async function onSelf(id, p, dir, g, commit, steps) {
    const k = B.book(id); for (const c of k.commits.filter((x) => x.st === "done" && x.recs.some((n) => k.recs.some((r) => r.r === n && r.p === p))).reverse()) { const tip = await G.tip(dir, `refs/heads/${c.br}`); if (tip && await inside(dir, c.hash, tip) && !(commit && await inside(dir, c.hash, commit)) && (await build(id, dir, g, tip, new Map([[p, steps]]), true)).list.length) return c; } return null;
  }
  async function build(id, dir, g, commit, paths, once) {
    const list = [], gone = [], wait = [], same = []; let links = null, stood = null;
    // one file that can't be worked out never stops the others, nor the page (tester 5C2)
    for (const [p, steps] of paths) try {
      await one(p, steps); if (![...list.map((x) => x.p), ...wait.map((x) => x.path), ...gone, ...same].includes(p) && !(await blind(id, p, steps))) wait.push({ path: p, t: `Kural can’t tell exactly which lines of ${L.base(p)} belong into this commit. Commit it in Source Control.` });      // it is in Changes, so it is here too
    } catch (e) { if (e.why || !B.alive(id)) throw e; /* the chat was deleted meanwhile */ ctx.log(`commit ${p}: ${e.stack}`); wait.push({ path: p, t: `Kural can’t work out which lines of ${L.base(p)} are from this chat. Commit it in Source Control.` }); }
    return { list, wait, gone, same };
    async function one(p, steps) {
      const o = await L.own(id, p, steps), { abs, now } = o; let sub = g.pre + L.at(id, p).sub, from = await L.inGit(dir, commit, sub); const was = steps.flatMap((s) => s.recs).find((r) => r.was)?.was, old = was && steps[0].b && !from && now && L.at(id, was); if (old && old.dir === dir && !fs.existsSync(old.abs)) { const s = await L.inGit(dir, commit, g.pre + old.sub); if (s) { from = s; sub = g.pre + old.sub; } }      // he renamed it and hasn't committed that: the chat's lines go in where Git has the file, his new name stays his
      const end = steps.at(-1).a, no = (t, more) => { wait.push({ path: p, t, ...more }); }, hint = now?.x || now?.b ? null : now; let to = from, clash = 0;
      if (!from && !end && !now && steps[0].b) { const h = await G.head(dir); if (h && h !== commit && await L.inGit(dir, h, sub)) { no(`${L.base(p)} is only on ${(await G.branch(dir)) || "the commit you stand on"}, so it can’t be deleted on this branch.`); return; } }      // nothing to delete here is not "committed"
      if (o.err) { no(`${L.base(p)} can’t be read (${o.err}).`); return; } if (!now && end) { gone.push(p); return; }
      if (end?.x || now?.x) { if (!now?.x || now.sig !== end?.sig) { no(`${L.base(p)} is over 10 MB and was changed since. Commit it in Source Control.`); return; } to = end; }
      else if (!end && now) { no(`${L.base(p)} was deleted by this chat and is there again. Commit it in Source Control.`); return; }
      else if ((end?.b || end?.l) && now && !store.same(now, end)) { no(`${L.base(p)} was changed by somebody else since. Commit it in Source Control.`); return; }
      else if (!o.mixed) { if (store.same(o.from, o.to)) { if (!(await L.over(id, p, steps, now))) return; clash = 1; } const isNew = !from && !steps[0].b && o.from; const r = isNew && o.fresh ? { to: o.fresh, clash: 0 } : !o.to || !now || clash ? { to: o.to, clash } : await store.three(o.from, isNew ? store.ofText("", now.m) : from, o.to, { hint, gone: "clash" }); to = r.to; clash = r.clash; if (clash && o.to && !isNew && !store.same(o.from, o.raw)) { const q = await store.three(o.raw, from, o.to, { hint, gone: "clash" }); if (!q.clash) { to = q.to; clash = 0; o.from = o.raw; } } if (!clash) to = L.takeOut(o, from, to); }
      else {
        const r = await L.folded(id, p, steps, now, from); to = r.to; clash = r.clash;
        if (clash || store.same(from, to)) { if (!(await L.stands(steps, now))[1] && (!clash || await blank(B.book(id), p))) return; if (!clash && await L.over(id, p, steps, now)) clash = 1; }      // written over by another chat: nothing of it is left, not even on that one's branch (the review would show it). Or it only turned that one's line back
      }
      const other = !clash && L.alien(id, p, steps, from, to);
      if (clash || other) {
        const q = await onWhom(id, p, dir, commit, o, steps, from, other), c = q?.c, self = !q && !once && await onSelf(id, p, dir, g, commit, steps); if (self) { no(`${L.base(p)} builds on what this chat committed on ${self.br}. Commit it there, or get ${self.br} into this branch.`, { on: { id, br: self.br, hash: self.hash } }); return; }
        no(!q ? await under(id, p, o, from) : c ? `${L.base(p)} builds on ${named(q.k.id)}, which is committed on ${c.br}. Commit it there, or get ${c.br} into this branch.` : `${L.base(p)} builds on ${named(q.k.id)}. That one goes first.`, q && (c ? { on: { id: q.k.id, br: c.br, hash: c.hash } } : { by: q.k.id })); return;
      }
      // the last look: is this what the review shows, line by line? Otherwise what it shows, on top of this commit, or it doesn't go in (tester 5C3)
      const v = await L.view(id, p, steps); if (!U.W.fits(v, from, to)) { const r = store.same(v.before, from) || (!from && !v.before) ? { to: v.after, clash: 0 } : v.after ? await store.three(v.before, from, v.after, { gone: "clash" }) : { clash: 1 }; if (r.clash || !U.W.fits(v, from, r.to)) { no(`Kural can’t tell exactly which lines of ${L.base(p)} belong into this commit. Commit it in Source Control.`); return; } to = r.to; }
      if (!from && to) { links ||= await G.inLinks(dir, commit, [...paths.keys()].map((q) => g.pre + L.at(id, q).sub)); if (links.has(sub)) { no(`${L.base(p)} is in a submodule of this branch.`); return; } }   // HEAD can have another one than this commit
      // its records are done with this commit: a line of this chat that stands there and isn't in it would be in no list any more
      if (now && U.W.left(abs, id, steps, to, now)) { no(`Lines of this chat stand in ${L.base(p)}, and Kural can’t tell them apart from the others. Commit it in Source Control.`); return; }
      // whatever the records say: a commit makes no file and no line that isn't there (tester 6C4, 6C10)
      if (!store.same(from, to) && to) { if (!now && !from) { gone.push(p); return; } const h = await (stood ||= G.head(dir)); if (U.W.nowhere(abs, id, from, to, now, h && await L.inGit(dir, h, sub))) { no(`Lines of this chat in ${L.base(p)} are not in the file any more. Commit it in Source Control.`); return; } }
      if (store.same(v.before, v.after) && plus0(from, to) && !(await L.over(id, p, steps, now))) return;      // nothing of this chat is left in it: Changes doesn't list it, so this page doesn't either
      store.same(from, to) ? same.push(p) : list.push({ p, sub, abs, from, to });
    }
  }
  /** Nothing goes in: the same text, or a new file with nothing in it. */
  const plus0 = (from, to) => store.same(from, to) || (!from && !!to && !to.b && !to.x && !to.l && !store.text(to).trim());
  /** The other chat that has commits on this branch. */
  const onBranch = (id, dir, br) => B.all().find((k) => k.id !== id && ctx.S.chats[k.id] && k.commits.some((c) => c.st === "done" && c.br === br && dirOf(k.id, c.repo) === dir));
  /** He stands on this branch and it is to get the commits of another one: only when his files hold them already. Otherwise his next commit would take them out again. */
  async function holds(dir, g, a, b, list) { const own = new Set(list.map((x) => x.sub)); for (const d of await delta(dir, a, b)) { if (own.has(d.p)) continue; const now = await store.snap(path.join(g.top, d.p)).catch(() => undefined), to = await L.inGit(dir, b, d.p); if (now === undefined) return false; if (store.same(now, to)) continue; if (!now || !to) return false; const r = await store.three(await L.inGit(dir, a, d.p), now, to); if (r.clash || !store.same(r.to, now)) return false; } return true; }
  /**
   * Where a commit on `branch` goes: {tip: "" when the branch is new, parent, why, from: the branch of another chat it starts from} + what build says.
   * A new one starts where the most files can go in: main, where he stands, or the branch of the chat whose lines this one changed (tester 3D5).
   */
  async function target(id, dir, g, branch, paths) {
    let best = await first(id, dir, g, branch, paths); const k = B.book(id), x = Object.values(k.stood).find((s) => s?.made && s.name === branch), { tip } = best, seen = new Set([best.parent]);
    if (tip && (isMain(branch, await G.main(dir)) || !(x?.at === tip || x?.old === tip || k.commits.some((c) => c.st === "done" && !c.in && c.br === branch && c.hash === tip)))) return best;     // somebody else has commits on it
    for (let more = true; more;) { more = false; for (const { on } of best.wait) { const at = on && await G.tip(dir, `refs/heads/${on.br}`), parent = on && (at && await inside(dir, on.hash, at) ? at : await G.tip(dir, on.hash)); if (!parent || seen.has(parent)) continue; seen.add(parent); if (tip && !(await inside(dir, tip, parent))) continue; const b = await build(id, dir, g, parent, paths); if (b.wait.length >= best.wait.length || (tip && await G.branch(dir) === branch && !(await holds(dir, g, tip, parent, b.list)))) continue; best = { tip, parent, from: on.br, why: on.id === id ? `Your branch starts from ${on.br}` : starts(on.id, on.br), ...b }; more = true; break; } } return best;
  }
  /** The branch for the next commit. The chat's own one can have commits that the other chat's branch doesn't have: it can't start there any more. Then a second one does. */
  async function nextName(id) {
    const name = await nameOf(id); if (!B.book(id).commits.some((c) => c.st === "done" && !c.in && c.br === name)) return name; const l = []; let on = false;
    for (const repo of Object.keys(byRepo(id))) { const dir = dirOf(id, repo), g = dir && await G.where(dir).catch(() => null), o = g && !G.middle(g.gitDir) && await sorted(id, repo, dir, g); if (!o || !o.paths.size) continue; const t = await target(id, dir, g, name, o.paths); if (t.list.length) return name; on ||= t.wait.some((w) => w.on); l.push([dir, g, o.paths]); }
    if (!on) return name; const second = await freeName(id, name); for (const [dir, g, paths] of l) if ((await target(id, dir, g, second, paths)).list.length) return second; return name;
  }
  const its = (id, br) => { if (ctx.S.chats[id] && ctx.S.chats[id].branch !== br) ctx.chats.set(id, { branch: br }); };      // only once something is on it: a commit that was refused leaves the chat where its work is
  const starts = (id, br) => `Builds on ${named(id)}. Your branch starts from ${br}`;
  /** The commit on which the next one of this chat most likely comes: its own branch, or where a new one starts. */
  const startOf = async (dir, branch) => { const m = await G.main(dir); return await G.tip(dir, `refs/remotes/origin/${branch}`) || (m && (await G.tip(dir, `refs/heads/${m}`) || await G.tip(dir, `refs/remotes/origin/${m}`))) || ""; };
  /** What Changes found last for all files of the chat together (hooks.waits), as long as the branches stand where they stood then. */
  const begins = new Map(), standing = async (dir, branch) => [await G.head(dir), await G.tip(dir, `refs/heads/${branch}`), await startOf(dir, branch)].join(" ");
  L.hooks.base = async (id, dir) => { const b = await nameOf(id), x = begins.get(`${id} ${dir}`); if (x?.parent && x.at === await standing(dir, b)) return x.parent; return await G.tip(dir, `refs/heads/${b}`) || await startOf(dir, b) || G.head(dir); };
  async function first(id, dir, g, branch, paths) {
    const tip = await G.tip(dir, `refs/heads/${branch}`); if (tip) return { tip, parent: tip, why: "", ...(await build(id, dir, g, tip, paths)) }; const h = await G.branch(dir), head = await G.head(dir), m = await G.main(dir);
    const top = await startOf(dir, branch), tries = [...new Set([top, head])].filter(Boolean); if (!tries.length) tries.push("");
    const a = h && onBranch(id, dir, h); let best = null; for (const parent of tries) { const b = await build(id, dir, g, parent, paths); if (!best || b.wait.length < best.wait.length) best = { tip: "", parent, ...(parent === top || !top ? { why: "" } : a ? { why: starts(a.id, h), from: h } : { why: `builds on ${h || `a commit that is not in ${m}`}` }), ...b }; if (!b.wait.length) break; } return best;
  }
  async function remoteOf(dir, branch) { const l = (await G.maybe(dir, ["remote"])).split("\n").filter(Boolean); if (!l.length) return null; const set = await G.maybe(dir, ["config", `branch.${branch}.pushRemote`]) || await G.maybe(dir, ["config", "remote.pushDefault"]) || await G.maybe(dir, ["config", `branch.${branch}.remote`]), name = l.includes(set) ? set : l.includes("origin") ? "origin" : l[0]; return { name, url: await G.maybe(dir, ["remote", "get-url", name]) }; }
  /** The other worktree in which he has this branch open, or "". Moving the branch under it would turn our change round there: his next commit would take it out. */
  async function elsewhere(dir, g, branch) {
    for (const b of (await G.maybe(dir, ["worktree", "list", "--porcelain"])).split("\n\n")) { const at = b.match(/^worktree (.*)$/m)?.[1]; if (at && b.split("\n").includes(`branch refs/heads/${branch}`) && real(at) !== real(g.top) && (fs.existsSync(at) || /^locked/m.test(b))) return path.normalize(at); } return "";
  }
  const number = async (dir, range) => +(await G.maybe(dir, ["rev-list", "--count", range])) || 0, { inside } = G;
  /** The branch a pull request goes into: main, or the pushed branch of the other chat this one was made from, while that is not in main yet. */
  async function baseOf(id, repo, dir, branch, t) { const m = await G.main(dir), x = t?.from ? { made: true, name: branch, from: t.from, at: t.parent } : B.book(id).stood[repo]; if (x?.made && x.name === branch && x.from !== m && x.at && await G.tip(dir, `refs/remotes/origin/${x.from}`) && await G.tip(dir, `refs/remotes/origin/${m}`) && !(await inside(dir, x.at, `refs/remotes/origin/${m}`))) return x.from; return m; }

  /** What the page shows before a commit. files: exactly what a click takes. A repository in which he took everything out himself has no row. */
  async function plan({ id }) {
    ctx.chats.need(id); await L.hooks.settle(id); const by = byRepo(id), c = ctx.S.chats[id], repos = []; if (!Object.keys(by).length) return { branch: c.branch, what: "commit", repos }; const d = await D.of(id), branch = await nextName(id); let pr = false, push = false;
    for (const repo of Object.keys(by)) {
      const dir = dirOf(id, repo), g = dir && await G.where(dir), o = (g && await sorted(id, repo, dir, g)) || by[repo], all = [...o.paths.keys()], row = { repo, files: all, msg: "", base: "", behind: 0, remote: false, pr: false, why: "", stop: false, left: o.left, fresh: false }; repos.push(row); if (!g) { Object.assign(row, { stop: true, why: await gitPath() ? "is not in Git" : `can’t be committed. ${noGit()}` }); continue; } if (!G.trusted(dir)) { Object.assign(row, { stop: true, why: "stays as it is. You have not said that you trust this folder" }); continue; }      // a commit runs its hooks
      const log = await subjects(dir), w = d?.repos[repo]; row.msg = B.book(id).said[repo] || w && W.styled(w.kind, w.t, log) || W.message({ title: c.title, said: saidIn(id), files: all, log }); 
      const mid = G.middle(g.gitDir), t = all.length && !mid ? await target(id, dir, g, branch, o.paths) : null; row.base = await baseOf(id, repo, dir, branch, t); if (t) { row.left.push(...(await rings(id, t.wait)).map(({ on, ...w }) => w), ...goneOf(t.gone, id)); row.files = [...t.list.map((x) => x.p), ...t.same]; if (!row.files.length && !row.left.length) { repos.pop(); continue; } } const r = await remoteOf(dir, branch); row.remote = !!r; row.pr = !!r && await forge.ready(r.url); if (r && !row.pr && forge.need(r.url)) row.need = forge.need(r.url); push ||= row.remote; pr ||= row.pr; if (r && t?.parent && row.base) row.behind = await number(dir, `${t.parent}..refs/remotes/${r.name}/${row.base}`);
      if (mid) Object.assign(row, { stop: true, why: `is in the middle of a ${mid}. Finish it first.` }); else if (!row.files.length) Object.assign(row, { stop: true, why: reasons(row.left) }); else { const other = await elsewhere(dir, g, branch), more = t.from && r && !(await inside(dir, t.parent, `refs/remotes/${r.name}/${t.from}`)); row.why = [other && `The branch ${branch} is open in ${other}. Choose another one`, t.why && t.why + (more ? ", so a push sends its commits too" : "") + (t.from && !row.left.length ? "." : ""), reasons(row.left)].filter(Boolean).join(". "); const x = B.book(id).stood[repo]; row.fresh = !t.tip || (!!x?.made && x.name === branch && t.tip === x.at && !B.book(id).commits.some((q) => q.repo === repo && q.br === branch)); }
    }
    return { branch, what: pr ? "pr" : push ? "push" : "commit", repos };
  }

  // ---------- one commit
  /** A copy of the index keeps its time: by it Git knows which files were changed in the same second as they were added, and looks at them again. Otherwise such a change is never seen. */
  function sameIndex(a, b, how) { const t = fs.statSync(a); fs.copyFileSync(a, b, how); fs.utimesSync(b, t.atime, t.mtime); }
  /** Changes the entries of his index together with the branch he stands on. list: [{p, from, to}], entries {mode, sha} | null of the old and the new commit. */
  async function withIndex(dir, g, list, move) {
    const index = path.join(g.gitDir, "index"), lock = index + ".lock", env = { GIT_INDEX_FILE: lock }; let from = index, mine = false; if (!fs.existsSync(index)) { from = path.join(store.tmp, crypto.randomBytes(6).toString("hex")); await G.git(dir, ["read-tree", "--empty"], { env: { GIT_INDEX_FILE: from } }); }
    for (const end = Date.now() + 5000; ;) try { sameIndex(from, lock, fs.constants.COPYFILE_EXCL); mine = true; break; } catch (e) { if (e.code !== "EEXIST") throw e; if (Date.now() > end) throw no("busy", "Another Git program is working in this repository. Try again."); await new Promise((r) => setTimeout(r, 60)); }
    try {
      const now = new Map(), set = [], kept = [], eq = (a, b) => (a?.sha || "") === (b?.sha || "") && (a?.mode || "") === (b?.mode || ""), raw = async (e) => (e ? (await G.run(dir, ["cat-file", "blob", e.sha])).out : Buffer.alloc(0));
      for (const l of (await G.run(g.top, ["ls-files", "-s", "-z", "--", ...list.map((x) => `:(top,literal)${x.p}`)], { env })).out.toString().split("\0").filter(Boolean)) { const m = l.match(/^(\d+) ([0-9a-f]+) (\d)\t([\s\S]*)$/); now.set(m[4], { mode: m[1], sha: m[2] }); }
      for (const x of list) {
        const i = now.get(x.p) || null; if (eq(i, x.to)) continue; if (eq(i, x.from) || (i && !x.from && i.sha === "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391")) { set.push([x.p, x.to]); continue; }
        // he staged something in this file: it stays staged, on top of the new base. Otherwise his next commit would take the chat's lines out again
        const [b, o, t] = await Promise.all([raw(x.from), raw(i), raw(x.to)]), r = i && x.to ? await store.three(x.from && store.make(b, 0o644), store.make(o, 0o644), store.make(t, 0o644)) : { clash: 1 }; if (r.clash || !r.to) { kept.push(x.p); continue; } set.push([x.p, { mode: i.mode, sha: await G.git(dir, ["hash-object", "-w", "--stdin"], { input: store.get(r.to) }) }]);
      }
      if (set.length) await G.git(g.top, ["update-index", "-z", "--index-info"], { env, input: set.map(([p, e]) => (e ? `${e.mode} ${e.sha} 0\t${p}\0` : `0 ${ZERO}\t${p}\0`)).join("") });
      await move();
      // the commit is made: from here on nothing may call it "not committed". Another program can hold his index (Windows): then his next commit must not take these lines out again without a word
      try { await files.againSoon(() => fs.renameSync(lock, index)); mine = false; return { kept }; } catch (e) { ctx.log(`index: ${e.message}`); try { fs.copyFileSync(lock, index); return { kept }; } catch { return { kept, old: set.map(([p]) => p) }; } }
    } finally { if (mine) fs.rmSync(lock, { force: true }); if (from !== index) fs.rmSync(from, { force: true }); }
  }
  /** What is different between two commits ("" = nothing at all): [{p, from, to}] */
  async function delta(dir, a, b) {
    const empty = await G.git(dir, ["hash-object", "-t", "tree", "--stdin"], { input: "" }), l = (await G.run(dir, ["diff-tree", "-r", "-z", "--no-renames", a || empty, b || empty])).out.toString().split("\0"), out = []; for (let i = 0; i + 1 < l.length; i += 2) { const [m1, m2, s1, s2] = l[i].slice(1).split(" "); out.push({ p: l[i + 1], from: /^0+$/.test(m1) ? null : { mode: m1, sha: s1 }, to: /^0+$/.test(m2) ? null : { mode: m2, sha: s2 } }); } return out;
  }
  let hookRun = null; async function hook(g, name, args, env) {
    args = args.map((a) => a.split(path.sep).join("/"));      // a hook is a script of Git's sh, also on Windows
    hookRun ??= (await G.run(g.top, ["hook", "-h"])).code === 129 /* it knows the command. A name of ours to try it with is an error in newer ones */; if (hookRun) return G.run(g.top, ["hook", "run", "--ignore-missing", name, "--", ...args], { env, ms: TEN });
    const f = path.resolve(g.top, await G.git(g.top, ["rev-parse", "--git-path", `hooks/${name}`])); try { fs.accessSync(f, fs.constants.X_OK); } catch { return { code: 0, out: "", err: "" }; } if (process.platform === "win32") return G.run(g.top, ["-c", 'alias.kural-hook=!"$KURAL_HOOK"', "kural-hook", ...args], { env: { ...env, KURAL_HOOK: f.split(path.sep).join("/") }, ms: TEN }); /* only Git's own sh starts a script there */ return G.program(f, args, { cwd: g.top, env, ms: TEN });   // Git before 2.36
  }
  const refuse = (why, text, more) => Object.assign(new Error(text), { row: { state: "refused", why, text, ...more } });
  /** The content of a file as Git stores it. A file whose committed form doesn't come back through his line end settings is stored as it is. */
  async function blobOf(g, x, old) {
    if (x.to.x) return G.git(g.top, ["hash-object", "-w", `--path=${x.sub}`, "--", x.abs]); const buf = store.get(x.to), hash = (args, s) => G.git(g.top, ["hash-object", ...args, "--stdin"], { input: s }); if (x.to.l) return hash(["-w"], buf);
    if (old && x.from && !x.from.x && !x.from.l) { const was = store.get(x.from); if (await hash([`--path=${x.sub}`], was) !== old.sha && await hash([], was) === old.sha) return hash(["-w"], buf); } return hash(["-w", `--path=${x.sub}`], buf);
  }
  async function commitRepo(id, repo, branch, msg) {
    await settled(); const k = B.book(id), dir = dirOf(id, repo); if (!dir) throw refuse("folder", "not committed, the folder is not there"); if (!G.trusted(dir)) throw refuse("trust", "not committed. You have not said that you trust this folder"); const g = await G.where(dir); if (!g) throw refuse("git", "not committed, this folder is not in Git"); const mid = G.middle(g.gitDir); if (mid) throw refuse("merge", `not committed, a ${mid} is not finished in this repository`);
    if ((await G.run(dir, ["-c", "user.useConfigOnly=true", "var", "GIT_AUTHOR_IDENT"])).code) throw refuse("name", "not committed, Git doesn’t know your name and mail yet. Tell it once in a terminal: git config --global user.name “Your name”, and the same with user.email");
    const by = await sorted(id, repo, dir, g); if (!by?.paths.size) throw refuse("none", by ? `not committed. ${reasons(by.left)}` : "nothing to commit"); const other = await elsewhere(dir, g, branch); if (other) throw refuse("open", `not committed, ${branch} is open in ${other}. Commit there, or choose another branch`); if (await rename(k, repo, dir, branch)) its(id, branch); const t = await target(id, dir, g, branch, by.paths); const other_ = await L.hooks.seen(id, [repo]); if (other_.length) throw refuse("changed", `not committed, ${L.base(other_[0])} changed since you looked. Look again, then commit`); by.left.push(...t.wait, ...goneOf(t.gone, id)); for (const p of [...t.wait.map((x) => x.path), ...t.gone]) by.paths.delete(p); if (!by.paths.size) throw refuse(t.wait.length ? "builds" : "none", `not committed. ${reasons(by.left)}`); const recs = [...by.paths.values()].flat().flatMap((s) => s.recs.map((r) => r.r)), ref = `refs/heads/${branch}`; if (!t.list.length) { const on = t.tip ? branch : t.from || ((await G.maybe(dir, ["for-each-ref", "--format=%(refname:short)", "--contains", t.parent, "refs/heads"])).split("\n")[0]); inAlready(k, repo, on || branch, t.parent, recs); return { hash: "", n: 0, on }; } if (!msg?.trim()) throw refuse("message", "not committed, the message is empty");
    const tmp = path.join(store.tmp, `index-${crypto.randomBytes(6).toString("hex")}`), env = { GIT_INDEX_FILE: tmp }, note = tmp + ".message", out = (r) => tail(`${r.out}\n${r.err}`);
    try {
      // his index as a start keeps Git fast (it knows the files that didn't change); the content comes from the commit
      if (t.parent && fs.existsSync(path.join(g.gitDir, "index"))) sameIndex(path.join(g.gitDir, "index"), tmp); if (t.parent) { if ((await G.run(dir, ["read-tree", "-m", t.parent], { env })).code) { fs.rmSync(tmp, { force: true }); await G.git(dir, ["read-tree", t.parent], { env }); } } else await G.git(dir, ["read-tree", "--empty"], { env });
      const info = [], noX = store.noX() || (await G.maybe(dir, ["config", "--type=bool", "core.filemode"])) === "false"; for (const x of t.list) { const old = await G.entry(dir, t.parent, x.sub), mode = !x.to ? "" : x.to.l ? "120000" : old && x.from && !x.from.l && (noX || store.run(x.from) === store.run(x.to)) ? old.mode : store.run(x.to) && !noX ? "100755" : "100644"; info.push(x.to ? `${mode} ${await blobOf(g, x, old)} 0\t${x.sub}\0` : `0 ${ZERO}\t${x.sub}\0`); } await G.git(g.top, ["update-index", "-z", "--index-info"], { env, input: info.join("") });
      let tree = await G.git(dir, ["write-tree"], { env }); for (const d of await delta(dir, t.parent, tree)) if (!t.list.some((x) => x.sub === d.p)) throw refuse("git", `not committed, ${L.base(d.p)} would go in too, and it isn’t in the review`); const mine = new Map(t.list.map((x) => [x.sub, x])), dirty = (await L.look(dir).catch(() => null))?.files;
      // his hooks, as with any commit. What they add is taken when nobody else has lines in that file
      const pre = await hook(g, "pre-commit", [], env); if (pre.code) throw refuse("hook", "not committed, the pre-commit hook says no", { out: out(pre) }); const now = await G.git(dir, ["write-tree"], { env });
      if (now !== tree) for (const d of await delta(dir, tree, now)) { const sub = d.p.slice(g.pre.length), x = mine.get(d.p); if (!dirty || (x ? Object.hasOwn(dirty, sub) && !store.same(dirty[sub], x.to) : Object.hasOwn(dirty, sub))) throw refuse("hook", `not committed, the pre-commit hook adds changes in ${L.base(d.p)} that are not from this chat`, { out: out(pre) }); } tree = now;
      fs.writeFileSync(note, msg.trim() + "\n", { mode: 0o600 }); for (const [n, a] of [["prepare-commit-msg", [note, "message"]], ["commit-msg", [note]]]) { const r = await hook(g, n, a, env); if (r.code) throw refuse("hook", `not committed, the ${n} hook says no`, { out: out(r) }); } const text = await G.git(dir, ["stripspace"], { input: fs.readFileSync(note) }); if (!text.trim()) throw refuse("message", "not committed, the message is empty");
      const sign = (await G.maybe(dir, ["config", "--type=bool", "commit.gpgsign"])) === "true", made = await G.run(dir, ["commit-tree", tree, ...(t.parent ? ["-p", t.parent] : []), ...(sign ? ["-S"] : []), "-F", "-"], { input: text + "\n", ms: TEN }); if (made.code) throw refuse(sign ? "sign" : "git", sign ? "not committed, the signature didn’t work" : "not committed", { out: tail(made.err) });
      const hash = made.out.toString().trim(), here = (await G.branch(dir)) === branch, n = B.next(), move = async () => { const r = await G.run(dir, ["update-ref", "--create-reflog", "-m", `commit: ${text.split("\n")[0]}`, ref, hash, t.tip || ZERO]); if (r.code) throw refuse("moved", `not committed, ${branch} got another commit meanwhile. Try again`, { out: tail(r.err, 3) }); };
      B.line(k, { k: "c", n, repo, br: branch, old: t.tip, parent: t.parent, hash, recs, here }, true); let kept = [], old = []; try { if (here) ({ kept, old = [] } = await withIndex(dir, g, await delta(dir, t.tip || t.parent, hash), move)); else await move(); } catch (e) { B.over(k, { k: "cx", id: n }); throw e.row ? e : refuse(e.why || "git", `not committed. ${e.message}`); }
      B.over(k, { k: "cd", id: n }, true); its(id, branch); if (t.from) B.over(k, { k: "st", repo, br: { name: branch, made: true, from: t.from, at: t.parent, old: t.tip } }); stands.delete(`${id} ${repo}`); await hook(g, "post-commit", [], {}); return { hash, n: t.list.length, kept, old, left: by.left };
    } finally { for (const f of [tmp, note, tmp + ".lock"]) fs.rmSync(f, { force: true }); }
  }
  /** These lines stand in a commit already, made by somebody else. */
  function inAlready(k, repo, br, hash, recs, apart) { const n = B.next(); B.line(k, { k: "c", n, repo, br, old: "", parent: "", hash, recs, in: true, ...(apart ? { apart } : {}) }); B.over(k, { k: "cd", id: n }); stands.delete(`${k.id} ${repo}`); }
  /** The same change by the same author at the same moment, under another hash on this branch: Git made the commit anew on top of newer ones (pull --rebase). "" when there is none. */
  async function twin(dir, hash, br) {
    const who = (h) => G.maybe(dir, ["show", "-s", "--format=%at %ae", h]), mine = await who(hash), l = mine && br ? (await G.maybe(dir, ["log", "-200", "--format=%H %at %ae", `refs/heads/${br}`, "--"])).split("\n").filter((x) => x.slice(x.indexOf(" ") + 1) === mine).map((x) => x.split(" ")[0]) : []; if (!l.length) return "";
    const change = async (h) => { const d = await G.run(dir, ["diff-tree", "--root", "-p", "-U0", "--no-ext-diff", "--no-textconv", "--full-index", "--binary", h]); return d.code ? "" : (await G.maybe(dir, ["patch-id", "--stable"], { input: d.out })).split(" ")[0]; }, own = await change(hash); if (own) for (const h of l) if ((await change(h)) === own) return h; return "";
  }
  /** Another name than the one Kural chose: its empty branch gets the new name, there are never two. */
  async function rename(k, repo, dir, branch) { const x = k.stood[repo]; if (!x?.made || x.name === branch || (await G.tip(dir, `refs/heads/${x.name}`)) !== (x.at || "") || await G.tip(dir, `refs/heads/${branch}`)) return;
    // a repository without any commit has no branch yet, only the name of the one the first commit will make
    const born = x.at ? ["branch", "-m", x.name, branch] : (await G.branch(dir)) === x.name && ["symbolic-ref", "HEAD", `refs/heads/${branch}`]; if (born && !(await G.run(dir, born)).code) { B.over(k, { k: "st", repo, br: { ...x, name: branch } }); return true; } }

  // ---------- send it
  function pushError(err, host) {
    const says = tail(err, 30).map((x) => x.replace(/^remote:\s*/, "")).filter(Boolean).slice(-6); if (/non-fast-forward|fetch first|stale info/.test(err)) return { why: "behind" }; if (/Could not resolve host|timed out|Connection refused|No route to host|Network is unreachable|It took too long/i.test(err)) return { why: "offline", text: `not pushed, no connection to ${host}` };
    if (/remote rejected|protected branch|declined/i.test(err)) return { why: "server", text: `not pushed, ${host} says no`, out: says };
    // the server knows him, but he may only read there: "sign in" would send him the wrong way
    if (/Permission to \S+ denied to|Write access to repository not granted|TF401027|GenericContribute|not allowed to push/i.test(err)) return { why: "rights", text: `not pushed, you may not write to this repository on ${host}`, out: says }; if (/terminal prompts disabled|could not read (Username|Password)|Authentication failed|Permission denied|Host key verification|invalid credentials|error: 40[13]/i.test(err)) return { why: "login", text: `not pushed, ${host} doesn’t know you. Sign in once with “git push” in a terminal` };
    if (/does not appear to be a git repository|not found|No such file/i.test(err)) return { why: "remote", text: `not pushed, there is no repository at ${host}` }; if (/closed by remote host|Connection (?:reset|closed)|hung up unexpectedly|Broken pipe|early EOF|unexpected disconnect|RPC failed/i.test(err)) return { why: "broke", text: `not pushed, the connection to ${host} broke off`, out: says }; return { why: "failed", text: "not pushed", out: says };
  }
  /** Git may reach the server here without asking him anything. */
  const online = async (dir) => ({ GIT_SSH_COMMAND: `${process.env.GIT_SSH_COMMAND || await G.maybe(dir, ["config", "core.sshCommand"]) || "ssh"} -oBatchMode=yes`, SSH_ASKPASS_REQUIRE: "never" }), bring = (dir, name, branch, env) => G.run(dir, ["fetch", "-q", name, `+refs/heads/${branch}:refs/remotes/${name}/${branch}`], { env, ms: 60000 });
  async function send(id, repo, branch, what, row) {
    await settled(); const dir = dirOf(id, repo); if (!dir) return { state: "refused", why: "folder", text: "not pushed, the folder is not there" }; if (!G.trusted(dir)) return { state: "refused", why: "trust", text: "not pushed. You have not said that you trust this folder" }; const r = await remoteOf(dir, branch); if (!r) return { state: "committed", text: "not pushed, this repository has no server" };
    const host = r.url.match(/^(?:\w+:\/\/)?(?:[^@/]*@)?([\w-]+(?:\.[\w-]+)+)[:/]/)?.[1] || "the server", env = await online(dir), up = await G.maybe(dir, ["config", `branch.${branch}.merge`]);
    const p = await G.run(dir, ["push", ...(up ? [] : ["--set-upstream"]), r.name, `refs/heads/${branch}:refs/heads/${branch}`], { env, ms: TEN });
    if (p.code) { const e = pushError(p.err, host); if (!/^(behind|server)$/.test(e.why)) return { state: "refused", ...e }; await bring(dir, r.name, branch, env); const far = `refs/remotes/${r.name}/${branch}`, n = await number(dir, `refs/heads/${branch}..${far}`);
      if (e.why === "server") { if (await G.tip(dir, far) !== await G.tip(dir, `refs/heads/${branch}`)) return { state: "refused", ...e }; /* else a push from before a restart was a moment faster */ } else return { state: "refused", why: "behind", text: `not pushed, ${branch} has ${n ? s_(n, "newer commit") : "newer commits"} on ${host}. Get ${n === 1 ? "it" : "them"}, then try again` }; }
    const base = await baseOf(id, repo, dir, branch), ahead = base && base !== branch ? await number(dir, `refs/heads/${branch}..refs/remotes/${r.name}/${base}`) : 0, more = ahead ? `, ${base} has ${s_(ahead, "newer commit")}` : "", old = ctx.chats.get(id).items.filter((i) => i.k === "prs" && i.branch === branch).flatMap((i) => i.list).findLast((x) => x.repo === repo && x.n);
    if (old) return { state: "review", text: `waits for review${more}`, n: old.n, url: old.url }; if (what !== "pr" || !base || base === branch || !(await forge.ready(r.url))) return { state: "pushed", text: `pushed${more}` };
    try { const [title, ...rest] = (await G.git(dir, ["log", "-1", "--format=%B", `refs/heads/${branch}`])).split("\n"), pr = await forge.create(r.url, { dir, branch, base, title, body: textOf(id, dir, repo, branch, rest.join("\n").trim()) }); return { state: "review", text: `waits for review${more}`, n: pr.n, url: pr.url }; } catch (e) { return { state: "refused", why: "pr", text: "pushed, but there is no pull request", out: tail(e.message, 6) }; }
  }
  /** Only a normal file inside the repository: behind a link there can be a key, or everything this program was started with. */
  function template(dir, f) { try { const top = fs.realpathSync.native(dir), full = fs.realpathSync.native(path.join(dir, f)), sub = path.relative(top, full); if (!sub || sub.startsWith("..") || path.isAbsolute(sub) || isSecret(sub) || !fs.statSync(full).isFile()) return ""; return fs.readFileSync(full, "utf8").trim(); } catch { return ""; } }
  /** The text of a pull request: what the commit says, the other repositories, and the template of the team. */
  function textOf(id, dir, repo, branch, rest) {
    const others = [...new Set(B.book(id).commits.filter((c) => c.br === branch && c.st === "done" && c.repo !== repo).map((c) => c.repo))], t = [".azuredevops/pull_request_template.md", ".github/pull_request_template.md", ".github/PULL_REQUEST_TEMPLATE.md", "pull_request_template.md"].map((f) => template(dir, f)).find(Boolean);
    return [rest, others.length ? `The same work in other repositories: ${others.map((r) => L.nameOf(id, r)).join(", ")} (branch ${branch}).` : "", t].filter(Boolean).join("\n\n");
  }

  // ---------- the messages of the page
  const busy = new Set(), parent = ctx.options?.claude?.parent || "" /* the window: when it is the same after a start, only Kural's work had to start again (claude/index.js) */, saveBusy = () => { try { busy.size ? files.write(running, JSON.stringify({ parent, ids: [...busy] })) : fs.rmSync(running, { force: true }); } catch (e) { if (!ctx.disk?.failed(e)) ctx.log(`commit.json: ${e.message}`); } };      // only a note for a start after a crash
  async function working(id, f) { if (busy.has(id)) throw no("busy", "Kural is committing this chat already."); busy.add(id); try { saveBusy(); return await f(); } finally { busy.delete(id); saveBusy(); } }
  const show = (id, item, rows) => ctx.chats.ev(id, { k: "set", id: item, set: { list: structuredClone(rows) } });
  function sub(id, rows) { const c = ctx.S.chats[id]; if (!c || c.status !== "idle") return; const bad = rows.find((r) => r.state === "refused" || r.state === "failed"); ctx.chats.set(id, { ...(bad ? { closed: false } : {}), sub: bad ? `${L.nameOf(id, bad.repo)} ${bad.why === "pr" ? "has no pull request" : `is not ${bad.id ? "sent" : "committed"}`}` : rows.some((r) => r.state === "review") ? "waits for review" : rows.some((r) => r.state === "pushed") ? "pushed" : "committed, not pushed" }); }
  function ready(id) { const c = ctx.chats.need(id); if (c.status === "run") throw no("run", "Kural still works in this chat."); if (c.status === "ask") throw no("open", "Answer the question in the chat first."); return c; }
  /** The rows of `todo`, one after another: first all commits, then all pushes. One that is refused doesn't stop the others. */
  async function go(id, item, rows, todo, branch, what) {
    const project = ctx.S.chats[id].project, step = (row, x) => { delete row.out; Object.assign(row, { why: "" }, x); show(id, item, rows); };
    for (const row of todo) if (!row.id) {
      step(row, { state: "busy", text: "committing" }); const t0 = Date.now(); let x; try { const r = await L.alone(`files ${project}`, () => commitRepo(id, row.repo, branch, row.msg)); const at = dirOf(id, row.repo), rem = r.hash && await remoteOf(at, branch); x = { state: "committed", id: r.hash, can: !rem ? "" : await baseOf(id, row.repo, at, branch) !== branch && await forge.ready(rem.url) ? "pr" : "push", text: r.n ? `${s_(r.n, "file")}, not pushed` : `nothing new, it is ${r.on ? `on ${r.on}` : "committed"} already`, ...(r.old?.length ? { note: `Another program held Git’s index. Unstage ${L.base(r.old[0])}${r.old.length > 1 ? ` and ${s_(r.old.length - 1, "more file")}` : ""} before your next commit, or it takes these lines out again` } : r.kept?.length ? { note: `What you staged in ${L.base(r.kept[0])} doesn’t have these lines` } : {}) }; } catch (e) { if (!e.row) ctx.log(`commit ${row.repo}: ${e.stack}`); x = /ENOSPC|EDQUOT|No space left|Disk quota/i.test(`${e.code} ${e.message}`) ? { state: "refused", why: "disk", text: "not committed, the disk is full" } : e.row || { state: "failed", why: "error", text: "not committed", out: tail(e.message, 4) }; }
      if (Date.now() - t0 > 3000) ctx.log(`commit ${row.repo}: ${Date.now() - t0} ms`); step(row, x); await L.did(id); await L.items(id); ctx.fire("repo:changed", { project, repo: row.repo });
    }
    for (const row of todo) if (what === "commit" && row.id && row.why === "cut") step(row, { state: "committed", text: "not pushed" });
    if (what !== "commit") for (const row of todo) if (row.state === "committed" && row.id) { row.want = what; const { can } = row; step(row, { state: "busy", text: "pushing", can: "" }); step(row, await send(id, row.repo, branch, what).catch((e) => { ctx.log(`push ${row.repo}: ${e.stack}`); return { state: "failed", why: "error", text: "not pushed" }; })); if (row.state === "pushed" && can === "pr") step(row, { can }); ctx.fire("repo:changed", { project, repo: row.repo }); } sub(id, rows); L.marks(project);
  }
  /** typed: the name of main as he typed it, after the question. Without it nothing goes to main or master. */
  async function run({ id, branch, what, msgs, repos, typed }) {
    ready(id); branch = branch.trim(); const names = Object.keys(byRepo(id, repos)); if (!names.length) throw no("none", "There is nothing to commit."); if ((await G.run(ctx.data, ["check-ref-format", "--branch", branch])).code || branch.startsWith("-")) throw no("branch", branch ? "Git doesn’t allow this name for a branch." : "The branch needs a name.");
    if (typed !== branch) for (const r of names) { const dir = dirOf(id, r); if (dir && isMain(branch, await G.main(dir))) throw no("ask", `${branch} is the branch everybody builds on. Type its name to commit to it.`, { branch, repo: r }); }
    const other = await L.hooks.seen(id, names); if (other.length) throw no("changed", `${other.length > 1 ? `${L.base(other[0])} and ${s_(other.length - 1, "more file")}` : L.base(other[0])} changed since you looked. Nothing is committed yet: look again, then commit.`, { path: other[0], paths: other });
    return working(id, async () => { await L.alone(`branch ${ctx.S.chats[id].project}`, async () => { const k = B.book(id); if (!k.named) B.line(k, { k: "nm" }); });      // from here on the name is his: no answer of Haiku may rename the branch under the commit
      const p = await plan({ id }), rows = names.map((repo) => { const auto = p.repos.find((x) => x.repo === repo)?.msg || "", msg = typeof msgs[repo] === "string" ? msgs[repo] : auto; return { repo, state: "wait", text: "", msg, ...(msg !== auto || B.book(id).said[repo] ? { own: true } : {}) }; }); const item = ctx.chats.add(id, { k: "prs", branch, what, list: structuredClone(rows) }); await go(id, item, rows, rows, branch, what); if (ctx.S.chats[id] && !rows.every((r) => r.state === "refused" && !r.id)) ctx.chats.set(id, { commit: null }); /* his words are in the commit now, or stand at its row */ return { item }; });
  }
  function rowOf(id, item, repo) { const it = ctx.chats.need(id).items.find((i) => i.id === item && i.k === "prs"), rows = structuredClone(it?.list || []), row = rows.find((r) => r.repo === repo); if (!row) throw no("gone", "This line is not there any more."); return { it, rows, row }; }
  /** what: a commit that was only made here goes on to the server, or to a pull request. Without it: what he asked for last (row.want), not what the commit began with. */
  async function again({ id, item, repo, what }) { ready(id); const { it, rows, row } = rowOf(id, item, repo); if (row.state === "review" || (row.state === "pushed" && !what)) return { item }; return working(id, async () => { const cut = row.why; if (row.id) row.state = "committed"; await go(id, item, rows, [row], it.branch, what || row.want || (row.id && it.what === "commit" && cut !== "cut" ? "push" : it.what)); return { item }; }); }
  async function takeBack({ id, item, repo }) {
    ready(id); const { rows, row } = rowOf(id, item, repo), k = B.book(id), project = ctx.S.chats[id].project, c = k.commits.find((x) => x.hash === row.id && x.st === "done" && !x.in), dir = dirOf(id, repo); if (!c || !dir) throw no("gone", "This commit is not there any more."); if (!G.trusted(dir)) throw no("trust", "You have not said that you trust this folder.");
    return working(id, () => L.alone(`files ${project}`, async () => {
      const g = await G.where(dir), ref = `refs/heads/${c.br}`, mid = G.middle(g.gitDir); if (mid) throw no("merge", `A ${mid} is not finished in this repository.`); const other = await elsewhere(dir, g, c.br); if (other) throw no("open", `${c.br} is open in ${other} now. Take the commit back there.`); if (await G.maybe(dir, ["for-each-ref", "--contains", c.hash, "refs/remotes"])) throw no("sent", "This commit is on the server already. It can’t be taken back here."); if (await G.tip(dir, ref) !== c.hash) throw no("later", `There are later commits on ${c.br}. Only the last one can be taken back.`);
      const here = (await G.branch(dir)) === c.br, to = c.old || (here ? c.parent : ""), move = () => G.git(dir, to ? ["update-ref", "-m", "kural: commit taken back", ref, to, c.hash] : ["update-ref", "-d", ref, c.hash]); if (here) await withIndex(dir, g, await delta(dir, c.hash, to), move); else await move();
      B.over(k, { k: "cb", id: c.id, ...(row.own ? { said: row.msg } : {}) }, true); const left = rows.filter((r) => r !== row); left.length ? show(id, item, left) : ctx.chats.ev(id, { k: "drop", id: item }); if (ctx.S.chats[id].status === "idle") ctx.chats.set(id, { sub: "ready to review" }); await L.did(id); await L.items(id); ctx.fire("repo:changed", { project, repo }); L.marks(project); return {};
    }));
  }

  // ---------- commits that were not made here: he used Source Control or a terminal
  const checked = new Map(), refs = new Map();
  /** Does this text have the change of a record? Making it once more changes nothing, taking it back does. */
  async function holdsIt(r, s) { if (store.same(s, r.a)) return true; if (!s || !r.a) return false; const on = await store.three(r.b, s, r.a), off = await store.three(r.a, s, r.b); return !on.clash && !off.clash && store.same(on.to, s) && !store.same(off.to, s); }
  /** The rows of the commits in the chat say what is so in Git now: on the server by whatever push, or not on that branch any more. */
  async function sent(id, repo, dir) {
    const its = ctx.chats.get(id)?.items.filter((i) => i.k === "prs" && i.list.some((r) => r.repo === repo && r.id && /^(committed|refused)$/.test(r.state))).slice(-5) || []; if (!its.length || busy.has(id)) return; const all = await G.maybe(dir, ["for-each-ref", "--format=%(objectname) %(refname)"]), key = `${id} ${repo}`, sig = JSON.stringify([all, its.map((i) => i.id)]); if (refs.get(key) === sig) return; refs.set(key, sig);
    for (const it of its) {
      const rows = structuredClone(it.list); let hit = false; for (const r of rows) {
        if (r.repo !== repo || !r.id || r.why === "pr" /* it says so itself: pushed, but no pull request, and why */ || !/^(committed|refused)$/.test(r.state) || !(await G.tip(dir, r.id))) continue; const held = async () => (await G.maybe(dir, ["for-each-ref", "--format=%(refname)", "--contains", r.id])).split("\n").filter(Boolean); let on = await held();
        // he got the newer commits, as the row told him: his commit stands on top of them now, and can go out
        const anew = on.length ? "" : await twin(dir, r.id, it.branch); if (anew) { Object.assign(r, { id: anew }, r.why === "behind" ? { state: "committed", text: "not pushed", why: "", can: r.want === "pr" ? "pr" : "push" } : {}); hit = true; on = await held(); }
        if (on.some((x) => x.startsWith("refs/remotes/"))) { Object.assign(r, { state: "pushed", text: "pushed", why: "", can: r.can === "pr" ? "pr" : "" }); delete r.out; hit = true; } else if (!on.length) { Object.assign(r, { state: "gone", id: "", text: `not on ${it.branch} any more`, why: "", can: "" }); delete r.out; hit = true; }
      }
      if (hit) { show(id, it.id, rows); if (it === ctx.chats.get(id).items.findLast((i) => i.k === "prs") && rows.some((r) => r.id)) sub(id, rows); }
    }
  }
  /** Also the other chats in the same files: whether this one waits for them depends on it. */
  L.hooks.settle = (id) => settle([id]);
  /** Each chat once, however many are asked for: one after the other for each of them would be a look for every pair. What was found in one can matter to the next, so then they are looked at again. */
  const settle = L.hooks.settleAll = async (ids) => {
    const own = new Set(ids), mine = new Set(ids.flatMap((id) => L.openRecs(B.book(id)).map((r) => L.at(id, r.p)?.abs))), all = [...B.all().filter((k) => !own.has(k.id) && L.openRecs(k).some((r) => { const x = L.at(k.id, r.p); return x && mine.has(x.abs); })).map((k) => k.id), ...ids];
    for (let n = 0, hit = true; hit && n < 3; n++) { hit = false; await L.sift(all.filter(B.alive)); if (!n) await commitsOf(all).catch((e) => ctx.log(`git past: ${e.message}`)); for (const id of all) if (B.alive(id) && await settleOne(id)) hit = true; if (all.length < 2) break; }
  };
  /** The commits of these chats, looked up at once and not one by one. */
  async function commitsOf(ids) { const by = new Map(); for (const id of ids) if (B.alive(id)) for (const c of B.book(id).commits) { const dir = c.st === "done" && !c.apart && dirOf(id, c.repo); if (dir) by.set(dir, [...(by.get(dir) || []), c.hash]); } for (const [dir, l] of by) { const h = l.length > 3 && await G.head(dir); if (h) await G.past(dir, l, h); } }
  /** A look takes a moment, and he can take his commit back meanwhile. What it found then counts for a commit that is gone: nothing is written, and it looks again.
   *  One look at a chat at a time: a second one took what the first had only begun for done. */
  const settleOne = (id) => L.alone(`look ${id}`, () => lookAt(id).catch((e) => { if (B.alive(id)) throw e; return false; }));
  async function lookAt(id) {
    if (!B.alive(id)) return false;
    let some = false; const k = B.book(id), dirs = new Map(); for (const r of k.recs) if (r.st === "open" || r.st === "done") { const x = L.at(id, r.p); if (x) dirs.set(x.repo, x.dir); }
    // a file in a repository inside a project's repository: he committed it there
    for (const [p, steps] of L.openOf(k)) { const x = L.at(id, p), d = x && inner(x), h = d && await G.head(d); if (!h) continue; const sub = path.relative(d, x.abs).split(path.sep).join("/"), there = await L.inGit(d, h, sub), now = await store.snap(x.abs).catch(() => undefined); if (now === undefined || !store.same(now, there) || store.same(steps[0].b, there)) continue; const br = await G.branch(d); if ((await G.head(d)) !== h) { some = true; continue; } inAlready(k, x.repo, br, h, steps.flatMap((s) => s.recs.map((r) => r.r)), true); some = true; await L.did(id); await L.items(id); L.marks(ctx.S.chats[id].project); }
    for (const [repo, dir] of dirs) {
      const g = await G.where(dir), head = g && await G.head(dir), key = `${id} ${repo}`; if (!head) continue; await sent(id, repo, dir); const now2 = []; for (const [p, steps] of L.openOf(k, (r) => r.p.startsWith(repo + "/"))) { const s = await store.snap(L.at(id, p).abs).catch(() => null); now2.push([p, s && (s.h || s.sig), ...steps.flatMap((x) => x.recs.map((r) => r.r))]); } const sig = JSON.stringify([head, now2, k.commits.filter((c) => c.repo === repo && c.st === "done").map((c) => c.id)]); if (checked.get(key) === sig) continue; checked.set(key, sig); let hit = false; try {
      for (const c of k.commits.filter((x) => x.st === "done" && x.repo === repo && !x.apart).slice(-5)) if (await G.tip(dir, c.hash) && !(await inside(dir, c.hash, head)) && !(await G.maybe(dir, ["for-each-ref", "--count=1", "--contains", c.hash]))) { const anew = !c.in && await twin(dir, c.hash, c.br); B.line(k, anew ? { k: "cm", id: c.id, hash: anew, parent: await G.tip(dir, `${anew}^`) } : { k: "cb", id: c.id }); hit = true; }   // he undid that commit. One that isn't there at all: this is another copy of the repository (Find it)
      const recs = []; for (const [p, steps] of L.openOf(k, (r) => r.p.startsWith(repo + "/"))) { if (inner(L.at(id, p))) continue; const hd = steps[0].recs[0].hd, before = steps.flatMap((s) => s.recs).filter((r) => r.hd !== head).map((r) => r.r); if (!hd || hd === head) continue; const one = new Map([[p, steps]]), x = L.at(id, p), at = (c) => L.inGit(dir, c, g.pre + x.sub), there = await at(head), disk = there && await store.snap(x.abs).catch(() => null);
        if (disk && store.same(disk, there) && !store.same(there, await at(hd))) { recs.push(...before); continue; }      // what a chat wrote on this very commit is never in it: a look during git stash took it for committed. Otherwise he committed the file as it stands: nothing in it is left to commit, also where the lines of two chats can't be told apart
        const now = await build(id, dir, g, head, one); if (now.wait.length || now.list.length || now.gone.length) continue; const was = await build(id, dir, g, hd, one); if (was.wait.length || was.list.length) recs.push(...before); }
      // one change by itself: it is in this commit, and it wasn't in the one the chat wrote on. Whatever stands on the disk by now (tester 4C3, 4C6)
      for (const r of L.openRecs(k)) { const x = r.p.startsWith(repo + "/") && !recs.includes(r.r) && !r.of && !r.pl && !r.u && L.at(id, r.p); if (!x || !r.hd || r.hd === head || inner(x)) continue; const sub = g.pre + x.sub, there = await L.inGit(dir, head, sub), was = await L.inGit(dir, r.hd, sub).catch(() => undefined); if (was === undefined || store.same(there, was)) continue; if (await holdsIt(r, there) && !(await holdsIt(r, was))) recs.push(r.r); }
      const br = recs.length ? await G.branch(dir) : ""; if (recs.length && (await G.head(dir)) !== head) { checked.delete(key); some = true; } else { const l = recs.filter((n) => k.recs.some((r) => r.r === n && r.st === "open")); if (l.length) { inAlready(k, repo, br, head, l); hit = true; } } if (hit) { some = true; await L.did(id); await L.items(id); L.marks(ctx.S.chats[id].project); }
      } catch (e) { checked.delete(key); throw e; }      // cut short (a full disk): the next look does it again
    } return some;
  }
  const soon = new Map(); ctx.on("repo:changed", (x) => { const project = x?.project; if (!project || soon.has(project)) return; const t = setTimeout(() => L.alone(`files ${project}`, async () => { soon.delete(project); /* one waits at most: it sees all that came until it begins */ await settle(B.all().filter((k) => k.recs.length && ctx.S.chats[k.id]?.project === project).map((k) => k.id)); }).then(() => L.hooks.fresh(project)).catch((e) => ctx.log(`settle: ${e.message}`)), 300); t.unref(); soon.set(project, t); });

  // ---------- after a crash
  const watched = new Set();
  /** A push of the Kural before this one: the server is asked for the branch, less and less often, as long as a push may take. Git's own note of it here is not enough: a push that has lost its Kural reaches the server and ends before it writes that. */
  function watch(id, repo, branch) {
    const until = Date.now() + TEN; let t = null, ms = 3000; const look = async () => { const dir = ctx.chats.get(id)?.items.some((i) => i.k === "prs" && i.list.some((r) => r.repo === repo && r.why === "cut")) && dirOf(id, repo); if (!dir || Date.now() > until) return end();
      try { const r = G.trusted(dir) && await remoteOf(dir, branch); if (r) await bring(dir, r.name, branch, await online(dir)); if (watched.has(end)) await sent(id, repo, dir); } catch (e) { ctx.log(`push ${repo}: ${e.message}`); } if (watched.has(end)) { t = setTimeout(look, ms); t.unref?.(); ms = Math.min(ms * 2, 60000); }
    }, end = () => { clearTimeout(t); watched.delete(end); }; watched.add(end); t = setTimeout(look, 0);
  }
  L.hooks.recover = async (k) => {
    for (const c of k.commits.filter((x) => x.st === "wait")) { const dir = dirOf(k.id, c.repo), g = dir && await G.where(dir); if (!g) continue; const tip = await G.tip(dir, `refs/heads/${c.br}`), ok = !!tip && await inside(dir, c.hash, tip), index = path.join(g.gitDir, "index"); if (c.here) try { if (fs.statSync(index + ".lock").mtimeMs >= c.n / 1000 - 5) await files.againSoon(() => (ok ? fs.renameSync(index + ".lock", index) : fs.unlinkSync(index + ".lock"))); } catch { /* it had not come so far */ } B.line(k, { k: ok ? "cd" : "cx", id: c.id }); }
    const left = files.readJson(running) || {}, ended = parent && left.parent === parent ? "Kural’s work had to start again" : "Kural was closed"; if ((Array.isArray(left) ? left : left.ids || []).includes(k.id)) for (const it of ctx.chats.get(k.id)?.items.filter((i) => i.k === "prs") || []) if (it.list.some((r) => /^(busy|wait)$/.test(r.state))) show(k.id, it.id, await Promise.all(it.list.map(async (r) => { if (!/^(busy|wait)$/.test(r.state)) return r; const hash = r.id || k.commits.findLast((q) => q.repo === r.repo && q.st === "done" && q.br === it.branch && q.n / 1000 >= it.at - 5)?.hash || "";
      if (hash && it.what === "commit" && !r.want) return { ...r, id: hash, state: "committed", why: "", can: dirOf(k.id, r.repo) && await remoteOf(dirOf(k.id, r.repo), it.branch) ? "push" : "", text: "not pushed" };      // he only wanted the commit, and it is made: nothing went wrong
      // it was sending: Git may go on with that by itself, and it can have ended well
      if (r.id) { watch(k.id, r.repo, it.branch); return { ...r, state: "refused", why: "cut", can: r.want === "pr" ? "pr" : "", text: `${ended}, and doesn’t know if this was pushed` }; }
      return { ...r, id: hash, state: "refused", why: "cut", text: `not ${hash ? "pushed" : "committed"}, ${ended}` }; })));
  };
  return { plan, sub, handlers: { "commit.plan": (a) => B.still(a.id, () => glance(() => plan(a))), "commit.run": run, "commit.again": again, "commit.takeBack": takeBack }, stop() { D.stop(); for (const t of soon.values()) clearTimeout(t); soon.clear(); for (const f of [...watched]) f(); } };
};
