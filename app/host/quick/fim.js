// What the small model on this computer is asked for Tab completion (Qwen2.5-Coder, made to fill in the middle) and what of
// its answer is shown. Pure: no requests, no files.
const STOP = ["<|endoftext|>", "<|fim_pad|>", "<|file_sep|>", "<|fim_prefix|>", "<|fim_suffix|>", "<|fim_middle|>", "<|repo_name|>"];
const LINES = 8;
const HASH = /\.(py|pyi|sh|bash|zsh|rb|ya?ml|toml|conf|cfg|ini|mk|cmake|r|pl)$|(^|\/)(Makefile|Dockerfile|CMakeLists\.txt)$/i;
const PROSE = /\.(md|mdx|txt|rst|adoc|html?|xml|svg|csv)$/i;

const marker = (path) => (PROSE.test(path) ? "" : HASH.test(path) ? "#" : /\.(sql|lua|hs|elm)$/i.test(path) ? "--" : "//");
const indentOf = (l) => l.length - l.trimStart().length;
const isComment = (line, m) => !!m && (line.trim().startsWith(m) || (m === "//" && /^\s*(\/\*|\*)/.test(line)));

/** Where the cursor is: the text before and after it on its line, and whether more than one line belongs here. */
function spot(path, before, after) {
  const line = before.slice(before.lastIndexOf("\n") + 1), end = after.indexOf("\n"), rest = end < 0 ? after : after.slice(0, end);
  const m = marker(path), block = !rest.trim() && (!line.trim() || /([{:]|=>)\s*$/.test(line) || isComment(line, m));
  return { line, rest, block, m };
}

/** The files around come first, in a fixed order, so that the beginning stays the same while he types. */
function prompt({ project = "", path, top = "", before, after, others = [] }) {
  const around = others.length ? `<|repo_name|>${project}\n${others.map((o) => `<|file_sep|>${o.path}\n${o.text}\n`).join("")}<|file_sep|>${path}\n` : "";
  return `${around}<|fim_prefix|>${top ? `${top}\n` : ""}${before}<|fim_suffix|>${after}<|fim_middle|>`;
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
function tidy(raw, { path, before, after }, cut) {
  const at = spot(path, before, after);
  let s = String(raw || "").replace(/\r/g, "").split(/<\|[a-z_]+\|>/)[0]; if (cut) s = back(s);
  if (at.block) s = blockOf(s.split("\n"), at).out.join("\n"); else s = s.split("\n")[0];
  // the editor has set the indentation already
  if (at.line && !at.line.trim() && s.startsWith(at.line)) s = s.slice(at.line.length);
  let lines = s.split("\n");
  // what stands below the cursor is not written a second time
  const next = after.split("\n").slice(1).find((l) => l.trim());
  if (next && next.trim().length > 2) { const i = lines.findIndex((l, n) => (n > 0 || !at.line.trim()) && l.trim() === next.trim() && (n === 0 || indentOf(l) === indentOf(next))); if (i >= 0) lines = lines.slice(0, i); }
  // no chatter: a comment of its own is only wanted where he is writing one
  if (at.m && !isComment(at.line, at.m)) { const i = lines.findIndex((l, n) => isComment(l, at.m) && (n > 0 || !at.line.trim())); if (i >= 0) lines = lines.slice(0, i); }
  // the same line over and over: the model goes in circles
  const c = lines.findIndex((l, i) => i > 1 && l.trim() && l === lines[i - 1] && l === lines[i - 2]); if (c >= 0) lines = lines.slice(0, c - 1);
  s = lines.join("\n");
  if (at.m && !at.block && s && !isComment(at.line + s, at.m)) { const i = s.search(at.m === "#" ? /\s+#\s/ : at.m === "//" ? /\s+\/\/\s(?!\d)/ : /\s+--\s/); if (i > 0 && !brackets(s.slice(0, i)).open) s = s.slice(0, i); }
  s = balance(s, before, after);
  for (let k = Math.min(s.length, at.rest.length); k > 0; k--) if (s.endsWith(at.rest.slice(0, k))) { s = s.slice(0, s.length - k); break; }
  s = s.trimEnd();
  return s.trim() ? s : "";
}

/** While it streams: is there nothing more to wait for? late: the time for this key is nearly up. */
function enough(raw, o, late) {
  const at = spot(o.path, o.before, o.after), lines = String(raw).split("\n");
  if (/<\|[a-z_]+\|>/.test(raw)) return true;
  if (!at.block) return lines.length > 1;
  if (blockOf(lines.slice(0, -1).concat(lines.at(-1).trim() ? [lines.at(-1)] : []), at).ended) return true;
  return late && !!tidy(lines.slice(0, -1).join("\n"), o);
}
/** With the half line left off, when it was cut short. */
const whole = (raw) => raw.slice(0, raw.lastIndexOf("\n"));

module.exports = { spot, prompt, options, tidy, enough, whole, brackets };
