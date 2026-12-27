// Stand-ins for voice mode's parts (extension/lib/voice-mode/interfaces.js), so each part and the conductor can be
// tested without the others, offline and with no Claude. Each fake conforms to its interface (voice-mode-contract.test.js)
// and records what was asked of it in `calls`.
const { EventEmitter } = require("events");

const later = (ms, fn) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; };

// The voice helper. say(text, {speechMs, partials}) plays a user utterance: vad on, partials, vad off, turn_end.
// speak() answers with a short silent chunk after `ttsMs`, with even word timings (30 ms per word at 16 kHz).
class FakeHelper extends EventEmitter {
  constructor({ ttsMs = 5 } = {}) { super(); this.ttsMs = ttsMs; this.calls = []; this.running = false; this.utt = 0; this.cancelled = new Set(); this.speakingMode = false; this.frames = 0; }
  alive() { return this.running; }
  start(config) { this.calls.push(["start", config]); this.running = true; return Promise.resolve({ models: { stt: "fake", tts: "fake" } }); }
  stop() { this.calls.push(["stop"]); const was = this.running; this.running = false; if (was) this.emit("exit", { code: 0, signal: null, expected: true }); return Promise.resolve(); }
  crash() { this.running = false; this.emit("exit", { code: null, signal: "SIGKILL", expected: false }); }
  audio(seq, pcm) { this.frames++; return this.running; }
  setSpeaking(on) { this.speakingMode = !!on; this.calls.push(["setSpeaking", !!on]); return true; }
  reset() { this.calls.push(["reset"]); return true; }
  endUtterance() { this.calls.push(["endUtterance"]); return true; }
  configure(c) { this.calls.push(["configure", c]); return true; }
  cancel(turnId) { this.calls.push(["cancel", turnId]); this.cancelled.add(turnId); return true; }
  speak({ turnId, chunkId, text, first }) {
    this.calls.push(["speak", { turnId, chunkId, text, first: !!first }]);
    later(this.ttsMs, () => {
      if (this.cancelled.has(turnId) || !this.running) return;
      const words = String(text).split(/\s+/).filter(Boolean);
      const per = 480, pcm = new Int16Array(Math.max(1, words.length) * per);
      const wordTimings = words.map((w, i) => ({ word: w, startMs: i * 30, endMs: (i + 1) * 30 }));
      this.emit("audio", { turnId, chunkId, sampleRate: 16000, text, ms: this.ttsMs, pcm, wordTimings });
    });
    return true;
  }
  // A user utterance, synchronously (tests step the events themselves when they need timing).
  say(text, { partials = true } = {}) {
    const utt = ++this.utt;
    this.emit("vad", { utt, speaking: true, atMs: 0 });
    if (partials) this.emit("partial", { utt, text: String(text).split(" ").slice(0, 2).join(" ") });
    this.emit("vad", { utt, speaking: false, atMs: 1000 });
    this.emit("turn_end", { utt, text, silenceMs: 300, reason: "smart", prob: 0.9, sttMs: 1 });
    return utt;
  }
}

// The talker. replies: text → reply string (may contain <delegate>…</delegate> / <stop_job/>), or a function (req) → string;
// `fallback` otherwise. Streams the reply in pieces of `piece` characters every `tokenMs`.
class FakeTalker extends EventEmitter {
  constructor({ replies = {}, fallback = "Okay. That's a fine question.", tokenMs = 2, piece = 6, fail = null } = {}) {
    super(); Object.assign(this, { replies, fallback, tokenMs, piece, fail }); this.calls = []; this.live = new Map();
  }
  warm() { this.calls.push(["warm"]); }
  start(req) {
    this.calls.push(["start", req]);
    const { turnId } = req;
    if (this.fail) { later(this.tokenMs, () => this.emit("failed", { turnId, message: this.fail })); return; }
    const r = this.replies[req.text];
    let reply = typeof r === "function" ? r(req) : r !== undefined ? r : typeof this.fallback === "function" ? this.fallback(req) : this.fallback;
    const tags = [];
    reply = reply.replace(/<delegate>([\s\S]*?)<\/delegate>/g, (_, t) => { tags.push(["delegate", { turnId, task: t.trim() }]); return ""; })
      .replace(/<stop_job\s*\/>/g, () => { tags.push(["stop_job", { turnId }]); return ""; }).replace(/\s+/g, " ").trim();
    const state = { stopped: false };
    this.live.set(turnId, state);
    const parts = [];
    for (let i = 0; i < reply.length; i += this.piece) parts.push(reply.slice(i, i + this.piece));
    let i = 0;
    const next = () => {
      if (state.stopped) return;
      if (i === 0) for (const [ev, p] of tags) this.emit(ev, p);
      if (i < parts.length) { this.emit("text", { turnId, text: parts[i++] }); later(this.tokenMs, next); return; }
      this.live.delete(turnId);
      this.emit("done", { turnId, text: reply, firstTokenMs: this.tokenMs });
    };
    later(this.tokenMs, next);
  }
  cancel(turnId) { this.calls.push(["cancel", turnId]); const s = this.live.get(turnId); if (s) { s.stopped = true; this.live.delete(turnId); } }
  stop() { for (const s of this.live.values()) s.stopped = true; this.live.clear(); }
}

// The Claude Code job. Steps it through by hand: progress(text), approval(id, question), finish(text), fail(text).
class FakeBridge extends EventEmitter {
  constructor() { super(); this.calls = []; this.jobId = 0; this.running = false; this.answers = []; this.ran = []; this.pendingApproval = null; }
  start(task) { this.calls.push(["start", task]); this.jobId++; this.running = true; return this.jobId; }
  followup(text) { this.calls.push(["followup", text]); }
  stop() { this.calls.push(["stop"]); this.running = false; const changed = ["src/a.js"]; this.emit("stopped", { jobId: this.jobId, text: "Stopped after changing one file.", changed }); return Promise.resolve({ changed }); }
  answer(id, allow) { this.calls.push(["answer", id, allow]); this.answers.push([id, allow]); if (allow && this.pendingApproval === id) this.ran.push(id); this.pendingApproval = null; }
  status() { return { running: this.running, step: "", changed: [] }; }
  progress(text) { this.emit("progress", { jobId: this.jobId, text }); }
  approval(id, question) { this.pendingApproval = id; this.emit("approval", { jobId: this.jobId, id, question }); }
  finish(text = "Done.") { this.running = false; this.emit("done", { jobId: this.jobId, text, changed: [] }); }
  fail(text = "It failed.") { this.running = false; this.emit("failed", { jobId: this.jobId, text }); }
}

// Simple stand-ins for the pure parts (Track B's chunker, Track C's barge-in policy and history replace them).
class FakeChunker {
  constructor() { this.buf = ""; }
  push(text) { this.buf += text; const out = []; let m; while ((m = /^([\s\S]*?[.!?])(\s+|$)/.exec(this.buf)) && m[2] !== "") { out.push(m[1].trim()); this.buf = this.buf.slice(m[0].length); } return out.map((t) => ({ text: t, spoken: t })); }
  end() { const t = this.buf.trim(); this.buf = ""; return t ? [{ text: t, spoken: t }] : []; }
  reset() { this.buf = ""; }
}

class FakeBarge {
  constructor() { this.turn = null; this.onAt = null; this.words = 0; }
  speaking(turnId) { this.turn = turnId; this.onAt = null; this.words = 0; return []; }
  vad(ev, now) {
    if (this.turn === null) return [];
    if (ev.speaking) { this.onAt = now; return [{ type: "duck", turnId: this.turn, level: 0.2, rampMs: 60 }]; }
    this.onAt = null; return [{ type: "unduck", turnId: this.turn, rampMs: 150 }];
  }
  partial(text, now) {
    if (this.turn === null || this.onAt === null) return [];
    const words = String(text).toLowerCase().replace(/[^a-z' -]/g, "").split(/\s+/).filter((w) => w && !/^(mm-?hmm|uh-?huh|mhm|yeah|ok|okay)$/.test(w));
    if (words.length && now - this.onAt >= 300) { const t = this.turn; this.turn = null; return [{ type: "interrupt", turnId: t }]; }
    return [];
  }
  tick() { return []; }
  reset() { this.turn = null; this.onAt = null; }
}

class FakeHistory {
  constructor() { this.items = []; this.chunks = new Map(); }
  addUser(text) { this.items.push({ role: "user", text }); }
  retractUser() { for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i].role === "user") { this.items.splice(i, 1); return; } }
  addChunk(turnId, chunkId, text) { const l = this.chunks.get(turnId) || []; l[chunkId] = text; this.chunks.set(turnId, l); }
  heardAll(turnId) { const text = (this.chunks.get(turnId) || []).filter(Boolean).join(" "); if (text) this.items.push({ role: "assistant", text }); this.chunks.delete(turnId); return text; }
  truncate(turnId, upTo, ms) { const l = this.chunks.get(turnId) || []; const text = l.slice(0, upTo).filter(Boolean).join(" "); if (text) this.items.push({ role: "assistant", text, cut: true }); this.chunks.delete(turnId); return { text, exact: false }; }
  messages() { return this.items.map((m) => ({ role: m.role, text: m.text })); }
  clear() { this.items = []; this.chunks.clear(); }
}

module.exports = { FakeHelper, FakeTalker, FakeBridge, FakeChunker, FakeBarge, FakeHistory };
