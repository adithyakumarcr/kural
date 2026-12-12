// Kural Remote's filter (no vscode): free text that goes to the phone (the AI's "done" line, its question and options,
// a project's or branch's name) is sent only when nothing in it looks like code, a path, a web address, a stack trace,
// a key or a hidden character. Anything that does is replaced by a fixed sentence (messages.js), and the audit log says
// why. It guards against accidents, not against someone who asks the AI to spell a secret out in words.
// Spec: docs/superpowers/specs/2026-12-12-kural-remote-design.md ("The filter").

const { plainLine } = require("../chat/notify");

// Each rule: [reason, pattern]. Checked in this order; the first that matches is the reason. (Traces come before code:
// their lines are indented too.)
const RULES = [
  // Control characters (a newline is fine) and the marks that turn text around or hide it.
  ["control", /[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/],
  // A diff's headers.
  ["diff", /(^|\n)\s*(@@ -?\d|\+\+\+ |--- [ab/]|diff --git)/],
  // Stack traces: Node, Python, Rust, Java, Go.
  ["trace", new RegExp([
    /\bat\s+\S+\s+\([^)]*:\d+(:\d+)?\)/.source,          // at fn (file.js:12:5)
    /\bat\s+[^\s()]+:\d+:\d+/.source,                       // at file.js:12:5
    /Traceback \(most recent call last\)/.source,
    /\bFile "[^"]+", line \d+/.source,
    /\bpanicked at\b/.source,
    /\bat\s+[\w$.]+\([\w$]+\.(java|kt|scala):\d+\)/.source,
    /Exception in thread "/.source,
    /\bgoroutine \d+ \[/.source,
  ].join("|"))],
  // Code: a fence, or a block indented by four spaces or a tab.
  ["code", /```|~~~|(^|\n)( {4,}|\t)\S/],
  // Paths: absolute (two parts or more), from home, relative with ./ or ../, Windows, a share, file://, and a relative
  // path to a file ("lib/remote/filter.js"). A file's name alone ("filter.js") is fine.
  ["path", new RegExp([
    /\bfile:\/\//.source,
    /(^|[\s(["'=:,;])\/[\w.@+-]+\/[\w.@+-]/.source,
    /(^|[\s(["'=:,;])~[\w.-]*\//.source,
    /(^|[\s(["'=:,;])\.{1,2}[\\/]/.source,
    /\$\{?HOME\}?[\\/]/.source,
    /\b[A-Za-z]:\\/.source,
    /\\\\[\w.$-]+\\/.source,
    /(^|[\s(["'=:,;])[\w.@-]+(\/[\w.@-]+)+\.[A-Za-z0-9]{1,8}\b/.source,
    /(^|[\s(["'=:,;])[\w.@-]+\/[\w.@-]+\/[\w.@-]+/.source,
  ].join("|"))],
  // Web addresses: any scheme, www., Telegram links, a bare domain (an e-mail address too). Telegram turns these into
  // links; a tricked AI could put your project's data into one.
  ["link", new RegExp([
    /\b[a-z][a-z0-9+.-]{1,15}:\/\//.source,
    /\b(mailto|tg|data|javascript|vbscript):/.source,
    /\bwww\./.source,
    /\bt\.me\b/.source,
    /\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.(com|net|org|io|dev|app|ai|co|me|info|xyz|ru|cn|de|uk|in|us|tk|top|site|online|link|ly|gg|sh|so|to|cc|biz|eu|fr|nl|ch|at|be|it|es|pl|se|no|fi|jp|kr|tv|fm|am|ws|cloud|tech|page|run|works|zip|mov)\b(?![\w-])/.source,
  ].join("|"), "i")],
  // Keys and tokens: well-known prefixes, PEM blocks, JWTs, Telegram bot tokens, long hex or base64.
  ["secret", new RegExp([
    /\bsk-[A-Za-z0-9_-]{12,}/.source,
    /\bgh[opsur]_[A-Za-z0-9]{20,}/.source,
    /\bgithub_pat_[A-Za-z0-9_]{20,}/.source,
    /\bA(KIA|SIA)[0-9A-Z]{16}\b/.source,
    /\bAIza[0-9A-Za-z_-]{30,}/.source,
    /\bxox[abposr]-[A-Za-z0-9-]{8,}/.source,
    /\bglpat-[A-Za-z0-9_-]{16,}/.source,
    /\bnpm_[A-Za-z0-9]{30,}/.source,
    /-----BEGIN [A-Z ]*-----/.source,
    /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/.source,
    /\b\d{6,12}:[A-Za-z0-9_-]{30,}/.source,
    /\b[0-9a-fA-F]{32,}\b/.source,
    /[A-Za-z0-9+/_-]{40,}={0,2}/.source,
  ].join("|"))],
];

// Cut at a word, with an ellipsis, at most max characters.
function cut(text, max) {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1), space = head.lastIndexOf(" ");
  return (space > max * 0.6 ? head.slice(0, space) : head).trimEnd() + "…";
}

// → { ok: true, text } | { ok: false, why }. The whole text is checked first, then cut to max.
function check(text, { max = 300 } = {}) {
  const s = String(text == null ? "" : text).trim();
  if (!s) return { ok: false, why: "empty" };
  for (const [why, re] of RULES) if (re.test(s)) return { ok: false, why };
  return { ok: true, text: cut(s, max) };
}

// An answer's first plain sentence ("Added exponential backoff to the reconnect."), checked. Code blocks aren't the line;
// a paragraph that is itself indented code is refused. Kural's own lead words ("Done:", "In short:") are dropped: the
// phone's message already says it's done.
function line(markdown, max = 300) {
  const text = String(markdown || "").replace(/```[\s\S]*?(```|$)/g, "\n\n").replace(/~~~[\s\S]*?(~~~|$)/g, "\n\n");
  const para = text.split(/\n\s*\n/).find((p) => p.trim() && !/^\s*#+\s/.test(p)) || "";
  if (/(^|\n)( {4,}|\t)\S/.test(para)) return { ok: false, why: "code" };
  // (Look at the raw paragraph too: plainLine turns a link into its words and drops the address, which is fine to send,
  // but a bare address or a path stays and is caught below.)
  const plain = plainLine(para, Math.max(max * 2, 400)).replace(/^(done|goal|in short|summary|result)\s*:\s*/i, "");
  return check(plain, { max });
}

// A name for a message: a project's folder, a branch, a bot, a person. Letters, digits, spaces and ._'()- (a branch
// may also have /), 1 to 60 characters. Anything else: null (the message uses a neutral word instead).
function name(text, { slash = false } = {}) {
  const s = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  if (!s || s.length > 60) return null;
  if (!(slash ? /^[\p{L}\p{N} ._'()/-]+$/u : /^[\p{L}\p{N} ._'()-]+$/u).test(s)) return null;
  return check(s, { max: 60 }).ok ? s : null;
}

module.exports = { check, line, name, cut, RULES };
