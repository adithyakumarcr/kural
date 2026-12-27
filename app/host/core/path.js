// The PATH of his terminal. An app started from the Dock, or from a menu, knows only the system's folders: nothing from Homebrew, nvm or ~/.local/bin.
// His login shell is asked once (main.js begins, and nobody waits for it at the start), then process.env.PATH is the whole one for everybody.
//   hisPath()    -> the whole PATH; asks when nobody has yet
//   settled()    waits for that answer when it was asked for, and asks nothing itself. Before every program that starts others: Git with hooks, gh, a clone
const os = require("os"), path = require("path"), { spawn } = require("child_process");
const MARK = "__KURAL__", MAC = ["/opt/homebrew/bin", "/usr/local/bin"];

/** The PATH his shell says, or "". Its files can print and ask what they like: only what stands between the marks counts, and it has no terminal. */
function ask(env, ms) {
  const sh = env.SHELL || os.userInfo().shell; if (!sh || !path.isAbsolute(sh)) return Promise.resolve("");
  return new Promise((done) => {
    const own = { ...env }; for (const k of Object.keys(own)) if (/^(ELECTRON_|VSCODE_|KURAL_)/.test(k)) delete own[k];
    let out = "", p, t = null; const end = () => { clearTimeout(t); p?.stdout?.destroy(); p?.unref(); done(out.split(MARK)[1]?.trim() || ""); };
    try { p = spawn(sh, ["-ilc", `printf "\\n${MARK}%s${MARK}" "$PATH"`], { cwd: os.tmpdir(), env: own, detached: true, stdio: ["ignore", "pipe", "ignore"] }); } catch { return done(""); }
    // a program its files started can hold the output open: the second mark is enough
    p.stdout.setEncoding("utf8").on("data", (d) => { out = (out + d).slice(-1e5); if (out.split(MARK).length > 2) end(); }); p.on("error", end); p.on("close", end);
    t = setTimeout(() => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* gone */ } end(); }, ms);
  });
}
/** His folders first, then those that only this program has. When it has them all already (started from a terminal), its own order stays. */
function join(his, now, platform) {
  const l = (s) => String(s || "").split(":").filter(Boolean), a = l(his), b = l(now), all = a.every((d) => b.includes(d)) ? b : [...a, ...b];
  return [...new Set([...all, ...(platform === "darwin" ? MAC : [])])].join(":");
}
/** One of these for the whole host; a test makes its own. */
function make({ env = process.env, platform = process.platform, ms = 8000 } = {}) {
  let asked = null;
  return {
    hisPath: () => (asked ||= platform === "win32" ? Promise.resolve(env.PATH || "") : ask(env, ms).then((his) => (env.PATH = join(his, env.PATH, platform)))),
    settled: async () => { await asked; },
  };
}
module.exports = { ...make(), make };
