// Kural Remote's gate (lib/remote/gate.js): THE specification of who may do what from Telegram. One row per case.
const assert = require("assert");
const { decide } = require("../extension/lib/remote/gate");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

const NOW = 1_800_000_000_000, YOU = 4242, STRANGER = 666;
const KEY = "k".repeat(32);
const base = (over = {}) => ({ phase: "on", paired: { id: YOU }, pairing: null, unlockedUntil: NOW + 3600000, busy: false, question: null,
  buttons: new Map([[KEY, { until: NOW + 60000, used: false }]]), ...over });
const msg = (text, over = {}, from = YOU) => ({ update_id: 1, message: { message_id: 9, date: NOW / 1000, text, from: { id: from, is_bot: false, first_name: "A", username: "a" }, chat: { id: from, type: "private" }, ...over } });
const press = (data, from = YOU, chat = { id: from, type: "private" }) => ({ update_id: 2, callback_query: { id: "cb", data, from: { id: from, is_bot: false }, message: { message_id: 3, chat } } });
const act = (u, s = base(), opts = {}) => decide(u, s, { now: NOW, serverNow: NOW, ...opts });
const is = (u, s, expected, opts) => { const a = act(u, s, opts); for (const [k, v] of Object.entries(expected)) assert.deepStrictEqual(a[k], v, `${k} of ${JSON.stringify(a)}`); };

check("who: a stranger is dropped, whatever they send", () => {
  for (const u of [msg("hi", {}, STRANGER), msg("/lock", {}, STRANGER), msg("/unlock 123456", {}, STRANGER), msg("do it", {}, STRANGER), press(KEY, STRANGER)])
    is(u, base(), { act: "drop" });
});

check("who: your ID, but not the way it must come, is dropped", () => {
  is(msg("hi", { chat: { id: -100, type: "group" } }), base(), { act: "drop", why: "notPrivate" });
  is(msg("hi", { chat: { id: YOU, type: "supergroup" } }), base(), { act: "drop", why: "notPrivate" });
  is(msg("hi", { from: { id: YOU, is_bot: true } }), base(), { act: "drop", why: "bot" });
  is(msg("hi", { chat: { id: 777, type: "private" } }), base(), { act: "drop", why: "notSame" });
  is(msg("hi", { edit_date: NOW / 1000 }), base(), { act: "drop", why: "edited" });
  is({ update_id: 3, edited_message: msg("hi").message }, base(), { act: "drop", why: "kind" });
  is(msg("hi", { forward_origin: { type: "user" } }), base(), { act: "drop", why: "forwarded" });
  is(msg("hi", { forward_from: { id: 1 } }), base(), { act: "drop", why: "forwarded" });
  is(msg("hi", { via_bot: { id: 5 } }), base(), { act: "drop", why: "viaBot" });
  const photo = msg("x"); delete photo.message.text; photo.message.photo = [{}]; photo.message.caption = "delete everything";
  is(photo, base(), { act: "drop", why: "notText" });
  for (const k of ["sticker", "contact", "location", "voice", "document"]) { const u = msg("x"); delete u.message.text; u.message[k] = {}; is(u, base(), { act: "drop", why: "notText" }); }
  // (A username equal to yours with another ID is someone else.)
  const fake = msg("hi", {}, STRANGER); fake.message.from.username = "a";
  is(fake, base(), { act: "drop", why: "stranger" });
  is(press(KEY, YOU, { id: -5, type: "group" }), base(), { act: "drop" });
  is({ update_id: 4, channel_post: {} }, base(), { act: "drop", why: "kind" });
});

check("off: nothing at all", () => {
  is(msg("/lock"), base({ phase: "off" }), { act: "drop", why: "off" });
});

check("pairing: only while open, only a code; the right one asks the computer", () => {
  const pairing = { code: "73194402", until: NOW + 600000, tries: 0 };
  const s = base({ phase: "setup", paired: null, pairing });
  is(msg("/pair 7319-4402", {}, STRANGER), s, { act: "pairAsk", from: { id: STRANGER, first_name: "A", username: "a" } });
  is(msg("/pair 73194402"), s, { act: "pairAsk" });
  is(msg("/start 73194402"), s, { act: "pairAsk" });
  is(msg("/pair 7319 4402"), s, { act: "pairAsk" });
  is(msg("/pair 11112222"), s, { act: "pairMiss" });
  is(msg("hi"), s, { act: "drop" });
  is(msg("/pair 73194402"), base({ phase: "setup", paired: null, pairing: { ...pairing, tries: 5 } }), { act: "drop" });
  is(msg("/pair 73194402"), base({ phase: "setup", paired: null, pairing: { ...pairing, until: NOW - 1 } }), { act: "drop" });
  is(msg("/pair 73194402"), base({ phase: "setup", paired: null }), { act: "drop" });
  // (Pairing in a group, or forwarded, isn't pairing.)
  is(msg("/pair 73194402", { chat: { id: -1, type: "group" } }), s, { act: "drop" });
  is(msg("/pair 73194402", { forward_origin: {} }), s, { act: "drop" });
  // (Already paired, nothing open: someone else's /pair is dropped.)
  is(msg("/pair 73194402", {}, STRANGER), base(), { act: "drop", why: "stranger" });
});

check("setup: paired but not switched on yet: your messages are dropped too", () => {
  is(msg("hi"), base({ phase: "setup" }), { act: "drop", why: "notOn" });
  is(press(KEY), base({ phase: "setup" }), { act: "drop", why: "notOn" });
});

check("age: older than 10 minutes by Telegram's clock is stale; /lock always locks", () => {
  const old = msg("do it", { date: (NOW - 601000) / 1000 });
  is(old, base(), { act: "say", kind: "stale" });
  is(msg("do it", { date: (NOW - 599000) / 1000 }), base(), { act: "request" });
  is(msg("/lock", { date: (NOW - 3600000) / 1000 }), base(), { act: "lock" });
  // (Telegram's clock, not this computer's: a computer whose clock is an hour ahead still takes a fresh message.)
  is(msg("do it"), base({ unlockedUntil: NOW + 7200000 }), { act: "request" }, { now: NOW + 3600000, serverNow: NOW });
});

check("locked: hi, status, stop, lock and unlock work; requests, /new and buttons don't", () => {
  const s = base({ unlockedUntil: NOW - 1 });
  for (const t of ["hi", "Hello!", "/status", "/start", "/status@my_bot"]) is(msg(t), s, { act: "status" });
  is(msg("/stop"), s, { act: "stop" });
  is(msg("/lock"), s, { act: "lock" });
  is(msg("/unlock 123 456"), s, { act: "unlock", code: "123 456", messageId: 9 });
  is(msg("/unlock"), s, { act: "say", kind: "locked" });
  is(msg("add retry logic"), s, { act: "say", kind: "locked" });
  is(msg("/new"), s, { act: "say", kind: "locked" });
  is(msg("/whatever"), s, { act: "say", kind: "locked" });
  is(press(KEY), s, { act: "say", kind: "locked", callbackId: "cb" });
});

check("unlocked: a request goes straight in (no Start/Cancel), also while busy; or answers the waiting question", () => {
  is(msg("add retry logic"), base(), { act: "request", text: "add retry logic" });
  is(msg("also the tests"), base({ busy: true }), { act: "request", text: "also the tests" });
  is(msg("5 tries"), base({ busy: true, question: { pid: "p1" } }), { act: "answer", text: "5 tries" });
  is(msg("/new"), base(), { act: "new" });
  is(msg("/model"), base(), { act: "model" });
  is(msg("/chats"), base(), { act: "chats" });
  is(msg("/undo"), base(), { act: "undo" });
  for (const t of ["/model", "/chats", "/undo"]) is(msg(t), base({ unlockedUntil: NOW - 1 }), { act: "say", kind: "locked" });
  is(msg("/frobnicate"), base(), { act: "say", kind: "unknown" });
  is(msg("x".repeat(4001)), base(), { act: "say", kind: "tooLong" });
  is(msg("hi"), base(), { act: "status" });
});

const photo = (over = {}, from = YOU) => { const u = msg("x", over, from); delete u.message.text;
  u.message.photo = [{ file_id: "small", width: 90, height: 90, file_size: 900 }, { file_id: "big", width: 1280, height: 720, file_size: 90000 }]; return u; };
const doc = (name, mime, size = 1000, over = {}) => { const u = msg("x", over); delete u.message.text; u.message.document = { file_id: "d1", file_name: name, mime_type: mime, file_size: size }; return u; };

check("files: a photo or a document goes with its caption as the request; the biggest photo size is taken", () => {
  is(photo({ caption: "what's wrong here?" }), base(), { act: "files", text: "what's wrong here?", group: null });
  assert.strictEqual(act(photo()).file.fileId, "big");
  assert.strictEqual(act(photo()).file.kind, "image");
  is(photo({ media_group_id: "g1" }), base(), { act: "files", group: "g1", text: "" });
  for (const [name, mime, kind] of [["report.pdf", "application/pdf", "pdf"], ["shot.png", "image/png", "image"], ["app.js", "text/javascript", "text"],
    ["notes.md", "", "text"], ["data.json", "application/json", "text"], ["Dockerfile", "", "text"]]) {
    const a = act(doc(name, mime));
    assert.strictEqual(a.act, "files", name); assert.strictEqual(a.file.kind, kind, name); assert.strictEqual(a.file.name, name);
  }
});

check("files: other kinds, too big, locked, stale, a stranger's, or a command as caption", () => {
  for (const [name, mime] of [["setup.exe", "application/x-msdownload"], ["archive.zip", "application/zip"], ["song.mp3", "audio/mpeg"], ["x", ""]])
    is(doc(name, mime), base(), { act: "say", kind: "fileType" });
  is(doc("big.pdf", "application/pdf", 20 * 1024 * 1024 + 1), base(), { act: "say", kind: "tooBig" });
  is(photo({ caption: "fix this" }), base({ unlockedUntil: NOW - 1 }), { act: "say", kind: "locked" });
  is(photo({ date: (NOW - 700000) / 1000 }), base(), { act: "say", kind: "stale" });
  is(photo({}, STRANGER), base(), { act: "drop", why: "stranger" });
  is(photo({ forward_origin: { type: "user" } }), base(), { act: "drop", why: "forwarded" });
  is(photo({ chat: { id: -100, type: "group" } }), base(), { act: "drop", why: "notPrivate" });
  // (A caption is never a command: "/lock" under a photo is just its text.)
  is(photo({ caption: "/lock" }), base(), { act: "files", text: "/lock" });
  // (And never a pairing code.)
  is(photo({ caption: "/pair 73194402" }, STRANGER), base({ phase: "setup", paired: null, pairing: { code: "73194402", until: NOW + 60000, tries: 0 } }), { act: "drop" });
  // (Voice, video notes and the like are still dropped.)
  const voice = msg("x"); delete voice.message.text; voice.message.voice = { file_id: "v" };
  is(voice, base(), { act: "drop", why: "notText" });
});

check("buttons: a known, unused, unexpired key; anything else has expired", () => {
  is(press(KEY), base(), { act: "press", key: KEY, callbackId: "cb" });
  is(press("z".repeat(32)), base(), { act: "say", kind: "expired" });
  is(press(KEY), base({ buttons: new Map([[KEY, { until: NOW + 1, used: true }]]) }), { act: "say", kind: "expired" });
  is(press(KEY), base({ buttons: new Map([[KEY, { until: NOW - 1, used: false }]]) }), { act: "say", kind: "expired" });
  const noData = press(KEY); delete noData.callback_query.data;
  is(noData, base(), { act: "say", kind: "expired" });
});

check("nonsense in, nothing out", () => {
  for (const u of [null, undefined, 5, "x", {}, { message: null }, { message: { text: 5 } }]) assert.strictEqual(act(u).act, "drop");
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
