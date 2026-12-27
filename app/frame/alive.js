// Does a process still answer? It is asked again and again, and only time counts in which it could have answered: not the sleep of the computer, not a
// frame that was held up itself, not a debugger that holds it. When the computer has far too much to do, everybody gets three times as long.
const os = require("os"), fs = require("fs");
const crowded = () => os.loadavg()[0] > os.availableParallelism() * 1.5;      // (0 on Windows: there the own timer tells, below)
/** ask(): sends the question. held(): it can't answer now, and that is right. on(what, ms): "slow", "back", "dead" (once each). The answer: heard(). */
module.exports = function watch({ ask, on, held = () => false, every = 5000, slow = 15000, dead = () => 60000, busy = crowded, now = Date.now }) {
  let last = now(), quiet = 0, said = false, over = false, asked = false;
  const say = () => { try { ask(); } catch { /* it has just ended */ } }, tick = () => {
    const t = now(), gap = t - last; last = t; if (over) return; if (gap > every * 2 || gap < 0 || held()) { quiet = 0; asked = true; return say(); }      // slept, or the clock was set
    if (asked) quiet += every; asked = true; const n = busy() || gap > every * 1.2 ? 3 : 1;
    if (quiet >= dead() * n) { over = true; clearInterval(timer); return on("dead", quiet); } if (quiet >= slow * n && !said) { said = true; on("slow", quiet); } say();
  }, timer = setInterval(tick, every); timer.unref?.(); say(); asked = true;
  return { tick, heard() { quiet = 0; asked = false; if (said && !over) { said = false; on("back", 0); } }, get quiet() { return quiet; }, stop() { over = true; clearInterval(timer); } };
};
/** Linux: somebody traces this process (a debugger), or it waits for a disk. Elsewhere nobody can say: false. */
module.exports.crowded = crowded;
module.exports.traced = (pid) => { try { return +/^TracerPid:\s*(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] > 0; } catch { return false; } };
module.exports.onDisk = (pid) => { try { const s = fs.readFileSync(`/proc/${pid}/stat`, "utf8"); return s[s.lastIndexOf(")") + 2] === "D"; } catch { return false; } };
