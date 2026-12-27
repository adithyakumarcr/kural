// Which rule files does a project have? Found by their names, so it also works for his own folder.
import { S } from "./store.js";
import { SUMS, RULE_FILES } from "../data/rulefiles.js";
export const isRule = (p) => /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS|AGENTS\.override|GEMINI)\.md$|(^|\/)\.(claude|kural|windsurf)\/rules\/.+\.md$|(^|\/)\.cursor\/rules\/.+\.mdc?$|(^|\/)\.github\/(copilot-instructions|instructions\/.+)\.md$|(^|\/)\.(cursorrules|windsurfrules)$/i.test(p);
const FRONT = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/, isMain = (p) => /(^|\/)(CLAUDE|AGENTS)\.md$/i.test(p);
export const strip = (t) => t.replace(FRONT, "");         // the text without the settings at the top
export const points = (t) => strip(t).split("\n").filter((l) => /^\s*[-*] /.test(l)).length;
const field = (t, k) => { const m = (t.match(FRONT)?.[1] || "").match(new RegExp(`^${k}:[ \\t]*(.*(?:\\r?\\n[ \\t]*- .*)*)`, "m")); return m ? m[1].trim() : ""; };

// ---------- one line about a file
const words = (t) => t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(^|\s)@(?:\.{0,2}\/)?(?:[\w.-]+\/)*([\w.-]+\.\w+)/g, "$1$2").replace(/[`*]|__/g, "").replace(/\s+/g, " ").trim(), cut = (s, n) => (s.length > n ? s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,;:.]$/, "") + " …" : s);
const sentences = (s) => s.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9"'`(])/), fill = (list, n) => { let o = list[0] || ""; for (const x of list.slice(1)) { if ((o + " " + x).length > n) break; o += " " + x; } return o; };
function look(text) {   // the parts of a Markdown text that say something: headings, paragraphs, points
  const heads = [], paras = [], pts = [], links = []; let p = [], code = false; const end = () => { const s = words(p.join(" ")); p = []; if (s && !/:$/.test(s) && !/^this file (provides|gives|contains)\b.*(guidance|instructions|notes)|^<!--/i.test(s)) paras.push(s); };
  for (const l of strip(text).replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) { const x = l.trim(); if (/^(```|~~~)/.test(x)) { end(); code = !code; continue; } if (code) continue;
    if (!x || /^([-*_] ?){3,}$/.test(x) || /^[|>]/.test(x)) end(); else if (/^#/.test(x)) { end(); heads.push(words(x.replace(/^#+\s*/, ""))); } else if (/^@\S+$/.test(x)) { end(); links.push(x.slice(1).split("/").pop()); } else if (/^([-*+]|\d+[.)])\s/.test(x)) { end(); pts.push(words(x.replace(/^\S+\s+(\[.\]\s*)?/, ""))); } else if (/^ {2,}|^\t/.test(l) && pts.length && !p.length) pts[pts.length - 1] += " " + words(x); else p.push(x); }
  end(); return { heads, paras, pts, links };
}
const first = (path) => { for (const k in RULE_FILES) if (RULE_FILES[k][path]) return RULE_FILES[k][path]; };
// Kural's own words for the examples, as long as every line they stand for is still in the file. For all other files the words come from the file itself.
export function sumOf(path, text) {
  const was = SUMS[path] && first(path); if (was) { const now = new Set(text.split("\n")); if (was.split("\n").every((l) => now.has(l))) return SUMS[path]; }
  const said = words(field(text, "description").replace(/^["']|["']$/g, "")), { heads, paras, pts, links } = look(text); const dot = (x) => cut(x, 130).replace(/([\p{L}\d)])$/u, "$1."); if (said) return dot(said);
  if (paras.length) return cut(fill(sentences(paras[0]), 110), 130); if (pts.length) return cut(fill(pts.map((x) => x.replace(/[.;]?$/, ".")), 110), 130); if (links.length) return `Points to ${links.slice(0, 3).join(" and ")}.`;
  return heads.length ? dot((heads.length > 1 ? heads.slice(1) : heads).slice(0, 5).join(", ")) : "Empty.";
}
// the same for a memory he wrote himself: the first sentence of every part
export const memorySum = (text) => { const { paras, pts } = look(text), l = [...paras, ...pts].map((x) => sentences(x)[0]); return cut(fill(l, 260), 300); };

// ---------- a rule may count for some files only: `paths:` (Claude), `globs:` (Cursor), `applyTo:` (Copilot)
export function pathsOf(text) {
  if (/^alwaysApply:\s*true/m.test(text.match(FRONT)?.[1] || "")) return []; const v = field(text, "paths") || field(text, "globs") || field(text, "applyTo"); if (!v) return [];
  return v.replace(/^\[|\]$/g, "").split(/\r?\n|,(?![^{]*\})/).map((x) => x.trim().replace(/^- */, "").replace(/^["']|["'],?$/g, "").trim()).filter((x) => x && !/^\*\*?(\/\*)?$/.test(x));
}
export function onlyFor(list) {
  if (!list.length) return ""; const ext = new Set(), dirs = new Set(), names = new Set();
  for (const p of list) { const m = p.match(/\*\.(\{([^}]+)\}|[\w.]+)$/); if (m) (m[2] || m[1]).split(",").forEach((e) => ext.add("." + e.trim())); else if (/[*?]/.test(p)) dirs.add(p.split(/\/?[*?]/)[0] || "some folders"); else names.add(p.split("/").pop()); }
  const and = (s) => [...s].join(", ").replace(/, ([^,]*)$/, " and $1"); if (ext.size && ext.size < 4 && !dirs.size && !names.size) return `for ${and(ext)} files`;
  if (dirs.size && dirs.size < 3 && !ext.size && !names.size) return `for files in ${and(dirs)}`; return names.size && names.size < 3 && !ext.size && !dirs.size ? `for ${and(names)}` : "for some files";
}

// ---------- all of them
const join = (dir, p) => { const out = dir ? dir.split("/") : []; for (const x of p.split("/")) if (x === "..") out.pop(); else if (x && x !== ".") out.push(x); return out.join("/"); };
// CLAUDE.md can bring in other files with @docs/style.md. They count too, wherever they are.
const brought = (path, text) => [...strip(text).matchAll(/(?:^|\s)@((?:\.{0,2}\/)?[\w.\-/]+\.mdc?)\b/gm)].map((m) => join(path.split("/").slice(0, -1).join("/"), m[1])).filter((p) => !/(readme|changelog|contributing|license)\.md$/i.test(p));
// -> [{path, name, repo, dir, sum, points, text, paths, only, note}] : by repo as in the project, CLAUDE.md and AGENTS.md first, then the rest by name
export function ruleFiles(pid = S.projectId) {
  const all = S.files[pid] || {}, p = S.projects.find((x) => x.id === pid), order = (p?.repos || []).map((r) => r.id), out = new Set((p?.gone || []).map((r) => r.id)), at = (r) => (order.indexOf(r) + 1 || 99);
  const list = new Set(Object.keys(all).filter(isRule)); for (const q of list) if (/CLAUDE[^/]*\.md$/i.test(q)) for (const b of brought(q, all[q].text)) if (all[b]) list.add(b);   // a Set goes on with what is added meanwhile
  const shadow = (q) => { if (!/(^|\/)AGENTS\.md$/i.test(q)) return ""; const d = q.slice(0, -9), c = [d + "CLAUDE.md", d + ".claude/CLAUDE.md"].find((x) => all[x]); return c && !brought(c, all[c].text).includes(q) ? "Claude reads CLAUDE.md instead" : ""; };
  return [...list].filter((q) => !out.has(q.split("/")[0])).map((path) => { const text = all[path].text, a = path.split("/"), name = a.pop(), paths = pathsOf(text); return { path, name, repo: a[0] || "", dir: a.slice(1).join("/"), sum: sumOf(path, text), points: points(text), text, paths, only: onlyFor(paths), note: shadow(path) }; })
    .sort((a, b) => at(a.repo) - at(b.repo) || a.repo.localeCompare(b.repo) || isMain(b.path) - isMain(a.path) || (isMain(a.path) ? a.path.split("/").length - b.path.split("/").length || /AGENTS/i.test(a.name) - /AGENTS/i.test(b.name) : 0) || a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
}
// where a new rule file goes: CLAUDE.md and AGENTS.md at the top of the repo, everything else in .claude/rules
export function rulePath(repo, name) { const n = name.trim().replace(/\s+/g, "-").replace(/(\.md)?$/i, ".md"); return `${repo}/${/^(CLAUDE|AGENTS)\.md$/i.test(n) ? n.toUpperCase().replace(".MD", ".md") : ".claude/rules/" + n.toLowerCase()}`; }
export const memoryOf = (pid = S.projectId) => S.memory[pid] || null;   // {at, sum, text} or null
