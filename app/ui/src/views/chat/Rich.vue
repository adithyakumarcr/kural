<script setup>
// Kural's words: Markdown as calm text, with headings, lists (also boxes), tables, quotes and alerts, `code` and code blocks. It
// builds real elements, never HTML from the text. Links: [cell.js, line 15](cell-api/src/cell.js:15) opens the file in Code,
// [title](chat:id) a chat, https://... the browser. `repo/path.js` in code is a link, too. ![words](path) is a picture.
import { h, computed, reactive, inject } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import Code from "./CodeBlock.vue"; import Picture from "./Picture.vue";
const p = defineProps({ t: String, live: Boolean }), chat = inject("chat", null);   // the chat it stands in; none in Ask
// a name without its repository (`src/settings.js`, `preflow.py`) is a link when exactly one file of the project is meant
const found = reactive(new Map()), NAME = /^((?:[\w.@-]+\/)*[\w@-][\w.@-]*\.[A-Za-z]\w{0,7})(:\d+(?:-\d+)?| L\d+(?:-L?\d+)?|#L\d+(?:-L?\d+)?)?$/;       // with a place: a.py:4, a.py L4-L6, a.py#L4-L6
function meant(s) {
  const m = !p.live && s.match(NAME), project = S.projectId; if (!m || !project) return "";
  const key = project + " " + m[1];
  if (!found.has(key)) { found.set(key, ""); A.act("files.find", { project, q: m[1], max: 50 }).then((r) => { const l = (r.list || []).filter((f) => f === m[1] || f.endsWith("/" + m[1])); if (l.length === 1) found.set(key, l[0]); }); }
  const full = found.get(key); return full ? full + (m[2] || "") : "";
}
const INLINE = /(`[^`]+`|!\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))+\)|\*\*[^*]+\*\*|\[[^\]]*\]\([^)\s]*\)|https?:\/\/[^\s)<>]+|\*[^*\s][^*]*\*)/;
const repos = () => S.projects.find((x) => x.id === S.projectId)?.repos.map((r) => r.id) || [];
const slashes = (s) => (S.os === "win" ? s.replaceAll("\\", "/") : s);      // the AI may write web\src\a.js there; Kural's own way is web/src/a.js
const isFile = (s) => s.includes("/") && NAME.test(s) && repos().includes(s.split("/")[0]);
const outLink = (href, words = href) => h("a", { class: "link", href, target: "_blank", rel: "noreferrer", onClick: (e) => { if (S.app) { e.preventDefault(); window.kural.frame.call("os.open", { url: href }); } } }, words);
const fileLink = (words, to, cls = "link") => {
  to = slashes(to); const [, path, l, end] = to.match(/^(.*?)(?:(?::| L|#L)(\d+)(?:-L?(\d+))?)?$/) || [null, to]; const n = repos(), full = n.includes(path.split("/")[0]) ? path : n.length === 1 ? n[0] + "/" + path : path;
  return h("button", { class: cls, title: "Open " + path, onClick: () => A.openFile(full, +l || 0, +end || 0) }, words);
};
const link = (words, to) => {
  if (/^https?:/.test(to)) return h("a", { class: "link", href: to, target: "_blank", rel: "noreferrer", onClick: (e) => { if (S.app) { e.preventDefault(); window.kural.frame.call("os.open", { url: to }); } } }, inline(words));
  const chat = to.match(/^chat:(.+)/)?.[1]; if (chat) return S.chats[chat] ? h("button", { class: "link", onClick: () => A.openChat(chat) }, words) : words;
  if (/^[a-z][a-z0-9+.-]*:/i.test(to)) return words;            // javascript:, file: ... are words
  return fileLink(inline(words), to);
};
// a picture: asked for from the host, which says no to secret files and to what is outside the project
function picture(words, to) {
  const path = to.trim().replace(/\s+("[^"]*"|'[^']*')$/, "").replace(/^<(.*)>$/, "$1"), web = /^https?:\/\//i.test(path);
  if (!web && /^[a-z][a-z0-9+.-]+:/i.test(path)) return words;
  const at = chat ? { id: chat.value.id } : { project: S.projectId }, named = () => [words, words && words !== path ? " " : "", words === path ? "" : h("span", { class: "s3 mono" }, path)], quiet = ({ t } = {}) => (web ? h("span", [outLink(path, named()), t ? h("span", { class: "s3 why" }, t) : null]) : fileLink(named(), path, "link quiet"));
  return h(Picture, { key: path, id: (at.id || at.project) + " " + path, web: web ? path : "", alt: words, load: () => A.call("chat.picture", { ...at, path }) }, { gone: quiet });
}
function inline(t) {
  return String(t).split(INLINE).map((x, i) => {
    if (!(i % 2) || !x) return x;
    if (x[0] === "`") { const s = x.slice(1, -1); const at = slashes(s), to = isFile(at) ? at : meant(at); return to ? fileLink(s, to, "link mono") : h("code", { class: "mono" }, s); }
    if (x.startsWith("**")) return h("b", inline(x.slice(2, -2))); if (x[0] === "*") return h("em", x.slice(1, -1));
    if (x[0] === "h") return outLink(x); if (x[0] === "!") { const m = x.match(/^!\[([^\]]*)\]\(([\s\S]*)\)$/); return picture(m[1], m[2]); }
    const m = x.match(/^\[([^\]]*)\]\(([^)]*)\)$/); return link(m[1], m[2]);
  });
}
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, BOX = /^\[([ xX])\]\s+/;
const KIND = { NOTE: "Note", TIP: "Tip", IMPORTANT: "Important", WARNING: "Warning", CAUTION: "Careful" };
// a cell that is only a number (with its unit) or only yes/no is coloured as in code
const NUM = /^[+\-−~≈<>≤≥±]?\s?[€$£]?\d[\d.,:' \u2009]*(\s?(%|ms|s|min|h|d|mm|cm|m|g|kg|V|A|W|Hz|kHz|°C|°|[kMG]B|px|x|k|M|GB\/s|MB\/s))?$/;
// a cell with a sentence gets room for it: squeezed to its longest word it made the whole row tall
const kindOfCell = (s) => (NUM.test(s) ? "n" : /^(yes|no|true|false)$/i.test(s) ? "b" : s.length > 90 ? "xl" : s.length > 36 ? "l" : null);
function render(text) {
  const L = text.replace(/\t/g, "    ").split("\n"), out = []; let i = 0;
  const item = (s) => { const b = s.match(BOX); return b ? [h("span", { class: "ck" + (b[1] === " " ? "" : " on"), role: "img", "aria-label": b[1] === " " ? "open" : "done" }, b[1] === " " ? "" : h("i", { class: "ci" }, "\uEAB2")), " ", ...inline(s.slice(b[0].length))] : inline(s); };
  const lists = (ind) => { const first = L[i].match(ITEM), num = /\d/.test(first[2]), li = []; while (i < L.length) { const m = L[i].match(ITEM); if (!m) { if (/^\s{2,}\S/.test(L[i]) && li.length) { li.at(-1).push(" ", ...inline(L[i++].trim())); continue; } if (!L[i].trim() && ITEM.test(L[i + 1] || "") && /\d/.test((L[i + 1].match(ITEM) || [])[2]) === num) { i++; continue; } break; } const d = m[1].length; if (d > ind + 1) { li.at(-1)?.push(lists(d)); continue; } if (d < ind - 1 || /\d/.test(m[2]) !== num) break; li.push([...item(m[3])]); i++; } return h(num ? "ol" : "ul", num ? { start: +first[2].slice(0, -1) || 1 } : null, li.map((x) => h("li", x))); };
  while (i < L.length) {
    const l = L[i], x = l.trim(); let m; if (!x) { i++; continue; }
    if ((m = x.match(/^```+\s*([\w+-]*)/))) { const c = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) c.push(L[i++]); i++; out.push(h(Code, { code: c.join("\n"), lang: m[1] })); continue; }
    if ((m = x.match(/^(#{1,4})\s+(.*)$/))) { out.push(h(m[1].length < 3 ? "h2" : "h3", inline(m[2]))); i++; continue; }
    if (/^([-*_] ?){3,}$/.test(x)) { i++; continue; }
    if (x[0] === "|" && /^\|?[\s:|-]+\|[\s:|-]*$/.test((L[i + 1] || "").trim())) { const row = (s, t) => h("tr", s.trim().replace(/^\||\|$/g, "").split("|").map((c) => h(t, t === "td" ? { class: kindOfCell(c.trim().replace(/^`([^`]*)`$/, "$1")) } : null, inline(c.trim())))), head = row(l, "th"), body = []; i += 2; while (L[i]?.trim()[0] === "|") body.push(row(L[i++], "td")); out.push(h("div", { class: "rtab scroll" }, h("table", [h("thead", head), h("tbody", body)]))); continue; }
    if (ITEM.test(l)) { out.push(lists(l.match(/^\s*/)[0].length)); continue; }
    if (x[0] === ">") { const q = []; while (L[i]?.trim()[0] === ">") q.push(L[i++].trim().replace(/^>\s?/, "")); const k = q[0]?.match(/^\[!(\w+)\]\s*$/)?.[1]?.toUpperCase(); out.push(KIND[k] ? h("blockquote", { class: k === "WARNING" || k === "CAUTION" ? "al warn" : "al" }, [h("b", KIND[k]), h("div", inline(q.slice(1).join(" ")))]) : h("blockquote", inline(q.join(" ")))); continue; }
    const par = []; while (i < L.length && L[i].trim() && !ITEM.test(L[i]) && !/^\s*(```|#{1,4}\s|\||>)/.test(L[i])) par.push(L[i++].trim()); if (!par.length) par.push(L[i++].trim()); out.push(h("p", inline(par.join(" "))));
  }
  return out;
}
// while it is written, a half link or half `code` at the end waits until it is complete
const half = (t) => t.replace(/!?\[[^\]\n]*(\](\((?:[^()\n]|\([^()\n]*\)?)*)?)?$/, "").replace(/(^|[^`])`[^`\n]*$/, "$1").replace(/\*\*[^*\n]*$/, "");
// an answer's summary at its very start stands apart, also while it is written
const SHORT = /^\s*\*\*In short:?\*\*:?[ \t]*/;
const Out = () => {
  const t = p.live ? half(p.t || "").replace(/^\s*\*\*In short:?\*?\*?$/, "") : p.t || "", m = t.match(SHORT); if (!m) return render(t);
  const rest = t.slice(m[0].length), end = rest.search(/\n[ \t]*\n/), sum = (end < 0 ? rest : rest.slice(0, end)).trim();
  return [h("div", { class: "inshort" }, [h("b", "In short"), h("p", inline(sum.replace(/\n/g, " ")))]), ...(end < 0 ? [] : render(rest.slice(end)))];
};
</script>
<template><div class="rich"><Out /></div></template>
<style scoped>
.rich{max-width:760px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow-wrap:anywhere;font-size:14px;line-height:22px}
.rich :deep(h2){font-size:16px;line-height:24px;margin-top:12px}.rich :deep(h3){font-size:14px;line-height:22px;margin-top:4px}.rich :deep(h2:first-child){margin-top:0}.rich :deep(h2+*){margin-top:-4px}
.rich :deep(ul),.rich :deep(ol){padding-left:20px;display:grid;gap:4px}.rich :deep(li)::marker{color:var(--accent-text)}.rich :deep(ol>li)::marker{font-variant-numeric:tabular-nums}.rich :deep(li>ul),.rich :deep(li>ol){margin-top:4px}.rich :deep(li .ck){vertical-align:-3px;font-size:12px}.rich :deep(li .ck.on){background:var(--accent-fill);border-color:var(--accent-fill);color:var(--accent-on-fill)}
.rich :deep(.mono){font-size:13px}.rich :deep(code){color:var(--syntax-string)}.rich :deep(em){font-style:italic}.rich :deep(blockquote){padding-left:12px;border-left:2px solid color-mix(in srgb,var(--accent-focus) 60%,var(--line2));color:var(--t2)}.rich :deep(blockquote.al){color:var(--t1)}.rich :deep(blockquote.al>b){color:var(--accent-text)}.rich :deep(blockquote.warn){border-color:var(--mark)}.rich :deep(blockquote.warn>b){color:var(--warning-text)}
.rich :deep(:is(h2,h3) :is(.mono,code)){font-family:inherit;font-size:inherit;font-weight:inherit;line-height:inherit;color:inherit}.rich :deep(.link){display:inline;text-align:left;border-radius:4px}.rich :deep(.link.quiet){color:var(--t2)}.rich :deep(:is(p,li,td,th,b,em)>.mono){line-height:1}
.rich :deep(.rtab){overflow-x:auto;overflow-wrap:normal;word-break:normal;border:1px solid var(--line);border-radius:8px}.rich :deep(table){border-collapse:collapse;font-size:13px;line-height:20px;width:100%}
.rich :deep(th){text-align:left;font-weight:600;color:var(--accent-text);background:var(--accent-soft);border-bottom:1px solid color-mix(in srgb,var(--accent-focus) 55%,transparent)}.rich :deep(th),.rich :deep(td){padding:7px 12px;min-width:48px;vertical-align:top}.rich :deep(td){border-bottom:1px solid var(--line)}.rich :deep(tbody tr:nth-child(even)){background:var(--zebra)}.rich :deep(tbody tr:last-child td){border-bottom:0}
.rich :deep(td.n){color:var(--syntax-number);font-variant-numeric:tabular-nums;white-space:nowrap}.rich :deep(td.b){color:var(--syntax-keyword)}.rich :deep(td.l){min-width:180px}.rich :deep(td.xl){min-width:300px}.rich :deep(.why){display:block;font-size:12px;line-height:18px}.rich :deep(td:is(.n,.b) code){color:inherit}.rich :deep(li:has(>.ck)){list-style:none;margin-left:-18px}
.rich :deep(.inshort){padding:8px 12px;border-left:2px solid var(--accent-focus);border-radius:0 8px 8px 0;background:var(--accent-soft)}.rich :deep(.inshort>b){display:block;font-size:12px;line-height:18px;color:var(--accent-text)}
.rich{--zebra:color-mix(in srgb,var(--accent-focus) 6%,transparent)}
</style>
