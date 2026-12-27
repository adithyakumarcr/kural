// He stashes, switches, resets or commits in a terminal: Git writes .git/HEAD, .git/index or .git/refs/stash then, and the text on the disk is another
// one. look(project) runs once it is quiet (tester 7C1). It only listens, and runs nothing of the folder.
const fs = require("fs"), path = require("path");
module.exports = (ctx, look, ms = 300) => {
  const on = new Map(), soon = new Map(); let closed = false;
  const say = (project) => { clearTimeout(soon.get(project)); const t = setTimeout(() => { soon.delete(project); look(project); }, ms); t.unref(); soon.set(project, t); };
  /** The folder with HEAD and the index, and the one with refs/stash (another one in a worktree). */
  function where(dir) { let g = path.join(dir, ".git"), s; try { s = fs.statSync(g); if (s.isFile()) { g = path.resolve(dir, fs.readFileSync(g, "utf8").replace(/^gitdir:\s*/, "").trim()); s = fs.statSync(g); } } catch { return null; } let c = g; try { c = path.resolve(g, fs.readFileSync(path.join(g, "commondir"), "utf8").trim()); } catch { /* it is the only one */ } return { g, refs: path.join(c, "refs"), id: `${s.dev} ${s.ino}` }; }
  function listen(dir, names, project) { try { const w = fs.watch(dir, { persistent: false }, (_, f) => { if (names.includes(f)) say(project); }); w.on("error", () => w.close()); return w; } catch { return null; } }
  function sync() {
    if (closed) return; const want = new Map(); for (const p of ctx.S.projects) for (const r of p.closed ? [] : p.repos) if (!r.missing) { const x = where(r.dir); if (x) want.set(`${p.id} ${x.g} ${x.id}`, { p: p.id, ...x }); }
    for (const [k, l] of on) if (!want.has(k)) { l.forEach((w) => w.close()); on.delete(k); } for (const [k, x] of want) if (!on.has(k)) on.set(k, [listen(x.g, ["HEAD", "index"], x.p), listen(x.refs, ["stash"], x.p)].filter(Boolean));
  }
  ctx.on("state", (key) => { if (key === "projects") sync(); }); sync();
  return { stop() { closed = true; for (const l of on.values()) l.forEach((w) => w.close()); for (const t of soon.values()) clearTimeout(t); on.clear(); } };
};
