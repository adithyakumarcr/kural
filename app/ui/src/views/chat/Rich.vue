<script setup>
// Kural's words: Markdown as calm text, with headings, lists (also boxes), tables, quotes and alerts, `code` and code blocks. It
// builds real elements, never HTML from the text. Links: [cell.js, line 15](cell-api/src/cell.js:15) opens the file in Code,
// [title](chat:id) a chat, https://... the browser. `repo/path.js` in code is a link, too. ![words](path) is a picture.
import { h, computed, reactive, inject } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import Code from "./CodeBlock.vue"; import Picture from "./Picture.vue"; import { blocks, open } from "./md.js";
const p = defineProps({ t: String, live: Boolean }), chat = inject("chat", null);   // the chat it stands in; none in Ask
// a name without its repository (`src/settings.js`, `preflow.py`) is a link when exactly one file of the project is meant
const found = reactive(new Map()), NAME = /^((?:[\w.@-]+\/)*[\w@-][\w.@-]*\.[A-Za-z]\w{0,7})(:\d+(?:-\d+)?| L\d+(?:-L?\d+)?|#L\d+(?:-L?\d+)?)?$/;       // with a place: a.py:4, a.py L4-L6, a.py#L4-L6
function meant(s) {
  const m = !p.live && s.match(NAME), project = S.projectId; if (!m || !project) return "";
  const key = project + " " + m[1];
  if (!found.has(key)) { found.set(key, ""); A.act("files.find", { project, q: m[1], max: 50 }).then((r) => { const l = (r.list || []).filter((f) => f === m[1] || f.endsWith("/" + m[1])); if (l.length === 1) found.set(key, l[0]); }); }
  const full = found.get(key); return full ? full + (m[2] || "") : "";
}
// `code`, a picture, **bold** (with `code` in it), *slanted*, ~~gone~~, [words](to), an address, a sign with \ before it, <br>, &lt;
// `__init__` stays as it is: here it is a name more often than bold. 2*3*4 stays a sum.
const INLINE = new RegExp("(" + [/(?<!`)(`+)(?!`)[\s\S]+?(?<!`)\2(?!`)/, /!\[[^\]\n]{0,600}\]\((?:[^()\n]|\([^()\n]*\))+\)/, /\*\*\*[^*\s][^*]*\*\*\*/, /\*\*(?=[^\s*])(?:`[^`]*`|[^*`]|\*(?!\*))+\*\*/, /\[(?:[^[\]\n]|\[[^\]\n]{0,300}\]){0,600}\]\((?:<[^<>\n]*>|(?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"\n]*")?\)/,
  /<https?:\/\/[^\s<>]+>/, /https?:\/\/(?:[^\s()<>"`]|\([^\s()<>]*\))+(?<![.,;:!?'*_~|])/, /(?<![\w*])\*(?=[^\s*])(?:`[^`]*`|[^*`])*?(?<!\s)\*(?![\w*])/, /(?<![\w_/\\.-])_(?=[^\s_])(?:`[^`]*`|[^_`\n])*?(?<!\s)_(?![\w_/\\.-])/, /(?<![\w_])__(?=[^\s_])[^_\n]* [^_\n]*(?<!\s)__(?![\w_])/, /~~(?=[^\s~])[^~\n]+~~/, /\\[*_`[\]#|<>~]/, /<br\s*\/?>/, /&(?:amp|lt|gt|quot|apos|nbsp|#39);/].map((r) => r.source).join("|") + ")", "gi");
const SIGN = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: "\u00a0" };
const repos = () => S.projects.find((x) => x.id === S.projectId)?.repos.map((r) => r.id) || [];
const slashes = (s) => (S.os === "win" ? s.replaceAll("\\", "/") : s);      // the AI may write web\src\a.js there; Kural's own way is web/src/a.js
const isFile = (s) => s.includes("/") && NAME.test(s) && repos().includes(s.split("/")[0]);
const outLink = (href, words = href) => h("a", { class: "link", href, target: "_blank", rel: "noreferrer", onClick: (e) => { if (S.app) { e.preventDefault(); window.kural.frame.call("os.open", { url: href }); } } }, words);
const fileLink = (words, to, cls = "link") => {
  to = slashes(to); const [, path, l, end] = to.match(/^(.*?)(?:(?::| L|#L)(\d+)(?:-L?(\d+))?)?$/) || [null, to];
  return h("button", { class: cls, title: "Open " + path, onClick: () => A.openNamed(path, +l || 0, +end || 0) }, words);
};
const link = (words, to) => {
  if (/^https?:/.test(to)) return h("a", { class: "link", href: to, target: "_blank", rel: "noreferrer", onClick: (e) => { if (S.app) { e.preventDefault(); window.kural.frame.call("os.open", { url: to }); } } }, inline(words));
  const chat = to.match(/^chat:(.+)/)?.[1]; if (chat) return S.chats[chat] ? h("button", { class: "link", onClick: () => A.openChat(chat) }, words) : words;
  if (/^[a-z][a-z0-9+.-]*:(?!\d+(-\d+)?$)/i.test(to) && !(S.os === "win" && /^[a-z]:[\\/]/i.test(to))) return words;            // javascript:, file: ... are words; a.py:5 and C:\\a.py are not
  let path = to; try { path = decodeURIComponent(to); } catch {}      // my%20file.py
  return fileLink(inline(words), path);
};
// a picture: asked for from the host, which says no to secret files and to what is outside the project
function picture(words, to) {
  const path = to.trim().replace(/\s+("[^"]*"|'[^']*')$/, "").replace(/^<(.*)>$/, "$1"), web = /^https?:\/\//i.test(path);
  if (!web && /^[a-z][a-z0-9+.-]+:/i.test(path)) return words;
  const at = chat ? { id: chat.value.id } : { project: S.projectId }, named = () => [words, words && words !== path ? " " : "", words === path ? "" : h("span", { class: "s3 mono" }, path)], quiet = ({ t } = {}) => (web ? h("span", [outLink(path, named()), t ? h("span", { class: "s3 why" }, t) : null]) : h("span", [fileLink(named(), path, "link quiet"), t ? h("span", { class: "s3 why" }, t) : null]));
  return h(Picture, { key: path, id: (at.id || at.project) + " " + path, web: web ? path : "", alt: words, load: () => A.call("chat.picture", { ...at, path }) }, { gone: quiet });
}
const code = (s) => { const at = slashes(s), to = isFile(at) ? at : meant(at); return to ? fileLink(s, to, "link mono") : h("code", { class: "mono" }, s); };
function drawn(x) {
  const c = x[0], mid = (n) => inline(x.slice(n, -n));
  if (c === "`") { const n = x.match(/^`+/)[0].length, s = x.slice(n, -n); return code(/^ .*\S.* $/s.test(s) ? s.slice(1, -1) : s); }
  if (x.startsWith("***")) return h("b", [h("em", mid(3))]); if (x.startsWith("**") || x.startsWith("__")) return h("b", mid(2)); if (c === "*" || c === "_") return h("em", mid(1)); if (c === "~") return h("s", mid(2));
  if (c === "\\") return x[1]; if (c === "&") return SIGN[x.slice(1, -1).toLowerCase()]; if (/^<br/i.test(x)) return h("br"); if (c === "<") return outLink(x.slice(1, -1)); if (c === "h" || c === "H") return outLink(x);
  if (c === "!") { const m = x.match(/^!\[([^\]]*)\]\(([\s\S]*)\)$/); return picture(m[1], m[2]); }
  const n = x.lastIndexOf("]("); return link(x.slice(1, n), x.slice(n + 2, -1).replace(/\s+"[^"]*"$/, "").replace(/^<(.*)>$/, "$1"));
}
function inline(t) {
  const s = String(t), out = []; let at = 0;
  for (const m of s.matchAll(INLINE)) { if (m.index > at) out.push(s.slice(at, m.index)); out.push(drawn(m[0])); at = m.index + m[0].length; }
  if (at < s.length || !out.length) out.push(s.slice(at)); return out;
}
const KIND = { NOTE: "Note", TIP: "Tip", IMPORTANT: "Important", WARNING: "Warning", CAUTION: "Careful" };
// a cell that is only a number (with its unit) or only yes/no is coloured as in code
const NUM = /^[+\-−~≈<>≤≥±]?\s?[€$£]?\d[\d.,:' \u2009]*(\s?(%|ms|s|min|h|d|mm|cm|m|g|kg|V|A|W|Hz|kHz|°C|°|[kMG]B|px|x|k|M)(\/(s|min|h))?)?$/;
// a cell with a sentence gets room for it: squeezed to its longest word it made the whole row tall
const kindOfCell = (s) => (NUM.test(s) ? "n" : /^(yes|no|true|false)$/i.test(s) ? "b" : s.length > 90 ? "xl" : s.length > 36 ? "l" : null);
// Lines he wrote as lines (a poem, an address, two spaces at the end) stay lines. A text that was only broken at the edge, every line about as long, is one again.
const lines = (raw, item) => { const l = raw.map((x) => x.trim().replace(/\\$/, "")), hard = raw.slice(0, -1).some((x) => /( {2,}|\\)$/.test(x)); return l.length > 1 && (hard || (!item && (l.slice(0, -1).some((x) => x.length < 64) || l.every((x) => /[.!?:][*"”)]*\s*$/.test(x))))) ? l.flatMap((x, i) => (i ? [h("br"), ...inline(x)] : inline(x))) : inline(l.join(" ")); };
// a cell: only `code`, or a number, is asked for what it is without its signs
const cell = (t, a) => (c, i) => h(t, { class: [t === "td" ? kindOfCell(c.replace(/^`([^`]*)`$/, "$1")) : null, a[i]] }, inline(c));
// Arabic and Hebrew are read from the right: every paragraph, list and table looks at its own first letters
const dir = "auto", DRAW = {
  code: (b) => h(Code, { code: b.code, lang: b.lang, live: p.live }), h: (b) => h(b.n < 3 ? "h2" : "h3", { dir }, inline(b.t)),
  table: (b) => h("div", { class: "rtab scroll" }, h("table", { dir }, [h("thead", h("tr", b.head.map(cell("th", b.align)))), h("tbody", b.body.map((r) => h("tr", r.map(cell("td", b.align)))))])),
  list: (b) => h(b.num ? "ol" : "ul", { dir, start: b.num ? b.start : null }, b.items.map((x) => h("li", [x.box === undefined ? null : h("span", { class: "ck" + (x.box ? " on" : ""), role: "img", "aria-label": x.box ? "done" : "open" }, x.box ? h("i", { class: "ci" }, "\uEAB2") : ""), x.box === undefined ? null : " ", x.kids.map((k, i) => (!i && k.k === "p" ? lines(k.lines, true) : DRAW[k.k](k, true)))]))),
  quote: (b) => (KIND[b.kind] ? h("blockquote", { class: b.kind === "WARNING" || b.kind === "CAUTION" ? "al warn" : "al" }, [h("b", KIND[b.kind]), b.kids.map((k) => DRAW[k.k](k, true))]) : h("blockquote", b.kids.map((k) => DRAW[k.k](k)))),
  p: (b, item) => { const sum = b.lines.map((x) => x.trim()).join(" "); return SHORT.test(sum) ? short(sum.replace(SHORT, "")) : h("p", { dir }, lines(b.lines, item)); },
};
const render = (text) => blocks(text).map((b) => DRAW[b.k](b));
// while it is written, a half link or half `code` at the end waits until it is complete
const half = (t) => (open(t) ? t : t.replace(/!?\[[^\]\n]*(\](\((?:[^()\n]|\([^()\n]*\)?)*)?)?$/, "").replace(/(^|[^`])`[^`\n]*$/, "$1").replace(/\*\*[^*\n]*$/, ""));
// an answer's summary at its very start stands apart, also while it is written
const SHORT = /^\s*\*\*In short:?\*\*:?[ \t]*/, short = (t) => h("div", { class: "inshort" }, [h("b", "In short"), h("p", { dir: "auto" }, inline(t))]);      // (sometimes it comes second: drawn the same)
const Out = () => {
  const t = p.live ? half(p.t || "").replace(/^\s*\*\*In short:?\*?\*?$/, "") : p.t || "", m = t.match(SHORT); if (!m) return render(t);
  const rest = t.slice(m[0].length), end = rest.search(/\n[ \t]*\n/), sum = (end < 0 ? rest : rest.slice(0, end)).trim();
  return [short(sum.replace(/\n/g, " ")), ...(end < 0 ? [] : render(rest.slice(end)))];
};
</script>
<template><div class="rich"><Out /></div></template>
<style scoped>
.rich{max-width:760px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow-wrap:anywhere;font-size:14px;line-height:22px}
.rich :deep(h2){font-size:16px;line-height:24px;margin-top:12px}.rich :deep(h3){font-size:14px;line-height:22px;margin-top:4px}.rich :deep(h2:first-child){margin-top:0}.rich :deep(h2+*){margin-top:-4px}
.rich :deep(ul),.rich :deep(ol){padding-inline-start:20px;display:grid;gap:4px}.rich :deep(li)::marker{color:var(--accent-text)}.rich :deep(ol>li)::marker{font-variant-numeric:tabular-nums}.rich :deep(li>ul),.rich :deep(li>ol){margin-top:4px}.rich :deep(li .ck){vertical-align:-3px;font-size:12px}.rich :deep(li .ck.on){background:var(--accent-fill);border-color:var(--accent-fill);color:var(--accent-on-fill)}
.rich :deep(li>:is(p,blockquote,.cb,.rtab,h3)){margin:8px 0}.rich :deep(:is(li,blockquote)>:last-child){margin-bottom:0}.rich :deep(li:has(>:is(p,blockquote,.cb,.rtab)):not(:last-child)){margin-bottom:6px}.rich :deep(blockquote){display:grid;grid-template-columns:minmax(0,1fr);gap:6px}.rich :deep(blockquote>.cb){margin:0}.rich :deep(blockquote.al>b+p){margin-top:-6px}.rich :deep(s){color:var(--t2)}
.rich :deep(.mono){font-size:13px}.rich :deep(code){color:var(--syntax-string)}.rich :deep(em){font-style:italic}.rich :deep(blockquote){padding-left:12px;border-left:2px solid color-mix(in srgb,var(--accent-focus) 60%,var(--line2));color:var(--t2)}.rich :deep(blockquote.al){color:var(--t1)}.rich :deep(blockquote.al>b){color:var(--accent-text)}.rich :deep(blockquote.warn){border-color:var(--mark)}.rich :deep(blockquote.warn>b){color:var(--warning-text)}
.rich :deep(:is(h2,h3) :is(.mono,code)){font-family:inherit;font-size:inherit;font-weight:inherit;line-height:inherit;color:inherit}.rich :deep(.link){display:inline;text-align:left;border-radius:4px}.rich :deep(.link.quiet){color:var(--t2)}.rich :deep(:is(p,li,td,th,b,em)>.mono){line-height:1}
.rich :deep(.rtab){overflow-x:auto;overflow-wrap:normal;word-break:normal;border:1px solid var(--line);border-radius:8px}.rich :deep(table){border-collapse:collapse;font-size:13px;line-height:20px;width:100%}
.rich :deep(th){text-align:start;font-weight:600;color:var(--accent-text);background:var(--accent-soft);border-bottom:1px solid color-mix(in srgb,var(--accent-focus) 55%,transparent)}.rich :deep(th),.rich :deep(td){padding:7px 12px;min-width:48px;vertical-align:top}.rich :deep(td){border-bottom:1px solid var(--line)}.rich :deep(tbody tr:nth-child(even)){background:var(--zebra)}.rich :deep(tbody tr:last-child td){border-bottom:0}
.rich :deep(td.n){color:var(--syntax-number);font-variant-numeric:tabular-nums;white-space:nowrap}.rich :deep(:is(th,td).right){text-align:right}.rich :deep(:is(th,td).center){text-align:center}.rich :deep(td.b){color:var(--syntax-keyword)}.rich :deep(td.l){min-width:180px}.rich :deep(td.xl){min-width:300px}.rich :deep(.why){display:block;font-size:12px;line-height:18px}.rich :deep(td:is(.n,.b) code){color:inherit}.rich :deep(li:has(>.ck)){list-style:none;margin-inline-start:-18px}
.rich :deep(.inshort){padding:8px 12px;border-left:2px solid var(--accent-focus);border-radius:0 8px 8px 0;background:var(--accent-soft)}.rich :deep(.inshort>b){display:block;font-size:12px;line-height:18px;color:var(--accent-text)}
.rich{--zebra:color-mix(in srgb,var(--accent-focus) 6%,transparent)}
</style>
