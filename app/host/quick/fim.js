// What the small model on this computer is asked for Tab completion (Qwen2.5-Coder, made to fill in the middle) and what of
// its answer is shown. Pure: no requests, no files.
const STOP = ["<|endoftext|>", "<|fim_pad|>", "<|file_sep|>", "<|fim_prefix|>", "<|fim_suffix|>", "<|fim_middle|>", "<|repo_name|>"];
const LINES = 8;
const HASH = /\.(py|pyi|pyw|sh|bash|zsh|fish|ksh|rb|ya?ml|toml|conf|cfg|ini|mk|cmake|r|pl|pm|jl|ex|exs|nix|tf|tfvars|hcl|ps1|psm1|graphql|gql|properties|service|awk|nim|editorconfig|gitignore|gitattributes|dockerignore|npmignore|npmrc)$|(^|\/)(Makefile|GNUmakefile|Dockerfile|Containerfile|CMakeLists\.txt|requirements[\w.-]*\.txt|Gemfile|Rakefile|Justfile)$|(^|\/)(Dockerfile|\.env)\.[\w.-]+$/i;
const HASH_FILE = /(^|\/)(Makefile|GNUmakefile|Dockerfile|Containerfile|Gemfile|Rakefile|Justfile)$/i;
const PROSE = /\.(md|mdx|txt|rst|adoc|html?|xml|svg|csv)$/i;

/** How a comment to the end of the line begins in this file, "" in prose. */
const marker = (path, before = "") => (HASH.test(path) ? "#" : PROSE.test(path) ? "" : /\.(sql|lua|hs|elm|ad[abs]|vhdl?)$/i.test(path) ? "--" : /\.(lisp|cljs?|el|scm|asm)$/i.test(path) ? ";" : /\.(tex|erl)$/i.test(path) ? "%" : /^#!/.test(before) ? "#" : "//");
const indentOf = (l) => l.length - l.trimStart().length;
const isComment = (line, m) => (!!m && (line.trim().startsWith(m) || (m === "//" && /^\s*(\/\*|\*(\s|$))/.test(line)))) || /^\s*<!--/.test(line);

/** Where the cursor is: the text before and after it on its line, whether more than one line belongs here, and whether he is
    writing a comment (note) or has just opened a docstring (doc: its quotes). */
function spot(path, before, after) {
  const line = before.slice(before.lastIndexOf("\n") + 1), end = after.indexOf("\n"), rest = end < 0 ? after : after.slice(0, end);
  const m = marker(path, before), note = isComment(line, m), q = /\.pyi?$/i.test(path) ? /^\s*[rRuU]?("""|''')$/.exec(line)?.[1] : "";
  const doc = q && before.split(q).length % 2 === 0 && (!rest.trim() || rest.trim() === q) ? q : "";
  const block = !!doc || (!rest.trim() && (!line.trim() || /([{:]|=>)\s*$/.test(line) || note));
  return { line, rest, block, m, note, doc };
}

/** The first line of a script: "#" goes on to "#!/bin/bash" there, and nowhere else. */
const top = (path, before) => before === "#" && /(^|\/)[^/.]+$|\.(py|pyw|sh|bash|zsh|fish|ksh|rb|pl|awk|jl|exs|r)$/i.test(path) && !HASH_FILE.test(path);
/** Only the sign of a comment stands there (or a title's in Markdown): with a space after it the model goes on in words. */
const bare = (at, path, before) => (at.note ? /^\s*(#+|\/\/+|--|;+|%+|\/\*\*?|<!--)\s*$/.test(at.line) : before === "#" && /\.mdx?$/i.test(path)) && !top(path, before);
const START = "The ";      // how a comment begins when the model has no words of its own for it

const CODE = /[;{]$|^(return|import|const|let|var|def|class|function|export|async|await|elif|print|echo|sudo|RUN|FROM|COPY|SELECT|INSERT|CREATE|UPDATE|DELETE|DROP|ALTER)\b(?!\s+(the|a|an|all|only)\b)|^from\s+\S+\s+import\b|^(if|for|while|with|else|try)\b.*:$|^[\w.$]+\(.*\)$|^[\w.$[\]]+\s*[-+*/]?=\s*\S|^[\w-]+:(\s*$|\s+\S+$)|^[\w.*-]+\/$/;
const EMPTY = /^[^\p{L}\p{N}]*$|^-\*-|^(coding|vim?|flake8|noqa|pylint|eslint|@\w+)\b|copyright|licen[cs]e|spdx|all rights reserved|this is a sample|autograd|\byour (solution|function|code)\b|https?:\/\/|^\d{4}[-/]\d|^[\w./-]+\.\w{1,5}$/iu;

/** What goes on in a comment: its words to the end of this line; when it is complete, the code it describes, from the next
    line on. Nothing when the answer is a formula (licence, coding, a file's name) or code where words belong. For the answers
    of both, the model on this computer and Claude. */
function words(s, { path, before, after }) {
  const at = spot(path, before, after);
  if (at.doc) {
    const l = s.split("\n").map((x) => x.trim()).find(Boolean)?.split(at.doc)[0].trim() || "";
    return !l || EMPTY.test(l) || /^(>>>|[:@]\w)/.test(l) ? "" : l + (at.rest.trim() || after.split(at.doc).length % 2 === 0 ? "" : at.doc);
  }
  if (at.line === "#" && s.startsWith("!") && !top(path, before)) return "";
  if (!at.note && bare(at, path, before)) return s.trim() ? ` ${s.trimStart()}` : "";
  if (!at.note) return s;
  const said = (x) => x.replace(/^\s*(#+|\/\/+|--+|;+|%+|\/?\*+|<!--)/, "").trim(), has = said(at.line); let l = s.split("\n")[0];
  if (!l.trim()) { const next = s.split("\n").find((x) => x.trim()) || ""; return !isComment(next, at.m) || CODE.test(has) || (isComment(before.split("\n").at(-2) || "", at.m) && !CODE.test(said(next))) ? s : ""; }      // one more comment follows only on several, code that is commented out only on such
  if (has && /\s$/.test(at.line)) l = l.trimStart();      // his space is there already
  if (/\*\/|-->/.test(at.rest)) l = l.replace(/\s*(\*\/|-->)\s*$/, "");
  if (!has) {
    l = l.replace(/^(\s*)(#+|\/\/+|--+|<!--)\s+/, "$1");      // the sign once more
    if (l.startsWith("!")) return l;
    if (!/\s$/.test(at.line)) l = ` ${l.trimStart()}`; else l = l.trimStart();
    if (CODE.test(l.trim()) || EMPTY.test(l.trim())) return "";
  }
  return has && /^\w*$/.test(has) && CODE.test(has + l) ? "" : l;
}

/** The files around come first, in a fixed order, so that the beginning stays the same while he types. */
function prompt({ project = "", path, top = "", before, after, others = [], start = "" }) {
  const around = `<|repo_name|>${project}\n${others.map((o) => `<|file_sep|>${o.path}\n${o.text}\n`).join("")}<|file_sep|>${path}\n`;
  return `${around}<|fim_prefix|>${top ? `${top}\n` : ""}${before}${bare(spot(path, before, after), path, before) && !/\s$/.test(before) ? " " : ""}${start}<|fim_suffix|>${after}<|fim_middle|>`;
}
const options = (block) => ({ temperature: 0, num_ctx: 4096, num_predict: block ? 64 : 32, stop: [...STOP, block ? "\n\n\n" : "\n"] });

/** The lines of a block that still belong to it; ended: what follows is something else. The last line may be half written. */
function blockOf(lines, at) {
  const empty = !at.line.trim(), base = empty ? at.line.length : indentOf(at.line);
  const out = [lines[0] || ""]; let real = !!out[0].trim();
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) { if (real && i < lines.length - 1) return { out, ended: true }; out.push(l); continue; }
    const under = indentOf(l) < base || (!empty && /([{:]|=>)\s*$/.test(at.line) && indentOf(l) <= base);
    if (real && under) { if (/^\s*[})\]]+[;,]?\s*$/.test(l) && indentOf(l) === base) out.push(l); return { out, ended: true }; }
    out.push(l); real = true;
    if (out.length >= LINES) return { out, ended: true };
  }
  return { out, ended: false };
}

/** Brackets of `text` outside strings: what stays open, and where it first closes something it didn't open. */
function brackets(text) {
  const open = [], extra = []; let q = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === "\\") i++; else if (c === q || (c === "\n" && q !== "`")) q = ""; }
    else if (c === '"' || c === "'" || c === "`") q = c;
    else if ("([{".includes(c)) open.push(c);
    else if (")]}".includes(c)) { if (open.length) open.pop(); else extra.push(i); }
  }
  return { open: open.length, extra };
}
/** Closes no more than is open before the cursor and not already closed after it. */
function balance(text, before, after) {
  const may = Math.max(0, brackets(before.slice(-1500)).open - brackets(after).extra.length), { extra } = brackets(text);
  return extra.length > may ? text.slice(0, extra[may]) : text;
}

/** The length limit broke it off: without its half line. When that is all there is, without the half word and without a list that goes on and on. */
function back(s) {
  const lines = s.split("\n"), half = lines.pop(); if (lines.some((l) => l.trim())) return lines.join("\n");
  const l = (half.includes(",") ? half.slice(0, half.lastIndexOf(",")) : half.replace(/[\s.([{]*[\p{L}\p{M}\p{N}_$]+$/u, "")).replace(/((?=\S*\s).{2,60}?)\1{2,}$/, "$1"), items = l.split(",");
  // size, size2, size3, size4: the same but for its number
  const bare = (x) => { const w = x.trim().replace(/\d+/g, ""); return /[a-z]/i.test(w) ? w : x; };
  let n = items.length - 1; while (n && bare(items[n]) === bare(items[n - 1])) n--;
  return [...lines, items.slice(0, items.length - n > 3 ? n + 1 : items.length).join(",")].join("\n");
}

/** The answer as it goes into the file, or "". cut: the length limit ended it. */
function tidy(raw, { path, before, after, start = "" }, cut) {
  const at = spot(path, before, after);
  if (at.doc) return words(String(raw || "").split(/<\|[a-z_]+\|>/)[0], { path, before, after });
  let s = (start + String(raw || "")).replace(/\r/g, "").split(/<\|[a-z_]+\|>/)[0]; if (cut) s = back(s);
  if (at.block) s = blockOf(s.split("\n"), at).out.join("\n"); else s = s.split("\n")[0];
  if (at.note || at.line === "#") s = words(s, { path, before, after });
  // the editor has set the indentation already
  if (at.line && !at.line.trim() && s.startsWith(at.line)) s = s.slice(at.line.length);
  let lines = s.split("\n");
  // what stands below the cursor is not written a second time
  const next = after.split("\n").slice(1).find((l) => l.trim());
  if (next && next.trim().length > 2) { const i = lines.findIndex((l, n) => (n > 0 || !at.line.trim()) && l.trim() === next.trim() && (n === 0 || indentOf(l) === indentOf(next))); if (i >= 0) lines = lines.slice(0, i); }
  // no chatter: a comment of its own is only wanted where he is writing one
  if (at.m && !at.note) { const i = lines.findIndex((l, n) => isComment(l, at.m) && (n > 0 || !at.line.trim())); if (i >= 0) lines = lines.slice(0, i); }
  // the same line over and over: the model goes in circles
  const c = lines.findIndex((l, i) => i > 1 && l.trim() && l === lines[i - 1] && l === lines[i - 2]); if (c >= 0) lines = lines.slice(0, c - 1);
  s = lines.join("\n");
  if (at.m && !at.block && s && !at.note) { const i = s.search(at.m === "#" ? /\s+#\s/ : at.m === "//" ? /\s+\/\/\s(?!\d)/ : /\s+--\s/); if (i > 0 && !brackets(s.slice(0, i)).open) s = s.slice(0, i); }
  s = balance(s, before, after);
  for (let k = Math.min(s.length, at.rest.length); k > 0; k--) if (s.endsWith(at.rest.slice(0, k))) { s = s.slice(0, s.length - k); break; }
  s = s.trimEnd();
  return s.trim() ? s : "";
}

/** While it streams: is there nothing more to wait for? late: the time for this key is nearly up. */
function enough(raw, o, late) {
  const at = spot(o.path, o.before, o.after), lines = `${o.start || ""}${raw}`.split("\n");
  if (at.note && !o.start && raw.length > 12 && lines[0].trim() && bare(at, o.path, o.before) && !words(raw, o)) return true;      // no words: asked again
  if (/<\|[a-z_]+\|>/.test(raw)) return true;
  if (!at.block) return lines.length > 1;
  if ((at.note || at.doc) && lines.slice(0, -1).some((l) => l.trim()) && (at.doc || lines[0].trim())) return true;      // its words are there
  if (blockOf(lines.slice(0, -1).concat(lines.at(-1).trim() ? [lines.at(-1)] : []), at).ended) return true;
  return late && raw.includes("\n") && !!tidy(whole(raw), o);
}
/** With the half line left off, when it was cut short. */
const whole = (raw) => raw.slice(0, raw.lastIndexOf("\n"));

/** Nothing came for a comment: what the model is given to begin with when it is asked once more, or "". Behind a sign alone the
    first word; behind a finished comment (its answer was the end of the line, often no more) the next line, where the code
    belongs that the comment describes, unless some stands there already. raw: what it wrote. */
function again(o, { text, raw }) {
  if (text !== "" || o.start) return "";
  const at = spot(o.path, o.before, o.after); if (!at.note) return "";
  if (bare(at, o.path, o.before)) return START;
  return at.m && at.line.trim().startsWith(at.m) && !String(raw).split("\n")[0].trim() && !at.rest.trim() && !(o.after.split("\n")[1] || "").trim() ? "\n" : "";
}

module.exports = { START, again, spot, prompt, options, tidy, words, enough, whole, brackets };
