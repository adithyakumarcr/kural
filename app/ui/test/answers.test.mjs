// The colours of an answer (views/chat/Rich.vue) can be read in every accent, tone and mode.
import test from "node:test"; import assert from "node:assert";
import { page } from "./page.mjs"; import { ACCENTS, TONES, makeTokens, contrast } from "../src/colors.js";
const mix = (top, a, bottom) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * a + parseInt(bottom.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, "0")).join("");
test("numbers, code, list markers and table heads have 4.5:1 on the chat's ground and on a table's rows", () => {
  const bad = [];
  for (const mode of ["dark", "light"]) for (const tone of TONES) for (const accent of [...ACCENTS.map((a) => a.id), 0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]) {
    const t = makeTokens(accent, mode, tone.id), v = (k) => t["--" + k];
    const see = (ink, ground, where) => { const c = contrast(ink, ground); if (c < 4.5) bad.push(`${mode} ${tone.id || "neutral"} ${accent} ${where} ${c.toFixed(2)}`); };
    for (const s of ["surface-1", "surface-2", "surface-3"]) for (const [g, ground] of [["", v(s)], ["zebra", mix(v("accent-focus"), 0.06, v(s))]]) for (const k of ["syntax-string", "syntax-number", "syntax-keyword", "accent-text", "text-primary"]) see(v(k), ground, `${k} on ${s} ${g}`);
    see(v("accent-text"), v("accent-soft"), "table head");
  }
  assert.deepEqual(bad, []);
});
test("a poem keeps its lines, a text broken at the edge is one again", async () => {
  const { Rich, draw } = await page("views/chat/Rich.vue"), n = (t) => draw(Rich, { t }).el.all("br").length, long = "This line of a text was broken at the edge because a file is eighty wide";
  assert.equal(n("**1. Before the arc**\nBefore the spark, the gas goes first,\na thin breath down the hose."), 2); assert.equal(n("> one\n> two"), 1); assert.equal(n(`${long}\n${long}\nand it ends here.`), 0); assert.equal(n("One line.\n\nAnother."), 0); assert.equal(n(`${long}.\n${long}.`), 1);
  const box = (t) => { const b = draw(Rich, { t }).el.all(".inshort"); return b.map((x) => x.textContent); }; assert.deepEqual(box("**In short:** It works.\n\nMore."), ["In shortIt works."]); assert.deepEqual(box("It is done.\n\n**In short:** It works.\n\nMore."), ["In shortIt works."]); assert.deepEqual(box("It is short."), []);
});
test("Arabic is read from the right: every paragraph, heading, list and table looks at its own first letters", async () => {
  const { Rich, draw } = await page("views/chat/Rich.vue"), e = draw(Rich, { t: "## مرحبا\n\nهذا نص English و `code.js`.\n\n- نقطة\n\n| ا | ب |\n|---|---|\n| 1 | 2 |" }).el;
  for (const k of ["h2", "p", "ul", "table"]) assert.equal(e.all(k)[0].getAttribute("dir"), "auto", k);
});
test("an answer as Claude writes it: a command under a step, code without its indent, signs that are only signs", async () => {
  const { Rich, draw } = await page("views/chat/Rich.vue"), of = (t) => draw(Rich, { t }).el, words = (l) => l.map((x) => x.textContent), F = "```";
  // a code block right under an item took the rest of the answer with it
  let e = of(`1. Start:\n   ${F}python\n   def a():\n       b()\n\n   a()\n   ${F}\n   and read.\n2. Then\n\n   more.\n\n3. End\n   - one\n     - two\n\nAfter.`);
  assert.equal(e.all("ol").length, 1); assert.deepEqual(e.all("ol")[0].children.length, 3); assert.equal(e.all("pre").length, 1); assert.deepEqual(words(e.all("pre")[0].children), ["def a():", "    b()", "", "a()"]); assert.equal(e.all("ul").length, 2); assert.equal(e.all(".rich")[0].children.at(-1).textContent, "After.");
  e = of(`1. a\n${F}sh\nls\n${F}\n2. b`); assert.deepEqual(e.all("ol").length, 2); assert.equal(e.all("pre").length, 1);      // not under the item: the numbers go on
  e = of(`> - a\n> - b\n>\n> ${F}\n> x\n> ${F}`); assert.equal(e.all("blockquote")[0].all("li").length, 2); assert.equal(e.all("blockquote")[0].all("pre").length, 1);
  e = of("| A | B |\n|---|---:|\n| `a \\| b` | one<br>two |\n| `x || y` | 3 |"); assert.deepEqual(words(e.all("td")), ["a | b", "onetwo", "x || y", "3"]); assert.equal(e.all("br").length, 1);
  e = of("##### Small\n~~old~~ **`a` b** *`c` d* ***e*** 2*3*4 snake_case_name __init__.py \\*x\\* &lt;b&gt; `` a`b ``"); assert.equal(e.all("h3").length, 1); assert.deepEqual([words(e.all("s")), words(e.all("b")), words(e.all("em")), words(e.all("code"))], [["old"], ["a b", "e"], ["c d", "e"], ["a", "c", "a`b"]]); assert.match(e.textContent, /2\*3\*4 snake_case_name __init__\.py \*x\* <b>/);
  e = of("See https://a.b/c_(d). [x](https://a.b/q?(1)) <https://a.b/z> [y](javascript:alert(1)) [z](file:///etc/passwd)"); assert.deepEqual(e.all("a").map((a) => a.getAttribute("href")), ["https://a.b/c_(d)", "https://a.b/q?(1)", "https://a.b/z"]); assert.equal(e.all("button").length, 0); assert.match(e.textContent, / y z$/);
});
test("a file by the end of its name opens, several are asked about, none is said; a missing picture says so", async () => {
  const { S, actions: A, Rich, draw, nextTick } = await page("views/chat/Rich.vue"), tick = async () => { for (let n = 0; n < 3; n = asked ? 0 : n + 1) await new Promise((r) => setTimeout(r, 5)); } /* until every question is answered */, sent = [], all = ["cell/weld/a.py", "cell/weld/config.py", "cell/api/config.py"]; let back, asked = 0;
  A.boot(); await new Promise((r) => setTimeout(r, 400)); /* the page's own stand-in comes first */ A.call.use({ send: (m) => { const v = m.name === "files.open" ? (all.includes(m.args.path) ? { ok: true, v: {} } : { ok: false, why: "missing", t: "This file isn't there any more." }) : m.name === "files.find" ? { ok: true, list: all.filter((f) => f.includes(m.args.q)) } : m.name === "chat.picture" ? { ok: false, why: "gone", t: "There is no such picture." } : { ok: true, v: {} }; if (m.name === "files.open") sent.push([m.args.path, m.args.line]); if (m.name !== "app.hello") { asked++; setTimeout(() => { asked--; back?.({ r: m.c, v }); }); } }, on: (f) => (back = f) });
  S.os = "ubuntu"; S.projects = [{ id: "p", name: "Cell", color: 1, folder: "/w", folders: [], repos: [{ id: "cell", name: "cell", dir: "/w/cell", trust: "yes" }] }]; S.projectId = "p";
  const d = draw(Rich, { t: "[a](a.py:3) [whole](/w/cell/weld/a.py) [c](config.py:7) [no](gone.py) [out](/etc/hosts) ![P](x.png)" }); await nextTick(); await tick(); const by = async (t) => { sent.length = 0; d.el.all("button").find((b) => b.textContent === t).click(); await tick(); return sent.at(-1); };
  assert.match(d.el.textContent, /There is no such picture\./); assert.deepEqual(await by("a"), ["cell/weld/a.py", 3]); assert.deepEqual(await by("whole"), ["cell/weld/a.py", undefined]);
  await by("c"); assert.deepEqual([S.dialog.name, S.dialog.l], ["which", ["cell/weld/config.py", "cell/api/config.py"]]); sent.length = 0; S.dialog.open(S.dialog.l[1]); await tick(); assert.deepEqual(sent.at(-1), ["cell/api/config.py", 7]); S.dialog = null;
  S.toast = null; await by("no"); assert.equal(S.dialog, null); assert.match(JSON.stringify(S.toast), /gone\.py isn't there/); assert.deepEqual(await by("out"), ["/etc/hosts", undefined]);
  // while it is looked for he goes to another project: he stays there, and nothing is asked about the first
  S.projects = [...S.projects, { id: "q", name: "Other", color: 2, folders: [], repos: [] }]; const link = (t) => d.el.all("button").find((b) => b.textContent === t);
  for (const t of ["a", "c", "no"]) { S.projectId = "p"; S.page = "chat"; S.dialog = S.toast = null; link(t).click(); S.projectId = "q"; await tick(); assert.deepEqual([S.page, S.dialog, S.toast], ["chat", null, null], t); } d.end();
});
