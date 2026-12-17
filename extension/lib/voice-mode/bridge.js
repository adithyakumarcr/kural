// Voice mode's Claude Code bridge (no vscode inside): a delegated job is a message in the chat voice mode was started
// from, answered by that chat's Claude with Kural's own permission rules (permission-policy.js, the cards, Undo). The
// bridge watches that chat for the job's steps, the cards it asks, and its end, and turns them into events
// (interfaces.js `bridge`). A card is answered by voice (answer()) or by a click on screen; either way the chat's own
// card is what decides. Voice mode never allows anything the chat wouldn't ask about.
//
// `chat` is a small face of the chat (lib/voice-mode/index.js makes it): sendText(tabId, text), stop(tabId),
// answerPermission(tabId, pid, allow) → bool, isBusy(tabId) → bool, observe(tabId, handlers) → unsubscribe, with
// handlers {step({name, detail}), permission({pid, tool, input, detail}), permissionDone({pid, state}),
// replyDone({text, error, changed})}.
const path = require("path");
const { EventEmitter } = require("events");

const MAX_SUMMARY = 800;
const base = (p) => path.basename(String(p || "")) || String(p || "");
const lowerFirst = (s) => s ? s[0].toLowerCase() + s.slice(1) : s;
const short = (s, n = 80) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

// The programs a shell command runs, for saying it aloud without its arguments and paths ("cat, ls and git").
function programsOf(command) {
  const names = [];
  for (const part of String(command || "").split(/&&|\|\||[;|\n]/)) {
    const words = part.trim().split(/\s+/).filter((w) => w && !/^[A-Z_][A-Z0-9_]*=/.test(w) && !/^(sudo|env|time|nohup)$/.test(w));
    if (!words.length || /^(cd|pushd|popd)$/.test(words[0])) continue;   // (changing folder isn't a program to mention)
    const name = path.basename(words[0]).replace(/[^\w.+-]/g, "");
    if (name && !names.includes(name)) names.push(name);
  }
  if (!names.length) return "";
  const list = names.slice(0, 3), more = names.length > 3 ? " and more" : "";
  return list.length === 1 ? list[0] + more : `${list.slice(0, -1).join(", ")}${more ? ", " : " and "}${list.at(-1)}${more}`;
}

// What a card asks, said in one plain sentence ending in "Go ahead?". A command is described, never read out: its
// description when Claude Code gave one, else only the programs it runs.
function questionFor(tool, input = {}) {
  let what;
  if (tool === "Bash") {
    const progs = programsOf(input.command);
    what = input.description ? `run a command to ${lowerFirst(short(input.description).replace(/\.$/, ""))}` : progs ? `run a command that uses ${progs}` : "run a command";
  }
  else if (tool === "Write") what = `create or overwrite the file ${base(input.file_path)}`;
  else if (tool === "Edit" || tool === "MultiEdit") what = `change the file ${base(input.file_path)}`;
  else if (tool === "NotebookEdit") what = `change the notebook ${base(input.notebook_path)}`;
  else if (tool === "Read") what = `read the file ${base(input.file_path)} outside your project`;
  else if (tool === "WebFetch") { let host = ""; try { host = new URL(input.url).hostname; } catch { /* not a link */ } what = `open a web page${host ? ` on ${host}` : ""}`; }
  else if (tool === "WebSearch") what = "search the web";
  else if (/^mcp__/.test(tool)) what = `use the ${tool.split("__")[1] || "connector"} connector`;
  else what = `use ${tool}`;
  return `Claude Code wants to ${what}. Go ahead?`;
}

// A job step, said as a few words ("reading tokenizer.js").
function stepWords({ name, detail } = {}) {
  const d = base(String(detail || "").split(/\s/)[0]);
  if (name === "Read") return `reading ${d || "a file"}`;
  if (name === "Edit" || name === "MultiEdit" || name === "Write") return `editing ${d || "a file"}`;
  if (name === "Bash") return "running a command";
  if (name === "Grep" || name === "Glob") return "searching the code";
  if (name === "WebSearch" || name === "WebFetch") return "looking on the web";
  if (name === "Task") return "starting a helper agent";
  if (name === "TodoWrite") return "planning the steps";
  return `using ${name}`;
}

// The job's answer, made fit to be summed up by voice: code blocks out, short.
function summaryOf(text, changed = []) {
  let t = String(text || "").replace(/```[\s\S]*?(```|$)/g, " (code on screen) ").replace(/\s+/g, " ").trim();
  if (t.length > MAX_SUMMARY) t = `${t.slice(0, MAX_SUMMARY - 1)}…`;
  const files = changed.length ? ` Files changed: ${changed.slice(0, 8).map(base).join(", ")}${changed.length > 8 ? ` and ${changed.length - 8} more` : ""}.` : "";
  return (t || "Done.") + files;
}

class Bridge extends EventEmitter {
  constructor({ chat, tabId, log = () => {} } = {}) {
    super();
    Object.assign(this, { chat, tabId, log });
    this.jobId = 0; this.job = null; this.unwatch = null;
  }

  status() {
    const j = this.job;
    return j ? { running: true, step: j.step || "", changed: j.changed || [] } : { running: false, step: "", changed: [] };
  }

  start(task) {
    const jobId = ++this.jobId;
    if (!this.chat || !this.tabId) { setImmediate(() => this.emit("failed", { jobId, text: "There's no chat to run the job in." })); return jobId; }
    this.job = { jobId, task: String(task), step: "", changed: [], pending: new Set() };
    this.watch();
    this.log(`voice mode: job ${jobId} started in chat ${this.tabId}`);
    Promise.resolve(this.chat.sendText(this.tabId, String(task))).catch((e) => this.finish("failed", `The job couldn't start: ${e.message}`));
    return jobId;
  }

  followup(text) {
    if (!this.chat || !this.tabId) return;
    Promise.resolve(this.chat.sendText(this.tabId, String(text))).catch((e) => this.log(`voice mode: follow-up failed: ${e.message}`));
  }

  stop() {
    if (!this.job || !this.chat) return Promise.resolve({ changed: [] });
    this.job.stopping = true;
    this.chat.stop(this.tabId);
    return Promise.resolve({ changed: this.job.changed.slice() });
  }

  answer(id, allow) {
    if (!this.chat) return false;
    const ok = this.chat.answerPermission(this.tabId, id, !!allow);
    this.log(`voice mode: approval ${id} ${allow ? "allowed" : "refused"} by voice${ok ? "" : " (the card was already answered)"}`);
    return ok;
  }

  watch() {
    if (this.unwatch || !this.chat) return;
    this.unwatch = this.chat.observe(this.tabId, {
      step: (s) => {
        if (!this.job) return;
        this.job.step = stepWords(s);
        this.emit("progress", { jobId: this.job.jobId, text: this.job.step });
      },
      permission: (p) => {
        if (!this.job) return;
        this.job.pending.add(p.pid);
        this.emit("approval", { jobId: this.job.jobId, id: p.pid, question: questionFor(p.tool, p.input) });
      },
      permissionDone: (p) => {
        if (!this.job || !this.job.pending.has(p.pid)) return;
        this.job.pending.delete(p.pid);
        this.emit("approval_resolved", { jobId: this.job.jobId, id: p.pid });
      },
      replyDone: (r) => {
        if (!this.job) return;
        this.job.changed = r.changed || [];
        if (r.error === "stopped" || this.job.stopping) this.finish("stopped", `Stopped.${this.job.changed.length ? ` Already changed: ${this.job.changed.slice(0, 8).map(base).join(", ")}.` : " Nothing was changed."}`);
        else if (r.error) this.finish("failed", short(r.error, 300));
        else this.finish("done", summaryOf(r.text, this.job.changed));
      },
    });
  }

  finish(kind, text) {
    const j = this.job;
    if (!j) return;
    this.job = null;
    for (const id of j.pending) this.emit("approval_resolved", { jobId: j.jobId, id });
    this.log(`voice mode: job ${j.jobId} ${kind}`);
    this.emit(kind, { jobId: j.jobId, text, changed: j.changed });
  }

  dispose() { if (this.unwatch) this.unwatch(); this.unwatch = null; this.job = null; }
}

module.exports = { Bridge, questionFor, programsOf, stepWords, summaryOf };
