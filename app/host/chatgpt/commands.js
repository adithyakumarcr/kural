// The commands of a ChatGPT chat. Kural starts them itself, as the user, only after the policy's answer (process.js), with everything Claude's commands
// have: the guard's programs first in PATH, the barrier at the connection, the word that names the command. Each has its own group of processes, so Stop
// ends all of it. The output goes to a file where Claude Code would write it (../claude/tail.js reads it live).
const fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process"), { cleanEnv, bash, NEEDS, WIN } = require("../claude/find"), { gitSafe } = require("../claude/process"), { killTree } = require("../claude/killtree"), { clean } = require("../claude/tail");
const MOST = 30000, FULL = 200 << 20;
/** The beginning and the end of a long output. */
const cut = (t) => (t.length > MOST ? `${t.slice(0, MOST / 3)}\n\n(${t.length - MOST} letters left out)\n\n${t.slice(-(MOST * 2) / 3)}` : t);

class Commands {
  /** o: {tmp, session, cwd, env: the guard's, pid(pid, session | null): it runs, it ended, started(id, task), ended(id, status, words)}: a command in the background */
  constructor(o) { this.o = o; this.dir = path.join(o.tmp, "claude-kural", "chat", o.session, "tasks"); this.n = 0; this.back = new Map(); this.left = new Set(); this.on = new Set(); this.over = false; const own = cleanEnv(o.env); for (const k of Object.keys(own)) if (/^(ANTHROPIC_|CLAUDE_CODE_)/.test(k)) delete own[k]; this.env = { ...own, ...gitSafe(own) }; }
  /** {out, code, late: it took too long} or, in the background, {task, file}. id: the call. */
  async run({ command, timeout, run_in_background: bg }, id, signal) {
    const sh = bash(); if (!sh) throw new Error(WIN ? NEEDS : "There is no bash on this computer."); if (this.over || signal.aborted) throw new Error("Stopped."); fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); const task = `k${++this.n}`, file = path.join(this.dir, `${task}.output`), h = fs.openSync(file, "wx", 0o600); let p;
    // ($1 is the chat's session: after a crash the next Kural finds what still runs by it. "exit": or bash would become the last command itself)
    try { p = spawn(sh, ["-c", `[ -f "$CLAUDE_ENV_FILE" ] && . "$CLAUDE_ENV_FILE"\n${command}\nexit $?`, "bash", this.o.session], { cwd: this.o.cwd, env: this.env, detached: !WIN, windowsHide: true, stdio: ["ignore", h, h] }); } finally { fs.closeSync(h); }
    this.on.add(p); if (p.pid) this.o.pid?.(p.pid, this.o.session); this.o.started(id, task); let late = false, big = false; const stop = () => killTree(p), size = setInterval(() => { try { if (fs.statSync(file).size > FULL) { big = true; stop(); } } catch { /* gone */ } }, 1000);
    const end = new Promise((ok, bad) => { p.on("error", (e) => bad(e)); p.on("exit", (code, sig) => ok(code ?? (sig ? 128 + (os.constants.signals[sig] || 0) : 1))); }).finally(() => { clearInterval(size); this.on.delete(p); if (p.pid) this.o.pid?.(p.pid, null); if (!WIN && p.pid) try { process.kill(-p.pid, 0); this.left.add(p.pid); } catch { /* nothing of it runs on */ } }); end.catch(() => {});
    if (bg) { await new Promise((ok, bad) => { p.on("spawn", ok); p.on("error", bad); }); const x = { p, stopped: false }; this.back.set(task, x); end.then((code) => { this.back.delete(task); if (!this.over) this.o.ended(id, x.stopped ? "stopped" : code ? "failed" : "completed", `The command in the background \`${String(command).replace(/^export KURAL_\w+=\S*\n/gm, "").slice(0, 300)}\` ${x.stopped ? "was stopped" : `ended with exit code ${code}`}${big ? " (its output was too long)" : ""}. Its output: ${file}`); }, () => {}); return { task, file }; }
    const t = setTimeout(() => { late = true; stop(); }, timeout); signal.addEventListener("abort", stop); let code; try { code = await end; } finally { clearTimeout(t); signal.removeEventListener("abort", stop); } if (signal.aborted) throw new Error("Stopped."); return { out: this.read(file), code, late, big };
  }
  read(file) { let t = ""; try { const h = fs.openSync(file, "r"); try { const n = fs.fstatSync(h).size, part = (at, len) => { const b = Buffer.alloc(len); return b.toString("utf8", 0, fs.readSync(h, b, 0, len, at)); }; t = n > 4 << 20 ? `${part(0, 1 << 20)}\n\n(more was left out)\n\n${part(n - (1 << 20), 1 << 20)}` : part(0, n); } finally { fs.closeSync(h); } } catch { return ""; } return cut(clean(t).join("\n").replace(/\s+$/, "")); }
  /** One in the background. */
  stop(task) { const x = this.back.get(task); if (!x) return false; x.stopped = true; killTree(x.p); return true; }
  /** The chat's process ends: everything it started ends with it, also what a command left behind (`server &`). */
  async end() {
    if (this.over) return; this.over = true; const all = [...[...this.on].map((p) => p.pid), ...this.left].filter(Boolean), up = (pid) => { try { process.kill(WIN ? pid : -pid, 0); return true; } catch { return false; } }; for (const p of this.on) killTree(p); for (const pid of this.left) try { process.kill(-pid, 0); killTree({ pid, kill() {} }); } catch { /* it ended long ago */ }
    for (const t = Date.now(); all.some(up) && Date.now() - t < 3000;) await new Promise((r) => setTimeout(r, 50));      // resolves when they are gone
  }
}
module.exports = { Commands, cut };
