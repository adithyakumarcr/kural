// The page Kural Rules and the card of a rule in a chat, with a host that keeps a list.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { serve, portWire } from "../../protocol/link.mjs"; import * as M from "../../protocol/messages.mjs";
const P = await page("views/Rules.vue", "views/chat/RuleAsk.vue"), { S, draw } = P; globalThis.CSS ??= { escape: String };
let list = []; const asked = [], rule = (id, t, o = {}) => ({ id, t, who: "every", when: "always", globs: [], about: "", repo: "", name: id, on: true, ...o });
const say = { "rules.list": () => ({ list: list.map((r) => ({ ...r })), closed: [], files: [], long: 0 }), "rules.add": ({ t }) => { list.unshift(rule(`n${list.length}`, t)); return { id: list[0].id }; }, "rules.order": ({ id, to }) => { const [x] = list.splice(list.findIndex((r) => r.id === id), 1); list.splice(to, 0, x); return {}; }, "rules.answer": () => ({ id: "a" }) };
const heard = []; window.addEventListener = (n, f) => n === "message" && heard.push(f); window.kural = { frame: { on() {}, call: async () => ({ ok: true }) } }; P.actions.boot();
const { port1, port2 } = new MessageChannel(), handlers = Object.fromEntries(Object.keys(M.ACTIONS).map((n) => [n, async (a = {}) => { asked.push([n, a]); return n === "app.hello" ? { state: M.STATE() } : say[n]?.(a) || {}; }]));
serve(portWire(port2), { actions: M.ACTIONS, events: M.EVENTS, handlers }); heard.forEach((f) => f({ data: "kural-host", ports: [port1] })); port1.unref?.(); port2.unref?.(); await P.settled();
S.projects = [{ id: "p", name: "p", color: 1, repos: [{ id: "r", name: "r", dir: "/p/r", trust: "yes" }], folders: [] }]; S.projectId = "p";
const last = (n) => asked.filter((x) => x[0] === n).pop()?.[1], show = async (c, o) => { const x = draw(c, o), el = x.el || x; await P.settled(); return el; }, btn = (el, t) => el.all("button").find((b) => b.textContent.trim() === t), rows = (el) => el.all(".tx").map((x) => x.textContent);

test("empty: three examples, a click takes one", async () => {
  const el = await show(P.Rules, { all: true }); assert.equal(el.all("button").filter((b) => b.textContent.trim() === "Add").length, 4 /* the field's own, too */); el.all("button").filter((b) => b.textContent.trim() === "Add")[1].click(); await P.settled(); assert.match(last("rules.add").t, /plain words/); assert.equal(last("rules.add").who, "every"); assert.equal(rows(el).length, 1); assert.ok(!el.textContent.includes("To begin with"));
});
test("the arrow keys on the grip change the order", async () => {
  list = [rule("a", "One"), rule("b", "Two"), rule("c", "Three")]; const el = await show(P.Rules, { all: true }); assert.deepEqual(rows(el), ["One", "Two", "Three"]); el.all(".grip")[0].fire("keydown", { key: "ArrowDown", preventDefault() {} }); await P.settled(); assert.deepEqual(last("rules.order"), { id: "a", to: 1 }); assert.deepEqual(rows(el), ["Two", "One", "Three"]);
});
test("a project's own page has no order, and one line that leads to Kural Rules", async () => {
  const el = await show(P.Rules, {}); assert.equal(el.all(".grip").length, 0); assert.match(el.textContent, /3 Kural Rules for all projects hold here as well/); btn(el, "Show").click(); await P.settled(); assert.equal(S.settingsPage, "KuralRules");
});
test("the card: what he named is the first button; a change shows old and new", async () => {
  const c = { id: "c", project: "p" }, card = (it) => show(P.RuleAsk, { it: { id: "i", k: "rule", ...it }, c }), words = (el) => el.all("button").map((b) => b.textContent.trim());
  let el = await card({ t: "Be short", to: "every" }); assert.deepEqual(words(el), ["All projects", "This project", "No"]); btn(el, "This project").click(); await P.settled(); assert.deepEqual(last("rules.answer"), { chat: "c", item: "i", yes: true, who: "me" });
  assert.deepEqual(words(await card({ t: "Be short", to: "me" })), ["This project", "All projects", "No"]); el = await card({ t: "Be brief", was: "Be short", act: "change", rule: "a", to: "every" }); assert.match(el.textContent, /Change this rule\?Be shortBe brief/); assert.deepEqual(words(el), ["Change it", "No"]);
  assert.match((await card({ t: "Be short", to: "every", done: "yes" })).textContent, /Kept for all projects: Be short/);
});
