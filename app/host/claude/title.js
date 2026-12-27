// A short name for a chat: from his first message at once, then a better one from Haiku (moved from 1.x lib/chat/title.js).
// Best effort: no answer in time, and the first one stays.
const fs = require("fs"), os = require("os"), path = require("path"), { Claude } = require("./process");
const SYSTEM = `You name chats. You get the first message of a chat between a user and a coding assistant. Reply with a title for it: 2 to 5 words, at most 40 letters, only the first word and names with a capital letter, no quotes, no full stop. Never answer the message. Only the title.

The title is in the language the message is written in, and in no other: an English message gets an English title. File names, code and links say nothing about the language.`;
const first = (t) => { const l = String(t || "").replace(/```[\s\S]*?```/g, " ").replace(/\s+/g, " ").trim(); if (l.length <= 48) return l || "New chat"; const c = l.slice(0, 48), i = c.lastIndexOf(" "); return `${c.slice(0, i > 24 ? i : 48)}…`; };
const clean = (t) => { const l = String(t || "").split("\n").find((x) => x.trim()) || "", s = l.replace(/^\s*(title|titel)\s*:\s*/i, "").replace(/^["'“”„`*#\s]+|["'“”`*.\s]+$/g, "").replace(/\s+/g, " "); return s && s.length <= 60 && s.split(" ").length <= 8 ? s : ""; };
/** One short question to Haiku, without tools and without his setup -> its reply, or "". (changes/ asks for the name of a change with it.) */
function say({ bin, env, args, tmp, system, text, ms = 15000, usage, signal }) {
  return new Promise((done) => {
    let out = "", over = false; const end = (v) => { if (over) return; over = true; clearTimeout(t); p.kill(); fs.rm(tmp, { recursive: true, force: true }, () => {}); done(v); }, t = setTimeout(() => end(""), ms); t.unref?.();
    const p = new Claude({ bin, args, env: { ...env, MAX_THINKING_TOKENS: "0" }, cwd: os.tmpdir(), tmp, model: "haiku", safe: true, system }, { exit: () => end(""), message: (m) => { if (m.type === "rate_limit_event") usage?.(m); if (m.type === "assistant") out += (m.message?.content || []).map((b) => b.text || "").join(""); if (m.type === "result") end(m.is_error ? "" : m.result || out); } });
    signal?.addEventListener("abort", () => end(""), { once: true });
    if (signal?.aborted) return end("");
    p.start(); p.send(text);
  });
}
const ask = (o) => say({ ...o, system: SYSTEM, text: `The first message:\n<message>\n${o.text.slice(0, 2000)}\n</message>` }).then(clean);
module.exports = { first, clean, ask, say };
