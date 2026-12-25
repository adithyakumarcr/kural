// Can the page be shown? Reads the code of the files as a build tool would, and says where it stops. No state here.
const lineAt = (t, i) => t.slice(0, Math.max(0, i)).split("\n").length;
const VOID = /^(input|br|img|hr|meta|link)$/i;
// the template of a Vue file: every tag closes, every quote closes. -> null or { at, t }
export function template(text) {
  const a = text.search(/<template[^>]*>/), b = text.lastIndexOf("</template>"); if (a < 0) return { at: 0, t: "<template> is missing." }; if (b < 0) return { at: a, t: "<template> is not closed." };
  const st = []; let i = text.indexOf(">", a) + 1;
  while (i < b) {
    const c = text[i]; if (text.startsWith("{{", i)) { const e = text.indexOf("}}", i), again = text.indexOf("{{", i + 2); if (e < 0 || e > b || (again > 0 && again < e)) return { at: i, t: "{{ is not closed." }; i = e + 2; continue; }
    if (c !== "<") { i++; continue; } if (text.startsWith("<!--", i)) { const e = text.indexOf("-->", i); if (e < 0) return { at: i, t: "The comment is not closed." }; i = e + 3; continue; }
    const end = /^<\/([\w-]+)\s*>/.exec(text.slice(i, i + 80)); if (end) { const o = st.pop(); if (!o) return { at: i, t: `</${end[1]}> has no beginning.` }; if (o.n !== end[1]) return { at: o.at, t: `<${o.n}> is not closed.` }; i += end[0].length; continue; }
    const open = /^<([A-Za-z][\w-]*)/.exec(text.slice(i, i + 80)); if (!open) { if (/^<\/?[A-Za-z]*$/.test(text.slice(i, text.indexOf("\n", i)).trim())) return { at: i, t: "A tag is not finished." }; i++; continue; }
    const from = i, n = open[1]; let self = false, ok = false; i += open[0].length;
    while (i < b) { const d = text[i]; if (d === '"' || d === "'") { const e = text.indexOf(d, i + 1), v = text.slice(i + 1, e); if (e < 0 || e > b || /\n\s*<\/?[A-Za-z]|(?<!=)>\s*\n|^\s*\/?>/.test(v)) return { at: i, t: `A quote is missing in <${n}>.` }; i = e + 1; continue; } if (d === "<") return { at: from, t: `<${n}> is not finished, “/>” is missing.` }; if (d === ">") { self = text[i - 1] === "/"; ok = true; i++; break; } i++; }
    if (!ok) return { at: from, t: `<${n}> is not finished, “/>” is missing.` }; if (!self && !VOID.test(n)) st.push({ n, at: from });
  }
  return st.length ? { at: st.at(-1).at, t: `<${st.at(-1).n}> is not closed.` } : null;
}
export function styles(text) { const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(text); if (!m) return /<style/.test(text) ? { at: text.indexOf("<style"), t: "<style> is not closed." } : null; let d = 0, last = 0; const s = m.index + m[0].indexOf(m[1]); for (let i = 0; i < m[1].length; i++) { if (m[1][i] === "{") { d++; last = i; } else if (m[1][i] === "}" && --d < 0) return { at: s + i, t: "One } too many." }; } return d ? { at: s + last, t: "A } is missing." } : null; }
// brackets of a script, strings and comments left out
export function script(text) {
  const st = [], P = { ")": "(", "]": "[", "}": "{" }; for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === "/" && text[i + 1] === "/") { i = text.indexOf("\n", i); if (i < 0) break; continue; } if (c === "/" && text[i + 1] === "*") { i = text.indexOf("*/", i) + 1; if (i < 1) break; continue; } if (c === '"' || c === "'" || c === "`") { let e = i + 1; while (e < text.length && text[e] !== c) { if (text[e] === "\\") e++; if (text[e] === "\n" && c !== "`") return { at: i, t: "A quote is missing." }; e++; } if (e >= text.length) return { at: i, t: "A quote is missing." }; i = e; continue; }
    if ("([{".includes(c)) st.push([c, i]); else if (P[c]) { const o = st.pop(); if (!o) return { at: i, t: `One ${c} too many.` }; if (o[0] !== P[c]) return { at: o[1], t: `The ${o[0]} is not closed.` }; } } return st.length ? { at: st.at(-1)[1], t: `The ${st.at(-1)[0]} is not closed.` } : null;
}
export function json(text) { try { JSON.parse(text); return null; } catch (e) { const p = /position (\d+)/.exec(e.message), l = /line (\d+)/.exec(e.message); return { at: p ? +p[1] : l ? text.split("\n").slice(0, +l[1] - 1).join("\n").length + 1 : text.length, t: "A comma or a quote is missing." }; } }
// one file -> null or { file, line, t, code: [[number, text, here]] }
export function check(files, path) {
  const f = files[path], text = f?.text; if (text === undefined) return { file: path, line: 0, t: "This file is missing.", code: [] };
  const x = /\.vue$/.test(path) ? template(text) || styles(text) || script((/<script[^>]*>([\s\S]*?)<\/script>/.exec(text) || [, ""])[1]) : /\.json$/.test(path) ? json(text) : /\.js$/.test(path) ? script(text) : null; if (!x) return null;
  const L = text.split("\n"); let line = Math.min(L.length, lineAt(text, x.at)); while (line > 1 && !L[line - 1].trim()) line--; const a = Math.max(1, line - 2), b = Math.min(L.length, line + 2);
  return { file: path, line, t: x.t, code: L.slice(a - 1, b).map((s, i) => [a + i, s, a + i === line]) };
}
