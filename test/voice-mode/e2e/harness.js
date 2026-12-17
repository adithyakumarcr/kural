// Voice mode's end-to-end harness: starts a real Kural (the installed app, or $KURAL_BIN) on a virtual screen (xvfb-run)
// with THIS repository's extension (--extensionDevelopmentPath), a throwaway profile, home and project, the fake Claude
// (test/voice-mode/fake-claude-voice.js) and Chromium's fake microphone, and drives it through voice mode's test-only
// control socket (extension/lib/voice-mode/e2e-control.js, on only with KURAL_VOICE_E2E=1). Nothing touches your own
// Kural profile. Artifacts (events, Kural's logs, the fake Claude's requests) stay in build/voice-e2e/<run>/<scenario>.
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const REPO = path.join(__dirname, "../../..");
const FAKE_CLAUDE = path.join(__dirname, "../fake-claude-voice.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function kuralBin() {
  for (const p of [process.env.KURAL_BIN, "/usr/share/kural/kural", path.join(REPO, "build/vscode-out/linux-x64/kural")].filter(Boolean)) if (fs.existsSync(p)) return p;
  return null;
}
const have = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;

class Run {
  // name: the scenario · opts: {wav (the fake microphone's file), script (talker replies), settings, jobMs, env}
  constructor(runDir, name, opts = {}) {
    this.name = name; this.opts = opts;
    this.dir = path.join(runDir, name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    for (const d of ["user/User", "ext", "home", "project/src", "control"]) fs.mkdirSync(path.join(this.dir, d), { recursive: true });
    this.control = path.join(this.dir, "control");
    fs.writeFileSync(path.join(this.dir, "project/src/tokenizer.js"), "function parse(src) {\n  return src.split(/\\s+/);\n}\nmodule.exports = { parse };\n");
    fs.writeFileSync(path.join(this.dir, "project/notes-old.txt"), "old notes\n");
    fs.writeFileSync(path.join(this.dir, "script.json"), JSON.stringify(opts.script || []));
    const settings = {
      "kural.claudePath": FAKE_CLAUDE, "kural.updates.autoCheck": false, "kural.notifications": "off",
      "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "security.workspace.trust.enabled": false,
      "kural.tabCompletion.enabled": false, "window.restoreWindows": "none", ...(opts.settings || {}),
    };
    fs.writeFileSync(path.join(this.dir, "user/User/settings.json"), JSON.stringify(settings, null, 2));
    this.proc = null; this.sock = null; this.nextId = 1; this.waiting = new Map(); this.buf = "";
  }

  async launch({ timeoutMs = 90000 } = {}) {
    const bin = kuralBin();
    if (!bin) throw new Error("No Kural app to run (install Kural or set KURAL_BIN).");
    const args = [`--user-data-dir=${path.join(this.dir, "user")}`, `--extensions-dir=${path.join(this.dir, "ext")}`,
      `--extensionDevelopmentPath=${path.join(REPO, "extension")}`, "--disable-workspace-trust", "--skip-release-notes",
      "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--password-store=basic",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required",
      ...(this.opts.wav ? [`--use-file-for-fake-audio-capture=${this.opts.wav}`] : []),
      "--log", "info", path.join(this.dir, "project")];
    const env = {
      PATH: process.env.PATH, HOME: path.join(this.dir, "home"), LANG: "en_US.UTF-8",
      XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR || "", XDG_CONFIG_HOME: path.join(this.dir, "home/.config"),
      KURAL_VOICE_E2E: "1", KURAL_VOICE_E2E_DIR: this.control, FAKE_VOICE_SCRIPT: path.join(this.dir, "script.json"),
      FAKE_VOICE_LOG: path.join(this.dir, "claude-requests.jsonl"), FAKE_VOICE_JOB_MS: String(this.opts.jobMs || 3000),
      // The voice helper's Python and models: the dev environment (scripts/voice-mode/dev-env.sh) unless given.
      KURAL_VOICE_PYTHON: process.env.KURAL_VOICE_PYTHON || path.join(REPO, "build/voice-dev/venv/bin/python"),
      KURAL_VOICE_MODELS: process.env.KURAL_VOICE_MODELS || path.join(REPO, "build/voice-dev/models"),
      ...(this.opts.env || {}),
    };
    const xvfb = have("xvfb-run") ? ["xvfb-run", ["-a", "-s", "-screen 0 1600x1000x24", bin, ...args]] : [bin, args];
    if (!have("xvfb-run") && !process.env.DISPLAY) throw new Error("No virtual display (install xvfb).");
    this.out = fs.openSync(path.join(this.dir, "kural-stdout.log"), "w");
    this.proc = spawn(xvfb[0], xvfb[1], { env, stdio: ["ignore", this.out, this.out], detached: true });
    const sock = path.join(this.control, "control.sock"), t0 = Date.now();
    while (!fs.existsSync(sock)) {
      if (Date.now() - t0 > timeoutMs) throw new Error(`Kural didn't open the test control socket in ${timeoutMs / 1000} s (see ${this.dir}/kural-stdout.log)`);
      if (this.proc.exitCode !== null) throw new Error(`Kural exited (${this.proc.exitCode}); see ${this.dir}/kural-stdout.log`);
      await sleep(250);
    }
    await this.connect(sock);
    return this;
  }

  connect(sock) {
    return new Promise((resolve, reject) => {
      const c = net.createConnection(sock, () => resolve());
      c.setEncoding("utf8");
      c.on("error", reject);
      c.on("data", (d) => {
        this.buf += d;
        for (let nl; (nl = this.buf.indexOf("\n")) >= 0;) {
          const line = this.buf.slice(0, nl); this.buf = this.buf.slice(nl + 1);
          let r; try { r = JSON.parse(line); } catch { continue; }
          const w = this.waiting.get(r.id);
          if (w) { this.waiting.delete(r.id); r.ok ? w.resolve(r.result) : w.reject(new Error(r.error)); }
        }
      });
      this.sock = c;
    });
  }

  cmd(cmd, args = {}, timeoutMs = 30000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.waiting.delete(id); reject(new Error(`${cmd}: no answer in ${timeoutMs / 1000} s`)); }, timeoutMs);
      this.waiting.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      this.sock.write(`${JSON.stringify({ id, cmd, ...args })}\n`);
    });
  }

  // Polls `cmd` until test(result) is true.
  async until(cmd, test, { args = {}, timeoutMs = 20000, every = 200 } = {}) {
    const t0 = Date.now();
    let last;
    while (Date.now() - t0 < timeoutMs) { last = await this.cmd(cmd, args); if (test(last)) return last; await sleep(every); }
    throw new Error(`${cmd} never matched; last: ${JSON.stringify(last).slice(0, 400)}`);
  }

  events() {
    try { return fs.readFileSync(path.join(this.control, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; }
  }

  // Kural's log (kept in memory by lib/log.js), saved into the run's folder; and the lines in it that look like errors.
  async saveLog() {
    try { this.logLines = await this.cmd("kural_log", { n: 5000 }); fs.writeFileSync(path.join(this.dir, "kural.log"), this.logLines.join("\n") + "\n"); } catch { this.logLines = this.logLines || []; }
    return this.logLines;
  }

  async errorLines() {
    const lines = await this.saveLog();
    return lines.filter((l) => /\b(error|failed|exception|TypeError|ReferenceError)\b/i.test(l) && !/no error/i.test(l));
  }

  // Processes still running from this run's folder (after stop: there should be none).
  leftovers() {
    const r = spawnSync("sh", ["-c", `pgrep -af -- '${this.dir.replace(/'/g, "")}' || true`], { encoding: "utf8" });
    return r.stdout.split("\n").filter((l) => l.trim() && !/pgrep/.test(l));
  }

  async stop() {
    if (this.sock && !this.sock.destroyed) await this.saveLog().catch(() => {});
    try { if (this.sock) this.sock.end(); } catch { /* gone */ }
    if (this.proc && this.proc.exitCode === null) {
      try { process.kill(-this.proc.pid, "SIGTERM"); } catch { /* gone */ }
      for (let i = 0; i < 40 && this.proc.exitCode === null; i++) await sleep(100);
      try { process.kill(-this.proc.pid, "SIGKILL"); } catch { /* gone */ }
    }
    spawnSync("sh", ["-c", `pkill -9 -f -- '${this.dir.replace(/'/g, "")}' || true`]);
    if (this.out) fs.closeSync(this.out);
  }
}

module.exports = { Run, kuralBin, have, REPO, sleep };
