// Roles on the page: what a role does to the mode, the name of a chat, the menus and a new chat.
import test from "node:test";
import assert from "node:assert/strict";

const noop = () => {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop };
globalThis.addEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat } = await import("../src/core/store.js");
const A = await import("../src/core/actions.js"), R = await import("../src/core/roles.js"), { roleLines } = await import("../src/core/rolecolors.js");
const until = async (f) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 5000) throw new Error("waited for " + f); await new Promise((r) => setTimeout(r, 10)); } };
A.boot();
const LIST = [{ id: "critic", from: "kural", name: "Critic", sign: "law", color: 4, mode: "plan", does: "Finds faults" }, { id: "writer", from: "kural", name: "Writer", sign: "pencil", color: 6, hidden: true }, { id: "m1", from: "mine", name: "Lawyer", sign: "law", color: 1, does: "Knows the law" },
  { id: "p:x:a/one.md", from: "project", project: "x", name: "One", sign: "bug", color: 2, ask: true, file: "a/one.md", sum: "s" }];

test("a role makes the mode stricter, never freer, and says why a mode is shut", () => {
  const c = { mode: "auto", role: LIST[0] }; assert.equal(R.modeOf(c), "plan"); assert.equal(R.modeOf({ mode: "plan", role: { mode: "agent" } }), "plan"); assert.equal(R.modeOf({ mode: "auto" }), "auto"); assert.equal(R.modeOf({ mode: "auto", role: { name: "x" } }), "auto");
  assert.match(R.shut(c, "agent"), /Critic changes nothing/); assert.equal(R.shut(c, "plan"), ""); assert.equal(R.shut({ mode: "agent", role: { name: "A", mode: "agent" } }, "agent"), ""); assert.match(R.shut({ mode: "agent", role: { name: "A", mode: "agent" } }, "auto"), /always asks/);
});
test("a chat without a name of its own is called after its role", () => { assert.equal(R.called({ title: "New chat", role: LIST[0] }), "Critic"); assert.equal(R.called({ title: "Fix the timer", role: LIST[0] }), "Fix the timer"); assert.equal(R.called({ title: "New chat" }), "New chat"); });
test("the menu: no hidden ones, those of a project only there, each group under its own words", async () => {
  await until(() => S.ready && chat.value?.id); S.roles = LIST; const t = (pid) => R.rows(pid, noop).map((x) => x.t || x.cap); assert.deepEqual(t("y"), ["Critic", "Yours", "Lawyer"]); assert.deepEqual(t("x"), ["Critic", "Yours", "Lawyer", "From the project", "One"]);
});
test("a role of the project is read first: nothing is chosen before his yes", () => { let went = 0; const c = {}; R.choose(c, "p:x:a/one.md", () => went++); assert.equal(c.role, undefined); assert.equal(went, 0); assert.equal(S.dialog.name, "role"); LIST[3].ask = false; S.dialog.then(); assert.equal(c.role.name, "One"); assert.equal(went, 1); LIST[3].ask = true; S.dialog = null; });
test("a role he is writing stays when the settings close, and one he changes begins with what it is", async () => {
  R.begin(); R.form.words = "a strict examiner"; R.byHand(); R.form.role.name = "Examiner"; R.begin(); assert.equal(R.form.role.name, "Examiner"); assert.ok(R.dirty()); R.end(); assert.ok(!R.dirty());
  R.begin(LIST[0]); R.form.err = "There is already a role called “X”."; R.form.role.does = "a"; await new Promise((r) => setTimeout(r)); assert.equal(R.form.err, "", "the fault goes when he writes on"); R.end(); R.begin(LIST[0]); assert.equal(R.form.id, "critic"); assert.ok(!R.dirty()); R.form.role.name = "X"; assert.ok(R.dirty()); R.begin(LIST[0], true); assert.equal(R.form.id, ""); assert.equal(R.form.role.name, "Critic 2"); assert.ok(R.dirty(), "a copy is not saved yet"); R.end();
});
test("the colours of roles differ from each other, dark and light", () => { for (const m of ["dark", "light"]) { const l = roleLines(m); assert.equal(new Set(l).size, 6); assert.ok(l.every((x) => /^#[0-9a-f]{6}$/i.test(x))); } });
test("a double click on Save makes one role", async () => {
  R.begin(); R.byHand(); Object.assign(R.form.role, { name: "Once", instructions: "x" }); const [a, b] = [R.save(), R.save()]; assert.equal(a, b); await a; R.end();
});
test("he doesn't wait for Kural to write it: his words stay", async () => { R.begin(); R.form.words = "a strict examiner"; const w = R.write(); assert.ok(R.form.busy); R.halt(); await w; assert.equal(R.form.role, null); assert.equal(R.form.words, "a strict examiner"); assert.ok(R.form.on); R.end(); });
test("the box of a project without a chat: a role brings its model, and gives the one from before back", () => {
  S.roles = [...LIST, { id: "m2", from: "mine", name: "Quick", sign: "bolt", color: 1, model: "haiku" }]; const c = { model: "opus" }; R.choose(c, "m2"); assert.equal(c.model, "haiku"); R.choose(c, "m1"); assert.equal(c.model, "opus"); R.choose(c, "m2"); R.choose(c, ""); assert.deepEqual([c.model, c.role], ["opus", null]); R.choose(c, "m2"); c.model = "sonnet"; R.choose(c, ""); assert.equal(c.model, "sonnet", "his own choice stays"); S.roles = LIST;
});
test("a role chosen while a chat is being made is not lost", async () => { const a = A.newChat(), b = A.newChat({ role: "critic" }), id = await a; assert.equal(await b, id); await until(() => S.chats[id].role === "critic"); });
