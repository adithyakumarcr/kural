// The small head of a Markdown file that Kural keeps in a repository (.kural/rules, .cursor/rules): "---", lines of "name: value", "---",
// then the text. Read forgivingly, written so that a person and Cursor can read it. Names Kural doesn't know stay as they are.
const bare = (v) => { const s = String(v).trim(); return s.length > 1 && /^(["']).*\1$/s.test(s) ? s.slice(1, -1) : s; };
/** "a, b" -> ["a", "b"]. A comma inside {} belongs to the pattern: "*.{ts,js}" is one. */
function list(v) {
  if (Array.isArray(v)) return v.map(bare).filter(Boolean); const out = [""]; let deep = 0;
  for (const c of String(v ?? "")) { if (c === "{") deep++; else if (c === "}") deep = Math.max(0, deep - 1); if (c === "," && !deep) out.push(""); else out[out.length - 1] += c; }
  return out.map(bare).filter(Boolean);
}
const HEAD = /^---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/, even = (t) => String(t).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
/** -> {head: {name: "value" or [values]} or null, text}. Values: a word, [a, b], or lines of "- a". */
function parse(file) {
  const t = even(file), m = HEAD.exec(t); if (!m) return { head: null, text: t };
  const head = {}; let key = "";
  for (const l of (m[1] || "").split("\n")) {
    const more = /^\s*-\s+(.*)$/.exec(l); if (more && key) { head[key] = [...(head[key] ? [].concat(head[key]) : []), bare(more[1])]; continue; }
    const x = /^\s*([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(l); if (!x) continue; key = x[1]; const v = x[2].trim(); head[key] = /^\[.*\]$/.test(v) ? list(v.slice(1, -1)) : bare(v);
  }
  return { head, text: t.slice(m[0].length) };
}
/** Letters nobody sees (Unicode's tags, direction marks, zero width) could tell the AI what he can't read in a text he says yes to. The joiners stay: scripts and signs need them. */
const seen = (t) => String(t ?? "").replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu, "");
const line = (v) => (Array.isArray(v) ? v.join(", ") : String(v)).replace(/\s+/g, " ").trim();
/** undefined and "" leave a name out. old: the file as it stands now. Its lines stay as they are, except those of the names in `head`. */
function print(head, text, old = "") {
  const keep = []; let mine = false; for (const l of (HEAD.exec(even(old))?.[1] || "").split("\n")) { const k = /^([A-Za-z][\w-]*)\s*:/.exec(l)?.[1]; if (k) mine = k in head; if (!mine && l.trim()) keep.push(l); }
  const l = [...keep, ...Object.entries(head || {}).filter(([, v]) => v !== undefined && line(v) !== "").map(([k, v]) => `${k}: ${line(v)}`)]; return `${l.length ? `---\n${l.join("\n")}\n---\n\n` : ""}${String(text).trim()}\n`;
}
module.exports = { parse, print, list, seen };
