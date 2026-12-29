// What the talker knows when it answers: where they are, the open file around the cursor, and what the chat in front of them said and does.
// Everything here is put together at once, from what Kural holds anyway: the first word of an answer waits for it. Secret files stay out, and
// what looks like a key is taken out of the rest (safe.js). Text from files and chats is fenced: it can't write a mark of the talker.
const { safe, programs } = require("./safe");
const AROUND = 30, LINE = 160, TOLD = 700, BEFORE = 4;
const fence = (t) => String(t ?? "").replace(/<(?=\s*\/?\s*(?:work|stop|window|answer|nothing|said|screen|chat|conversation|finished)\b)/gi, "‹"), one = (t, n) => { const s = String(t ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

/** can: {page(), project(id) -> name, editor(project) -> {path, line} | null, text(project, path) -> its text, "" when it may not be seen, chat(id) -> the chat} */
module.exports = (can) => function sees({ chat, project }) {
  const out = [], name = project ? can.project(project) : "", e = project ? can.editor(project) : null, c = chat ? can.chat(chat) : null;
  out.push(`They look at: ${can.page()}${name ? `, project ${one(name, 60)}` : ", no project is open"}.`);
  if (e?.path) {
    const l = (can.text(project, e.path) || "").split("\n"), at = Math.max(1, e.line || 1), from = Math.max(1, at - AROUND), to = Math.min(l.length, at + AROUND);
    out.push(`Open file: ${e.path}${e.line ? `, cursor at line ${e.line}` : ""}.`); if (l.length > 1 || l[0]) out.push(`Lines ${from} to ${to} of ${l.length}:`, ...l.slice(from - 1, to).map((x, i) => `${from + i} ${x.slice(0, LINE)}`));
  }
  const s = `<screen>\n${fence(safe(out.join("\n")))}\n</screen>`; if (!c) return `${s}\n<chat>No chat is open yet. Work you hand over starts one.</chat>`;
  const k = [`The chat "${one(c.title, 80)}"${c.mode === "plan" ? " (it only plans, it leaves the code as it is)" : ""} ${c.status === "run" ? `works now${c.sub ? `: ${one(c.sub, 120)}` : ""}` : c.status === "ask" ? "waits for them: a card is open" : "is idle"}.`];
  const step = c.status !== "idle" && c.items.findLast((i) => i.k === "step"); if (step) k.push(`Its last step: ${one(step.now || step.t, 160)}.`);
  const term = c.items.findLast((i) => i.k === "term"); if (term && c.items.indexOf(term) > c.items.findLastIndex((i) => i.k === "me")) k.push(`Last command: ${programs(term.cmd) || "a command"}, ${{ run: "still running", ok: "it worked", err: "it failed", stopped: "stopped" }[term.state] || term.state}.${term.out?.length ? ` Its last lines: ${one(term.out.slice(-6).join(" / "), 500)}` : ""}`);
  const card = c.items.findLast((i) => i.k === "ask" && !i.done && !i.off); if (card) k.push(`The card that waits: ${one([card.t, card.s].filter(Boolean).join(" "), 240)}${card.qs?.length ? ` Its choices: ${card.qs[0].opts.map((o) => one(o.t, 60)).join("; ")}.` : ""}`);
  const files = [...new Set(c.items.filter((i) => i.k === "files" && !i.undone && !i.own).flatMap((i) => (i.f || []).map((f) => f[0])))]; if (files.length) k.push(`Files it changed: ${files.slice(-12).join(", ")}${files.length > 12 ? ` and ${files.length - 12} more` : ""}.`);
  const said = c.items.filter((i) => (i.k === "me" || i.k === "ans") && i.t).slice(-BEFORE); if (said.length) k.push("What was written there last:", ...said.map((i) => `${i.k === "me" ? "User" : "Claude"}: ${one(i.t, i.k === "me" ? 300 : TOLD)}`));
  return `${s}\n<chat>\n${fence(safe(k.join("\n")))}\n</chat>`;
};
Object.assign(module.exports, { fence, one });
