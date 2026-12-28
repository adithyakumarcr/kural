// What Kural says aloud and when, with the real chat engine behind it (the fake Claude) and a helper that a test speaks for.
const test = require("node:test"), assert = require("node:assert/strict"), { talk, until, wait, Fake } = require("./stub"), makeMouth = require("../mouth");
const read = (x) => x.hear("Read the answer."), LONG = "say The first sentence is here. The second sentence follows. The third one comes last.";

test("what is written in a chat is not spoken by itself, also what was given away by voice; asked to, Kural reads it", async (t) => {
  const x = await talk(t); await x.k.send("say The door opens after 2.5 s. I changed `a.py`."); await x.k.idle(); await wait(50); assert.deepEqual(x.spoken(), []);
  await read(x); await until(() => x.spoken().length >= 2, "the voice"); assert.deepEqual(x.spoken(), ["The door opens after two point five seconds.", "I changed a dot pie."]); const s = x.speak(); assert.equal(new Set(s.map((e) => e.say)).size, 1); await until(() => x.speak().at(-1).last, "the end"); assert.equal(x.speak()[0].t, "The door opens after 2.5 s."); assert.equal(x.speak()[0].chat, x.k.id);
});
test("stop: quiet at once; again: from its beginning", async (t) => {
  Fake.samples = 3000; t.after(() => { Fake.samples = 60; }); const x = await talk(t); await x.k.send(LONG); await x.k.idle(); await read(x); await until(() => x.speak().length, "a sound"); const f = await x.free(), n0 = x.spoken().length; const r = await f.say("Stop."); assert.equal(r.what, "did"); const n = x.spoken().length; await wait(100); assert.equal(x.spoken().length, n); assert.ok(n0 <= n);
  await f.say("Again."); await until(() => x.spoken().length > n, "it again"); assert.equal(x.spoken()[n], "The first sentence is here.");
});
test("another voice or speed counts from the next sentence, without a new helper", async (t) => {
  Fake.samples = 4500; t.after(() => { Fake.samples = 60; }); const x = await talk(t), all = Fake.all.length; await x.k.send("say One is here. Two is here. Three is here."); await x.k.idle(); await read(x); await until(() => x.speak().length, "a sound"); await x.call("voice.set", { set: { name: "M4", speed: 1.4 } }); await until(() => x.spoken().length >= 3, "the third", 15000);
  const l = x.helper().sent.filter((s) => s[0] === "speak").map((s) => s[1]); assert.equal(l[0].voice, "F1"); assert.equal(l.at(-1).voice, "M4"); assert.equal(l.at(-1).speed, 1.4); assert.equal(Fake.all.length, all);
});
test("a sample is one sentence in that voice, also while his own stays", async (t) => { const x = await talk(t); await x.call("voice.sample", { name: "M2", speed: 1.2 }); await until(() => x.speak().length, "it"); const s = x.helper().sent.find((k) => k[0] === "speak")[1]; assert.equal(s.voice, "M2"); assert.equal(s.speed, 1.2); assert.equal(x.ctx.S.voice.name, "F1"); await assert.rejects(x.call("voice.sample", { name: "../x" })); });
test("the helper ends by itself: it starts again; the third time he is told", async (t) => {
  const x = await talk(t); for (let i = 0; i < 2; i++) { const h = x.helper(); h.kill(); await until(() => Fake.last !== h && x.ctx.S.voice.state === "ready", "a new one"); } x.helper().kill(); await until(() => x.ctx.S.voice.state === "bad", "bad"); assert.match(x.ctx.S.voice.t, /again/); await x.call("voice.set", { set: { on: true } }); await until(() => x.ctx.S.voice.state === "ready", "once more");
});
test("the helper ends while Kural speaks: the answer goes on, the page is told nothing; the third time it is over", async (t) => {
  const x = await talk(t); Fake.samples = 5000; t.after(() => { Fake.samples = 60; }); const states = [], set = x.ctx.set; x.ctx.set = (k, v) => { if (k === "voice") states.push(v.state); return set(k, v); };
  await x.k.send(LONG); await x.k.idle(); await x.call("voice.sample", {}); await until(() => x.speak().length, "a sample"); await x.call("voice.hush", {}); await x.hear("Read the answer."); await until(() => x.speak().length > 1, "sound"); const n = x.speak().length, h = x.helper(); h.kill();
  await until(() => Fake.last !== h && Fake.last.sent.some((s) => s[0] === "speak"), "the next sentence", 9000); await until(() => x.speak().length > n, "its sound"); assert.equal(new Set(x.speak().slice(1).map((s) => s.say)).size, 1, "the same answer"); assert.ok(!states.includes("start")); assert.equal(x.ctx.S.voice.state, "ready");
  for (let i = 0; i < 2; i++) { const a = x.helper(); a.kill(); if (!i) { await x.call("voice.sample", { name: "F1" }); await until(() => Fake.last !== a, "a new one"); } } await until(() => x.ctx.S.voice.state === "bad", "bad"); assert.match(x.ctx.S.voice.t, /again/);
});
test("a sentence that ends the helper twice is left out", (t) => { const { m, made, sound } = mouth(); t.after(() => m.stop()); m.say({ pieces: [p("a"), p("b")], done: true }); m.back(); assert.deepEqual(made.map((x) => x.text), ["a", "a"]); m.back(); assert.deepEqual(made.map((x) => x.text), ["a", "a", "b"]); sound(); });
test("Whisper is told what he can say", async (t) => { const x = await talk(t); await x.free(); assert.match(Fake.last.sent.find((s) => s[0] === "begin")[1].hotwords, /Open test, Next error, Stop/); });
test("settings stay after a new start; wrong values change nothing", async (t) => {
  const x = await talk(t); await x.call("voice.set", { set: { name: "M1", speed: 1.3, mic: "m" } }); await x.call("voice.set", { set: { name: "zz", speed: 99, mic: 3, how: "tap", aloud: false, state: "bad", have: false } }); const v = x.ctx.S.voice; assert.deepEqual([v.name, v.speed, v.mic, v.state, v.have, "how" in v, "aloud" in v], ["M1", 1.3, "m", "ready", true, false, false]);
  await x.h.close(); const { createHost } = require("../../host"), h = await createHost({ data: x.w.data, areas: ["voice"] }); const w = h.ctx.S.voice; assert.deepEqual([w.on, w.name, w.speed, w.mic, w.state, w.names.length], [true, "M1", 1.3, "m", "ready", 10]); await h.close();
});
test("off: the microphone is refused, the helper ends", async (t) => { const x = await talk(t), h = x.helper(); await x.call("voice.set", { set: { on: false } }); assert.ok(h.gone); assert.throws(() => x.h.handlers["voice.start"]({ id: "a" }), /off/); });

// ---------- the mouth alone, with a clock of its own
function mouth() { let now = 0; const out = [], made = [], m = makeMouth({ emit: (n, a) => out.push([n, a]), now: () => now, look: () => ({ name: "F1", speed: 1 }), speech: { make: (a) => made.push(a), cancel() {} } }); return { m, out, made, go: (s) => { now += s; m.pump(); }, sound: (sec = 1) => m.got({ ...made.at(-1), pcm: new Int16Array(sec * 1000), sampleRate: 1000 }) }; }
const p = (t) => ({ text: t, spoken: t, pause: 0.3 });
test("one say for the whole answer, also over a pause of Claude; after ten silent seconds it ends, before the page lets go", (t) => {
  const { m, out, made, go, sound } = mouth(); t.after(() => m.stop()); const s = m.say(); s.add([p("One.")]); sound(); go(6); s.add([p("Two.")]); sound(); const ids = () => out.filter((o) => o[0] === "voice.speak").map((o) => o[1]); assert.equal(new Set(ids().map((o) => o.say)).size, 1); assert.ok(!ids().some((o) => o.last));
  go(12); assert.ok(ids().at(-1).last); go(1); s.add([p("Three.")]); go(0); assert.equal(made.at(-1).text, "Three."); sound(); s.done(); go(0.1); assert.equal(new Set(ids().map((o) => o.say)).size, 2); assert.ok(ids().at(-1).last);
});
test("it makes only a little ahead", (t) => { const { m, made, sound, go } = mouth(); t.after(() => m.stop()); m.say({ pieces: ["a", "b", "c", "d"].map(p), done: true }); sound(5); assert.equal(made.length, 1); go(1); assert.equal(made.length, 1); go(1); assert.equal(made.length, 2); });
test("the next answer waits until the sentence is over; what was not made of the old one is left out", (t) => { const { m, made, sound, go, out } = mouth(); t.after(() => m.stop()); m.say({ pieces: [p("a"), p("b"), p("c")], done: true }); m.say({ pieces: [p("new")], done: true }); sound(2); assert.equal(made.length, 1); go(1); assert.equal(made.length, 1, "it still sounds"); go(2); assert.equal(made.at(-1).text, "new"); assert.ok(!out.some((o) => o[0] === "voice.quiet")); });
test("nothing sounds while his microphone is open", (t) => { const { m, made, sound } = mouth(); t.after(() => m.stop()); m.mic(true); m.say({ pieces: [p("a")], done: true }); assert.equal(made.length, 0); m.mic(false); assert.equal(made.length, 1); sound(); });
test("the words under the sound are the written ones, without the signs of Markdown", () => { const { plainText } = makeMouth; assert.equal(plainText("**Done:** `GAS_TIME` in _this_ [file](a.py), C# too."), "Done: GAS_TIME in this file, C# too."); });
test("nobody talks: the helper ends, voice stays ready, and the next word starts it again", async (t) => {
  const os = require("os"), fs = require("fs"), path = require("path"), data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-v-")), { createHost } = require("../../host"), n = Fake.all.length, h = await createHost({ data, areas: ["voice"], options: { voice: { idle: 150, env: { KURAL_VOICE_PYTHON: "/none", KURAL_VOICE_MODELS: "/none" } } } }); t.after(async () => { await h.close(); fs.rmSync(data, { recursive: true, force: true }); });
  await h.handlers["voice.set"]({ set: { on: true } }); await until(() => h.ctx.S.voice.state === "ready", "ready"); const first = Fake.last; await until(() => first.gone, "its end", 3000); assert.equal(h.ctx.S.voice.state, "ready"); assert.equal(Fake.all.length, n + 1); await h.handlers["voice.start"]({ id: "x" }); await until(() => Fake.all.length === n + 2 && Fake.last.sent.some((s) => s[0] === "begin"), "a new one"); await h.handlers["voice.end"]({ id: "x" });
});
