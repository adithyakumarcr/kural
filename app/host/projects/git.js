// What Git says about each repository (branch, ahead, behind, changed files). Only reads: no fetch, no hooks, no fsmonitor,
// and no locks, or our own status would wake our own watch for ever.
const fs = require("fs"), path = require("path"), { execFile } = require("child_process"), { junk } = require("../core/files"), { settled } = require("../core/path");

async function findGit(env = process.env, platform = process.platform, there = (g) => fs.accessSync(g, fs.constants.X_OK)) {   // as 1.x lib/git.js
  const exe = platform === "win32" ? "git.exe" : "git";
  const p = platform === "win32" ? path.win32 : path, setup = platform !== "win32" ? [] : [env.ProgramFiles || "C:\\Program Files", ...(env.LOCALAPPDATA ? [`${env.LOCALAPPDATA}\\Programs`] : [])].map((d) => p.join(d, "Git", "cmd"));      // where its setup puts it: a Kural that runs already never hears of the new PATH
  const list = [...(platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin"] : []), ...String(env.PATH || "").split(p.delimiter).filter(Boolean), ...setup].map((d) => p.join(d, exe));
  for (const g of new Set(list)) {
    if (platform === "darwin" && g === "/usr/bin/git") continue;
    try { there(g); return g; } catch { /* not here */ }
  }
  if (platform === "darwin" && fs.existsSync("/usr/bin/git") && await new Promise((r) => execFile("/usr/bin/xcode-select", ["-p"], { timeout: 5000 }, (e) => r(!e)))) return "/usr/bin/git";
  return null;
}

let found = null;
/** A Git that is not there is looked for again with the PATH of his terminal, and a few seconds later: he installs it while Kural runs. */
const gitPath = (find = findGit, was = process.env.PATH) => (found ||= find().then((g) => g || settled().then(() => (process.env.PATH === was ? null : find()))).then((g) => { if (!g) setTimeout(() => { found = null; }, 3000).unref(); return g; }));
/** (On a Mac the Git of the system is only a stand-in that offers Apple's tools) */
const noGit = (platform = process.platform, then = "") => `Git is not installed.${then && ` Install it${then}.`} ${platform === "darwin" ? "In a terminal: xcode-select --install" : platform === "win32" ? "Get it from git-scm.com." : "In a terminal: sudo apt install git"}`;
const SAFE = ["-c", "core.fsmonitor=false", "-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`, "-c", "core.quotePath=false"];
/** git -C dir args -> its output. Rejects when there is no git or it fails. */
async function git(dir, args, env) {
  const g = await gitPath(); if (!g) throw new Error(noGit());
  return new Promise((done, bad) => execFile(g, [...SAFE, "-C", dir, ...args], { maxBuffer: 64 << 20, timeout: 20000, windowsHide: true, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...env } }, (e, out) => e ? bad(e) : done(out)));
}

const NONE = { git: false, branch: "", ahead: 0, behind: 0, remote: "", changed: 0, missing: false };
/** For a folder he has not trusted: a repository's own config can name programs that `git status` runs (filters, and whatever a
    submodule's config says). Returns the arguments that switch the filters off, or null when one can't be. */
async function quiet(dir) {
  const names = new Set();
  for (const k of (await git(dir, ["config", "--list", "--name-only", "-z"])).split("\0")) { const m = /^filter\.([^]*)\.[^.]*$/.exec(k); if (m) names.add(m[1]); }
  if ([...names].some((n) => /[=\n]/.test(n))) return null;     // "-c name=value" can't say this one
  return [...names].flatMap((n) => [`filter.${n}.clean=`, `filter.${n}.smudge=`, `filter.${n}.process=`, `filter.${n}.required=false`].flatMap((v) => ["-c", v]));
}

/** The .git of a folder, and the one it shares with its worktrees. null: none, or it can't be read. */
function gitDirs(dir) { try { const f = path.join(dir, ".git"), own = fs.statSync(f).isFile() ? path.resolve(dir, fs.readFileSync(f, "utf8").replace(/^gitdir:\s*/, "").trim()) : f; let common = own; try { common = path.resolve(own, fs.readFileSync(path.join(own, "commondir"), "utf8").trim()); } catch { /* it is the one */ } return { own, common }; } catch { return null; } }
const mark = (f) => { try { const s = fs.statSync(f, { bigint: true }); return `${s.ino} ${s.size} ${s.mtimeNs}`; } catch { return "-"; } };
/** The names and addresses of the servers. They stand in the repository's config, so they are asked again when that file is another one (or after five minutes: his own config can rewrite an address). */
const servers = new Map(); async function remotes(dir) {
  const d = gitDirs(dir), sig = d && `${mark(path.join(d.common, "config"))} ${mark(path.join(d.own, "config.worktree"))}`, h = servers.get(dir); if (h && sig && h.sig === sig && Date.now() - h.at < 3e5) return h;
  const n = { sig, at: Date.now(), names: (await git(dir, ["remote"])).split("\n").filter(Boolean), url: new Map() }; servers.set(dir, n); if (servers.size > 200) servers.delete(servers.keys().next().value); return n;
}
/** In a fresh clone, and after another branch came, many files are as old as Git's index: Git then reads all of them for every status, and ours never writes down what it found (no locks).
    One status that may write it does. Only in a folder he trusts, never beside a lock or in the middle of a merge, and not where Git watches the files itself: our calls switch that off. */
async function tidy(dir) {
  const d = gitDirs(dir); if (!d || ["index.lock", "MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD"].some((f) => fs.existsSync(path.join(d.own, f))) || (await git(dir, ["config", "core.fsmonitor"]).catch(() => "") && !/^false/.test(await git(dir, ["config", "--type=bool", "core.fsmonitor"]).catch(() => "")))) return false;
  await git(dir, ["status", "--porcelain", "--untracked-files=no"], { GIT_OPTIONAL_LOCKS: "1" }); return true;
}
/** The state of one folder, as the repo's fields in the app state. Never throws. */
async function status(dir, { trusted = false, there = (d) => fs.promises.stat(d).catch(() => null) } = {}) {
  if (!(await there(dir))?.isDirectory()) return { ...NONE, missing: true };
  if (!fs.existsSync(path.join(dir, ".git"))) return { ...NONE };
  try {
    const off = trusted ? [] : await quiet(dir); if (!off) return { ...NONE, git: true };
    const out = await git(dir, [...off, "status", "--porcelain=v2", "--branch", "--untracked-files=all", ...(trusted ? [] : ["--ignore-submodules=all"])]), r = { ...NONE, git: true };
    let oid = "", upstream = "";
    for (const l of out.split("\n")) {
      if (l.startsWith("# branch.oid ")) oid = l.slice(13);
      else if (l.startsWith("# branch.head ")) r.branch = l.slice(14);
      else if (l.startsWith("# branch.upstream ")) upstream = l.slice(18);
      else if (l.startsWith("# branch.ab ")) { const m = l.match(/\+(\d+) -(\d+)/); if (m) { r.ahead = +m[1]; r.behind = +m[2]; } }
      else if (/^[12u] /.test(l) || (l.startsWith("? ") && !junk(l.slice(2)))) r.changed++;
    }
    if (/^[0-9a-f]{40,}$/.test(oid)) r.head = oid;      // head and home stay in the state while the folder is away: they tell whether another one is the same repository
    if (r.branch === "(detached)") r.branch = oid.slice(0, 7);
    const s = await remotes(dir), { names } = s;
    const name = names.find((n) => upstream.startsWith(n + "/")) || (names.includes("origin") ? "origin" : names[0]);
    // (a token in the address stays on disk: it never goes to a page)
    if (name) { if (!s.url.has(name)) s.url.set(name, (await git(dir, ["remote", "get-url", name])).trim()); r.remote = s.url.get(name).replace(/^(\w+:\/\/)[^/@]*@/, "$1"); }
    if (r.remote) r.home = r.remote;
    return r;
  } catch { return { ...NONE, git: true }; }
}

/** At most `max` jobs at once; a key that is asked for while it runs runs once more afterwards. */
function queue(job, max = 4) {
  const waiting = new Map(), running = new Map(); let stopped = false;
  const next = () => { for (const [k, w] of waiting) { if (running.size >= max) return; if (running.has(k)) continue; waiting.delete(k); running.set(k, w); job(w.arg).catch(() => {}).then(() => { running.delete(k); for (const f of w.done) f(); next(); }); } };
  return {
    add(key, arg) { if (stopped) return Promise.resolve(); return new Promise((done) => { const w = waiting.get(key) || { arg, done: [] }; w.arg = arg; w.done.push(done); waiting.set(key, w); next(); }); },
    stop() { stopped = true; for (const w of waiting.values()) for (const f of w.done) f(); waiting.clear(); },
  };
}

/** Calls `changed` when HEAD, the index or a fetch of the repository moves. Returns a function that stops watching, or null when there is no repository to watch. */
function watch(dir, changed) {
  let gitDir = path.join(dir, ".git");
  try { if (fs.statSync(gitDir).isFile()) gitDir = path.resolve(dir, fs.readFileSync(gitDir, "utf8").replace(/^gitdir:\s*/, "").trim()); } catch { return null; }
  let t = null, w = null;
  try {
    w = fs.watch(gitDir, (_, f) => { if (f && /^(HEAD|index|FETCH_HEAD|ORIG_HEAD|MERGE_HEAD|COMMIT_EDITMSG|packed-refs|config)$/.test(f) && !t) t = setTimeout(() => { t = null; changed(); }, 250); });
    w.on("error", () => w.close());
  } catch { return null; }
  return () => { clearTimeout(t); w.close(); };
}
/** Is the repository in this folder the one Kural knew: it has one of these commits, or the same server? Runs nothing of the folder. */
const address = (a) => String(a || "").trim().replace(/^\w+:\/\//, "").replace(/^[^/@]*@/, "").replace(/^([^/:]+):(?!\d+\/)/, "$1/").replace(/\/+$/, "").replace(/\.git$/, "").toLowerCase();
async function sameAs(dir, { commits = [], home = "" }) {
  for (const c of [...new Set(commits)].filter((c) => /^[0-9a-f]{40,}$/.test(c)).slice(0, 50)) if (await git(dir, ["cat-file", "-e", `${c}^{commit}`]).then(() => true, () => false)) return true;
  if (!home) return false; const names = (await git(dir, ["remote"]).catch(() => "")).split("\n").filter(Boolean); for (const n of names) if (address(await git(dir, ["remote", "get-url", n]).catch(() => "")) === address(home)) return true; return false;
}
module.exports = { tidy, sameAs, address, findGit, gitPath, noGit, git, quiet, status, queue, watch };
