// What stands behind a name: a hover with its first line and its description, and suggestions after a dot. Read from the files like F12 (names.js), no language server. Owner: code-edit
import { toRaw } from "vue"; import { files, base } from "../../core/store.js"; import { monaco } from "./monaco.js"; import { moved } from "./util.js"; import { definitions, wordAt } from "./names.js"; import { symbols } from "./outline.js";
const L = monaco.languages, ALL = ["python", "javascript", "typescript"], pathOf = (m) => Object.keys(files.value).find((p) => moved.get(toRaw(files.value[p]))?.m === m) || "", rows = (p) => files.value[p].text.split(/\r?\n/), py = (p) => /\.pyi?$/.test(p);
// the first line (a long signature in one line) and the docstring or the comment above
function about(p, line) {
  const l = rows(p); let i = line - 1, s = l[i].trim(), n = 0; while (n++ < 12 && (s.match(/[([{]/g) || []).length > (s.match(/[)\]}]/g) || []).length && /^(async )?(def|class|function)\b|^export|^@/.test(s) && l[i + 1] !== undefined) s += " " + l[++i].trim();
  s = s.replace(/\(\s+/g, "(").replace(/,?\s+\)/g, ")").replace(/[:{]\s*$/, "").trim(); let d = ""; if (py(p)) { const t = l.slice(i + 1, i + 14).join("\n").match(/^\s*("""|''')([\s\S]*?)\1/); d = t ? t[2].trim() : ""; } if (!d) for (let k = line - 2; k >= 0 && /^\s*(#|\/\/)/.test(l[k]); k--) d = l[k].replace(/^\s*(#|\/\/)\s?/, "") + (d ? " " + d : ""); return { s, d: d.replace(/\s*\n\s*/g, " ") };
}
L.registerHoverProvider(ALL, { provideHover(m, pos) { const p = pathOf(m), at = p && wordAt(p, pos.lineNumber, pos.column), d = at?.code && definitions(p, pos.lineNumber, pos.column)[0]; if (!d || /\.json$/.test(d.path)) return null; const a = about(d.path, d.line), one = d.path === p ? "" : `${a.d ? "\n\n" : ""}${base(d.path)}, line ${d.line}`; return { range: new monaco.Range(pos.lineNumber, at.a, pos.lineNumber, at.b), contents: [{ value: "```" + m.getLanguageId() + "\n" + a.s + "\n```" }, ...(a.d || one ? [{ value: a.d + one }] : [])] }; } });
/** The members of a class, also those of the class above it: methods, fields and what its methods set on self */
export function members(cls, seen = new Set()) {
  if (!cls || seen.has(cls)) return []; seen.add(cls);
  for (const p of Object.keys(files.value).filter(py)) {
    const l = symbols(files.value[p].text, p), k = l.find((o) => o.k === "symClass" && o.n === cls); if (!k) continue; const r = rows(p), out = new Map();
    for (const o of l) if (o.k === "symMethod" && o.line > k.line && o.line <= k.end && o.in?.n === cls && !/^__/.test(o.n)) out.set(o.n, { n: o.n, d: about(p, o.line).s, f: true });
    for (const x of r.slice(k.line, k.end)) { const a = x.match(/^\s*self\.(\w+)\s*(?::[^=]+)?=(?!=)/) || x.match(/^ {4}(\w+)\s*(?::[^=]+)?(?:=(?!=).*)?$/); if (a && /[:=]/.test(x) && !out.has(a[1])) out.set(a[1], { n: a[1], d: x.trim() }); }
    for (const b of (r[k.line - 1].match(/\(([^)]*)\)/)?.[1] || "").split(",")) for (const x of members(b.trim(), seen)) if (!out.has(x.n)) out.set(x.n, x); return [...out.values()];
  } return [];
}
/** Of which class is "self", "self.settings" or "state" in this line? */
export function typeOf(p, line, what) {
  const r = rows(p), cls = symbols(files.value[p].text, p).filter((o) => o.k === "symClass" && o.line <= line && o.end >= line).at(-1); if (what === "self") return cls?.n; if (/^[A-Z]\w*$/.test(what)) return what;
  const w = what.replace(/^self\./, ""); if (/\./.test(w)) return ""; const src = r.slice(0, line).join("\n"), known = (t) => (t && members(t).length ? t : ""); return known(src.match(new RegExp(`(?:self\\.)?\\b${w}\\s*=\\s*([A-Z]\\w*)\\(`))?.[1]) || known(src.match(new RegExp(`\\b${w}\\s*:\\s*([A-Z]\\w*)`))?.[1]);
}
L.registerCompletionItemProvider("python", { triggerCharacters: ["."], provideCompletionItems(m, pos) {
  const p = pathOf(m), before = m.getLineContent(pos.lineNumber).slice(0, pos.column - 1), a = before.match(/([A-Za-z_][\w.]*)\.(\w*)$/); if (!p || !a || /^[^"']*(["'])(?:(?!\1).)*$/.test(before) || /#/.test(before)) return { suggestions: [] };
  const range = new monaco.Range(pos.lineNumber, pos.column - a[2].length, pos.lineNumber, pos.column), K = L.CompletionItemKind; return { suggestions: members(typeOf(p, pos.lineNumber, a[1])).map((x) => ({ label: x.n, kind: x.f ? K.Method : /^[A-Z_]+$/.test(x.n) ? K.EnumMember : K.Field, detail: x.d.length > 60 ? x.d.slice(0, 57) + "…" : x.d, insertText: x.n, range, sortText: (x.n[0] === "_" ? "z" : "a") + x.n })) };
} });
