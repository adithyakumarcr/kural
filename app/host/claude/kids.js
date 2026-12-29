// The programs Kural starts for itself: a check, a sign-in, an installer, a question in the background. None of them may outlive it. spawn() is Node's,
// and remembers them, on the disk too: host.js ends what still runs when Kural closes, and the next start what a crash left (left.js).
// A chat's program has its own way (index.js). What is meant to go on (an app, a terminal, Ollama, the updater's script) is started without this.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), cp = require("child_process"), files = require("../core/files"), { killTree } = require("./killtree"), { all, ofCmds, end: endAll } = require("./family");
const WIN = process.platform === "win32", live = new Map(), at = (data) => path.join(data, "kids.json"); let file = "", old = [], last = [], closed = false;      // live: id -> {id, pid, t: when, browser, p}. last: what ran when Kural began to close
const read = (data) => (files.readJson(at(data), true) || []).filter?.((x) => x?.id && !live.has(x.id)) || [];
// (no fsync: after a power cut none of them runs)
function note() { if (file) try { fs.writeFileSync(`${file}.new`, JSON.stringify([...old, ...[...live.values()].map(({ p, ...x }) => x)]), { mode: 0o600 }); files.again(() => fs.renameSync(`${file}.new`, file)); } catch { /* a full disk: they still end when Kural closes */ } }
/** o: as in Node, and browser: it may open his browser, which stays when it is ended. Always the leader of its own group. */
function spawn(bin, args, { browser = false, ...o } = {}) {
  if (closed) return cp.spawn(path.join(os.tmpdir(), "kural-closes", "none"), [], { stdio: o.stdio });      // Kural is closing: like a program that isn't there, which everybody here knows
  // Written down before it begins, by its id: a crash in this very moment leaves no program that nobody knows. Its number comes a moment later
  const id = `kid-${crypto.randomUUID()}`, x = { id, pid: 0, t: Date.now(), browser, p: null }, over = () => { if (live.delete(id)) note(); }; live.set(id, x); note();
  let p; try { p = cp.spawn(bin, args, { windowsHide: true, ...o, detached: !WIN, env: { ...(o.env || process.env), KURAL_CMD: id } }); } catch (e) { over(); throw e; }
  p.browser = browser; if (p.pid) { Object.assign(x, { pid: p.pid, t: Date.now(), p }); note(); p.once("exit", over); } else over(); return p;
}
/** Nobody waits for its output any more: a program that his shell started holds it open for hours. */
const deaf = (p) => { p.stdout?.destroy(); p.stderr?.destroy(); };
/** Ends this one with everything it started: also what has a session of its own, which killTree can't reach. */
function end(p) { const l = [...live.values()].filter((x) => x.p === p), done = wait(l); if (!l.length && !p.browser) killTree(p); deaf(p); return done; }
/** Runs it to its end: {code, out, err}. signal: ends it. */
const run = (bin, args, { ms = 20000, signal, start = spawn, ...o } = {}) => new Promise((done) => {
  const p = start(bin, args, { stdio: ["ignore", "pipe", "pipe"], ...o }), stop = () => end(p), t = setTimeout(() => { killTree(p); deaf(p); }, ms); let out = "", err = ""; const over = (code, more = "") => { clearTimeout(t); signal?.removeEventListener("abort", stop); done({ code: code ?? 1, out, err: err || more }); };
  signal?.addEventListener("abort", stop); if (signal?.aborted) stop(); p.stdout.setEncoding("utf8").on("data", (d) => (out = (out + d).slice(-(1 << 20)))); p.stderr.setEncoding("utf8").on("data", (d) => (err = (err + d).slice(-65536))); p.on("error", (e) => over(1, e.message)); p.on("close", (c) => over(c));
});
/** His browser, and what came from it: the address is in its words. (A Mac and Windows don't start it as a child.) */
function page(l) { const s = new Set(l.filter((p) => { try { return /\0https?:\/\//.test(fs.readFileSync(`/proc/${p.pid}/cmdline`, "utf8")); } catch { return false; } }).map((p) => p.pid)); for (let n = -1; n !== s.size;) { n = s.size; for (const p of l) if (s.has(p.up)) s.add(p.pid); } return s; }
/** Is this number still the program that Kural started? After a crash its beginning says it. */
const runs = (x) => (x.p ? x.p.exitCode === null && x.p.signalCode === null : Math.abs(files.began(x.pid) - x.t) < 3000);
/** They end with all they started, the stubborn after a second (his shell is one of them). Its id is in the environment of all that came from it, also of what has a session of its own
 *  (agy behind `script`); its number counts, too, if it began when Kural started it. */
async function finish(l) {
  if (WIN) { for (const x of l) if (x.pid && runs(x)) killTree(x.p || { pid: x.pid, kill() {} }); return killTree.over(); }
  await Promise.all([false, true].map(async (b) => {
    const mine = l.filter((x) => !!x.browser === b); if (!mine.length) return; const now = new Map((await all()).map((p) => [p.pid, p.at])), pids = mine.filter((x) => x.pid && now.has(x.pid) && runs(x)).map((x) => [x.pid, now.get(x.pid)]);
    const found = await ofCmds(mine.map(({ id }) => ({ id })), { pids }), stays = b ? page(found) : new Set(); await endAll(found.filter((p) => !stays.has(p.pid)), 1000);
  }));
}
const wait = (l) => killTree.wait(finish(l).catch(() => {}));
module.exports = {
  spawn, run, end,
  /** A host begins on this folder. */
  open(data) { file = at(data); closed = false; last = []; old = read(data); },
  /** Kural closes: from now on nothing is started. What the areas then end themselves is still looked for: it may leave something. */
  shut() { closed = true; last = [...live.values()]; }, close: () => wait([...new Set([...last, ...live.values()])]),
  /** What a crash left. */
  left: (data) => wait(read(data)).then(() => { if (file === at(data)) { old = []; note(); } }),
};
