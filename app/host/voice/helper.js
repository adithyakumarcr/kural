// The voice helper, the host's side: starts `python -m kural_voice`, talks to it in frames and turns its messages into events
// (moved from 1.x: lib/voice-mode/helper-client.js). It ends with the host: its input closes. Words never go into the log.
const { spawn } = require("child_process"), path = require("path"), { EventEmitter } = require("events");
const { encode, Decoder, pcmOf } = require("./framing"), { make, validate } = require("./protocol"), { killTree } = require("../claude/killtree");
const DIR = path.join(__dirname, "helper"), READY = 120000;     // reading the models from a cold disk can take a while

class Helper extends EventEmitter {
  constructor({ python, env = {}, log = () => {}, readyMs = READY }) { super(); Object.assign(this, { python, extra: env, log, readyMs }); this.proc = null; this.stopping = false; }
  get alive() { return !!this.proc; }
  start(config) {
    const env = { ...process.env, ...this.extra, PYTHONPATH: DIR, PYTHONUNBUFFERED: "1", PYTHONDONTWRITEBYTECODE: "1", OMP_WAIT_POLICY: "passive", HF_HUB_OFFLINE: "1" }; delete env.ELECTRON_RUN_AS_NODE;
    // (-s: not the user's own packages; its own process group, so everything it started ends with it)
    const p = (this.proc = spawn(this.python, ["-s", "-u", "-m", "kural_voice"], { cwd: DIR, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" })); let err = "";
    const dec = new Decoder((h, bin) => this.got(h, bin), (e) => { this.log(`voice helper: ${e.message}`); this.kill(); });
    p.stdout.on("data", (d) => dec.push(d)); p.stderr.on("data", (d) => { err = (err + d).slice(-4000); for (const l of String(d).split("\n")) if (l.trim()) this.log(`voice helper: ${l.trim()}`); }); p.stdin.on("error", () => {});
    return new Promise((ok, no) => {
      let open = true; const done = (f, v) => { if (open) { open = false; clearTimeout(t); f(v); } }, t = setTimeout(() => { done(no, new Error("it took too long to start")); this.kill(); }, this.readyMs); this.once("ready", (m) => done(ok, m));
      const gone = (code) => { if (this.proc !== p) return; this.proc = null; done(no, new Error(`it stopped while starting (${code}) ${err.trim().split("\n").slice(-2).join(" ")}`)); this.emit("exit", { code, expected: this.stopping }); }; p.on("exit", (c, s) => gone(s || c)); p.on("error", (e) => gone(e.code || e.message)); this.send("hello", { config });
    });
  }
  got(h, bin) {
    const bad = validate("fromHelper", h); if (bad) return this.log(`voice helper: dropped: ${bad}`);
    if (h.type === "log") return this.log(`voice helper: ${h.msg}`); if (h.type === "error") { this.log(`voice helper: ${h.code}: ${h.message}`); return this.emit("fault", h); }
    this.emit(h.type, h.type === "audio" ? { ...h, pcm: pcmOf(bin) } : h);
  }
  send(type, fields, sound) { const p = this.proc; if (!p?.stdin.writable) return false; p.stdin.write(encode(make("toHelper", type, fields), sound)); return true; }
  kill() { if (this.proc) killTree(this.proc); }
  /** Asks it to end, then ends it. */
  stop() { const p = this.proc; if (!p) return Promise.resolve(); this.stopping = true; this.send("shutdown"); p.stdin.end(); return new Promise((r) => { const t = setTimeout(() => killTree(p, { grace: 300 }), 1500); p.once("exit", () => { clearTimeout(t); r(); }); }); }
}
module.exports = { Helper };
