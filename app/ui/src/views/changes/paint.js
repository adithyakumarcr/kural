// Simple colours for code, line by line. paint(line, path) -> [[class, text], ...] with the classes kw fn sr nm ty cm.
const KW = /^(?:from|import|class|def|return|if|elif|else|for|while|in|not|and|or|is|raise|with|as|pass|try|except|assert|None|True|False|export|const|let|var|function|async|await|new|default|null|true|false|set|echo|exit)$/;
const RE = { hash: "(#.*$)", slash: "(\\/\\/.*$|\\/\\*.*?\\*\\/|<!--.*?-->)", none: "(\\u0000)" };
const cache = {}, rx = (k, tag) => (cache[k + tag] ||= new RegExp(`${RE[k]}|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)|${tag ? "(<\\/?[A-Za-z][\\w-]*|\\/?>)" : "(\\u0000)"}|(\\b\\d[\\d_.]*\\b)|([A-Za-z_$][\\w$]*)(?=(\\()?)`, "g"));
/** CSS: what stands before a "{" (or a "," at the end) are the names it is for, what stands before a ":" is a property. */
const CSS = /(\/\*.*?(?:\*\/|$)|^\s*\*.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(@[\w-]+|!important)|(#[0-9a-f]{3,8}\b|-?(?:\d+\.?\d*|\.\d+)(?:%|[a-z]+)?)|(--[\w-]+)|([.#&]?[A-Za-z][\w-]*)|([{};])/gi;
function css(s, put) {
  let at = 0, val = false; const open = s.lastIndexOf("{"), names = (i) => i < open || (open < 0 && /,\s*$/.test(s) && !/:\s/.test(s));
  for (const m of s.matchAll(CSS)) {
    if (m.index > at) { const t = s.slice(at, m.index), sel = !val && names(at) && /^::?$/.test(t); if (!sel && t.includes(":")) val = true; put(sel ? "ty" : "", t); } const [w, com, str, kw, num, own, word, end] = m, next = s.slice(m.index + w.length); at = m.index + w.length; if (end) val = false;
    const name = !val && names(m.index) && !(/^\s*:\s/.test(next)); put(com ? "cm" : str ? "sr" : kw ? "kw" : num && !(name && w[0] === "#") ? "nm" : own ? "ty" : end ? "" : name ? "ty" : !val && /^\s*:/.test(next) ? "fn" : next[0] === "(" ? "kw" : val ? "sr" : "", w);
  }
  if (at < s.length) put("", s.slice(at));
}
export function paint(s, path) {
  const ext = path.split(".").pop().toLowerCase(), tag = /^(vue|html?|svg|xml)$/.test(ext), kind = /^(py|ya?ml|sh|toml|env|example)$/.test(ext) ? "hash" : /^(js|ts|mjs|jsx|tsx|css|vue|html?|c|cpp|h|java|go|rs)$/.test(ext) ? "slash" : "none"; if (/^(md|txt)$/.test(ext) || s.length > 400) return [["", s]];
  const out = [], put = (c, t) => { const l = out[out.length - 1]; if (l && l[0] === c) l[1] += t; else out.push([c, t]); }; if (/^(css|scss|less)$/.test(ext)) { css(s, put); return out; } let at = 0;
  for (const m of s.matchAll(rx(kind, tag))) {
    if (m.index > at) put("", s.slice(at, m.index)); const [w, com, str, tg, num, word, call] = m, next = s.slice(m.index + w.length);
    put(com ? "cm" : str ? (ext === "json" && /^\s*:/.test(next) ? "fn" : "sr") : tg ? "kw" : num ? "nm" : word ? (KW.test(word) ? "kw" : call ? (/^[A-Z]/.test(word) ? "ty" : "fn") : tag && /^="/.test(next) ? "ty" : /^[A-Z][a-z]/.test(word) || /^(int|str|bool|float|list|dict)$/.test(word) ? "ty" : "") : "", w); at = m.index + w.length;
  }
  if (at < s.length) put("", s.slice(at)); return out;
}
