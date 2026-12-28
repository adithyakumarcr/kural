// The part of an answer that can be spoken, sentence by sentence, while it is being written. Headings (a line in bold is one too), tables, code, long lists and
// rows of links stay on the screen; `left` says that something did. Every sentence comes as {text: as written, spoken, pause: seconds
// of silence behind it, few: a clause, no whole sentence}.
const { Chunker } = require("./chunker"), { normalize } = require("./normalize");
// What people leave between sentences when they explain something. The voice itself makes 0.1 to 0.4 s, at random (test/measure.py pauses).
const PAUSE = { ".": 0.38, "!": 0.38, "…": 0.45, "?": 0.45, ":": 0.3, ",": 0.14, ";": 0.22, soft: 0.06 }, PARAGRAPH = 0.6;
const LIST = /^\s*(?:[-*+•]|\d{1,3}[.)])\s+/, count = (t) => (t.match(/\S+/g) || []).length, bare = (t) => t.replace(/[*_~]+$/, "").replace(/[)"'\]”’]+$/, "");
const FEW = 3, SHORT = 16;      // a list of at most 3 short points is spoken
const BOLD = /^\s*(\*\*|__)(?!\s)(.+?)\1\s*:?\s*$/, HEAD = 8, LABEL = 3;
/** "**What changed**" alone on its line: a heading. A whole sentence in bold is none. */
const heading = (l) => { const m = BOLD.exec(l); return !!m && !m[2].includes(m[1]) && count(m[2]) <= HEAD && !/[.!?…]$/.test(m[2]); };
/** "Steps:", "Example": a line that only names what stands under it. */
const label = (l) => count(l) <= LABEL && !/[.!?…]\W*$/.test(l);

class Prose {
  /** brief: of an answer that starts with "In short:" only that paragraph is spoken. quick: somebody waits for its first sound (chunker.js). */
  constructor({ brief = false, quick = false } = {}) { this.brief = brief; this.short = this.quiet = false; this.buf = ""; this.chunks = new Chunker({ quick }); this.fence = ""; this.list = null; this.left = false; this.para = false; this.line = ""; this.held = null; }
  /** More text of the answer -> the sentences that are complete now. */
  push(text) { this.buf += String(text || ""); return this.read(false); }
  /** The answer ends here. */
  end() { const out = this.read(true); this.points(out); this.take(out, this.chunks.end()); this.free(out); this.stop(); return out; }

  read(final) {
    const out = [];
    for (;;) {
      if (this.quiet) { if (this.buf.trim()) this.left = true; this.buf = ""; break; }
      if (this.brief && !this.any && !this.left && !this.para) { const m = /^\s*\*\*In short:?\*\*:?[ \t]*(?=\S)/.exec(this.buf); if (m) { this.buf = this.buf.slice(m[0].length); this.short = this.para = true; this.line = ""; } }
      if (this.para) {        // inside a paragraph: every letter counts at once, a sentence need not wait for the end of the line
        const i = this.buf.indexOf("\n"), part = i < 0 ? this.buf : this.buf.slice(0, i); this.buf = this.buf.slice(part.length); this.line += part; this.take(out, this.chunks.push(part)); if (i < 0) break; this.buf = this.buf.slice(1); this.para = false;
        if (label(this.line)) { this.free(out); const l = []; this.take(l, this.chunks.end()); this.held = l; } else this.take(out, this.chunks.end()); this.line = ""; continue;
      }
      const i = this.buf.indexOf("\n"), line = i < 0 ? this.buf : this.buf.slice(0, i), whole = i >= 0 || final; if (!whole && !this.isText(line)) break; if (!line && i < 0) break;
      if (this.fence) { if (!whole) break; if (line.trim().startsWith(this.fence)) this.fence = ""; this.next(i, line); continue; }
      const fence = /^\s*(```+|~~~+)/.exec(line);
      if (fence || /^\s*\|/.test(line) || /^\s*!\[/.test(line)) { this.points(out); this.screen(); if (fence) this.fence = fence[1]; this.next(i, line); continue; }
      if (!line.trim()) { this.stop(); if (this.short) this.quiet = true; this.next(i, line); continue; }
      if (/^\s{0,3}#{1,6}\s/.test(line) || /^\s*([-*_])\s*(\1\s*){2,}$/.test(line) || /^\s*>\s*\[!\w+\]/.test(line)) { this.points(out); this.stop(); this.next(i, line); continue; }
      if (whole && heading(line)) { const alone = i < 0 && !this.any && !this.left; if (!alone) { this.points(out); this.free(out); this.stop(); this.next(i, line); continue; } }      // (the whole answer: then it is what he hears)
      if (LIST.test(line)) { (this.list ||= []).push(line.replace(LIST, "").replace(/^\[[ xX]\]\s*/, "")); this.next(i, line); continue; }
      if (this.list && /^\s{2,}\S/.test(line)) { this.list[this.list.length - 1] += ` ${line.trim()}`; this.next(i, line); continue; }
      this.points(out); this.buf = this.buf.replace(/^\s*(?:>\s?)*/, ""); this.para = true;
    }
    return out;
  }
  next(i, line) { this.buf = i < 0 ? "" : this.buf.slice(line.length + 1); }
  /** A line that has not ended yet: is it certain that it is plain text? */
  isText(l) { const t = l.trimStart(); if (this.fence || /^\s{2,}/.test(l) && this.list) return false; return t.length >= 4 && !(/^(?:\*\*|__)/.test(t) && count(t) <= HEAD + 1 && !/^(\*\*|__).+?\1:?\s+\S/.test(t)) && !/^(?:[-*+•]\s|\d{1,3}[.)]|\d{1,3}$|```|~~~|\||#{1,6}\s|!\[|([-*_])\s*\1\s*\1)/.test(t) && !/^>\s*(\[|$)/.test(t); }
  /** The list is complete: spoken when it is short, else it stays on the screen. */
  points(out) {
    const l = this.list; if (!l) return; this.list = null; if (l.length > FEW || l.some((x) => count(x) > SHORT)) { this.screen(); return; }
    l.forEach((x, n) => { const spoken = normalize(x, {}); if (spoken) this.say(out, { text: x, spoken: /[.!?…:]$/.test(spoken) ? spoken : `${spoken}${n < l.length - 1 ? "," : "."}`, pause: n < l.length - 1 ? 0.3 : PAUSE["."] }); });
  }
  take(out, chunks) { for (const { text, spoken, soft } of chunks) { const c = bare(text).slice(-1), few = !/[.!?…]/.test(c); if (/the link on your screen\W*$/.test(spoken) && count(spoken) < 8) { this.left = true; continue; } this.say(out, { text, spoken: this.last?.few ? spoken : spoken[0].toUpperCase() + spoken.slice(1), pause: soft ? PAUSE.soft : PAUSE[c] ?? 0.3, ...(few ? { few } : {}) }); } }
  /** The pause may still grow: where a paragraph ends is known only when the next line comes. Whoever speaks it looks at that moment. */
  say(out, s) { this.free(out); out.push(s); this.last = s; this.any = true; }
  /** A label waits for what is under it: spoken before it, or left out with it. */
  free(out) { const l = this.held; this.held = null; if (l) out.push(...l); }
  screen() { this.held = null; this.stop(); this.left = true; }
  stop() { if (this.last) { this.last.pause = Math.max(this.last.pause, PARAGRAPH); this.last = null; } }
}
module.exports = { Prose, PAUSE, PARAGRAPH };
