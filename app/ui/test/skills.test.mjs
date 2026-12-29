// Skills and connectors on the page: the "/" list as he types, and the two pages of Settings with a host that only notes what it is asked.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { serve, portWire } from "../../protocol/link.mjs"; import * as M from "../../protocol/messages.mjs";
const P = await page("core/SlashList.vue", "views/settings/Skills.vue", "views/settings/Connectors.vue", "views/Rules.vue"), { S, h, reactive, nextTick, draw } = P;
const skill = (name, from, o = {}) => ({ id: `/x/${name}/SKILL.md`, name, from, say: `Does ${name}`, at: `~/${name}`, hand: true, self: true, file: `/x/${name}/SKILL.md`, ...o });
const SKILLS = { list: [skill("weld-report", "own"), skill("quiet", "own", { off: true }), skill("robot-check", "project", { repo: "r" }), skill("tools:review", "plugin", { plugin: "tools" })], built: [{ id: "built:init", from: "built", name: "init", say: "Writes a CLAUDE.md", hand: true }], repos: [], strange: false, home: "/h" };
const CONN = { list: [{ name: "jira", t: "jira", what: "https://jira.example.com/mcp", from: "own", state: "login" }, { name: "wiki", t: "wiki", what: "npx wiki", from: "own", state: "bad", why: "It stopped" }, { name: "claude.ai Notion", t: "Notion", from: "claude", state: "ok", tools: 3 }], busy: false, strange: false };
const asked = [], say = { "skills.list": () => SKILLS, "connectors.list": () => CONN, "skills.write": () => ({ name: "seam", say: "Checks a seam", text: "Look." }), "skills.read": () => ({ say: "Does it", text: "Look." }), "skills.save": () => ({ id: "/x/seam/SKILL.md" }), "connectors.search": () => ({ list: [{ id: "k:gh", name: "GitHub", say: "Issues", what: "https://api.example.com/mcp", web: true, asks: [{ key: "t", t: "Token", secret: true }] }], more: [], t: "" }), "connectors.add": () => ({ name: "github" }), "connectors.login": () => ({}), "rules.list": () => ({ list: [{ id: "u1", t: "Test it", who: "me", when: "always", globs: [], about: "", repo: "", name: "test-it", file: "", on: true, state: "", sum: "1" }], closed: [], files: [], long: 0 }), "rules.set": ({ id }) => ({ id }) };
const heard = []; window.addEventListener = (n, f) => n === "message" && heard.push(f); window.kural = { frame: { on() {}, call: async () => ({ ok: true }) } }; P.actions.boot();
const { port1, port2 } = new MessageChannel(), handlers = Object.fromEntries(Object.keys(M.ACTIONS).map((n) => [n, async (a = {}) => { asked.push([n, a]); return n === "app.hello" ? { state: M.STATE() } : say[n]?.(a) || {}; }]));
serve(portWire(port2), { actions: M.ACTIONS, events: M.EVENTS, handlers }); heard.forEach((f) => f({ data: "kural-host", ports: [port1] })); port1.unref?.(); port2.unref?.(); await new Promise((r) => setTimeout(r, 100));      // (what the page asks is checked against the protocol)
S.projects = [{ id: "p", name: "p", color: 1, repos: [{ id: "r", name: "r", dir: "/p/r" }], folders: [] }]; S.projectId = "p"; S.app = true;
const rest = async () => { for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r)); await nextTick(); } }, last = (n) => asked.filter((x) => x[0] === n).pop()?.[1], btn = (el, t) => el.all("button").find((b) => b.textContent.trim() === t);

document.execCommand = () => false;
function box(model = "claude-opus-5-5") {
  const b = document.createElement("textarea"), picked = [], p = reactive({ text: "" }); let api = null; b.value = ""; b.selectionStart = b.selectionEnd = 0; b.setSelectionRange = (a, z) => { b.selectionStart = a; b.selectionEnd = z; }; b.setRangeText = (t, a, z) => { b.value = b.value.slice(0, a) + t + b.value.slice(z); b.selectionStart = b.selectionEnd = a + t.length; }; b.dispatchEvent = () => {};
  const { el } = ((x) => (x.el ? x : { el: x }))(draw({ render: () => h(P.SlashList, { ref: (x) => (api = x), c: { id: "c", project: "p", model }, text: p.text, box: () => b, down: false, onPicked: (r) => picked.push(r) }) })), type = async (t, at = t.length) => { document.activeElement = b; b.value = t; b.selectionStart = b.selectionEnd = at; p.text = t; await nextTick(); api.look(); await rest(); return el.all(".tt").map((x) => x.textContent.trim()); };
  return { b, el, type, picked, key: (key, o = {}) => api.key({ key, preventDefault() {}, stopPropagation() {}, ...o }) };
}
test("/ lists what he can call, at the start and after a space; a path and a switched-off one stay out", async () => {
  const x = box(); assert.deepEqual(await x.type("/"), ["/weld-report", "/robot-check", "/tools:review", "/init", "New shortcut...", "New skill..."]);
  assert.deepEqual(await x.type("look with /rob"), ["/robot-check"]); assert.deepEqual(await x.type("/rev"), ["/tools:review"], "the plugin's name comes before");
  for (const t of ["see src/we", "/usr/bin", "1/", "/weld-report now", "/quiet"]) assert.deepEqual(await x.type(t), [], t);
  assert.deepEqual(await box("codex:gpt").type("/"), ["/weld-report", "/robot-check", "/tools:review", "New shortcut...", "New skill..."], "Claude Code's own are not for ChatGPT");
});
test("his own shortcuts stand first, also one that has the name of a skill, and both can be reached", async () => {
  S.shortcuts.list = [{ name: "weld-report", text: "My words" }, { name: "webcam", text: "Look at {it}" }]; const x = box(); assert.deepEqual((await x.type("/")).slice(0, 3), ["/webcam", "/weld-report", "/weld-report"]); assert.deepEqual(await x.type("/we"), ["/webcam", "/weld-report", "/weld-report"]);
  x.key("ArrowDown"); x.key("Tab"); await rest(); assert.equal(x.picked.at(-1).own.text, "My words"); await x.type("/we"); x.key("ArrowDown"); x.key("ArrowDown"); x.key("Tab"); await rest(); assert.equal(x.picked.at(-1).own, undefined); assert.equal(x.b.value, "/weld-report "); S.shortcuts.list = [];
});
test("the name of both in full: Enter sends it, but the skill he goes down to is the one he gets", async () => {
  S.shortcuts.list = [{ name: "weld-report", text: "My words" }]; const x = box(); await x.type("/weld-report"); assert.equal(x.key("Enter"), false); await x.type(""); await x.type("/weld-report"); x.key("ArrowDown"); assert.equal(x.key("Enter"), true); await rest(); assert.equal(x.picked.at(-1).put, "/weld-report"); assert.equal(x.picked.at(-1).own, undefined); S.shortcuts.list = [];
});
test("the keys: Tab and Enter put the name in, Escape leaves it alone, a whole name is sent", async () => {
  const x = box(); await x.type("go /wel"); assert.equal(x.key("Tab"), true); assert.equal(x.b.value, "go /weld-report "); await rest(); assert.equal(x.b.selectionStart, x.b.value.length);
  await x.type("/"); x.key("ArrowDown"); assert.equal(x.key("Enter"), true); assert.equal(x.b.value, "/robot-check ");
  await x.type("/weld-report"); assert.equal(x.key("Enter"), false, "it goes to the chat");
  await x.type("/we"); assert.equal(x.key("Escape"), true); assert.deepEqual(await x.type("/wel"), []); await x.type(""); assert.equal((await x.type("/wel")).length, 1); assert.equal(x.key("Enter", { shiftKey: true }), false);
});
test("Settings, Skills: switch one off, a new one from a sentence is shown before it is saved", async () => {
  const el = ((x) => x.el || x)(draw(P.Skills)); await rest(); assert.ok(el.textContent.includes("In this project")); const sw = el.all(".sw"); assert.equal(sw.length, 4);
  sw[0].click(); await rest(); assert.deepEqual(last("skills.set"), { name: "weld-report", on: false });
  btn(el, "New skill").click(); await rest(); const w = el.all("textarea")[0]; w.value = "Check a seam"; w.fire("input"); await rest(); el.all("form")[0].fire("submit"); await rest();
  assert.deepEqual(last("skills.write"), { t: "Check a seam" }); assert.equal(last("skills.save"), undefined, "nothing is saved yet");
  el.all("form")[0].fire("submit"); await rest(); assert.deepEqual(last("skills.save"), { project: "p", name: "seam", say: "Checks a seam", text: "Look." });
});
test("Settings, Skills: what he began to write is still there when he comes back", async () => {
  const el = ((x) => x.el || x)(draw(P.Skills)); await rest(); btn(el, "New skill").click(); await rest(); const w = el.all("textarea")[0]; w.value = "Half a wish"; w.fire("input"); await rest(); const two = ((x) => x.el || x)(draw(P.Skills)); await rest(); assert.equal(two.all("textarea")[0].value, "Half a wish"); btn(two, "Cancel").click(); await rest(); assert.ok(btn(two, "New skill"));
});
test("Settings, Skills: a new one he had begun comes back after he changed another", async () => {
  const el = ((x) => x.el || x)(draw(P.Skills)); await rest(); btn(el, "New skill").click(); await rest(); const w = el.all("textarea")[0]; w.value = "Half a wish"; w.fire("input"); await rest();
  el.all("button").find((b) => b.textContent.includes("weld-report")).click(); await rest(); btn(el, "Edit").click(); await rest(); assert.ok(btn(el, "Save")); assert.ok(!el.all("textarea").some((x) => x.value === "Half a wish")); btn(el, "Cancel").click(); await rest(); assert.equal(el.all("textarea")[0].value, "Half a wish"); btn(el, "Cancel").click(); await rest(); assert.ok(btn(el, "New skill"));
});
test("Settings, Connectors: how each one is, and what is contacted before it is added", async () => {
  const el = ((x) => x.el || x)(draw(P.Connectors)); await rest(); const t = el.textContent; for (const w of ["Needs a sign-in", "Doesn’t work", "Works, 3 tools"]) assert.ok(t.includes(w), w); assert.ok(!t.includes("It stopped"), "why: behind a click");
  btn(el, "Sign in").click(); await rest(); assert.deepEqual(last("connectors.login"), { project: "p", name: "jira" });
  btn(el, "Add a connector").click(); await rest(); el.all("button").find((b) => b.textContent.startsWith("GitHub")).click(); await rest(); assert.ok(el.textContent.includes("https://api.example.com/mcp")); assert.equal(last("connectors.add"), undefined);
  const k = el.all("input")[0]; assert.equal(k.type || k.attrs.type, "password"); k.value = "secret"; k.fire("input"); await rest(); el.all("form")[0].fire("submit"); await rest(); assert.deepEqual(last("connectors.add"), { project: "p", item: "k:gh", values: { t: "secret" } });
});

test("\"New skill...\" stands in the whole list, and is found by its name; it doesn't stand in the way of others", async () => {
  const { makes } = await import("../src/core/skills.js"); for (const q of ["", "new", "skill", "New"]) assert.ok(makes(q), q); for (const q of ["weld", "review", "renew"]) assert.ok(!makes(q), q); assert.ok(makes("short", "new-shortcut") && !makes("short"), "the same for a shortcut");
});
test("he changes a rule when another project comes to the front: his words are kept in the project they belong to", async () => {
  globalThis.CSS ??= { escape: String }; Object.defineProperty(Object.getPrototypeOf(document.createElement("a")), "tagName", { configurable: true, get() { return this.tag.toUpperCase(); } });
  S.projects = [...S.projects, { id: "q", name: "q", color: 2, repos: [], folders: [] }]; const x = draw(P.Rules, {}); await rest(); x.el.all(".hd")[0].click(); await rest();
  const f = x.el.all("textarea")[0]; f.value = "Test it twice"; f.fire("input"); await rest(); S.projectId = "q"; await rest(); x.end(); await rest(); S.projectId = "p";
  assert.deepEqual(asked.filter((a) => a[0] === "rules.set").map((a) => [a[1].project, a[1].id, a[1].set.t]), [["p", "u1", "Test it twice"]]);
});
