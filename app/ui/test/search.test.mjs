// The search box when he is quicker than the search, and the right side of the chat after a start.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { STATE } from "../../protocol/messages.mjs";
window.kural = { frame: { on() {}, call: async () => ({}) } }; const later = setTimeout; globalThis.setTimeout = (f, ms, ...a) => { const t = later(f, ms, ...a); if (ms > 2000) t.unref(); return t; };
const { QuickBox, S, actions: A, nextTick, draw } = await page("core/QuickBox.vue"), wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const chat = { id: "c1", project: "p", title: "Seam", status: "idle", sub: "", at: 1, parent: "", mode: "agent", model: "" }, sent = []; let back, answers = {}, place = {};
const state = () => JSON.parse(JSON.stringify({ ...STATE(), projects: [{ id: "p", name: "P", repos: [], folders: [] }], chats: { c1: chat }, place, apps: { p: [{ id: "web", repo: "p", cmd: "x", state: "off", out: [] }] } }));
const host = { send: (m) => { sent.push([m.name, m.args]); const v = answers[m.name]; (typeof v === "number" ? (f) => setTimeout(f, v) : setTimeout)(() => back?.({ r: m.c, v: { ok: true, ...(m.name === "app.hello" ? { state: state() } : m.name === "chat.open" ? { chat: { ...chat, items: [], draft: { text: "", chips: [] } }, n: 0 } : m.name === "files.find" ? { list: ["src/seam.py"] } : m.name === "chat.find" ? { list: answers.said || [] } : {}) } })); }, on: (f) => (back = f) };

test("the right side is there again after a start, in the chat it belonged to", async () => {
  place = { projectId: "p", chatId: "c1", page: "chat", right: "preview" }; A.boot(); A.call.use(host); for (let i = 0; i < 200 && !S.ready; i++) await wait(10); assert.equal(S.chatId, "c1"); assert.equal(S.right, "preview");
});
const at = (name) => sent.filter(([n]) => n === name).at(-1)?.[1], typed = async (t) => { S.quick = {}; await nextTick(); await nextTick(); const i = d.el.all("input")[0]; i.value = t; i.fire("input"); await nextTick(); i.fire("keydown", { key: "Enter" }); }, hits = (o) => back({ ev: "search.hits", args: { n: at("search.text").n, hits: [], ...o } });
S.app = true; const d = draw(QuickBox, {});
test("Return before the text in files is there: it waits, and opens what stands first then", async () => {
  sent.length = 0; await typed("plasma"); assert.ok(S.quick); await wait(80); assert.ok(S.quick, "it still looks"); assert.ok(!at("search.ask"), "the AI isn't asked"); assert.match(d.el.textContent, /Looking/);
  hits({ hits: [{ path: "src/seam.py", line: 3, col: 1, len: 6, text: "plasma = 1" }] }); await wait(); assert.equal(S.quick, null); assert.ok(!at("search.ask"));
});
test("nothing is found: then the AI is asked, once; a question goes to it without waiting", async () => {
  sent.length = 0; await typed("plasma"); await wait(80); hits({ done: true }); await wait(); assert.equal(sent.filter(([n]) => n === "search.ask").length, 1); S.quick = null; await nextTick(); sent.length = 0;
  await typed("how does plasma work?"); await wait(30); assert.ok(at("search.ask")); S.quick = null; await nextTick();
});
test("typed on: the Return of before counts no more; closing forgets it, too", async () => {
  sent.length = 0; await typed("plasma"); const i = d.el.all("input")[0]; i.value = "plasma x"; i.fire("input"); await wait(80); hits({ done: true }); await wait(); assert.ok(S.quick); assert.ok(!at("search.ask")); S.quick = null; await nextTick(); await typed("plasma"); S.quick = null; await nextTick(); await wait(80); if (at("search.text")) hits({ done: true }); await wait(); assert.ok(!at("search.ask"));
});
test("words said in a chat of another project come before Ask Kural", async () => {
  S.projects.push({ id: "q", name: "Q", repos: [], folders: [] }); S.chats.c7 = { ...chat, id: "c7", project: "q", title: "Bus" }; answers.said = [{ id: "c7", project: "q", line: "We take the marmalade protocol." }]; sent.length = 0;
  S.quick = {}; await nextTick(); await nextTick(); const i = d.el.all("input")[0]; i.value = "marmalade protocol"; i.fire("input"); await wait(400); hits({ done: true }); await wait(); const t = d.el.textContent; assert.ok(t.indexOf("Bus") >= 0 && t.indexOf("Bus") < t.indexOf("Ask Kural")); delete answers.said; S.quick = null; await nextTick();
});
test("words said in a chat of another project stand after what this project has, and Return waits for that", async () => {
  answers.said = [{ id: "c7", project: "q", line: "Then commit the plasma part." }]; sent.length = 0; await typed("plasma"); await wait(80); assert.ok(S.quick, "the text in files isn't there yet"); assert.notEqual(S.chatId, "c7");
  hits({ hits: [{ path: "src/seam.py", line: 3, col: 1, len: 6, text: "plasma = 1" }] }); await wait(); assert.equal(S.quick, null); assert.notEqual(S.chatId, "c7", "not into the other project"); assert.ok(!at("search.ask"));
  S.quick = {}; await nextTick(); await nextTick(); const i = d.el.all("input")[0]; i.value = "commit"; i.fire("input"); await wait(80); hits({ done: true }); await wait(); const t = d.el.textContent; assert.ok(t.indexOf("Review changes") >= 0 && t.indexOf("Review changes") < t.indexOf("Bus"), "a command comes first"); delete answers.said; S.quick = null; await nextTick();
});
test("clone leads to the box for an address, not to the box for a folder", async () => {
  answers = {}; await typed("clone"); await wait(80); hits({ done: true }); await wait(); assert.equal(S.dialog?.name, "clone"); S.dialog = null; S.quick = null; await nextTick();
});
test("the very name of a command is that command, however long; the preview is there", async () => {
  sent.length = 0; S.page = "chat"; await typed("show or hide the side bar of code"); await wait(60); assert.ok(!at("search.ask")); assert.equal(S.page, "code"); S.page = "chat"; S.right = null; await typed("preview"); await wait(60); assert.equal(S.right, "preview"); d.end();
});
