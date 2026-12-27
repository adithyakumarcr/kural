// What Kural remembers of a spoken conversation (no vscode, no I/O): your turns as text, its own only as far as you
// heard them. Each audio chunk of an assistant turn is added as it's made (addChunk: the text that went to the voice and,
// when the voice gives them, its word timings); when the turn ends the conductor says how much was heard:
//   heardAll(turnId)                            every chunk played
//   truncate(turnId, heardUpToChunk, heardUpToMs) you talked over Kural: the chunks before heardUpToChunk whole, then
//                                               the words of that chunk that had finished by heardUpToMs (exact with
//                                               word timings; without them that chunk is left out: exact false)
// A cut-off turn is stored with " —" after it and `cut: true`, so the talker knows it was interrupted there. The talker is
// sent messages() with each turn (DECISIONS.md D3: Kural keeps the conversation, the CLI's own session can't be edited
// after an interruption), so what Claude remembers is what you heard.
// Extras beyond the interface (interfaces.js history): addNote(text), drop(turnId), pending(turnId), size().

const CUT = " —";   // " —"

const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const glue = (parts) => clean(parts.filter((p) => p && p.trim()).join(" "));

class History {
  constructor({ maxTurns = 40, maxChars = 12000 } = {}) {
    this.maxTurns = Math.max(1, maxTurns | 0);
    this.maxChars = Math.max(200, maxChars | 0);
    this.clear();
  }

  clear() {
    this.items = [];             // [{role: "user"|"assistant", text, cut?, note?, turnId?}]
    this.chunks = new Map();     // turnId → Map(chunkId → {text, wordTimings})
    this.closed = new Set();     // turns already stored (a chunk that arrives late for one is ignored)
  }

  addUser(text) {
    const t = clean(text);
    if (t) this.push({ role: "user", text: t });
  }

  // The last user turn, taken back (Kural dropped its reply because you went on talking; the machine adds what you said
  // again, joined with what came next). → the text taken back, or "".
  retractUser() {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].role !== "user") continue;
      return this.items.splice(i, 1)[0].text;
    }
    return "";
  }

  // What one audio chunk of turnId says: `text` as it went to the voice, wordTimings [{word, startMs, endMs}] from the
  // chunk's start. The same chunkId again replaces it; chunks may come in any order.
  addChunk(turnId, chunkId, text, wordTimings) {
    if (!Number.isInteger(turnId) || !Number.isInteger(chunkId) || chunkId < 0 || this.closed.has(turnId)) return;
    if (!this.chunks.has(turnId)) this.chunks.set(turnId, new Map());
    const timings = Array.isArray(wordTimings) ? wordTimings.filter((w) => w && Number.isFinite(w.endMs)) : null;
    this.chunks.get(turnId).set(chunkId, { text: String(text == null ? "" : text), wordTimings: timings && timings.length ? timings : null });
  }

  // Every chunk of turnId was heard: the whole turn is stored. → its text ("" stores nothing).
  heardAll(turnId) {
    const text = glue(this.ordered(turnId).map(([, c]) => c.text));
    this.close(turnId);
    if (text) this.push({ role: "assistant", text, turnId });
    return text;
  }

  // You talked over Kural during chunk heardUpToChunk, heardUpToMs into it. → {text, exact}: the heard text (without the
  // marker), and whether it's exact (false: that chunk had no word timings, so none of its words are counted).
  truncate(turnId, heardUpToChunk, heardUpToMs) {
    const upTo = Number.isInteger(heardUpToChunk) ? heardUpToChunk : 0;
    const ms = Number.isFinite(heardUpToMs) ? heardUpToMs : 0;
    const chunks = this.ordered(turnId);
    const parts = chunks.filter(([id]) => id < upTo).map(([, c]) => c.text);
    let exact = true;
    const cur = chunks.find(([id]) => id === upTo);
    if (cur && ms > 0) {
      const c = cur[1];
      if (c.wordTimings) parts.push(heardWords(c, ms));
      else exact = false;
    }
    const text = glue(parts);
    this.close(turnId);
    if (text) this.push({ role: "assistant", text: text + CUT, cut: true, turnId });
    return { text, exact };
  }

  // [{role, text}] oldest first, within the caps (a cut-off turn also has cut: true; a note has note: true).
  messages() {
    return this.items.map((m) => {
      const out = { role: m.role, text: m.text };
      if (m.cut) out.cut = true;
      if (m.note) out.note = true;
      return out;
    });
  }

  // ---- extras ----

  // Something that happened that Kural didn't say aloud ("Claude Code started: fix the tests"). Stored as an assistant
  // turn in parentheses, so the talker sees it in order but never takes it for words it spoke.
  addNote(text) {
    const t = clean(text);
    if (!t) return;
    this.push({ role: "assistant", text: /^\(.*\)$/.test(t) ? t : `(${t})`, note: true });
  }

  // Forget turnId's chunks without storing anything (a turn nobody heard any of).
  drop(turnId) { this.close(turnId); }

  // The chunks waiting for turnId (for the record and tests): [{chunkId, text, timed}].
  pending(turnId) { return this.ordered(turnId).map(([chunkId, c]) => ({ chunkId, text: c.text, timed: !!c.wordTimings })); }

  // How many characters messages() holds.
  size() { return this.items.reduce((n, m) => n + m.text.length, 0); }

  // ---- inside ----
  ordered(turnId) { return [...(this.chunks.get(turnId) || new Map()).entries()].sort((a, b) => a[0] - b[0]); }

  close(turnId) {
    this.chunks.delete(turnId);
    if (Number.isInteger(turnId)) {
      this.closed.add(turnId);
      if (this.closed.size > 200) this.closed.delete(this.closed.values().next().value);
    }
  }

  // Oldest turns go first when there are more than maxTurns or maxChars; the newest always stays (cut from its start
  // when it alone is too long).
  push(item) {
    this.items.push(item);
    while (this.items.length > this.maxTurns) this.items.shift();
    let size = this.size();
    while (this.items.length > 1 && size > this.maxChars) size -= this.items.shift().text.length;
    const last = this.items[this.items.length - 1];
    if (this.items.length === 1 && last.text.length > this.maxChars) last.text = "…" + last.text.slice(last.text.length - this.maxChars + 1);
  }
}

// The words of chunk c that finished by `ms` (a word still being said isn't counted). The chunk's own text is used when it
// has as many words as there are timings (it keeps the punctuation); otherwise the timings' words.
function heardWords(c, ms) {
  const timings = c.wordTimings;
  let n = 0;
  while (n < timings.length && timings[n].endMs <= ms) n++;
  if (!n) return "";
  const own = clean(c.text).split(" ").filter(Boolean);
  const ws = own.length === timings.length ? own : timings.map((w) => clean(w.word));
  return ws.slice(0, n).join(" ");
}

module.exports = { History, CUT };
