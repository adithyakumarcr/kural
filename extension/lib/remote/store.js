// Kural Remote's own folder, ~/.kural/remote (no vscode). Not VS Code settings: a project's settings, an imported
// settings file or the keychain can't switch Remote on or read its keys. Shared by every Kural profile: the bot belongs
// to the computer. Folder 0700, files 0600, every write a temp file + rename (a crash never leaves half a file).
//   config.json   the bot's token and names, the paired account, the unlock secret, the project folder, your choices
//   state.json    the last update number, unlocked-until, wrong codes, the running request
//   serving.json  which Kural window reads the bot (one reader per bot: Telegram allows no more)
//   audit.log     one line per message in and out, and what the filter replaced (the reason, never the text it hid)

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { privateFolder, appendPrivate } = require("../private-file");

const AUDIT_MAX = 1 << 20;        // 1 MB, then audit.log becomes audit.1.log
const STALE_MS = 30000;           // a serving window's heartbeat older than this, and its process gone: free to take

class Corrupt extends Error {
  constructor(file) { super(`Kural Remote: ${path.basename(file)} isn't readable; it was left as it is`); this.file = file; }
}

// Is a process still running? (EPERM: it is, but not ours to signal.)
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

class Store {
  constructor({ home = os.homedir(), now = Date.now, isAlive = alive } = {}) {
    this.dir = path.join(home, ".kural", "remote");
    this.now = now; this.isAlive = isAlive;
    this.config = {}; this.state = {};
  }
  file(name) { return path.join(this.dir, name); }

  read(name) {
    const f = this.file(name);
    let text;
    try { text = fs.readFileSync(f, "utf8"); } catch (e) { if (e.code === "ENOENT") return {}; throw e; }
    try { const v = JSON.parse(text); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch { /* below */ }
    throw new Corrupt(f);
  }
  write(name, value) {
    privateFolder(this.dir);
    const f = this.file(name), tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600, flag: "wx" });
      fs.chmodSync(tmp, 0o600);
      fs.renameSync(tmp, f);
    } catch (e) { try { fs.unlinkSync(tmp); } catch { /* not there */ } throw e; }
  }

  // → { config, state }. A file that isn't JSON throws Store.Corrupt and is never overwritten.
  load() {
    this.config = this.read("config.json");
    this.state = this.read("state.json");
    return { config: this.config, state: this.state };
  }
  saveConfig(patch) { this.config = { ...this.config, ...patch }; this.write("config.json", this.config); return this.config; }
  saveState(patch) { this.state = { ...this.state, ...patch }; this.write("state.json", this.state); return this.state; }

  // What decides who may use Remote, as it is on disk NOW (not what this window remembers): the bot, the paired account,
  // the unlock secret. Remote keeps the one it saved itself and stops when they differ.
  fingerprint() {
    let c;
    try { c = this.read("config.json"); } catch { return "corrupt"; }
    const id = c.paired && c.paired.id;
    return crypto.createHash("sha256").update(JSON.stringify([c.bot && c.bot.id, id || null, c.secret || null, c.token ? crypto.createHash("sha256").update(String(c.token)).digest("hex") : null])).digest("hex");
  }

  // ---------- the audit log ----------
  audit(entry) {
    try {
      privateFolder(this.dir);
      const f = this.file("audit.log");
      try { if (fs.statSync(f).size > AUDIT_MAX) fs.renameSync(f, this.file("audit.1.log")); } catch { /* no log yet */ }
      appendPrivate(f, JSON.stringify({ at: new Date(this.now()).toISOString(), ...entry }) + "\n");
    } catch { /* the log is a record, never a reason to stop */ }
  }
  auditText() {
    const part = (n) => { try { return fs.readFileSync(this.file(n), "utf8"); } catch { return ""; } };
    return part("audit.1.log") + part("audit.log");
  }

  // ---------- which window serves ----------
  // true if this window reads the bot now. Another window's claim is taken only when its heartbeat is old AND its
  // process is gone (a busy window that missed a beat keeps it).
  claim({ pid = process.pid, folder = "" } = {}) {
    let cur = {};
    try { cur = this.read("serving.json"); } catch { cur = {}; }
    const now = this.now();
    if (cur.pid && cur.pid !== pid && (now - (cur.beat || 0) < STALE_MS || this.isAlive(cur.pid))) return false;
    this.write("serving.json", { pid, folder, beat: now });
    // (Two windows at once: the last rename wins; the other sees it isn't its own.)
    try { return this.read("serving.json").pid === pid; } catch { return false; }
  }
  beat(pid = process.pid) {
    let cur;
    try { cur = this.read("serving.json"); } catch { return false; }
    if (cur.pid !== pid) return false;
    this.write("serving.json", { ...cur, beat: this.now() });
    return true;
  }
  serving() { try { return this.read("serving.json"); } catch { return {}; } }
  release(pid = process.pid) {
    try { if (this.read("serving.json").pid === pid) fs.unlinkSync(this.file("serving.json")); } catch { /* not ours, or gone */ }
  }

  // Everything, for Remove (the bot itself lives on at Telegram until it's deleted in BotFather).
  remove() { fs.rmSync(this.dir, { recursive: true, force: true }); this.config = {}; this.state = {}; }
}

module.exports = { Store, Corrupt, alive, STALE_MS, AUDIT_MAX };
