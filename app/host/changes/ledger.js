// Who changed what. The engine says before and after every tool; everything that happened outside of these moments is somebody
// else's: the user's, another chat's. A chat's own change is then a list of steps (before -> after), and "without this chat" is
// today's file with these steps taken back by a three-way merge, the newest first. In doubt a line is the user's.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), G = require("./git"), makeBook = require("./book"), { count, ops, fine, lines, words, tally, kept } = require("./merge"), { real, nfc, inside: under } = require("../projects/paths"), { junk, breath, look: glance, apart: itself } = require("../core/files"), { writes, names } = require("./writes");
const HOLD = 3000, QUICK = 10000, SHORT = 3000, MANY = 3000, NOISE = new Set(["node_modules", ".git", "__pycache__", ".venv", "venv", "dist", "build", "out", "target", ".next", ".cache"]);

module.exports = (ctx, store) => {
  const B = makeBook(ctx), busy = new Map(), tokens = new Map(), early = new Set() /* commands whose first picture is being taken */, fresh = new Map(), hooks = { page: async () => {} /* a page he just opened comes first */, first: async () => {}, settle: async () => {}, stays: async () => new Map(), recover: async () => {} }, P = () => ctx.areas.projects, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const { snap, same, three } = store;
  const idOf = (chat) => (typeof chat === "string" ? chat : chat.id), meta = (id) => ctx.S.chats[id], base = (p) => p.split("/").pop();
  const projectOf = (id) => ctx.S.projects.find((p) => p.id === meta(id)?.project);
  /** "repo/path" of a project -> {abs, dir, repo, sub}, or null when the repository is not in the project any more. No link is followed below the repository: a link is a file too. */
  const joins = new Map();      // folder -> path in it -> both: one look asks a hundred times for each file
  function place(project, p) { const i = p.indexOf("/"), repo = project?.repos.find((r) => r.id === p.slice(0, i)), sub = p.slice(i + 1); if (!repo || !sub || sub.split("/").includes("..")) return null; const dir = realOf(repo.dir); let m = joins.get(dir); if (!m || m.size > 20000) joins.set(dir, (m = new Map())); let abs = m.get(sub); if (!abs) m.set(sub, (abs = path.join(dir, sub))); return { abs, dir, repo: repo.id, sub }; }
  /** real(), asked once per folder and per breath of the host: after every wait it is asked again, so a link that is swapped or a folder that is moved is never seen late. */
  const reals = breath({ look: true }), realOf = (d) => reals(d, () => real(d));
  /** What all books have of one place on the disk: [{k, recs, moves}], in the order of the chats. The same repository can be in two projects, under two names. */
  function tell(abs) {
    const out = []; for (const pr of ctx.S.projects) for (const r of pr.repos) {
      const d = realOf(r.dir), top = d.endsWith(path.sep) ? d : d + path.sep; if (!abs.startsWith(top)) continue; const p = `${r.id}/${path.sep === "/" ? abs.slice(top.length) : abs.slice(top.length).split(path.sep).join("/")}`;
      for (const x of B.under(p)) if (meta(x.k.id)?.project === pr.id && place(pr, p)?.abs === abs) { const o = out.find((y) => y.k === x.k); if (!o) { out.push(x); continue; } const all = new Set([...o.recs, ...x.recs]); o.recs = x.k.recs.filter((q) => all.has(q)); o.moves = [...o.moves, ...x.moves]; }
    } return out.length > 1 ? out.sort((a, b) => a.k.pos - b.k.pos) : out;
  }
  /** The open records of a place: [[k, r]] */
  const openAt = (abs) => tell(abs).flatMap(({ k, recs }) => recs.filter((r) => r.st === "open").map((r) => [k, r]));
  const at = (id, p) => place(projectOf(id), p);
  /** The repository of a file is not there now (moved, a drive that is off): then nothing can be said about its files, least of all that they were deleted. A disk that doesn't answer is asked by projects, and says missing. */
  async function away(id, p) { const r = projectOf(id)?.repos.find((x) => x.id === p.slice(0, p.indexOf("/"))); return !!r && (r.missing || !(await stood(r.dir, () => fs.promises.stat(r.dir).catch(() => null)))); }
  const stood = breath({ look: true });

  // ---------- one after the other: tools on one file, and undo and commit in one project
  const chains = new Map(); function alone(key, f) { const was = chains.get(key) || Promise.resolve(), now = was.catch(() => {}).then(f); chains.set(key, now); now.catch(() => {}).finally(() => { if (chains.get(key) === now) chains.delete(key); }); return now; }
  const hold = (abs, who) => { if (!busy.has(abs)) busy.set(abs, new Set()); busy.get(abs).add(who); return () => { const s = busy.get(abs); s?.delete(who); if (s && !s.size) busy.delete(abs); }; };
  /** His click on Undo or Redo goes first. What only says how the files stand waits for it (calm), and begins again then: hundreds of files looked at beside it made the click take seconds.
   *  at: when it began to work, 0 while it waits itself, for a commit with slow hooks say: then nobody waits for it. */
  const clicks = new Set(), first = async (f) => { const c = { at: Date.now() }; clicks.add(c); try { return await f(c); } finally { clicks.delete(c); } };
  /** true: it had to wait, and what was read until now is old. 8 s for a click at most, however often it is asked. Only where nothing is held that an Undo waits for. */
  async function calm() { let had = false; while ([...clicks].some((c) => c.at > Date.now() - 8000)) { had = true; await wait(15); } return had; }
  /** While an Undo or Redo writes the files of a chat (an odd number), its answers say nothing: half of it would be read as a change of his. */
  const hush = new Map(), writing = (id) => hush.set(id, (hush.get(id) || 0) + 1);
  /** Who writes: a chat, or one of the agents of a chat (who). Everything an agent does stands in the book of the chat that leads it, so that Review, Undo and the
   *  commit know one work; between themselves they are strangers: one waits for the other, and nobody ends the tool of another. */
  const by = (w) => w.who || w.id;
  /** Waits until nobody else writes there. A tool that never ended doesn't hold for ever. */
  async function free(abs, id) { for (const end = Date.now() + HOLD; Date.now() < end && [...(busy.get(abs) || [])].some((w) => by(w) !== id);) await wait(15); }

  /** Somebody else wrote this file now: a tool that is still running must not get these lines. */
  function foreign(abs, now, but) {
    for (const w of busy.get(abs) || []) if (w !== but && w.file && !w.rec) w.late = { now }; else if (w !== but && w.rec && !same(w.rec.b, now)) try { B.over(B.book(w.id), { k: "rb", r: w.rec.r, b: now }); } catch { /* its chat is gone */ }
    for (const t of [...tokens.values(), ...early]) if (t !== but) t.over.set(abs, now); fresh.delete(abs);
  }
  /** He saved, made, deleted, renamed or discarded something in the editor. */
  ctx.on("bridge:saved", ({ project, path: p }) => { const x = place(ctx.S.projects.find((q) => q.id === project), p); if (x) fresh.delete(x.abs); if (!x || (!busy.has(x.abs) && !tokens.size && !early.size)) return; const now = snap(x.abs).catch(() => null); for (const t of [...tokens.values(), ...early]) { t.over.set(x.abs, now); t.his.add(x.abs); } now.then((s) => foreign(x.abs, s)); });

  /** He saved, and VS Code tidied the text on its way to the disk (format on save, spaces at the ends of lines). was: his text before that. at: when the save began.
   *  What it did to lines that a chat wrote belongs to that chat: else every save would make them his, and Undo would leave them. Only places where every line was
   *  that one chat's, as it wrote it: beside a line of his, or one that stood there before, the place is his. */
  async function tidied({ project, path: p, before: was, at: when }) {
    const x = typeof was === "string" && place(ctx.S.projects.find((q) => q.id === project), p); if (!x || busy.has(x.abs) || tokens.size || early.size || !openAt(x.abs).length) return;
    const now = await snap(x.abs).catch(() => null); if (!plain(now) || !now || busy.has(x.abs) || tokens.size || early.size || told(x.abs).some((q) => (q.r?.at || 0) >= when)) return;      // a chat wrote meanwhile: nobody can say any more
    const from = store.make(Buffer.from(was, "utf8"), now.m); if (same(from, now) || !plain(from)) return; const open = new Map(openAt(x.abs).map(([k, r]) => [r, k])), { who } = tale(x.abs, from); if (!who) return;
    const by = new Map(), T = textOf(from), signs = (t) => t.replace(/[^\p{L}\p{N}_]/gu, "");
    // lines beside each other that only got other spaces and signs are looked at one by one
    const each = (o) => (o.l.length === o.e - o.s && o.l.every((y, i) => signs(y) === signs(T[o.s + i])) ? o.l.map((y, i) => ({ s: o.s + i, e: o.s + i + 1, l: [y] })) : [o]);
    for (const o of fine(ops(T, textOf(now))).flatMap(each)) { const l = o.s < o.e ? who.slice(o.s, o.e) : [who[o.s - 1], ...(o.s < who.length ? [who[o.s]] : [])], k = open.get(l[0]); if (k && l.every((r) => open.get(r) === k)) by.set(k, [...(by.get(k) || []), { ...o, rec: l.at(-1) }]); }
    let done = [], b = from; for (const [k, l] of by) {
      done = [...done, ...l].sort((q, r) => q.s - r.s || q.e - r.e); const a = put(from, done), rec = l.map((o) => o.rec).sort((q, r) => r.n - q.n)[0]; if (same(a, b)) continue;
      B.line(k, { k: "r", n: B.next(), at: Date.now(), turn: rec.turn, tool: rec.tool, p: rec.p, b, a, u: "", hd: rec.hd, ...(rec.by ? { by: rec.by } : {}) }); b = a;
    }
    if (b !== from) for (const [k, l] of by) await touched(k.id, [l[0].rec.p], false);
  }
  ctx.on("bridge:saved", (x) => { if (x?.before !== undefined) tidied(x).catch((e) => ctx.log(`changes: ${x.path}: ${e.message}`)); });

  // ---------- before and after a file tool
  /** No copy, no tool: without what stood there before, nothing can be undone. The engine refuses the tool with this sentence. */
  function noCopy(e, what) { if (e.why) return e; ctx.log(`changes: no copy of ${what}: ${e.stack}`); return ctx.no("copy", `Kural can’t keep a copy of ${what}: ${/^(ENOSPC|EDQUOT|EFBIG)$/.test(e.code) ? "the disk is full" : /^(EACCES|EPERM|EROFS)$/.test(e.code) ? "it has no permission for that" : e.code || e.message}. So nothing was changed.`); }
  async function before({ chat, turn, who = "", paths, tool = "" }) {
    const id = idOf(chat), project = projectOf(id); if (!project) return;
    if (owing.size || project.repos.some((r) => r.missing && (paths || []).some((f) => under(r.dir, String(f))))) await P().look?.(); if (owing.size) await sift([...owing]);      // a folder may be back, and what an older write did there is not of this one
    const l = [...new Map((paths || []).map((f) => [f, P().rel(f, project.id)]).filter(([, r]) => r?.project === project.id && r.sub && !/^\.git(\/|$)/.test(r.sub)).map(([f, r]) => [r.path, { ...place(project, r.path), said: f }])).entries()]; if (!l.length) return;
    // his unsaved text goes to disk first; when it can't, the tool is refused: it would change the file under him
    let saved; try { saved = await P().bridge?.save(project.id, l.map(([, x]) => x.abs)); } catch (e) { ctx.log(`changes: his open text is not saved: ${e.message}`); }
    if (typeof saved === "string") throw ctx.no("unsaved", saved);
    const begun = []; for (const [p, { abs, dir, said }] of l) {
      await free(abs, who || id); const k = B.book(id), r = B.next(), w = { id, who, said, rec: null, file: true }, let_go = hold(abs, w);
      try { let mk, up = path.dirname(abs); while (up !== dir && !fs.existsSync(up)) { mk = path.relative(dir, up); up = path.dirname(up); } B.line(k, { k: "b", r, at: Date.now(), turn, tool, p, b: await snap(abs, { safe: true }), ...(mk ? { mk } : {}), ...(who ? { by: who } : {}) }, true); w.rec = k.recs.find((x) => x.r === r); w.abs = abs; w.let_go = let_go; if (w.late && !same(w.rec.b, w.late.now)) B.line(k, { k: "rb", r, b: w.late.now }); begun.push(w); } catch (e) { for (const x of [...begun, w]) { (x === w ? let_go : x.let_go)(); if (x.rec) try { B.over(k, { k: "x", r: x.rec.r }); /* also on a full disk: what he writes there now is his */ } catch { B.drop(k, x.rec); } } throw noCopy(e, base(p)); }
    }
  }
  const waiting = (id) => [...busy.values()].flatMap((s) => [...s]).filter((w) => w.id === id && w.rec);
  const isThere = (dir) => fs.promises.stat(dir).then(() => true, () => false);
  /** What stands there now, or undefined: its whole repository is gone (a drive, a share), and that says nothing about the file, least of all that it was deleted. */
  async function seen(abs, p) { return (await snap(abs, { held: true })) || ((await isThere(path.resolve(abs, ...p.split("/").slice(1).map(() => "..")))) ? snap(abs, { held: true }) : undefined); }
  /** A tool ended. u: why it is not sure that the change is the tool's. on: when its repository is gone the write goes on waiting, for the end of the answer. */
  async function finish(w, u = "", on = false) {
    const k = B.book(w.id), rec = w.rec, x = at(w.id, rec.p); let over = true; try { const hd = x ? await headOf(x.dir) : "", a = await seen(w.abs, rec.p); if (a === undefined) { over = !on; return null; } if (a?.d || same(rec.b, a)) { B.over(k, { k: "x", r: rec.r }); return null; } B.over(k, { k: "a", r: rec.r, n: B.next(), a, u, hd }, true); foreign(w.abs, a, w); if (!u) { fresh.set(w.abs, { rec, at: Date.now() }); if (fresh.size > 500) fresh.delete(fresh.keys().next().value); } return rec; } finally { if (over) w.let_go(); }
  }
  /** again: his own hooks (a formatter) ran after the tool. What they wrote belongs to it, unless somebody else wrote there in between. */
  async function after({ chat, turn, who = "", paths, again }) {
    const id = idOf(chat), project = projectOf(id), hit = []; if (!project) return;
    if (again) { for (const f of new Set(paths || [])) { const p = P().rel(f, project.id)?.path, x = p && at(id, p), w = x && fresh.get(x.abs), rec = w?.rec; if (!rec || (rec.by || "") !== who || rec.p !== p || String(rec.turn) !== String(turn) || !openRecs(B.book(id)).includes(rec)) continue; const a = await seen(x.abs, p).catch(() => undefined); if (fresh.get(x.abs) !== w || a === undefined || a?.d || same(a, rec.a)) continue; const n = B.next(), k = B.book(id); B.over(k, { k: "r", n, at: Date.now(), turn, tool: rec.tool, p, b: rec.a, a, u: Date.now() - w.at > QUICK ? "cmd" : "", hd: rec.hd, ...(who ? { by: who } : {}) }); foreign(x.abs, a, null); hit.push(p); } if (hit.length) await touched(id, hit); return; }
    for (const f of new Set(paths || [])) { const r = P().rel(f, project.id), w = waiting(id).filter((y) => (y.who || "") === who && (y.said === f /* its folder may count as missing for a moment */ || (r && y.rec.p === r.path)) && String(y.rec.turn) === String(turn)).sort((a, b) => a.rec.r - b.rec.r)[0]; if (w) { const rec = await finish(w, "", true); if (rec) hit.push(rec.p); } } if (hit.length) await touched(id, hit); return hit;
  }
  /** Tools of an answer that is over and never said "after". What changed right after the start was the tool. */
  async function closeOpen(id, cut, who) { const hit = [], end = (w, u) => finish(w, u).then((r) => { if (r) hit.push(r.p); }, (e) => ctx.log(`changes: ${w.rec.p}: ${e.message}`)); for (const w of waiting(id)) { if (who && w.who !== who) continue; let u = cut; if (!u) try { const st = await fs.promises.stat(w.abs); if (st.mtimeMs - w.rec.at > QUICK) u = "cut"; } catch { /* the file is gone */ } await end(w, u); }
    for (const rec of B.book(id).recs.filter((r) => r.st === "wait" && (!who || r.by === who))) { const x = at(id, rec.p); if (x) await end({ id, rec, abs: x.abs, let_go() {} }, "cut"); if (rec.st === "wait") owing.add(id); } return hit; }          // the disk was full when they ended
  /** Writes whose end nobody could see: the answer was over, and the repository was gone or the file could not be read. */
  const owing = new Set(), unseen = (id) => (owing.has(id) ? B.book(id).recs.filter((r) => r.st === "wait" && !r.of && !waiting(id).some((w) => w.rec === r)) : []);
  /** They are ended once it is there again. Then the answer gets its line about the files. */
  async function settle(id) {
    const hit = []; for (const rec of unseen(id)) { const x = at(id, rec.p); if (x && !(await away(id, rec.p))) try { if (rec.st === "wait" && await finish({ id, rec, abs: x.abs, let_go() {} }, "cut")) hit.push(rec); } catch (e) { ctx.log(`changes: ${rec.p}: ${e.message}`); } } if (!unseen(id).length) owing.delete(id); if (!hit.length) return;
    itself(() => setImmediate(async () => { try { await touched(id, hit.map((r) => r.p)); const c = ctx.chats.get(id), k = B.book(id); for (const r of hit) if (c && k.ended.has(String(r.turn)) && !c.items.some((i) => i.k === "files" && String(i.turn) === String(r.turn))) { const f = numbers(k, (y) => String(y.turn) === String(r.turn)); if (f.length) ctx.chats.add(c, { k: "files", f, turn: r.turn }); } } catch (e) { ctx.log(`changes ${id}: ${e.message}`); } }));
  }
  ctx.on("state", (k) => { if (k === "projects") for (const id of owing) if (B.alive(id)) sift(id).catch((e) => ctx.log(`changes ${id}: ${e.message}`)); else owing.delete(id); });

  // ---------- before and after a command: it can write anywhere, so all repositories are compared
  const headOf = G.head;
  async function walk(dir) { const out = [], todo = [""]; while (todo.length && out.length <= MANY) { const r = todo.shift(); let l; try { l = await fs.promises.readdir(path.join(dir, r), { withFileTypes: true }); } catch { continue; } for (const e of l) { const p = nfc(r ? `${r}/${e.name}` : e.name); if (junk(p)) continue; if (e.isDirectory()) { if (!NOISE.has(e.name)) todo.push(p); } else out.push(p); } } return out.length > MANY ? null : out; }
  async function many(l, f, n = 16) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, l.length) }, async () => { while (i < l.length) await f(l[i], i++); })); }
  /** all: when Git fails there, the folder is read without it. */
  async function look(dir, all) {
    let g = await G.where(dir); const files = {}, { list, inner = [] } = (g && await G.around(dir, g).catch((e) => { if (!all) throw e; ctx.log(`changes: ${dir}: ${e.message}`); g = null; })) || { list: await walk(dir) }; if (!list) return null;    // a big folder without Git: nobody can say what changed there
    let kept = 0; await many(list, async (sub, i) => { const s = await snap(path.join(dir, sub), { light: i >= MANY || kept > 300e6 }).catch((e) => { if (e.copy) throw e; }); if (s && !s.x) kept += s.z; if (s !== undefined) files[sub] = s; }); return { git: !!g, pre: g?.pre || "", head: g ? await G.head(dir) : "", files, inner };
  }
  const fromGit = new Map();
  /** Git turns the line ends of a file round on its way to the disk (Git for Windows does it with every text), and takes both for the same: the text with the
      ends it has in Git, or null when that isn't so. sha: its name in Git, so nothing has to be asked. */
  function asStored(buf, sha) { if (!buf.includes("\r\n")) return null; const lf = Buffer.from(buf.toString("latin1").replace(/\r\n/g, "\n"), "latin1"); return crypto.createHash(sha.length === 64 ? "sha256" : "sha1").update(`blob ${lf.length}\0`).update(lf).digest("hex") === sha ? lf : null; }
  /** Does the file on the disk have the ends that Git has? Kural and Claude write such files, a checkout makes the others. */
  async function unix(dir, p) { const g = await G.where(dir), s = g && await snap(path.join(g.top, p)).catch(() => null); if (!plain(s) || !s.z) return false; return ends(s.h, () => { const t = store.text(s), two = t.split("\r\n").length - 1; return two * 2 < t.split("\n").length - 1; }); }
  /** A file as Git has it in a commit, with the line ends it has on the disk now, or would have there. null: not there. */
  async function inGit(dir, commit, p) { const v = await inGit1(dir, commit, p); return v?.lf && await unix(dir, p) ? v.lf : v && v.s; }
  /** What stood on the disk before a command, when that was `b` with the other line ends: Python, for one, turns them round without a word. A whole Undo brings it back. */
  async function exact(dir, commit, p, b) { const v = await inGit1(dir, commit, p); if (!v?.lf || !b) return null; const z = await G.sizeOf(dir, p, v.sha), x = z === v.s.z ? v.s : z === v.lf.z ? v.lf : null; return x && !same(x, b) ? x : null; }
  async function inGit1(dir, commit, p) {
    const e = await G.entry(dir, commit, p); if (!e) return null; const old = fromGit.get(keyOf(e, p, dir)); if (old) return old; const r = await G.run(dir, ["cat-file", e.mode === "120000" ? "blob" : "--filters", e.mode === "120000" ? e.sha : `${commit}:${p}`]); if (r.code) throw new Error(r.err); return keep(dir, e, p, r.out);
  }
  const keyOf = (e, p, dir) => `${e.sha} ${e.mode} ${p} ${dir}`;
  function keep(dir, e, p, out) { const s = out.length > 10 << 20 ? { x: 1, z: out.length, sig: e.sha } : e.mode === "120000" ? store.make(out, 0o777, { l: 1 }) : store.make(out, e.mode === "100755" ? 0o755 : 0o644), lf = s.x || s.l ? null : asStored(out, e.sha), v = { s, ...(lf ? { lf: store.make(lf, s.m), sha: e.sha } : {}) }; fromGit.set(keyOf(e, p, dir), v); if (fromGit.size > 5000) fromGit.delete(fromGit.keys().next().value); return v; }
  /** Many files as Git has them in the commit he is on (or in this one), asked in one go. What fails here is asked one by one, with its reason. */
  async function ahead(l, commit) {
    const by = new Map(); for (const x of l) if (x.dir) by.set(x.dir, [...(by.get(x.dir) || []), x.sub]); for (const [dir, subs] of by) if (subs.length > 3) try {
      const g = await G.where(dir), head = g && (commit || await G.head(dir)); if (!head) continue; const paths = subs.map((s) => g.pre + s); await G.entriesOf(dir, head, paths); const need = []; for (const p of paths) { const e = await G.entry(dir, head, p); if (e && e.mode !== "120000" && !p.includes("\n") && !fromGit.has(keyOf(e, p, dir))) need.push([e, p]); }
      if (need.length > 3) for (let i = 0; i < need.length; i += 100) (await G.blobs(dir, need.slice(i, i + 100).map(([e, p]) => [e.sha, p]))).forEach((b, j) => { if (b) keep(dir, ...need[i + j], b); });
    } catch (e) { ctx.log(`git ahead: ${e.message}`); }
  }
  /** Repositories inside a repository (a clone, a submodule): the outer Git says nothing about their files, so each one is looked at by itself. */
  const INNER = 40;
  async function inside(dirs, name, dir, l) { await many(l.slice(0, INNER), async (p) => { const key = `${name}/${p}`, d = path.join(dir, p); if (Object.keys(dirs).length >= 2 * INNER) return; const x = await look(d).catch((e) => { if (e.copy) throw e; return null; }); if (x?.git && !x.pre) { dirs[key] = { ...x, dir: d }; await inside(dirs, key, d, x.inner); } }, 8); }
  async function bashBefore({ chat, turn, who = "", cwd = "", command = "", plan = false /* what it changes goes back */ }) {
    const id = idOf(chat), project = projectOf(id); if (!project) return null; const n = B.next(), signs = new Map(), t = { id, who, turn, n, plan, cwd: cwd && real(cwd) /* as the files are named, not by a link or a short name of Windows */, command, signs, at: Date.now(), over: new Map(), his: new Set(), dirs: {}, two: false, file: path.join(B.dir(id), `command-${n}.json`) }; early.add(t);
    try { await Promise.all(project.repos.map(async (r) => { const dir = real(r.dir); if (!fs.existsSync(dir)) return; const x = await look(dir, true).catch((e) => { if (e.copy) throw e; ctx.log(`changes: ${r.id}: ${e.message}`); return null; }); if (!x) return signs.set(r.id, ""); t.dirs[r.id] = { ...x, dir }; await inside(t.dirs, r.id, dir, x.inner); }));
    for (const [at, d] of Object.entries(t.dirs)) signs.set(at, G.sign(d.dir)); /* with the repositories inside them */
      fs.writeFileSync(t.file, JSON.stringify({ id, who, turn, n, at: t.at, dirs: t.dirs }), { mode: 0o600 }); } catch (e) { fs.rmSync(t.file, { force: true }); throw noCopy(e, "the files of this project"); } finally { early.delete(t); }
    for (const o of tokens.values()) if (o.id !== id && Object.values(o.dirs).some((x) => Object.values(t.dirs).some((y) => x.dir === y.dir))) { o.two = true; if (!o.behind) t.two = true; }
    tokens.set(n, t); t.from = Date.now(); return n;
  }
  /** Returns what it changed. */
  /** A command that runs on in the background (in Plan it counts until it ends or the answer does): the commands of other chats beside it stay sure. */
  const bashBehind = (token) => { const t = tokens.get(token); if (t) t.behind = true; };
  /** back(id, records): what the command changed goes back before anybody hears of it (Plan, undo.js). No branch is made for such a change. */
  async function bashAfter(token, back = null) { const t = tokens.get(token); if (!t || t.done) return []; t.done = true; t.long = Date.now() - t.from > SHORT; try { const hit = await compare(t, t.two ? "two" : ""); fs.rmSync(t.file, { force: true }); if (hit.length && back) await back(t.id, t.recs); if (hit.length) await touched(t.id, hit, !back);
    const project = meta(t.id)?.project, told = new Set(hit.map((p) => p.split("/")[0])); for (const [at, was] of t.signs) { const repo = at.split("/")[0]; if (told.has(repo) || (was && G.sign(t.dirs[at].dir) === was)) continue; told.add(repo); ctx.fire("repo:changed", { project, repo }); } P()?.stale?.(project); return hit; } finally { tokens.delete(token); } }     // when it fails, the next start compares with this file
  /** Lines of a file, as it stood before the command, that are neither in Git nor from this chat: his, or another chat's. */
  async function notOurs(t, was, sub, repo, s) {
    if (!was.git || !s || s.x || s.l || s.b) return []; const git = await inGit(was.dir, was.head, was.pre + sub), mine = B.book(t.id).recs.filter((r) => r.p === `${repo}/${sub}` && (r.st === "open" || r.st === "done")), rest = mine.length ? (await without(steps(mine), s, "theirs")).to : s;
    // lines of his that came along with an earlier renaming stay his (hl), however often the file is moved
    const known = new Set(mine.flatMap((r) => (r.hl ? lines(store.text(r.hl)) : []))), kept = known.size ? lines(store.text(s)).filter((l) => known.has(l.endsWith("\n") ? l : l + "\n")) : [];
    if (!rest || rest.x || same(rest, git)) return kept; const old = new Set(git && !git.x ? lines(store.text(git)) : []); return [...new Set([...kept, ...lines(store.text(rest)).filter((l) => !old.has(l))])];
  }
  const PLAIN = (l) => l.trim().length > 5;                     // a bracket or "else" stands in every file
  /** Files that got such lines out of another file: renamed, copied, or moved over by a script. Both sides wait until he looked. */
  async function carried(t, was, repo, diff) {
    const out = new Map(), hers = (sub, l) => out.set(sub, [...(out.get(sub) || []), ...l]), got = diff.filter((d) => d.a && !d.a.x && !d.a.l && d.a.z && !was.files[d.sub]?.x).map((d) => { const old = new Set(d.b && !d.b.x ? lines(store.text(d.b)) : []); return { d, l: new Set(lines(store.text(d.a)).filter((l) => !old.has(l) && PLAIN(l))) }; }); if (!got.length || !was.git) return out;
    for (const [sub, s] of Object.entries(was.files)) {
      if (!s || s.x) continue; const to = got.filter((g) => g.d.sub !== sub); let own = null, all = null;
      for (const g of to) {
        if (!same(s, g.d.a)) { if (s.b || s.l || g.d.a.b) continue; all ??= [...new Set(lines(store.text(s)).filter(PLAIN))]; if (!all.some((l) => g.l.has(l))) continue; } own ??= s.b ? [""] : await notOurs(t, was, sub, repo, s); if (!own.length) break;
        const like = same(s, g.d.a) || all.filter((l) => g.l.has(l)).length * 2 >= all.length; if (like || own.filter((l) => PLAIN(l) && g.l.has(l)).length > 2) { hers(g.d.sub, own); if (diff.some((d) => d.sub === sub && !d.a) && !out.has(sub)) hers(sub, own); }
      }
    } return out;
  }
  /** Lines a command only moved: they stood in another file before it ran, and not in this one. From a file it is mostly made of, every line; from any other only
      long ones, a bracket stands everywhere. Map sub -> {l, cf, whole} */
  function brought(t, repo, diff) {
    const out = new Map(), new_ = diff.filter((d) => plain(d.a)).map((d) => { const had = new Map(); for (const x of textOf(d.b)) had.set(x, (had.get(x) || 0) + 1); return { d, l: new Set(textOf(d.a).filter((x) => { const n = had.get(x) || 0; if (n) had.set(x, n - 1); return !n; })) }; }).filter((x) => x.l.size); if (!new_.length) return out;
    const from = new Map(); for (const [r, was] of Object.entries(t.dirs)) for (const [sub, s] of Object.entries(was.files)) if (plain(s)) from.set(`${r}/${sub}`, s); for (const d of diff) if (plain(d.b)) from.set(`${repo}/${d.sub}`, d.b);
    const in_ = new Map(); new_.forEach(({ l }, i) => { for (const x of l) in_.has(x) ? in_.get(x).push(i) : in_.set(x, [i]); });      // a line -> who got it: with hundreds of files on both sides nobody is held against everybody
    for (const [p, s] of from) { const all = new Set(textOf(s)), hits = new Map(); for (const x of all) for (const i of in_.get(x) || []) hits.has(i) ? hits.get(i).push(x) : hits.set(i, [x]); for (const [i, hit] of [...hits].sort((a, b) => a[0] - b[0])) { const { d, l } = new_[i]; if (p === `${repo}/${d.sub}`) continue; const whole = hit.length * 2 >= all.size || hit.length * 2 >= l.size, take = whole ? hit : hit.filter(PLAIN); if (!take.some((x) => x.trim())) continue; const o = out.get(d.sub) || { l: new Set(), cf: [], whole: false }; take.forEach((x) => o.l.add(x)); o.cf.push(p); o.whole ||= whole; out.set(d.sub, o); } }
    return out;
  }
  /** Waits until no file tool of another chat holds the file. true: it still does. */
  async function held(abs, id) { const some = () => [...(busy.get(abs) || [])].some((w) => by(w) !== id && w.rec); if (some()) await free(abs, id); return some(); }
  /** he: the editor named this file, or a folder above it, while the command ran. */
  const named = (t, abs, dir) => { for (let d = abs; d.length > dir.length; d = path.dirname(d)) if (t.his.has(d)) return true; return false; };
  async function compare(t, u) {
    const k = B.book(t.id), hit = []; if (!B.alive(t.id)) return hit;
    for (const [repo, was] of Object.entries(t.dirs)) {
      const { dir, pre } = was, others = [...tokens.values()].filter((o) => o !== t && o.id === t.id && !o.done), now = await look(dir).catch((e) => { if (e.copy) throw e; return null; }); if (!now) continue; const gone = !(await isThere(dir)), moved = was.git && now.git && was.head !== now.head, all = [...new Set([...Object.keys(was.files), ...Object.keys(now.files)])].filter((s) => !/(^|\/)\.git(\/|$)/.test(s)), diff = [];
      if (was.git && was.head) await ahead(all.filter((s) => !Object.hasOwn(was.files, s)).map((sub) => ({ dir, sub })), was.head);      // two programs for each file were most of the time of a command that changed hundreds
      if (moved && now.head) await ahead(all.map((sub) => ({ dir, sub })), now.head);
      for (const sub of all) {
        const abs = path.join(dir, sub), knew = Object.hasOwn(was.files, sub); let a = Object.hasOwn(now.files, sub) ? now.files[sub] : await snap(abs).catch(() => undefined), b = knew ? was.files[sub] : was.git ? await inGit(dir, was.head, pre + sub) : null, clean = !knew;
        const two = busy.has(abs) && await held(abs, by(t)) && [...(busy.get(abs) || [])].some((w) => w.id !== t.id); if (t.over.has(abs)) { b = await t.over.get(abs); clean = false; a = await snap(abs).catch(() => undefined); }
        if (a === undefined || a?.d || b?.d || same(a, b) || (a?.x && b?.x && a.sig === b.sig)) continue; if (moved && clean && same(a, await inGit(dir, now.head, pre + sub))) continue;     // it came with a commit, a pull or another branch, not from the chat
        diff.push({ sub, abs, a, b, two, ex: clean && was.git ? await exact(dir, was.head, pre + sub, b).catch(() => null) : null });
      }
      const memo = new Map(), none = new Set(), from = (u ? null : await carried(t, was, repo, diff)) || new Map(), new_ = brought(t, repo, diff), old = new Map(), rules = diff.some((d) => /(^|\/)\.gitignore$/.test(d.sub)), left = diff.some((d) => !d.a);
      // moved lines that no chat wrote where they came from, and that Git hasn't got there: not from this chat
      for (const o of new_.values()) for (const p of o.cf) { const x = at(t.id, p); if (x?.dir === dir && was.git) { if (!old.has(p)) old.set(p, new Set(textOf(await inGit(dir, was.head, pre + x.sub).catch(() => null)))); for (const y of old.get(p)) o.l.delete(y); } }      // what Git has there is safe
      if (!u) for (const [sub, o] of new_) { if (from.has(sub) || !o.whole) continue; const known = new Set(); for (const p of o.cf) { const x = at(t.id, p); if (!x) continue; for (const y of hooks.written(x.abs, none, memo)) known.add(y); } const l = [...o.l].filter((y) => y.trim() && !known.has(y.endsWith("\n") ? y : y + "\n")); if (l.some(PLAIN) || l.length > 2) from.set(sub, l); }
      for (const d of diff) {
        let sure = u || (gone ? "cut" /* deleted by the command, or a drive that went away: undone when the folder is there again, after a question */ : d.two ? "two" : from.has(d.sub) ? "own" : (t.long || named(t, d.abs, dir) || (t.plan && !names(t.command, t.cwd, d.abs))) && ![t, ...others].some((o) => writes(o.command, o.cwd, d.abs)) ? "cmd" : ""); if (!d.b && d.a && !Object.hasOwn(was.files, d.sub)) { const st = await fs.promises.lstat(d.abs).catch(() => null); if (st?.birthtimeMs && st.birthtimeMs < t.at - 1000) { if (rules) continue; if (!left) sure ||= "cut"; } }   // it was there before, only hidden by .gitignore: his file
        const n = B.next(); B.over(k, { k: "r", n, at: t.at, turn: t.turn, tool: "Bash", p: `${repo}/${d.sub}`, b: d.b, a: d.a, ...(d.ex ? { ex: d.ex } : {}), u: sure, hd: now.head, ...(from?.has(d.sub) ? { hl: store.ofText([...new Set(from.get(d.sub))].map((x) => (x.endsWith("\n") ? x : x + "\n")).join("")) } : {}), ...(new_.get(d.sub)?.l.size ? { cr: store.ofText([...new_.get(d.sub).l].map((x) => (x.endsWith("\n") ? x : x + "\n")).join("")), cf: new_.get(d.sub).cf } : {}), ...(t.who ? { by: t.who } : {}) }); (t.recs ||= []).push(n); foreign(d.abs, d.a, t); hit.push(`${repo}/${d.sub}`);
      }
    }
    return hit;
  }

  // ---------- steps of a chat in one file
  /** Records of one file as steps {b, a, recs}, the oldest first. Steps nobody came between are one step; a step that ends where it began is none. */
  function steps(recs) {
    const out = []; for (const r of [...recs].sort((x, y) => x.n - y.n)) { const l = out.at(-1); if (l && same(l.a, r.b)) { l.a = r.a; l.recs.push(r); } else out.push({ b: r.b, a: r.a, recs: [r] }); while (out.length && same(out.at(-1).a, out.at(-1).b)) out.pop(); } return out;
  }
  /** The name of a repository as the pages show it. */
  const nameOf = (id, repo) => projectOf(id)?.repos.find((r) => r.id === repo)?.name || repo;
  const openRecs = (k, p) => (p ? B.recsOf(k, p) : k.recs).filter((r) => r.st === "open");
  /** path -> steps of everything open that has an effect. */
  function openOf(k, pick = () => true) { const m = new Map(); for (const r of openRecs(k)) if (pick(r) && !dropped(k.id, r)) { if (!m.has(r.p)) m.set(r.p, []); m.get(r.p).push(r); } for (const [p, l] of m) { const s = steps(l); s.length ? m.set(p, s) : m.delete(p); } return m; }
  /** Takes steps back, the newest first. */
  async function without(list, cur, how) { let clash = 0; for (const s of [...list].reverse()) { const r = await three(s.a, cur, s.b, { how }); cur = r.to; clash += r.clash; } return { to: cur, clash }; }
  const plain = (s) => s && !s.x && !s.b && !s.l;
  /** What was taken back in this file although some lines had to stay, as steps, the undo itself among them: lines of a chat that stand there and that
      no chat speaks of any more (but: an undo that is taken back itself right now). Whoever wrote on top of them would otherwise seem to build on something of the user's. */
  function past(abs, but = []) {
    const l = [], add = (r) => { if (!l.some((x) => x.recs[0].r === r.r)) l.push({ b: r.b, a: r.a, recs: [r] }); }, here = (k, p) => at(k.id, p)?.abs === abs;
    for (const k of B.all()) {
      for (const u of k.undos) if (u.st === "done" && !isShut(abs, u.u)) for (const f of u.files) if (f.cl && here(k, f.p)) { k.recs.filter((r) => f.recs.includes(r.r)).forEach(add); add({ r: u.u, n: u.u, b: f.from, a: f.to }); }
    }
    for (const { k, recs } of tell(abs)) for (const r of recs) if (r.cl && r.of && !isShut(abs, r.n) && !but.includes(r) && (r.st === "open" || r.st === "done")) { k.recs.filter((x) => r.of.includes(x.r)).forEach(add); add(r); }
    return l.sort((a, b) => a.recs[0].n - b.recs[0].n);
  }
  /** Lines were taken out of a file (cur -> to). Where they stood on top of such left lines, these go as well; nothing else is touched. */
  async function sweep(abs, cur, to, but) {
    if (!plain(cur) || !plain(to) || same(cur, to)) return to; const l = past(abs, but); if (!l.length) return to; const t = (await without(l, to, "ours")).to; if ((t && !plain(t)) || same(t, to)) return to;
    const T = textOf(to), hit = []; let d = 0; for (const o of fine(ops(textOf(cur), T))) { hit.push([o.s + d, o.s + d + o.l.length]); d += o.l.length - (o.e - o.s); }
    const plus = new Set(l.flatMap((s) => added(s.b, s.a))), off = new Set(added(to, cur).filter((x) => x.trim())), minus = new Set(l.flatMap((s) => added(s.a, s.b)).filter((x) => !off.has(x)));      // only what a chat put there goes, only what one took comes back: a line of his that changed places in between would be half moved, and gone
    return put(to, fine(ops(T, textOf(t))).filter((q) => hit.some(([s, e]) => (q.s < q.e ? q.s < e && q.e > s : q.s <= e && q.e >= s)) && T.slice(q.s, q.e).every((x) => plus.has(x)) && q.l.every((x) => minus.has(x))));
  }
  /** These changes of lines, made in a file. */
  function put(s, l) { const T = textOf(s); let t = "", p = 0; for (const o of [...l, null]) { for (const x of [...T.slice(p, o ? o.s : T.length), ...(o ? o.l : [])]) t += (t && !t.endsWith("\n") ? "\n" : "") + x; if (o) p = o.e; } return l.length ? (t ? store.ofText(t, s.m) : null) : s; }
  /** Ranges [from, to] of lines, from 1, as he reads them: "line 4", "L4-L6 and L9". */
  function inWords(l) { if (!l.length) return ""; const t = l.slice(0, 3).map(([x, y]) => (x >= y ? `L${x}` : `L${x}-L${y}`)); if (l.length > 3) t.push("more"); if (t.length === 1 && l[0][0] >= l[0][1]) return `line ${l[0][0]}`; return `${t.length > 1 ? `${t.slice(0, -1).join(", ")} and ${t.at(-1)}` : t[0]}`; }
  /** The lines of a that differ in b; not: the ones that differ in this text too. */
  function lineOf(a, b, not) {
    const A = textOf(a), hit = (x) => { const m = new Set(); for (const o of ops(A, textOf(x))) { if (o.s === o.e) m.add(Math.min(o.s, Math.max(A.length - 1, 0))); for (let i = o.s; i < o.e; i++) m.add(i); } return m; }, off = not === undefined ? new Set() : hit(not), out = [];
    for (const i of [...hit(b)].sort((x, y) => x - y)) if (!off.has(i)) out.at(-1)?.[1] === i ? out.at(-1)[1]++ : out.push([i + 1, i + 1]); return inWords(out);
  }
  /** The lines of the file (now) where a chat's change (from -> to) stands on something that is not in the commit (base): "line 4". */
  function beneath(base, from, to, now) {
    if (![from, to, now].every(plain) || (base && !plain(base))) return ""; const at = (l) => { let d = 0; return l.map((o) => { const s = o.s + d; d += o.l.length - (o.e - o.s); return [s, s + o.l.length, o]; }); }, his = at(ops(textOf(base), textOf(from))), l = at(ops(textOf(from), textOf(to))).filter(([, , o]) => his.some(([s, e]) => o.s <= e && o.e >= s)), T = textOf(to), N = textOf(now), back = ops(T, N), go = (n) => { let d = 0; for (const o of back) if (o.e <= n) d += o.l.length - (o.e - o.s); return n + d; };
    return inWords(l.map(([s, e]) => [go(s) + 1, Math.max(go(s) + 1, go(e - 1) + 1)]));
  }
  /** What chats he deleted since had changed and not committed in this file: their lines still stand there, and are not his. [{title, recs}] */
  const graves = new Map();
  async function buried(id, p) {
    const top = path.join(ctx.data, "deleted"); let l = []; try { l = await fs.promises.readdir(top); } catch { return []; } const out = [], pr = meta(id)?.project;
    for (const d of l) { if (!graves.has(d)) graves.set(d, B.read(path.join(top, d))); const x = graves.get(d), recs = x.recs.filter((r) => r.st === "open" && r.p === p); if (recs.length && (!x.project || x.project === pr)) out.push({ title: x.title, recs }); } return out;
  }
  /** Who changed lines of these steps since: "" nobody, "you", "own" this chat itself, "other" another one. */
  async function since(id, p, mine, now) {
    const recs = mine.flatMap((s) => s.recs), n = recs[0].n, { abs } = at(id, p), k = B.book(id), r = await without(mine, now, "ours"); if (!r.clash) return "";
    for (const [who, l] of [["own", k.recs.filter((x) => x.p === p && (x.st === "open" || x.st === "done") && !B.gone(k, x))], ...others(id, abs, ["open", "done"]).map((o) => ["other", o.recs])]) { const late = steps(l.filter((x) => x.n > n && !recs.includes(x))); if (late.length && (await without(mine, (await without(late, now, "theirs")).to, "ours")).clash < r.clash) return who; } return "you";
  }
  /** Lines that only he changed since, taken back word by word: his words stay. null: that is no way. */
  async function apart(id, p, mine, now) { return plain(now) && (await since(id, p, mine, now)) === "you" ? without(mine, now, "words") : null; }
  const others = (id, abs, st = ["open"]) => tell(abs).filter(({ k }) => k.id !== id).flatMap(({ k, recs }) => { const l = recs.filter((r) => st.includes(r.st) && !dropped(k.id, r)); return l.length ? [{ k, recs: l, steps: steps(l) }] : []; }).filter((o) => o.steps.length);
  /** The other chats whose lines stand in the file and are not in the commit he is on: the open ones, and those a chat committed on a branch of its own. For
      this chat both are the same: they are not his, and not its own. */
  const isIn = new Map(); async function around(id, p, now) {
    const { abs, dir } = at(id, p), head = await headOf(dir).catch(() => ""), out = []; for (const o of others(id, abs, ["open", "done"])) {
      const recs = []; let sent = false; for (const r of o.recs) { if (r.st === "open") { recs.push(r); continue; } if (!r.c || !head) continue; const key = `${dir} ${r.c} ${head}`; if (!isIn.has(key)) isIn.set(key, await G.inside(dir, r.c, head)); if (!isIn.get(key)) { recs.push(r); sent = true; } } if (isIn.size > 2000) isIn.clear();
      const open = recs.filter((r) => r.st === "open"), l = sent && !(await stands(steps(recs), now))[1] ? open : recs, s = steps(l); if (s.length) out.push({ k: o.k, recs: l, steps: s });
    } return out;
  }
  /**
   * own() and view() of a file are worked out again only when something is different: the file, a line in any book, a chat that came or went, what Git threw away,
   * the commit he is on or the one the chat's commit goes on. One look asks four times for each, and every save of his, and every edit of the chat, looks at all files of the chat.
   */
  let facts = 0; const hash = (s) => s && (s.h || s.sig) + (s.m & 0o100) + (s.l || "");
  /** Everything the books and Git say about one place, as a text. Lines that came out of other files: what the books say of those counts too, so then every line in any book does. */
  const story = (abs) => { const l = told(abs), far = l.some((q) => q.r?.cf || q.r?.cr); return JSON.stringify([far && [B.turn, turns], l.map((q) => [q.n, q.id, hash(q.b), hash(q.a), ...(q.r ? [q.r.r, q.r.st, q.r.hd, q.r.c, q.r.u, q.r.of, q.r.pl, q.r.cl, q.r.was, hash(q.r.hl)] : [q.re])]), past(abs).map((s) => s.recs[0].r), [...(shut.get(abs) || [])], [...(lost.get(abs) || [])], hash(inHead.get(abs))]); };
  let turns = 0; const worked = kept(8000), bases = breath({ look: true }); ctx.on("state", (k) => { if (k === "projects") facts++; });
  async function asOnce(what, id, p, mine, make) {
    const x = at(id, p), g = x && await G.where(x.dir).catch(() => null), now = x && await snap(x.abs).catch(() => undefined); if (!x || now === undefined || now?.x) return make(); const on = g && await bases(`${id} ${x.dir}`, () => Promise.all([headOf(x.dir), hooks.base?.(id, x.dir)]).catch(() => "")); if (on === "") return make(); /* the chat was deleted meanwhile: whoever asked says so */ const from = () => [ctx.chats.gen, facts, story(x.abs)].join(), was = from();
    const sig = JSON.stringify([was, x.abs, g && [g.gitDir, g.pre, ...on], now && [now.h, now.m, now.l], mine.map((s) => s.recs.map((r) => r.r))]), box = worked(`${what} ${id} ${p}`, () => ({ sig: "", v: null })); if (box.sig === sig) return { ...box.v };
    const v = await make(); if (from() === was && same(v.now, now)) { box.sig = sig; box.v = v; } return { ...v };
  }
  /** One file and one chat: now = what stands there, from and to = without and with the chat's lines, both without the open lines of other chats. mixed: these can't be told apart. */
  /** He put a text of his own where the chat's lines were: not one line of the change comes from a line of the chat, not even in a word (tester 5C13). */
  function replaced(from, to, mine) { if (!plain(to) || (from && !plain(from))) return false; const l = ops(textOf(from), textOf(to)).filter((o) => [...textOf(from).slice(o.s, o.e), ...o.l].some((x) => x.trim())); if (!l.length) return false; const my = wrote(mine); let said; return l.every((o) => o.l.some((x) => x.trim()) && o.l.every((x) => !x.trim() || (!my.has(x) && !words(x).some((w) => (said ??= new Set([...my].flatMap(words).filter((w) => /[A-Za-z_\u0080-\uffff]/.test(w)))).has(w))))); }
  const own = (id, p, mine) => asOnce("own", id, p, mine, () => own0(id, p, mine)), view = (id, p, mine) => asOnce("view", id, p, mine, () => view0(id, p, mine));
  async function own0(id, p, mine) { const o = await own1(id, p, mine); return !o.mixed && !same(o.from, o.to) && replaced(o.from, o.to, mine) ? { ...o, from: o.to, raw: o.to, fresh: undefined } : o; }
  async function own1(id, p, mine) { const { abs } = at(id, p); let err = ""; const now = await snap(abs).catch((e) => { err = e.code || e.message; return null; }), first = (s) => s.recs[0].n, sort = (l) => l.sort((a, b) => first(a) - first(b)), oth = (await around(id, p, now)).flatMap((o) => o.steps).filter((s) => !s.recs.every((r) => r.cl)), t = oth.length ? await without(sort([...oth]), now, "theirs") : { to: now, clash: 0 }, f = await without(sort([...oth, ...mine]), now, "theirs"); const n = !t.clash && brandNew(mine, t.to); if (n) return { abs, now, from: n.his, raw: n.his, to: t.to, fresh: n.fresh, mixed: false, err }; return { abs, now, from: theirs(id, abs, once(await sweep(abs, t.clash ? now : t.to, f.to), t.to, mine), t.to, mine), raw: theirs(id, abs, once(f.to, t.to, mine), t.to, mine), to: t.to, mixed: t.clash > 0, err }; }
  /**
   * A file this chat made: line by line, whose is it? What stood there after its tools is the chat's; a line he put in between is his, and one he only
   * changed (also: indented) is still the chat's and goes in as he left it. A merge can't say it: with lines that repeat everything touches (tester 4C5, 4C11).
   * {his: the file with his lines alone, or null, fresh: with the chat's alone}. null: that is no such file, or he wrote nothing in it.
   */
  function brandNew(mine, to) {
    if (mine[0].b || !plain(to) || !mine.every((s, i) => plain(s.a) && (!i || plain(s.b)))) return null; let cur = [], who = [];
    const go = (s, chat) => {
      const T = textOf(s), next = []; let p = 0; for (const o of ops(cur, T)) {
        next.push(...who.slice(p, o.s)); p = o.e; const old = cur.slice(o.s, o.e).map((x, i) => [x, who[o.s + i]]); if (chat) { next.push(...o.l.map(() => true)); continue; }
        if (o.l.length <= old.length) { next.push(...o.l.map((x, i) => old[i][1])); continue; } const l = o.l.map(() => false), w = o.l.map((x) => new Set(words(x))); let from = 0;      // more lines than there were: the ones that are most like the old ones are these, the others are his
        old.forEach(([x, by], i) => { let best = -1, n = 0; const end = l.length - (old.length - i - 1); for (let j = from; j < end; j++) { const c = words(x).filter((q) => q.trim() && w[j].has(q)).length + (o.l[j].trim() === x.trim() ? 99 : 0); if (c > n) { n = c; best = j; } } if (best < 0) best = from; l[best] = by; from = best + 1; }); next.push(...l);
      } who = [...next, ...who.slice(p)]; cur = T;
    };
    for (const s of mine) { if (s.b) go(s.b); go(s.a, true); } go(to); if (who.every(Boolean)) return null;
    const without_ = (mineToo) => put(to, cur.flatMap((x, i) => (who[i] === mineToo ? [{ s: i, e: i + 1, l: [] }] : []))); return { his: without_(true), fresh: without_(false) };
  }
  /** A place where another chat put its line instead of one that this chat neither wrote nor took out: its own line stood beside it, and without that one the old one came back (from). Not this chat's. */
  function theirs(id, abs, from, to, l) {
    if (![from, to].every(plain)) return from; const oth = others(id, abs, ["open", "done"]); if (!oth.length) return from; const F = textOf(from), my = wrote(l), cut = new Set(l.flatMap((s) => added(s.a, s.b))), w = wrote(oth.flatMap((o) => o.steps));
    const out = fine(ops(F, textOf(to))).filter((o) => o.s < o.e && o.l.length && o.l.every((x) => x.trim() && w.has(x) && !my.has(x)) && F.slice(o.s, o.e).every((x) => !cut.has(x) && !my.has(x))); return out.length ? put(from, out) : from;
  }
  /** A line this chat took out, and that somebody put back in its place: without the chat it would stand there twice (from). It isn't taken out any more. */
  function once(from, to, l) {
    if (![from, to].every(plain)) return from; const F = textOf(from), out = [], had = new Set(); let n = null;
    for (const o of ops(F, textOf(to))) for (let i = o.s; i < o.e && !o.l.length; i++) if ((F[i - 1] === F[i] || F[i + 1] === F[i]) && !had.has(F[i]) && (n ??= { F: tally(F), l: l.map((s) => tally(textOf(s.b))) }).l.every((t) => n.F.get(F[i]) > (t.get(F[i]) || 0))) { had.add(F[i]); out.push({ s: i, e: i + 1, l: [] }); } return out.length ? put(from, out) : from;
  }
  const onto = async (base, l, now, how) => { let cur = base, clash = 0; for (const x of l) { const r = x.a ? await three(x.b, cur, x.a, { hint: now?.x || now?.b ? null : now, ...how }) : { to: null, clash: 0 }; cur = r.to; clash += r.clash; } return { to: cur, clash }; };
  // a text never changes under its hash: its lines, and what one has more than another, are found once. The same few hundred are asked for again and again
  const texts = kept(8000, 24e6), diffs = kept(5000), ends = kept(5000);
  const textOf = (s) => (s && !s.x && !s.b && !s.l ? (s.h ? texts(s.h, () => lines(store.text(s))) : lines(store.text(s))) : []), added = (a, b) => (a?.h && b?.h ? diffs(`${a.h} ${b.h} ${plain(a) ? 1 : 0}${plain(b) ? 1 : 0}`, () => ops(textOf(a), textOf(b)).flatMap((o) => o.l)) : ops(textOf(a), textOf(b)).flatMap((o) => o.l)), wrote = (l) => new Set(l.flatMap((s) => added(s.b, s.a)));
  /** The last check before a commit: does it add a line that another chat wrote and this one didn't? That chat, or null. Lines beside each other can't always be told apart, also when the other one is committed on its own branch. */
  function alien(id, p, mine, from, to) { const l = added(from, to).filter((x) => /\w\W*\w\W*\w\W*\w/.test(x)); if (!l.length) return null; const oth = others(id, at(id, p).abs, ["open", "done"]); if (!oth.length) return null; const my = wrote(mine); return oth.find((o) => { const w = wrote(o.steps); return l.some((x) => w.has(x) && !my.has(x)); }) || null; }
  /** A line this chat took out (o: own()) that a commit (from -> to) still has, because it stands there in another order beside the lines of another
      chat, so that a merge takes it for a new one: it goes out there too, when there is only one like it. Otherwise the review says so, and the commit doesn't. */
  function takeOut(o, from, to) {
    if (![o.from, o.to, from, to].every(plain)) return to; const l = added(o.to, o.from).filter((x) => x.trim()); if (!l.length) return to; const T = textOf(to), [F, A, Z, T1] = [textOf(from), textOf(o.from), textOf(o.to), T].map(tally), out = new Set(l.filter((x) => !Z.has(x) && A.get(x) === 1 && F.get(x) === 1 && T1.get(x) === 1)); return out.size ? put(to, T.flatMap((x, i) => (out.has(x) ? [{ s: i, e: i + 1, l: [] }] : []))) : to;
  }
  /** Does anything of these steps still stand in the file? [the file without them, yes or no]. Beside the change of another chat a line can't always be
      told apart: then it stands as long as one line they wrote is there, and in doubt a file waits. */
  async function stands(l, now) {
    const { to } = await without(l, now, "ours"); if (!same(to, now)) return [to, true]; const there = new Set(textOf(now)); return l.some((s) => added(s.b, s.a).some((x) => there.has(x))) ? [(await without(l, now, "theirs")).to, true] : [to, false];
  }
  /**
   * Who wrote what in one file, from everything the books saw of it in its order. What changed between two records came from outside: his typing, or Git.
   * on: record -> the records (or HIS) whose lines it wrote over; near: the ones it only wrote beside; gone: records whose lines somebody took out
   * outside of Kural (not: wrote others in their place), and no chat wrote over them, or only one whose lines are gone too. They are nowhere any more, so nobody has to wait for them.
   */
  const HIS = { r: 0 }, tales = new Map(), inHead = new Map();      // abs -> the file in the commit he is on: a line from there is not his correction of a chat's line, he took the old one back
  const told = (abs) => { const l = []; for (const { k, recs, moves } of tell(abs)) { for (const r of recs) if (r.st !== "wait") l.push({ n: r.n, r, id: k.id, b: r.b, a: r.a }); l.push(...moves); } return l.sort((x, y) => x.n - y.n); };
  /** What Git threw away, or left on another branch (alive.js): abs -> the numbers of the records and undos that don't count for the file as it is. */
  const shut = new Map(), A = require("./alive")({ same, plain, textOf, added }), isShut = (abs, n) => !!shut.get(abs)?.has(n);
  async function close(abs, now, inC, head) {
    const l = told(abs), sig = JSON.stringify([l.map((x) => x.n), now && (now.h || now.sig), head]); if (shut.get(`${abs} sig`) === sig) return; const by = new Map(); for (const c of new Set([head, ...l.flatMap((x) => (x.r ? [x.r.hd, x.r.c] : []))].filter(Boolean).slice(-60))) by.set(c, await inC(c));
    const out = A.closed(l, now, [...by.values()], (x) => by.get(x ? x.r?.hd : head)); { const was = [...(shut.get(abs) || [])].join(), l = new Set([...out].map((x) => x.n)); shut.set(abs, l); if ([...l].join() !== was) turns++; } shut.set(`${abs} sig`, sig);
  }
  function tale(abs, now) {
    const l = told(abs).filter((x) => !isShut(abs, x.n));
    const sig = JSON.stringify([l.map((x) => [x.n, x.r?.st]), now && (now.h || now.sig), inHead.get(abs)?.h]), old = tales.get(abs); if (old?.sig === sig) return old; const on = new Map(), near = new Map(), over = new Map(), back = new Set(), fixed = new Set(), chat = new Map(), t = { sig, on, near, chat, fixed, from: [...l.flatMap((x, i) => (i && !same(x.b, l[i - 1].a) ? [{ n: x.n, s: x.b, was: l[i - 1].a, hd: x.r?.hd }] : [])), ...(l.length && !same(now, l.at(-1).a) ? [{ n: Infinity, s: now, was: l.at(-1).a }] : [])], gone: new Set() }; tales.set(abs, t); if (tales.size > 500) tales.delete(tales.keys().next().value);
    if (!l.length || [now, ...l.flatMap((x) => [x.b, x.a])].some((s) => s && !plain(s))) return t; let cur = textOf(l[0].b), who = cur.map(() => null); const first = new Set([...cur, ...textOf(inHead.get(abs))]), wrote = new Map(), cut = new Map(), add = (m, r, x) => { if (!m.has(r.r)) m.set(r.r, new Set()); m.get(r.r).add(x); };
    const go = (to, r, undo) => {
      const next = []; let p = 0; for (const o of ops(cur, to)) {
        next.push(...who.slice(p, o.s)); const was = who.slice(o.s, o.e); p = o.e;
        if (r) { for (const x of was) if (x && x !== r) { add(on, r, x); add(over, x, r); } if (o.s === o.e) for (const x of [who[o.s - 1], who[o.s]]) if (x && x !== r) add(near, r, x); if (!o.l.length) for (let i = o.s; i < o.e; i++) cut.set(cur[i], r); }
        for (const x of o.l) { if (!r && cut.has(x)) back.add(cut.get(x).r); const by = r || wrote.get(x) || (undo || first.has(x) ? null : HIS); next.push(by); if (r) wrote.set(x, r); if (by === HIS) for (const q of was) if (q) fixed.add(q.r); }
      } who = [...next, ...who.slice(p)]; cur = to;
    };
    for (const x of l) { go(textOf(x.b)); if (x.r) chat.set(x.r.r, x.id); go(textOf(x.a), x.r, !x.r); } go(textOf(now)); t.who = who; const here = new Set(who.filter(Boolean).map((x) => x.r));
    for (const { r } of [...l].reverse()) if (r?.st === "open" && !r.of && !r.pl && !here.has(r.r) && [...(over.get(r.r) || [])].every((q) => t.gone.has(q)) && !fixed.has(r.r) && (back.has(r.r) || added(r.b, r.a).length)) t.gone.add(r); return t;
  }
  /** Looks which open lines are nowhere any more (tale, and Git), before anybody asks for others() or openOf(). A record that still changes something in the file is never one of them. */
  const lost = new Map(); let looks = Promise.resolve();
  /** One look after the other: an older one that ends later would put back what it saw. In portions: a chat with one file doesn't wait for the thousands of another. */
  const line = (f) => { const p = looks.then(() => glance(f)); looks = p.catch(() => {}); return p; }, sift = async (ids, only) => { for (const all = [...await line(() => toSift([ids].flat(), only))]; all.length;) { const part = all.splice(0, 250); await line(() => siftPart(part)); } };
  /**
   * He renamed a file himself (the Explorer, mv, git mv): the old name is gone, no chat took it away, and one file nobody knows has the same text, or nearly.
   * Then its records go along (tester 5C5, 5C12). With two such files nobody can say which one it is: perhaps() names them.
   */
  const maybe = new Map(), looked = new Map();
  /** A chat renamed a file (to -> abs) and he renames it back: its deletion there never was, and what it wrote is a change of that file (tester 6C6). */
  function back(abs, to) {
    const end = told(to).at(-1), l = told(abs).filter((x) => x.r), one = l.find((x) => x.r.st === "open"); if (!one || l[0] !== one || one.b || !end?.r || end.r.st !== "open" || end.a || !plain(end.b) || !end.b || end.id !== one.id || !(one.r.cf?.includes(end.r.p) || (one.r.tool === "Bash" && one.r.at === end.r.at && one.r.turn === end.r.turn))) return null;
    return { k: B.book(one.id), how: { r: one.r.r, b: end.b, x: end.r.r } };
  }
  async function follow(id) {
    const m = meta(id), by = new Map(), has = (abs) => by.get(abs) || tell(abs).some(({ k, recs }) => meta(k.id)?.project === m.project && recs.some((r) => r.st === "open" || r.st === "done")); if (!m) return; for (const k of B.all()) if (meta(k.id)?.project === m.project) for (const r of openRecs(k)) { const x = at(k.id, r.p); if (x && !by.has(x.abs)) by.set(x.abs, { x, p: r.p }); }
    for (const [abs, o] of by) {
      o.l = tell(abs).filter(({ k }) => meta(k.id)?.project === m.project).flatMap(({ recs }) => recs.filter((r) => r.st === "open" || r.st === "done")); if (!o.l.length) continue;
      const last = o.l.reduce((a, b) => (b.n > a.n ? b : a)); if (!o.l.some((r) => r.st === "open") || !plain(last.a) || !last.a.z || busy.has(abs) || tokens.size || await snap(abs).catch(() => 1)) { maybe.delete(abs); continue; } if (await away(id, o.p)) continue;
      const g = await G.where(o.x.dir).catch(() => null); if (!g) continue; const h = await G.head(o.x.dir); if (looked.get(abs) === h + last.n && !maybe.has(abs) && Date.now() - (looked.get(`${abs} at`) || 0) < 400) continue; looked.set(abs, h + last.n); looked.set(`${abs} at`, Date.now()); const T = textOf(last.a), hits = [], had = (c) => inGit(o.x.dir, c, g.pre + o.x.sub).catch(() => null);
      if (last.hd && last.hd !== h && await had(last.hd) && !(await had(h))) { maybe.delete(abs); continue; }      // its rename is in Git already: what is new here since is another file
      for (const sub of new Set([...(await G.changed(o.x.dir, g.pre).catch(() => [])).slice(0, 2000), ...[...by.values()].filter((q) => q.x.dir === o.x.dir && back(abs, q.x.abs)).map((q) => q.x.sub)])) {
        const to = path.join(o.x.dir, sub), taken = has(to), del = taken && back(abs, to); if (taken && !del) continue; const s = await snap(to).catch(() => null); if (!plain(s) || s.z > last.a.z * 3 || s.z * 3 < last.a.z) continue; const was = del || o.l.some((r) => r.was === `${o.x.repo}/${sub}`); if (!was && await inGit(o.x.dir, h, g.pre + sub).catch(() => 1)) continue;
        const N = textOf(s), n = new Map(); for (const x of N) n.set(x, (n.get(x) || 0) + 1); let same_ = 0; for (const x of T) if (n.get(x)) { n.set(x, n.get(x) - 1); same_++; } const like = same(s, last.a) ? 1 : (2 * same_) / (T.length + N.length); if (like >= 0.6 && T.some((x) => PLAIN(x) && N.includes(x) || like === 1)) hits.push([like, sub, del]);
      }
      hits.sort((a, b) => b[0] - a[0]); if (!hits.length) { maybe.delete(abs); continue; } if (hits.length > 1 && hits[1][0] > hits[0][0] - 0.15) { maybe.set(abs, hits.slice(0, 2).map((x) => base(x[1]))); continue; }
      maybe.delete(abs); for (const { k, recs } of tell(abs)) for (const p of new Set(recs.map((r) => r.p))) B.line(k, { k: "mv", n: B.next(), from: p, to: `${p.slice(0, p.indexOf("/"))}/${hits[0][1]}`, ...(hits[0][2]?.k === k ? hits[0][2].how : {}) }, true);
    }
  }
  const perhaps = (abs) => (maybe.has(abs) ? ` Perhaps it is ${maybe.get(abs).join(" or ")} now.` : "");
  /** For several chats at once each file is looked at once: what is found is the same whoever asks. */
  async function toSift(ids, only) {
    for (const id of ids) if (owing.has(id) && meta(id)) await settle(id);
    ids = ids.filter((id) => meta(id) && openRecs(B.book(id)).length); for (const id of new Map(ids.map((id) => [meta(id).project, id])).values()) await follow(id).catch((e) => ctx.log(`follow: ${e.message}`));
    const files = new Map(); for (const id of ids) if (meta(id)) for (const r of openRecs(B.book(id))) { const x = (!only || only.has(r.p)) && at(id, r.p); if (x) files.set(x.abs, [id, r.p]); } 
    return files;
  }
  /** Git is asked for these files at once, in the commit he is on and in those their records were made on or went into (close() compares with each); what it said is used up before the next portion pushes it out. */
  async function siftPart(part) {
    part = part.filter(([, [id]]) => meta(id)); const l = part.map(([abs, [id, p]]) => ({ abs, ...at(id, p) })), then = new Map(); await ahead(l);
    for (const x of l) if (x.dir) for (const c of new Set(told(x.abs).flatMap((q) => (q.r ? [q.r.hd, q.r.c] : [])).filter(Boolean))) then.set(c, [...(then.get(c) || []), x]); for (const [c, m] of then) await ahead(m, c);
    for (const [abs, [id, p]] of part) await siftFile(id, abs, p);
  }
  /** What the last look at a file went by. The same again: the same file on the disk, the same commit under him, the same records. Then there is nothing new to find. */
  const sifted = new Map();
  async function siftFile(id, abs, p) {
    { if (await away(id, p)) return; const now = await snap(abs).catch(() => undefined), set = new Set();
      // not by a chat or by an undo, it stood once as in the commit he was on, and that one had it so when the chat wrote: he threw everything away. (Did the commit get it since, it is committed: hooks.settle)
      const x = at(id, p); if (!x) return; /* the chat, or the folder, went away meanwhile */ const g = await G.where(x.dir).catch(() => null), had = new Map(), inC = (c) => { if (!c || !g) return null; if (!had.has(c)) had.set(c, inGit(x.dir, c, g.pre + x.sub).catch(() => { sure = false; return null; })); return had.get(c); }, hd = g && await headOf(x.dir);
      let sure = !!g && now !== undefined; const sig = JSON.stringify([x.dir, g?.gitDir, g?.pre, hd, now && [now.h || now.sig, now.m, now.l], told(abs).map((q) => (q.r ? [q.n, q.r.r, q.r.st, q.r.hd, q.r.c, q.r.of, q.r.pl, q.b?.h, q.a?.h] : [q.n, q.re]))]); if (sure && sifted.get(abs) === sig) return; sifted.delete(abs);
      const there = g && await inC(hd); plain(there) ? inHead.set(abs, there) : inHead.delete(abs);
      if (!now?.d) await close(abs, now, inC, hd); if (!now || now.d) { if (lost.delete(abs)) turns++; if (sure) sifted.set(abs, sig); return; }
      for (const q of tale(abs, now).from) { const was = q.hd ? await inC(q.hd) : there; if (was && same(q.s, was)) for (const [k, r] of openAt(abs)) if (r.n < q.n && !k.moves.some((m) => m.n >= q.n && m.re?.includes(r.r)) && r.hd && !same(r.a, was) && same(await inC(r.hd), was)) set.add(r.r); }
      const inGitNow = new Set(textOf(there)), counts = new Map(), n = (l, y) => { let m = counts.get(l); if (!m) counts.set(l, (m = tally(l))); return m.get(y) || 0; } /* once for each text: a file of 30,000 lines was read through for each of its lines */, comeBack = (r, s) => added(r.a, r.b).some((y) => y.trim() && n(textOf(s), y) >= n(textOf(r.b), y)), all = tell(abs).flatMap(({ recs }) => recs.filter((r) => r.st !== "wait")), seen = new Map(), undone = (r, s) => { const key = `${r.r} ${s?.h}`; if (!seen.has(key)) seen.set(key, isUndone(r, s)); return seen.get(key); }, isUndone = (r, s) => { const N = textOf(s), b = textOf(r.b); return plain(s) && added(r.b, r.a).every((y) => !n(N, y)) && added(r.a, r.b).every((y) => n(N, y) >= n(b, y) || (there && !inGitNow.has(y) && all.every((x) => x.n >= r.n || !added(x.b, x.a).includes(y) || undone(x, s)))); };      // none of its lines is there, and all it took out are back, or can't be: his own that were in no commit, and another chat's that are gone as well
      const t = tale(abs, now); for (const q of t.from) if (plain(q.was)) for (const [k, r] of openAt(abs)) if (r.n < q.n && !r.of && !r.pl && (!t.fixed.has(r.r) || comeBack(r, q.s)) && !k.moves.some((m) => m.n >= q.n && m.re?.includes(r.r)) && undone(r, q.s) && !undone(r, q.was)) set.add(r.r);      // so it was once, also when a chat wrote there again since
      // it made this file where Git had none, and now one of Git stands there with none of its lines: thrown away with git clean, or left on another branch (tester 5C11)
      if (plain(there)) for (const [, r] of openAt(abs)) if (!r.b && plain(r.a) && added(null, r.a).some((y) => y.trim()) && undone(r, now) && !(await inC(r.hd)) && !all.some((q) => q.n > r.n && !q.b)) set.add(r.r);
      for (const r of t.gone) if (undone(r, now) || same((await without([{ b: r.b, a: r.a, recs: [r] }], now, "ours")).to, now)) set.add(r.r); if ([...(lost.get(abs) || [])].join() !== [...set].join()) turns++; set.size ? lost.set(abs, set) : lost.delete(abs); if (sure) { sifted.set(abs, sig); if (sifted.size > 5000) sifted.delete(sifted.keys().next().value); } }
  }
  const gone1 = (id, r) => { const abs = at(id, r.p)?.abs; return isShut(abs, r.n) || (r.st === "open" && !!lost.get(abs)?.has(r.r)); };
  /** An undone place goes with the change it was in: alone it would be a change that nobody made, and Undo of it would bring the undone lines back. */
  const dropped = (id, r) => gone1(id, r) || (r.st === "open" && !!r.pl && !B.book(id).recs.some((q) => q.p === r.p && !q.pl && q.n < r.n && (q.st === "done" || (q.st === "open" && !gone1(id, q)))));
  /** The chats on whose lines this one wrote, the last one first: [{k, rec}]. his: also on something of his own. Only written beside them: when it wrote over nobody's. */
  function below(id, p, mine, now) {
    const { abs } = at(id, p), t = tale(abs, now), recs = mine.flatMap((s) => s.recs), l = (m) => [...new Set(recs.flatMap((r) => [...(m.get(r.r) || [])]))].filter((x) => x === HIS || (t.chat.get(x.r) !== id && (x.st === "open" || x.st === "done") && !dropped(t.chat.get(x.r), x))), on = l(t.on), all = on.length ? on : l(t.near);
    return { his: all.includes(HIS), l: all.filter((x) => x !== HIS).sort((a, b) => b.n - a.n).map((rec) => ({ k: B.book(t.chat.get(rec.r)), rec })) };
  }
  /** Did another chat write in this file before, so that nothing of its own is left for a commit: it only turned that one's line back? */
  const over = async (id, p, mine, now) => { const end = mine.at(-1).recs.at(-1).n; if (!others(id, at(id, p).abs).some((o) => o.recs[0].n < end)) return null; const [to, yes] = await stands(mine, now); return yes ? to : null; };
  /** The chat's steps on top of what a commit holds, where chats changed the same lines. A chat whose lines were all written over and that can't go in
      by itself comes along: nobody could wait for it. */
  async function folded(id, p, mine, now, base) {
    const how = { gone: "clash" }, r = await onto(base, mine, now, how); if (!r.clash) return r;
    const old = past(at(id, p).abs), my = wrote(mine), sort = (l) => { const x = l.filter((s, i) => !l.slice(0, i).some((q) => q.recs.some((r) => s.recs.includes(r)))); return x.sort((a, b) => a.recs[0].n - b.recs[0].n); }, alone = async (l) => !(await onto(base, l, now, how)).clash || (old.length > 0 && !(await onto(base, sort([...l, ...old]), now, how)).clash);
    const dead = []; for (const o of others(id, at(id, p).abs)) if (!(await stands(o.steps, now))[1] && !(await alone(o.steps))) { const q = await own(o.k.id, o.recs[0].p, o.steps); if (q.mixed || same(q.from, q.to)) dead.push(...o.steps); }      // as its own commit would do it (commit.js build)
    if (dead.length) { const f = await onto(base, sort([...mine, ...dead]), now, how); if (!f.clash) return f; } if (!old.length) return r; const f = await onto(base, sort([...mine, ...dead, ...old]), now, how); if (f.clash || !plain(f.to) || (base && !plain(base))) return f.clash ? r : f;
    // of the left lines only those this chat wrote on, line by line: one of its own beside them doesn't take them along
    if (!base) return f; const B = textOf(base), cut = new Set([...mine, ...dead].flatMap((s) => added(s.a, s.b))), l = fine(ops(B, textOf(f.to))); if (l.some((o) => o.l.some((x) => my.has(x)) && !o.l.every((x) => my.has(x)))) return r;
    return { to: put(base, l.filter((o) => (o.l.length ? o.l.some((x) => my.has(x)) : B.slice(o.s, o.e).every((x) => cut.has(x))))), clash: 0 };
  }
  /**
   * One file of a chat as he reviews it: before and after differ in exactly the lines a commit takes (commit.js build() works from the same
   * own()). They hold the open lines of other chats too, so that the numbers fit to the file, unless these can't be told apart cleanly.
   * his: he changed or took out a line of Kural since, and it goes in as he left it.
   */
  async function view0(id, p, mine) {
    const v = await view1(id, p, mine);
    if (!v.now && !v.after && plain(v.before) && v.before) {      // the file is gone: the review shows what the commit takes out, and says it when lines of his went with it (tester 6C11)
      const x = at(id, p), g = await G.where(x.dir).catch(() => null), git = g && await inGit(x.dir, await hooks.base(id, x.dir), g.pre + x.sub).catch(() => null); return git && plain(git) && !same(git, v.before) && hooks.strange(x.abs, git, v.before, git) ? { ...v, before: git, went: true } : v;
    }
    if (v.his || !v.now) return v; const x = at(id, p), g = await G.where(x.dir).catch(() => null);      // a line in it that no chat wrote is always said, whoever else changed the file (tester 5C7, 5C13, 6C5)
    return { ...v, his: hooks.strange(x.abs, v.before, v.after, g && await inGit(x.dir, await headOf(x.dir), g.pre + x.sub).catch(() => null)) };
  }
  async function view1(id, p, mine) {
    const o = await own(id, p, mine), end = mine.at(-1).a; let swept = true;
    if (!o.mixed && !same(o.from, o.raw)) { const x = at(id, p), g = await G.where(x.dir).catch(() => null), git = g && await inGit(x.dir, await hooks.base(id, x.dir), g.pre + x.sub); if (git && (await three(o.from, git, o.to)).clash && !(await three(o.raw, git, o.to)).clash) { o.from = o.raw; swept = false; } }      // the left lines are in the branch the commit goes on
    if (o.mixed) {
      // on top of its own branch, of where he stands, of the commit of a chat it builds on, or of the one it was written on: its own commit starts there too (commit.js target())
      const x = at(id, p), g = await G.where(x.dir).catch(() => null), on = g ? [await hooks.base(id, x.dir), await G.head(x.dir), ...below(id, p, mine, o.now).l.filter((q) => q.rec.st === "done").map((q) => q.rec.c), ...others(id, o.abs, ["done"]).flatMap((q) => q.recs).sort((a, b) => b.n - a.n).map((r) => r.c), mine[0].recs[0].hd] : [];
      for (const c of new Set(on)) { const git = c && await inGit(x.dir, c, g.pre + x.sub), r = git ? await folded(id, p, mine, o.now, git) : { clash: 1 }; if (!r.clash && !same(git, r.to)) return { now: o.now, before: git, after: r.to, his: false }; }
      return { now: o.now, before: (await stands(mine, o.now))[0], after: o.now, his: false };      // it builds on another chat: its lines as they stand there
    }
    const hunks = (a, b) => (plain(a) || !a) && (plain(b) || !b) ? JSON.stringify(ops(textOf(a), textOf(b)).map((x) => [textOf(a).slice(x.s, x.e), x.l])) : "";
    const was = once((await without(mine, o.now, "theirs")).to, o.now, mine); let before = swept ? await sweep(o.abs, o.now, was) : was, after = o.now; if (hunks(before, after) !== hunks(o.from, o.to)) { before = o.from; after = o.to; }
    before = hooks.there(o.abs, id, before, after);
    if (same(o.from, o.to)) { const was = await over(id, p, mine, o.now); if (was) return { now: o.now, before: was, after: o.now, his: false }; }
    let his = false; if (end && plain(o.now) && plain(end) && (!o.from || plain(o.from)) && plain(o.to) && !same(o.to, end) && !others(id, o.abs, ["done"]).some((x) => x.recs.at(-1).n > mine[0].recs[0].n)) { const r = await onto(o.from || (mine[0].b ? null : store.ofText("", o.now.m)), mine, o.now); his = r.clash > 0 || !r.to || store.text(r.to) !== store.text(o.to); }      // without the lines of other chats: what they changed is not his
    return { now: o.now, before, after, his };
  }
  const diffOf = (a, b) => (a?.x || b?.x || a?.b || b?.b ? [0, 0] : [a, b].every((s) => !s || (plain(s) && s.h)) ? ops(textOf(a), textOf(b)).reduce((n, o) => [n[0] + o.l.length, n[1] + o.e - o.s], [0, 0]) : count(store.text(a), store.text(b)));
  function numbers(k, pick) { return [...openOf(k, pick)].map(([p, l]) => { const n = [0, 0]; for (const s of l) { const [a, r] = diffOf(s.b, s.a); n[0] += a; n[1] += r; } return [p, ...n]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1)); }

  // ---------- what the page sees of it
  /** The last click on Undo that took back something of these records and wasn't taken back itself: its number (op), or 0. */
  function lastUndo(k, pick, paths) {
    const rec = new Map(k.recs.map((r) => [r.r, r])), ok = (p) => (!paths || paths.includes(p)) && at(k.id, p), plainRec = (q) => { const x = rec.get(q); return x && !x.of && !x.pl && pick(x); }; let n = 0, op = 0;
    for (const u of k.undos) if (u.st === "done" && u.u > n && u.files.some((f) => ok(f.p) && (f.recs.some(plainRec) || (!u.re && f.recs.every((q) => (rec.get(q)?.pl || rec.get(q)?.of) && pick(rec.get(q))))))) { n = u.u; op = u.op; }
    for (const r of k.recs) if ((r.pl || r.of) && (r.st === "open" || r.st === "done") && r.n > n && ok(r.p) && !B.gone(k, r) && (r.pl ? pick(r) : r.of.some(plainRec))) { n = r.n; op = r.op || r.r; } return op;
  }
  /** What that click took from the files of one answer: [[path, added, removed]]. */
  function took(k, op, turn) {
    const m = new Map(), mine = (r) => String(r?.turn) === turn, add = (p, [a, r]) => { const x = m.get(p) || [0, 0]; m.set(p, [x[0] + a, x[1] + r]); }, of = (ids, whole) => { const l = k.recs.filter((r) => ids.includes(r.r)), own = l.filter(mine); if (own.length) own.length === l.length ? add(own[0].p, whole) : steps(own).forEach((s) => add(own[0].p, diffOf(s.b, s.a))); };
    for (const u of k.undos) if (u.st === "done" && u.op === op) for (const f of u.files) of(f.recs, diffOf(f.to, f.from));
    for (const r of k.recs) if ((r.op || r.r) === op && r.st !== "wait" && (r.of || r.pl)) r.of ? of(r.of, diffOf(r.a, r.b)) : mine(r) && add(r.p, diffOf(r.a, r.b)); return [...m].map(([p, n]) => [p, ...n]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  /** How many files wait for a commit, and in how many repositories. */
  async function did(id, l) { for (const r of new Set(openRecs(B.book(id)).map((x) => x.p.split("/")[0]))) if (await away(id, `${r}/`)) return; await sift(id); if (!l) { const no = await hooks.stays(id); l = [...openOf(B.book(id)).keys()].filter((p) => at(id, p) && !no.has(p)); } const c = meta(id), set = { did: l.length, repos: new Set(l.map((p) => p.split("/")[0])).size }; if (c && (c.did !== set.did || c.repos !== set.repos)) ctx.chats.set(id, set); }
  /**
   * What became of the changes of one answer, from the records and from what stands in the files now. f: the files that are left (all of them when none
   * is), undone: nothing is left and Redo brings it back, none: nothing is left and there is nothing to redo either (he took it out himself),
   * part: undone, but some lines had to stay because somebody changed them since (with files left: the rest is undone, Redo brings it back, and Undo can do nothing more), can: Undo would change a file, done: {path: commit}.
   */
  const known = new Map();
  async function answer(k, turn, look) {
    const l = k.recs.filter((r) => !r.of && r.st !== "wait" && String(r.turn) === turn), all = [], f = [], done = {}; let back = false, can = false; if (!l.length) return null;
    const nums = (s) => s.reduce((n, x) => { const [a, r] = diffOf(x.b, x.a); return [n[0] + a, n[1] + r]; }, [0, 0]), paths = [...new Set(l.map((r) => r.p))].sort(), now = new Map(); for (const p of paths) now.set(p, await look(p));
    const key = `${k.id} ${turn}`, sig = JSON.stringify([l.map((r) => [r.r, r.n, r.st, r.c, B.gone(k, r)]), k.undos.map((u) => [u.u, u.st, u.files.length]), [...now.values()].map((x) => x && [x.h, x.sig, x.m])]), old = known.get(key); if (old?.sig === sig) return old.v;
    for (const p of paths) {
      const mine = l.filter((r) => r.p === p), own = steps(mine.filter((r) => !r.pl)), left = mine.filter((r) => !B.gone(k, r) && !dropped(k.id, r)), s = steps(left); if (own.length) all.push([p, ...nums(own)]); if (mine.some((r) => (r.pl ? r.st === "open" : B.gone(k, r)))) back = true; if (!s.length) continue;
      const x = now.get(p), big = x === undefined || x?.x || s.some((q) => q.a?.x || q.b?.x), w = big ? { to: x, clash: 1 } : await without(s, x, "ours"), stands = !big && !same(w.to, x), sent = left.some((r) => r.st === "done"); if (!stands && !w.clash && !sent) continue;      // he took it out himself
      if (!can) { const o = stands || !w.clash ? null : await apart(k.id, p, s, x); can = stands || (o ? !same(o.to, x) : !!w.clash && !big && (await since(k.id, p, s, x)) === "other"); } if (sent && !left.some((r) => r.st === "open")) done[p] = left.findLast((r) => r.st === "done").c; f.push([p, ...(stands && !w.clash ? diffOf(w.to, x) : nums(s))]);
    }
    const last = !f.length && back ? took(k, lastUndo(k, (r) => String(r.turn) === turn), turn) : [], v = all.length ? { f: f.length ? f : last.length ? last : all, undone: !f.length && back, none: !f.length && !back, can, done, part: f.length ? back && !can && !!lastUndo(k, (r) => String(r.turn) === turn) : back && l.some((r) => r.st === "undone" ? k.undos.some((u) => u.st === "done" && u.files.some((q) => q.cl && q.recs.includes(r.r))) : k.recs.some((q) => q.cl && q.of?.includes(r.r) && q.st !== "wait")) } : null; known.set(key, { sig, v }); return v;
  }
  /** The "files" items of a chat follow the records: after an undo in the editor too. One after another, so an older look never wins. */
  const going = new Map();
  function items(id) {
    const p = (going.get(id) || Promise.resolve()).then(async () => {
      const h = hush.get(id) || 0; if (h % 2) return; const k = B.book(id), c = ctx.chats.get(id), seen = new Map(), off = new Map(), look = (q) => { if (!seen.has(q)) { const x = at(id, q); seen.set(q, x ? snap(x.abs).catch(() => undefined) : undefined); } return seen.get(q); }; if (!c) return;
      for (const i of c.items.filter((x) => x.k === "files" && x.turn !== undefined)) {
        let gone = false; for (const r of k.recs) if (String(r.turn) === String(i.turn)) { const repo = r.p.split("/")[0]; if (!off.has(repo)) off.set(repo, await away(id, r.p)); gone ||= off.get(repo); } if (gone) continue;
        const v = await answer(k, String(i.turn), look) || (k.recs.some((r) => String(r.turn) === String(i.turn)) ? null : { f: i.f, undone: !!i.undone, none: false, can: false, done: i.done || {}, part: !!i.part }); if (!v || !ctx.S.chats[id]) continue; if ((hush.get(id) || 0) !== h) return;      // a copied chat: the changes belong to the other one
        const was = { f: i.f, undone: !!i.undone, none: !!i.none, can: i.can !== false, done: i.done || {}, part: !!i.part }; if (JSON.stringify(was) !== JSON.stringify(v)) ctx.chats.ev(id, { k: "set", id: i.id, set: v });
      }
    }).catch((e) => ctx.log(`items: ${e.stack}`)).finally(() => { if (going.get(id) === p) going.delete(id); }); going.set(id, p); return p;
  }
  const later = new Map();
  /** What Kural changed, for the margin of the editor and the red and green: {path: {add: [[from, to]], rem: [line], places: [places.js]}} */
  function marks(project) {
    if (!project || later.has(project)) return; later.set(project, setTimeout(async () => {
      later.delete(project); if (await calm()) return marks(project); try {
        const p = ctx.S.projects.find((x) => x.id === project), files = {}, by = new Map(); if (!p || !P().bridge?.connected(project)) return; /* no editor of it is open: it asks when it comes (projects/index.js) */ await hooks.page(); await sift(B.all().filter((k) => meta(k.id)?.project === project && openRecs(k).length).map((k) => k.id));      // he may have renamed or thrown away something since (tester 6C8)
        for (const k of B.all()) if (meta(k.id)?.project === project) for (const r of openRecs(k)) { if (dropped(k.id, r)) continue; if (!by.has(r.p)) by.set(r.p, []); by.get(r.p).push(r); }
        for (const [q, recs] of by) { await hooks.page(); if (await calm()) return marks(project); const x = place(p, q), now = x && await snap(x.abs).catch(() => null); if (!now || now.x || now.b || now.l || (inHead.has(x.abs) && same(inHead.get(x.abs), now))) continue; const was = await sweep(x.abs, now, (await without(steps(recs), now, "theirs")).to); if (was?.x || was?.b) continue; const f = { add: [], rem: [] }; let d = 0; for (const o of ops(lines(store.text(was)), lines(store.text(now)))) { const from = o.s + d + 1; if (o.l.length) f.add.push([from, from + o.l.length - 1]); if (o.e > o.s) f.rem.push(from); d += o.l.length - (o.e - o.s); } if (f.add.length || f.rem.length) files[q] = { ...f, places: await hooks.places(project, q, now) }; }
        P().bridge.send(project, "marks", { files });
      } catch (e) { ctx.log(`marks: ${e.message}`); }
    }, 250).unref()); }
  /** After every change of a chat: its branch, its number of files, the others who look at the repository. */
  async function touched(id, paths, first = true) {
    const project = meta(id)?.project, repos = [...new Set(paths.map((p) => p.split("/")[0]))]; if (first) await ready(); if (first) for (const r of repos) try { await hooks.first(id, r); } catch (e) { ctx.log(`branch: ${e.message}`); } await did(id); await items(id); for (const repo of repos) ctx.fire("repo:changed", { project, repo }); marks(project);
  }

  // ---------- the end of an answer, and the start of the host
  async function turnEnd({ chat, turn }) {
    const id = idOf(chat), k = B.book(id), hit = []; for (const [n, t] of tokens) if (t.id === id) await bashAfter(n); hit.push(...(await closeOpen(id))); if (hit.length) await touched(id, hit); if (B.alive(id) && k.recs.some((r) => String(r.turn) === String(turn))) B.line(k, { k: "end", turn }); await did(id); return { files: numbers(k, (r) => String(r.turn) === String(turn)) };
  }
  /** One agent is over, the answer goes on: what its tools were doing is closed. Returns what it changed in this answer, as [path, +, -]. */
  const agentFiles = async ({ chat, turn, who }) => { const id = idOf(chat), hit = []; for (const [n, t] of tokens) if (t.id === id && t.who === who) await bashAfter(n); hit.push(...(await closeOpen(id, "", who))); if (hit.length) await touched(id, hit); return numbers(B.book(idOf(chat)), (r) => r.by === who && String(r.turn) === String(turn)); };
  let recovered = null; const recover = () => (recovered ||= (async () => {
    const cut = [], todo = [];
    for (const k of B.all()) try {
      const id = k.id, dir = B.dir(id); let l = []; try { l = fs.readdirSync(dir); } catch { continue; } const hit = [];
      for (const f of l) if (/^command-\d+\.json$/.test(f)) { const file = path.join(dir, f); try { const t = JSON.parse(fs.readFileSync(file, "utf8")); const over = new Map(); for (const o of B.all()) for (const r of [...o.recs].sort((x, y) => x.n - y.n)) if (r.n > t.n && r.st !== "wait") { const x = at(o.id, r.p); if (x) over.set(x.abs, r.a); } hit.push(...(await compare({ ...t, over, his: new Set() }, "cut"))); } catch (e) { ctx.log(`changes: ${f}: ${e.message}`); } fs.rmSync(file, { force: true }); }
      for (const r of k.recs.filter((x) => x.st === "wait")) { const x = at(id, r.p); if (!x) continue; const w = { id, rec: r, abs: x.abs }; w.let_go = hold(x.abs, w); }
      hit.push(...(await closeOpen(id)));
      for (const u of k.undos.filter((x) => x.st === "wait")) B.line(k, { k: "ud", u: u.u, ok: await goOn(id, u.files, "from", "to") }); if (k.redo) B.line(k, { k: "ed", ok: await goOn(id, k.redo.files, "to", "from") }); await hooks.recover(k); if (hit.length || k.undos.length || k.commits.length || openRecs(k).length || meta(id)?.did || meta(id)?.repos) todo.push([id, hit]);
      const now = k.recs.filter((r) => !k.ended.has(String(r.turn))); if (now.length) await sift(id, new Set(now.map((r) => r.p)));      // what of it still stands there: its numbers go into the chat
      const c = k.recs.some((r) => !k.ended.has(String(r.turn))) ? ctx.chats.get(id) : null; if (c) for (const turn of new Set(k.recs.filter((r) => !k.ended.has(String(r.turn))).map((r) => String(r.turn)))) { B.line(k, { k: "end", turn }); const files = numbers(k, (r) => String(r.turn) === turn); if (files.length && !c.items.some((i) => i.k === "files" && String(i.turn) === turn)) cut.push({ chat: id, turn: k.recs.find((r) => String(r.turn) === turn).turn, files }); }
    } catch (e) { ctx.log(`changes ${k.id}: ${e.stack}`); }
    let all = null; ready = () => (all ||= sift(todo.map((x) => x[0]).filter((id) => !projectOf(id)?.closed)));
    // what a cut left gets its branch now, before anybody can write or commit there
    for (const [id, hit] of todo) if (hit.length) { await ready(); for (const repo of new Set(hit.map((p) => p.split("/")[0]))) try { await hooks.first(id, repo); } catch (e) { ctx.log(`branch: ${e.message}`); } }
    rest = later_(todo); return cut;
  })());
  /**
   * What only says how the files stand (the numbers on the Board, the state of each answer) comes after the start, the chat in front first. All books are read and
   * closed before that, and whoever writes, undoes or commits looks at the files himself first. So nothing waits for this, and nothing goes wrong without it.
   */
  /** A branch is made only where no other chat has open work, so until all were looked at once, the first one who needs to know looks at all: he may have thrown that work away. */
  let ready = async () => {};
  let rest = null, over_ = false; async function later_(todo) {
    const front = [ctx.S.place.chatId, ...ctx.S.projects.map((p) => p.lastChat)], rank = (id) => (front.indexOf(id) + 1 || 1e6); todo.sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length);
    for (const [id, hit] of todo) { await new Promise((r) => setTimeout(r, 0)); if (over_) return; try { if (!B.alive(id)) continue; if (hit.length) await touched(id, hit, false); if (projectOf(id)?.closed) continue; /* looked at when he opens it */ if (!hit.length) await did(id); const k = B.book(id); if (k.undos.length || k.commits.length) await items(id); } catch (e) { ctx.log(`changes ${id}: ${e.stack}`); } }
    ready = async () => {}; if (!over_) try { store.clean(used); } catch (e) { ctx.log(`blobs: ${e.message}`); }
  }
  /** An undo that a crash cut: files that are still as they were go on, the others stay as they are. */
  async function goOn(id, files, from, to) { const ok = []; for (const f of files) { const x = at(id, f.p); if (!x) continue; const now = await snap(x.abs).catch(() => undefined); if (same(now, f[to]) || (now !== undefined && same(now, f[from]) && await store.write(x.abs, f[from], f[to], path.join(x.dir, ".git")).catch(() => false))) ok.push(f.p); } return ok; }
  function used() { const u = new Set(); for (const top of ["chats", "deleted"]) { let l = []; try { l = fs.readdirSync(path.join(ctx.data, top)); } catch { continue; } for (const d of l) for (const f of fs.readdirSync(path.join(ctx.data, top, d))) if (/^(changes\.jsonl|command-\d+\.json)$/.test(f)) for (const h of fs.readFileSync(path.join(ctx.data, top, d, f), "utf8").match(/\b[0-9a-f]{64}\b/g) || []) u.add(h); } return u; }

  return { B, nameOf, unseen, hooks, first, calm, writing, place, realOf, tell, away, at, meta, projectOf, alone, hold, free, foreign, before, after, bashBefore, bashBehind, bashAfter, turnEnd, agentFiles, recover, steps, openOf, openRecs, without, past, ahead, sweep, put, lineOf, apart, beneath, buried, sift, below, others, own, folded, stands, over, dropped, tale, told, plain, added, textOf, alien, takeOut, isShut, asGit: (abs, now) => inHead.has(abs) && same(inHead.get(abs), now), view, perhaps, diffOf, numbers, did, lastUndo, took, items, marks, touched, inGit, base, look, rested: () => rest, stop() { over_ = true; for (const t of later.values()) clearTimeout(t); later.clear(); } };
};
