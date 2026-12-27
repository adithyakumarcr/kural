// Ends a child process and everything it started. No vscode here (tests run without it).
//  Mac, Linux: the child leads its own process group (spawned `detached`), so the signal goes to the whole group. SIGTERM
//    first (let it clean up); a program that ignores it (`trap '' TERM`) is ended with SIGKILL after `grace` ms.
//  Windows: there are no groups; `taskkill /T /F` ends the process and its children at once.
const { execFile } = require("child_process");
const going = new Set(), there = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };      // what was told to end and may still be there

function killTree(p, { grace = 2000, win = process.platform === "win32", taskkill = execFile } = {}) {
  if (!p) return;
  const pid = p.pid, x = { until: Date.now() + grace + 1000, up: () => there(-pid) || there(pid) }; for (const y of going) if (Date.now() > y.until) going.delete(y); if (pid) going.add(x);
  if (win) {
    if (pid) { x.up = () => true; try { taskkill("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true }, (e) => { going.delete(x); if (e) try { p.kill(); } catch { /* gone */ } }); return; } catch { going.delete(x); /* fall back */ } }
    try { p.kill(); } catch { /* gone */ }
    return;
  }
  const signal = (sig) => {
    try { if (pid) process.kill(-pid, sig); else p.kill(sig); }
    catch { try { p.kill(sig); } catch { /* gone */ } }   // (not a group leader: just the process)
  };
  signal("SIGTERM");
  // Unconditional: the leader may have gone while something in its group ignored SIGTERM. Nothing left = ESRCH, harmless.
  setTimeout(() => signal("SIGKILL"), grace).unref();
}

/** Resolves when everything that was told to end is gone, the stubborn with SIGKILL: before that Kural must not go, or nobody sends it. */
killTree.over = async () => { while ([...going].some((x) => Date.now() < x.until && x.up())) await new Promise((r) => setTimeout(r, 25)); };

/** The same for something else that ends programs: `done` settles when they are gone. */
killTree.wait = (done, ms = 8000) => { const x = { until: Date.now() + ms, up: () => true }, off = () => going.delete(x); going.add(x); done.then(off, off); return done; };

module.exports = { killTree };
