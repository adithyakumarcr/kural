// small helpers for the start pages
import { h } from "vue";
// a codicon by its number, for signs that parts/icons.js does not have (today's Kural 1.3 needs a few)
export const G = Object.assign((p, { attrs }) => h("i", { ...attrs, class: ["ci", attrs.class], style: { fontSize: (p.s || 16) + "px" }, "aria-hidden": "true" }, String.fromCodePoint(p.c)), { props: ["c", "s"], displayName: "G" });

// Python in the colours of today's Kural (VS Code Dark+): a line in, [class, text] parts out
const RX = /("""[^\n]*?"""|"[^"]*"|#.*$)|(@\w+)|\b(from|import|return|if|elif|else|for|in|is|not|and|or|raise|with)\b|\b(def|class|self|None|True|False|super)\b|\b(\d[\d_]*)\b|\b([A-Z]\w*)\b|(\w+)(?=\()|(\w+)/g;
const NAMES = ["", "hs", "hf", "hc", "hk", "hn", "ht", "hf", "hv"];
export function python(line) {
  const out = []; let at = 0;
  for (const m of line.matchAll(RX)) { if (m.index > at) out.push(["", line.slice(at, m.index)]); out.push([NAMES[m.findIndex((x, i) => i && x !== undefined)], m[0]]); at = m.index + m[0].length; }
  if (at < line.length) out.push(["", line.slice(at)]); return out;
}
