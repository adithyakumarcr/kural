// The chat box and a message, where shortcuts, rules, roles and agents meet. Each was right alone; this is what broke when they came together.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs"; import { job } from "../src/views/chat/agents.js";
const { Composer, Items, S, draw, reactive, nextTick } = await page("core/Composer.vue", "views/chat/Items.vue");
globalThis.innerHeight = 900;
const chat = (o = {}) => reactive({ id: "c1", project: "p", title: "T", status: "idle", mode: "agent", model: "", sub: "", writing: "", t0: 0, spent: 0, did: 0, parent: "", cut: false, role: null, draft: { text: "", chips: [] }, notes: [], items: [], ...o });

test("the chat box draws without a fault, and a name typed by hand is tinted", async () => {
  const bad = [], was = console.error; console.error = (...a) => bad.push(a.map(String).join(" ")); S.shortcuts.list = [{ name: "docs", text: "Write the docs" }];
  try { const c = chat({ role: { id: "x", name: "Critic", sign: "law", color: 3 } }), d = draw(Composer, { of: c }); await nextTick(); assert.match(d.el.textContent, /Critic/); c.draft.text = "please /docs"; await nextTick(); assert.equal(d.el.all(".at").map((x) => x.textContent).join(), "/docs"); d.end(); } finally { console.error = was; S.shortcuts.list = []; }
  assert.deepEqual(bad, []);
});
test("a rule and a shortcut from a message have what its shortcuts stand for: \"/docs\" says nothing in a rule", async () => {
  const c = chat({ items: [{ id: "m1", at: 1, k: "me", t: "Always /docs", chips: [{ k: "shortcut", t: "docs", in: true, data: "write the docs" }] }] }), d = draw(Items, { c }); S.menu = "mem1"; await nextTick();
  const row = (t) => d.el.all(".row").find((x) => x.textContent.includes(t)); row("Make it a rule").click(); assert.equal(S.dialog.t, "Always write the docs"); S.menu = "mem1"; await nextTick(); row("Save as shortcut").click(); assert.equal(S.dialog.text, "Always write the docs"); S.dialog = null; d.end();
});
test("an agent's role stands beside its name only when the name doesn't say it", () => {
  assert.equal(job({ t: "Seam reader", role: { t: "Critic" } }), "Critic"); assert.equal(job({ t: "critic of the slider", role: { t: "Critic" } }), ""); assert.equal(job({ t: "Critic", role: { t: "Critic" } }), ""); assert.equal(job({ t: "Reader" }), "");
});
