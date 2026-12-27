// Shows a Markdown text as calm, formatted text. Builds real elements, never HTML from the file, so any file of his is safe.
import { h } from "vue";
import { strip } from "../../core/rules.js";
const INLINE = /(`+[^`]+`+|\*\*[^*]+\*\*|__[^_]+__|!?\[[^\]]*\]\([^)]*\)|\*[^*\s][^*]*\*)/;
const line = (t) => t.split(INLINE).map((x, i) => { if (!(i % 2)) return x; if (x[0] === "`") return h("code", x.replace(/^`+|`+$/g, "")); if (/^(\*\*|__)/.test(x)) return h("b", line(x.slice(2, -2))); if (x[0] === "*") return h("i", x.slice(1, -1)); const m = x.match(/^!?\[([^\]]*)\]\(([^)\s]*)/); return h("span", { class: "lk", title: m[2] }, m[1] || m[2]); });
function blocks(text) {
  const out = [], L = strip(text).replace(/\t/g, "    ").split(/\r?\n/); let p = [], list = null; const par = () => { if (p.length) out.push(h("p", line(p.join(" ")))); p = []; }, end = () => { par(); if (list) out.push(h("ul", list.map((x) => h("li", { style: { "--d": x.d }, "data-n": x.n }, line(x.t))))); list = null; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i], x = l.trim(); let m;
    if ((m = x.match(/^(```|~~~)/))) { end(); const c = []; while (++i < L.length && !L[i].trim().startsWith(m[1])) c.push(L[i]); out.push(h("pre", c.join("\n"))); }
    else if ((m = x.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { end(); out.push(h("h" + Math.min(5, m[1].length + 2), { class: "m" + Math.min(3, m[1].length) }, line(m[2]))); }
    else if ((m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)) && !/^([-*] ?){3,}$/.test(x)) { par(); (list ||= []).push({ d: Math.min(4, m[1].length >> 1), n: /\d/.test(m[2]) ? m[2] : null, t: m[3].replace(/^\[ \]\s/, "☐ ").replace(/^\[x\]\s/i, "☑ ") }); }
    else if (!x) { par(); if (list && !/^\s*([-*+]|\d+[.)])\s|^\s{2,}\S/.test(L[i + 1] || "")) end(); }
    else if (/^([-*_] ?){3,}$/.test(x)) { end(); out.push(h("hr")); }
    else if (x[0] === "|" && /^\|?[\s:|-]+$/.test((L[i + 1] || "").trim())) { end(); const row = (s, t) => h("tr", s.trim().replace(/^\||\|$/g, "").split("|").map((c) => h(t, line(c.trim())))), r = [row(l, "th")]; i++; while ((L[i + 1] || "").trim()[0] === "|") r.push(row(L[++i], "td")); out.push(h("table", h("tbody", r))); }
    else if (x[0] === ">") { end(); const q = [x.replace(/^>\s?/, "")]; while ((L[i + 1] || "").trim()[0] === ">") q.push(L[++i].trim().replace(/^>\s?/, "")); out.push(h("blockquote", line(q.join(" ")))); }
    else if (/^ {4}/.test(l) && !p.length && !list) { const c = [l.slice(4)]; while (/^ {4}|^\s*$/.test(L[i + 1] ?? "x")) c.push(L[++i].slice(4)); out.push(h("pre", c.join("\n").trimEnd())); }
    else if (list && !p.length && /^\s{2,}/.test(l)) list[list.length - 1].t += " " + x;
    else { if (list) end(); p.push(x); }
  }
  end(); return out;
}
export const Md = Object.assign((p) => h("div", { class: "md" }, p.text.trim() ? blocks(p.text) : h("p", { class: "s3" }, "This file is empty.")), { displayName: "Md", props: ["text"] });
