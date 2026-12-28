// Everything of table.js, typed. (table.live.js: spoken and heard again.)
const test = require("node:test"), assert = require("node:assert/strict"), make = require("../act"), { T, FILES, SCREEN, world, same } = require("./table");
test("a hundred ways of saying things", async () => {
  let asked = "", answer = ""; const say = world(make, async (p) => { asked = p; const id = (l, k) => { const m = new RegExp(`^(${k}\\d+) ${answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m").exec(p); return m?.[1]; }; if (!answer) return '{"chat":true}'; return JSON.stringify({ do: [SCREEN.includes(answer) ? { act: id(SCREEN, "a") } : { file: id(FILES, "f") }] }); }), wrong = [];
  for (const [text, want, o] of T) { asked = ""; answer = o?.quick || ""; const got = await say(text, !!o); if (!same(got, want)) wrong.push(`${text}  wanted ${want}, got ${got}`); if (!!asked !== !!o) wrong.push(`${text}  ${asked ? "needed the quick model" : "never reached the quick model"}`); }
  assert.ok(T.length >= 80); assert.deepEqual(wrong, []);
});
test("a folder heard as it sounds", async () => { assert.equal(await world(make, async () => '{"chat":true}')("Open main from the appy folder."), "open api/main.py"); });
