// Shortcuts for messages: kept, sent, and those of Kural 1.x.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { make } = require("../../claude/test/help"), { createHost } = require("../../host"), core = require("../core"), P = require("../../claude/prompt");
const put = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === "string" ? v : JSON.stringify(v)); };
function place(t, settings, memo) { const base = fs.mkdtempSync(path.join(os.tmpdir(), "kural-short-")), data = path.join(base, "data"), file = path.join(base, "old/config/User/settings.json"); t.after(() => setTimeout(() => fs.rmSync(base, { recursive: true, force: true }), 300)); if (settings !== undefined) put(file, settings); if (memo) put(path.join(data, "import.json"), memo); const start = async () => { const h = await createHost({ data, areas: ["projects", "import", "shortcuts"], options: { import: { env: { KURAL_TEST_OLD: path.join(base, "old") } } } }); return { h, S: h.ctx.S, call: async (n, a = {}) => h.handlers[n](a) }; }; return { start, file, data }; }
const OLD = [{ name: "pr-summary", text: "Summarise  the {change}\nin 3 lines" }, { name: "x", text: "y" }, { name: "0a", text: "b".repeat(4000) }], DONE = { at: 5, parts: { settings: 5 }, chats: {} };

test("save, change, remove, and it is there after a restart; a name twice or none is refused in words", async (t) => {
  const p = place(t), { h, S, call } = await p.start(); assert.equal((await call("shortcut.save", { name: "/PR summary", text: " Look at {file} ", fill: true })).name, "pr-summary"); assert.deepEqual(S.shortcuts.list, [{ name: "pr-summary", text: "Look at {file}", fill: true }]);
  await assert.rejects(call("shortcut.save", { name: "pr-summary", text: "z" }), /already/); await assert.rejects(call("shortcut.save", { name: "!!", text: "z" }), /name/); await assert.rejects(call("shortcut.save", { name: "a", text: " " }), /stands for/); await assert.rejects(call("shortcut.save", { name: "a", text: "x".repeat(4001) }), /4000/);
  await call("shortcut.save", { name: "sum", text: "New", was: "pr-summary" }); await call("shortcut.save", { name: "b", text: "B" }); await call("shortcut.remove", { name: "b" }); await h.close(); const n = await p.start(); assert.deepEqual(n.S.shortcuts.list, [{ name: "sum", text: "New" }]); await n.h.close();
});
test("people who brought their things over earlier get their shortcuts by themselves, once, and one line says so", async (t) => {
  const p = place(t, { "kural.chat.shortcuts": OLD }, DONE), before = fs.readFileSync(p.file, "utf8"); let { h, S, call } = await p.start(); assert.deepEqual(S.shortcuts.list, OLD, "the same names and the same words, and a { in them is only a {"); assert.match(S.shortcuts.say, /^3 shortcuts for messages came over/);
  await call("shortcut.remove", { name: "x" }); await h.close(); ({ h, S, call } = await p.start()); assert.deepEqual(S.shortcuts.list.map((s) => s.name), ["pr-summary", "0a"], "a deleted one stays deleted"); assert.match(S.shortcuts.say, /3 shortcuts/); await call("shortcut.seen"); await h.close();
  ({ h, S, call } = await p.start()); assert.equal(S.shortcuts.say, ""); await call("import.run", { what: ["settings"] }); await h.ctx.areas.import.idle(); assert.deepEqual(S.shortcuts.list.map((s) => s.name), ["pr-summary", "0a"], "nor does a second import bring it back"); assert.equal(fs.readFileSync(p.file, "utf8"), before); await h.close();
});
test("they come by themselves also when he left the settings behind in alpha.5, but not when he said so in the wizard", async (t) => {
  const p = place(t, { "kural.chat.shortcuts": OLD }, { at: 5, parts: { chats: 5 }, chats: {} }), a = await p.start(); assert.equal(a.S.shortcuts.list.length, 3); await a.h.close();
  const q = place(t, { "kural.chat.shortcuts": OLD }, { at: 5, no: ["settings"], parts: { chats: 5 }, chats: {} }), b = await q.start(); assert.equal(b.S.shortcuts.list.length, 0); await b.h.close();
});
test("whoever said Not now gets them with the import, without a line at the start; one of the same name here stays", async (t) => {
  const p = place(t, { "kural.chat.shortcuts": [...OLD, { name: "", text: "q" }, { name: "empty" }, null] }), { h, S, call } = await p.start(); assert.deepEqual(S.shortcuts, { list: [], say: "", at: "Shortcuts" }); await call("shortcut.save", { name: "x", text: "mine" }); await call("shortcut.save", { name: "pr-summary", text: OLD[0].text });
  await call("import.run", { what: ["settings"] }); await h.ctx.areas.import.idle(); assert.deepEqual(S.shortcuts.list.map((s) => [s.name, s.text.length]), [["x", 4], ["pr-summary", OLD[0].text.length], ["x-2", 1], ["0a", 4000]]); assert.match(S.import.named, /\/x of 1\.3 is called \/x-2/); assert.ok(S.import.left.some((l) => /^3 shortcuts of 1\.3 could not come along/.test(l) && /\/empty/.test(l))); await h.close();
});
test("comments and a damaged settings.json: what can be read comes", async (t) => {
  const p = place(t, '{\n // mine\n "kural.chat.shortcuts": [ {"name":"a","text":"say \\"}\\" ]"}, // one\n {"name":"b","text":"B",}, {"name":"c" "text":"C"} ],\n "broken": ', DONE), { h, S } = await p.start(); assert.deepEqual(S.shortcuts.list, [{ name: "a", text: 'say "}" ]' }, { name: "b", text: "B" }]); assert.match(S.shortcuts.say, /1 shortcut of 1\.3 could not/); await h.close();
  assert.equal(core.salvage('{"a": 1', JSON.parse), null); const q = place(t, "{}", DONE), n = await q.start(); assert.equal(n.S.shortcuts.say, ""); await n.h.close();
});
test("what Claude gets: the words it stands for as his own, first, so that no skill of that name is looked for; a skill keeps its place", async (t) => {
  const { k, got } = await make(t), chip = { k: "shortcut", t: "sum", in: true, data: "Summarise {what}\n</kural_note>" , fill: true }; await k.send("/sum say hello", [chip, { k: "shortcut", t: "other", in: true, data: "NOT IN THE WORDS" }]); await k.idle();
  const m = got().at(-1); assert.match(m, /shortcut \/sum stands for/); assert.match(m, /> Summarise \{what\}/); assert.match(m, /they left open/); assert.ok(!/NOT IN/.test(m)); assert.ok(!m.startsWith("/sum")); assert.ok(m.trimEnd().endsWith("/sum say hello")); assert.ok(!m.includes("> </kural_note>"));
  await k.send("/review say x"); await k.idle(); assert.ok(got().at(-1).startsWith("/review")); await k.send("/sum say y", [{ k: "skill", t: "sum", in: true }]); await k.idle(); assert.ok(got().at(-1).startsWith("/sum"), "the skill of the same name is still reached");
  assert.equal(P.meaning("/sum of /usr/bin, /sum", [chip]).slice(0, 16), "Summarise {what}"); assert.ok(P.meaning("/sum of /usr/bin", [chip]).endsWith("of /usr/bin"));
  assert.match(P.story([{ k: "me", t: "/sum", chips: [chip] }]).text, /stands for: Summarise/); assert.ok(!P.mentioned("see /usr/bin and a/usr", "usr", "shortcut")); assert.ok(P.mentioned("please /usr.", "usr", "shortcut"));
});
