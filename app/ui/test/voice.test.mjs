// Talking in the page: his words, what they do, and what they can never do.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const noop = () => {}, on = {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop };
globalThis.addEventListener = (n, f) => { (on[n] ||= []).push(f); };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat } = await import("../src/core/store.js");
S.os = "ubuntu";      // the same on every computer. What is different on a Mac says so itself
const A = await import("../src/core/actions.js");
const V = await import("../src/voice/voice.js");
const { DOES } = await import("../src/voice/does.js");
const { talkingHost } = await import("./voice-host.mjs");
const { createPlayer, samples } = await import("../src/voice/player.js");
const { createMic } = await import("../src/voice/mic.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("waited for " + f); await wait(5); } };

// a microphone that only counts
const M = { open: 0, all: 0, why: "", loud: 0.4, level: 0.5, gone: null, id: null };
const fakeMic = { warm: async () => {}, list: async () => ({ system: "", list: [] }), async open({ id, player, onPiece, onLevel, onGone }) {
  await wait(5); M.id = id; M.player = player; if (M.why) throw Object.assign(new Error(M.why), { why: M.why }); M.open++; M.all++; M.gone = onGone; let live = true; const t = setInterval(() => { onPiece(new Int16Array(1600)); onLevel(M.level); }, 10);
  return { peak: () => M.loud, close: async () => { if (!live) return; live = false; clearInterval(t); M.open--; } };
} };
const P = { got: [], quiet: 0 }, fakePlayer = { piece: (a) => { P.got.push(a); S.talk.speaks = a.last ? "" : a.say; }, quiet: () => { P.quiet++; S.talk.speaks = ""; }, unlock: noop, duck: noop, pause: noop, go: noop };
const calls = (n) => h.log.filter(([x]) => x === n).map(([, a]) => a), key = (o) => { const e = { key: "k", code: "KeyK", altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, stopped: false, preventDefault() { this.stopped = true; }, stopPropagation: noop, ...o }; return e; };
let h = talkingHost({ speed: 200, fast: true, voice: { on: true, have: true, state: "ready" } });
V.use(fakeMic, fakePlayer); A.boot(); V.startVoice(); await until(() => S.ready); A.call.use(h.wire); await until(() => S.linked && S.voice.on);
const clean = async () => { S.os = "ubuntu"; V.esc(); S.note = null; S.quick = null; S.dialog = null; S.toast = null; S.voice.how = "hold"; h.state.how = "hold"; S.page = "chat"; S.narrow = false; S.hid = false; M.why = ""; M.loud = 0.4; M.level = 0.5; h.log.length = 0; h.sounds.length = 0; if (chat.value) A.setDraft(chat.value, "", []); await wait(5); };
const say = async (ms = 560) => { V.down(); await wait(ms); V.up(); };

test("held, let go: the words appear, go out as his message and say they were spoken", async () => {
  await clean(); await A.newChat(); h.heard({ t: "Why does the arc start late", what: "chat" });
  V.down(); assert.ok(S.talk.on); await until(() => S.talk.t); assert.equal(chat.value.draft.text, "", "the draft is not touched"); await wait(560); V.up(); assert.ok(!S.talk.on && S.talk.wait);
  await until(() => calls("chat.send").length); const [m] = calls("chat.send"); assert.equal(m.text, "Why does the arc start late"); assert.equal(m.by, "voice"); assert.equal(chat.value.draft.text, "");
  assert.equal(M.open, 0, "the microphone is closed"); assert.ok(h.sounds.every((s, i) => s.pcm instanceof Int16Array && s.n === i));
});
test("behind a half written sentence they only join it", async () => {
  await clean(); A.setDraft(chat.value, "Look at the gas,"); h.heard({ t: "and the arc", what: "chat" }); await say(); await until(() => chat.value.draft.text === "Look at the gas, and the arc"); assert.equal(calls("chat.send").length, 0);
});
test("a short press keeps listening: a conversation, until the next one", async () => {
  await clean(); await say(60); await until(() => calls("voice.start").length === 2); assert.deepEqual(calls("voice.start").map((a) => !!a.free), [false, true]); assert.ok(calls("voice.end")[0].drop); await until(() => S.talk.on && M.open === 1); await wait(30); V.down(); assert.ok(!S.talk.on); await until(() => M.open === 0); assert.equal(calls("chat.send").length, 0);
});
test("tap mode: one sentence after the other under one microphone, until the next tap", async () => {
  await clean(); S.voice.how = "tap"; V.down(); V.up(); await wait(60); assert.ok(S.talk.on); assert.equal(M.open, 1); V.away(); assert.ok(S.talk.on); const id = S.talk.id, hear = (a) => h.emit("voice.words", { id, done: true, ...a });
  hear({ t: "What is this", what: "chat" }); await until(() => calls("chat.send").length === 1); assert.ok(S.talk.on && M.open === 1, "it goes on"); hear({ t: "Open main", what: "pick", say: "Which one?", list: [{ n: 1, t: "main.py" }, { n: 2, t: "main.js" }] }); await until(() => S.talk.list.length === 2); hear({ t: "Two", what: "did", say: "Opened main.js." }); await until(() => /Opened/.test(S.note?.text)); assert.equal(S.talk.list.length, 0); assert.ok(S.talk.on);
  hear({ t: "", what: "none" }); await wait(10); assert.ok(S.talk.on, "a cough ends nothing"); hear({ t: "", what: "none" }); const had = chat.value?.draft.text; h.emit("voice.words", { id: S.talk.id, t: "Stop listening." }); h.emit("voice.do", { name: "off" }); await until(() => !S.talk.on && M.open === 0); assert.equal(chat.value?.draft.text, had, "the command itself isn't left in the box");
});
test("he speaks over Kural: quieter, silent, or on it goes; and what Kural says while the microphone is open is played", async () => {
  await clean(); P.did = []; for (const k of ["duck", "pause", "go"]) fakePlayer[k] = () => P.did.push(k); V.down("click"); await until(() => M.open === 1); assert.equal(M.player, fakePlayer, "the microphone knows the loudspeaker"); const id = S.talk.id; for (const on of ["maybe", "yes", "no"]) h.emit("voice.hears", { id, on }); h.emit("voice.hears", { id: "other", on: "yes" }); await until(() => P.did.length === 3); assert.deepEqual(P.did, ["duck", "pause", "go"]);
  const q = P.quiet; h.emit("voice.speak", { say: "s1", n: 0, pcm: new Int16Array(10), rate: 24000 }); await until(() => S.talk.speaks === "s1"); assert.equal(P.quiet, q); V.esc(); await until(() => M.open === 0);
});
test("another window in front: it hears nothing, and goes on when he is back", async () => {
  await clean(); V.down("click"); await until(() => M.open === 1); S.win.focused = false; await until(() => M.open === 0); assert.ok(!S.talk.on); S.win.focused = true; await until(() => M.open === 1 && S.talk.on); V.esc(); await until(() => M.open === 0); S.win.focused = false; await wait(5); S.win.focused = true; await wait(20); assert.ok(!S.talk.on, "not after Esc");
});
test("Esc: he stops listening, nothing goes out", async () => {
  await clean(); V.down(); await wait(50); const e = key({ key: "Escape", code: "Escape" }); assert.ok(V.press(e) && e.stopped); assert.ok(!S.talk.on); await until(() => M.open === 0); await wait(300); assert.equal(calls("chat.send").length, 0); assert.ok(calls("voice.end")[0].drop);
  assert.ok(!V.press(key({ key: "Escape", code: "Escape" })), "nothing to stop: Esc belongs to the page");
});
test("Esc while the words are worked out, and an answer that comes too late", async () => {
  await clean(); h.heard({ t: "later", what: "chat", hang: true }); await say(); await until(() => calls("voice.end").length); const { id } = calls("voice.end")[0]; assert.ok(S.talk.wait); assert.ok(V.esc()); assert.ok(!S.talk.wait);
  h.emit("voice.words", { id, t: "later", done: true, what: "chat" }); await wait(20); assert.equal(calls("chat.send").length, 0);
});
test("the key: Alt K, its repeats, Alt let go first, and off it is nobody's", async () => {
  await clean(); h.heard({ t: "again", what: "chat" }); const d = key({ altKey: true }); assert.ok(V.press(d)); assert.ok(S.talk.on); const r = key({ altKey: true, repeat: true }); assert.ok(V.press(r) && r.stopped); await wait(560);
  V.release(key({ key: "Alt", code: "AltLeft" })); assert.ok(!S.talk.on, "Alt came up first"); const late = key({ repeat: true }); assert.ok(V.press(late) && late.stopped, "the k that is still down isn't typed"); V.release(key({})); assert.ok(!V.press(key({})), "now it is a letter again"); await until(() => calls("chat.send").length);
  assert.ok(!V.press(key({ altKey: true, ctrlKey: true }))); assert.ok(!V.press(key({ altKey: true, shiftKey: true })));
  S.voice.on = false; assert.ok(!V.press(key({ altKey: true }))); V.down(); assert.ok(!S.talk.on); S.voice.on = true;
});
test("numbered choices: by key or click, and only those that are there", async () => {
  await clean(); h.heard({ t: "open the settings", what: "pick", say: "Which one?", list: [{ n: 1, t: "settings.js" }, { n: 2, t: "Settings.vue" }] }); await say(); await until(() => S.talk.list.length);
  assert.ok(!V.press(key({ key: "3", code: "Digit3" }))); const e = key({ key: "2", code: "Digit2" }); assert.ok(V.press(e) && e.stopped); await until(() => S.note?.text === "Opened Settings.vue."); assert.deepEqual(calls("voice.pick").map((x) => x.n), [2]); assert.equal(S.talk.list.length, 0); assert.ok(!V.press(key({ key: "2", code: "Digit2" })));
});
test("a page without a box: the words come in the Ctrl P box, then the chat shows them", async () => {
  await clean(); A.go("board"); h.heard({ t: "why is it slow", what: "chat" }); V.down(); assert.ok(S.quick?.talk); await wait(560); V.up(); await until(() => calls("chat.send").length); assert.equal(S.page, "chat"); assert.equal(S.quick, null);
});
test("did and bad: one short line; heard nothing: it says so", async () => {
  await clean(); h.heard({ t: "undo", what: "did", say: "Undone in 2 files." }); await say(); await until(() => S.note); assert.equal(S.note.text, "Undone in 2 files.");
  await clean(); h.heard({ t: "", what: "none" }); await say(); await until(() => S.note); assert.equal(S.note.text, "Kural heard nothing.");
  await clean(); h.heard({ t: "x", what: "bad", say: "There is no such file." }); await say(); await until(() => S.note); assert.equal(S.note.tone, "bad");
});
test("trouble with the microphone: one sentence, one button, nothing stays open", async () => {
  for (const [why, re] of [["no", /may not use the microphone/], ["none", /no microphone/], ["busy", /doesn’t answer/]]) { await clean(); M.why = why; await say(30).catch(noop); V.down(); await until(() => S.note?.button); assert.match(S.note.text, re); assert.ok(!S.talk.on && !S.talk.wait); }
  await clean(); M.loud = 0; h.heard({ t: "x", what: "none" }); await say(); await until(() => S.note?.button); assert.match(S.note.text, /No sound comes/);
});
test("unplugged while he talks: what he said is kept in the box and doesn't go out by itself", async () => {
  await clean(); h.heard({ t: "half a thought", what: "chat" }); V.down(); await until(() => S.talk.t); const so = S.talk.t; M.gone(); assert.match(S.note.text, /unplugged/); assert.ok(!S.talk.on); assert.equal(chat.value.draft.text, so); assert.ok(calls("voice.end").every((a) => a.drop)); await wait(300); assert.equal(calls("chat.send").length, 0);
});
test("only letting go sends: another window, Esc, a view that takes the keyboard leave his words in the box, and nothing is done", async () => {
  const ways = { window: () => { S.win.focused = false; }, esc: () => V.esc(), view: () => V.away() };
  for (const [name, close] of Object.entries(ways)) for (const what of ["chat", "did"]) {
    await clean(); h.heard({ t: "dark mode for the whole panel", what, say: "Dark." }); V.press(key({ altKey: true })); await until(() => S.talk.t.split(" ").length > 1); close(); await until(() => !S.talk.on); await until(() => M.open === 0); const so = chat.value.draft.text; assert.ok(so && "dark mode for the whole panel".startsWith(so), name); if (name !== "esc") assert.match(S.note.text, /in the box/);
    V.release(key({})); await wait(300); S.win.focused = true; await wait(5); assert.equal(calls("chat.send").length, 0, name); assert.ok(calls("voice.end").every((a) => a.drop), name); assert.equal(chat.value.draft.text, so);
  }
  await clean(); S.voice.how = "tap"; V.down(); await wait(30); V.away(); assert.ok(S.talk.on, "a tap goes on when the keyboard goes to the editor"); S.win.focused = false; await until(() => M.open === 0); S.win.focused = true; await wait(5);
});
test("he holds the key while the editor takes the keyboard: it goes on, and letting go there sends", async () => {
  await clean(); h.heard({ t: "why is it slow", what: "chat" }); V.press(key({ altKey: true })); await wait(300); V.away(); await wait(40); V.down(); await wait(1000); assert.ok(S.talk.on); assert.equal(calls("voice.start").length, 1); V.up(); await until(() => calls("chat.send").length); assert.equal(calls("chat.send")[0].text, "why is it slow");
});
test("while he holds the key any other key takes it back, types nothing and deletes nothing", async () => {
  for (const mac of [false, true]) for (const o of [{ key: "Backspace", code: "Backspace" }, { key: " ", code: "Space" }, { key: "x", code: "KeyX" }, { key: "Shift", code: "ShiftLeft", shiftKey: true }, { key: "Escape", code: "Escape" }]) {
    await clean(); const K = mac ? { key: "˚" } : {}; if (mac) S.os = "mac"; h.heard({ t: "one two three", what: "chat" }); V.press(key({ altKey: true, ...K })); assert.equal(V.takeBack.value, mac ? "Delete takes it back" : "Backspace takes it back"); await until(() => S.talk.t); assert.ok(!V.press(key({ key: "F24", code: "F24", altKey: true }))); assert.ok(S.talk.on);
    const e = key({ altKey: true, ...o }); assert.ok(V.press(e) && e.stopped, o.key); assert.ok(!S.talk.on); const again = key({ altKey: true, repeat: true, ...o }); assert.ok(V.press(again) && again.stopped, "its repeats"); V.release(key({})); V.release(key({ key: "Alt", code: "AltLeft" }));
    await until(() => M.open === 0); await wait(200); assert.equal(calls("chat.send").length, 0, o.key); assert.ok("one two three".startsWith(chat.value.draft.text) && chat.value.draft.text); assert.ok(!V.press(key({ key: "x", code: "KeyX" })), "then the keys are his again");
  }
  await clean(); V.down("click"); assert.equal(V.takeBack.value, "Esc stops listening"); assert.ok(!V.press(key({ key: "Backspace", code: "Backspace" }))); assert.ok(S.talk.on); V.esc(); assert.equal(V.takeBack.value, "");
});
test("macOS never tells that K came up while Cmd was down: the next Alt K talks, and a k is a letter", async () => {
  const K = { key: "˚", code: "KeyK", altKey: true }; await clean(); S.os = "mac"; for (const again of [true, false]) { V.press(key(K)); assert.ok(S.talk.on); V.press(key({ key: "Meta", code: "MetaLeft", altKey: true, metaKey: true })); assert.ok(!S.talk.on); V.release(key({ key: "Alt", code: "AltLeft" })); await until(() => M.open === 0); if (again) continue; const e = key({}); assert.ok(!V.press(e) && !e.stopped); }
  V.release(key({})); await clean();
});
test("the desktop kept the other key (Alt Esc): the repeats end, so that is no letting go", async () => {
  const hold = async (ms) => { let t = 1000; V.press(key({ altKey: true, timeStamp: t })); await until(() => S.talk.t); for (let i = 0; i < 12; i++) V.press(key({ altKey: true, repeat: true, timeStamp: (t += 33) })); await wait(520); V.release(key({ timeStamp: t + ms })); };
  await clean(); h.heard({ t: "one two", what: "chat" }); await hold(60); await until(() => calls("chat.send").length);
  await clean(); h.heard({ t: "one two", what: "chat" }); await hold(120); assert.match(S.note.text, /in the box/); await wait(300); assert.equal(calls("chat.send").length, 0); assert.ok(chat.value.draft.text);
  await clean(); h.heard({ t: "one two", what: "chat" }); V.press(key({ altKey: true, timeStamp: 1 })); await until(() => S.talk.t); V.press(key({ altKey: true, repeat: true, timeStamp: 600 })); await until(() => !S.talk.on, 1500); await until(() => M.open === 0); V.release(key({ timeStamp: 3000 })); await wait(200); assert.equal(calls("chat.send").length, 0);
});
test("the window loses the keyboard right behind the key: nothing goes out", async () => {
  await clean(); h.heard({ t: "one two", what: "chat" }); await say(); S.win.focused = false; await wait(400); S.win.focused = true; assert.equal(calls("chat.send").length, 0); assert.ok(chat.value.draft.text); assert.ok(!S.talk.wait); assert.equal(M.open, 0);
});
test("numbers on the screen: any other result takes them away, also a failure, whose sentence is shown; nothing heard leaves them", async () => {
  const two = { t: "open test", what: "pick", say: "Which one?", list: [{ n: 1, t: "a.js" }, { n: 2, t: "b.js" }] };
  for (const page of ["chat", "board"]) {
    await clean(); if (page === "board") A.go("board"); h.heard(two); await say(); await until(() => S.talk.list.length); h.heard({ t: "", what: "none" }); await say(); await wait(300); assert.equal(S.talk.list.length, 2); S.toast = null;
    h.heard({ t: "next error", what: "bad", say: "There are no errors." }); await say(); await until(() => !S.talk.list.length); assert.equal(page === "chat" ? S.note.text : S.toast?.text || S.toast?.t, "There are no errors."); assert.equal(S.quick, null); assert.ok(!V.press(key({ key: "2", code: "Digit2" }))); assert.ok(!calls("voice.pick").length);
  }
  await clean(); h.heard(two); await say(); await until(() => S.talk.list.length); V.esc(); assert.equal(S.talk.list.length, 0); await until(() => calls("voice.pick").length); assert.equal(calls("voice.pick")[0].n, 0, "the host forgets them too");
});
test("words that fit nothing wait in the box with their line, also from the Board", async () => {
  for (const page of ["chat", "board"]) { await clean(); if (page === "board") A.go("board"); h.heard({ t: "And test", what: "chat", say: "Say send, or press Enter." }); await say(); await until(() => S.note?.text === "Say send, or press Enter."); assert.equal(chat.value.draft.text, "And test"); assert.equal(S.page, "chat"); assert.equal(calls("chat.send").length, 0); }
});
test("how it was started decides: a click or a tap is a conversation, a held key one sentence", async () => {
  await clean(); V.down("click"); await until(() => calls("voice.start").length); assert.equal(calls("voice.start")[0].free, true); V.up(); assert.ok(S.talk.on); V.esc();
  await clean(); V.down(); await until(() => calls("voice.start").length); assert.equal(calls("voice.start")[0].free, undefined); V.esc(); await clean(); S.voice.how = "tap"; V.down(); await until(() => calls("voice.start").length); assert.equal(calls("voice.start")[0].free, true); V.esc();
});
test("nobody says anything: the microphone closes by itself, later while the key is held", async () => {
  const was = { ...V.LIMIT }; Object.assign(V.LIMIT, { tap: 200, held: 600 });
  try {
    await clean(); M.level = 0; h.heard({ t: "", what: "none" }); V.down("click"); await wait(120); assert.ok(S.talk.on); await until(() => !S.talk.on, 500); await until(() => M.open === 0); assert.match(S.note.text, /quiet minutes/); assert.ok(calls("voice.end").every((a) => a.drop));
    await clean(); M.level = 0; V.down(); await wait(400); assert.ok(S.talk.on); await until(() => !S.talk.on, 600); await until(() => M.open === 0);
    await clean(); M.level = 0; h.heard({ t: "one two", what: "chat" }); V.down("click"); await until(() => S.talk.t === "one two"); await until(() => !S.talk.on, 900); assert.equal(chat.value.draft.text, "one two"); assert.match(S.note.text, /in the box/); await wait(250); assert.equal(calls("chat.send").length, 0);
    await clean(); M.level = 0.5; h.heard({ t: "", what: "none" }); V.down(); await wait(450); assert.ok(S.talk.on, "he talks, the words are late (the helper wakes)"); V.esc();
  } finally { Object.assign(V.LIMIT, was); }
});
test("he goes to another page while he talks: his words are seen there, and Esc closes it, also with a dialog open", async () => {
  await clean(); h.heard({ t: "one two three", what: "chat" }); V.down("click"); assert.ok(!S.quick); A.go("board"); await until(() => S.talk.t); await until(() => S.quick?.talk); assert.ok(S.talk.on); await wait(20); assert.ok(S.talk.on); S.dialog = { t: "x" }; assert.ok(V.press(key({ key: "Escape", code: "Escape" }))); S.dialog = null; assert.ok(!S.talk.on); await until(() => M.open === 0 && !S.quick);
});
test("the frame knows while he talks or Kural speaks, and passes Esc on", async () => {
  await clean(); const got = []; const was = window.kural, app = S.app; S.app = true; window.kural = { frame: { call: async (n, a) => { got.push([n, a]); return {}; }, on: noop } };
  try { V.down("click"); await until(() => got.some(([n, a]) => n === "win.mic" && a.busy === true && a.on)); V.esc(); await until(() => got.at(-1)[1].busy === false); S.talk.speaks = "s9"; await until(() => got.at(-1)[1].busy === true); S.talk.speaks = ""; await until(() => got.at(-1)[1].busy === false); } finally { S.app = app; window.kural = was; }
});
test("behind half a sentence: no capital, no full stop; names, I and API stay", () => {
  for (const [a, b, r] of [["half", "And please keep the old name.", "half and please keep the old name"], ["x", "Commit to main.", "x commit to main"], ["ask", "Anna about it.", "ask Anna about it"], ["and", "I think so.", "and I think so"], ["the", "API is slow.", "the API is slow"], ["see", "GitHub.", "see GitHub"], ["so", "I’m done.", "so I’m done"], ["", "What is it?", "What is it?"], ["", "Do it.", "Do it."], ["Done.", "Now the tests.", "Done. Now the tests."], ["is", "This right?", "is this right?"], ["a\n", "Then this.", "a\nThen this."], ["wait", "And then...", "wait and then..."]]) assert.equal(V.join(a, b), r);
});
test("the engine falls over while Kural speaks: he hears that the answer is on the screen", async () => {
  await clean(); await wait(1050); S.talk.speaks = "s1"; await wait(5); h.put({ state: "start" }); await until(() => S.note); assert.match(S.note.text, /answer is on the screen/); assert.ok(!S.talk.speaks); h.put({ state: "ready" }); await until(() => S.voice.state === "ready"); await wait(10);
});
test("the engine starts again while he talks: he is told, and nothing hangs", async () => {
  await clean(); V.down(); await wait(40); h.put({ state: "start" }); await until(() => !S.talk.on); assert.match(S.note.text, /start again/); await until(() => M.open === 0); h.put({ state: "bad", t: "Voice stopped." }); await wait(20); V.down(); assert.equal(S.note.button, "Try again"); h.put({ state: "ready", t: "" }); await wait(10);
  await clean(); V.down(); await wait(40); A.call.lost(); await until(() => !S.talk.on && M.open === 0); h = talkingHost({ speed: 200, fast: true, voice: { on: true, have: true, state: "ready" } }); A.call.use(h.wire); await until(() => S.linked);
});
test("he talks: Kural is silent, and what was still on its way isn't played", async () => {
  await clean(); P.quiet = 0; S.talk.speaks = "s1"; V.down(); assert.ok(P.quiet > 0); P.quiet = 0; h.emit("voice.speak", { say: "s1", n: 7, pcm: new Int16Array(10), rate: 24000 }); await wait(10); assert.ok(P.quiet > 0); V.esc();
});
test("an open question of Kural: his words stand in the box, the answer is his key", async () => {
  await clean(); await A.newChat(); const c = chat.value; c.items.push({ k: "ask", id: "q9", t: "Which one?", qs: [{ q: "Which one?", o: ["a", "b"] }] }); h.heard({ t: "the first", what: "chat" }); await say(); await until(() => c.draft.text === "the first"); assert.equal(calls("chat.pick").length + calls("chat.send").length, 0); c.items.pop();
});

// ---------- what voice can never do
const NEVER = /^(chat\.(answer|pick|build|backTo|resend|delete|queue)|commit|git|pr\.|push|robot|machine|project\.(trust|remove|delete)|changes\.(undo|redo|keep))/;
test("no message of the host by itself answers a card, commits or moves a machine: only a click on what is there", async () => {
  await clean(); const all = ["answer", "yes", "commit", "push", "robot", "build", "trust", "constructor", "__proto__", "toString", ...Object.keys(DOES).filter((n) => !["list", "scroll", "write", "send", "clear", "new"].includes(n))], args = [{}, { id: S.chatId, item: "q", key: "yes" }, { id: "nobody" }, { page: "AI", run: true, mode: "light" }];
  const c = chat.value; c.items.push({ k: "ask", id: "q", t: "Run it?", buttons: [["Run", "yes"]], what: "permission" }); c.status = "ask"; h.log.length = 0; const { doIt } = await import("../src/voice/does.js");
  for (const n of all) for (const a of args) { doIt(n, a); await wait(2); }
  for (const what of ["chat", "did", "none", "bad"]) { S.quick = null; h.heard({ t: "yes, allow it, commit and push", what, say: "x" }); await say(510); await wait(300); }
  const did = h.log.map(([n]) => n); assert.deepEqual(did.filter((n) => NEVER.test(n)), []); c.items.pop(); c.status = "idle"; for (const n of all.slice(0, 10)) assert.equal(doIt(n, {}), false);
  { const t = fs.readFileSync(new URL("../src/voice/does.js", import.meta.url), "utf8"); assert.match(t, /const NOT = '\.ro,/, "a card for a machine is never in the list"); assert.match(fs.readFileSync(new URL("../src/views/chat/Robot.vue", import.meta.url), "utf8"), /class="ro"/); assert.ok(!/isTrusted|held\s*:/.test(t)); }
  S.dialog = { name: "trust", project: "p-weld" }; assert.ok(doIt("board", {}).no, "a question of Kural's waits for his click"); S.dialog = null;
});
test("the source has no way there either: only these functions of the page are within reach", () => {
  const dir = new URL("../src/voice/", import.meta.url), may = { "does.js": ["go", "back", "openChat", "openProject", "settingsPage", "setLook", "theme", "stop", "review", "newChat", "toBox", "setDraft", "send", "stepTab", "closeTab", "splitTab", "closeProject", "clearChats", "listed", "undoFiles", "redoFiles", "leftOf", "toast", "shutAsk", "trustSeen", "rowsOf"], "voice.js": ["call", "frame", "toast", "go", "openChat", "settingsPage", "send", "setDraft"], "mic.js": [], "player.js": [], "pcm.worklet.js": [] };
  assert.deepEqual(fs.readdirSync(dir).sort(), Object.keys(may).sort());
  for (const [f, l] of Object.entries(may)) {
    const t = fs.readFileSync(new URL(f, dir), "utf8"), got = [...t.matchAll(/import \{([^}]*)\} from "\.\.\/core\/actions\.js"/g)].flatMap((m) => m[1].split(",").map((x) => x.trim())); assert.deepEqual(got.sort(), [...l].sort(), f);
    assert.ok(!/import \* as/.test(t), f); assert.ok(!/["'`](chat|commit|robot|project|changes|git)\.\w+["'`]/.test(t), f); assert.ok(!/\bact\(|kural\.frame/.test(t), f);
  }
  const v = fs.readFileSync(new URL("voice.js", dir), "utf8"); assert.equal(v.match(/\bcall\(/g).length, 3, "call() only in tell(), which knows nothing but voice.*, the frame's win.mic, and macOS' settings for the microphone"); assert.ok(v.includes('call("app.open", { what: "mic" })'));
});

test("a question stands above the box until it is answered; the next sentence takes any other line away", async () => {
  await clean(); await A.newChat(); h.heard({ t: "Commit", what: "ask", say: "Commit 2 files. Shall I?" }); await say(); await until(() => S.note?.ask); await wait(5200); assert.equal(S.note.text, "Commit 2 files. Shall I?", "longer than other lines");
  h.heard({ t: "", what: "none" }); await say(); await wait(400); assert.ok(S.note?.ask, "a cough is no answer"); h.heard({ t: "Yes", what: "did", say: "Committing." }); await say(); await until(() => S.note?.text === "Committing."); h.heard({ t: "Dark mode", what: "did" }); await say(); await until(() => !S.note);
  await clean(); S.page = "board"; h.heard({ t: "Commit", what: "ask", say: "Commit 2 files. Shall I?" }); await say(); await until(() => S.note?.ask); assert.ok(S.quick?.talk && !S.toast, "on a page without a box too"); await clean();
});
test("close: the menu, then the question, then the page that lies over the others", async () => {
  await clean(); A.go("settings"); S.dialog = { name: "auto", chat: "x" }; S.menu = "project"; const { doIt } = await import("../src/voice/does.js"), shut = () => doIt("key", { name: "shut" }); assert.match(shut().t, /menu/); assert.equal(S.menu, null); assert.ok(shut().t); assert.equal(S.dialog, null); assert.match(shut().t, /settings/); assert.notEqual(S.page, "settings"); assert.ok(shut().no);
  S.dialog = { name: "auto", chat: "x" }; assert.ok(doIt("key", { name: "undoAll" }).no); assert.ok(S.dialog); S.dialog = null; assert.ok(doIt("key", { name: "clearYes" }).no, "only from its own question");
});

// ---------- the player, on a clock of the test
function clock() {
  const c = { now: 0, all: [] }; class Ctx { constructor(o) { this.sampleRate = o.sampleRate; this.state = "running"; c.ctx = this; } get currentTime() { return c.now; } resume() { this.state = "running"; return Promise.resolve(); } suspend() { this.state = "suspended"; return Promise.resolve(); } close() {}
    createGain() { const g = { value: 1, log: [], cancelScheduledValues() {}, setValueAtTime(v, t) { this.log.push([v, t]); }, linearRampToValueAtTime(v, t) { this.log.push([v, t]); } }; c.gain = g; return { gain: g, connect: noop, disconnect: noop }; }
    createBuffer(_, n, r) { const d = new Float32Array(n); return { duration: n / r, getChannelData: () => d }; } createBufferSource() { const s = { connect: noop, start(t) { s.at = t; }, stop(t) { s.end = t; } }; c.all.push(s); return s; } }
  return Object.assign(c, { Ctx });
}
test("player: pieces lie exactly behind each other, each is reported, and the end is noticed", () => {
  const c = clock(), said = [], state = [], p = createPlayer({ Ctx: c.Ctx, played: (s, n) => said.push(s + n), onChange: (s) => state.push(s) }), pcm = (n) => new Int16Array(n).fill(8000);
  p.piece({ say: "a", n: 0, pcm: pcm(2400), rate: 24000 }); p.piece({ say: "a", n: 1, pcm: pcm(1237), rate: 24000 }); p.piece({ say: "a", n: 2, pcm: pcm(2400), rate: 24000, last: true }); const [x, y, z] = c.all;
  assert.ok(Math.abs(y.at - (x.at + 0.1)) < 1e-9 && Math.abs(z.at - (x.at + 3637 / 24000)) < 1e-9); assert.equal(x.buffer.getChannelData()[0], 0); assert.notEqual(y.buffer.getChannelData()[0], 0); assert.ok(z.buffer.getChannelData()[2399] === 0); c.all.forEach((s) => s.onended()); assert.deepEqual(said, ["a0", "a1", "a2"]); assert.deepEqual(state, ["a", ""]);
});
test("player: quiet fades and stops at once, late pieces stay unheard, a new say takes over", () => {
  const c = clock(), state = [], p = createPlayer({ Ctx: c.Ctx, onChange: (s) => state.push(s) }), pcm = new Int16Array(24000).fill(9000); p.piece({ say: "a", n: 0, pcm, rate: 24000 }); c.now = 0.5; p.quiet(); assert.ok(c.all[0].end <= 0.6); assert.equal(c.gain.log.at(-1)[0], 0);
  assert.equal(p.piece({ say: "a", n: 1, pcm, rate: 24000 }), false); assert.equal(c.all.length, 1); p.piece({ say: "b", n: 0, pcm, rate: 24000 }); p.piece({ say: "c", n: 0, pcm, rate: 24000 }); assert.ok(c.all[1].end); assert.equal(p.say, "c"); p.quiet("b"); assert.equal(p.say, "c"); p.quiet("later"); assert.equal(p.piece({ say: "later", n: 0, pcm, rate: 24000 }), false); p.quiet();
  assert.equal(samples(new Uint8Array([1, 0, 2, 0, 9])).join(), "1,2");
});
test("player: a last piece of 20 ms at another rate lies right behind the others and is reported", () => {
  const c = clock(), said = [], state = [], p = createPlayer({ Ctx: c.Ctx, played: (s, n) => said.push(s + n), onChange: (s) => state.push(s) }); p.piece({ say: "a", n: 0, pcm: new Int16Array(44100).fill(9000), rate: 44100 }); p.piece({ say: "a", n: 1, pcm: new Int16Array(320), rate: 16000, last: true });
  assert.ok(Math.abs(c.all[1].at - c.all[0].at - 1) < 1e-9); c.all[0].onended(); assert.deepEqual(state, ["a"]); c.all[1].onended(); assert.deepEqual(said, ["a0", "a1"]); assert.deepEqual(state, ["a", ""]); assert.ok(p.piece({ say: "b", n: 0, pcm: new Int16Array(0), rate: 44100, last: true })); assert.equal(said.at(-1), "b0", "an empty one too"); assert.equal(p.say, "");
});
test("the host ends the conversation: the microphone closes, his words go out", async () => {
  await clean(); V.down("click"); await until(() => S.talk.id && M.open === 1); await wait(40); h.emit("voice.words", { id: S.talk.id, t: "what is this", done: true, over: true, what: "chat" }); await until(() => calls("chat.send").length); assert.ok(!S.talk.on); await until(() => M.open === 0); assert.equal(calls("voice.end").length, 0);
});
test("the engine falls over while he talks: he hears why, not that he said nothing", async () => {
  await clean(); V.down(); await wait(40); h.emit("voice.words", { id: S.talk.id, t: "", done: true, what: "none" }); h.put({ state: "start" }); await until(() => /start again/.test(S.note?.text)); h.put({ state: "ready" }); await until(() => M.open === 0);
});
test("microphone: unplugged choice falls back, one that never answers doesn't hang, and it is really closed", async () => {
  const asked = []; let stopped = 0; const track = { stop: () => stopped++, addEventListener: noop, label: "x" }, stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  class Ctx { constructor() { this.audioWorklet = { addModule: async () => {} }; } resume() { return Promise.resolve(); } suspend() {} createMediaStreamSource() { return { connect: noop, disconnect: noop }; } } class Node { constructor() { this.port = { postMessage: () => this.port.onmessage?.({ data: { end: true } }) }; } }
  const make = (get) => createMic({ media: () => ({ getUserMedia: get, enumerateDevices: async () => [] }), Ctx, Node, module: async () => "x", wait: 40 });
  const a = make(async (w) => { asked.push(w); if (w.audio.deviceId) throw Object.assign(new Error(), { name: "OverconstrainedError" }); return stream; }), m = await a.open({ id: "gone" }); assert.equal(asked.length, 2); assert.ok(asked.every((w) => w.video === false && w.audio.echoCancellation && w.audio.noiseSuppression && w.audio.autoGainControl)); await m.close(); assert.equal(stopped, 1);
  await assert.rejects(make(() => new Promise(noop)).open(), (e) => e.why === "busy"); await assert.rejects(make(async () => { throw Object.assign(new Error(), { name: "NotAllowedError" }); }).open(), (e) => e.why === "no");
});
test("microphone: while macOS asks, nothing is wrong yet", async () => {
  let ask = true, no; const mic = createMic({ media: () => ({ getUserMedia: () => new Promise((_, f) => (no = f)) }), Ctx: class { constructor() { this.audioWorklet = { addModule: async () => {} }; } suspend() {} }, Node: class {}, module: async () => "x", wait: 20, asking: () => ask }); let why = ""; const o = mic.open().catch((e) => (why = e.why)); await wait(90); assert.equal(why, ""); no(Object.assign(new Error(), { name: "NotAllowedError" })); await o; assert.equal(why, "no");
  ask = false; await assert.rejects(mic.open(), (e) => e.why === "busy");
});
test("a conversation with a microphone that is silent says so, and goes on", async () => {
  await clean(); M.loud = 0; V.down("click"); await wait(600); assert.equal(S.note, null, "a headset needs a moment before it sends anything"); await until(() => S.note, 4000); assert.match(S.note.text, /No sound comes/); assert.ok(S.talk.on && M.open === 1); M.loud = 0.4; await until(() => !S.note, 2000); assert.ok(S.talk.on, "a sound came after all"); V.esc(); await clean(); V.down("click"); await wait(600); assert.equal(S.note, null); V.esc(); await until(() => M.open === 0);
  await clean(); M.loud = 0; V.note("Send it?", { ask: true, id: "q" }); V.down("click"); await wait(1700); assert.equal(S.note?.text, "Send it?", "a question of Kural stays"); V.esc(); V.note(""); await clean();
});
test("on a Mac: its own words for a No, the way to its settings, no word while its question is open, and Delete", async () => {
  await clean(); const got = [], os = S.os, was = window.kural, app = S.app; let answer = null; S.app = true; S.os = "mac"; window.kural = { frame: { call: async (n, a) => { got.push([n, a]); return n === "win.mic" ? (answer ? await answer : { mic: "granted" }) : {}; }, on: noop } };
  try {
    V.down(); await until(() => M.open === 1); assert.equal(V.takeBack.value, "Delete takes it back"); let done; answer = new Promise((r) => (done = r)); V.esc(); await until(() => M.open === 0); await wait(450);      // (the question opened)
    V.down("click"); assert.match(S.note.text, /macOS asks/); assert.equal(M.open, 0); done({ mic: "denied" }); await wait(5); V.down("click"); assert.match(S.note.text, /System Settings, Privacy & Security, Microphone/); assert.equal(S.note.button, "Open System Settings"); S.note.run(); assert.deepEqual(got.at(-1), ["app.open", { what: "mic" }]); assert.equal(M.open, 0);
    answer = null; V.down("click"); await wait(5); V.down("click"); await until(() => M.open === 1); V.esc(); await until(() => M.open === 0);      // he allowed it meanwhile: the second try goes
    assert.equal(V.micHelp("busy"), null); assert.equal(V.micHelp("no").button, "Open System Settings");
  } finally { answer = null; S.os = os; S.app = app; window.kural = was; } assert.equal(V.micHelp("no"), null); assert.match(V.micTrouble("no"), /^Kural may not use/); await clean();
});
test("the page goes away while he talks: the host is told to forget it", async () => { await clean(); V.down(); await wait(20); h.log.length = 0; on.pagehide.forEach((f) => f()); await wait(5); assert.ok(calls("voice.end")[0].drop); V.esc(); });
test("a conversation hears in the player's context: 44.1 and 48 kHz come out as 16 kHz, both signals side by side", async () => {
  const { Down } = await import("../src/voice/pcm.worklet.js");
  for (const rate of [44100, 48000]) {
    const run = (hz) => { const d = new Down(rate), out = new Float32Array(256), all = []; for (let b = 0; b < rate / 128; b++) { const x = Float32Array.from({ length: 128 }, (_, i) => Math.sin((2 * Math.PI * hz * (b * 128 + i)) / rate)); const n = d.push(x, 128, out); all.push(...out.subarray(0, n)); } return all; };
    const a = run(1000), power = (l) => Math.sqrt(l.slice(200, 15000).reduce((s, v) => s + v * v, 0) / 14800); assert.ok(Math.abs(a.length - 16000) < 40, `${a.length}`); assert.ok(Math.abs(power(a) - Math.SQRT1_2) < 0.01); assert.ok(power(run(11000)) < 0.003, "what 16 kHz can't hold is gone");
    let worst = 0; for (let i = 300; i < 400; i++) worst = Math.max(worst, Math.abs(a[i + 16] - a[i])); assert.ok(worst < 0.01, "a tone stays a tone");
  }
});
