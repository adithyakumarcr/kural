// Keeps the computer from falling asleep while a chat works, or while Kural Remote is on and you asked for it (no vscode
// inside). On a Mac: macOS's own `caffeinate` program, which holds a "don't idle-sleep" request for as long as it runs.
// -i: no idle sleep (the screen may still turn off, the lid still sleeps the Mac). -w <pid>: caffeinate ends by itself
// when Kural's process does, so a crash can't leave the Mac awake forever. On Linux: systemd's `systemd-inhibit`, which
// holds an idle and sleep lock for as long as the program it starts runs: `tail --pid=<Kural's pid> -f /dev/null`, which
// ends with Kural (the same guarantee). Without them (or on Windows): nothing, said once in the log.
const { spawn } = require("child_process");
const fs = require("fs");

const LINUX = { inhibit: "/usr/bin/systemd-inhibit", tail: "/usr/bin/tail" };

class StayAwake {
  constructor({ platform = process.platform, run = spawn, pid = process.pid, bin = "/usr/bin/caffeinate", linux = LINUX, exists = fs.existsSync, log = () => {} } = {}) {
    Object.assign(this, { platform, run, pid, bin, linux, exists, log });
    this.proc = null; this.said = false;
  }

  // on: something is working right now. Called often (each time the chat's tabs change): it only acts on a change.
  set(on) {
    if (on) this.start(); else this.stop();
  }

  // [program, args] for this system, or null.
  command() {
    if (this.platform === "darwin") return [this.bin, ["-i", "-w", String(this.pid)]];
    if (this.platform === "linux") {
      if (!this.exists(this.linux.inhibit) || !this.exists(this.linux.tail)) {
        if (!this.said) { this.said = true; this.log("stay awake: systemd-inhibit isn't here; the computer may sleep while Kural works"); }
        return null;
      }
      return [this.linux.inhibit, ["--what=idle:sleep", "--who=Kural", "--why=Kural is working", "--mode=block", this.linux.tail, `--pid=${this.pid}`, "-f", "/dev/null"]];
    }
    return null;
  }

  start() {
    if (this.proc) return;
    const cmd = this.command();
    if (!cmd) return;
    let p;
    try { p = this.run(cmd[0], cmd[1], { stdio: "ignore" }); } catch (e) { this.log(`stay awake: ${e.message}`); return; }
    this.proc = p;
    // Ended on its own (killed by hand, Kural's pid gone): the next set(true) starts a new one.
    p.on("exit", () => { if (this.proc === p) this.proc = null; });
    p.on("error", (e) => { this.log(`stay awake: ${e.message}`); if (this.proc === p) this.proc = null; });
    this.log("stay awake: on");
  }

  stop() {
    if (!this.proc) return;
    const p = this.proc;
    this.proc = null;
    try { p.kill(); } catch { /* already gone */ }
    this.log("stay awake: off");
  }

  dispose() { this.stop(); }
}

module.exports = { StayAwake };
