// Agents who talk with each other, in the page: who is who, what is drawn of a long one and how often, and where his words go.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { apply } from "../../protocol/chat.mjs"; import { again, aimed, asText, ended, faces, inOrder, talking, written } from "../src/views/chat/group.js";
const { Items, Composer, S, draw, reactive, nextTick } = await page("views/chat/Items.vue", "core/Composer.vue");

const who = [{ chat: "m", t: "Maya", model: "", role: { t: "Critic", id: "critic", sign: "law", color: 3 } }, { chat: "s", t: "Sam", model: "codex:gpt-6" }, { chat: "a", t: "Arjun", model: "" }];
const msg = (i, by = "msa"[i % 3], o = {}) => ({ id: "g" + i, by, t: `Words ${i}.`, at: i * 1000, ...o });
const group = (n, o = {}) => ({ id: "gr", at: 5, k: "group", topic: "The best slider", state: "run", who, list: Array.from({ length: n }, (_, i) => msg(i)), live: null, turns: n, most: 20, t0: 5, ms: 0, ...o });
const chat = (it, o = {}) => reactive({ id: "c1", project: "p", title: "T", status: "run", sub: "", writing: "", t0: 0, spent: 0, did: 0, parent: "", cut: false, model: "", mode: "agent", role: null, draft: { text: "", chips: [] }, notes: [], items: [{ id: "q", at: 1, k: "me", t: "Let them talk" }, it], ...o });
const buttons = (d) => d.el.all("button").map((b) => b.textContent.replace(/[\ue000-\uf8ff]/g, "").trim()), press = (d, t) => d.el.all("button").find((b) => b.textContent.replace(/[\ue000-\uf8ff]/g, "").trim() === t).click(), texts = (d) => d.el.all(".gm").map((x) => x.textContent.replace(/[\ue000-\uf8ff]/g, ""));

test("a role keeps its colour, the others get one that is free", () => {
  const f = faces(who); assert.deepEqual([f.get("m").color, f.get("m").sign, f.get("m").does], [3, "law", "Critic"]); assert.equal(new Set([...f.values()].map((x) => x.color)).size, 3); assert.equal(f.get("s").sign, "person");
  assert.ok([...faces(Array.from({ length: 9 }, (_, i) => ({ chat: "x" + i, t: "X" + i }))).values()].every((x) => x.color >= 1 && x.color <= 6));
});

test("a name in front says who gets it, the longer one first, and one who is gone gets nothing", () => {
  assert.deepEqual(aimed("@maya, what do you think?", who), { to: "m", text: "what do you think?" }); assert.deepEqual(aimed("Ask @Maya", who, "s"), { to: "s", text: "Ask @Maya" }); assert.deepEqual(aimed("@everyone stop it", who, "s"), { to: "", text: "stop it" }); assert.deepEqual(aimed("@Maya and @Sam, why?", who), { to: "", text: "@Maya and @Sam, why?" }); assert.equal(aimed("@Maya and Sam, why?", who).to, ""); assert.equal(aimed("@Maya and why?", who).to, "m");
  assert.equal(aimed("@Mayan ruins", who).to, ""); assert.deepEqual(aimed("@Sam B hello", [...who, { chat: "b", t: "Sam B" }]), { to: "b", text: "hello" }); assert.equal(aimed("@Maya hi", [{ ...who[0], out: "Its limit is used up." }]).to, ""); assert.deepEqual(aimed("@Maya", who), { to: "m", text: "@Maya" });
});

test("what he adds goes along as text, and what can't is named", () => {
  assert.deepEqual(asText("Look at @a.py", [{ k: "file", t: "a.py", path: "r/a.py", in: true }, { k: "paste", t: "Pasted", data: "1\n2" }, { k: "open", path: "r/b.py", t: "b.py" }]), { text: "Look at `r/a.py`\n\n1\n2" });
  assert.deepEqual(asText("See", [{ k: "image", t: "Screenshot", data: "data:" }]), { no: "Screenshot" });
});

test("the line under it says how it ended, and all of it can be copied", () => {
  assert.equal(ended({ state: "done", turns: 20, ms: 95000 }), "20 turns in 1 min 35 s"); assert.equal(ended({ state: "stopped", turns: 1 }), "Stopped after 1 turn"); assert.equal(ended({ state: "err", turns: 3, why: "No internet." }), "Ended after 3 turns. No internet."); assert.equal(ended({ state: "done", turns: 20, ms: 1000, why: "20 turns, as agreed." }), "20 turns, as agreed.");
  assert.equal(written({ who, list: [msg(0), msg(1, "me", { to: "m" }), msg(2, "lead")] }), "**Maya:** Words 0.\n\n**You to Maya:** Words 1.\n\n**Kural:** Words 2.");
  assert.equal(talking({ items: [group(1, { work: true })] }), null); assert.equal(talking({ items: [group(1, { state: "pause" })] }).id, "gr"); assert.equal(talking({ items: [group(1, { state: "done" })] }), null);
});

test("one after the other: a new name, joined ones, his own words, and who writes now", async () => {
  const c = chat(group(0, { list: [msg(0, "m"), msg(1, "m"), msg(2, "s", { to: "m" }), msg(3, "me", { to: "s" })] })), d = draw(Items, { c }), l = texts(d);
  assert.match(l[0], /^Maya.*Words 0/); assert.equal(l[1], "Words 1."); assert.match(l[2], /^Samto Maya.*Words 2/); assert.match(l[3], /^To SamWords 3/); assert.ok(d.el.all(".gm")[3].className.includes("me")); assert.ok(d.el.textContent.includes("4 of 20 turns") || d.el.textContent.includes("0 of 20 turns")); assert.ok(!d.el.textContent.includes("Working"), "no second line that says it works");
  apply(c, { k: "live", id: "gr", live: { by: "a", t: "" } }); await nextTick(); assert.match(texts(d).at(-1), /^Arjunthinks/); apply(c, { k: "live", id: "gr", live: { by: "a", t: "I would" } }); await nextTick(); assert.match(texts(d).at(-1), /^ArjunwritesI would/);
  apply(c, { k: "said", id: "gr", m: msg(9, "a") }); await nextTick(); assert.equal(texts(d).length, 5); assert.match(texts(d).at(-1), /^Arjun.*Words 9/); d.end();
});

test("hundreds of messages: the end is drawn, Show all draws the rest, and while one writes the others aren't drawn again", async () => {
  const c = chat(group(500, { most: 0 })), d = draw(Items, { c }); assert.equal(texts(d).length, 20); assert.match(texts(d)[0], /^(Maya|Sam|Arjun).*Words 480/, "the first one says who speaks"); assert.ok(d.el.textContent.includes("500 turns"));
  press(d, "Show all 500 messages"); await nextTick(); assert.equal(texts(d).length, 500); for (const k in d.n) delete d.n[k];
  for (let i = 0; i < 40; i++) { apply(c, { k: "live", id: "gr", live: { by: "m", t: "word ".repeat(i) } }); await nextTick(); } assert.equal(d.n.Group || 0, 0); assert.equal(d.n.Items || 0, 0); assert.ok((d.n.Said || 0) <= 40);
  delete d.n.Said; apply(c, { k: "said", id: "gr", m: msg(500, "m") }); await nextTick(); assert.ok((d.n.Said || 0) <= 1); assert.equal(texts(d).length, 501);
  press(d, "Show only the end"); await nextTick(); assert.equal(texts(d).length, 20); for (let i = 501; i < 540; i++) { apply(c, { k: "said", id: "gr", m: msg(i) }); await nextTick(); await nextTick(); } assert.ok(texts(d).length <= 30, "what is far above goes"); d.end();
});

test("Pause, Go on and Stop, and over it is a line with Copy", async () => {
  const c = chat(group(3)), d = draw(Items, { c }); assert.ok(buttons(d).includes("Pause") && buttons(d).includes("Stop") && !buttons(d).includes("Go on"));
  Object.assign(c.items[1], { state: "pause", why: "The 5 hours are nearly used up." }); await nextTick(); assert.ok(buttons(d).includes("Go on") && buttons(d).includes("Stop")); assert.match(d.el.textContent, /Paused\. The 5 hours are nearly used up\./);
  Object.assign(c.items[1], { state: "done", why: "", ms: 60000 }); c.status = "idle"; await nextTick(); assert.match(d.el.textContent, /3 turns in 1 min/); assert.ok(buttons(d).includes("Go on") && buttons(d).includes("Copy") && !buttons(d).includes("Stop"));
  c.items.push({ id: "q2", at: 9e9, k: "me", t: "Thanks" }); await nextTick(); assert.ok(!buttons(d).includes("Go on"), "he went on with something else"); d.end();
  const w = draw(Items, { c: chat(group(9, { work: true })) }); assert.ok(!buttons(w).includes("Pause") && !buttons(w).includes("Stop")); assert.equal(texts(w).length, 6); w.end();
});

test("while they talk the box writes to them, afterwards to Kural again", async () => {
  S.menu = null; const c = chat(group(3)), d = draw(Composer, { of: c, place: "chat" }), hint = () => d.el.all("textarea")[0].getAttribute("placeholder") ?? d.el.all("textarea")[0].placeholder; assert.ok(buttons(d).includes("To everyone")); assert.equal(hint(), "Say something to everyone");
  c.draft = { text: "@Sam what now?", chips: [] }; await nextTick(); assert.ok(buttons(d).includes("To Sam"));
  { const later = chat(group(3, { state: "pause" })); later.items.push({ id: "q2", at: 9e9, k: "me", t: "Something else" }); const e = draw(Composer, { of: later, place: "chat" }); assert.ok(buttons(e).includes("To Kural"), "it pauses, and he went on with Kural"); e.end(); }
  c.items[1].state = "done"; await nextTick(); assert.ok(!buttons(d).some((b) => b.startsWith("To "))); assert.equal(hint(), "Ask, or say what to change"); d.end();
});

test("what the leading AI says when it has begun stands before the conversation, what it says afterwards under it", async () => {
  const g = group(3, { at: 5 }), ans = (id, at) => ({ id, at, k: "ans", t: id }), ids = (l) => inOrder(l).map((i) => i.id); assert.deepEqual(ids([g, ans("a", 9)]), ["a", "gr"]);
  const over = { ...g, state: "done" }; assert.deepEqual(ids([over, ans("a", 9), ans("b", 1e6)]), ["a", "gr", "b"]); assert.deepEqual(ids([g, { id: "k", at: 7, k: "ask" }, ans("a", 9)]), ["gr", "k", "a"]); assert.deepEqual(ids([g, { id: "s", at: 7, k: "stop", over: true }]), ["gr"]); assert.deepEqual(ids([g, { id: "s", at: 7, k: "stop" }]), ["gr", "s"]);
  const c = chat(g); c.items.push(ans("Talking.", 9)); const d = draw(Items, { c }); assert.ok(!d.el.textContent.includes("Working")); assert.equal(d.el.children[0].children.at(-1).dataset.b, "gr"); d.end();
});
test("a conversation that is over goes on when he speaks to one of them by name; anything else is for Kural", () => {
  const g = { k: "group", id: "g", state: "done", who: [{ chat: "m", t: "Maya" }, { chat: "s", t: "Sam", out: "It stopped." }] }, c = (o = {}, s = "idle") => ({ status: s, items: [{ k: "me", t: "x" }, { ...g, ...o }, { k: "ans", t: "y" }] });
  assert.equal(again(c(), "@Maya and water?").id, "g"); for (const t of ["and water?", "Ask @Maya", "@Sam hi", "@everyone hi", "@README.md what is this?"]) assert.equal(again(c(), t), null, t); assert.equal(again(c({ state: "run" }), "@Maya hi"), null); assert.equal(again(c({ work: true }), "@Maya hi"), null); assert.equal(again(c({}, "run"), "@Maya hi"), null); assert.equal(again({ status: "idle", items: [] }, "@Maya hi"), null);
});
