// What the small model on this computer is asked for Tab completion (Qwen2.5-Coder, made to fill in the middle) and what of
// its answer is shown. Pure: no requests, no files.
const STOP = ["<|endoftext|>", "<|fim_pad|>", "<|file_sep|>", "<|fim_prefix|>", "<|fim_suffix|>", "<|fim_middle|>", "<|repo_name|>"];
const LINES = 8;
const HASH = /\.(py|pyi|pyw|sh|bash|zsh|fish|ksh|rb|ya?ml|toml|conf|cfg|ini|mk|cmake|r|pl|pm|jl|ex|exs|nix|tf|tfvars|hcl|ps1|psm1|graphql|gql|properties|service|awk|nim|editorconfig|gitignore|gitattributes|dockerignore|npmignore|npmrc)$|(^|\/)(Makefile|GNUmakefile|Dockerfile|Containerfile|CMakeLists\.txt|requirements[\w.-]*\.txt|Gemfile|Rakefile|Justfile)$|(^|\/)(Dockerfile|\.env)\.[\w.-]+$/i;
const HASH_FILE = /(^|\/)(Makefile|GNUmakefile|Dockerfile|Containerfile|Gemfile|Rakefile|Justfile)$/i;
const PROSE = /\.(md|mdx|markdown|txt|rst|adoc|html?|xml|svg|csv)$/i, MARKDOWN = /\.(md|mdx|markdown)$/i;

/** The language of the block of code (```) in a Markdown file that the cursor is in; "" outside of one. */
function fence(path, before) {
  if (!MARKDOWN.test(path)) return "";
  const marks = before.slice(0, before.lastIndexOf("\n") + 1).match(/^\s*(`{3}|~{3}).*$/gm) || [], tag = /^\s*(?:`{3}|~{3})\s*([\w+#-]+)/.exec(marks.at(-1) || "")?.[1].toLowerCase();
  return tag || (marks.length % 2 ? "text" : "");
}
const HASH_TAG = /^(python3?|shell|console|ruby|powershell|dockerfile|makefile|make|perl|env|text|txt)$/;
/** How a comment to the end of the line begins in this file, "" in prose. */
const marker = (path, before = "") => (MARKDOWN.test(path) && fence(path, before) ? (HASH_TAG.test(fence(path, before)) ? "#" : marker(`a.${fence(path, before)}`)) : HASH.test(path) ? "#" : PROSE.test(path) ? "" : /\.(sql|lua|hs|elm|ad[abs]|vhdl?)$/i.test(path) ? "--" : /\.(lisp|cljs?|el|scm|asm)$/i.test(path) ? ";" : /\.(tex|erl)$/i.test(path) ? "%" : /^#!/.test(before) ? "#" : "//");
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
/** Only the sign of a comment stands there: with a space after it the model goes on in words. */
const bare = (at, path, before) => at.note && /^\s*(#+|\/\/+|--|;+|%+|\/\*\*?|<!--)\s*$/.test(at.line) && !top(path, before);
const START = "The ";      // how a comment begins when the model has no words of its own for it

// Markdown. A title's signs are written once, on its own line, and never said again elsewhere.
const markdown = (at, path) => MARKDOWN.test(path) && !at.m, blank = (at) => !at.line.trim() && !at.rest.trim();
const titles = (text) => text.replace(/^\s*```[\s\S]*?^\s*```/gm, "").match(/^#{1,6}[ \t]+\S.*$/gm) || [];
/** What belongs behind the signs of a title that has no words yet: a space; behind a single "#" in a file that has its title the second "#", for he means a section. "" elsewhere. */
function signs(at, path, before) {
  if (!markdown(at, path) || at.rest.trim() || !/^#{1,6}$/.test(at.line)) return "";
  const all = titles(before.slice(0, -at.line.length)); return at.line === "#" && all.length && all.filter((l) => /^#\s/.test(l)).length < 2 ? "# " : " ";
}
/** Is this no title for here? One that is there already, a second one for the whole file, or a formula. */
function noTitle(line, { before, after }) {
  const said = (l) => l.replace(/^[\s#]+/, "").trim().toLowerCase(), all = titles(`${before}\n${after}`);
  return !/[\p{L}\p{N}]/u.test(line) || /copyright|all rights reserved|https?:\/\//i.test(line) || all.some((l) => said(l) === said(line)) || (/^#\s/.test(line.trim()) && all.filter((l) => /^#\s/.test(l)).length === 1);
}
/** An answer in Markdown without the signs that stand there already, and without one that is nothing but signs. */
function marked(s, at, { path, before, after }) {
  const sign = signs(at, path, before);
  if (sign || /^#{1,6}\s+$/.test(at.line)) { const w = s.split("\n")[0].replace(/^[\s#]+/, "").trimEnd(); return w && !noTitle(`## ${w}`, { before, after }) ? sign + w : ""; }
  if (/^\s*([-*+]|\d+[.)])\s+$/.test(at.line)) s = s.replace(/^\s*([-*+]|\d+[.)])(\s+|$)/, "");
  if (/^\s*([-*+>]|\d+[.)]|`{3}.*|~{3}.*)\s*$/.test(at.line) && !/[\p{L}\p{N}]/u.test(s)) return "";
  if (blank(at)) {
    const first = s.split("\n").find((l) => l.trim()) || ""; if (/^#{1,6}\s/.test(first) && noTitle(first, { before, after })) return "";
    if (s.trim() && /^\n[^\n]*\S/.test(after) && !/\n\s*$/.test(s)) s += "\n";      // what stands below stays a paragraph of its own
  }
  return s;
}
/** The model had nothing for an empty line in Markdown: how the answer begins when it is asked once more. Below a title its first sentence, at the end of the file the next section. */
function begin(at, { path, before, after }) {
  if (!markdown(at, path) || !blank(at) || !before.trim()) return "";
  const lines = before.split("\n").slice(0, -1), gap = lines.at(-1)?.trim() ? "\n" : "", above = lines.findLast((l) => l.trim()) || "", text = `${before}\n${after}`;
  if (/^#{1,6}\s/.test(above)) return /\b(the|and|is|to|with|for|of|a)\b/i.test(text) || text.split(/\s+/).length < 12 ? `${gap}This ` : "";      // only in a text that is English
  const all = titles(before); return !after.trim() && all.length ? `${gap}${(all.at(-1).match(/^#+/)[0].length < 2 ? "##" : all.at(-1).match(/^#+/)[0])} ` : "";
}

const CODE = /[;{]$|^(return|import|const|let|var|def|class|function|export|async|await|elif|print|echo|sudo|RUN|FROM|COPY|SELECT|INSERT|CREATE|UPDATE|DELETE|DROP|ALTER)\b(?!\s+(the|a|an|all|only)\b)|^from\s+\S+\s+import\b|^(if|for|while|with|else|try)\b.*:$|^[\w.$]+\(.*\)$|^[\w.$[\]]+\s*[-+*/]?=\s*\S|^[\w-]+:(\s*$|\s+\S+$)|^-\s+[\w.-]+:(\s|$)|^[\w.*-]+\/$/;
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
  if (markdown(at, path) && !at.note) return marked(s, at, { path, before, after });
  if (!at.note) return s;
  const said = (x) => x.replace(/^\s*(#+|\/\/+|--+|;+|%+|\/?\*+|<!--)/, "").trim(), has = said(at.line); let l = s.split("\n")[0];
  if (!l.trim()) { const next = s.split("\n").find((x) => x.trim()) || ""; return !isComment(next, at.m) || CODE.test(has) || (isComment(before.split("\n").at(-2) || "", at.m) && !CODE.test(said(next))) ? s : ""; }      // one more comment follows only on several, code that is commented out only on such
  if (has && /\s$/.test(at.line)) l = l.trimStart();      // his space is there already
  if (/\*\/|-->/.test(at.rest)) l = l.replace(/\s*(\*\/|-->)\s*$/, "");
  if (!has) {
    l = l.replace(/^(\s*)(#+|\/\/+|--+|<!--)\s+/, "$1");      // the sign once more
    if (l.startsWith("!")) return top(path, before) ? l : "";      // "#!/bin/sh" is written once, in the first line
    if (!/\s$/.test(at.line)) l = ` ${l.trimStart()}`; else l = l.trimStart();
    if (CODE.test(l.trim()) || EMPTY.test(l.trim())) return "";
  }
  return has && /^\w*$/.test(has) && CODE.test(has + l) ? "" : l;
}

/** The files around come first, in a fixed order, so that the beginning stays the same while he types. */
function prompt({ project = "", path, top = "", before, after, others = [], start = "" }) {
  const around = `<|repo_name|>${project}\n${others.map((o) => `<|file_sep|>${o.path}\n${o.text}\n`).join("")}<|file_sep|>${path}\n`;
  return `${around}<|fim_prefix|>${top ? `${top}\n` : ""}${before}${signs(spot(path, before, after), path, before) || (bare(spot(path, before, after), path, before) && !/\s$/.test(before) ? " " : "")}${start}<|fim_suffix|>${after}<|fim_middle|>`;
}
/** open: a bracket is open on this line. Then it may write a little more: a list of values without its closing bracket is of no use. */
const options = (block, open = false) => ({ temperature: 0, num_ctx: 4096, num_predict: block ? 64 : open ? 48 : 32, stop: [...STOP, block ? "\n\n\n" : "\n"] });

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

/** Brackets of `text` outside strings: how many stay open and which, where it closes something it didn't open, the quote it
    ends in, and its commas with how deep each lies. q: the quote it begins in. */
function brackets(text, q = "") {
  const stack = [], extra = [], commas = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === "\\") i++; else if (c === q || (c === "\n" && q !== "`")) q = ""; }
    else if (c === '"' || c === "'" || c === "`") q = c;
    else if ("([{".includes(c)) stack.push(c);
    else if (")]}".includes(c)) { if (stack.length) stack.pop(); else extra.push(i); }
    else if (c === ",") commas.push([i, stack.length - extra.length]);
  }
  return { open: stack.length, stack, extra, q, commas };
}
/** Closes no more than is open before the cursor and not already closed after it. What stands after it closes from the inside
    out, and may close what was opened further up than the text that is known here. */
function balance(text, before, after) {
  const b = brackets(before), a = brackets(after, b.q), stack = [...b.stack]; let may = 0;
  for (const i of a.extra) { const k = stack.lastIndexOf({ ")": "(", "]": "[", "}": "{" }[after[i]]); if (k < 0) break; may += stack.splice(k).length - 1; }
  may += stack.length; const { extra } = brackets(text, b.q);
  return extra.length > may ? text.slice(0, extra[may]) : text;
}

const SENTENCE = /^.{12,}[.!?](?=\s)/;
/** The length limit broke it off: without its half line. When that is all there is, without the half word and without a list
    that goes on and on; a list ends behind its last whole entry: "(1, 2), (3, 4)", not "(1, 2), (3, 4), (5". prose: words, up to
    the end of a sentence or at least not to an "of the". q: the quote it begins in. */
function back(s, prose, q) {
  const lines = s.split("\n"), half = lines.pop(); if (lines.some((l) => l.trim())) return lines.join("\n");
  const word = () => half.replace(/[\s.([{]*[\p{L}\p{M}\p{N}_$]+$/u, "");
  if (prose) { const e = SENTENCE.exec(half); if (e) return [...lines, e[0]].join("\n"); if (!half.includes(",")) return [...lines, word().replace(/((\s|^)(the|an?|of|to|for|and|or|in|on|with|by|at|from|that|which|is|are|against|as|be|will))+$/i, "")].join("\n"); }
  const { commas } = brackets(half, q), low = Math.min(...commas.map((c) => c[1])), end = commas.length ? commas.filter((c) => c[1] === low).at(-1)[0] : half.lastIndexOf(",");
  const l = (end >= 0 ? half.slice(0, end) : word()).replace(/((?=\S*\s).{2,60}?)\1{2,}$/, "$1"), items = l.split(",");
  // size, size2, size3, size4: the same but for its number
  const bare = (x) => { const w = x.trim().replace(/\d+/g, ""); return /[a-z]/i.test(w) ? w : x; };
  let n = items.length - 1; while (n && bare(items[n]) === bare(items[n - 1])) n--;
  return [...lines, items.slice(0, items.length - n > 3 ? n + 1 : items.length).join(",")].join("\n");
}

/** The answer as it goes into the file, or "". cut: the length limit ended it. */
function tidy(raw, { path, before, after, start = "" }, cut) {
  const at = spot(path, before, after);
  if (at.doc) return words(String(raw || "").split(/<\|[a-z_]+\|>/)[0], { path, before, after });
  let s = (start + String(raw || "")).replace(/\r/g, "").split(/<\|[a-z_]+\|>/)[0]; const quote = at.m ? brackets(before).q : ""; if (cut) s = back(s, at.note || !at.m, quote);
  if (at.block) s = blockOf(s.split("\n"), at).out.join("\n"); else s = s.split("\n")[0];
  if (at.note || at.line === "#" || markdown(at, path)) s = words(s, { path, before, after });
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
  if (quote && at.rest.startsWith(quote)) s = s.slice(0, brackets(`${s}\n`, quote).q ? s.length : new RegExp(`^(?:\\\\.|[^\\\\${quote}])*`).exec(s)[0].length);      // inside a string that is closed already
  if (at.m || !markdown(at, path)) s = balance(s, before, after);
  for (let k = Math.min(s.length, at.rest.length); k > 0; k--) if (s.endsWith(at.rest.slice(0, k))) { s = s.slice(0, s.length - k); break; }
  s = markdown(at, path) && at.block ? s.replace(/[ \t]+$/, "").replace(/\n{2,}$/, "\n") : s.trimEnd();
  return s.trim() ? s : "";
}

/** While it streams: is there nothing more to wait for? late: the time for this key is nearly up. */
function enough(raw, o, late) {
  const at = spot(o.path, o.before, o.after), lines = `${o.start || ""}${raw}`.split("\n");
  if (at.note && !o.start && raw.length > 12 && lines[0].trim() && bare(at, o.path, o.before) && !words(raw, o)) return true;      // no words: asked again
  if (/<\|[a-z_]+\|>/.test(raw)) return true;
  if (!at.block) return lines.length > 1 || (late && lists(raw, at, o));
  if ((at.note || at.doc) && lines.slice(0, -1).some((l) => l.trim()) && (at.doc || lines[0].trim())) return true;      // its words are there
  if (blockOf(lines.slice(0, -1).concat(lines.at(-1).trim() ? [lines.at(-1)] : []), at).ended) return true;
  return late && ((raw.includes("\n") && !!tidy(whole(raw), o)) || ((at.note || !at.m) && SENTENCE.test(lines.at(-1))));
}
/** Values in brackets one after the other, "(1, 2), (3, 4), (": they could go on like this for long. */
const lists = (raw, at, o) => { if (!at.m || at.note || !brackets(at.line).open) return false; const c = brackets(raw, brackets(o.before).q).commas.map((x) => x[1]), low = Math.min(...c); return low < 0 && c.filter((x) => x === low).length > 1; };
/** With the half line left off, when it was cut short. */
const whole = (raw) => raw.slice(0, raw.lastIndexOf("\n"));
/** Kural ends it here (enough): what of it counts, and whether it was broken off in its first line. */
function ended(raw, o) {
  if (/<\|[a-z_]+\|>/.test(raw)) return [raw, false];
  if (!size(o).block) return [raw, !raw.includes("\n")];
  return whole(raw).trim() ? [whole(raw), false] : [raw, true];
}

/** Nothing came for a comment: what the model is given to begin with when it is asked once more, or "". Behind a sign alone the
    first word; behind a finished comment (its answer was the end of the line, often no more) the next line, where the code
    belongs that the comment describes, unless some stands there already. raw: what it wrote. */
function again(o, { text, raw }) {
  if (text !== "" || o.start) return "";
  const at = spot(o.path, o.before, o.after); if (!at.note) return begin(at, o);
  if (bare(at, o.path, o.before)) return START;
  return at.m && at.line.trim().startsWith(at.m) && !String(raw).split("\n")[0].trim() && !at.rest.trim() && !(o.after.split("\n")[1] || "").trim() ? "\n" : "";
}

/** May this answer be more than one line? open: is a bracket open on the line of the cursor? */
const size = (o) => { const at = spot(o.path, o.before, o.after); return { block: at.block && (!o.start || o.start === "\n"), open: !at.note && !!at.m && brackets(at.line).open > 0 }; };

module.exports = { START, size, again, spot, prompt, options, tidy, words, enough, ended, brackets };
