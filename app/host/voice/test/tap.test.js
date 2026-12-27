// How he started decides what ends his sentence, not the setting.
const test = require("node:test"), assert = require("node:assert/strict"), { Fake, talk, until } = require("./stub");
test("signs nobody says never reach the page, in no word", async (t) => {
  const { clean } = require("../ear"); for (const [a, b] of [["Answer in ████████", "Answer in"], ["█████", ""], ["♪ Open main. ♪", "Open main."], ["It\uFFFDs 5 °C, 3 × 4 = 12 & 50 % (“über”) – “no”?", "It s 5 °C, 3 × 4 = 12 & 50 % (“über”) – “no”?"], ["Use a_b + c#1, €5; it’s fine…", "Use a_b + c#1, €5; it’s fine…"]]) assert.equal(clean(a), b);
  const x = await talk(t); await x.call("voice.start", { id: "c", chat: x.k.id }); await until(() => Fake.last.sent.some((s) => s[0] === "begin"), "begin"); const h = Fake.last; h.emit("transcript_partial", { utt: 1, text: "████" }); h.emit("transcript_partial", { utt: 1, text: "Answer in ████" }); h.words = "Answer in ██ two."; await x.call("voice.end", { id: "c" });
  const l = await until(() => { const w = x.events.filter((e) => e[0] === "voice.words" && e[1].id === "c").map((e) => e[1].t); return w.at(-1) === "Answer in two." && w; }, "words"); assert.deepEqual([...new Set(l)], ["Answer in", "Answer in two."]);
});
test("tap in voice.start wins over the setting; without it the setting counts", async (t) => {
  const x = await talk(t); let n = 0; const hold = async (o) => { const id = `t-${++n}`; await x.call("voice.start", { id, chat: x.k.id, ...o }); const b = (await until(() => Fake.last.sent.filter((s) => s[0] === "begin")[n - 1], "begin"))[1].hold; await x.call("voice.end", { id, drop: true }); return b; };
  assert.equal(await hold({}), true); assert.equal(await hold({ tap: true }), false); await x.call("voice.set", { set: { how: "tap" } }); assert.equal(await hold({}), false); assert.equal(await hold({ tap: false }), true);
});
