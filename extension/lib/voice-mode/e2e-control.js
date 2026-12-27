// Voice mode's test-only control channel (no vscode inside). It exists only when Kural is started with
// KURAL_VOICE_E2E=1 and KURAL_VOICE_E2E_DIR=<a folder the test made>; otherwise start() returns null and nothing listens.
// The end-to-end tests (test/voice-mode/e2e/) send JSON lines {id, cmd, ...args} to <dir>/control.sock and get
// {id, ok, result} or {id, ok: false, error}; every voice mode event is also appended to <dir>/events.jsonl, so a test
// can read the whole run afterwards. The socket is private (0600) and in the test's own folder.
const fs = require("fs");
const net = require("net");
const path = require("path");

function e2eDir(env = process.env) {
  if (env.KURAL_VOICE_E2E !== "1" || !env.KURAL_VOICE_E2E_DIR) return null;
  const dir = path.resolve(env.KURAL_VOICE_E2E_DIR);
  try { if (!fs.statSync(dir).isDirectory()) return null; } catch { return null; }
  return dir;
}

class E2EControl {
  // commands: {name: async (args) → result} · log(line)
  constructor(dir, commands, log = () => {}) {
    this.dir = dir; this.commands = commands; this.log = log;
    this.eventsFile = path.join(dir, "events.jsonl");
    this.server = null;
  }

  record(ev) {
    try { fs.appendFileSync(this.eventsFile, `${JSON.stringify({ t: Date.now(), ...ev })}\n`, { mode: 0o600 }); } catch { /* test only */ }
  }

  listen() {
    const sock = path.join(this.dir, "control.sock");
    try { fs.rmSync(sock, { force: true }); } catch { /* none */ }
    this.server = net.createServer((c) => {
      let buf = "";
      c.setEncoding("utf8");
      c.on("data", (d) => {
        buf += d;
        for (let nl; (nl = buf.indexOf("\n")) >= 0;) {
          const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
          let req; try { req = JSON.parse(line); } catch { continue; }
          // (Only the commands given: a name like "constructor" must not reach an object's built-in methods.)
          const fn = typeof req.cmd === "string" && Object.prototype.hasOwnProperty.call(this.commands, req.cmd) ? this.commands[req.cmd] : null;
          Promise.resolve().then(() => { if (typeof fn !== "function") throw new Error(`unknown command ${String(req.cmd)}`); return fn(req); })
            .then((result) => { let line; try { line = JSON.stringify({ id: req.id, ok: true, result: result === undefined ? null : result }); } catch (e) { line = JSON.stringify({ id: req.id, ok: false, error: `the answer isn't JSON: ${e.message}` }); } c.write(`${line}\n`); },
              (e) => c.write(`${JSON.stringify({ id: req.id, ok: false, error: String((e && e.message) || e) })}\n`));
        }
      });
      c.on("error", () => {});
    });
    this.server.listen(sock, () => { try { fs.chmodSync(sock, 0o600); } catch { /* best effort */ } this.log(`voice mode: test control on ${sock}`); });
    this.server.on("error", (e) => this.log(`voice mode: test control: ${e.message}`));
    return this;
  }

  close() { if (this.server) { this.server.close(); this.server = null; } }
}

function start(commands, log, env = process.env) {
  const dir = e2eDir(env);
  return dir ? new E2EControl(dir, commands, log).listen() : null;
}

module.exports = { start, e2eDir, E2EControl };
