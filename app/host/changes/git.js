// Git for reading and for commits that never touch the user's files. His hooks and his settings count (projects/git.js switches
// them off, it only reads). Never: add -A, commit -a, checkout, stash, worktree prune, push --force.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process"), { gitPath, noGit, quiet } = require("../projects/git"), { junk, breath } = require("../core/files"), { killTree } = require("../claude/killtree");

/** Our environment without what a Git around us would leave in it, and without anything that could ask. */
function envOf(more = {}) {
  const e = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_OPTIONAL_LOCKS: "0", GIT_EDITOR: ":", LC_ALL: process.platform === "darwin" ? "en_US.UTF-8" : "C.UTF-8" /* (one that every Mac has) */ }; for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) delete e[k]; return { ...e, ...more };
}
/** Any program: {code, out: Buffer, err: text}. Never rejects. Everything it started goes with it when the time is over (on Windows git.exe itself only starts the real one, which would go on and hold the answer). */
function program(cmd, args, { cwd, env, input, ms = 60000, max = 256 << 20 } = {}) {
  return new Promise((done) => {
    const out = []; let err = "", n = 0, over = "", t = null; const p = spawn(cmd, args, { cwd, env: envOf(env), windowsHide: true, detached: process.platform !== "win32" }), end = (why) => { over ||= why; try { process.platform === "win32" ? killTree(p) : process.kill(-p.pid, "SIGKILL"); } catch { /* gone */ } };
    t = setTimeout(() => end("It took too long."), ms); p.on("error", (e) => { clearTimeout(t); done({ code: 127, out: Buffer.alloc(0), err: e.message }); }); p.stdin.on("error", () => {}); p.stdin.end(input);
    p.stdout.on("data", (d) => { n += d.length; n > max ? end("Too much output.") : out.push(d); }); p.stderr.on("data", (d) => { if (err.length < 1e6) err += d; }); p.on("close", (code) => { clearTimeout(t); done({ code: over ? 1 : code ?? 1, out: Buffer.concat(out), err: over ? `${err}\n${over}` : err }); });
  });
}
/** Who can say whether he trusts a folder: each host adds one. Without a yes nothing of the folder runs: no filter its config names, no hook. */
const guards = new Set(), trusted = (dir) => [...guards].some((f) => f(dir));
async function run(dir, args, o = {}) {
  const g = await gitPath(), none = (code, err) => ({ code, out: Buffer.alloc(0), err }); if (!g) return none(127, noGit()); let off = [];
  if (!trusted(dir)) { off = await quiet(dir).catch(() => null); if (!off) return none(1, "This folder is not trusted, and its settings name a program."); off = ["-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`, ...off]; } return program(g, [...off, "-c", "core.quotePath=false", "-c", "core.fsmonitor=false", ...args], { cwd: dir, ...o });
}
/** The output as text without the last line end. Rejects when Git says no. */
async function git(dir, args, o) { const r = await run(dir, args, o); if (r.code) throw Object.assign(new Error(r.err.trim() || `git ${args[0]} failed`), { git: true, code: r.code }); return r.out.toString().replace(/\n$/, ""); }
const maybe = async (dir, args, o) => { const r = await run(dir, args, o); return r.code ? "" : r.out.toString().replace(/\n$/, ""); };

/** Where a folder's Git is: {top, pre: "sub/folder/" of the repository, gitDir}, or null when it is not in Git. A folder that the repository around it ignores
    does not belong to it: a commit from there would land in a repository he never opened. */
/** Asked hundreds of times in one look. In a folder with a .git of its own the answer holds as long as Git's files there are the same; everywhere else for a tenth of a second. */
const wheres = new Map(); function where(dir) {
  const h = wheres.get(dir), sig = stamp(dir); if (h && (h.sig && h.sig === sig ? h.good : Date.now() - h.at < 100 && fs.existsSync(dir))) return h.v.then((x) => x && { ...x });
  const n = { at: Date.now(), sig, good: false, v: where1(dir) }; wheres.set(dir, n); if (wheres.size > 200) wheres.delete(wheres.keys().next().value); return n.v.then((x) => { n.good = !!x && !x.pre; return x && { ...x }; });
}
/** One file as it is: which one, how big, from when. "-": none. */
const mark = (f) => { try { const s = fs.statSync(f, { bigint: true }); return `${s.ino} ${s.size} ${s.mtimeNs}`; } catch (e) { return e.code === "ENOENT" || e.code === "ENOTDIR" ? "-" : ""; } }, disk = breath({ look: true });
/** The Git around this folder: {git, common}, or null. In a worktree and a submodule .git is a file that says where it is. */
function own(dir) {
  try { for (let d = dir, up; ; d = up) { const f = path.join(d, ".git"), st = fs.statSync(f, { throwIfNoEntry: false }), git = st && (st.isFile() ? path.resolve(d, fs.readFileSync(f, "utf8").replace(/^gitdir:\s*/, "").trim()) : f); if (git && fs.existsSync(path.join(git, "HEAD"))) { let common = git; try { common = path.resolve(git, fs.readFileSync(path.join(git, "commondir"), "utf8").trim()); } catch (e) { if (e.code !== "ENOENT") return null; } return { git, common }; } if ((up = path.dirname(d)) === d) return null; } } catch { return null; }
}
/** The branch this folder stands on, as Git's own file says it, "" for none. undefined: no repository, or one that keeps it in another way. */
function stands(dir) { const o = own(dir); if (o && !fs.existsSync(path.join(o.common, "reftable"))) try { return /^ref: refs\/heads\/(.*)$/.exec(fs.readFileSync(path.join(o.git, "HEAD"), "utf8").trim())?.[1] || ""; } catch { /* nobody can say */ } }
/** What says that a commit, a branch, a fetch, a push or the index moved: Git's own files, and the folders its branches stand in (each new branch file is written beside the old one). */
function sign(dir) {
  const o = own(dir); if (!o) return ""; const l = []; for (const f of ["HEAD", "index", "FETCH_HEAD", "MERGE_HEAD", "logs/HEAD"]) l.push(mark(path.join(o.git, f))); for (const f of ["packed-refs", "config"]) l.push(mark(path.join(o.common, f)));
  const go = (d) => { if (l.length > 3000) return; l.push(mark(d)); let s = []; try { s = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of s) if (e.isDirectory()) go(path.join(d, e.name)); }; go(path.join(o.common, "refs")); go(path.join(o.common, "reftable")); return l.length > 3000 ? "" : l.join("\n");
}
const around_ = (dir) => disk(`own ${dir}`, () => own(dir));
/** What says that this folder is this repository. "": nothing that could be looked at. */
const stamp = (dir) => disk(`where ${dir}`, () => { const o = around_(dir); return o ? [o.git, o.common, trusted(dir), mark(path.join(o.common, "config")), mark(path.join(o.git, "config.worktree"))].join("\n") : ""; });
const packs = new Map(); function packed(common) { const f = path.join(common, "packed-refs"), sig = mark(f), h = packs.get(f); if (h?.sig === sig && sig) return h.t; const t = sig === "-" ? "" : fs.readFileSync(f, "utf8"); if (mark(f) === sig) { packs.set(f, { sig, t }); if (packs.size > 50) packs.delete(packs.keys().next().value); } return t; }
/** The commit of a branch (or HEAD) as Git's own files say it, "" for a branch that isn't there, undefined when they can't say it: refs kept in another way, or a name for something else. */
const ref = (dir, name) => disk(`ref ${dir} ${name}`, () => {
  try {
    const o = around_(dir), read = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { if (/^(ENOENT|ENOTDIR|EISDIR)$/.test(e.code)) return ""; throw e; } }, HASH = /^[0-9a-f]{40}([0-9a-f]{24})?$/; if (!o || fs.existsSync(path.join(o.common, "reftable"))) return { v: undefined }; let q = name; if (name === "HEAD") { const t = read(path.join(o.git, "HEAD")); if (HASH.test(t)) return { v: t }; q = /^ref: (.*)$/.exec(t)?.[1] || ""; }
    if (!/^refs\/(heads|remotes)\/./.test(q) || q.split("/").includes("..")) return { v: undefined }; const t = read(path.join(o.common, ...q.split("/"))); if (t) return { v: HASH.test(t) ? t : undefined }; const l = packed(o.common), i = l.indexOf(` ${q}\n`), v = i < 0 ? "" : l.slice(l.lastIndexOf("\n", i) + 1, i); return { v: !v || HASH.test(v) ? v : undefined };
  } catch { return { v: undefined }; }
}).v;
/** Git is asked what a branch stands on. When it has said once what its files say, they are read the next time, and no program is started. */
const sure = new Set(), commits = new Map() /* a commit that is there stays there */; async function commitOf(dir, name) {
  const hash = /^[0-9a-f]{40,64}$/.test(name) && stamp(dir); if (hash && commits.get(`${name} ${dir}`) === hash) return name;
  const v = ref(dir, name), key = `${v} ${trusted(dir)} ${name} ${dir}`; if (v !== undefined && sure.has(key)) return v;
  const r = await maybe(dir, ["rev-parse", "--verify", "-q", `${name}^{commit}`]); if (v !== undefined && r === v) { sure.add(key); if (sure.size > 5000) sure.delete(sure.values().next().value); } if (hash && r === name) { commits.set(`${name} ${dir}`, hash); if (commits.size > 20000) commits.delete(commits.keys().next().value); } return r;
}
async function where1(dir) { const t = await maybe(dir, ["rev-parse", "--show-toplevel", "--absolute-git-dir", "--show-prefix"]); if (!t) return null; const [top, gitDir, pre = ""] = t.split("\n"); if (pre && !(await run(top, ["check-ignore", "-q", "--", pre])).code) return null; return { top: path.normalize(top), gitDir: path.normalize(gitDir), pre }; }      // (Git for Windows writes C:/Users)
const head = (dir) => commitOf(dir, "HEAD"), branch = (dir) => maybe(dir, ["symbolic-ref", "-q", "--short", "HEAD"]), tip = commitOf;
async function status(dir, pre) { const r = await run(dir, ["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", ...(trusted(dir) ? [] : ["--ignore-submodules=all"]), "--", "."]); if (r.code) throw new Error(r.err); return r.out.toString().split("\0").filter((l) => l && !(l.startsWith("??") && junk(l.slice(3)))).map((l) => l.slice(3)).filter((p) => p.startsWith(pre)).map((p) => p.slice(pre.length)); }
/** Paths under `dir` that are changed or not in Git yet, relative to dir. */
const changed = async (dir, pre) => (await status(dir, pre)).filter((p) => !p.endsWith("/"));
/** The same, and the repositories inside it: Git names a clone "library/" and says nothing about a clean submodule. {list, inner} */
async function around(dir, { top, pre }) {
  const all = await status(dir, pre), own = all.filter((p) => p.endsWith("/")).map((p) => p.slice(0, -1)), sub = fs.existsSync(path.join(top, ".gitmodules")) ? (await maybe(top, ["config", "-z", "-f", ".gitmodules", "--get-regexp", "^submodule\\..*\\.path$"])).split("\0").map((l) => l.slice(l.indexOf("\n") + 1)).filter((p) => p && p.startsWith(pre)).map((p) => p.slice(pre.length)) : [];
  return { list: all.filter((p) => !p.endsWith("/")), inner: [...new Set([...own, ...sub])].filter((p) => p && !p.split("/").includes("..") && fs.existsSync(path.join(dir, p, ".git"))) };
}
/** Something is in the middle: "merge", "rebase", ... or "". */
const middle = (gitDir) => [["MERGE_HEAD", "merge"], ["rebase-merge", "rebase"], ["rebase-apply", "rebase"], ["CHERRY_PICK_HEAD", "cherry-pick"], ["REVERT_HEAD", "revert"]].find(([f]) => fs.existsSync(path.join(gitDir, f)))?.[1] || "";
/** The branch everything goes into: what the server says, else main or master. "" when there is no such thing. Three programs, and asked for every file of a look: the answer holds for two
    seconds, as long as Git's own files are the same. */
const mains = new Map(); function main(dir) { const sig = disk(`sign ${dir}`, () => sign(dir)), h = mains.get(dir); if (sig && h?.sig === sig && Date.now() - h.at < 2000) return h.v; const v = main1(dir); mains.set(dir, { sig, at: Date.now(), v }); if (mains.size > 200) mains.delete(mains.keys().next().value); return v; }
async function main1(dir) {
  const r = await maybe(dir, ["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"]); if (r) return r.replace(/^origin\//, ""); const all = (await maybe(dir, ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes/origin"])).split("\n").map((b) => b.replace(/^origin\//, "")), set = await maybe(dir, ["config", "init.defaultBranch"]);
  return ["main", "master", "trunk", set].find((b) => b && all.includes(b)) || (all.length === 1 ? all[0] : "") || "";
}
/** {mode, sha} of a path in a commit ("" = no commit), or null. */
// a commit never changes: what is in it under a name is asked once
const entries = new Map();
async function entry(dir, commit, p) {
  if (!commit) return null; const key = /^[0-9a-f]{40,64}$/.test(commit) && `${dir} ${commit} ${p}`; if (key && entries.has(key)) return entries.get(key);
  const r = await run(dir, ["ls-tree", "-z", commit, "--", `:(top,literal)${p}`]), m = (r.code ? "" : r.out.toString()).match(/^(\d+) (\w+) ([0-9a-f]+)\t/), v = m && m[2] === "blob" ? { mode: m[1], sha: m[3] } : null; if (key && !r.code) { entries.set(key, v); if (entries.size > 40000) entries.delete(entries.keys().next().value); } return v;
}
/** entry() for many paths at once: then each of them is known. */
async function entriesOf(dir, commit, l) {
  if (!/^[0-9a-f]{40,64}$/.test(commit)) return; const need = l.filter((p) => !entries.has(`${dir} ${commit} ${p}`)); if (need.length < 4 || need.length > 4000) return;
  for (let i = 0; i < need.length; i += 300) { const q = need.slice(i, i + 300), r = await run(dir, ["ls-tree", "-z", "--full-tree", commit, "--", ...q.map((p) => `:(top,literal)${p}`)]); if (r.code) return; const has = new Map(r.out.toString().split("\0").filter(Boolean).map((x) => { const [m, p] = [x.slice(0, x.indexOf("\t")).split(" "), x.slice(x.indexOf("\t") + 1)]; return [p, m[1] === "blob" ? { mode: m[0], sha: m[2] } : null]; })); for (const p of q) entries.set(`${dir} ${commit} ${p}`, has.get(p) || null); }
  while (entries.size > 40000) entries.delete(entries.keys().next().value);
}
/** What these files are on the disk, as Git makes them: [[sha, path]] -> [Buffer or null]. The size Git says is the one before its filters, so a word that can't be there stands between them. */
async function blobs(dir, l) {
  const word = crypto.randomBytes(20).toString("hex"), r = await run(dir, ["cat-file", "--batch", "--filters"], { input: l.map(([sha, p]) => `${sha} ${p}\n${word}\n`).join(""), max: 64 << 20 }); if (r.code) return l.map(() => null);
  let i = 0; const end = Buffer.from(`\n${word} missing\n`); return l.map(([sha]) => { const n = r.out.indexOf(10, i), j = r.out.indexOf(end, n < 0 ? i : n); if (n < 0 || j < 0) return null; const ok = r.out.toString("latin1", i, n).startsWith(`${sha} blob `), b = ok ? Buffer.from(r.out.subarray(n + 1, j)) : null; i = j + end.length; return b; });
}
/** inside() and tip() for many commits, asked at once: which of them are there, and which of those are in the history of head. */
async function past(dir, l, head) {
  l = [...new Set(l)].filter((c) => /^[0-9a-f]{40,64}$/.test(c) && !pairs.has(`${c} ${head} ${dir}`)); if (l.length < 4 || !/^[0-9a-f]{40,64}$/.test(head)) return;
  const r = await run(dir, ["cat-file", "--batch-check"], { input: l.join("\n") + "\n" }); if (r.code) return; const there = r.out.toString().split("\n").filter((x) => / commit \d+$/.test(x)).map((x) => x.split(" ")[0]); if (!there.length) return;
  const o = await run(dir, ["rev-list", "--stdin"], { input: [...there, `^${head}`].join("\n") + "\n" }); if (o.code) return; const out = new Set(o.out.toString().split("\n")), sig = stamp(dir), no = !short(dir); for (const c of there) { if (no || !out.has(c)) pairs.set(`${c} ${head} ${dir}`, !out.has(c)); if (sig) commits.set(`${c} ${dir}`, sig); }
}
/** How many bytes the file had on the disk when Git last found it as it stands in its index, under the name `sha`. 0: Git doesn't know. A change since then doesn't alter it. */
async function sizeOf(dir, p, sha) { const m = (await maybe(dir, ["ls-files", "-s", "--debug", "--", `:(top,literal)${p}`])).match(/^\d+ ([0-9a-f]+) 0\t[^]*?^\s+size: (\d+)/m); return m && m[1] === sha ? +m[2] : 0; }
/** The paths (of the repository) that lie below a submodule of this commit. A file there would throw the submodule out of the commit. */
async function inLinks(dir, commit, l) {
  const up = [...new Set(l.flatMap((p) => p.split("/").slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join("/"))))]; if (!commit || !up.length) return new Set();
  const links = []; for (let i = 0; i < up.length; i += 500) links.push(...(await git(dir, ["ls-tree", "-z", "--full-tree", commit, "--", ...up.slice(i, i + 500).map((p) => `:(top,literal)${p}`)])).split("\0").filter((x) => x.startsWith("160000 ")).map((x) => x.slice(x.indexOf("\t") + 1) + "/")); return new Set(l.filter((p) => links.some((d) => p.startsWith(d))));
}
/** Which of these paths Git doesn't have yet, and which of those it ignores. A file he added himself in spite of a rule is one Git has. */
async function strange(top, l) {
  const has = new Set(); for (let i = 0; i < l.length; i += 500) for (const p of (await git(top, ["ls-files", "-z", "--", ...l.slice(i, i + 500).map((p) => `:(top,literal)${p}`)])).split("\0")) has.add(p); const fresh = l.filter((p) => !has.has(p)); if (!fresh.length) return { fresh: new Set(), ignored: new Set() };
  const ask = async (q) => { const r = await run(top, ["check-ignore", "--stdin", "-z"], { input: q.map((p) => p + "\0").join("") }); return r.code < 2 ? r.out.toString().split("\0").filter(Boolean) : null; }, all = await ask(fresh), out = all || []; if (!all) for (const p of fresh) out.push(...(await ask([p]) || [p]));   // one path it can't judge must not hide the others: that one stays out
  return { fresh: new Set(fresh), ignored: new Set(out) };
}
/** Is commit a in the history of b? For two commits, and not names of branches, that never changes; only a clone with a part of the history can find out later that it is. */
const pairs = new Map(), short = (dir) => { const o = own(dir); return !o || fs.existsSync(path.join(o.common, "shallow")); }; async function inside(dir, a, b) {
  const key = /^[0-9a-f]{40,64} [0-9a-f]{40,64}$/.test(`${a} ${b}`) && `${a} ${b} ${dir}`; if (key && pairs.has(key)) return pairs.get(key); if (key && a === b) return true;
  const { code } = await run(dir, ["merge-base", "--is-ancestor", a, b]); if (key && code < 2 && (!code || !short(dir))) { pairs.set(key, !code); if (pairs.size > 20000) pairs.delete(pairs.keys().next().value); } return !code;
}
module.exports = { sign, stands, entriesOf, blobs, past, inside, guards, trusted, inLinks, strange, around, program, run, git, maybe, where, head, branch, tip, changed, middle, main, entry, sizeOf, envOf };
