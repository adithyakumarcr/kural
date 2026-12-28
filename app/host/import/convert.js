// A chat of 1.x (lib/chat/index.js wrote it) as the items of a chat of 2.0 (protocol/chat.mjs). Pure: no disk, no host.
// What 2.0 has no place for (permission cards, plans of parallel agents, pictures, blocks of a later version) is left out:
// a chat with a block nobody knows is still a chat.
const path = require("path");
const { Tally } = require("../claude/steps");

const one = (t) => String(t || "").replace(/\s+/g, " ").trim();
const list = (v) => (Array.isArray(v) ? v : []);
/** The words of a message. What was attached stands above it as chips, so it is left out at its start and end; inside a
 *  sentence only its name stays, or the sentence makes no sense. */
const inText = (c = {}) => c.kind === "shortcut" ? `/${c.name}` : c.kind === "quote" ? `"${c.label}"` : c.kind === "element" ? String(c.label || "") : path.basename(String(c.path || ""));
function textOf(segments) {
  const l = list(segments).filter((s) => s?.t === "text" || s?.ctx), words = (s) => (s.t === "text" ? !!String(s.v ?? "").trim() : s.ctx.kind === "shortcut");
  const from = l.findIndex(words), to = l.findLastIndex(words);
  return from < 0 ? "" : l.slice(from, to + 1).map((s) => (s.t === "text" ? String(s.v ?? "") : inText(s.ctx))).join("").trim();
}

/** where(file) -> "repo/path" for a file of the project that is there, else "". */
function chipsOf(m, where) {
  const out = [], seen = new Set(), add = (c) => { const k = `${c.k} ${c.t}`; if (c.t && !seen.has(k)) { seen.add(k); out.push(c); } };
  // A chip without a file opens a small window when clicked: it says why there is nothing more, instead of showing an empty one.
  const chip = (k, t, file, text) => { const p = file && where(file); return { k, t: one(t).slice(0, 120), ...(p ? { path: p } : {}), data: { text: String(text || "This came along by its name. Its content stayed in Kural 1.3.").slice(0, 8000) } }; };
  for (const c of [...list(m.segments).map((s) => s?.ctx).filter(Boolean), ...list(m.contexts)]) {
    const name = c.path ? path.basename(String(c.path)) : "";
    if (c.kind === "current") add(chip("file", name, c.path));
    else if (c.kind === "selection") add(chip("file", `${name} ${c.startLine}-${c.endLine}`, c.path, c.code));
    else if (c.kind === "file") add(chip("file", name, c.path));
    else if (c.kind === "quote") add(chip("text", c.label || "Quote", "", c.text));
    else if (c.kind === "element") add(chip("element", c.label || "Element", "", c.element?.note));
    else if (c.kind === "shortcut") add({ k: "shortcut", t: one(c.name).slice(0, 40), in: true, data: String(c.text || "") });
    else add(chip(String(c.kind || "file"), c.label || name || c.kind, ""));
  }
  for (const a of list(m.attachments)) add(chip(a.kind === "image" ? "picture" : "file", a.name, a.path));
  return out;
}

const DETAIL = (name, detail) => { const d = String(detail || ""); if (name === "Bash") return { command: d }; if (name === "Edit" || name === "Write") return { file_path: d.replace(/\s+\(\+\d+ [−-]\d+\)$/, "") }; if (name === "Read") return { file_path: d }; return {}; };

/** messages of a 1.x chat -> items of a 2.0 chat. o: {made: ms, where, id: () -> a new item id} */
function items(messages, o) {
  const out = [], where = o.where || (() => ""); let at = o.made || 0, me = null;
  const push = (item) => { out.push({ id: o.id(), at, ...item }); return out.at(-1); };
  const answered = (b) => {
    const qs = list(b.questions).filter((q) => q?.question).map((q) => ({ q: String(q.question), head: String(q.header || ""), many: !!q.multiSelect, opts: list(q.options).map((x) => ({ t: String(x?.label ?? x), s: String(x?.description || "") })) }));
    if (!qs.length) return;
    const got = b.answers && typeof b.answers === "object" ? Object.values(b.answers).map((v) => [v].flat().join(", ")).filter(Boolean).join("; ") : "";
    push({ k: "ask", what: "question", t: qs.length === 1 ? qs[0].q : `${qs.length} questions`, qs, buttons: [], ...(got ? { done: got } : { off: true }) });
  };
  const all = list(messages).filter((m) => m && typeof m === "object");
  for (const [n, m] of all.entries()) {
    // 1.x has a time only on answers: a message was sent when its answer began
    at = m.t0 || m.at || (m.role === "user" && all[n + 1]?.t0) || at;
    if (m.role === "user") {
      const chips = chipsOf(m, where), t = textOf(m.segments) || one(m.sentText).slice(0, 2000);
      if (t || chips.length) me = push({ k: "me", t, chips });
      continue;
    }
    if (m.role !== "assistant") continue;
    let tally = null, thought = 0, changed = new Set(); const start = out.length;
    const flush = () => {
      if (!tally && !thought) return;
      const words = tally?.words() || "", more = tally ? tally.more() : {}, w = [...changed].map(where).filter(Boolean); changed = new Set();
      const f = list(more.f).map(where).filter(Boolean), think = thought ? `Thought for ${Math.max(1, Math.round(thought / 1000))} s` : "";
      const t = [words, words ? think.toLowerCase() : think].filter(Boolean).join(", ");
      if (t) push({ k: "step", t, now: "", f, ...(w.length ? { w } : {}), ...(more.cmds ? { cmds: more.cmds } : {}) });
      tally = null; thought = 0;
    };
    const tool = (b) => { const input = DETAIL(b.name, b.detail), file = input.file_path || ""; tally ||= new Tally(); if (b.name === "Bash") tally.ran(input.command, ""); else tally.add(b.name, input, file); if (/^(Edit|Write)$/.test(b.name) && file) changed.add(file); };
    for (const b of list(m.blocks)) {
      try {
        if (b.k === "text") { if (one(b.text)) { flush(); push({ k: "ans", t: String(b.text), at: (m.t0 || at) + (m.ms || 0) }); } }
        else if (b.k === "think") thought += b.ms || 1;
        else if (b.k === "tool") tool(b);
        else if (b.k === "agent") for (const s of list(b.steps)) { if (s?.k === "tool") tool(s); }
        else if (b.k === "question") { flush(); answered(b); }
        else if (b.k === "steer") { flush(); const chips = chipsOf(b, where), t = textOf(b.segments); if (t || chips.length) push({ k: "me", t, chips, joined: true }); }
      } catch { /* one block that is not what it says: the others go on */ }
    }
    for (const c of list(m.changes)) if (c?.file) changed.add(c.file);
    flush();
    // Files it changed stand in the answer's last step, not in a "files" item: that one has Undo, and 1.x keeps the old versions.
    const rest = [...changed].map(where).filter(Boolean); if (rest.length) {
      const mine = out.slice(start), step = mine.findLast((i) => i.k === "step"), said = new Set(mine.flatMap((i) => i.w || [])), w = rest.filter((f) => !said.has(f));
      if (w.length && step) step.w = [...(step.w || []), ...w]; else if (w.length) push({ k: "step", t: w.length === 1 ? "Changed 1 file" : `Changed ${w.length} files`, now: "", f: [], w });
    }
    const error = typeof m.error === "string" ? m.error : "";
    if (error) push({ k: "line", t: error === "stopped" ? "The answer was stopped." : `The answer ended with an error: ${one(error === "login" ? "not signed in" : error).slice(0, 200)}` });
    if (me && m.ms) me.spent = (me.spent || 0) + m.ms;
  }
  return out;
}

const MODE = { agent: "agent", plan: "plan", ask: "plan", debug: "agent", auto: "agent" };     // nothing starts in Auto
/** Which AI a chat of 1.x was on: claude | codex | agy | gemini | ollama. */
const aiOf = (chat) => /^(codex|agy|gemini|ollama):/.exec(chat.model || "")?.[1] || chat.engine || "claude", isClaude = (chat) => aiOf(chat) === "claude";
/** Claude's model names of 2.0; "" = its own default. Another AI's chat goes on with that default, one of ChatGPT stays there when Kural 2 has it:
 *  gpt = its models here (state.ais), his own of 1.3 or else the usual one. */
const model = (m, gpt = []) => (gpt.length ? (gpt.find((x) => x.id === m) || gpt[0]).id : /^(codex|agy|gemini|ollama):/.test(m || "") ? "" : /(opus|sonnet|haiku|fable)/.exec(m || "")?.[1] || "");

module.exports = { items, textOf, model, aiOf, isClaude, MODE };
