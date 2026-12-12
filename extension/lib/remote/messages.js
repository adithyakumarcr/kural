// Every sentence Kural Remote sends to the phone (no vscode). Fixed words with a few fields: Kural's own numbers and
// words, names that passed filter.name, and free text that passed filter.check. Nothing else builds text for Telegram.
// The finished message is checked whole once more; if anything fails, the same kind is built again without its fields,
// so what goes out always passes. No emoji.

const filter = require("./filter");

const MAX = 800;

// Durations: "40 s", "6 min", "2 h 10 min".
function duration(ms) {
  const s = Math.max(0, Math.round(Number(ms) / 1000) || 0);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
const count = (n, one, many) => { const k = Math.max(0, Math.floor(Number(n) || 0)); return `${k} ${k === 1 ? one : many}`; };

// The last step of a working chat, from its tool's name, in fixed words.
function step(tool) {
  const t = String(tool || "");
  if (/^(Read|Grep|Glob|LS)$/.test(t)) return "reading files";
  if (/^(Edit|Write|NotebookEdit|MultiEdit)$/.test(t)) return "changing files";
  if (t === "Bash") return "running a command";
  if (/^Web(Search|Fetch)$/.test(t)) return "searching the web";
  if (/^mcp__kural_browser__/.test(t)) return "using the browser";
  if (/^mcp__device__/.test(t)) return "working on a device";
  if (/^mcp__/.test(t)) return "using a connector";
  if (/^(Task|Agent)$/.test(t)) return "working with agents";
  return "working";
}

const STOPPED_WHY = {
  lock: "Locked: Kural Remote is off.",
  codes: "Too many wrong codes: Kural Remote is off.",
  token: "Telegram refused the bot's token: Kural Remote is off.",
  conflict: "Someone else is using this bot's token: Kural Remote is off.",
  tampered: "Kural Remote's settings changed outside Kural: Kural Remote is off.",
  other: "Kural Remote is off.",
};
const NEEDS = { permission: "an approval", plan: "a plan to look at", login: "a login", other: "something" };
const ERRORS = {
  login: "Stopped: the AI isn't logged in. Log in at the computer.",
  limit: "Stopped: the AI reached its usage limit. It can carry on once the limit resets.",
  other: "Stopped with an error. Details are in Kural.",
};
const NOT_READY = {
  untrusted: "Kural can't take requests right now: the project's folder isn't trusted.",
  setup: "Kural can't take requests right now: no AI is set up.",
  other: "Kural can't take requests right now. Check Kural at the computer.",
};

// The chat's state in words: idle, working (how long, last step), or waiting for you.
function stateLine(st) {
  if (!st || st.state === "idle" || !st.state) return "Idle.";
  if (st.state === "waiting") return "Waiting for you: a question or an approval.";
  const since = st.since ? `, ${duration(Date.now() - st.since)}` : "";
  return `Working${since}. Last step: ${step(st.tool)}.`;
}

const quote = (t, max = 200) => { const c = filter.check(t, { max }); return c.ok ? `\n"${c.text}"` : ""; };

// kind → (data) → { text, buttons? }. data's fields are already safe (built by say()).
const BUILD = {
  hello: (d) => {
    const project = d.project ? `Project: ${d.project}${d.branch ? ` (branch ${d.branch})` : ""}.` : "No project is open.";
    const lock = d.unlockedHours > 0 ? `Unlocked for ${d.unlockedHours} more ${d.unlockedHours === 1 ? "hour" : "hours"}.` : "Locked: send /unlock and your 6-digit code.";
    return { text: `${d.bot || "Kural Remote"}\nKural is running. ${project}\n${stateLine(d.status)} ${lock}` };
  },
  locked: () => ({ text: "Locked. Send /unlock and your 6-digit code first." }),
  unlocked: (d) => ({ text: `Unlocked for ${d.hours || 48} hours.` }),
  badCode: (d) => ({ text: `That code didn't work. ${count(d.left, "try", "tries")} left before Kural Remote turns off.` }),
  turnedOff: (d) => ({ text: `${STOPPED_WHY[d.why] || STOPPED_WHY.other} Turn it on again at the computer.` }),
  confirmStart: (d) => ({ text: `Start this in ${d.project || "the project"}?${quote(d.request)}`, buttons: d.keys ? [[{ label: "Start", key: d.keys.yes }, { label: "Cancel", key: d.keys.no }]] : undefined }),
  confirmAdd: (d) => ({ text: `Add this to the running request?${quote(d.request)}`, buttons: d.keys ? [[{ label: "Add", key: d.keys.yes }, { label: "Cancel", key: d.keys.no }]] : undefined }),
  started: () => ({ text: "Started. I'll message you when it's done or needs you." }),
  added: () => ({ text: "Added. It's taken in at the next step." }),
  cancelled: () => ({ text: "Cancelled. Nothing was sent." }),
  done: (d) => {
    const files = d.changes ? `${count(d.changes, "file", "files")} changed` : "No files changed";
    const commands = d.commands ? `, ${count(d.commands, "command", "commands")} run` : "";
    return { text: `Done in ${duration(d.ms)}. ${files}${commands}.\n${d.line || "Details are in Kural."}` };
  },
  question: (d) => ({ text: `Question: ${d.question}`, buttons: (d.options || []).map((o, i) => [{ label: o, key: d.keys[i] }]) }),
  questionInKural: () => ({ text: "A question is waiting in Kural. Answer it at the computer." }),
  needsYou: (d) => ({ text: `Waiting for you at the computer: ${NEEDS[d.what] || NEEDS.other} in Kural.` }),
  error: (d) => ({ text: ERRORS[d.category] || ERRORS.other }),
  stopped: () => ({ text: "Stopped." }),
  nothingRunning: () => ({ text: "Nothing is running." }),
  stoppedAtComputer: () => ({ text: "Stopped at the computer." }),
  restarted: () => ({ text: "Kural restarted, so the request from your phone stopped. Send it again to carry on." }),
  stale: () => ({ text: "I was offline when you sent that. Send it again if you still want it." }),
  expired: () => ({ text: "That button has expired." }),
  answerSent: () => ({ text: "Answer sent." }),
  answeredAtComputer: () => ({ text: "Answered at the computer." }),
  unknown: () => ({ text: "I don't know that one. Send /status, /new, /stop, /unlock or /lock, or just write your request." }),
  tooLong: () => ({ text: "That's too long for one request: keep it under 4,000 characters." }),
  notReady: (d) => ({ text: NOT_READY[d.why] || NOT_READY.other }),
  newChat: () => ({ text: "The next request starts a new chat." }),
  paired: () => ({ text: "Paired. Finish the setup at the computer." }),
  connected: (d) => ({ text: `${d.bot || "Kural Remote"} is connected. Send hi to see what it's doing.` }),
};
const KINDS = Object.keys(BUILD);
// Kinds that make a sound on the phone; everything else arrives silently.
const LOUD = new Set(["done", "question", "questionInKural", "needsYou", "error", "turnedOff"]);

// Fields made safe: numbers as numbers, names through filter.name, free text through the filter.
function clean(kind, data = {}) {
  const d = {};
  const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  if (data.bot) d.bot = filter.name(data.bot);
  if (data.project) d.project = filter.name(data.project);
  if (data.branch) d.branch = filter.name(data.branch, { slash: true });
  for (const k of ["hours", "left", "ms", "changes", "commands", "unlockedHours"]) if (data[k] != null) d[k] = num(data[k]);
  for (const k of ["why", "what", "category"]) if (typeof data[k] === "string") d[k] = data[k];
  if (data.status && typeof data.status === "object") d.status = { state: String(data.status.state || "idle"), since: num(data.status.since), tool: String(data.status.tool || "") };
  if (data.request) d.request = String(data.request);
  if (data.keys) d.keys = data.keys;
  let why = null;
  if (kind === "done" && data.line != null) {
    const c = typeof data.line === "object" ? data.line : filter.check(data.line);
    if (c.ok) d.line = filter.cut(c.text, 300); else why = c.why;
  }
  if (kind === "question") {
    const q = filter.check(data.question, { max: 300 });
    const opts = Array.isArray(data.options) ? data.options : [];
    const checked = opts.map((o) => filter.check(o, { max: 60 }));
    const keys = Array.isArray(data.keys) ? data.keys : [];
    if (!q.ok || opts.length > 6 || checked.some((c) => !c.ok) || keys.length < opts.length) {
      return { kind: "questionInKural", d: {}, why: !q.ok ? q.why : (checked.find((c) => !c.ok) || {}).why || "options" };
    }
    d.question = q.text; d.options = checked.map((c) => c.text); d.keys = keys;
  }
  return { kind, d, why };
}

// → { kind, text, sound, buttons, why }. buttons: rows of [{ label, key }]. why: what the filter replaced, if anything.
function say(kind, data = {}) {
  if (!BUILD[kind]) throw new Error(`messages: unknown kind ${kind}`);
  const c = clean(kind, data);
  let out = BUILD[c.kind](c.d);
  let why = c.why;
  let whole = filter.check(out.text, { max: MAX });
  // (Hello and the like are mostly fixed; if a field still trips the whole check, build it without fields.)
  if (!whole.ok || whole.text !== out.text.trim()) {
    why = why || whole.why || "length";
    out = BUILD[c.kind](c.kind === "question" ? c.d : { keys: c.d.keys });
    whole = filter.check(out.text, { max: MAX });
    if (!whole.ok) { out = BUILD.questionInKural(); whole = { ok: true, text: out.text }; }
  }
  return { kind: c.kind, text: whole.text, sound: LOUD.has(c.kind), buttons: out.buttons && out.buttons.length ? out.buttons : undefined, why: why || undefined };
}

module.exports = { say, step, duration, KINDS, LOUD, MAX };
