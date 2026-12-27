<script setup>
// Kural's words: Markdown as calm text, with headings, lists, tables, `code` and code blocks. It builds real elements, never HTML from the text. Owner: chat
// Links: [cell.js, line 15](cell-api/src/cell.js:15) opens the file at the line, [title](chat:id) a chat, https://... the browser. The name of a file in `code` is a link, too.
import { h, computed } from "vue"; import { files, base, S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import Code from "./CodeBlock.vue";
const p = defineProps({ t: String, live: Boolean });
const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]*\]\([^)\s]*\)|https?:\/\/[^\s)]+|\*[^*\s][^*]*\*)/;
const only = (n) => { if (!/^\.?[\w-]+(\.[\w-]+)*\.\w+$/.test(n)) return ""; const l = Object.keys(files.value).filter((f) => base(f) === n); return l.length === 1 ? l[0] : ""; };
const link = (words, to) => {
  if (/^https?:/.test(to)) return h("a", { class: "link", href: to, target: "_blank", rel: "noreferrer" }, words); const chat = to.match(/^chat:(.+)/)?.[1]; if (chat) return S.chats.some((c) => c.id === chat) ? h("button", { class: "link", onClick: () => A.openChat(chat) }, words) : words;
  const [, path, line] = to.match(/^(.*?)(?::(\d+))?$/), ok = !!files.value[path]; return ok ? h("button", { class: "link", title: "Open " + path, onClick: () => A.openFile(path, +line || 0) }, inline(words)) : inline(words);
};
function inline(t) {
  return String(t).split(INLINE).map((x, i) => {
    if (!(i % 2) || !x) return x; if (x[0] === "`") { const s = x.slice(1, -1), f = only(s); return f ? h("button", { class: "link mono", title: "Open " + f, onClick: () => A.openFile(f) }, s) : h("code", { class: "mono" }, s); }
    if (x.startsWith("**")) return h("b", inline(x.slice(2, -2))); if (x[0] === "*") return h("em", x.slice(1, -1)); if (x[0] === "h") return link(x, x); const m = x.match(/^\[([^\]]*)\]\(([^)]*)\)$/); return link(m[1], m[2]);
  });
}
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
function render(text) {
  const L = text.replace(/\t/g, "    ").split("\n"), out = []; let i = 0;
  const lists = (ind) => { const first = L[i].match(ITEM), num = /\d/.test(first[2]), li = []; while (i < L.length) { const m = L[i].match(ITEM); if (!m) { if (/^\s{2,}\S/.test(L[i]) && li.length) { li.at(-1).push(" ", ...inline(L[i++].trim())); continue; } if (!L[i].trim() && ITEM.test(L[i + 1] || "") && /\d/.test((L[i + 1].match(ITEM) || [])[2]) === num) { i++; continue; } break; } const d = m[1].length; if (d > ind + 1) { li.at(-1)?.push(lists(d)); continue; } if (d < ind - 1 || /\d/.test(m[2]) !== num) break; li.push([...inline(m[3])]); i++; } return h(num ? "ol" : "ul", li.map((x) => h("li", x))); };
  while (i < L.length) {
    const l = L[i], x = l.trim(); let m; if (!x) { i++; continue; }
    if ((m = x.match(/^```\s*([\w-]*)/))) { const c = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) c.push(L[i++]); i++; out.push(h(Code, { code: c.join("\n"), lang: m[1] })); continue; }
    if ((m = x.match(/^(#{1,4})\s+(.*)$/))) { out.push(h(m[1].length < 3 ? "h2" : "h3", inline(m[2]))); i++; continue; }
    if (/^([-*_] ?){3,}$/.test(x)) { i++; continue; }
    if (x[0] === "|" && /^\|?[\s:|-]+\|[\s:|-]*$/.test((L[i + 1] || "").trim())) { const row = (s, t) => h("tr", s.trim().replace(/^\||\|$/g, "").split("|").map((c) => h(t, inline(c.trim())))), head = row(l, "th"), body = []; i += 2; while (L[i]?.trim()[0] === "|") body.push(row(L[i++], "td")); out.push(h("div", { class: "rtab scroll" }, h("table", [h("thead", head), h("tbody", body)]))); continue; }
    if (ITEM.test(l)) { out.push(lists(l.match(/^\s*/)[0].length)); continue; }
    if (x[0] === ">") { const q = []; while (L[i]?.trim()[0] === ">") q.push(L[i++].trim().replace(/^>\s?/, "")); out.push(h("blockquote", inline(q.join(" ")))); continue; }
    const par = []; while (i < L.length && L[i].trim() && !ITEM.test(L[i]) && !/^\s*(```|#{1,4}\s|\|)/.test(L[i])) par.push(L[i++].trim()); if (!par.length) par.push(L[i++].trim()); out.push(h("p", inline(par.join(" "))));
  }
  return out;
}
// while it is written, a half link or half `code` at the end waits until it is complete
const half = (t) => t.replace(/\[[^\]\n]*(\](\([^)\n]*)?)?$/, "").replace(/(^|[^`])`[^`\n]*$/, "$1").replace(/\*\*[^*\n]*$/, "");
const Out = () => render(p.live ? half(p.t || "") : p.t || "");
</script>
<template><div class="rich"><Out /></div></template>
<style scoped>
.rich{max-width:640px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow-wrap:anywhere;font-size:14px;line-height:22px}
.rich :deep(h2){font-size:16px;line-height:24px;margin-top:12px}.rich :deep(h3){font-size:14px;line-height:22px;margin-top:4px}.rich :deep(h2:first-child){margin-top:0}.rich :deep(h2+*){margin-top:-4px}
.rich :deep(ul),.rich :deep(ol){padding-left:20px;display:grid;gap:4px}.rich :deep(li)::marker{color:var(--t3)}.rich :deep(li>ul),.rich :deep(li>ol){margin-top:4px}
.rich :deep(.mono){font-size:13px}.rich :deep(em){font-style:italic}.rich :deep(blockquote){padding-left:12px;border-left:2px solid var(--line2);color:var(--t2)}
.rich :deep(.link){display:inline;text-align:left;border-radius:4px}.rich :deep(:is(p,li,td,th,b,em)>.mono){line-height:1}
.rich :deep(.rtab){overflow-x:auto;overflow-wrap:normal;word-break:normal}.rich :deep(table){border-collapse:collapse;font-size:13px;line-height:20px;width:100%}.rich :deep(th){text-align:left;font-weight:500;color:var(--t2)}.rich :deep(th),.rich :deep(td){padding:6px 24px 6px 0;min-width:48px;border-bottom:1px solid var(--line);vertical-align:top}.rich :deep(tr>:last-child){padding-right:0}.rich :deep(tbody tr:last-child td){border-bottom:0}
</style>
