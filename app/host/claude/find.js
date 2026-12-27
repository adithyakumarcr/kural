// Finds the user's own `claude`, and says which environment it gets. Kural never reads or stores its login.
const fs = require("fs"), os = require("os"), path = require("path"), { execFile } = require("child_process");
const WIN = process.platform === "win32", there = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const npmExe = (dir) => path.join(dir, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
let shell = null;                                              // where his terminal finds it (nvm and others change PATH there)

/** Absolute path of claude, or null. The usual places first: an app started from a menu doesn't have the terminal's PATH. */
function findClaude(chosen = process.env.KURAL_CLAUDE || "") {
  if (chosen) return there(chosen) ? (WIN && /\.cmd$/i.test(chosen) && there(npmExe(path.dirname(chosen))) ? npmExe(path.dirname(chosen)) : chosen) : null;
  const h = os.homedir(), l = WIN ? [path.join(h, ".local/bin/claude.exe"), npmExe(path.join(process.env.APPDATA || h, "npm"))] : [path.join(h, ".local/bin/claude"), path.join(h, ".claude/local/claude"), "/opt/homebrew/bin/claude", "/usr/local/bin/claude", "/usr/bin/claude"];
  for (const d of (process.env.PATH || "").split(path.delimiter)) if (d) l.push(...(WIN ? [path.join(d, "claude.exe"), npmExe(d)] : [path.join(d, "claude")]));
  return l.find(there) || (shell && there(shell) ? shell : null);
}
/** Asks his login shell, in the background: nobody waits for a shell. */
const askShell = () => WIN ? Promise.resolve(null) : new Promise((done) => {
  const p = execFile(process.env.SHELL || "/bin/bash", ["-ilc", "command -v claude"], { cwd: os.tmpdir(), timeout: 8000, encoding: "utf8" }, (e, out) => { const l = String(out || "").trim().split("\n").pop() || ""; shell = path.isAbsolute(l) && there(l) ? l : null; done(shell); }); p.stdin?.end();
});
const NEEDS = "Kural needs Git for Windows: Claude’s commands run in its bash.";
/** The bash for commands. On Windows the one of Git: where its setup puts it for everybody or for him alone, or beside the git in PATH (scoop puts a stand-in there, and Git in apps). */
function bash({ win = WIN, env = process.env, is = there } = {}) {
  if (!win) return ["/bin/bash", "/usr/bin/bash", "/usr/local/bin/bash", "/bin/sh"].find(is) || ""; const p = path.win32, own = env.CLAUDE_CODE_GIT_BASH_PATH, dirs = String(env.PATH || env.Path || "").split(";").filter((d) => d && is(p.join(d, "git.exe")));
  return [...(own ? [own] : []), ...[p.join(env.ProgramFiles || "C:\\Program Files", "Git"), ...(env.LOCALAPPDATA ? [p.join(env.LOCALAPPDATA, "Programs", "Git")] : []), ...dirs.flatMap((d) => [p.dirname(d), p.dirname(p.dirname(d)), p.join(p.dirname(d), "apps", "git", "current")])].map((d) => p.join(d, "bin", "bash.exe"))].find(is) || "";
}
/** Git for a question Kural asks inside a repository. By its whole path on Windows: a bare name is looked for in the folder it is started in first, and a
 *  repository can bring a git.exe. After PATH the places of its setup: PATH is the old one when he installs it while Kural runs. */
function gitExe({ win = WIN, env = process.env, is = there } = {}) {
  if (!win) return "git"; const p = path.win32, l = [...String(env.PATH || env.Path || "").split(";").filter((d) => p.isAbsolute(d)), ...[p.join(env.ProgramFiles || "C:\\Program Files", "Git"), ...(env.LOCALAPPDATA ? [p.join(env.LOCALAPPDATA, "Programs", "Git")] : [])].map((d) => p.join(d, "cmd"))].map((d) => p.join(d, "git.exe"));
  return l.find(is) || l.at(-1);
}
/** Started from a terminal inside Claude Code, that session's variables would leak into ours. Only those that choose the login stay. */
function cleanEnv(more) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k === "CLAUDECODE" || /^(KURAL_|ELECTRON_|VSCODE_)/.test(k) || (k.startsWith("CLAUDE_CODE_") && !/^CLAUDE_CODE_(OAUTH_TOKEN|USE_(?!POWERSHELL)|SKIP_|CLIENT_|API_KEY|GIT_BASH_PATH)/.test(k))) delete env[k];
  env.DISABLE_AUTOUPDATER = "1";                               // a program in the background must not update itself
  if (WIN) { const b = bash(); if (b) env.CLAUDE_CODE_GIT_BASH_PATH = b; }
  return { ...env, ...more };
}
module.exports = { findClaude, askShell, cleanEnv, bash, gitExe, NEEDS, WIN };
