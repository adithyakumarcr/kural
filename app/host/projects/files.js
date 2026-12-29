// Finding and reading the files of a project.
const fs = require("fs"), path = require("path");
const { real, inside, posix, nfc, samePlace } = require("./paths"), git = require("./git"), { isSecret } = require("../core/secrets"), { junk } = require("../core/files");

const MAX_FILES = 100000, MAX_READ = 2 << 20, OLD = 5000;
const NOISE = new Set(["node_modules", ".git", "__pycache__", ".venv", "venv", "dist", "build", "out", "target", ".next", ".cache"]);

/** The files of a folder: what Git tracks or would add; without Git a walk that leaves the noise out. */
async function list(dir) {
  if (fs.existsSync(path.join(dir, ".git"))) try { return (await git.git(dir, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"])).split("\0").filter((f) => f && !junk(f)).slice(0, MAX_FILES); } catch { /* broken repository: walk */ }
  const out = [], todo = [""];
  while (todo.length && out.length < MAX_FILES) {
    const rel = todo.shift(); let entries; try { entries = await fs.promises.readdir(path.join(dir, rel), { withFileTypes: true }); } catch { continue; }
    for (const e of entries) { const r = nfc(rel ? `${rel}/${e.name}` : e.name); if (junk(r)) continue; if (e.isDirectory()) { if (!NOISE.has(e.name)) todo.push(r); } else if (e.isFile() || e.isSymbolicLink()) out.push(r); }
  }
  return out;
}

/** How well `q` (lower case) fits a path (lower case): its letters in order. 0 = not at all. */
function score(q, low, name) {
  let from = 0;
  for (let i = 0; i < q.length; i++) { from = low.indexOf(q[i], from) + 1; if (!from) return 0; }
  const at = low.indexOf(q, name);       // the whole word in the file's name counts most
  if (at >= 0) return 10000 - (at - name) * 10 - (low.length - name);
  const any = low.indexOf(q); if (any >= 0) return 6000 - (low.length - q.length);
  let n = 1000, j = name;
  for (let i = 0; i < q.length; i++) { const k = low.indexOf(q[i], j); if (k < 0) { j = -1; break; } if (k === name || "-_./".includes(low[k - 1])) n += 30; else if (k === j) n += 15; j = k + 1; }
  if (j >= 0) return n + 2000 - (low.length - name);    // every letter in the name
  return Math.max(1, 1000 - low.length);
}
function search(index, q, max = 50) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean), needle = words.join(""), hits = [];
  if (!needle) return index.slice(0, max).map((f) => f.p);
  for (const f of index) { const s = score(needle, f.low, f.name) || (words.length > 1 && words.every((w) => f.low.includes(w)) && Math.min(...words.map((w) => score(w, f.low, f.name)))) /* a folder and a name, in any order */; if (s) hits.push([s, f.p]); }
  hits.sort((a, b) => b[0] - a[0] || a[1].length - b[1].length || (a[1] < b[1] ? -1 : 1));
  return hits.slice(0, max).map((h) => h[1]);
}
const entry = (p) => { const low = p.toLowerCase(); return { p, low, name: low.lastIndexOf("/") + 1 }; };

module.exports = (ctx, model) => {
  const cache = new Map(), recent = new Map();     // project -> {at, key, index, busy}, project -> [paths]

  const repoOf = (project, id) => model.need(project).repos.find((r) => r.id === id);
  /** "repo/path" -> absolute. Only inside the repository; throws a sentence otherwise. */
  function abs(project, p) {
    const parts = String(p || "").split(process.platform === "win32" ? /[\\/]/ : "/").filter((x) => x && x !== ".");
    const bad = () => ctx.no("path", "That file is outside the project.");
    if (typeof p !== "string" || path.isAbsolute(p) || p.includes("\0") || parts.includes("..") || !parts.length) throw bad();
    const repo = repoOf(project, parts[0]); if (!repo) throw bad();
    if (repo.missing || !fs.existsSync(repo.dir)) throw ctx.no("missing", `The folder of ${repo.id} isn't there.`);
    const file = path.join(repo.dir, ...parts.slice(1));
    if (parts.slice(1).some((x) => path.isAbsolute(x) || /^[a-z]:/i.test(x) && process.platform === "win32")) throw bad();
    if (inside(real(repo.dir), real(file)) === null) throw bad();
    return file;
  }
  /** absolute -> {project, repo, path: "repo/…", sub} or null. `prefer` wins when two projects hold the folder. */
  function rel(file, prefer) {
    if (typeof file !== "string" || !path.isAbsolute(file)) return null;
    const f = real(file); let best = null;
    for (const p of ctx.S.projects) for (const r of p.repos) {
      if (r.missing) continue;
      const root = real(r.dir), sub = inside(root, f); if (sub === null) continue;
      const w = root.length * 2 + (p.id === (prefer?.id ?? prefer) ? 1 : 0);
      if (!best || w > best.w) best = { w, project: p.id, repo: r.id, sub: posix(sub), path: sub ? `${r.id}/${posix(sub)}` : r.id };
    }
    if (best) delete best.w;
    return best;
  }
  /** Is this file of a project a secret? The name as written and where a link really leads. */
  function secret(project, p) {
    if (isSecret(p)) return true;
    try { const file = abs(project, p), repo = repoOf(project, p.split("/")[0]); return isSecret(posix(inside(real(repo.dir), real(file)) || "")); } catch { return false; }
  }

  async function load(p) {
    const key = p.repos.map((r) => r.dir).join("\n"), index = [];
    for (const r of p.repos) if (!r.missing) for (const f of await list(r.dir)) index.push(entry(`${r.id}/${f}`));
    return { at: Date.now(), key, index };
  }
  /** The list of a project's files; an old one is used while a new one is read. now: he means a file that may be a moment old, so the new one is waited for, but not for long. */
  async function index(project, now = false) {
    const p = model.need(project); let c = cache.get(p.id);
    if (c && c.key !== p.repos.map((r) => r.dir).join("\n")) c = null;
    if (c && (c.index && Date.now() - c.at < OLD)) return c.index;
    if (!c) { c = { key: p.repos.map((r) => r.dir).join("\n"), index: null, at: 0 }; cache.set(p.id, c); }
    c.busy ||= load(p).then((n) => { Object.assign(c, n); }).finally(() => { c.busy = null; });
    if (!c.index) await c.busy; else { const quiet = c.busy.catch((e) => ctx.log(`files: ${e.message}`)); if (now) await Promise.race([quiet, new Promise((r) => setTimeout(r, 1500).unref())]); }
    return c.index;
  }

  /** The files beside the repositories (README, compose.yml, docs): their names under the folder the project was made from.
      Nothing of a repository, nor of a folder he took out. */
  const near = new Map();
  async function beside(project) {
    const p = model.need(project), top = p.folder || p.top; if (!top) return { top, index: [] };
    const have = near.get(p.id); if (have && have.key === JSON.stringify([top, p.repos.map((r) => r.dir), p.out]) && Date.now() - have.at < OLD) return have;
    const skip = [...p.repos.map((r) => r.dir), ...(p.out || [])], dirs = [top], index = [];
    for (let i = 0; i < dirs.length && i < 500 && index.length < 2000; i++) {
      let all; try { all = await fs.promises.readdir(dirs[i], { withFileTypes: true }); } catch { continue; }
      for (const e of all) {
        const at = path.join(dirs[i], e.name), sub = posix(path.relative(top, at));
        if (e.isFile()) { if (!isSecret(sub)) index.push(entry(sub)); }
        else if (e.isDirectory() && !e.name.startsWith(".") && !NOISE.has(e.name) && !skip.some((d) => samePlace(d, at)) && !fs.existsSync(path.join(at, ".git"))) dirs.push(at);
      }
    }
    const found = { key: JSON.stringify([top, p.repos.map((r) => r.dir), p.out]), at: Date.now(), top, index }; near.set(p.id, found); return found;
  }
  /** Is this whole path one of those files? */
  async function isBeside(project, file) { const b = await beside(project); return !!b.top && b.index.some((f) => samePlace(path.join(b.top, f.p), file)); }

  return {
    isBeside, abs, rel, secret, repo: repoOf, index, recent: (project) => recent.get(project) || [],
    stale(project) { const c = cache.get(project); if (c) c.at = 0; },
    forget(project) { cache.delete(project); recent.delete(project); },
    used(project, p) { if (!p) return; const l = recent.get(project) || []; recent.set(project, [p, ...l.filter((x) => x !== p)].slice(0, 20)); },
    async find({ project, q, max }) {
      const all = await index(project), n = Math.min(Math.max(1, max || 50), 500);
      if (!q.trim()) { const have = new Set(all.map((f) => f.p)), first = (recent.get(model.need(project).id) || []).filter((p) => have.has(p)); return [...new Set([...first, ...search(all, "", n)])].slice(0, n); }
      // two places at most are kept for the files beside the repos, when the repos alone would fill the list
      const b = await beside(project), by = search(b.index, q, n).map((x) => path.join(b.top, x)), own = search(all, q, n);
      return [...own.slice(0, n - Math.min(by.length, 2)), ...by].slice(0, n);
    },
    async read({ project, path: p }) {
      const file = abs(project, p);
      if (secret(project, p)) throw ctx.no("secret", "Kural doesn't open this file: it may hold passwords or keys.");
      let st; try { st = await fs.promises.stat(file); } catch { throw ctx.no("missing", "This file isn't there any more."); }
      if (!st.isFile()) throw ctx.no("path", "That is not a file.");
      if (st.size > MAX_READ) return { binary: true, size: st.size };
      const b = await fs.promises.readFile(file);
      return b.subarray(0, 8000).includes(0) ? { binary: true, size: st.size } : { text: b.toString("utf8") };
    },
  };
};
module.exports.search = search; module.exports.entry = entry;
