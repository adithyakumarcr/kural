// The guard's part for git (guard.js). Git puts its own folder of programs (git --exec-path) in front of the PATH of all it starts: a hook,
// bisect run, submodule foreach, rebase --exec, an alias with "!". There "git" would be the real one, and a hook could push to main unseen. So git
// gets a folder of Kural's as GIT_EXEC_PATH: links to everything that is in the real one, and the guard's script as "git".
// Not on Windows (no links without a setting of the system).
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process"), files = require("../core/files"), { repo, open } = require("./policy/main"), { within } = require("./policy/paths");
// These may move a branch, so they ask. All others of git's own go on at once, or every build would wait a tenth of a second for each.
const MOVES = "am branch checkout cherry-pick commit fast-import fetch http-push merge pull push rebase replace reset revert send-pack switch update-ref worktree".split(" ");
const QUICK = "status log diff show add rev-parse rev-list ls-files ls-tree ls-remote cat-file config describe remote stash blame grep init clone tag hash-object check-ignore merge-base for-each-ref symbolic-ref name-rev show-ref diff-index diff-tree diff-files update-index write-tree help version rm mv restore clean var".split(" ");
const real = (f) => { try { return fs.realpathSync(f); } catch { return f; } };

/** dir: where the folder goes. -> {quick: names, exec: the folder or "", for: the git it belongs to} */
function execPath(dir, git, script) {
  const none = { quick: QUICK, exec: "", git: "" }; if (!git || process.platform === "win32") return none; let s; try { s = fs.statSync(git); } catch { return none; } const stamp = path.join(dir, ".of"), of = [git, s.mtimeMs, s.size, real(git)].join("\n"); let was = null; try { was = JSON.parse(fs.readFileSync(stamp, "utf8")); } catch { /* new */ }
  if (was?.of !== of || !fs.existsSync(path.join(was.from, "git-sh-setup"))) {
    if (process.platform === "darwin" && git === "/usr/bin/git" && spawnSync("/usr/bin/xcode-select", ["-p"]).status) return none;        // (it would open Apple's window)
    const env = { ...process.env }; delete env.GIT_EXEC_PATH; const ask = (a) => { const r = spawnSync(git, [a], { env, encoding: "utf8", timeout: 5000 }); return r.status ? "" : r.stdout.trim(); }, from = ask("--exec-path"), own = ask("--list-cmds=builtins").split("\n").filter((n) => /^[a-z][\w-]*$/.test(n) && !MOVES.includes(n)); if (!from || !path.isAbsolute(from)) return none;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const mine = new Set(["git", ...MOVES.map((n) => `git-${n}`), "git-filter-branch"]); for (const n of fs.readdirSync(from)) if (!mine.has(n)) fs.symlinkSync(path.join(from, n), path.join(dir, n));
    was = { of, from, quick: own.length ? [...new Set([...QUICK, ...own])] : QUICK }; for (const n of mine) if (n !== "git" && fs.existsSync(path.join(from, n))) { files.write(path.join(dir, n), `#!/bin/sh\nexec ${script.q(path.join(dir, "git"))} ${n.slice(4)} "$@"\n`); fs.chmodSync(path.join(dir, n), 0o700); } files.write(stamp, JSON.stringify(was));
  }
  return { quick: was.quick, exec: dir, git };
}

/** Is this command about a repository that nobody misses? One in the folder for temporary files, or one without a remote that a test made inside
 *  the project. It may do there what it likes, and send to another one of the kind. git: the real one; mine: the project's own folders. */
function harmless({ args, cwd, gitDir = "", env = {} }, { git, mine, temp }) {
  let i = 0, at = cwd, dir = gitDir; const front = []; for (; /^-/.test(args[i] || ""); i++) { const t = args[i], v = /^(-C|-c|--git-dir|--work-tree|--namespace|--config-env)$/.test(t) ? args[++i] || "" : null; front.push(t, ...(v === null ? [] : [v])); if (t === "-C") at = path.resolve(at, v); else if (/^--git-dir/.test(t)) dir = v ?? t.slice(10); }
  const sub = args[i], l = args.slice(i + 1), r = dir ? open(path.resolve(at, dir)) : repo(at); if (!r || !MOVES.includes(sub)) return false; const own = mine.map((d) => repo(d)?.common).filter(Boolean).map(real), tmp = temp.map(real);
  const free = (common) => { const c = real(common); if (own.includes(c)) return false; if (within(c, tmp)) return true; return within(c, [...mine, ...(env.TMPDIR ? [env.TMPDIR] : [])].map(real)) && !ask(["--git-dir", c, "remote"]).trim(); };
  const ask = (a, dir = at) => { const e = { ...process.env, ...Object.fromEntries(Object.entries(env).filter(([k]) => /^GIT_CONFIG/.test(k))) }; for (const k of Object.keys(e)) if (/^GIT_(?!CONFIG)/.test(k)) delete e[k]; const x = spawnSync(git, a, { cwd: dir, env: e, encoding: "utf8", timeout: 3000 }); return x.status ? "" : x.stdout; };
  if (!free(r.common)) return false; if (!/^(push|send-pack|http-push)$/.test(sub)) return true; if (sub !== "push" || !git || l.some((t) => /^--(repo|receive-pack|exec)\b/.test(t))) return false;
  // A push stays only when every place it can go to is of the kind too. Git itself says where that is, with all settings it would use.
  const here = [...front, ...(gitDir ? ["--git-dir", path.resolve(at, gitDir)] : [])], first = l.filter((t, k) => !/^-/.test(t) && !/^(-o|--push-option)$/.test(l[k - 1] || ""))[0], names = ask([...here, "remote"], cwd).split("\n").filter(Boolean); if (ask([...here, "config", "--get-regexp", "^url\\..*insteadof$"], cwd).trim()) return false;
  const to = first && !names.includes(first) ? [first] : (first ? [first] : names).flatMap((n) => ask([...here, "remote", "get-url", "--push", "--all", n], cwd).split("\n").filter(Boolean)), top = path.basename(r.dir) === ".git" ? path.dirname(r.dir) : at;
  return to.length > 0 && to.every((u) => { const p = u.replace(/^file:\/\//, ""); if (/^[\w+.-]+:/.test(p)) return false; const f = path.resolve(top, p), x = [f, `${f}.git`].find((y) => fs.existsSync(path.join(y, "HEAD"))); const o = x ? open(x) : fs.existsSync(path.join(f, ".git")) ? repo(f) : null; return !!o && free(o.common); });
}
module.exports = { execPath, harmless, MOVES };
