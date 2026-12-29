// Kural's host as a process of the app. It starts again when it dies, with a growing wait, and every page gets a new line to it.
// It can also hang: a loop, or a file on a drive that is gone. Then nothing of it answers, not even SIGTERM. So it is asked every few seconds
// (alive.js): after a while the page says so, later it is ended for real and started again. Before it was ready once it may take as long as it needs.
const path = require("path"), watch = require("./alive"), endLeft = require("../host/claude/left");
module.exports = function hostProcess(electron, { app, data, log, onReady, onPages, onWorking, onState, onClose, pace = {} }) {
  const { utilityProcess, MessageChannelMain } = electron, WAIT = [200, 1000, 3000, 10000, 30000];
  let down = false; const says = (ok, t, slow) => { if (ok && !down) return; down = !ok; onState(ok, t, slow); };       // ok only after something was wrong
  let life = null, lost = 0, n = 0;                                                  // life: does it answer. lost: the number of one that was ended and is still in the list of processes
  let child = null, ending = null, tries = 0, timer = 0, since = 0, working = { run: [], ask: [] };       // working: the chats that answer, and those that wait for his answer. unsaved: the disk is full, and what they did last is only in memory
  function start() {
    const flag = process.argv.find((a) => a.startsWith("--extensions-dir="));      // where VS Code has its extensions, for the list of themes and for bringing over 1.x's
    const env = { ...process.env, KURAL_DATA: data, KURAL_GONE: lost ? String(lost) : undefined, ...(flag ? { KURAL_EXT: path.resolve(flag.slice(17)), KURAL_EXTENSIONS_DIR: path.resolve(flag.slice(17)) } : {}) }; for (const k of Object.keys(env)) if (env[k] === undefined || /^(ELECTRON_|VSCODE_)/.test(k)) delete env[k];   // what it starts must not think it runs inside VS Code
    // VS Code's own ripgrep, for the search box's text in files (host/quick/text.js)
    const rg = ["node_modules.asar.unpacked", "node_modules"].map((m) => path.join(electron.app.getAppPath(), m, "@vscode/ripgrep-universal/bin", `${process.platform}-${process.arch}`, process.platform === "win32" ? "rg.exe" : "rg")).find((f) => require("fs").existsSync(f)); if (rg) env.KURAL_RG ||= rg;
    const c = (child = utilityProcess.fork(path.join(app, "host/main.js"), [], { env, serviceName: "Kural host", stdio: "pipe" })); since = Date.now(); let why = "", ready = false, debug = false, hung = false;
    for (const s of [c.stdout, c.stderr]) s?.on("data", (d) => log(`host: ${String(d).trimEnd()}`));
    c.on("message", (m) => { if (m?.pong) { debug = !!m.debug; if (child === c) life?.heard(); } if (m?.bye) ending?.(); if (m?.failed) { why = m.failed; log(`host can't start: ${why}`); } if (m?.ready) { ready = true; if (child === c) life?.heard(); log("host is ready"); says(true); } if (m?.close) onClose?.(); if (m?.working) { working = { run: [], ask: [], ...m.working }; onWorking(false); } });
    const ended = (code) => { if (child !== c) return; child = null; life?.stop(); if (ending) return ending(); working = { run: [], ask: [] }; onWorking(true); if (Date.now() - since > 60000) tries = 0; const wait = WAIT[Math.min(tries++, WAIT.length - 1)]; log(`host ended (${code}) ${why}, again in ${wait} ms`); if (why || tries > 1 || hung) says(false, why ? `Kural can’t start its work: ${why}` : "Kural’s work stopped and starts again."); /* once and straight up again: nothing to tell */ timer = setTimeout(start, wait); };
    c.on("exit", ended);
    life = watch({ ...pace, dead: () => (ready ? pace.dead ?? 60000 : Infinity), ask: () => c.postMessage({ ping: ++n }), held: () => debug || watch.traced(c.pid), on: (what, ms) => {
      if (child !== c || ending) return; const s = Math.round(ms / 1000); if (what === "back") { log("host answers again"); return says(true); }
      if (what === "slow") { log(`host doesn't answer for ${s} s${ready ? "" : ", it is still starting"}`); return says(false, ready ? "Kural’s work doesn’t answer. If it stays like this, Kural starts it again." : "Kural is starting. This takes longer than usual.", true); }
      hung = true; log(`host doesn't answer for ${s} s: ended`); hard(c, () => ended("hung"));
    } });
    onReady();                                                                      // main.js takes ports before it is ready
    if (onPages) { const { port1, port2 } = new MessageChannelMain(); c.postMessage({ port: "browser" }, [port1]); onPages(port2); }      // the AIs' pages (page/index.js)
  }
  /** SIGKILL, which nobody can refuse. A drive that is gone may keep it in the list of processes: it never runs again, so nobody waits for it. */
  function hard(c, gone = () => {}) { lost = c.pid || 0; if (lost) try { process.kill(lost, "SIGKILL"); } catch { /* gone */ } setTimeout(gone, pace.grace ?? 3000); }
  start();
  return {
    /** A new line for the page: the port to give it. */
    port() { if (!child || ending) return null; const { port1, port2 } = new MessageChannelMain(); child.postMessage({ port: "page" }, [port1]); return port2; },
    /** He was asked whether Kural may close, and stays: a new version that waited for that waits no more. */
    stay() { child?.postMessage({ stay: true }); },
    get working() { return working; },
    get pid() { return child?.pid; },
    /** Everything on disk, then gone. As long as it answers it may take its time, up to `max`; one that is stuck is ended for real, with the programs it leaves behind. */
    quit(max = 30000) {
      clearTimeout(timer); const c = child; if (!c) return Promise.resolve(); const silent = life?.quiet || 0; life?.stop();
      return new Promise((done) => {
        const over = () => { w.stop(); clearTimeout(t); done(); }; ending = over;
        const kill = (why) => { if (child !== c) return over(); w.stop(); clearTimeout(t); ending = () => {}; log(`host didn't say bye (${why}): ended`); hard(c); endLeft(data).catch(() => {}).then(done); }, t = setTimeout(kill, max, "too long");
        // (waiting for a slow disk is work, too)
        const w = watch({ ask: () => c.postMessage({ ping: ++n }), held: () => watch.onDisk(c.pid), every: 1000, slow: 1e9, dead: () => (silent >= 10000 ? 2000 : 10000), ...pace.quit, on: (what) => what === "dead" && kill("no answer") }); life = w; c.postMessage({ quit: true });
      });
    },
  };
};
