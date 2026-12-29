// A file that is being written, from the half of the request that is there: its name, how many lines it has, and the last of them. ChatGPT sends a
// request only as a whole: then it is all there at once.
const LAST = 8, WIDE = 200, KEEP = 4400 /* letters of a line: more than WIDE and the longest value hide.js knows, so that no half of one is shown */;
const PIECE = /[^"\\]+|\\u[0-9a-fA-F]{4}|\\[^u]|"/y, plain = (s) => { if (s[0] !== "\\") return s; try { return JSON.parse(`"${s}"`); } catch { return s[1]; } };

class Written {
  constructor(tool) { this.verb = tool === "Write" ? "Writing" : "Changing"; this.file = ""; this.told = 0; this.buf = ""; this.at = -1; this.done = false; this.rows = [""]; this.n = 0; }
  /** The next piece of the request, as JSON. */
  add(part = "") {
    this.buf += part; if (!this.file) { const m = /"(?:file_path|notebook_path)"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(this.buf); if (m) try { this.file = JSON.parse(m[1]); } catch { /* no name then */ } }
    if (this.at < 0) { const m = /"(?:content|new_string)"\s*:\s*"/.exec(this.buf); if (!m) return; this.at = m.index + m[0].length; }
    for (let m; !this.done && ((PIECE.lastIndex = this.at), (m = PIECE.exec(this.buf)));) { this.at = PIECE.lastIndex; if (m[0] === '"') this.done = true; else this.text(plain(m[0])); }
    if (this.file) { this.buf = this.buf.slice(this.at); this.at = 0; }      // what is read is not kept
  }
  text(s) { const l = s.split("\n"); this.rows[this.rows.length - 1] = (this.rows.at(-1) + l[0]).slice(0, KEEP); for (const x of l.slice(1)) this.rows.push(x.slice(0, KEEP)); this.n += l.length - 1; if (this.rows.length > LAST + 1) this.rows = this.rows.slice(-LAST - 1); }
  /** The line after the last line break counts once something stands in it. */
  get lines() { return this.at < 0 ? 0 : this.n + (this.rows.at(-1) ? 1 : 0); }
  /** hide: takes values of secret files out, and says how much of a text that goes on may be shown (hide.js). */
  tail(hide, whole = false) { let t = this.rows.join("\n"); if (hide) t = hide.text(whole || this.done ? t : t.slice(0, hide.until(t))); return t.replace(/\r/g, "").replace(/\n$/, "").split("\n").slice(-LAST).map((x) => x.slice(0, WIDE).trimEnd()).join("\n").replace(/^\n+/, ""); }
  /** A request that is there as a whole. */
  static of(tool, input) { const w = new Written(tool); w.file = String(input?.file_path || ""); w.at = 0; w.text(String((tool === "Write" ? input?.content : input?.new_string) ?? "")); return w; }
}
module.exports = { Written, WRITES: /^(Write|Edit)$/ };
