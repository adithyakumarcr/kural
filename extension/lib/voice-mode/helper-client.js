// The voice helper, Kural's side (no vscode inside): starts `python -m kural_voice` (helper/), talks to it in frames on
// stdio (framing.js, protocol.js toHelper/fromHelper) and turns its messages into events (interfaces.js `helper`). It
// never restarts the helper by itself: the conductor decides (with back-off) when `exit` comes unexpectedly.
const { spawn } = require("child_process");
const path = require("path");
const { EventEmitter } = require("events");
const { encode, Decoder, pcmOf } = require("./framing");
const { make, validate } = require("./protocol");
const { killTree } = require("../ai/killtree");

const HELPER_DIR = path.join(__dirname, "helper");
const READY_MS = 120000;   // loading the models the first time (a cold disk) can take a while

class HelperClient extends EventEmitter {
  // python: the interpreter (lib/voice-mode/env.js) · env: extra environment (model folders) · log(line)
  constructor({ python, env = {}, log = () => {}, readyMs = READY_MS, spawnFn = spawn } = {}) {
    super();
    Object.assign(this, { python, extraEnv: env, log, readyMs, spawnFn });
    this.proc = null; this.stopping = false; this.pings = new Map(); this.nextPing = 1;
  }

  alive() { return !!this.proc; }

  start(config) {
    if (this.proc) return Promise.reject(new Error("The voice helper is already running."));
    this.stopping = false;
    const env = { ...process.env, ...this.extraEnv, PYTHONPATH: HELPER_DIR, PYTHONUNBUFFERED: "1", PYTHONDONTWRITEBYTECODE: "1" };
    delete env.ELECTRON_RUN_AS_NODE;
    // (-s: not the user's own site-packages; the helper's packages are in its own environment)
    const p = this.spawnFn(this.python, ["-s", "-u", "-m", "kural_voice"], { cwd: HELPER_DIR, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.proc = p;
    let err = "";
    const dec = new Decoder((h, bin) => this.onFrame(h, bin), (e) => { this.log(`voice helper: ${e.message}`); this.emit("error", { code: "bad_frame", message: e.message, fatal: true }); this.kill(); });
    p.stdout.on("data", (d) => dec.push(d));
    p.stderr.on("data", (d) => {
      const s = d.toString("utf8");
      err = (err + s).slice(-4000);
      for (const l of s.split("\n")) if (l.trim()) this.log(`voice helper: ${l.trim()}`);
    });
    p.stdin.on("error", () => {});   // (it ended: "exit" says so)
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error("The voice helper took too long to start.")); this.kill(); } }, this.readyMs);
      this.once("_ready", (m) => { if (settled) return; settled = true; clearTimeout(timer); resolve(m); });
      const gone = (code, signal) => {
        if (this.proc !== p) return;
        this.proc = null;
        for (const r of this.pings.values()) r(false);
        this.pings.clear();
        const expected = this.stopping;
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error(`The voice helper stopped while starting (${signal || code}). ${err.trim().split("\n").slice(-3).join(" ")}`.trim())); }
        this.emit("exit", { code, signal, expected });
      };
      p.on("exit", gone);
      p.on("error", (e) => { this.log(`voice helper: ${e.message}`); gone(null, e.code || e.message); });
      this.send("hello", { config });
    });
  }

  onFrame(h, bin) {
    const why = validate("fromHelper", h);
    if (why) { this.log(`voice helper: dropped a message: ${why}`); return; }
    switch (h.type) {
      case "ready": this.emit("_ready", { models: h.models }); this.emit("ready", { models: h.models }); break;
      case "vad": this.emit("vad", { utt: h.utt, speaking: h.speaking, atMs: h.atMs, prob: h.prob }); break;
      case "transcript_partial": this.emit("partial", { utt: h.utt, text: h.text, ms: h.ms }); break;
      case "turn_end": this.emit("turn_end", { utt: h.utt, text: h.text, prob: h.prob, silenceMs: h.silenceMs, sttMs: h.sttMs, reason: h.reason }); break;
      case "utterance_dropped": this.emit("utterance_dropped", { utt: h.utt, why: h.why }); break;
      case "audio": this.emit("audio", { turnId: h.turnId, chunkId: h.chunkId, sampleRate: h.sampleRate, text: h.text, ms: h.ms, wordTimings: h.wordTimings, pcm: pcmOf(bin) }); break;
      case "speak_error": this.emit("speak_error", { turnId: h.turnId, chunkId: h.chunkId, message: h.message }); break;
      case "pong": { const r = this.pings.get(h.id); if (r) { this.pings.delete(h.id); r(true); } break; }
      case "log": this.log(`voice helper [${h.level}]: ${h.msg}`); this.emit("log", { level: h.level, msg: h.msg }); break;
      case "error": this.log(`voice helper error ${h.code}: ${h.message}`); this.emit("error", { code: h.code, message: h.message, fatal: !!h.fatal }); break;
    }
  }

  send(type, fields = {}, binary = null) {
    const p = this.proc;
    if (!p || !p.stdin.writable) return false;
    p.stdin.write(encode(make("toHelper", type, fields), binary));
    return true;
  }

  audio(seq, pcm) { return this.send("audio", { seq }, pcm); }
  setSpeaking(speaking) { return this.send("mode", { speaking: !!speaking }); }
  reset() { return this.send("reset"); }
  endUtterance() { return this.send("end_utterance"); }
  configure(config) { return this.send("config", { config }); }
  speak({ turnId, chunkId, text, first, speed }) {
    return this.send("speak", { turnId, chunkId, text: String(text), ...(first ? { first: true } : {}), ...(speed ? { speed } : {}) });
  }
  cancel(turnId) { return this.send("cancel", { turnId }); }

  // Is it answering? → Promise<bool> (false after `ms`).
  ping(ms = 2000) {
    const id = this.nextPing++;
    return new Promise((resolve) => {
      if (!this.send("ping", { id })) return resolve(false);
      const t = setTimeout(() => { this.pings.delete(id); resolve(false); }, ms);
      this.pings.set(id, (ok) => { clearTimeout(t); resolve(ok); });
    });
  }

  kill() { const p = this.proc; if (p) killTree(p); }

  // Asks it to end (shutdown), then kills it after 2 s.
  stop() {
    const p = this.proc;
    if (!p) return Promise.resolve();
    this.stopping = true;
    this.send("shutdown");
    try { p.stdin.end(); } catch { /* gone */ }
    return new Promise((resolve) => {
      const t = setTimeout(() => { killTree(p); }, 2000);
      p.once("exit", () => { clearTimeout(t); resolve(); });
    });
  }
}

module.exports = { HelperClient, HELPER_DIR };
