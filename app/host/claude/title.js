// A short name for a chat: from his first message at once, then a better one from Haiku (moved from 1.x lib/chat/title.js).
// Best effort: no answer in time, and the first one stays.
const fs = require("fs"), os = require("os"), path = require("path"), { Claude } = require("./process");
const SYSTEM = `You name chats. You get the first message of a chat between a user and a coding assistant. Reply with a title for it: 2 to 5 words, at most 40 letters, written like a sentence and not like a headline ("Gas flow before the arc", never "Gas Flow Before the Arc"), no quotes, no full stop. Never answer the message. Only the title.

The title is in the language the message is written in, and in no other: an English message gets an English title. File names, code and links say nothing about the language.`;
const first = (t) => { const l = String(t || "").replace(/```[\s\S]*?```/g, " ").replace(/\s+/g, " ").trim(); if (l.length <= 48) return l || "New chat"; const c = l.slice(0, 48), i = c.lastIndexOf(" "); return `${c.slice(0, i > 24 ? i : 48)}…`; };
const clean = (t) => { const l = String(t || "").split("\n").find((x) => x.trim()) || "", s = l.replace(/^\s*(title|titel)\s*:\s*/i, "").replace(/^["'“”„`*#\s]+|["'“”`*.\s]+$/g, "").replace(/\s+/g, " "); return s && s.length <= 60 && s.split(" ").length <= 8 ? s : ""; };
/** "Gas Flow Before the Arc" is a headline: the light model writes them whatever it is told. Only names keep their capital: what he wrote with one, and what isn't just a word (PLC, main.py). Not in German, where nouns have one. */
const GERMAN = /[äöüß]|(?<!\p{L})(der|die|das|den|dem|ein|eine|einen|und|ist|sind|nicht|mit|für|wie|was|bitte|ich|mir|kannst|mach|mache)(?!\p{L})/iu;
function calm(t, said = "") {
  const as = new Map((String(said).match(/[\p{L}\p{N}_-]*(?:[._]|\d)[\p{L}\p{N}._-]*[\p{L}\p{N}]/gu) || []).map((x) => [x.toLowerCase(), x])); t = t.replace(/[\p{L}\p{N}._-]*[\p{L}\p{N}]/gu, (x) => as.get(x.toLowerCase()) || x);      // a file keeps its name
  const w = t.split(" "), word = (x) => /^\p{Lu}\p{Ll}+[,:]?$/u.test(x), low = w.slice(1).filter((x) => /^\p{Ll}{5,}$/u.test(x)); if (low.length || w.slice(1).filter(word).length < 2 || GERMAN.test(said) || GERMAN.test(t)) return t;
  const names = new Set([...String(said).matchAll(/(?<=[\p{L}\d,;)] )\p{Lu}\p{Ll}+/gu)].map((m) => m[0])); return w.map((x, i) => (i && word(x) && !names.has(x.replace(/[,:]$/, "")) ? x.toLowerCase() : x)).join(" ");
}
/** One short question to Haiku, without tools and without his setup -> its reply, or "". (changes/ asks for the name of a change with it.) */
function say({ bin, env, args, tmp, system, text, ms = 15000, usage, signal, retry }) {
  return new Promise((done) => {
    let out = "", over = false; const end = (v) => { if (over) return; over = true; clearTimeout(t); p.kill(); fs.rm(tmp, { recursive: true, force: true }, () => {}); done(v); }, t = setTimeout(() => end(""), ms); t.unref?.();
    const p = new Claude({ bin, args, env: { ...env, MAX_THINKING_TOKENS: "0" }, cwd: os.tmpdir(), tmp, model: "haiku", safe: true, system }, { exit: () => end(""), message: (m) => { if (m.type === "rate_limit_event") usage?.(m); if (m.subtype === "api_retry" && retry?.(m)) end(""); if (m.type === "assistant") out += (m.message?.content || []).map((b) => b.text || "").join(""); if (m.type === "result") end(m.is_error ? "" : m.result || out); } });
    signal?.addEventListener("abort", () => end(""), { once: true });
    if (signal?.aborted) return end("");
    p.start(); p.send(text);
  });
}
const ask = (o) => say({ ...o, system: SYSTEM, text: `The first message:\n<message>\n${o.text.slice(0, 2000)}\n</message>` }).then(clean).then((t) => calm(t, o.text));
module.exports = { first, clean, calm, ask, say };
