// Ctrl K: what a few words can really do. No AI, simple rules. The bigger changes (a check, a docstring, type hints) are in tasks.js. Owner: code-edit
import { base } from "../../core/store.js";
import { tasks } from "./tasks.js";
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const kind = (path, text, line) => { const e = base(path).toLowerCase().split(".").pop(); if (/^(py|sh|bash|yaml|yml|toml|ini|cfg|conf|ps1)$/.test(e) || /^\.env|^dockerfile/i.test(base(path))) return "#"; if (/^(js|mjs|cjs|jsx|ts|tsx|c|h|cpp|cc|hpp|cs|java|rs|go)$/.test(e)) return "//"; if (/^(css|scss)$/.test(e)) return "/*"; if (/^(vue|html|htm|xml|svg|md|urdf|xacro)$/.test(e)) { if (/^(vue|html|htm)$/.test(e)) { const up = text.split("\n").slice(0, line).join("\n"); if (up.lastIndexOf("<script") > up.lastIndexOf("</script")) return "//"; if (up.lastIndexOf("<style") > up.lastIndexOf("</style")) return "/*"; } return "<!--"; } return ""; };
const note = (k, t) => (k === "/*" ? `/* ${t} */` : k === "<!--" ? `<!-- ${t} -->` : `${k} ${t}`);

/** from, to: lines, first is 1. sel: the selected text. Gives {text, say} or {err} or null when it does not understand. */
export function apply(words, { path, text, from, to, sel }) {
  const rows = text.split(/\r?\n/); while (to > from && !rows[to - 1].trim()) to--; while (from < to && !rows[from - 1].trim()) from++;   // empty lines at the edges stay as they are
  const w = words.trim().replace(/[.!?]+$/, "").replace(/^(please|kural,?|can you|could you) /i, ""), t = w.toLowerCase(), nl = text.includes("\r\n") ? "\r\n" : "\n", all = text.split(/\r?\n/), L = all.slice(from - 1, to), ind = (L.find((x) => x.trim()) || "").match(/^\s*/)[0], py = /\.pyi?$/.test(path); let m;
  const out = (lines, say) => { const r = [...all.slice(0, from - 1), ...lines, ...all.slice(to)].join(nl); return r === text ? { err: "That changes nothing here." } : { text: r, say }; };
  const part = sel && !sel.includes("\n") && sel !== L[0] ? sel : "";     // only a piece of one line is selected
  const each = (f, say) => (part ? out([L[0].replace(part, () => f(part))], say) : out(L.map(f), say));
  if ((m = /^(?:add|write|put|insert)?\s*(?:a |the )?comment(?: above| here| on top)?(?:\s*[:,]\s*|\s+(?:that says|saying|says)\s+|\s+["“])(.+?)["”]?$/i.exec(w))) { const k = kind(path, text, from - 1); return k ? out([ind + note(k, m[1]), ...L], "Comment added") : { err: "This kind of file has no comments." }; }
  if (/^(?:add|write|put)?\s*(?:a )?comment(?: above| here)?$/.test(t)) return { err: "Say what the comment should tell." };
  if (/^(comment|comment (it|this|these lines?|them)? ?out|comment out.*)$/.test(t)) { const k = kind(path, text, from - 1); return k ? out(L.map((x) => (x.trim() ? (k === "#" || k === "//" ? ind + k + " " + x.slice(ind.length) : x.match(/^\s*/)[0] + note(k, x.trim())) : x)), "Commented out") : { err: "This kind of file has no comments." }; }
  if (/^uncomment/.test(t)) return out(L.map((x) => x.replace(/^(\s*)(?:#|\/\/|<!--|\/\*) ?(.*?)(?: ?(?:-->|\*\/))?$/, "$1$2")), "Comments taken off");
  const big = tasks(w, t, { path, text, from, to, sel }); if (big) return big;
  if (/\b(upper ?case|capitals?|capital letters|big letters)\b/.test(t)) return each((x) => x.toUpperCase(), "Upper case"); if (/\b(lower ?case|small letters)\b/.test(t)) return each((x) => x.toLowerCase(), "Lower case");
  if (/^sort\b/.test(t)) { if (L.length < 2) return { err: "Select more than one line to sort." }; const s = [...L].sort((a, b) => a.localeCompare(b, "en", { numeric: true })); if (/down|descend|reverse|z to a/.test(t)) s.reverse(); return out(s, "Sorted"); }
  if (/^(delete|remove|take out|drop)( (this|these|the|it|them|selected))*( lines?| code)?$/.test(t)) return out([], `${L.length} line${L.length > 1 ? "s" : ""} deleted`);
  if (/^(duplicate|copy|repeat)\b/.test(t) && t.split(" ").length < 4) return out([...L, ...L], "Doubled");
  if (/\btry\b/.test(t) && /^(wrap|put|try|surround|add)/.test(t)) {
    const step = py ? "    " : /\n  \S/.test(text) ? "  " : /\n\t/.test(text) ? "\t" : "    ", inner = L.map((x) => (x.trim() ? step + x : x));
    if (py) return out([ind + "try:", ...inner, ind + "except Exception as error:", ind + step + "print(error)", ind + step + "raise"], "Wrapped in try and except"); if (!/^(\/\/)$/.test(kind(path, text, from - 1))) return { err: "This works in Python and JavaScript, not in this kind of file." };
    return out([ind + "try {", ...inner, ind + "} catch (error) {", ind + step + "console.error(error);", ind + step + "throw error;", ind + "}"], "Wrapped in try and catch");
  }
  if ((m = /^(?:rename|call)\s+[`"“]?([\w$.-]+?)[`"”]?\s+(?:to|as|into|->)\s+[`"“]?([\w$.-]+)[`"”]?$/i.exec(w))) { const re = new RegExp(`(?<![\\w$])${esc(m[1])}(?![\\w$])`, "g"), n = (text.match(re) || []).length; return n ? { text: text.replace(re, () => m[2]), say: `Renamed in ${n} place${n > 1 ? "s" : ""} of this file` } : { err: `“${m[1]}” is not in this file.` }; }
  if ((m = /^(?:make|set|change|put)\s+(?:it|this|that|the value|the number)\s+(?:to\s+|=\s*)?(-?[\d_.]+)\s*(ms|milliseconds?|s|sec|seconds?)?$/.exec(t))) { const src = L.join("\n"), re = /(?<![\w#.])-?\d[\d_]*(?:\.\d+)?(?![\w.])/, n = src.match(re)?.[0]; if (!n) return { err: "There is no number in these lines." }; const v = /^s/.test(m[2] || "") && /_ms\b|Ms\b|_MS\b/.test(src) ? String(+m[1] * 1000) : m[1]; return out(src.replace(re, () => v).split("\n"), `Now ${v}`); }
  if ((m = /^(?:change|set|make|put)\s+(?:the |this |it )?(?:number |value |limit |maximum |max |time )?(?:(-?[\d_.]+)\s+)?(?:to|into)\s+(-?[\d_.]+)$/.exec(t)) || (m = /^(?:change|set) (?:the )?[\w ]*?()\bto\s+(-?[\d_.]+)$/.exec(t))) {
    const src = L.join("\n"), re = m[1] ? new RegExp(`(?<![\\w.])${esc(m[1])}(?![\\w.])`) : /(?<![\w#.])-?\d[\d_]*(?:\.\d+)?(?![\w.])/; if (!re.test(src)) return { err: m[1] ? `There is no ${m[1]} in these lines.` : "There is no number in these lines." }; return out(src.replace(re, () => m[2]).split("\n"), `Now ${m[2]}`);
  }
  if ((m = /^(replace|change)\s+["“`]?(.+?)["”`]?\s+(?:with|by|to)\s+["“`]?(.+?)["”`]?$/i.exec(w))) { const src = L.join("\n"), change = /^c/i.test(m.splice(1, 1)[0]); if (change && !src.includes(m[1])) return null; return src.includes(m[1]) ? out(src.split(m[1]).join(m[2]).split("\n"), "Replaced") : { err: `“${m[1]}” is not in these lines.` }; }
  return null;
}
