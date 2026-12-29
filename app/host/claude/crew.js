// Which agent begins next, over all chats together (agents.js). There is no number that says how many work at once: they begin one shortly after the other, so that
// the window stays fluid while a hundred programs start, and only when the computer's memory is really about to run out does the next one wait. It says so then.
const os = require("os"), fs = require("fs"), { execFile } = require("child_process"), { aiOf } = require("../ai/table"), MB = 2 ** 20;
/** How long between two starts, how long a program needs until its memory shows, and how much one takes (measured with real programs, generously). */
const PACE = 100, SHOWS = 8000, SLOW = 20000, NEEDS = { claude: 350, codex: 150 };
/** What stays free for everything else on this computer, in MB. */
const KEEP = Math.min(1536, Math.max(512, (os.totalmem() / MB) * 0.04));

/** Free memory in MB. A Mac counts what it could free at once as used, so it is asked for its own answer (0 to 100). */
function free() {
  if (process.env.KURAL_TEST_FREE) try { return Promise.resolve(+fs.readFileSync(process.env.KURAL_TEST_FREE, "utf8")); } catch { /* the real one */ }      // a file with a number: a test copy with too little memory
  if (process.platform !== "darwin") return Promise.resolve(os.freemem() / MB);
  return new Promise((r) => execFile("/usr/sbin/sysctl", ["-n", "kern.memorystatus_level"], { timeout: 3000 }, (e, out) => { const n = parseInt(out, 10); r(!e && n >= 0 && n <= 100 ? (os.totalmem() / MB) * (n / 100) : Infinity); }));
}

/** teams(): those of the leading chats that work now. working(): how many agents work. opt (tests): {pace, starts, free, keep}. */
module.exports = function makeCrew({ teams, working, opt = {}, log = () => {} }) {
  const starts = opt.starts || Math.max(2, Math.min(12, Math.floor((os.availableParallelism?.() || os.cpus().length) / 2))), pace = opt.pace ?? PACE, keep = opt.keep ?? KEEP, begun = new Map(); let last = 0, timer = null, at = false, more = false, off = false;
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(next, ms); timer.unref?.(); };
  /** The team whose next one begins: the one with the fewest at work, so that a second chat doesn't wait behind a hundred of the first. */
  const pick = () => teams().map((t) => ({ t, r: t.next(), n: t.works() })).filter((x) => x.r).sort((a, b) => a.n - b.n)[0];
  async function next() {
    if (off) return; more = true; if (at) return; at = true;
    try {
      while (more && !off) {
        more = false; const now = Date.now(); for (const [id, b] of begun) if (now - b.at > (b.up ? SHOWS : SLOW)) begun.delete(id);
        if (!pick()) { for (const t of teams()) t.low(false); continue; }
        if ([...begun.values()].filter((b) => !b.up).length >= starts) { later(1000); continue; }       // (up() comes sooner)
        const gap = last + pace - now; if (gap > 0) { later(gap); continue; }
        const room = await (opt.free || free)(), x = pick(); if (off || !x) { more = !off; continue; } const need = NEEDS[aiOf(x.r.model)] || NEEDS.claude, soon = [...begun.values()].reduce((a, b) => a + b.need, 0);
        if (working() > 0 && room - soon - need < keep) { for (const t of teams()) t.low(true); later(1000); continue; }
        for (const t of teams()) t.low(false); last = Date.now(); begun.set(x.r.chat, { at: last, need, up: false }); more = true; try { x.t.go(x.r); } catch (e) { log(`agent ${x.r.chat}: ${e.stack}`); x.t.failed(x.r, e.message); }
      }
    } finally { at = false; }
  }
  return {
    next: () => void next().catch((e) => log(`agents: ${e.stack}`)),
    /** Its program is there: the next one may start. */
    up(id) { const b = begun.get(id); if (b && !b.up) { b.up = true; this.next(); } },
    /** It is over: what it held is free again. */
    over(id) { begun.delete(id); this.next(); },
    close() { off = true; clearTimeout(timer); },
  };
};
module.exports.free = free;
