// Voice mode's talker (no vscode inside; interface `talker` in interfaces.js): the quick voice that answers you, Haiku by
// default, through Kural's own Claude Code login (D3: no API key; `claude -p` with stream-json, like ClaudeSession).
//
// - Two warm processes, so a new turn never waits for a cancelled one to finish being interrupted: each turn goes to a
//   free process; after every turn the process gets "/clear" (no API call), so Claude Code keeps no memory of its own.
//   Kural sends the whole conversation each turn instead (history.js: only what you actually heard of Kural's replies),
//   so what the talker "remembers" is exactly that.
// - Its reply streams as `text` events with the tags taken out, even when a tag arrives split across deltas:
//   <delegate>task</delegate> → `delegate {turnId, task}`, <stop_job/> → `stop_job {turnId}`.
// - `failed {turnId, message}`: Claude isn't set up or logged in, a usage limit, the process died, or no first word
//   within `firstTokenMs` (20 s; that process is replaced). After cancel(turnId) nothing more is emitted for the turn.
// Constructor: { model: () => "haiku"|"sonnet", log, cwd: () => folder|null, makeProcess: (opts, handlers) → a
//   ClaudeProcess-like object (start, send, interrupt, setModel, kill), firstTokenMs, pool, restartAfter }.
// Tests: test/voice-mode-talker.test.js (a fake process); live: test/voice-mode/talker.live.js (the real claude).
const { EventEmitter } = require("events");
const fs = require("fs");
const path = require("path");

const PROMPT = fs.readFileSync(path.join(__dirname, "talker-prompt.md"), "utf8");
const LOGIN = /not logged in|please run \/login|log ?in|invalid api key|oauth|credential|\b401\b/i;
const LIMIT = /rate.?limit|usage limit|limit reached|\b429\b|overloaded|\b529\b/i;

// ---------- the tags, as they stream ----------
// feed(delta) → [{type: "text", text} | {type: "delegate", task} | {type: "stop_job"}]; end() → the rest.
const OPEN = "<delegate>", CLOSE = "</delegate>";
const STOP = ["<stop_job/>", "<stop_job />", "<stop_job>", "</stop_job>"];
const TAGS = [OPEN, CLOSE, ...STOP];
class TagStream {
  constructor() { this.pending = ""; this.inside = false; this.task = ""; }
  feed(delta) {
    this.pending += delta;
    const out = [];
    for (;;) {
      if (this.inside) {
        const i = this.pending.toLowerCase().indexOf(CLOSE);
        if (i < 0) {
          const keep = Math.min(this.pending.length, CLOSE.length - 1);   // (maybe the start of "</delegate>")
          this.task += this.pending.slice(0, this.pending.length - keep);
          this.pending = this.pending.slice(this.pending.length - keep);
          break;
        }
        this.task += this.pending.slice(0, i);
        this.pending = this.pending.slice(i + CLOSE.length);
        this.inside = false;
        const task = this.task.replace(/\s+/g, " ").trim();
        this.task = "";
        if (task) out.push({ type: "delegate", task });
        continue;
      }
      const i = this.pending.indexOf("<");
      if (i < 0) { if (this.pending) out.push({ type: "text", text: this.pending }); this.pending = ""; break; }
      if (i > 0) { out.push({ type: "text", text: this.pending.slice(0, i) }); this.pending = this.pending.slice(i); }
      const rest = this.pending.toLowerCase();
      const full = TAGS.find((t) => rest.startsWith(t));
      if (full) {
        this.pending = this.pending.slice(full.length);
        if (full === OPEN) this.inside = true;
        else if (full !== CLOSE && full !== "</stop_job>") out.push({ type: "stop_job" });
        continue;
      }
      if (TAGS.some((t) => t.startsWith(rest))) break;   // could still become a tag: wait for more
      out.push({ type: "text", text: "<" });              // just a "<" (a < b)
      this.pending = this.pending.slice(1);
    }
    return out;
  }
  end() {
    const out = [];
    if (this.inside) {   // the reply ended inside the tag: the task is what was written
      const task = (this.task + this.pending).replace(/\s+/g, " ").trim();
      if (task) out.push({ type: "delegate", task });
    }
    // (outside: a leftover "<dele…" was the start of a tag that never came; it isn't spoken)
    this.pending = ""; this.inside = false; this.task = "";
    return out;
  }
}

// ---------- each turn's message ----------
// Text from elsewhere (what you said, a job's result) can't open or close the message's own sections or the tags.
const fence = (s) => String(s == null ? "" : s).replace(/<(\/?)(delegate|stop_job|conversation|job|now)\b/gi, "‹$1$2");

function jobLine(job) {
  if (!job || !job.running) return "No job is running.";
  const changed = (job.changed || []).length ? ` Files changed so far: ${job.changed.slice(0, 20).map(fence).join(", ")}${job.changed.length > 20 ? ` and ${job.changed.length - 20} more` : ""}.` : "";
  return `A job is running.${job.step ? ` Its current step: ${fence(job.step)}.` : ""}${changed}`;
}

const NOW = {
  user: (t) => `The user just said:\n${fence(t)}`,
  progress: (t) => `The job made progress: ${fence(t)}\nSay one short sentence about it, or nothing at all if it isn't worth interrupting for.`,
  job_done: (t) => `The job finished. Its result:\n${fence(t)}\nSum it up in one or two sentences and say the details are in the chat.`,
  job_failed: (t) => `The job failed:\n${fence(t)}\nSay so plainly in one or two sentences and say the details are in the chat.`,
  job_stopped: (t) => `The job was stopped:\n${fence(t)}\nSay that it stopped and what it had already changed, in one or two sentences.`,
};

function buildMessage({ kind = "user", text = "", history = [], context = {} } = {}) {
  const lines = (history || []).filter((m) => m && m.text).map((m) => `${m.role === "assistant" ? "You" : "User"}: ${fence(m.text).replace(/\s+/g, " ").trim()}`);
  const now = (NOW[kind] || NOW.user)(text);
  return [
    "<conversation>", lines.length ? lines.join("\n") : "(This is the start of the conversation.)", "</conversation>",
    `<job>${jobLine(context && context.job)}</job>`,
    `<now>\n${now}\n</now>`,
  ].join("\n");
}

class Talker extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.opts = { model: () => "haiku", log: () => {}, cwd: () => null, makeProcess: null, firstTokenMs: 20000, pool: 2, restartAfter: 40, ...opts };
    if (typeof this.opts.model !== "function") { const m = this.opts.model; this.opts.model = () => m; }
    this.slots = [];
    this.turns = new Map();   // turnId → turn (live ones)
    this.waiting = [];        // turns with no free process yet
    this.stopped = false;
  }

  log(s) { try { this.opts.log(`voice talker: ${s}`); } catch { /* logging only */ } }

  makeProcess(opts, handlers) {
    if (this.opts.makeProcess) return this.opts.makeProcess(opts, handlers);
    const { ClaudeProcess } = require("../ai/claude");   // (here, not at the top: claude.js needs vscode)
    return new ClaudeProcess(opts, handlers);
  }

  // ---------- processes ----------
  startSlot() {
    const model = this.opts.model() || "haiku";
    const slot = { cp: null, expect: [], dead: false, model, count: 0, id: Math.random().toString(36).slice(2, 7) };
    let cp;
    try {
      cp = this.makeProcess({ name: "voice-talker", model, systemPrompt: PROMPT, tools: [], safeMode: true, partial: true,
        noThinking: true, cwd: (this.opts.cwd && this.opts.cwd()) || undefined }, {
        onMessage: (msg) => this.onMessage(slot, msg),
        onExit: (info) => this.onExit(slot, info || {}),
      });
    } catch (e) { this.log(`could not start claude: ${e.message}`); return null; }
    let ok = false;
    try { ok = cp.start() !== false; } catch (e) { this.log(`could not start claude: ${e.message}`); }
    if (!ok) return null;
    slot.cp = cp;
    this.slots.push(slot);
    return slot;
  }

  // Start the processes ahead of the first turn. → false when Claude isn't set up (start() then answers `failed`).
  warm() {
    this.stopped = false;
    while (this.slots.length < this.opts.pool) if (!this.startSlot()) return false;
    return true;
  }

  stop() {
    this.stopped = true;
    for (const t of this.turns.values()) this.endTurn(t);
    this.turns.clear();
    this.waiting = [];
    for (const s of [...this.slots]) this.retire(s);
  }

  retire(slot) {
    slot.dead = true;
    this.slots = this.slots.filter((s) => s !== slot);
    try { slot.cp.kill(); } catch { /* gone */ }
  }

  free() { return this.slots.find((s) => !s.dead && !s.expect.length); }

  // ---------- turns ----------
  start(req = {}) {
    const turnId = req.turnId;
    this.stopped = false;
    if (this.turns.has(turnId)) this.cancel(turnId);
    const turn = { turnId, req, t0: Date.now(), first: null, text: "", tags: new TagStream(), cancelled: false, timer: null, slot: null };
    this.turns.set(turnId, turn);
    let slot = this.free();
    if (!slot && this.slots.length < this.opts.pool) slot = this.startSlot();
    if (!slot && !this.slots.length) slot = this.startSlot();
    if (!slot && !this.slots.length) {
      this.turns.delete(turnId);
      this.emitLater("failed", { turnId, message: "Claude isn't set up yet. Finish Get started first." });
      return;
    }
    // Both processes busy (one answering, one still stopping a cancelled turn): a third one, retired when it's done.
    if (!slot) slot = this.startSlot();
    if (!slot) { this.waiting.push(turn); this.armTimer(turn); return; }
    this.send(slot, turn);
  }

  send(slot, turn) {
    turn.slot = slot;
    turn.t0 = Date.now();
    const want = this.opts.model() || "haiku";
    if (slot.model !== want) { try { slot.cp.setModel(want); } catch { /* old process: keeps its model */ } slot.model = want; }
    slot.expect.push({ turn });
    slot.count++;
    this.armTimer(turn);
    slot.cp.send(buildMessage(turn.req));
  }

  armTimer(turn) {
    clearTimeout(turn.timer);
    turn.timer = setTimeout(() => {
      if (turn.cancelled || turn.first !== null) return;
      this.log(`no first word after ${this.opts.firstTokenMs / 1000} s (turn ${turn.turnId}): replacing that process`);
      const slot = turn.slot;
      this.fail(turn, `No answer from Claude after ${Math.round(this.opts.firstTokenMs / 1000)} seconds.`);
      if (slot && !slot.dead) { this.retire(slot); for (const e of slot.expect) if (e.turn && !e.turn.cancelled) this.fail(e.turn, "The talker's Claude was restarted."); slot.expect = []; }
      if (!this.stopped) this.warm();
    }, this.opts.firstTokenMs);
    if (turn.timer.unref) turn.timer.unref();
  }

  endTurn(turn) { turn.cancelled = true; clearTimeout(turn.timer); if (this.turns.get(turn.turnId) === turn) this.turns.delete(turn.turnId); }

  fail(turn, message) {
    if (turn.cancelled) return;
    this.endTurn(turn);
    this.emit("failed", { turnId: turn.turnId, message });
  }

  emitLater(ev, payload) { setImmediate(() => this.emit(ev, payload)); }

  cancel(turnId) {
    const turn = this.turns.get(turnId);
    if (!turn) return;
    this.endTurn(turn);
    const w = this.waiting.indexOf(turn);
    if (w >= 0) { this.waiting.splice(w, 1); return; }
    if (turn.slot && !turn.slot.dead) { try { turn.slot.cp.interrupt(); } catch { /* gone */ } }
  }

  emitParts(turn, parts) {
    for (const p of parts) {
      if (turn.cancelled) return;
      if (p.type === "text") { turn.text += p.text; this.emit("text", { turnId: turn.turnId, text: p.text }); }
      else if (p.type === "delegate") this.emit("delegate", { turnId: turn.turnId, task: p.task });
      else if (p.type === "stop_job") this.emit("stop_job", { turnId: turn.turnId });
    }
  }

  onMessage(slot, msg) {
    const head = slot.expect[0];
    if (!head || !msg) return;
    if (msg.type === "stream_event" && head.turn) {
      const ev = msg.event || {};
      if (ev.type === "content_block_delta" && ev.delta && ev.delta.type === "text_delta" && ev.delta.text) {
        const turn = head.turn;
        if (turn.cancelled) return;
        if (turn.first === null) { turn.first = Date.now() - turn.t0; clearTimeout(turn.timer); }
        turn.streamed = true;
        this.emitParts(turn, turn.tags.feed(ev.delta.text));
      }
      return;
    }
    if (msg.type !== "result") return;
    slot.expect.shift();
    if (head.turn) {
      const turn = head.turn;
      if (!turn.cancelled) {
        const stopped = msg.subtype === "error_during_execution";
        if (msg.is_error && !stopped) {
          const why = String(msg.result || (msg.errors || []).join(" ") || "");
          this.fail(turn, LOGIN.test(why) ? "Claude isn't logged in. Log in again in Kural Settings." : LIMIT.test(why) ? "Claude's usage limit is reached for now." : `Claude couldn't answer${why ? `: ${why.slice(0, 200)}` : "."}`);
        } else {
          if (!turn.streamed && msg.result) { if (turn.first === null) turn.first = Date.now() - turn.t0; this.emitParts(turn, turn.tags.feed(String(msg.result))); }
          this.emitParts(turn, turn.tags.end());
          if (!turn.cancelled) {
            this.endTurn(turn);
            this.emit("done", { turnId: turn.turnId, text: turn.text.replace(/\s+/g, " ").trim(), firstTokenMs: turn.first === null ? undefined : turn.first });
          }
        }
      }
      if (slot.dead) return;
      if (slot.count >= this.opts.restartAfter || this.slots.length > this.opts.pool) { this.retire(slot); if (!this.stopped) this.warm(); return this.next(); }
      slot.expect.push({ clear: true });
      slot.cp.send("/clear");   // ~0.02 s, no API call: the next turn starts with no memory but what Kural sends
      return;
    }
    this.next();
  }

  next() {
    while (this.waiting.length) {
      const slot = this.free();
      if (!slot) return;
      this.send(slot, this.waiting.shift());
    }
  }

  onExit(slot, info) {
    const was = !slot.dead;
    slot.dead = true;
    this.slots = this.slots.filter((s) => s !== slot);
    const why = info.login ? "Claude isn't logged in. Log in again in Kural Settings." : "The talker's Claude stopped unexpectedly.";
    for (const e of slot.expect) if (e.turn && !e.turn.cancelled) this.fail(e.turn, why);
    slot.expect = [];
    if (was) this.log(`claude exited (code ${info.code})${info.login ? ": not logged in" : ""}`);
    if (was && !this.stopped && !info.login) { this.warm(); this.next(); }
  }
}

module.exports = { Talker, TagStream, buildMessage, PROMPT };
