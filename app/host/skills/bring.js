// Find skills and Add from an address: fetches a repository (repo.js), shows what is in it, puts the ones he ticked where Claude Code looks for them, and remembers where they
// came from (S.from in skills.json: the file -> {url, ref, dir, t, commit, tree, is: file -> what was written}), so that he hears of something newer.
const fs = require("fs"), path = require("path"), R = require("./repo"), F = require("./files"), shelves = require("./shelf"), { real, within } = require("../claude/policy/paths");
const DAY = 864e5, FRESH = 600000, HELD = 3600000, MOST = 6;

/** m: what index.js has: {S, save, told, list, folder, place, mayWrite, move, gone, bin, wrote, on(name): it isn't switched off any more} */
module.exports = (ctx, dir, m) => {
  const opt = ctx.options.skills || {}, shop = shelves(path.join(ctx.data, "skills-found.json"), ctx.log, opt.shelf), had = new Map(), git = { protocols: opt.protocols };      // had: url and branch -> {id, t, job}: fetched a moment ago, kept for an hour
  let n = 0, looking = false; const from = () => (m.S.from ||= {}), fail = (e) => { throw e.why ? ctx.no(e.why, e.message) : e; };
  function drop(all) { const l = [...had].sort((a, b) => a[1].t - b[1].t); l.forEach(([k, x], i) => { if (all || Date.now() - x.t > HELD || i < l.length - MOST) { had.delete(k); x.job.then((r) => fs.rm(r.dir, { recursive: true, force: true }, () => {}), () => {}); } }); }
  /** The repository on this disk. The one he has just looked at is taken again. */
  function got(a) { const k = `${a.url} ${a.ref}`, was = had.get(k); if (was && Date.now() - was.t < FRESH) return was; const x = { id: `git-${++n}`, a, t: Date.now(), all: new Map() }; x.job = R.fetch(a, path.join(dir, x.id), git); had.delete(k); had.set(k, x); x.job.catch(() => { if (had.get(k) === x) had.delete(k); }); drop(); return x; }
  const held = (id) => { const x = [...had.values()].find((y) => y.id === id); if (!x) throw ctx.no("gone", "That was a while ago. Fetch it again, please."); return x; }, one = (x, d) => { const s = x.all.get(d); if (!s) throw ctx.no("gone", "This skill isn’t there any more."); return s; };
  /** An installed one that came from somewhere: its file and what is known about it. */
  const known = (project, id) => { const x = m.list(project).find((s) => s.id === id), f = from()[id]; if (!x || !f) throw ctx.no("gone", "Kural doesn’t know where this skill came from."); return { x, f }; };
  /** What he changed in it himself since it was put there. */
  function changed(x, f) { const l = []; for (const [k, sha] of Object.entries(f.is || {})) try { if (R.sha(fs.readFileSync(path.join(x.dir, ...k.split("/")))) !== sha) l.push(k); } catch { l.push(k); }
    const walk = (d, pre = "") => { try { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (/^(__pycache__|\.git|\.DS_Store)$/.test(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name), `${pre}${e.name}/`) : [`${pre}${e.name}`])); } catch { return []; } };
    for (const k of walk(x.dir)) if (!Object.hasOwn(f.is || {}, k)) l.push(k); return l; }      // (his own files in it are gone from the new one, too)

  async function fetch({ project, at, dir: d, name, id }) {
    const old = id ? known(project, id) : null, a = old ? { ...old.f, name: "" } : R.address(at); if (a.why) throw ctx.no("address", a.why); if (d) { if (d.split("/").some((x) => !x || x === "." || x === "..")) throw ctx.no("address", "That is no folder of a repository."); a.dir = d; } if (name) a.name = name;
    try {
      const x = got(a), r = await x.job; let { list, more } = await R.skills(r, { dir: a.dir, name: a.name, label: a.t.split("/").pop() }); if (old) { list = list.filter((s) => s.dir === old.f.dir); more = false; if (!list.length) throw ctx.no("none", "This skill isn’t in the repository any more."); } const have = new Map(m.list(project).filter((s) => s.from !== "plugin" && !s.old).map((s) => [`${s.repo || ""} ${s.name}`, s.id])); for (const s of list) x.all.set(s.dir, s);
      return { got: x.id, t: a.t, web: /^https:/.test(a.url) ? `${a.url.replace(/\.git$/, "")}${/github\.com/.test(a.url) && (a.ref || a.dir) ? `/tree/${a.ref || "HEAD"}/${a.dir}` : ""}` : "", more, repos: m.place(project).repos.map((y) => y.id), ...(old ? { mine: changed(old.x, old.f) } : {}),
        list: list.map((s) => ({ dir: s.dir, name: s.name, say: s.say, n: s.files.length, scripts: s.files.filter((f) => f.script).length, why: s.why, have: [...have].filter(([k]) => k.endsWith(` ${s.name}`)).map(([k]) => k.split(" ")[0]) })) };
    } catch (e) { fail(e); }
  }
  /** One in full, before he adds it. id: he has it already, then what is new in it. */
  function peek({ project, got: g, dir: d, id }) {
    const s = one(held(g), d), is = id ? known(project, id).f.is || {} : null, news = (f) => (!is ? "" : !(f.n in is) ? "new" : f.n === "SKILL.md" ? (is[f.n] === R.sha(Buffer.from(s.text)) ? "" : "changed") : is[f.n] === f.sha ? "" : "changed");
    return { name: s.name, say: s.say, text: F.parse(s.text).body.trim().slice(0, 60000), files: s.files.map((f) => ({ n: f.n, size: f.size, script: f.script, news: news(f) })).sort((a, b) => b.script - a.script || a.n.localeCompare(b.n)), out: s.out, drops: s.drops, cmds: s.cmds, why: s.why };
  }
  /** Written beside its place and then moved there, so that half a skill never counts. */
  async function write(r, s, to, root, old) {
    const tmp = path.join(path.dirname(to), `.kural-${process.pid}-${++n}`); fs.mkdirSync(path.dirname(to), { recursive: true }); if (root && !within(to, [root])) throw ctx.no("trust", "This folder leads out of the project.");
    try { const is = await R.put(r, s, tmp); old?.(); /* only now, and nothing in between: a Kural that dies while it writes leaves the old one where it is */ if (fs.existsSync(to)) throw ctx.no("name", `There is a skill called ${s.name} already.`); m.move(tmp, to); return is; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  const note = async (x, r, s, is) => ({ url: x.a.url, ref: x.a.ref, t: x.a.t, dir: s.dir, commit: r.commit, tree: await R.treeOf(r, s.dir), is, seen: Date.now() });
  async function add({ project, repo, got: g, pick, id }) {
    m.mayWrite(); const x = held(g), r = await x.job, l = pick.map((d) => one(x, String(d))); if (!l.length) throw ctx.no("empty", "Tick the ones you want."); for (const s of l) if (s.why) throw ctx.no("skill", `${s.name}: ${s.why}`);
    if (id) {
      const { x: old, f } = known(project, id), s = l[0], k = `${Date.now()}-${++n}`, kept = path.join(m.bin, k, path.basename(old.dir)); if (s.dir !== f.dir || x.a.url !== f.url) throw ctx.no("gone", "This is another skill.");
      try { const now = await note(x, r, s); now.is = await write(r, s, old.dir, undefined, () => m.move(old.dir, kept)); from()[id] = now; } catch (e) { if (!fs.existsSync(old.dir) && fs.existsSync(kept)) m.move(kept, old.dir); fail(e); } m.gone.set(k, { from: old.dir, to: kept, project, file: id, src: f, swap: true }); m.save(); m.wrote(project, id); return { undo: k };
    }
    const at = m.folder(project, repo), root = repo && m.place(project).repos.find((y) => y.id === repo)?.dir, there = new Set(m.list(project).filter((s) => s.from === (repo ? "project" : "own")).map((s) => s.name)), done = [];
    if (new Set(l.map((s) => s.name)).size < l.length) throw ctx.no("name", "Two of them have the same name. Add one of them."); for (const s of l) if (there.has(s.name) || fs.existsSync(path.join(at, s.name))) throw ctx.no("name", `There is a skill called ${s.name} already.`);
    try { for (const s of l) { const to = path.join(at, s.name), is = await write(r, s, to, root), file = path.join(to, "SKILL.md"); from()[file] = await note(x, r, s, is); m.on(s.name); done.push(file); } } catch (e) { fail(e); } finally { if (done.length) { m.save(); for (const f of done) m.wrote(project, f); } } return { names: l.map((s) => s.name), ids: done };
  }
  /** Is there something newer? Once a day for each, when he opens the page: the server is asked for its newest commit, and only if that is another one, for its lists. */
  async function news(project) {
    if (looking) return; looking = true; let some = false; const by = new Map(); for (const x of m.list(project)) { const f = from()[x.id]; if (f && !(Date.now() - f.seen < DAY)) { const k = `${f.url} ${f.ref}`; by.set(k, [...(by.get(k) || []), f]); } }
    try {
      for (const l of by.values()) {
        for (const f of l) f.seen = Date.now(); some = true; let r = null; try { const c = await R.newest(l[0], git); if (!c || l.every((f) => f.commit === c)) continue; r = await R.fetch(l[0], path.join(dir, `news-${++n}`), { ...git, trees: true }); for (const f of l) { const t = await R.treeOf(r, f.dir); f.commit = r.commit; if (t && t !== f.tree) f.news = true; else delete f.news; } } catch (e) { ctx.log(`skills: ${l[0].t}: ${e.message}`); } finally { if (r) fs.rm(r.dir, { recursive: true, force: true }, () => {}); }
      }
    } finally { looking = false; if (some) { try { m.save(); } catch (e) { ctx.log(`skills: ${e.message}`); } m.told(project); } }
  }
  return {
    news, stop: () => drop(true),
    /** For the list: where it is from, and whether there is something newer. */
    of: (id) => { const f = m.S.from?.[id]; return f ? { src: { t: f.t, ...(f.news ? { news: true } : {}) } } : {}; },
    handlers: { "skills.shelf": ({ anew }) => shop.shelf(anew), "skills.fetch": fetch, "skills.peek": peek, "skills.add": add },
  };
};
