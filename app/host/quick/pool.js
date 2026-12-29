// Warm `claude` processes for one kind of short question (moved from 1.x ClaudeSession): a question never waits for a
// start, one that nobody wants any more is interrupted, and they stop when nothing is asked for a while.
const fs = require("fs");
const { Claude } = require("../claude/process");

// Claude Code gives a session a name for the terminal's title: two more requests to the model, sent just before the question itself, and once more after every /clear
const ALONE = { CLAUDE_CODE_DISABLE_TERMINAL_TITLE: "1" };
const LOGIN = /not logged in|please run \/login|invalid api key|authentication/i;

class Pool {
  /** o: {bin() -> path, cwd, tmp, model, system, env, size, restartAfter, timeoutMs, idleMs, earlyStop, log, event(m)} */
  constructor(o) { this.o = { size: 1, restartAfter: 30, timeoutMs: 20000, idleMs: 10 * 60000, log: () => {}, ...o }; this.slots = []; this.waiting = []; this.idle = null; this.n = 0; }

  start() {
    const o = this.o, bin = o.bin(); if (!bin) return o.log("quick: claude is not on this computer"), null;
    const slot = { expect: [], count: 0 }, tmp = `${o.tmp}-${this.n++}`;
    slot.cp = new Claude({ bin, cwd: o.cwd, tmp, model: o.model, system: o.system, effort: o.effort, env: { ...o.env, ...ALONE }, tools: [], safe: true, persist: false }, {
      message: (m) => this.got(slot, m), log: o.log,
      exit: (x) => {
        // ended by itself, not by us: host.log says why
        if (this.slots.includes(slot)) o.log(`quick: claude ended (${x.error || `code ${x.code}`}) ${x.stderr.slice(-600)}`);
        this.slots = this.slots.filter((s) => s !== slot); fs.rmSync(tmp, { recursive: true, force: true });
        const error = LOGIN.test(x.stderr) ? "login" : x.why === "ENOENT" ? "missing" : "stopped";
        for (const e of slot.expect.splice(0)) e.done?.({ error }); this.wake();
      },
    }).start();
    this.slots.push(slot); return slot;
  }
  got(slot, m) {
    if (m.type === "rate_limit_event") return void this.o.event?.(m);
    const head = slot.expect[0]; if (!head) return;
    if (m.type === "stream_event") {
      if (head.done && head.o) { if (m.event?.delta?.type === "text_delta") { head.any = true; head.o.more?.(m.event.delta.text); } else if (m.event?.type === "content_block_start" && /thinking/.test(m.event.content_block?.type || "")) head.o.thinks?.(); }
      // Tab: show it as soon as it is written, not when the turn has ended
      if (head.done && this.o.earlyStop && m.event?.delta?.type === "text_delta") { head.text += m.event.delta.text; if (head.text.includes(this.o.earlyStop)) head.done({ text: head.text }); }
      return;
    }
    if (m.type === "system" && m.subtype === "api_retry" && head.done) { const error = head.o?.retry?.(m); if (error) { head.done({ error }); this.retire(slot); this.fill(); } return; }
    if (m.type !== "result") return;
    slot.expect.shift();
    if (head.done) { const text = String(m.result || ""); if (head.o?.more && !head.any && !m.is_error && text) head.o.more(text); head.done(m.is_error ? { error: LOGIN.test(text) ? "login" : "claude", raw: text.slice(0, 600) } : { text }); }
    if (head.clear) { if (!slot.expect.length) this.wake(); return; }
    if (slot.count >= this.o.restartAfter) { this.retire(slot); this.fill(); return; }
    slot.expect.push({ clear: true }); slot.cp.send("/clear");        // the next question starts fresh (no request to the model)
  }
  retire(slot) { this.slots = this.slots.filter((s) => s !== slot); for (const e of slot.expect.splice(0)) e.done?.({ error: "stopped" }); slot.cp.kill(); }
  fill() { while (this.slots.length < this.o.size) if (!this.start()) return; }
  wake() { for (const f of this.waiting.splice(0)) f(); }
  touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => (this.slots.some((s) => s.expect.length) ? this.touch() : this.stop()), this.o.idleMs);
    this.idle.unref?.();
  }
  warm() { this.touch(); this.fill(); }
  stop() { clearTimeout(this.idle); for (const s of [...this.slots]) this.retire(s); this.wake(); }

  /** o: {more(text): what it writes, as it comes, thinks(): it thinks first, retry(m): it could not reach Claude and tries again; what this returns ends it as an error}. -> {text} | {error: missing|login|stopped|slow|claude} | {cancelled: true} */
  async ask(prompt, signal, o = null) {
    this.touch(); this.fill();
    let slot;
    for (;;) {
      if (signal.aborted) return { cancelled: true };
      slot = this.slots.find((s) => !s.expect.length);
      if (slot) break;
      if (!this.slots.length) return { error: "missing" };
      await new Promise((r) => { this.waiting.push(r); signal.addEventListener("abort", r, { once: true }); setTimeout(r, 1000).unref?.(); });
    }
    slot.count++;
    return new Promise((resolve) => {
      const entry = { text: "", done: null, o };
      const timer = setTimeout(() => { entry.done?.({ error: "slow" }); this.retire(slot); }, this.o.timeoutMs);
      const stop = () => { entry.done?.({ cancelled: true }); slot.cp.interrupt(); };
      entry.done = (v) => { entry.done = null; clearTimeout(timer); signal.removeEventListener("abort", stop); resolve(v); };
      signal.addEventListener("abort", stop, { once: true });
      slot.expect.push(entry); slot.cp.send(prompt);
    });
  }
}
/** Claude Code tries again ten times, for minutes and in silence. Whoever waits in front of a small box is told after some seconds. m: its api_retry */
const given = (m) => (m.error_status == null ? m.attempt > 2 && "offline" : m.attempt > 4 && "busy");
module.exports = { Pool, given };
