// A long chat costs what a short one costs: only a part of it is drawn, and what grows draws only itself. Counted, never timed.
import test from "node:test"; import assert from "node:assert/strict"; import { span, LAST, STEP } from "../src/views/chat/span.js"; import { page, heard, sizes } from "./page.mjs";
const { Items, Stream, FileDiff, Changes, Dialogs, S, V, D, draw, h, reactive, nextTick } = await page("views/chat/Items.vue", "views/chat/Stream.vue", "views/changes/FileDiff.vue", "views/changes/Changes.vue", "views/Dialogs.vue");

const turn = (i) => [{ id: "m" + i, at: i * 1e5, k: "me", t: "Question " + i, spent: 4000 }, { id: "s" + i, at: i * 1e5 + 1, k: "step", t: "Read a.py", f: ["r/a.py"] }, { id: "f" + i, at: i * 1e5 + 2, k: "files", f: [["r/a.py", 1, 0]], turn: i }, { id: "a" + i, at: i * 1e5 + 3, k: "ans", t: "Answer " + i }];
const chat = (n, o = {}) => reactive({ id: "c1", project: "p", title: "T", status: "idle", sub: "", writing: "", t0: 0, spent: 0, did: 1, parent: "", cut: false, draft: { text: "", chips: [] }, notes: [], items: Array.from({ length: n }, (_, i) => turn(i)).flat(), ...o });
const words = (x) => x.textContent.replace(/[\ue000-\uf8ff]/g, "").trim();   // without the icons
const keys = (d) => d.el.children[0].children.map((x) => x.dataset.b);

test("the part that is drawn: the end, more upwards and downwards, never less than is there, and it fits when the chat gets shorter", () => {
  let n = 1000; const s = span(() => n); assert.deepEqual([s.from(), s.to(), s.end()], [1000 - LAST, 1000, true]); n++; assert.equal(s.from(), 1001 - LAST, "at the end it moves on");
  s.hold(); n += 5; assert.equal(s.from(), 1001 - LAST, "what he sees stays drawn"); assert.equal(s.to(), n); s.up(); assert.equal(s.from(), 1001 - LAST - STEP);
  s.at(300); assert.ok(s.from() <= 300 && s.to() > 300 && !s.end()); assert.ok(s.size() <= LAST); n++; assert.ok(!s.end()); s.down(); assert.equal(s.size(), LAST + STEP); s.up(200); s.keep(290, 320); assert.deepEqual([s.from(), s.to()], [260, 320], "far blocks go, but it stays a page or more");
  n = 200; assert.deepEqual([s.from(), s.to(), s.end()], [200 - LAST, 200, true]); n = 7; assert.deepEqual([s.from(), s.to(), s.whole()], [0, 7, true]); s.at(3); assert.ok(s.end()); n = 0; assert.equal(s.size(), 0);
});

test("500 messages: only the last blocks are drawn, a question that waits and a message he edits always", async () => {
  const c = chat(250), d = draw(Items, { c }), l = keys(d); assert.equal(l.length, LAST); assert.equal(l.at(-1), "aa249"); assert.deepEqual(l.slice(-5), ["m249", "ws249", "a249", "dws249", "aa249"]); assert.match(d.el.textContent, /Answer 249/); assert.doesNotMatch(d.el.textContent, /Answer 3\b/);
  c.items.splice(9, 0, { id: "q", at: 1, k: "ask", t: "Really?", buttons: [["Yes", "yes"]] }); await nextTick(); assert.equal(keys(d)[0], "q"); assert.equal(keys(d).length, LAST + 1);
  c.items[9].done = "Yes"; await nextTick(); assert.equal(keys(d).length, LAST); d.end();
});

test("a short chat is drawn whole, and he comes back to the block he was at", () => {
  const a = draw(Items, { c: chat(4) }); assert.equal(keys(a).length, 20); a.end();
  const b = draw(Items, { c: chat(250), start: () => "m20" }), l = keys(b); assert.ok(l.includes("m20") && !l.includes("m249") && l.length <= LAST); b.end();
});

test("while an answer grows only it is drawn again", async () => {
  const c = chat(250, { status: "run", t0: Date.now() }); c.items.push({ id: "now", at: 9e9, k: "me", t: "Go" }, { id: "grow", at: 9e9, k: "ans", t: "", live: true }); const d = draw(Items, { c }); await nextTick();
  for (const k in d.n) delete d.n[k]; for (let i = 0; i < 50; i++) { c.items.at(-1).t += " word"; await nextTick(); } assert.match(d.el.textContent, /( word){50}|(word ?){50}/); assert.equal(d.n.Items || 0, 0, "the list isn't drawn again"); assert.ok(d.n.Rich <= 50);
  // what it thinks, and what it does now
  c.items.push({ id: "th", at: 9e9, k: "think", t: "Hm" }); c.items.at(-2).live = false; await nextTick(); d.n.Items = 0; for (let i = 0; i < 20; i++) { c.items.at(-1).t += "m"; c.sub = "Doing " + i; await nextTick(); } assert.match(d.el.textContent, /Hm{21}/); assert.match(d.el.textContent, /Doing 19/); assert.equal(d.n.Items, 0); assert.equal(d.el.all("button").find((b) => b.className === "row w" && /Doing 19/.test(b.textContent)).getAttribute("aria-label"), "Steps so far", "a screen reader has a name for the button: what is in it is a state, no name"); d.end();
});

test("when something changes in one message the others aren't read again", async () => {
  const c = chat(250); let reads = 0; const old = c.items[13]; Object.defineProperty(c.items, 13, { value: { ...old, get k() { reads++; return "step"; } }, writable: true, enumerable: true, configurable: true }); const d = draw(Items, { c }); await nextTick(); assert.ok(reads); reads = 0;
  for (let i = 0; i < 100; i++) { c.items[i * 4 + 2 + 400].f = [["r/a.py", i, 0]]; await nextTick(); } assert.equal(reads, 0); d.end();
});

test("what a turn shows depends on its place: only the newest line of changed files shows its buttons, and the live line is at the end", async () => {
  const c = chat(3), d = draw(Items, { c }), gone = () => d.el.all(".did").map((x) => x.className.includes("gone")); assert.deepEqual(gone(), [true, true, false]); assert.deepEqual(d.el.all(".w").map(words), Array(3).fill("Worked 4 s, 1 file read"));
  c.status = "run"; c.t0 = Date.now(); c.items.push({ id: "m9", at: 9e8, k: "me", t: "More" }); await nextTick(); assert.equal(keys(d).at(-1), "live"); assert.deepEqual(gone(), [true, true, false]);
  c.items.push({ id: "f9", at: 9e8, k: "files", f: [["r/b.py", 1, 0]] }, { id: "a9", at: 9e8, k: "ans", t: "Done" }); c.status = "idle"; await nextTick(); assert.deepEqual(gone(), [true, true, true, false]); assert.equal(keys(d).at(-1), "aa9"); assert.ok(!keys(d).includes("live"));
  c.items.splice(4); await nextTick(); assert.deepEqual(gone(), [false]); assert.equal(keys(d).at(-1), "aa0"); d.end();
});

test("a new file of 30,000 lines opens in pieces, and a note far down stays in sight", async () => {
  const c = chat(1), f = { path: "r/big.txt", v: 1 }; Object.assign(V, { id: "c1", gaps: {} }); D["r/big.txt"] = { tag: "c1 1", before: "", after: Array.from({ length: 30000 }, (_, i) => "line " + (i + 1)).join("\n") + "\n" };
  const d = draw(FileDiff, { path: "r/big.txt", f, c }), n = () => d.el.all(".dl").length, gaps = () => d.el.all(".gap").map(words); assert.equal(n(), 60); assert.deepEqual(gaps(), ["29940 lines"]);
  d.el.all(".gap")[0].click(); await nextTick(); assert.equal(n(), 2060); assert.deepEqual(gaps(), ["27940 lines"]); c.notes.push({ id: "n", path: "r/big.txt", line: 20000, t: "Look", code: "line 20000" }); await nextTick();
  assert.equal(n(), 2067); assert.deepEqual(gaps(), ["17936 lines", "9997 lines"]); assert.match(d.el.textContent, /Look/); c.notes.push({ id: "n2", path: "r/big.txt", line: 100, t: "In it", code: "line 100" }); await nextTick(); assert.equal(n(), 2067, "a note in what he opened closes nothing");
  d.el.all(".gap")[0].click(); await nextTick(); assert.equal(n(), 4067, "and the next click opens the next piece"); assert.deepEqual(gaps(), ["15936 lines", "9997 lines"]); d.end();
});

test("Changes says that it reads, but only when that takes longer than a moment", async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  Object.assign(V, { id: "", ready: false, err: "" }); S.chats = { c1: { id: "c1" } }; const d = draw(Changes, { chat: chat(1) }); await nextTick(); assert.doesNotMatch(d.el.textContent, /Reading/); await wait(400); assert.match(d.el.textContent, /Reading the changes/);
  Object.assign(V, { ready: true, id: "c1", files: [] }); await nextTick(); assert.doesNotMatch(d.el.textContent, /Reading/); d.end();
});

// ---------- the talk with its scrolling
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), box = (d) => d.el.all(".sbox")[0], blocks = (d) => d.el.all(".items")[0].children;
const find = async (d, t) => { S.page = "chat"; for (const f of heard.keydown) f({ key: "f", ctrlKey: S.os !== "mac", metaKey: S.os === "mac", preventDefault() {}, stopPropagation() {} }); await nextTick(); const i = d.el.all("input")[0]; i.value = t; i.fire("input"); await nextTick(); };

test("Ctrl F, on a Mac Cmd F: one opens it, the other is not Kural's", async () => {
  const was = S.os, d = draw(Stream, { c: chat(1) }), n = () => d.el.all("input").length; await nextTick(); for (const [os, mine, other] of [["mac", "metaKey", "ctrlKey"], ["ubuntu", "ctrlKey", "altKey"]]) { S.os = os; S.page = "chat"; const press = async (o) => { for (const f of heard.keydown) f({ key: "f", [o]: true, preventDefault() {}, stopPropagation() {} }); await nextTick(); }; await press(other); assert.equal(n(), 0, os); await press(mine); assert.equal(n(), 1, os); d.el.all("button").find((b) => b.attrs.title === "Close").click(); await nextTick(); }
  S.os = was; d.end();
});
test("Ctrl F draws the whole chat, but only as long as it is open: closed, or with another chat, nothing is drawn any more", async () => {
  const p = reactive({ c: chat(600) }), d = draw({ render: () => h(Stream, { c: p.c }) }, {}); await nextTick(); await find(d, "nowhere"); assert.ok(blocks(d).length > LAST); d.el.all("button").find((b) => b.attrs.title === "Close").click(); await wait(80); const n = blocks(d).length; assert.ok(n < 3000, "it stops on the way"); await wait(80); assert.equal(blocks(d).length, n);
  await find(d, "nowhere"); p.c = chat(600, { id: "c2" }); await wait(120); assert.equal(blocks(d).length, LAST, "the other chat shows its end"); d.end();
});

test("the place that Ctrl F found stays in sight while the rest is drawn", async () => {
  const d = draw(Stream, { c: chat(600) }); await nextTick(); const b = box(d); Object.assign(b, { clientHeight: 500, offsetHeight: 500, scrollHeight: 9000, scrollTop: 8500 }); b.fire("scroll"); blocks(d).find((x) => /Answer 593/.test(x.textContent)).all("p")[0].offsetTop = -4000;
  await find(d, "Answer 593"); const at = b.scrollTop; assert.equal(at, 8500 - 4000 - 250); b.scrollHeight = 40000; for (const f of [...sizes]) f(); assert.equal(b.scrollTop, at, "the end lets go of him");
  const ans = blocks(d).find((x) => /Answer 599/.test(x.textContent)); ans.all("p")[0].offsetTop = 250 + 40000 - 500 - at; ans.getBoundingClientRect = () => ({ top: -900 }); d.el.all(".scol")[0].querySelectorAll = () => [ans]; const i = d.el.all("input")[0]; i.value = "Answer 599"; i.fire("input"); await nextTick(); assert.equal(b.scrollTop, 39500); b.scrollHeight = 50000; for (const f of [...sizes]) f(); assert.equal(b.scrollTop, 49500, "a place at the end: not back to the answer's first line"); d.end();
});

test("he comes back to a place: lines above that change their height in the first moment don't move him, his own hand does", async () => {
  const c = chat(5, { id: "c9" }), p = reactive({ c }), d = draw({ render: () => h(Stream, { c: p.c }) }, {}); await nextTick(); const b = box(d), lay = (high) => blocks(d).forEach((x, i) => Object.assign(x, { offsetTop: i * high, offsetHeight: high })), all = () => { for (const f of [...sizes]) f(); };
  Object.assign(b, { clientHeight: 500, offsetHeight: 500, scrollHeight: 9000, scrollTop: 8500 }); lay(200); all(); b.fire("wheel", { type: "wheel" }); b.scrollTop = 830; b.fire("scroll");
  p.c = chat(1, { id: "c8" }); await nextTick(); await nextTick(); p.c = c; await nextTick(); await nextTick(); lay(222); all(); assert.equal(b.scrollTop, 4 * 222 + 30, "the same line of the same block");
  b.scrollTop = 700; b.fire("wheel", { type: "wheel" }); lay(230); all(); assert.equal(b.scrollTop, 700, "his hand"); d.end();
});
test("he presses Run and the card folds away: the chat still follows the end", async () => {
  const d = draw(Stream, { c: chat(5) }); await nextTick(); const b = box(d), by = (o, button) => { Object.assign(b, { clientHeight: 500, offsetHeight: 500, scrollHeight: 2000, scrollTop: 1500 }); b.fire("scroll"); b.fire(o.type, { ...o, target: { closest: () => (button ? {} : null) } }); Object.assign(b, { scrollHeight: 1960, scrollTop: 1400 }); b.fire("scroll"); b.scrollHeight = 2400; for (const f of [...sizes]) f(); return b.scrollTop; };
  assert.equal(by({ type: "pointerdown" }, true), 1900); assert.equal(by({ type: "keydown", key: "Enter" }, true), 1900); assert.equal(by({ type: "pointerdown" }, false), 1400, "with his hand on the bar he stays there"); d.end();
});

test("Home from a code block goes to the start of the chat, and the talk has the keyboard when the block is gone", async () => {
  const c = chat(250); c.items.at(-1).t = "```js\nlet a;\n```"; const d = draw(Stream, { c }); await nextTick(); const pre = d.el.all("pre")[0]; document.activeElement = pre; pre.fire("keydown", { key: "Home" }); await wait(20); assert.equal(blocks(d)[0].dataset.b, "m0"); assert.ok(document.activeElement === box(d)); document.activeElement = null; d.end();
});

test("what he unfolded far up is still unfolded when it is drawn again, and folded after another chat", async () => {
  const c = chat(250), p = reactive({ c }), term = { id: "t", at: 5, k: "term", repo: "r", cmd: "pytest", state: "err", out: ["one"] }; c.items.splice(9, 0, term); let part; const d = draw({ render: () => h(Items, { c: p.c, ref: (x) => x && (part = x.part) }) }, {}), out = () => d.el.all(".out").length, go = async (f) => { f(); await nextTick(); };
  await go(() => part.at(9)); assert.equal(out(), 1); d.el.all(".tm")[0].all("button")[0].click(); await nextTick(); assert.equal(out(), 0); await go(() => part.tail()); assert.equal(d.el.all(".tm").length, 0); await go(() => part.at(9)); assert.equal(d.el.all(".tm").length, 1); assert.equal(out(), 0, "he folded it");
  await go(() => (p.c = chat(3, { id: "c2" }))); await go(() => (p.c = c)); await go(() => part.at(9)); assert.equal(out(), 1); d.end();
});

test("Home and End are the page's own in every long chat, as Cmd and an arrow on a Mac: on a slow way down far blocks would go, and the end with them", async () => {
  const d = draw(Stream, { c: chat(50) }), few = draw(Stream, { c: chat(3, { id: "c2" }) }); await nextTick(); let own = 0; const press = (at, o) => { own = 0; box(at).fire("keydown", { preventDefault: () => own++, ...o }); return own; };
  await find(d, "nowhere"); await wait(40); assert.equal(blocks(d).length, 250, "all of it is drawn"); for (const x of [d, few]) x.el.all("button").find((b) => b.attrs.title === "Close")?.click(); await nextTick();
  const os = S.os; S.os = "ubuntu"; assert.equal(press(d, { key: "End" }), 1); assert.equal(press(d, { key: "Home" }), 1); assert.equal(press(d, { key: "End", shiftKey: true }), 0); assert.equal(press(few, { key: "End" }), 0); assert.equal(press(d, { key: "ArrowUp", metaKey: true }), 0);
  S.os = "mac"; assert.equal(press(d, { key: "End" }), 1); assert.equal(press(d, { key: "Home" }), 1); assert.equal(press(d, { key: "ArrowUp", metaKey: true }), 1); assert.equal(press(d, { key: "ArrowDown", metaKey: true }), 1); assert.equal(press(d, { key: "ArrowUp" }), 0); S.os = os; d.end(); few.end();
});
test("an answer undone in part keeps a Redo; a message that waits for Claude itself doesn't speak of Continue", async () => {
  const c = chat(1); Object.assign(c.items.find((i) => i.k === "files"), { part: true, can: false }); const d = draw(Items, { c }), has = (t) => new RegExp(t).test(d.el.textContent); await nextTick(); assert.ok(has("Redo")); assert.ok(!has("Undo"));
  c.items.push({ id: "w", at: 9e9, k: "me", t: "later", wait: true }); Object.assign(c, { cut: true, sub: "Waits" }); await nextTick(); assert.ok(has("Goes out with Continue or your next message")); S.faults = [{ id: "login", t: "x" }]; await nextTick(); assert.ok(has("Goes out by itself when Claude is ready")); S.faults = [{ id: "limit", t: "x", until: new Date().setHours(23, 51, 0, 0), self: true }]; await nextTick(); assert.ok(has("Goes out by itself at 23:51")); S.faults = [{ id: "limit", t: "x", until: 1 }]; await nextTick(); assert.ok(has("Goes out with Continue"), "the week: Kural asks then"); S.faults = [{ id: "offline", t: "x" }]; await nextTick(); assert.ok(has("Goes out by itself when the internet is back")); c.sub = "Stopped"; await nextTick(); assert.ok(has("Goes out with Continue"), "he stopped it: then it does not"); S.faults = []; d.end();
});
test("closing: the buttons change while the question stands there, and the keyboard is on the new ones", async () => {
  const El = Object.getPrototypeOf(document.body), was = El.querySelector, all = (e) => [e, ...(e.kids || []).flatMap(all)]; El.querySelector = function () { return all(this).find((x) => x.attrs?.autofocus !== undefined || x.autofocus !== undefined) || null; };
  const on = () => document.activeElement?.textContent.trim(), d = draw(Dialogs, {}); S.faults = [{ id: "disk", t: "The disk is full." }]; S.dialog = { name: "close", chats: [], unsaved: true }; await nextTick(); await nextTick(); assert.equal(on(), "Cancel");
  S.faults = []; await nextTick(); assert.match(d.el.textContent, /Everything is saved now/); assert.equal(on(), "Close Kural"); S.dialog = null; El.querySelector = was; d.end();
});
