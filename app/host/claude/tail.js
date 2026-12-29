// Live output of running commands. Claude Code writes it to <tmp>/claude-…/<folder>/<session>/tasks/<task>.output while a command
// runs (tmp is ours: CLAUDE_CODE_TMPDIR), but only says after some seconds which file belongs to which command. So a new file
// is taken for a command only when exactly one command is waiting for one.
const fs = require("fs"), path = require("path"), { StringDecoder } = require("string_decoder");
const clean = (t) => t.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").split("\n").map((l) => l.replace(/\r+$/, "").split("\r").pop().slice(0, 2000));

/** A line without an end that wants something typed: nobody can, a command here has no keyboard. */
const ASKS = /(?:pass(?:word|phrase|code)|\bpin\b|user ?name|\blogin\b|press (?:enter|return|any key)|[[(]y(?:es)?\/n(?:o)?\b)[^\n]{0,60}$|\?\s*$/i;

class Tail {
  constructor(tmp, ms = 250) { this.tmp = tmp; this.ms = ms; this.on = new Map(); this.seen = new Set(); this.dir = ""; this.t = null; this.still = 5000; }
  /** id: the tool call. more(lines) is called while output comes, asks(line) when it waits for something to be typed, asks("") when it went on. */
  start(id, more, asks) { this.scan(false); this.on.set(id, { more, asks, file: "", at: 0, rest: "", dec: new StringDecoder("utf8") }); this.t ||= setInterval(() => this.look(), this.ms); }
  is(id, task) { const x = this.on.get(id); if (!x || !this.where()) return; const f = path.join(this.dir, `${task}.output`); for (const [k, y] of this.on) if (k !== id && y.file === f) Object.assign(y, { file: "", at: 0, rest: "" }); if (x.file !== f) Object.assign(x, { file: f, at: 0, rest: "" }); this.seen.add(f); }
  fileOf(id) { return this.on.get(id)?.file || ""; }
  end(id) { if (this.on.has(id)) { this.read(this.on.get(id), true); this.on.delete(id); } if (!this.on.size) { clearInterval(this.t); this.t = null; } }
  where() {
    if (this.dir) return this.dir; const l = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch { return []; } };
    for (const a of l(this.tmp)) if (/^claude/.test(path.basename(a))) for (const b of l(a)) for (const c of l(b)) { const t = path.join(c, "tasks"); if (fs.existsSync(t)) return (this.dir = t); } return "";
  }
  scan(give) {
    if (!this.where()) return; let l = []; try { l = fs.readdirSync(this.dir).filter((f) => f.endsWith(".output")).map((f) => path.join(this.dir, f)); } catch { return; }
    const fresh = l.filter((f) => !this.seen.has(f)), free = [...this.on.values()].filter((x) => !x.file); if (give && fresh.length === 1 && free.length === 1) free[0].file = fresh[0]; if (!give || free.length) for (const f of fresh) this.seen.add(f);
  }
  look() { this.scan(true); for (const x of this.on.values()) { this.read(x); this.waits(x); } }
  waits(x) { const l = clean(x.rest).pop().trim(); if (l !== x.line) { x.line = l; x.since = Date.now(); if (x.said) { x.said = false; x.asks?.(""); } } else if (!x.said && l && Date.now() - x.since > this.still && ASKS.test(l)) { x.said = true; x.asks?.(l.slice(-120)); } }
  read(x, all) {
    if (!x.file) return; let t = ""; try { const h = fs.openSync(x.file, "r"); try { const size = fs.fstatSync(h).size, b = Buffer.alloc(Math.min(size - x.at, 1 << 18)); if (b.length > 0) { const n = fs.readSync(h, b, 0, b.length, x.at); x.at += n; t = x.dec.write(b.subarray(0, n)); } } finally { fs.closeSync(h); } } catch { return; }
    if (!t && !(all && x.rest)) return; const l = (x.rest + t).split("\n"); x.rest = l.pop(); if (all) { if (x.rest) l.push(x.rest); x.rest = ""; } const out = clean(l.join("\n")).slice(-400); if (l.length) x.more(out);
  }
  stop() { clearInterval(this.t); this.t = null; this.on.clear(); }
}
module.exports = { Tail, clean };
