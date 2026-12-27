// Every process that one command in the background started. Claude Code gives such a command a file for its output: who holds that file open
// is the command or came from it. Then their children, and what else is in their session (a server that went its own way). Found BEFORE the
// command is ended: afterwards nobody knows any more whose child was whose. Windows ends the whole tree by itself (Claude Code uses taskkill).
const fs = require("fs"), { execFile } = require("child_process");
const run = (p, a) => new Promise((ok) => execFile(p, a, { timeout: process.platform === "win32" ? 15000 : 3000, maxBuffer: 8 << 20, windowsHide: true }, (e, out) => ok(String(out || ""))));
/** [{pid, up, sid, at}] at: when it started, so that a number that was given again is not taken for it. */
async function all() {
  if (process.platform === "linux") return fs.readdirSync("/proc").filter((n) => /^\d+$/.test(n)).flatMap((n) => { try { const s = fs.readFileSync(`/proc/${n}/stat`, "utf8"), f = s.slice(s.lastIndexOf(")") + 2).split(" "); return f[0] === "Z" ? [] : [{ pid: +n, up: +f[1], sid: +f[3], at: f[19] }]; } catch { return []; } });
  return (await run("ps", ["-axo", "pid=,ppid=,pgid=,lstart="])).split("\n").flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(l); return m ? [{ pid: +m[1], up: +m[2], sid: +m[3], at: m[4] }] : []; });
}
async function holders(file, l, dir) {
  if (process.platform !== "linux") return (await run("lsof", ["-t", "-a", "-d", "1,2", ...(dir ? ["+D"] : []), file])).split("\n").map(Number).filter(Boolean); let real = file; try { real = fs.realpathSync(file); } catch { /* as it is */ }
  return l.map((p) => p.pid).filter((pid) => { try { return ["1", "2"].some((n) => { try { const at = fs.readlinkSync(`/proc/${pid}/fd/${n}`); return dir ? at.startsWith(`${real}/`) : at === real; } catch { return false; } }); } catch { return false; } });
}
/** What a program left behind that ended by itself, crashed or was killed: what is in its session, what writes its output into dir (a command with a
 *  session of its own), and all that came from those. Ends it. Resolves when nothing of it runs any more: until then the same command must not start again. */
async function rest({ pid, since = 0, dir, win = process.platform === "win32", exec = run }) {
  // (there a child keeps the number of its parent, and taskkill ends the tree under it. Numbers are given again: what is older than this parent is somebody else's)
  if (win) return void await exec("powershell.exe", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${+pid}' | Where-Object { $_.CreationDate.ToUniversalTime() -ge [DateTimeOffset]::FromUnixTimeMilliseconds(${+since}).UtcDateTime } | ForEach-Object { taskkill /pid $_.ProcessId /T /F }`]);
  const l = await family({ dir, sid: pid }); await end(l);
}
/** file: its output. dir: the folder of its outputs. sid: its session. pids: [[pid, at]] others that are known to belong to it (a program that went its own way). */
async function family({ file, dir, sid, claude, pids = [] }) {
  if ((!file && !dir && !sid && !pids.length) || process.platform === "win32") return []; const l = await all(), no = new Set([0, 1, process.pid, process.ppid].concat(claude ?? [])), by = new Map(l.map((p) => [p.pid, p])), sids = new Set([...no].map((n) => by.get(n)?.sid)), mine = new Set([...(file ? await holders(file, l) : []), ...(dir ? await holders(dir, l, true) : []), ...(sid ? l.filter((p) => p.sid === sid).map((p) => p.pid) : []), ...pids.filter(([n, at]) => by.get(n)?.at === at).map(([n]) => n)].filter((n) => !no.has(n)));
  for (let was = -1; was !== mine.size;) { was = mine.size; const s = new Set([...mine].map((n) => by.get(n)?.sid).filter((x) => x > 1 && !sids.has(x))); for (const p of l) if (!no.has(p.pid) && (mine.has(p.up) || s.has(p.sid))) mine.add(p.pid); }
  return [...mine].map((n) => by.get(n)).filter(Boolean);
}
/** What these commands of the chats run now: [{id, file}]. The id (KURAL_CMD, chat.js) stands in the words of their shell and in the environment of all it
 *  started: a number can be given again, this can't. claude: the programs that lead them, which are not among them. */
async function ofCmds(cmds, { claude, pids = [], win = process.platform === "win32" } = {}) {
  if (win || !(cmds.length + pids.length)) return []; const ids = new Set(cmds.map((c) => c.id)); ids.delete(process.env.KURAL_CMD); /* this Kural was started by that command: its own windows carry the id, too */ const text = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
  const l = process.platform === "linux" ? (await all()).map((p) => [p.pid, `${text(`/proc/${p.pid}/environ`)}\n${text(`/proc/${p.pid}/cmdline`)}`, p.at]) : await (async () => { const at = new Map((await all()).map((p) => [p.pid, p.at])); return (await run("ps", ["-axwwE", "-o", "pid=,command="])).split(/\n(?=\s*\d+\s)/).map((t) => [parseInt(t, 10), t, at.get(parseInt(t, 10))]); })();
  const mine = l.filter(([, t]) => [...t.matchAll(/\bKURAL_CMD=([\w-]+)/g)].some((m) => ids.has(m[1]))).map(([pid, , at]) => [pid, at]), out = await Promise.all([{ pids: [...mine, ...pids] }, ...cmds.filter((c) => c.file).map(({ file }) => ({ file }))].map((o) => family({ ...o, claude })));
  return [...new Map(out.flat().map((p) => [p.pid, p])).values()];
}
/** When this process began, as all() writes it; "" when it has ended (Linux: only there does Kural see who connects). */
const born = (pid) => { try { const s = fs.readFileSync(`/proc/${pid}/stat`, "utf8"); return s.slice(s.lastIndexOf(")") + 2).split(" ")[19]; } catch { return ""; } };
/** Waits until none of them is there any more, at most ms. */
async function over(l, ms) { const up = (p) => { try { process.kill(p.pid, 0); return true; } catch { return false; } }; for (const t = Date.now(); l.some(up) && Date.now() - t < ms;) await new Promise((r) => setTimeout(r, 50)); }
/** SIGTERM now, SIGKILL after `grace` for what is still there, and for what that started meanwhile (a script that starts its server again when it ends). */
function end(l, grace = 2000) {
  if (!l.length) return; const send = (sig, x) => { for (const p of x) try { process.kill(p.pid, sig); } catch { /* gone */ } }; const left = async (more) => { const a = await all(), now = new Map(a.map((p) => [p.pid, p.at])), x = l.filter((p) => now.get(p.pid) === p.at); if (more) for (const { pid } of x) x.push(...a.filter((p) => p.up === pid && !x.some((y) => y.pid === p.pid))); return x; };
  return left().then((x) => { send("SIGTERM", x); return over(x, grace); }).then(() => left(true)).then((x) => { send("SIGKILL", x); return over(x, 1000); }).catch(() => {});
}
module.exports = { all, family, ofCmds, end, born, rest };
