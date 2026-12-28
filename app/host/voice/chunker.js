// The answer as it is written → pieces the voice can say one at a time (moved from 1.x; prose.js feeds it only what is spoken).
// The voice makes a whole piece at once, so a piece should be complete (a sentence) but not
// long (the first audio waits for the first piece). push(text) → [{text, spoken}] for every piece completed so far;
// end() → the rest; reset() for a new reply. `text` is the piece as written, `spoken` what the voice says (normalize.js);
// pieces that come out as nothing to say (a list marker, a second code block) are left out.
//
// Where a piece ends:
//   - at . ? ! (or …) followed by a space or a new line; at a new line; around a fenced code block (the block is one
//     piece of its own, held back until it closes);
//   - at , ; : or a dash once the piece has `clauseWords` (30) words;
//   - the FIRST piece of a reply already at its first comma, colon, semicolon or dash once it has `firstMinWords` (5)
//     words, so the first audio comes sooner; `quick` (a conversation): 3 words are enough, and "Yes," and "No," stand by themselves, their sound is there already,
//     and a long sentence is cut where one takes a breath (before "because", "when", ...: `soft`), said as if a comma stood there;
//   - anywhere between words past `maxWords` (45), so one endless sentence can't hold the voice back.
// Never inside a number (3.14, 1,000), a version (v1.2.3), a path, a URL (none of those has a space after its dots or
// commas), `inline code` (held until the closing backtick), after an abbreviation (e.g. i.e. Mr. Dr. vs. etc. before a
// small letter), or after a numbered list's "1." at the start of a line. A mark at the very end of what has arrived
// waits for the next character (it may be "3." of "3.14").
const { normalize } = require("./normalize");

const NEVER_END = new Set(["e.g", "i.e", "mr", "mrs", "ms", "dr", "vs", "approx", "cf", "al", "prof", "fig", "jr", "sr", "inc", "ltd", "eg", "ie", "st"]);
// Where people take a breath in a long sentence, and how many words stand before it at least
const BREAKS = new Set(["when", "because", "while", "if", "so", "but", "and", "which", "after", "before", "until", "every", "unless", "without"]), BREATH = 4;
const CLOSERS = /[)"'\]*_”’]/;
const words = (s) => (s.match(/\S+/g) || []).length;

class Chunker {
  constructor({ quick = false, firstMinWords = quick ? 3 : 5, clauseWords = 30, maxWords = 45 } = {}) {
    this.opts = { quick, firstMinWords, clauseWords, maxWords };
    this.reset();
  }

  reset() { this.buf = ""; this.made = 0; this.state = { codeSaid: false }; }

  push(text) { this.buf += String(text || ""); return this.drain(false); }

  end() { const out = this.drain(true); this.buf = ""; return out; }

  drain(final) {
    const out = [];
    for (;;) {
      const cut = this.cut(final);
      if (cut === null) break;
      const raw = this.buf.slice(0, cut.at);
      this.buf = this.buf.slice(cut.at).replace(/^\s+/, "");
      const text = raw.trim();
      if (!text) continue;
      const spoken = normalize(text, this.state);
      if (!spoken) continue;
      out.push(cut.soft ? { text, spoken: `${spoken},`, soft: true } : { text, spoken });
      this.made++;
    }
    if (final && this.buf.trim()) {
      const text = this.buf.trim();
      this.buf = "";
      const spoken = normalize(text, this.state);
      if (spoken) { out.push({ text, spoken }); this.made++; }
    }
    return out;
  }

  // Where the next piece ends in this.buf → {at} (characters to take), or null (wait for more).
  cut(final) {
    const b = this.buf, n = b.length, { firstMinWords, clauseWords, maxWords, quick } = this.opts;
    const first = this.made === 0;
    let lineStart = 0, wordCount = 0, inWord = false;
    for (let i = 0; i < n; i++) {
      const c = b[i];
      // A fenced code block: one piece of its own.
      if (i === lineStart) {
        const fence = /^[ \t]*(```|~~~)/.exec(b.slice(i, i + 8));
        if (fence) {
          if (b.slice(0, i).trim()) return { at: i };   // what came before it first
          const close = new RegExp(String.raw`\n[ \t]*${fence[1]}[ \t]*(?=\n|$)`, "g");
          close.lastIndex = i + fence[0].length;
          const m = close.exec(b);
          if (m) {
            const end = m.index + m[0].length;
            if (end < n || final) return { at: end };
          }
          return final ? { at: n } : null;
        }
      }
      // Inline code: no piece ends inside it.
      if (c === "`") {
        let q = i; while (q < n && b[q] === "`") q++;
        const run = b.slice(i, q), close = b.indexOf(run, q);
        if (close < 0) return null;   // still open: wait (end() takes the rest as it is)
        wordCount += words(b.slice(i, close + run.length)) - (inWord ? 1 : 0);
        inWord = !/\s/.test(b[close + run.length - 1]);
        i = close + run.length - 1;
        continue;
      }
      if (/\s/.test(c)) {
        inWord = false;
        if (c === "\n") {
          if (b.slice(0, i).trim()) return { at: i + 1 };
          lineStart = i + 1;
          continue;
        }
        if (wordCount >= maxWords) return { at: i };
        continue;
      }
      if (!inWord) {
        const next = quick && first && wordCount >= BREATH && /^([a-z]+)\s/i.exec(b.slice(i, i + 12));
        if (next && BREAKS.has(next[1].toLowerCase())) return { at: i, soft: true };
        inWord = true; wordCount++;
      }
      // A sentence's end.
      if (c === "." || c === "?" || c === "!" || c === "…") {
        let j = i + 1;
        while (j < n && CLOSERS.test(b[j])) j++;
        if (j < n && (b[j] === "." || b[j] === "?" || b[j] === "!")) continue;   // "..." / "?!": the last one decides
        if (j === n) { if (final) return { at: n }; return null; }
        if (!/\s/.test(b[j])) continue;
        const ends = c === "." ? this.endsSentence(b, lineStart, i, j, final) : true;
        if (ends === null) return null;
        if (!ends) continue;
        return { at: j };
      }
      // A clause's end, only for a long piece or the first one.
      const isDash = (c === "-" || c === "–" || c === "—") && i > 0 && /\s/.test(b[i - 1]);
      if (c === "," || c === ";" || c === ":" || isDash || c === "—") {
        if (!(wordCount - (isDash ? 1 : 0) >= clauseWords || (first && wordCount - (isDash ? 1 : 0) >= firstMinWords) || (first && quick && c === "," && /^\s*(?:yes|no)$/i.test(b.slice(0, i))))) continue;
        const j = i + 1;
        if (j === n) { if (final) return { at: n }; return null; }
        if (!/\s/.test(b[j]) && c !== "—") continue;
        return { at: j };
      }
    }
    return null;
  }

  // Is the "." at i (followed by space at j) the end of a sentence? (null: can't tell yet, wait for more)
  endsSentence(b, lineStart, i, j, final) {
    let s = i; while (s > lineStart && !/\s/.test(b[s - 1])) s--;
    const word = b.slice(s, i).replace(/^[("'\[*_]+/, "").toLowerCase();
    if (/^\d+$/.test(word) && !b.slice(lineStart, s).trim()) return false;   // "1. " starting a list item
    if (NEVER_END.has(word)) return false;
    if (word === "etc") {
      let k = j; while (k < b.length && b[k] === " ") k++;
      if (k >= b.length) return final ? true : null;
      return b[k] === "\n" || /[A-Z]/.test(b[k]);
    }
    return true;
  }
}

module.exports = { Chunker };
