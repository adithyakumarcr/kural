// Markdown as a tree of blocks, for Rich.vue: {k: "p", lines} | {k: "h", n, t} | {k: "code", code, lang} | {k: "table", head, body, align}
// | {k: "list", num, start, items: [{box, kids}]} | {k: "quote", kind, kids}. An item and a quote hold blocks themselves: a command
// under a step, a table in a list. Also half written (an open code block), and a little askew, as an AI writes it.
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?: +(.*))?$/, BOX = /^\[([ xX])\] +/, FENCE = /^( *)(`{3,}|~{3,}) *([\w+#.-]*)[^`]*$/, HEAD = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/, RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const ind = (s) => s.length - s.trimStart().length, less = (s, n) => s.slice(Math.min(n, ind(s))), num = (m) => /\d/.test(m[2]);
const closes = (s, mark) => { const x = s.trim(); return x.length >= mark.length && x === mark[0].repeat(x.length); };
const LINE = /^\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?\s*)?$/;      // |---|:--:|
/** "|" ends a cell, "\|" is one. More cells than the head has: then one stood in `code`. */
function cells(s, n) {
  const x = s.trim().replace(/^\|/, "").replace(/(^|[^\\])\|$/, "$1"), clean = (l) => l.map((c) => c.trim().replace(/\\\|/g, "|")), l = clean(x.split(/(?<!\\)\|/));
  return n && l.length > n ? clean(x.match(/(?:`[^`]*`|\\\||[^|])+|(?<=\|)(?=\|)/g) || []) : l;
}
export function blocks(text) { return parse(String(text).replace(/\r\n?/g, "\n").replace(/^[ \t]+/gm, (s) => s.replace(/\t/g, "    ")).split("\n")); }
function parse(L, deep = 0) {
  if (deep > 20) return [{ k: "p", lines: L }];      // nobody writes that: "> > > > ..." without end
  const out = []; let i = 0, m;
  const table = (n) => L[n]?.includes("|") && LINE.test(L[n + 1] || "") && cells(L[n]).length === cells(L[n + 1]).length;
  const starts = (n) => ITEM.test(L[n]) || FENCE.test(L[n]) || HEAD.test(L[n]) || /^\s*>/.test(L[n]) || table(n);
  // the lines of a code block from L[n] on: up to its end, or all there is while it is written
  const fenced = (n) => { const [, , mark] = L[n].match(FENCE); let e = n + 1; while (e < L.length && !closes(L[e], mark)) e++; return e; };
  while (i < L.length) {
    const l = L[i];
    if (!l.trim() || RULE.test(l)) { i++; continue; }
    if ((m = l.match(FENCE))) { const e = fenced(i); out.push({ k: "code", lang: m[3], code: L.slice(i + 1, e).map((s) => less(s, m[1].length)).join("\n") }); i = e + 1; continue; }
    if ((m = l.match(HEAD))) { out.push({ k: "h", n: m[1].length, t: m[2] }); i++; continue; }
    if (table(i)) {
      const head = cells(l), align = cells(L[i + 1]).map((c) => (/^:.*:$/.test(c) ? "center" : /:$/.test(c) ? "right" : "")), body = []; i += 2;
      while (i < L.length && L[i].includes("|")) { const r = cells(L[i++], head.length); while (r.length < head.length) r.push(""); body.push(r); }
      out.push({ k: "table", head, body, align }); continue;
    }
    if ((m = l.match(ITEM))) { const list = { k: "list", num: num(m), start: parseInt(m[2]) || (num(m) ? 0 : 1), items: [] }; i = items(list, m[1].length); out.push(list); continue; }
    if (/^\s*>/.test(l)) {
      const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*> ?/, ""));
      const kind = q[0].match(/^\[!(\w+)\]\s*$/)?.[1].toUpperCase() || ""; out.push({ k: "quote", kind, kids: parse(kind ? q.slice(1) : q, deep + 1) }); continue;
    }
    const lines = []; do lines.push(L[i++]); while (i < L.length && L[i].trim() && !starts(i) && !RULE.test(L[i]));
    out.push({ k: "p", lines });
  }
  return out;
  // the items of one list; what stands at least two further in belongs to the item before it
  function items(list, at) {
    while (i < L.length) {
      const m = L[i].match(ITEM); if (!m || num(m) !== list.num || m[1].length < at - 1 || RULE.test(L[i])) break;
      const own = [], from = m[1].length + 2; let step = Infinity; i++;
      while (i < L.length) {
        let n = i; while (n < L.length && !L[n].trim()) n++; if (n >= L.length || ind(L[n]) < from) break;
        step = Math.min(step, ind(L[n])); const e = FENCE.test(L[n]) ? Math.min(fenced(n), L.length - 1) : n; while (i <= e) own.push(L[i++]);
      }
      let first = m[3] || ""; const box = first.match(BOX); if (box) first = first.slice(box[0].length);
      list.items.push({ ...(box ? { box: box[1] !== " " } : {}), kids: parse([first, ...own.map((s) => less(s, step))], deep + 1) });
      let n = i; while (n < L.length && !L[n].trim()) n++; const next = L[n]?.match(ITEM); if (n > i && next && num(next) === list.num) i = n;
    }
    return i;
  }
}
/** Is a code block still open at the end? What stands there is code, not half a link. */
export function open(text) { let mark = ""; for (const l of String(text).split("\n")) { if (mark) { if (closes(l, mark)) mark = ""; } else mark = l.match(FENCE)?.[2] || ""; } return !!mark; }
