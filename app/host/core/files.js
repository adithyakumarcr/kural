// Writing Kural's own files so that a crash never leaves half a file. Everything 0600.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
// Windows refuses to rename, replace or delete a file that somebody has open: a virus scanner, the indexer, an editor. That is over in a moment.
const HELD = /^(EPERM|EBUSY|EACCES)$/, held = (e) => process.platform === "win32" && HELD.test(e?.code), SPAN = 2000, STEP = 40, nap = new Int32Array(new SharedArrayBuffer(4));
/** f(), and on Windows again for up to two seconds while somebody holds the file. Elsewhere such an answer is final. */
function again(f) { for (const end = Date.now() + SPAN; ;) try { return f(); } catch (e) { if (!held(e) || Date.now() > end) throw e; Atomics.wait(nap, 0, 0, STEP); } }
/** The same without stopping the host. */
async function againSoon(f) { for (const end = Date.now() + SPAN; ;) try { return await f(); } catch (e) { if (!held(e) || Date.now() > end) throw e; await new Promise((r) => setTimeout(r, STEP)); } }
/** A damaged file is never taken for none: it is kept beside its place (name.damaged-<time>), or the next write would be over it. readJson.damaged: [{file, lost: the older copy could not be read either}] */
const keepBad = (x, why) => { try { again(() => fs.renameSync(x, `${x}.damaged-${Date.now()}`)); console.error(`damaged: ${x}: ${why}`); } catch { /* it can't be moved */ } };
const BUSY = /^(EMFILE|ENFILE|ENOMEM|EAGAIN|EBUSY|EPERM|EACCES)$/;      // it can't be opened now (too much is open, a virus scanner holds it, no permission): that says nothing about what stands in it
/** small: a file Kural only keeps to save itself a question (usage, limits, models, the updater's note). When it can't be opened it counts as not there: it must not keep Kural from starting. */
function readJson(f, small) {
  let bad = null, v = null; for (const x of [f, f + ".old"]) { try { v = JSON.parse(again(() => fs.readFileSync(x, "utf8"))); if (v && typeof v === "object") break; v = null; keepBad(x, "no object"); } catch (e) { if (e.code === "ENOENT") continue; if (BUSY.test(e.code) && small) return null; if (BUSY.test(e.code)) throw Object.assign(new Error(`${x} can’t be opened (${e.code}).`), { code: e.code }); keepBad(x, e.message); } bad ||= { file: f, lost: true }; }
  if (bad) { bad.lost = !v; readJson.damaged.push(bad); } return v;
}
readJson.damaged = [];
function write(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); const t = `${f}.${process.pid}.new`, h = fs.openSync(t, "w", 0o600);
  try { fs.writeFileSync(h, text); fs.fsyncSync(h); } catch (e) { fs.rmSync(t, { force: true }); throw e; } finally { fs.closeSync(h); }   // writeSync may write a part on a full disk and say nothing
  try { again(() => fs.renameSync(t, f)); } catch (e) { fs.rmSync(t, { force: true }); throw e; }
}
const writeJson = (f, v) => { try { if (fs.existsSync(f)) fs.copyFileSync(f, f + ".old"); } catch { /* no older copy then */ } write(f, JSON.stringify(v)); };
/** f runs once, `ms` after the last call. later.now() runs it at once if it waits.
    When it fails by itself (a full disk) it tries again: that must not end the host. */
function later(f, ms) { let t = null, told = false; const go = () => { t = null; f(); }, soon = () => { t = null; try { f(); told = false; } catch (e) { if (!told) console.error(`later: ${e.message}`); told = true; /* once: the log is on a disk, too */ t ||= setTimeout(soon, 3000); } }, l = () => { if (!t) t = setTimeout(soon, ms); }; l.now = () => { if (t) { clearTimeout(t); go(); } }; return l; }
/** Finder's own notes in a folder: no work of anybody. */
const junk = (p, platform = process.platform) => { const n = p.slice(Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\")) + 1); return n === ".DS_Store" || (platform === "darwin" && n.startsWith("._")); };
/** Which process a number means now: this start of the computer and when it began. A number is given to somebody else after a power cut. "" where nobody can say. */
const born = (pid) => { try { const t = fs.readFileSync(`/proc/${pid}/stat`, "utf8"); return `${fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim()} ${t.slice(t.lastIndexOf(")") + 2).split(" ")[19]}`; } catch { return ""; } };
/** It was ended with SIGKILL and is only kept in the list by a drive that doesn't answer. */
const dying = (pid, read = () => fs.readFileSync(`/proc/${pid}/status`, "utf8")) => { try { return [...read().matchAll(/^(?:SigPnd|ShdPnd):\s*([0-9a-f]+)$/gm)].some((m) => BigInt(`0x${m[1]}`) & 256n); } catch { return false; } };
/** The same where there is no /proc: when this process began, in ms, or 0 when the system doesn't say. (Windows needs half a second for it: only asked about a lock that is there) */
function began(pid, platform = process.platform, run = execFileSync) {
  const o = { encoding: "utf8", timeout: 8000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] };
  try { return (platform === "win32" ? Date.parse(run(path.win32.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), ["-NoProfile", "-NonInteractive", "-Command", `(Get-Process -Id ${+pid}).StartTime.ToUniversalTime().ToString('o')`], o).trim()) : Date.parse(`${run("/bin/ps", ["-o", "lstart=", "-p", String(+pid)], { ...o, env: { LC_ALL: "C", TZ: "UTC" } }).trim()} UTC`)) || 0; } catch { return 0; }
}
/** Only one host per folder. Returns a function that lets go. o: for tests. */
function lock(f, { platform = process.platform, run, kill = process.kill } = {}) {
  const linux = platform === "linux", me = `${process.pid} ${linux ? born(process.pid) : Date.now()}`.trim();
  // Elsewhere the lock holds the moment it was made: who made it had begun shortly before. Whoever got the number after a crash began later.
  const alive = (pid, was) => { if (String(pid) === process.env.KURAL_GONE) return false; /* the frame ended it: it never runs again, also when a dead drive still holds it */ if (linux) return was ? born(pid) === was && !dying(pid) : false; let ours = true; try { kill(pid, 0); } catch (e) { if (e.code !== "EPERM") return false; ours = false; } if (!+was) return false; const t = began(pid, platform, run); return t ? t <= +was + 2000 && t > +was - 6e5 : ours; };      // (EPERM: a program of the system, or a Kural he started as administrator. When nobody can say, it is the first)
  for (let i = 0; i < 2; i++) try { fs.writeFileSync(f, me, { flag: "wx", mode: 0o600 }); return () => { try { if (fs.readFileSync(f, "utf8") === me) again(() => fs.unlinkSync(f)); } catch { /* gone */ } }; }
  catch (e) { if (e.code !== "EEXIST") throw e; const [pid, ...was] = fs.readFileSync(f, "utf8").trim().split(" "); if (+pid && +pid !== process.pid && alive(+pid, was.join(" "))) throw new Error(`Kural already runs on this folder (process ${pid})`); again(() => fs.unlinkSync(f)); }
  throw new Error("The folder is in use");
}
/** Remembers what was asked for until the host has done with this turn of its loop, and no longer: what the disk says is asked once in one go, and anew after every wait.
 *  look: inside of look() it holds for a quarter of a second instead. A look at 900 files waits some thousand times, and asked Git's files and the folders anew after each. */
function breath({ look: long } = {}) {
  const m = new Map(); return (key, make) => { const s = long ? looking.getStore() : null, l = s && !s.over ? s.of(m) : m; let v = l.get(key); if (v === undefined) { v = make(); if (l === m && !m.size) setImmediate(() => m.clear()); l.set(key, v); } return v; };
}
const looking = new (require("async_hooks").AsyncLocalStorage)();
/** Runs f, which only says how things stand and writes nothing of his. What moves meanwhile is seen after a quarter of a second at most, and whoever says that it moved starts another look. */
function look(f) {
  if (looking.getStore()?.over === false) return f(); const maps = new Map(), s = { over: false, at: Date.now(), of: (m) => { if (Date.now() - s.at > 250) { maps.clear(); s.at = Date.now(); } let l = maps.get(m); if (!l) maps.set(m, (l = new Map())); return l; } };
  return looking.run(s, async () => { try { return await f(); } finally { s.over = true; maps.clear(); } });
}
/** For work that a look only starts: it asks for itself. */
const apart = (f) => looking.run(undefined, f);
module.exports = { breath, look, apart, dying, readJson, write, writeJson, later, lock, born, began, again, againSoon, junk };
