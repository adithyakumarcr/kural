// The chat box and a message, where shortcuts, rules, roles and agents meet. Each was right alone; this is what broke when they came together.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { job } from "../src/views/chat/agents.js";
import * as M from "../../protocol/messages.mjs"; import { portWire, serve, no } from "../../protocol/link.mjs";
const { Composer, Items, S, actions, draw, reactive, nextTick } = await page("core/Composer.vue", "views/chat/Items.vue");
globalThis.innerHeight = 900;
const chat = (o = {}) => reactive({ id: "c1", project: "p", title: "T", status: "idle", mode: "agent", model: "", sub: "", writing: "", t0: 0, spent: 0, did: 0, parent: "", cut: false, role: null, draft: { text: "", chips: [] }, notes: [], items: [], ...o });

test("the chat box draws without a fault, and a name typed by hand is tinted", async () => {
  const bad = [], was = console.error; console.error = (...a) => bad.push(a.map(String).join(" ")); S.shortcuts.list = [{ name: "docs", text: "Write the docs" }];
  try { const c = chat({ role: { id: "x", name: "Critic", sign: "law", color: 3 } }), d = draw(Composer, { of: c }); await nextTick(); assert.match(d.el.textContent, /Critic/); c.draft.text = "please /docs"; await nextTick(); assert.equal(d.el.all(".at").map((x) => x.textContent).join(), "/docs"); d.end(); } finally { console.error = was; S.shortcuts.list = []; }
  assert.deepEqual(bad, []);
});
test("a question shows a command as it runs: letters nobody sees and those that turn the direction are written out", async () => {
  const evil = "cat \u202e\u2066# a word\u2069 ;x\u200b | sh", ask = { id: "q9", at: 1, k: "ask", what: "command", t: `Run \`${evil}\` in a?`, code: evil, buttons: [["Run", "yes"], ["Skip", "no"]] }, d = draw(Items, { c: chat({ status: "ask", items: [ask] }) });
  try { const t = d.el.textContent; assert.doesNotMatch(t, /[\u200b\u202a-\u202e\u2060-\u206f]/); assert.equal(t.split("cat [U+202E][U+2066]# a word[U+2069] ;x[U+200B] | sh").length, 3); } finally { d.end(); }
  ask.what = "robot"; const r = draw(Items, { c: chat({ status: "ask", items: [ask] }) }); try { assert.doesNotMatch(r.el.textContent, /[\u200b\u202e]/); assert.match(r.el.textContent, /U\+202E/); } finally { r.end(); }
});
test("a role that was deleted: the box says so, the menu says that this chat keeps it and offers the others; back in the list it is a role as every other", async () => {
  const role = { id: "m-1", name: "Seam reader", sign: "bug", color: 3 }, c = chat({ role }), was = [S.ready, S.roles]; S.ready = true; S.roles = [{ id: "critic", name: "Critic", does: "Finds what is wrong", sign: "law", color: 2, from: "kural" }]; const d = draw(Composer, { of: c });
  try {
    await nextTick(); const words = () => d.el.all(".rolm")[0].textContent; assert.match(words(), /Seam readerdeleted/); S.menu = "role-c1"; await nextTick(); assert.match(words(), /Seam reader was deleted. This chat keeps it until you take another./); assert.match(words(), /No role.*Critic/); S.menu = null;
    c.role = { ...role, id: "p:x:a/seam.md" }; await nextTick(); assert.match(words(), /not in the project/); c.role = role; S.roles = [...S.roles, { ...role, from: "mine" }]; await nextTick(); assert.doesNotMatch(words(), /deleted/);
  } finally { d.end(); S.menu = null; [S.ready, S.roles] = was; }
});
test("a rule and a shortcut from a message have what its shortcuts stand for: \"/docs\" says nothing in a rule", async () => {
  const c = chat({ items: [{ id: "m1", at: 1, k: "me", t: "Always /docs", chips: [{ k: "shortcut", t: "docs", in: true, data: "write the docs" }] }] }), d = draw(Items, { c }); S.menu = "mem1"; await nextTick();
  const row = (t) => d.el.all(".row").find((x) => x.textContent.includes(t)); row("Make it a rule").click(); assert.equal(S.dialog.t, "Always write the docs"); S.menu = "mem1"; await nextTick(); row("Save as shortcut").click(); assert.equal(S.dialog.text, "Always write the docs"); S.dialog = null; d.end();
});
test("an agent's role stands beside its name only when the name doesn't say it", () => {
  assert.equal(job({ t: "Seam reader", role: { t: "Critic" } }), "Critic"); assert.equal(job({ t: "critic of the slider", role: { t: "Critic" } }), ""); assert.equal(job({ t: "Critic", role: { t: "Critic" } }), ""); assert.equal(job({ t: "Reader" }), "");
});
test("a waiting message that is read while he changes it: no Send on the sent one, his new words go on in the box", async () => {
  Element.prototype.setSelectionRange = () => {}; const c = chat({ status: "run", items: [{ id: "m1", at: 1, k: "me", t: "count" }, { id: "m2", at: 2, k: "me", t: "one", wait: true }] }), d = draw(Items, { c }); await nextTick();
  const go = async () => { d.el.all(".btn").findLast((x) => x.textContent === "Edit").click(); await nextTick(); await nextTick(); }; await go(); const b = d.el.all("textarea")[0]; b.value = "one more"; b.fire("input"); await nextTick();
  const read = async () => { const [i] = c.items.splice(1, 1); await nextTick(); c.items.push({ ...i, wait: false, joined: true }); await nextTick(); await nextTick(); }; c.draft.text = "before"; await read(); assert.equal(d.el.all("textarea").length, 0); assert.equal(c.draft.text, "before\n\none more"); assert.match(S.toast.text, /already read this\. Your new words/);
  c.items[1].wait = true; c.draft.text = ""; await nextTick(); await go(); await read(); assert.equal(d.el.all("textarea").length, 0); assert.equal(c.draft.text, ""); d.end();
});
test("Cancel at the question about the files brings his changed message back, it is not lost", async () => {
  Element.prototype.setSelectionRange = () => {}; const c = chat({ items: [{ id: "m1", at: 1, k: "me", t: "one" }, { id: "a1", at: 2, k: "ans", t: "yes" }] }), d = draw(Items, { c }), wait = async (ok = () => true) => { for (let n = 0; n < 150; n++) { await new Promise((r) => setTimeout(r, 20)); if (ok()) return; } }; await nextTick();
  const heard = []; window.addEventListener = (n, f) => n === "message" && heard.push(f); window.kural = { frame: { on() {}, call: async () => ({ ok: true }) } }; actions.boot(); const { port1, port2 } = new MessageChannel(), asks = () => { throw no("ask", "1 file changed after this.", { files: ["a"] }); };
  serve(portWire(port2), { actions: M.ACTIONS, events: M.EVENTS, handlers: Object.fromEntries(Object.keys(M.ACTIONS).map((n) => [n, async () => (n === "app.hello" ? { state: M.STATE() } : n === "chat.resend" ? asks() : {})])) }); heard.forEach((f) => f({ data: "kural-host", ports: [port1] })); port1.unref?.(); port2.unref?.(); await wait();
  const at = (t) => d.el.all(".btn").find((x) => x.textContent === t); at("Edit").click(); await wait(() => d.el.all("textarea").length); const b = d.el.all("textarea")[0]; b.value = "one, better"; b.fire("input"); await wait();
  d.el.all("form")[0].fire("submit"); await wait(() => at("Cancel") && !d.el.all("textarea").length); assert.equal(d.el.all("textarea").length, 0); at("Cancel").click(); await wait(() => d.el.all("textarea").length); assert.equal(d.el.all("textarea")[0].value, "one, better"); d.end();
});
test("a question can be skipped, and the card says so in one line afterwards", async () => {
  const ask = { id: "q1", at: 1, k: "ask", what: "question", t: "Which colour?", qs: [{ q: "Which colour?", many: false, opts: [{ t: "Red" }, { t: "Blue" }] }], buttons: [["Red", "0"], ["Blue", "1"], ["Skip", "skip"]] }, c = chat({ status: "ask", items: [ask] }), d = draw(Items, { c }); await nextTick();
  assert.ok(d.el.all(".btn").find((x) => x.textContent === "Skip" && !x.disabled)); c.items[0].done = "Skip"; await nextTick(); assert.match(d.el.textContent, /Which colour\? You skipped it\./); d.end();
});
test("the menu of models leads to signing in when ChatGPT is there but signed out, and says nothing of it when it isn't there", async () => {
  const was = S.ais, d = draw(Composer, { of: chat() }), rows = async (state) => { S.ais = { codex: { state, models: [], limits: {} } }; d.el.all(".mdl")[0].click(); await nextTick(); await nextTick(); const t = d.el.textContent; S.menu = null; await nextTick(); return t; };
  assert.match(await rows("out"), /Sign in to ChatGPT/); const cl = S.claude; S.claude = { ...cl, models: [{ id: "opus", name: "Opus 5.5" }] }; assert.doesNotMatch(await rows("missing"), /ChatGPT/); S.claude = { ...cl, models: [] }; assert.match(await rows("missing"), /Add ChatGPT/, "no Claude either"); S.claude = cl; S.ais = was; d.end();
});
test("stopped twice without internet is one line, and the buttons at his message wait while it asks about the files", async () => {
  const c = chat({ items: [{ id: "m1", at: 1, k: "me", t: "one" }, { id: "s1", at: 2, k: "stop", why: "error", t: "No internet.", over: true }, { id: "s2", at: 3, k: "stop", why: "error", t: "No internet.", over: true }, { id: "a1", at: 4, k: "ans", t: "yes" }, { id: "s3", at: 5, k: "stop", why: "user", over: true }] }), d = draw(Items, { c }), wait = () => new Promise((r) => setTimeout(r, 20)), n = () => d.el.textContent.split("Stopped").length - 1; await nextTick();
  try {
    assert.equal(n(), 2, "one before the answer, one after it"); c.items[2].over = false; await nextTick(); assert.equal(n(), 2); assert.match(d.el.textContent, /Stopped by an error. No internet./, "the line with its reason says it alone");
    let asked = 0; const heard = []; window.addEventListener = (n, f) => n === "message" && heard.push(f); window.kural = { frame: { on() {}, call: async () => ({ ok: true }) } }; actions.boot(); const { port1, port2 } = new MessageChannel(), asks = (a) => { asked++; throw a.files ? no("ask", "You changed the same lines in a.js since.", { path: "a.js", paths: ["a.js", "b.js", "c.js"] }) : no("ask", "", { files: ["a.js", "b.js", "c.js"] }); };
    serve(portWire(port2), { actions: M.ACTIONS, events: M.EVENTS, handlers: Object.fromEntries(Object.keys(M.ACTIONS).map((n) => [n, async (a) => (n === "app.hello" ? { state: M.STATE() } : n === "chat.backTo" ? asks(a) : {})])) }); heard.forEach((f) => f({ data: "kural-host", ports: [port1] })); port1.unref?.(); port2.unref?.(); await wait();
    const at = (t) => d.el.all(".btn").find((x) => x.textContent === t); assert.ok(at("Edit")); at("Go back to here").click(); await wait(); assert.equal(asked, 1); assert.ok(!at("Edit") && !at("Go back to here"), "the row is away");
    at("Undo the 3 files").click(); await wait(); assert.match(d.el.textContent, /in a\.js since\. The same in 2 more files\./); at("Cancel").click(); await wait(); assert.ok(at("Go back to here"), "and back");
  } finally { d.end(); }
});
