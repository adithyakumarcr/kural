// The outline of a file, read from its real text. symbols(text, path) -> [{n, k, d, line, end}] in the order of the file. k = icon name in ci.js
const ind = (s) => s.match(/^\s*/)[0].replace(/\t/g, "    ").length;
const cache = new Map();
export function symbols(text = "", path = "") { const c = cache.get(path); if (c?.text === text) return c.l; const l = make(text, path); if (cache.size > 30) cache.clear(); cache.set(path, { text, l }); return l; }
function make(text, path) {
  const x = path.toLowerCase().split(".").pop(), L = text.split(/\r?\n/), out = []; if (L.length > 6000) return [];
  const put = (n, k, i, w) => out.push({ n, k, line: i + 1, w });
  if (/^pyi?$/.test(x)) L.forEach((s, i) => { let m; if ((m = /^(\s*)class\s+(\w+)/.exec(s))) put(m[2], "symClass", i, m[1].length); else if ((m = /^(\s*)(?:async\s+)?def\s+(\w+)/.exec(s))) put(m[2], "symMethod", i, m[1].length); else if ((m = /^(\s*)([A-Za-z_]\w*)\s*(?::[^=]+)?=(?!=)/.exec(s)) && (!m[1] || inClass(out, m[1].length))) put(m[2], /^[A-Z_\d]+$/.test(m[2]) ? "symConstant" : "symVariable", i, m[1].length); else if ((m = /^(\s+)([a-z_]\w*)\s*:\s*\w/.exec(s)) && inClass(out, m[1].length)) put(m[2], "symVariable", i, m[1].length); });
  else if (/^([mc]?[jt]s|[jt]sx)$/.test(x)) script(L, 0, L.length, 0, put);
  else if (/^(vue|html?)$/.test(x)) { let from = -1; L.forEach((s, i) => { const m = /^<(script|template|style)\b([^>]*)/.exec(s); if (m) { const a = m[2].trim(); put(m[1] + (a ? " " + a : ""), "symModule", i, 0); if (m[1] === "script") from = i + 1; } if (/^<\/script>/.test(s) && from >= 0) { script(L, from, i, 2, put); from = -1; } const t = /^(\s+)<([a-zA-Z][\w-]*)/.exec(s); if (t && t[1].length <= 4 && from < 0) put(t[2], "symField", i, t[1].length); }); }
  else if (/^jsonc?$/.test(x)) L.forEach((s, i) => { const m = /^(\s*)"((?:[^"\\]|\\.)+)"\s*:\s*(.)?/.exec(s); if (m) put(m[2], m[3] === "{" ? "symModule" : m[3] === "[" ? "bracket" : m[3] === '"' ? "symString" : "symKey", i, m[1].length); });
  else if (x === "md") { let code = false, deep = []; L.forEach((s, i) => { if (/^```/.test(s)) code = !code; const m = !code && /^(#{1,6})\s+(.+)/.exec(s); if (m) put(m[2], "symString", i, m[1].length); }); }
  else if (/^ya?ml$/.test(x)) L.forEach((s, i) => { const m = /^(\s*)(?:- )?([\w.-]+):(\s+\S|\s*$)/.exec(s); if (m) put(m[2], m[3].trim() ? "symString" : "symModule", i, m[1].length); });
  else if (/^(toml|ini|cfg)$/.test(x)) { let sec = false; L.forEach((s, i) => { let m; if ((m = /^\s*\[+([^\]]+)\]+/.exec(s))) { sec = true; put(m[1], "symModule", i, 0); } else if ((m = /^\s*([\w.-]+)\s*=/.exec(s))) put(m[1], "symKey", i, sec ? 1 : 0); }); }
  else if (/^s?css$/.test(x)) L.forEach((s, i) => { const m = /^(\s*)([^{}/]+)\{/.exec(s); if (m) put(m[2].trim(), "symClass", i, m[1].length); });
  else if (/^(sh|bash)$/.test(x)) L.forEach((s, i) => { const m = /^(\s*)(?:function\s+)?([\w-]+)\s*\(\)/.exec(s) || /^()([A-Z_][A-Z_\d]*)=/.exec(s); if (m) put(m[2], /\(\)/.test(s) ? "symMethod" : "symVariable", i, m[1].length); });
  else if (/^(env|example)$/.test(x)) L.forEach((s, i) => { const m = /^([A-Z_][A-Z_\d]*)=/.exec(s); if (m) put(m[1], "symKey", i, 0); });
  // depth and end from the indentation
  const up = []; for (const o of out) { while (up.length && up[up.length - 1].w >= o.w) up.pop(); o.d = up.length; o.in = up[up.length - 1] || null; up.push(o); }
  for (const o of out) { let e = o.line; if (x === "md") { const q = out.find((p) => p.line > o.line && p.w <= o.w); e = q ? q.line - 1 : L.length; } else for (let i = o.line; i < L.length; i++) { if (!L[i].trim()) continue; const w = ind(L[i]); if (w > o.w || (w === o.w && /^\s*[)\]}]/.test(L[i])) || (x !== "py" && o.k === "symModule" && /^(vue|html?)$/.test(x) && !/^<\//.test(L[i]))) { e = i + 1; if (w === o.w && !/[({[,:]\s*$/.test(L[i])) break; } else { if (/^<\//.test(L[i])) e = i + 1; break; } } o.end = e; }
  return out;
}
const inClass = (out, w) => { const c = [...out].reverse().find((o) => o.w < w); return c?.k === "symClass"; };
function script(L, a, b, plus, put) {
  for (let i = a; i < b; i++) { const s = L[i]; let m; const w = plus + ind(s);
    if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([\w$]+)/.exec(s))) put(m[1], "symClass", i, w); else if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+([\w$]+)/.exec(s))) put(m[1], "symMethod", i, w);
    else if ((m = /^(\s*)(?:export\s+)?(?:const|let|var)\s+(?:([\w$]+)|\{([^}]*)\}|\[([^\]]*)\])\s*(=.*)?/.exec(s)) && m[1].length <= 2) { for (const n of m[2] ? [m[2]] : (m[3] || m[4] || "").split(",").map((x) => x.split(":").pop().trim()).filter(Boolean)) put(n, /=\s*(async\s*)?(\([^)]*\)|[\w$]+)\s*=>|=\s*(async\s+)?function/.test(m[5] || "") ? "symMethod" : /^\s*(export\s+)?const/.test(s) ? "symConstant" : "symVariable", i, w); }
    else if ((m = /^\s+(?:static\s+)?(?:async\s+)?([\w$#]+)\s*\([^)]*\)\s*\{\s*$/.exec(s)) && !/^(if|for|while|switch|catch|function|return)$/.test(m[1])) put(m[1], "symMethod", i, w);
    else if ((m = /^\s*([\w$.]+)\.(get|put|post|delete|patch|use)\(\s*(["'`][^"'`]+["'`])/.exec(s))) put(`${m[1]}.${m[2]}(${m[3]}) callback`, "symMethod", i, w); else if ((m = /^ {2}([\w$]+):\s*[{[\d"'`]/.exec(s))) put(m[1], "symProperty", i, w); }
}
/** The symbols around a line, from the outside in: for the breadcrumbs. */
export function around(text, line, path) { const l = symbols(text, path).filter((o) => o.line <= line && o.end >= line); let o = l[l.length - 1]; const out = []; while (o) { out.unshift(o); o = o.in; } return out; }
