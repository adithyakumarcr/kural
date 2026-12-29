// Voice mode in the page: one button, one conversation, what words do and what they can never do.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const noop = () => {}, on = {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop };
globalThis.addEventListener = (n, f) => { (on[n] ||= []).push(f); };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat, near } = await import("../src/core/store.js");
S.os = "ubuntu";      // the same on every computer. What is different on a Mac says so itself
const A = await import("../src/core/actions.js");
const V = await import("../src/voice/voice.js");
const { DOES, doIt } = await import("../src/voice/does.js");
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
const clean = async () => { if (!S.chatId) await A.newChat(); S.os = "ubuntu"; S.menu = S.dialog = S.quick = null; V.end(); S.talk.begins = false; S.note = null; S.toast = null; S.win.focused = true; Object.assign(h.state, { on: true, have: true, state: "ready", t: "" }); h.put({}); S.page = "chat"; S.narrow = false; S.hid = false; M.why = ""; M.loud = 0.4; M.level = 0.5; await wait(8); h.log.length = 0; h.sounds.length = 0; if (chat.value) A.setDraft(chat.value, "", []); };
/** A conversation is open: hear(a) = what the host made of a sentence. */
const talks = async () => { if (!S.talk.on) { V.toggle(); await until(() => M.open === 1); } const id = S.talk.id; return async (a) => { h.emit("voice.words", { id, t: "", done: true, ...a }); await wait(5); }; };

test("one click begins, everything is said without a key, one click ends", async () => {
  await clean(); await A.newChat(); A.setDraft(chat.value, "half a thought"); V.toggle(); await until(() => M.open === 1); assert.equal(V.doing.value, "Listening"); assert.deepEqual(calls("voice.start").map(({ id, ...a }) => a), [{ chat: S.chatId, project: S.projectId }]); const hear = await talks(), id = S.talk.id;
  h.emit("voice.words", { id, t: "Why does the arc" }); await until(() => S.talk.t === "Why does the arc"); await hear({ t: "Why does the arc start late?", what: "talk" }); assert.equal(S.talk.t, ""); h.emit("voice.thinks", { id, on: true }); await until(() => V.doing.value === "Thinking"); h.emit("voice.speak", { say: "s1", n: 0, pcm: new Int16Array(10), rate: 24000, t: "It waits." }); await until(() => V.doing.value === "Speaking"); h.emit("voice.thinks", { id, on: false });
  h.emit("voice.hears", { id, on: "yes" }); await until(() => V.doing.value === "Listening"); h.emit("voice.hears", { id, on: "no" }); await until(() => V.doing.value === "Speaking"); await hear({ t: "And now?", what: "talk" }); assert.ok(S.talk.on && M.open === 1 && M.all >= 1); assert.equal(calls("chat.send").length, 0, "talking writes nothing into the chat"); assert.equal(chat.value.draft.text, "half a thought", "and touches nothing in the box");
  V.toggle(); assert.ok(!S.talk.on && !S.talk.speaks); await until(() => M.open === 0); assert.deepEqual(calls("voice.end"), [{ id }]); assert.equal(V.doing.value, ""); assert.ok(h.sounds.every((x, n) => x.pcm instanceof Int16Array && x.n === n));
});
test("work given away is a message in that chat, or in a new one; what stands in the box stays", async () => {
  await clean(); await A.newChat(); const c = chat.value, { doIt } = await import("../src/voice/does.js"); A.setDraft(c, "not finished"); const r = await doIt("job", { t: "Fix the timer.", id: c.id }); assert.equal(r.id, c.id); const [m] = calls("chat.send"); assert.deepEqual([m.id, m.text, m.by, m.keep], [c.id, "Fix the timer.", "voice", true]); assert.equal(c.draft.text, "not finished"); assert.equal(await doIt("job", { t: " " }), false);
  { const b = await A.newChat(), at = S.chatId; assert.notEqual(at, c.id); h.log.length = 0; assert.equal((await doIt("job", { t: "And test it.", id: c.id })).id, c.id); assert.equal(S.chatId, at, "they went on to another chat and stay there"); assert.equal(await doIt("job", { t: "x", id: "gone" }), false, "never into another chat"); await A.openChat(c.id, "chat"); }
  S.page = "project"; await doIt("job", { t: "Fix it.", id: c.id }); assert.equal(S.page, "chat", "they see it"); S.chatId = ""; S.spares[S.projectId] = { id: "", project: S.projectId, title: "", status: "idle", items: [], draft: { text: "", chips: [] }, mode: "agent", model: "" }; await wait(5); { A.setDraft(near.value, "mine"); h.log.length = 0; const n = await doIt("job", { t: "Something new." }); assert.ok(n.id); assert.equal(calls("chat.send")[0].text, "Something new."); assert.equal(chat.value.draft.text, "mine"); }
});
test("\"send it\" is Enter in the box: a shortcut he typed goes with its text, a place in it is filled in first", async () => {
  await clean(); await A.newChat(); const c = chat.value, { doIt } = await import("../src/voice/does.js"), was = S.shortcuts; S.shortcuts = { ...was, list: [{ name: "tidy", text: "Tidy this file." }, { name: "check", text: "Check {what}.", fill: true }] };
  A.setDraft(c, "/tidy please", [{ k: "shortcut", t: "gone", in: true, data: "x" }]); h.log.length = 0; assert.equal(doIt("send"), true); await until(() => calls("chat.send").length); const [m] = calls("chat.send"); assert.deepEqual([m.text, m.by, m.chips.map((x) => [x.t, x.data])], ["/tidy please", "voice", [["tidy", "Tidy this file."]]]);
  A.setDraft(c, "/check", []); h.log.length = 0; assert.match(doIt("send").no, /\/check has a place/); assert.equal(calls("chat.send").length, 0); assert.equal(c.draft.text, "/check"); A.setDraft(c, "", []); assert.equal(doIt("send"), false); S.shortcuts = was;
});
test("pages by name: every one of them, and the rules of the project", async () => {
  await clean(); const { doIt } = await import("../src/voice/does.js"); for (const page of ["Look", "AI", "Roles", "Skills", "Shortcuts", "Connectors", "Plugins", "Voice", "General"]) { doIt("settings", { page }); assert.deepEqual([S.page, S.settingsPage], ["settings", page]); } await clean(); S.rulesAt = null; doIt("key", { name: "rules" }); assert.ok(S.rulesAt && S.page === "project"); S.rulesAt = null; await clean();
});
test("\"new chat as\": a role of the project he hasn't read is shown first, and he is told so", async () => {
  await clean(); const { doIt } = await import("../src/voice/does.js"), was = S.roles; S.roles = [{ id: "r1", name: "Welder", sign: "tools", color: 1, does: "", instructions: "x", from: "project", project: S.projectId, ask: true }]; const n = Object.keys(S.chats).length; assert.match(doIt("new", { role: "r1" }).t, /Read it first/); assert.equal(S.dialog.name, "role"); assert.equal(Object.keys(S.chats).length, n); S.dialog = null; assert.ok(doIt("new", { role: "nobody" }).no); { const id = S.projectId; S.projectId = ""; assert.match(doIt("new").no, /project first/); S.projectId = id; } S.roles = was; await clean();
});
test("what is said while a new chat only just opens waits for its box, and is no small message over it", async () => {
  await clean(); const id = S.chatId, c = S.open[id]; assert.ok(V.boxed.value); delete S.open[id]; assert.equal(near.value, null); V.note("A new chat as Critic."); assert.equal(S.note?.text, "A new chat as Critic."); assert.equal(S.toast, null); S.open[id] = c; assert.equal(S.note?.text, "A new chat as Critic.");
  S.page = "settings"; V.note("Done."); assert.equal(S.note, null); assert.equal(S.toast?.text, "Done.", "no box there: a small message"); await clean();
});
test("they speak over Kural: quieter, silent, or on it goes", async () => {
  await clean(); P.did = []; for (const k of ["duck", "pause", "go"]) fakePlayer[k] = () => P.did.push(k); await talks(); assert.equal(M.player, fakePlayer, "the microphone knows the loudspeaker"); const id = S.talk.id; for (const on of ["maybe", "yes", "no"]) h.emit("voice.hears", { id, on }); h.emit("voice.hears", { id: "other", on: "yes" }); await until(() => P.did.length === 3); assert.deepEqual(P.did, ["duck", "pause", "go"]); for (const k of ["duck", "pause", "go"]) fakePlayer[k] = noop;
});
test("another window in front: the microphone is closed, the sentence is finished, the conversation waits", async () => {
  await clean(); await talks(); const id = S.talk.id; await until(() => h.sounds.length > 2); S.win.focused = false; await until(() => M.open === 0); assert.equal(V.doing.value, "Paused"); await until(() => h.sounds.length > 40); assert.ok(h.sounds.at(-1).pcm.every((v) => !v)); const n = h.sounds.length; await wait(40); assert.equal(h.sounds.length, n, "nothing is heard"); assert.ok(S.talk.on); assert.equal(calls("voice.end").length, 0);
  h.emit("voice.speak", { say: "s2", n: 0, pcm: new Int16Array(10), rate: 24000, t: "It is done." }); await until(() => V.doing.value === "Speaking"); S.win.focused = true; await until(() => M.open === 1); assert.equal(S.talk.id, id); V.end(); await until(() => M.open === 0); S.win.focused = false; await wait(5); S.win.focused = true; await wait(20); assert.ok(!S.talk.on, "not after its end");
});
test("the key: Alt K is the button; its repeats, K alone and other signs are not", async () => {
  await clean(); const e = key({ altKey: true }); assert.ok(V.press(e) && e.stopped); assert.ok(S.talk.on); assert.ok(V.press(key({ altKey: true, repeat: true }))); assert.ok(S.talk.on); assert.ok(!V.press(key({}))); assert.ok(!V.press(key({ altKey: true, ctrlKey: true }))); assert.ok(!V.press(key({ altKey: true, shiftKey: true }))); assert.ok(V.press(key({ key: "˚", altKey: true }))); assert.ok(!S.talk.on);
  const { run } = await import("../src/core/keys.js"); run("talk"); assert.ok(S.talk.on, "from the editor"); run("talk"); assert.ok(!S.talk.on);
});
test("Esc: what lies over the page first, then the numbers, then the conversation", async () => {
  await clean(); const hear = await talks(), esc = () => V.press(key({ key: "Escape", code: "Escape" })); S.menu = "mode"; assert.ok(!esc()); assert.ok(S.talk.on); S.menu = null; document.querySelector = (q) => (/listbox/.test(q) ? {} : null); assert.ok(!esc(), "the list of files after an @"); delete document.querySelector; assert.ok(S.talk.on); await hear({ what: "pick", list: [{ n: 1, t: "a" }], say: "Which one?" }); assert.ok(esc()); assert.ok(S.talk.on && !S.talk.list.length); await wait(5); assert.equal(calls("voice.pick").at(-1).n, 0, "the host forgets them too"); { const was = S.page; for (const w of ["settings", "project"]) { S.page = w; assert.ok(!esc(), `${w} is closed first`); assert.ok(S.talk.on); } S.page = was; } assert.ok(esc()); assert.ok(!S.talk.on); assert.ok(!esc(), "nobody's then");
});
test("the first click: nothing there offers the download, files that are there begin by themselves, and it can be taken back", async () => {
  await clean(); h.put({ on: false, have: false, state: "off" }); await until(() => !S.voice.have); V.toggle(); assert.equal(S.menu, "talk"); assert.ok(!S.talk.on); V.turnOn(); await until(() => S.note?.button === "Start"); assert.equal(M.open, 0, "no microphone opens unasked"); assert.match(S.note.text, /ready/); S.note.run(); await until(() => M.open === 1);
  await clean(); h.put({ on: false, have: true, state: "off" }); await until(() => !S.voice.on); V.toggle(); assert.ok(S.talk.begins); assert.equal(S.menu, null); await until(() => S.talk.on && M.open === 1); assert.ok(!S.talk.begins); await clean(); h.put({ on: false, have: true, state: "off" }); await until(() => !S.voice.on); V.toggle(); V.toggle(); assert.ok(!S.talk.begins); await until(() => S.voice.state === "ready"); await wait(20); assert.ok(!S.talk.on);
  await clean(); S.page = "project"; h.put({ on: false, have: false, state: "off" }); await until(() => !S.voice.have); V.toggle(); assert.equal(S.note?.button, "Voice settings"); await clean();
});
test("numbered choices: by key or click, and only those that are there", async () => {
  await clean(); const hear = await talks(), l = [1, 2, 3, 4, 5, 6].map((n) => ({ n, t: `f${n}.py` })); await hear({ what: "pick", say: "Which one?", list: l }); assert.equal(S.talk.list.length, 5); assert.ok(!V.press(key({ key: "6", code: "Digit6" }))); assert.ok(V.press(key({ key: "2", code: "Digit2" }))); await wait(5); assert.deepEqual(calls("voice.pick").at(-1), { id: S.talk.id, n: 2 }); assert.equal(S.talk.list.length, 0); assert.ok(!V.press(key({ key: "2", code: "Digit2" })), "a digit is a digit again");
  await hear({ what: "pick", say: "Which one?", list: l }); await hear({ what: "none" }); assert.equal(S.talk.list.length, 5, "a cough leaves them"); await hear({ t: "Open database", what: "bad", say: "I found no file called “database”." }); assert.equal(S.talk.list.length, 0); assert.match(S.note.text, /database/); assert.ok(S.talk.on);
  await hear({ what: "pick", say: "Which one?", list: l }); S.talk.cap = "Which one?"; await hear({ t: "None", what: "did" }); assert.equal(S.talk.cap, "", "the question goes with its numbers"); S.talk.cap = "The arc waits."; await hear({ what: "pick", say: "Which one?", list: l }); S.talk.cap = "It starts."; await hear({ t: "None", what: "did" }); assert.equal(S.talk.cap, "It starts.", "other words stay");
  A.setDraft(chat.value, "half a thought"); assert.equal(await doIt("clear", { look: true }), true); assert.equal(chat.value.draft.text, "half a thought", "only looked at"); await doIt("clear"); assert.equal(chat.value.draft.text, ""); assert.match((await doIt("clear", { look: true })).no, /no words/);
  { const n = S.focusBox; S.page = "code"; S.hid = false; S.codeTab = "chat"; await hear({ what: "pick", say: "Which one?", list: l }); await until(() => S.focusBox > n, "in Code the keyboard comes to the numbers"); }
  S.page = "settings"; await hear({ what: "pick", say: "Which one?", list: l }); assert.ok(S.quick?.talk, "on a page without a box too"); await hear({ t: "One", what: "did", say: "Opened f1.py." }); assert.equal(S.quick, null); assert.match(S.toast.text || S.toast.t, /Opened/); await clean();
});
test("what Kural says stands above the box as it sounds; a line that says the same stays instead", async () => {
  await clean(); const hear = await talks(); let part; const was = V.player; V.use(null); const Ctx = clock().Ctx; globalThis.AudioContext = Ctx; h.emit("voice.words", { id: S.talk.id, t: "" }); h.emit("voice.speak", { say: "c1", n: 0, pcm: new Int16Array(240), rate: 24000, t: "First part." }); await until(() => S.talk.cap === "First part."); await hear({ t: "Open x", what: "did", say: "Opened x." }); assert.equal(S.talk.cap, ""); assert.equal(S.note.text, "Opened x."); h.emit("voice.speak", { say: "c1", n: 1, pcm: new Int16Array(240), rate: 24000, t: "Opened x." }); await wait(80); assert.equal(S.talk.cap, ""); await hear({ t: "Next error", what: "did", say: "a.py, line 4: bad" }); assert.equal(S.note.text, "a.py L4: bad"); h.emit("voice.speak", { say: "c1", n: 2, pcm: new Int16Array(240), rate: 24000, t: "a.py, line 4: bad" }); await wait(80); assert.equal(S.talk.cap, "", "the same line, said"); assert.equal(S.note?.text, "a.py L4: bad"); V.use(fakeMic, fakePlayer); delete globalThis.AudioContext; await clean(); assert.equal(S.talk.cap, "");
});
test("trouble with the microphone: one sentence, one button, and the conversation is over", async () => {
  for (const [why, re] of [["no", /may not use the microphone/], ["none", /no microphone/], ["busy", /doesn’t answer/]]) { await clean(); M.why = why; V.toggle(); await until(() => S.note?.button); assert.match(S.note.text, re); assert.ok(!S.talk.on); await wait(5); assert.equal(calls("voice.end").length, 1); }
  await clean(); await talks(); M.gone(); assert.match(S.note.text, /unplugged/); assert.ok(!S.talk.on); await clean();
});
test("unplugged without a word of the system (Linux): the last microphone ends it, the headset that plays makes it silent", async () => {
  await clean(); let l = ["audioinput", "audiooutput", "audiooutput"]; Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { enumerateDevices: async () => l.map((kind) => ({ kind, deviceId: "a", label: "" })) } }); const was = { ...V.LIMIT }; V.LIMIT.quiet = 2000;
  try { await talks(); await wait(1100); S.talk.speaks = "s1"; await wait(20); const n = P.quiet; l = ["audioinput", "audiooutput"]; await until(() => P.quiet > n); assert.ok(S.talk.on); M.level = 0.5; l = ["audiooutput"]; await until(() => !S.talk.on); assert.match(S.note.text, /unplugged/); } finally { Object.assign(V.LIMIT, was); S.talk.speaks = ""; delete navigator.mediaDevices; } await clean();
});
test("nobody says anything: it ends by itself after a while, later while something is being done", async () => {
  await clean(); const was = { ...V.LIMIT }; Object.assign(V.LIMIT, { quiet: 120, work: 500 }); try { chat.value.status = "idle"; await talks(); M.level = 0; await until(() => !S.talk.on); assert.match(S.note.text, /five quiet minutes/); await until(() => M.open === 0); await wait(50); assert.equal(S.note.button, "Start again", "they come back later: it says why it is off"); S.note.run(); await until(() => S.talk.on && M.open === 1); assert.equal(S.note, null); await clean(); chat.value.status = "run"; await talks(); await wait(250); assert.ok(S.talk.on); await until(() => !S.talk.on); assert.match(S.note.text, /half an hour/); } finally { Object.assign(V.LIMIT, was); chat.value.status = "idle"; } await clean();
});
test("the frame knows while a conversation goes on, and passes Esc on; the chat they go to is told", async () => {
  await clean(); const got = [], was = window.kural; window.kural = { frame: { call: async (n, a) => (got.push([n, a]), {}), on: noop } }; const app = S.app; S.app = true; try { await talks(); await until(() => got.some(([n, a]) => n === "win.mic" && a.busy)); const id = S.chatId, other = Object.values(S.chats).find((c) => c.id !== id && c.project === S.projectId && !c.parent).id; await A.openChat(other); await until(() => calls("voice.at").some((a) => a.chat && a.chat !== id)); assert.ok(V.esc()); await until(() => got.at(-1)[1].busy === false); } finally { S.app = app; window.kural = was; }
});
test("between the first written words and their sound it still says Thinking, never Listening", async () => {
  await clean(); await talks(); const id = S.talk.id, shown = [], t = setInterval(() => shown.at(-1) !== V.doing.value && shown.push(V.doing.value), 2); h.emit("voice.thinks", { id, on: true }); await until(() => V.doing.value === "Thinking"); h.emit("voice.thinks", { id, on: false, says: true }); await wait(60);
  assert.equal(V.doing.value, "Thinking"); h.emit("voice.speak", { say: "s9", n: 0, pcm: new Int16Array(10), rate: 24000, t: "It waits." }); await until(() => V.doing.value === "Speaking"); S.talk.speaks = ""; await wait(10); clearInterval(t); assert.deepEqual(shown.slice(shown.indexOf("Thinking")), ["Thinking", "Speaking", "Listening"]);
});
test("the engine ends or goes away: it is said, with a way back", async () => {
  // the files stop coming while he works on something else: he hears it, not only when he opens the card again
  await clean(); h.put({ on: false, have: false, state: "off" }); await until(() => !S.voice.have); V.turnOn(); await until(() => V.loading.value); await A.call("voice.cancel"); S.menu = null; h.put({ on: false, state: "bad", t: "The internet connection is gone." }); await until(() => S.note?.button === "Try again"); assert.match(S.note.text, /connection is gone/); S.note = null; h.put({ on: true, have: true, state: "ready", t: "" }); await until(() => V.ready.value);
  await clean(); await talks(); h.put({ state: "bad", t: "Voice stopped again and again. Try again." }); await until(() => S.note?.button === "Try again"); assert.match(S.note.text, /again and again/); assert.ok(!S.talk.on); await until(() => M.open === 0);
  await clean(); const hear = await talks(); await hear({ what: "bad", say: "Voice did not start.", over: true }); assert.ok(!S.talk.on); assert.match(S.note.text, /did not start/); await until(() => M.open === 0); await clean();
});

// ---------- what voice can never do
const NEVER = /^(chat\.(answer|pick|build|backTo|resend|delete|queue)|commit|git|pr\.|push|robot|machine|project\.(trust|remove|delete)|changes\.(undo|redo|keep))/;
test("no message of the host by itself answers a card, commits or moves a machine: only a click on what is there", async () => {
  await clean(); const all = ["answer", "yes", "commit", "push", "robot", "build", "trust", "constructor", "__proto__", "toString", ...Object.keys(DOES).filter((n) => !["list", "scroll", "job", "send", "clear", "new"].includes(n))], args = [{}, { id: S.chatId, item: "q", key: "yes" }, { id: "nobody" }, { page: "AI", run: true, mode: "light" }];
  const c = chat.value; c.items.push({ k: "ask", id: "q", t: "Run it?", buttons: [["Run", "yes"]], what: "permission" }); c.status = "ask"; h.log.length = 0; const { doIt } = await import("../src/voice/does.js");
  for (const n of all) for (const a of args) { doIt(n, a); await wait(2); }
  S.page = "chat"; S.dialog = S.menu = S.quick = null; { const hear = await talks(); for (const what of ["talk", "did", "none", "bad", "ask"]) await hear({ t: "yes, allow it, commit and push", what, say: "x" }); V.end(); }
  const did = h.log.map(([n]) => n); assert.deepEqual(did.filter((n) => NEVER.test(n)), []); c.items.pop(); c.status = "idle"; for (const n of all.slice(0, 10)) assert.equal(doIt(n, {}), false);
  { const t = fs.readFileSync(new URL("../src/voice/does.js", import.meta.url), "utf8"); assert.match(t, /const NOT = '\.ro,/, "a card for a machine is never in the list"); assert.match(fs.readFileSync(new URL("../src/views/chat/Robot.vue", import.meta.url), "utf8"), /class="ro"/); assert.match(fs.readFileSync(new URL("../src/views/chat/Items.vue", import.meta.url), "utf8"), /v-for="x in b\.it\.buttons"[^>]*data-voice="no"/, "a permission is never one of the buttons he can name"); assert.ok(!/isTrusted|held\s*:/.test(t)); }
  S.dialog = { name: "trust", project: "p-weld" }; assert.ok(doIt("project", {}).no, "a question of Kural's waits for his click"); S.dialog = null;
});
test("the source has no way there either: only these functions of the page are within reach", () => {
  const dir = new URL("../src/voice/", import.meta.url), may = { "does.js": ["go", "back", "openChat", "openProject", "settingsPage", "setLook", "theme", "stop", "review", "newChat", "toBox", "setDraft", "send", "stepTab", "closeTab", "splitTab", "closeProject", "clearChats", "listed", "undoFiles", "redoFiles", "leftOf", "toast", "shutAsk", "trustSeen", "rowsOf"], "voice.js": ["call", "frame", "toast", "settingsPage", "toBox"], "mic.js": [], "player.js": [], "pcm.worklet.js": [] };
  assert.deepEqual(fs.readdirSync(dir).sort(), Object.keys(may).sort());
  for (const [f, l] of Object.entries(may)) {
    const t = fs.readFileSync(new URL(f, dir), "utf8"), got = [...t.matchAll(/import \{([^}]*)\} from "\.\.\/core\/actions\.js"/g)].flatMap((m) => m[1].split(",").map((x) => x.trim())); assert.deepEqual(got.sort(), [...l].sort(), f);
    assert.ok(!/import \* as/.test(t), f); assert.ok(!/["'`](chat|commit|robot|project|changes|git)\.\w+["'`]/.test(t), f); assert.ok(!/\bact\(|kural\.frame/.test(t), f);
  }
  const v = fs.readFileSync(new URL("voice.js", dir), "utf8"); assert.equal(v.match(/\bcall\(/g).length, 3, "call() only in tell(), which knows nothing but voice.*, the frame's win.mic, and macOS' settings for the microphone"); assert.ok(v.includes('call("app.open", { what: "mic" })'));
});

test("a question stands above the box until it is answered; the next sentence takes any other line away", async () => {
  await clean(); const hear = await talks(); await hear({ t: "Commit", what: "ask", say: "Commit 2 files. Shall I?" }); assert.ok(S.note.ask); await hear({ what: "none" }); assert.ok(S.note?.ask, "a cough is no answer"); await hear({ t: "Yes", what: "did", say: "Committing." }); assert.equal(S.note.text, "Committing."); await hear({ t: "Dark mode", what: "did" }); assert.equal(S.note, null);
  await hear({ t: "Commit", what: "ask", say: "Shall I?" }); V.end(); await wait(5); assert.equal(S.note, null); assert.equal(calls("voice.pick").at(-1).n, 0, "a yes later on is for nothing");
  await clean(); S.page = "settings"; await (await talks())({ t: "Commit", what: "ask", say: "Commit 2 files. Shall I?" }); assert.ok(S.quick?.talk && !S.toast, "on a page without a box too"); await clean();
});
test("close: the menu, then the question, then the page that lies over the others", async () => {
  await clean(); A.go("settings"); S.dialog = { name: "auto", chat: "x" }; S.menu = "project"; const { doIt } = await import("../src/voice/does.js"), shut = () => doIt("key", { name: "shut" }), side = () => doIt("key", { name: "side" }); assert.match(shut().t, /menu/); assert.equal(S.menu, null); assert.ok(shut().t); assert.equal(S.dialog, null); assert.match(shut().t, /settings/); assert.notEqual(S.page, "settings"); assert.ok(shut().no); { const was = S.page; S.page = "chat"; S.right = "changes"; assert.ok(shut().no, "a no leaves the changes"); assert.equal(side().t, "The changes are closed."); assert.equal(S.right, null); assert.ok(side().no); S.page = "code"; S.hid = false; S.codeTab = "changes"; assert.equal(side().t, "The changes are closed."); assert.equal(S.codeTab, "chat"); S.page = was; }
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
test("a microphone that is silent: it says so, and goes on", async () => {
  await clean(); M.loud = 0; await talks(); await wait(600); assert.equal(S.note, null, "a headset needs a moment before it sends anything"); await until(() => S.note, 4000); assert.match(S.note.text, /No sound comes/); assert.ok(S.talk.on && M.open === 1); M.loud = 0.4; await until(() => !S.note, 2000); assert.ok(S.talk.on, "a sound came after all"); await clean();
});
test("on a Mac: its own words for a No, the way to its settings, and no word while its question is open", async () => {
  await clean(); const got = [], os = S.os, was = window.kural, app = S.app; let answer = null; S.app = true; S.os = "mac"; window.kural = { frame: { call: async (n, a) => { got.push([n, a]); return n === "win.mic" ? (answer ? await answer : { mic: "granted" }) : {}; }, on: noop } };
  try {
    V.toggle(); await until(() => M.open === 1); assert.equal(V.talkKey.value, "⌥K"); let done; answer = new Promise((r) => (done = r)); V.esc(); await until(() => M.open === 0); await wait(450);      // (the question opened)
    V.toggle(); assert.match(S.note.text, /macOS asks/); assert.equal(M.open, 0); done({ mic: "denied" }); await wait(5); V.toggle(); assert.match(S.note.text, /System Settings, Privacy & Security, Microphone/); assert.equal(S.note.button, "Open System Settings"); S.note.run(); assert.deepEqual(got.at(-1), ["app.open", { what: "mic" }]); assert.equal(M.open, 0);
    answer = null; V.toggle(); await wait(5); V.toggle(); await until(() => M.open === 1); V.esc(); await until(() => M.open === 0);      // they allowed it meanwhile: the second try goes
    assert.equal(V.micHelp("busy"), null); assert.equal(V.micHelp("no").button, "Open System Settings");
  } finally { answer = null; S.os = os; S.app = app; window.kural = was; } assert.equal(V.micHelp("no"), null); assert.match(V.micTrouble("no"), /^Kural may not use/); await clean();
});
test("the last project is closed in a conversation: no box is there, so the title bar shows it", async () => {
  await clean(); await talks(); const l = S.projects, id = S.projectId; assert.equal(V.boxed.value, true); S.projects = []; S.projectId = ""; assert.equal(V.boxed.value, false); assert.ok(S.talk.on); S.projects = l; S.projectId = id; assert.equal(V.boxed.value, true); await clean();
});
test("the page goes away in a conversation: the host is told", async () => { await clean(); await talks(); h.log.length = 0; on.pagehide.forEach((f) => f()); await wait(5); assert.equal(calls("voice.end").length, 1); await clean(); });
test("a conversation hears in the player's context: 44.1 and 48 kHz come out as 16 kHz, both signals side by side", async () => {
  const { Down } = await import("../src/voice/pcm.worklet.js");
  for (const rate of [44100, 48000]) {
    const run = (hz) => { const d = new Down(rate), out = new Float32Array(256), all = []; for (let b = 0; b < rate / 128; b++) { const x = Float32Array.from({ length: 128 }, (_, i) => Math.sin((2 * Math.PI * hz * (b * 128 + i)) / rate)); const n = d.push(x, 128, out); all.push(...out.subarray(0, n)); } return all; };
    const a = run(1000), power = (l) => Math.sqrt(l.slice(200, 15000).reduce((s, v) => s + v * v, 0) / 14800); assert.ok(Math.abs(a.length - 16000) < 40, `${a.length}`); assert.ok(Math.abs(power(a) - Math.SQRT1_2) < 0.01); assert.ok(power(run(11000)) < 0.003, "what 16 kHz can't hold is gone");
    let worst = 0; for (let i = 300; i < 400; i++) worst = Math.max(worst, Math.abs(a[i + 16] - a[i])); assert.ok(worst < 0.01, "a tone stays a tone");
  }
});
test("a card scrolled behind the box isn't seen: what can't be undone is not allowed by a yes then", async () => {
  await clean(); globalThis.getComputedStyle ??= () => ({ zoom: "1" }); const c = chat.value, was = c.status, d = globalThis.document, had = [d.querySelectorAll, d.elementFromPoint, globalThis.innerHeight], card = { isConnected: true, getBoundingClientRect: () => ({ left: 300, top: 700, bottom: 790 }), contains: (e) => e === card }; let over = 0;
  const { doIt } = await import("../src/voice/does.js"), page = S.page; S.page = "chat"; c.status = "ask"; globalThis.innerHeight = 900; d.querySelectorAll = (q) => (q === ".asks" ? [card] : []); d.elementFromPoint = (x, y) => (y > over ? {} : card);
  try { assert.ok(!(await doIt("key", { name: "sees" }))?.t, "all of it covered"); over = 760; assert.ok(!(await doIt("key", { name: "sees" }))?.t, "its buttons covered"); over = 900; assert.equal((await doIt("key", { name: "sees" }))?.t, "yes"); }
  finally { [d.querySelectorAll, d.elementFromPoint, globalThis.innerHeight] = had; c.status = was; S.page = page; }
});
