// Runs in front of ssh, git and the others (guard.js writes the scripts): asks Kural whether this one may run, and prints where the real program is.
// No answer is a no. node guard-ask.js <socket> <Kural's two folders> <program> [its words]
const fs = require("fs"), path = require("path"), net = require("net"), [sock, bin, core, prog, ...args] = process.argv.slice(2), WIN = process.platform === "win32";
for (const s of [process.stdout, process.stderr]) s.on("error", () => {});        // (who called has gone: "git log | head")
const cwd = () => { try { return process.cwd(); } catch { return "/"; } }, set = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(GIT_CONFIG\w*|TMPDIR|DOCKER_HOST|DOCKER_CONTEXT|CONTAINER_HOST|KUBECONFIG|ROS_LOCALHOST_ONLY|ROS_AUTOMATIC_DISCOVERY_RANGE|PGHOST|LD_PRELOAD)$/.test(k)));        // (it may stand in a folder that is gone)
const no = (t, code = 126) => { process.stderr.write(`${t}\n`); process.exitCode = code; };
const real = () => { for (const d of (process.env.PATH || "").split(path.delimiter)) { if (!d || path.resolve(d) === path.resolve(bin) || path.resolve(d).startsWith(path.resolve(core))) continue; for (const n of WIN ? [`${prog}.exe`, prog] : [prog]) { const f = path.join(d, n); try { if (fs.statSync(f).isFile()) { fs.accessSync(f, fs.constants.X_OK); return f; } } catch { /* not here */ } } } return ""; };
const f = real(); if (!f) no(`${prog}: command not found`, 127);
else {
  const c = net.connect(sock), late = setTimeout(() => { c.destroy(); no(`Kural stopped ${prog}: it could not ask.`); }, 15000); let b = "", done = false; c.setEncoding("utf8");
  const end = () => { if (done) return; done = true; clearTimeout(late); let a = {}; try { a = JSON.parse(b); } catch { /* none */ } if (a.ok) process.stdout.write(a.exec ? `${a.exec}|${f}` : f); else no(a.why || `Kural stopped ${prog}: it could not ask.`); };
  c.on("connect", () => c.write(`${JSON.stringify({ prog, at: f, args, cwd: cwd(), chat: process.env.KURAL_GUARD || "", grant: process.env.KURAL_GRANT || "", cmd: process.env.KURAL_CMD || "", pid: process.ppid, gitDir: prog === "git" ? process.env.GIT_DIR || "" : "", env: set() })}\n`)); c.on("data", (d) => { b += d; }); c.on("error", end); c.on("close", end);
}
