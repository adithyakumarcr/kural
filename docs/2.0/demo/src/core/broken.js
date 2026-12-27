// Is this code broken? A simple check without a language server: strings and docstrings that never end, brackets, a missing colon, wrong indentation (Python),
// brackets and strings (JavaScript), JSON. Problems, the pretended tests and "Fix with Kural" all ask here, so they never disagree. Owner: code-edit
import { mend, count } from "./diff.js"; import { parse, PyError } from "./pyrun.js"; import { STORY, WELD_CELL } from "../data/files.js";
import { template, styles } from "../views/chat/apps/check.js";
// a Vue page: every tag, quote and bracket has its end. The same check as in the preview, so both say the same
function vue(text) {
  if (/<template\s+lang=/.test(text)) return null; const at = (i) => text.slice(0, i).split("\n").length, x = (/<template[\s>]/.test(text) ? template(text) : null) || styles(text); if (x) return { line: at(x.at), why: x.t };
  const m = /<script[^>]*>([\s\S]*?)<\/script>/.exec(text), r = m && scan(m[1], false); return r?.why ? { line: r.line + at(m.index + m[0].indexOf(">")) - 1, why: r.why } : null;
}
const PAIR = { ")": "(", "]": "[", "}": "{" };
// Walks over the text once: strings, comments and brackets. Gives the lines without them, or what never ends
function scan(text, py) {
  const out = [], inside = new Set(); let odd = 0, line = 1, row = "", i = 0; const open = [], n = text.length, bad = (l, why) => ({ line: l, why }), end = () => { out.push(row); row = ""; line++; };
  while (i < n) {
    const ch = text[i];
    if (ch === "\n") { end(); i++; continue; }
    if (py ? ch === "#" : ch === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; continue; }
    if (!py && ch === "/" && text[i + 1] === "*") { const at = line; i += 2; while (i < n && !(text[i] === "*" && text[i + 1] === "/")) { if (text[i] === "\n") end(); i++; } if (i >= n) return bad(at, "This comment never ends."); i += 2; continue; }
    if (!py && ch === "/" && /[(,=:[!&|?{;\n]\s*$|\breturn\s*$|^\s*$/.test(row)) { let k = i + 1, set = false; while (k < n && text[k] !== "\n" && (set || text[k] !== "/")) { if (text[k] === "\\") k++; else if (text[k] === "[") set = true; else if (text[k] === "]") set = false; k++; } if (text[k] === "/") { row += '""'; i = k + 1; continue; } }
    if (ch === '"' || ch === "'" || (!py && ch === "`")) {
      const three = py && text.startsWith(ch.repeat(3), i), at = line, q = three ? ch.repeat(3) : ch, many = three || ch === "`"; row += '"'; i += q.length;
      while (i < n && !text.startsWith(q, i)) { if (text[i] === "\\") { if (text[i + 1] === "\n") { end(); inside.add(line); } i += 2; continue; } if (text[i] === "\n") { if (!many) return odd ? bad(odd, "This docstring never ends. Three quotes are missing.") : bad(at, "This text has no quote at the end."); end(); inside.add(line); } i++; }
      if (i >= n) return bad(three && odd ? odd : at, three || odd ? "This docstring never ends. Three quotes are missing." : "This text has no quote at the end."); i += q.length; row += '"';
      if (three && !odd && at !== line && /\w/.test(text[i] || "")) odd = at;   // it ended where the next docstring begins: this one was never closed
      continue;
    }
    if (/[([{]/.test(ch)) open.push([ch, line]); else if (PAIR[ch]) { const o = open.pop(); if (!o) return bad(line, `This “${ch}” has no bracket to close.`); if (o[0] !== PAIR[ch]) return bad(line, `“${o[0]}” from line ${o[1]} is closed with “${ch}”.`); }
    row += ch; i++;
  }
  out.push(row); if (open.length) return bad(open[0][1], `This “${open[0][0]}” is never closed.`); return { rows: out, inside };
}
function python(text) {
  const s = scan(text, true); if (s.why) return s; const steps = [0], seen = []; let deep = 0, need = false, joined = false, at = 0, soft = false;
  for (let i = 0; i < s.rows.length; i++) {
    const r = s.rows[i], t = r.trim(); if (!t) continue;
    // lines inside of brackets, and lines of a docstring, belong to the line above
    if (!deep && !joined && !s.inside.has(i + 1)) {
      const w = r.match(/^[ \t]*/)[0].replace(/\t/g, "        ").length, top = steps.at(-1);
      if (need) { if (w <= top) return { line: i + 1, why: `There must be an indented line after line ${at}.` }; steps.push(w); need = false; } else if (w > top) { const p = seen.at(-1), q = seen.at(-2); if (p && (q?.w === w || (p.w % 4 && !(w % 4)))) return { line: p.line, why: "This line is not indented like its neighbours." }; return { line: i + 1, why: "This line is indented too far." }; }   // Python names the line below, the wrong one is this (code-side)
      else if (w < top) { while (steps.at(-1) > w) steps.pop(); if (steps.at(-1) !== w) { const p = seen[seen.findLastIndex((x) => x.w === w) + 1]; if (p?.w < w && seen.some((x) => x.w === w)) return { line: p.line, why: "This line is not indented like its neighbours." }; return { line: i + 1, why: "The indentation fits to no line above." }; } }
      seen.push({ w, line: i + 1 });
      if (/^(def|class|if|elif|else|for|while|try|except|finally|with|async)\b/.test(t)) at = i + 1; else at = 0; soft = /^(match|case)\b/.test(t); if (soft) at = i + 1;
    }
    for (const c of t) if (/[([{]/.test(c)) deep++; else if (/[)\]}]/.test(c)) deep--;
    joined = /\\$/.test(t); if (deep || joined || !at) continue;
    if (/:$/.test(t)) need = true; else if (soft) at = 0; else if (!/:\s*\S/.test(t.replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ""))) return { line: i + 1, why: "The colon at the end is missing." }; else at = 0;
  }
  if (need) return { line: at, why: `There must be an indented line after line ${at}.` };
  try { parse(text); } catch (e) { if (e instanceof PyError) return { line: +e.message.match(/line (\d+)/)?.[1] || 1, why: "Something is missing or wrong in this line." }; } return null;   // the parser of the debugger. What it does not know is no error
}
function json(text) { try { JSON.parse(text); return null; } catch (e) { const l = /line (\d+)/.exec(e.message), p = /position (\d+)/.exec(e.message); return { line: l ? +l[1] : p ? text.slice(0, +p[1]).split("\n").length : text.trimEnd().split("\n").length, why: "This is not valid JSON. A comma, quote or bracket is missing here or one line above." }; } }
const memo = new Map();
/** null when it looks fine, else {line, why} */
export function broken(path, text) {
  const x = path.toLowerCase().split(".").pop(), f = x === "vue" ? vue : /^pyi?$/.test(x) ? python : /^[mc]?js$/.test(x) ? (t) => { const s = scan(t, false); return s.why ? s : null; } : x === "json" && !/tsconfig|\.vscode\//.test(path) ? json : null; if (!f || !text || text.length > 400000) return null;
  const m = memo.get(path); if (m?.text === text) return m.r; const r = f(text.replace(/\r/g, "")); if (memo.size > 200) memo.clear(); memo.set(path, { text, r }); return r;
}
/** The first broken file of a repo: {path, line, why} or null */
export function brokenIn(repo, files, re = /\.(py|[mc]?js)$/) { for (const p in files) if (p.startsWith(repo + "/") && re.test(p)) { const b = broken(p, files[p].text); if (b) return { path: p, ...b }; } return null; }

// ---------- repair: the text again so that it can be read. His other lines stay
const readable = (t) => !json(t);
function mendJson(t) {
  const L = t.split("\n"), next = (i) => { for (let k = i + 1; k < L.length; k++) if (L[k].trim()) return L[k].trim(); return ""; };
  const r = L.map((l, i) => { const x = l.trimEnd(), n = next(i); if (/^["{[]/.test(n) && /(["\d}\]]|true|false|null)$/.test(x) && x.trim()) return x + ","; if (/^[}\]]/.test(n) && /,$/.test(x)) return x.slice(0, -1); if (/^\s*"[^"]+"\s*:\s*"[^"]*,?$/.test(x)) return x.replace(/,?$/, '"' + (/^"/.test(n) ? "," : "")); return l; }).join("\n");
  if (readable(r)) return r; for (const z of ["}", "\n}", "]", "\n]"]) if (readable(r.trimEnd() + z)) return r.trimEnd() + z + "\n"; return null;
}
/** The text of a broken file so that it can be read again, or null when nothing helps. f = {text, base} */
export function healed(path, f) {
  const t = f?.text, b = t && broken(path, t); if (!b) return null; const well = (x) => x && x !== t && !broken(path, x);
  if (/\.json$/.test(path)) { const r = mendJson(t); return r && r !== t ? r : well(f.base) ? f.base : null; }
  const L = t.split("\n"), l = L[b.line - 1] ?? "", put = (x) => L.map((y, i) => (i === b.line - 1 ? x : y)).join("\n"), end = /docstring/.test(b.why) ? l.trimEnd() + (l.match(/"""|'''/)?.[0] || '"""') : /quote/.test(b.why) ? l.trimEnd() + (l.match(/["'`]/)?.[0] || '"') : /colon/.test(b.why) ? l.trimEnd() + ":" : "";
  const good = [f.base, WELD_CELL[path], STORY[path]].filter(well).sort((x, y) => size(x, t) - size(y, t))[0];
  if (end && (!good || good.split("\n").includes(end)) && well(put(end))) return put(end); if (!good) return null; const soft = mend(good, t); return well(soft) ? soft : good;
}
const size = (a, b) => { const c = count(a, b); return c.add + c.rem; };
/** Every broken file of a repo, repaired: {path: text} */
export function healAll(repo, files) { const o = {}; for (const p in files) if (p.startsWith(repo + "/")) { const t = healed(p, files[p]); if (t) o[p] = t; } return o; }
