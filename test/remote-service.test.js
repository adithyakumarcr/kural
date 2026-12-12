// Kural Remote's service (lib/remote/service.js) end to end against the stand-in Telegram (test/fake-telegram.js), a
// temp home and a stand-in chat: setup, pairing, the unlock code, requests, questions, events, lock and resume, trouble,
// restart, the audit log. Nothing here touches the real Telegram or the real home folder.
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path"), util = require("util");
const { RemoteService, LOCKDOWN, RATE } = require("../extension/lib/remote/service");
const { Store } = require("../extension/lib/remote/store");
const { Telegram } = require("../extension/lib/remote/telegram");
const totp = require("../extension/lib/remote/totp");
const { FakeTelegram, TOKEN } = require("./fake-telegram");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const YOU = { id: 4242, username: "adithya" }, STRANGER = { id: 666, username: "mallory" };
const SECRET_PART = TOKEN.split(":")[1];
const waitFor = async (cond, what = "condition", ms = 4000) => {
  const t0 = Date.now();
  while (!(await cond())) { if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`); await new Promise((r) => setTimeout(r, 10)); }
};

function makeHost() {
  return {
    st: { state: "idle" }, sent: [], files: [], answers: [], stops: 0, freshCount: 0, sendResult: { ok: true }, answerResult: true, isReady: true,
    model: "Claude Sonnet", picked: [], used: [], changes: null, undone: [], undoResult: { ok: true, count: 2 },
    ready() { return this.isReady; }, project: () => ({ name: "kural", branch: "main" }), status() { return this.st; },
    send(t, files = []) { this.sent.push(t); this.files.push(files); return this.sendResult; }, fresh() { this.freshCount++; }, answer(pid, v) { this.answers.push([pid, v]); return this.answerResult; },
    stop() { this.stops++; },
    models() { return { current: this.model, list: [{ id: "auto", label: "Auto" }, { id: "opus", label: "Claude Opus" }, { id: "codex:gpt", label: "GPT-5.5" }] }; },
    setModel(id) { this.picked.push(id); return { ok: true, label: { auto: "Auto", opus: "Claude Opus", "codex:gpt": "GPT-5.5" }[id] }; },
    chats() { return { current: { id: "c1", title: "Fix the login" }, list: [{ id: "c1", title: "Fix the login", mode: "auto" }, { id: "c2", title: "Update the wiki", mode: "agent" }] }; },
    useChat(id) { this.used.push(id); return { ok: true, title: id === "c2" ? "Update the wiki" : "Fix the login", mode: id === "c2" ? "agent" : "auto" }; },
    lastChanges() { return this.changes; }, undo(i) { this.undone.push(i); return this.undoResult; },
  };
}

// A fresh world: stand-in Telegram, temp home, clock, service. setUp() runs the whole setup like the page would.
async function world({ setUp = true, unlocked = true } = {}) {
  const fake = new FakeTelegram();
  await fake.start();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "kural-remote-svc-"));
  const clock = { t: Date.now() };
  const logs = [], warnings = [];
  const store = new Store({ home, now: () => clock.t, isAlive: () => false });
  const host = makeHost();
  const svc = new RemoteService({ store, host, now: () => clock.t, log: (l) => logs.push(l), beatMs: 60000,
    makeTelegram: (token) => new Telegram({ token, base: fake.base, log: (l) => logs.push(l) }) });
  svc.onWarn((w) => warnings.push(w));
  const w = { fake, home, clock, store, host, svc, logs, warnings,
    texts: () => fake.sent.map((s) => s.text),
    last: () => fake.sent[fake.sent.length - 1],
    async said(re, what) { await waitFor(() => fake.sent.some((s) => re.test(s.text)), what || String(re)); return fake.sent.filter((s) => re.test(s.text)).pop(); },
    // (The NEXT message matching re, not one sent before.)
    async saysNext(re, fn) { const n = fake.sent.filter((s) => re.test(s.text)).length; fn(); await waitFor(() => fake.sent.filter((s) => re.test(s.text)).length > n, String(re)); return fake.sent.filter((s) => re.test(s.text)).pop(); },
    code() { clock.t += 31000; return totp.codeAt(svc.config.secret, clock.t); },
    async close() { await svc.dispose(); await fake.stop(); },
  };
  if (setUp) {
    assert.deepStrictEqual(await svc.setToken(TOKEN, "Adithya's Home Server"), { ok: true });
    await svc.start({ folder: "/home/adithya/kural" });
    const p = await svc.openPairing();
    fake.message(YOU, `/pair ${p.code}`);
    await waitFor(() => svc.pendingPair, "the pairing request");
    assert.strictEqual(await svc.answerPairing(true), true);
    const { secret } = svc.enroll();
    assert.ok(svc.confirmEnroll(totp.codeAt(secret, clock.t)));
    assert.deepStrictEqual(await svc.consent(), { ok: true });
    await w.said(/is connected/);
    if (unlocked) { fake.message(YOU, `/unlock ${w.code()}`); await w.said(/^Unlocked for 48 hours/); }
  }
  return w;
}

(async () => {
  await check("setup: the token is checked, the bot named and locked down, no webhook; the page never sees the token", async () => {
    const w = await world({ setUp: false });
    assert.ok((await w.svc.setToken("not a token")).error);
    w.fake.fail("getMe", 401, "Unauthorized");
    assert.match((await w.svc.setToken(TOKEN, "x")).error, /didn't accept/);
    assert.strictEqual(w.svc.config.token, undefined);
    assert.deepStrictEqual(await w.svc.setToken(TOKEN, "Adithya's Home Server"), { ok: true });
    assert.strictEqual(w.fake.methods("setMyName")[0].params.name, "Adithya's Home Server");
    assert.deepStrictEqual(w.fake.methods("setMyCommands")[0].params.commands.map((c) => c.command), ["status", "model", "chats", "new", "undo", "stop", "unlock", "lock"]);
    assert.ok(w.fake.methods("deleteWebhook").length);
    assert.deepStrictEqual(w.fake.methods("setMySettings")[0].params, LOCKDOWN);
    const v = w.svc.view();
    assert.strictEqual(v.groupsOff, true); assert.strictEqual(v.bot.username, "test_home_bot");
    assert.ok(!JSON.stringify(v).includes(SECRET_PART));
    if (process.platform !== "win32") assert.strictEqual(fs.statSync(path.join(w.home, ".kural", "remote", "config.json")).mode & 0o777, 0o600);
    await w.close();
  });

  await check("setup: an older Telegram without setMySettings: groups are read from getMe, and the page says so", async () => {
    const w = await world({ setUp: false });
    w.fake.fail("setMySettings", 404, "Not Found: method not found");
    await w.svc.setToken(TOKEN, "Home");
    assert.strictEqual(w.svc.view().groupsOff, false);
    await w.close();
  });

  await check("pairing: nothing is said until the computer says yes; wrong codes count; then it's closed", async () => {
    const w = await world({ setUp: false });
    await w.svc.setToken(TOKEN, "Home");
    await w.svc.start({ folder: "/p" });
    const p = await w.svc.openPairing();
    assert.match(p.code, /^\d{4}-\d{4}$/);
    assert.ok(p.link.startsWith("https://t.me/test_home_bot?start="));
    w.fake.message(STRANGER, "/pair 00000000");
    w.fake.message(STRANGER, "hello?");
    w.fake.message(YOU, `/pair ${p.code}`);
    await waitFor(() => w.svc.pendingPair, "the pairing request");
    assert.strictEqual(w.svc.view().pendingPair.id, YOU.id);
    assert.strictEqual(w.svc.pairing, null);          // (one use)
    assert.strictEqual(w.fake.sent.length, 0);         // nothing said to anyone yet
    await w.svc.answerPairing(true);
    assert.strictEqual(w.svc.config.paired.id, YOU.id);
    await w.said(/^Paired\. Finish the setup at the computer\./);
    assert.ok(w.fake.sent.every((s) => s.chat_id === YOU.id));
    // (Five wrong codes close a new pairing.)
    const p2 = await w.svc.openPairing();
    for (let i = 0; i < 5; i++) w.fake.message(STRANGER, "/pair 11111111");
    await waitFor(() => w.svc.pairing === null, "pairing closed");
    w.fake.message(STRANGER, `/pair ${p2.code}`);
    await new Promise((r) => setTimeout(r, 150));
    assert.strictEqual(w.svc.pendingPair, null);
    assert.strictEqual(w.svc.view().problem, "pairingClosed");
    await w.close();
  });

  await check("pairing refused at the computer: nobody is paired", async () => {
    const w = await world({ setUp: false });
    await w.svc.setToken(TOKEN, "Home"); await w.svc.start({});
    const p = await w.svc.openPairing();
    w.fake.message(STRANGER, `/pair ${p.code}`);
    await waitFor(() => w.svc.pendingPair, "the pairing request");
    assert.strictEqual(await w.svc.answerPairing(false), false);
    assert.strictEqual(w.svc.config.paired, null);
    assert.strictEqual(w.fake.sent.length, 0);
    await w.close();
  });

  await check("unlock: the code message is deleted; a used code fails; five wrong ones turn Remote off", async () => {
    const w = await world({ unlocked: false });
    const before = w.svc.state.unlockedUntil;
    assert.ok(!(before > w.clock.t));
    w.fake.message(YOU, "add tests");
    await w.said(/^Locked\. Send \/unlock/);
    const code = w.code();
    const m = w.fake.message(YOU, `/unlock ${code}`);
    await w.said(/^Unlocked for 48 hours\./);
    assert.ok(w.fake.methods("deleteMessage").some((c) => c.params.message_id === m.message.message_id));
    assert.ok(Math.abs(w.svc.state.unlockedUntil - (w.clock.t + 48 * 3600000)) < 1000);
    // (The same code again: refused, counted.)
    w.fake.message(YOU, `/unlock ${code}`);
    await w.said(/didn't work\. 4 tries left/);
    for (let i = 0; i < 3; i++) w.fake.message(YOU, "/unlock 000000");
    await w.said(/1 try left/);
    w.fake.message(YOU, "/unlock 000000");
    await w.said(/^Too many wrong codes: Kural Remote is off\./);
    await waitFor(() => !w.svc.isOn(), "Remote off");
    assert.strictEqual(w.svc.state.unlockedUntil, 0);
    assert.ok(w.warnings.some((x) => /five wrong unlock codes/.test(x)));
    // (Off means not even read: a message now gets no answer.)
    const n = w.fake.sent.length;
    w.fake.message(YOU, "hi");
    await new Promise((r) => setTimeout(r, 200));
    assert.strictEqual(w.fake.sent.length, n);
    await w.close();
  });

  await check("unlock: a right code resets the wrong-code count", async () => {
    const w = await world({ unlocked: false });
    w.fake.message(YOU, "/unlock 000000"); await w.said(/4 tries left/);
    w.fake.message(YOU, `/unlock ${w.code()}`); await w.said(/^Unlocked/);
    assert.strictEqual(w.svc.state.badCodes, 0);
    await w.close();
  });

  await check("hi: the bot's name, the project and branch, idle, unlocked hours", async () => {
    const w = await world();
    w.fake.message(YOU, "hi");
    const m = await w.said(/^Adithya's Home Server\nKural is running\./);
    assert.strictEqual(m.text, "Adithya's Home Server\nKural is running. Project: kural (branch main).\nIdle. Unlocked for 48 more hours.");
    assert.strictEqual(m.disable_notification, true);
    assert.deepStrictEqual(m.link_preview_options, { is_disabled: true });
    assert.strictEqual(m.protect_content, true);
    assert.strictEqual(m.parse_mode, undefined);
    await w.close();
  });

  await check("a request goes straight to the chat (no Start or Cancel); while it works it's added", async () => {
    const w = await world();
    w.fake.message(YOU, "add retry logic to the websocket client");
    await w.said(/^Started\. I'll message you/);
    assert.deepStrictEqual(w.host.sent, ["add retry logic to the websocket client"]);
    assert.ok(w.svc.state.running);
    assert.ok(!w.fake.sent.some((x) => x.reply_markup && /Start/.test(JSON.stringify(x.reply_markup))));
    w.host.st = { state: "running", since: Date.now() };
    w.fake.message(YOU, "also update the docs");
    await w.said(/^Added to the running request\./);
    assert.deepStrictEqual(w.host.sent, ["add retry logic to the websocket client", "also update the docs"]);
    w.host.st = { state: "idle" }; w.host.sendResult = { error: "untrusted" };
    w.fake.message(YOU, "do it");
    await w.said(/folder isn't trusted/);
    await w.close();
  });

  await check("photos and documents: downloaded, checked, sent with the caption; an album goes as one request", async () => {
    const w = await world();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 2)]);
    const id1 = w.fake.addFile(jpg);
    w.fake.photo(YOU, id1, { caption: "why does the button look like this?" });
    await w.said(/^Started, with 1 file\./);
    assert.deepStrictEqual(w.host.sent, ["why does the button look like this?"]);
    assert.strictEqual(w.host.files[0].length, 1);
    assert.match(w.host.files[0][0].name, /^photo-1\.jpg$/);
    assert.ok(w.host.files[0][0].data.equals(jpg));
    // Two photos together (one media_group_id, the caption on the first): one request with both.
    w.host.st = { state: "idle" };
    const a = w.fake.addFile(png), b = w.fake.addFile(jpg);
    w.fake.photo(YOU, a, { media_group_id: "album1", caption: "compare these" });
    w.fake.photo(YOU, b, { media_group_id: "album1" });
    await w.said(/^Started, with 2 files\./);
    assert.strictEqual(w.host.sent[1], "compare these");
    assert.deepStrictEqual(w.host.files[1].map((f) => f.name), ["photo-1.png", "photo-2.jpg"]);
    // A PDF and a code file as documents, no caption.
    const pdf = w.fake.addFile(Buffer.from("%PDF-1.7\n...")), code = w.fake.addFile(Buffer.from("const x = 1;\n"));
    w.fake.document(YOU, pdf, "spec.pdf", "application/pdf");
    await waitFor(() => w.host.files.length === 3, "the PDF");
    assert.strictEqual(w.host.files[2][0].name, "spec.pdf"); assert.strictEqual(w.host.sent[2], "");
    w.fake.document(YOU, code, "../../etc/app.js", "text/javascript");
    await waitFor(() => w.host.files.length === 4, "the code file");
    assert.strictEqual(w.host.files[3][0].name, "app.js");
    await w.close();
  });

  await check("files that aren't what they claim, aren't taken, or are too big never reach the chat", async () => {
    const w = await world();
    const fake = w.fake.addFile(Buffer.from("MZ this is a program, not a picture"));
    w.fake.document(YOU, fake, "cat.png", "image/png");
    await w.said(/^Left out 1 file: they aren't a picture, a PDF or a text file\./);
    const bin = w.fake.addFile(Buffer.from([0x00, 0x01, 0x02]));
    w.fake.document(YOU, bin, "notes.txt", "text/plain");
    await waitFor(() => w.fake.sent.filter((x) => /^Left out/.test(x.text)).length === 2, "the second");
    w.fake.document(YOU, w.fake.addFile(Buffer.from("x")), "setup.exe", "application/x-msdownload");
    await w.said(/^From the phone Kural takes photos, PDFs/);
    w.fake.document(YOU, w.fake.addFile(Buffer.from("%PDF-"), 25 * 1024 * 1024), "huge.pdf", "application/pdf");
    await w.said(/over 20 MB/);
    assert.deepStrictEqual(w.host.sent, []);
    // (A locked phone's photo isn't even downloaded.)
    w.svc.lockNow();
    const n = w.fake.downloads;
    w.fake.photo(YOU, w.fake.addFile(Buffer.from([0xff, 0xd8, 0xff, 0x00])), { caption: "x" });
    await w.said(/^Locked\. Send \/unlock/);
    assert.strictEqual(w.fake.downloads, n);
    await w.close();
  });

  await check("/model: the models as buttons; a pick changes the chat's model; a pressed list expires", async () => {
    const w = await world();
    w.fake.message(YOU, "/model");
    const m = await w.said(/^The phone's chat uses Claude Sonnet\. Pick another:/);
    assert.deepStrictEqual(m.reply_markup.inline_keyboard.map((r) => r[0].text), ["Auto", "Claude Opus", "GPT-5.5"]);
    w.fake.press(YOU, m.reply_markup.inline_keyboard[1][0].callback_data, m.message_id);
    await w.said(/^The phone's chat now uses Claude Opus\./);
    assert.deepStrictEqual(w.host.picked, ["opus"]);
    w.fake.press(YOU, m.reply_markup.inline_keyboard[2][0].callback_data);
    await w.said(/^That button has expired\./);
    assert.deepStrictEqual(w.host.picked, ["opus"]);
    await w.close();
  });

  await check("/chats: the other open chats as buttons; a pick moves the phone to it and says its mode", async () => {
    const w = await world();
    w.fake.message(YOU, "/chats");
    const m = await w.said(/^Talking to: Fix the login\. Pick a chat:/);
    assert.deepStrictEqual(m.reply_markup.inline_keyboard.map((r) => r[0].text), ["Update the wiki"]);
    w.fake.press(YOU, m.reply_markup.inline_keyboard[0][0].callback_data, m.message_id);
    await w.said(/^Now talking to Update the wiki\. It's in Multi-agent mode/);
    assert.deepStrictEqual(w.host.used, ["c2"]);
    await w.close();
  });

  await check("/undo: asks first; Undo puts the files back, Keep doesn't; nothing to undo, or still working, says so", async () => {
    const w = await world();
    w.fake.message(YOU, "/undo"); await w.said(/^The last answer has no changes to undo\./);
    w.host.changes = { busy: true };
    w.fake.message(YOU, "/undo"); await w.said(/^It's still working: send \/stop first/);
    w.host.changes = { index: 5, count: 2 };
    w.fake.message(YOU, "/undo");
    const ask = await w.said(/^Undo the last answer's changes to 2 files\?/);
    assert.deepStrictEqual(w.host.undone, []);
    w.fake.press(YOU, ask.reply_markup.inline_keyboard[0][0].callback_data, ask.message_id);
    await w.said(/^Put back 2 files/);
    assert.deepStrictEqual(w.host.undone, [5]);
    const ask2 = await w.saysNext(/changes to 2 files\?/, () => w.fake.message(YOU, "/undo"));
    w.fake.press(YOU, ask2.reply_markup.inline_keyboard[0][1].callback_data, ask2.message_id);
    await w.said(/^Kept the changes\./);
    assert.deepStrictEqual(w.host.undone, [5]);
    // (A stranger can't press it.)
    const ask3 = await w.saysNext(/changes to 2 files\?/, () => w.fake.message(YOU, "/undo"));
    const n = w.fake.sent.length;
    w.fake.press(STRANGER, ask3.reply_markup.inline_keyboard[0][0].callback_data);
    await new Promise((r) => setTimeout(r, 150));
    assert.strictEqual(w.fake.sent.length, n); assert.deepStrictEqual(w.host.undone, [5]);
    await w.close();
  });

  await check("done: time, files, commands and the filtered line; a path in it is replaced", async () => {
    const w = await world();
    await w.svc.event("done", { ms: 360000, changes: 2, commands: 14, text: "**Done:** Added exponential backoff to the reconnect.\n\nDetails…" });
    const m = await w.said(/^Done in 6 min/);
    assert.strictEqual(m.text, "Done in 6 min. 2 files changed, 14 commands run.\nAdded exponential backoff to the reconnect.");
    assert.strictEqual(m.disable_notification, false);   // (done makes a sound)
    await w.svc.event("done", { ms: 1000, changes: 0, text: "Saved the key in /home/adithya/.ssh/id_rsa for you." });
    const m2 = await w.said(/^Done in 1 s/);
    assert.ok(m2.text.endsWith("Details are in Kural.")); assert.ok(!/ssh|home/.test(m2.text));
    assert.ok(w.store.auditText().includes("\"replaced\":\"path\""));
    await w.close();
  });

  await check("questions: buttons for one simple question; an answer by button or by text; answered at the computer", async () => {
    const w = await world();
    await w.svc.event("question", { pid: "p1", questions: [{ question: "Retry forever, or give up after 5 tries?", options: [{ label: "Forever" }, { label: "5 tries" }] }] });
    const q = await w.said(/^Question: Retry forever/);
    assert.deepStrictEqual(q.reply_markup.inline_keyboard.map((r) => r[0].text), ["Forever", "5 tries"]);
    w.fake.press(YOU, q.reply_markup.inline_keyboard[1][0].callback_data, q.message_id);
    await w.said(/^Answer sent\./);
    assert.deepStrictEqual(w.host.answers, [["p1", 1]]);
    // By text:
    await w.svc.event("question", { pid: "p2", questions: [{ question: "Which name?", options: ["A", "B"] }] });
    await w.said(/^Question: Which name\?/);
    w.host.st = { state: "waiting" };
    w.fake.message(YOU, "call it retryPolicy");
    await waitFor(() => w.host.answers.length === 2, "the text answer");
    assert.deepStrictEqual(w.host.answers[1], ["p2", "call it retryPolicy"]);
    // Answered at the computer: the phone's question says so and its buttons are gone.
    await w.svc.event("question", { pid: "p3", questions: [{ question: "Go on?", options: ["Yes", "No"] }] });
    const q3 = await w.said(/^Question: Go on\?/);
    await w.svc.event("answered", { pid: "p3" });
    const edit = w.fake.methods("editMessageText").pop();
    assert.strictEqual(edit.params.message_id, q3.message_id); assert.strictEqual(edit.params.text, "Answered at the computer.");
    w.fake.press(YOU, q3.reply_markup.inline_keyboard[0][0].callback_data);
    await waitFor(() => /expired/.test(w.last().text), "expired");
    assert.strictEqual(w.host.answers.length, 2);
    await w.close();
  });

  await check("questions: several, multi-select, or too many options wait in Kural", async () => {
    const w = await world();
    await w.svc.event("question", { pid: "a", questions: [{ question: "One?", options: ["x"] }, { question: "Two?", options: ["y"] }] });
    await w.said(/^A question is waiting in Kural/);
    w.fake.message(YOU, "x");
    await waitFor(() => w.fake.sent.filter((s) => /waiting in Kural/.test(s.text)).length === 2, "second notice");
    assert.deepStrictEqual(w.host.answers, []);
    await w.svc.event("question", { pid: "b", questions: [{ question: "Pick", multiSelect: true, options: ["a", "b"] }] });
    await w.svc.event("question", { pid: "c", questions: [{ question: "Pick", options: ["1", "2", "3", "4", "5", "6", "7"] }] });
    await w.svc.event("question", { pid: "d", questions: [{ question: "Read /etc/passwd/x?", options: ["ok"] }] });
    await waitFor(() => w.fake.sent.filter((s) => /waiting in Kural/.test(s.text)).length === 5, "all four");
    await w.close();
  });

  await check("needs you: once per 10 minutes; errors by category only; stopped at the computer", async () => {
    const w = await world();
    await w.svc.event("permission", { tool: "Bash", detail: "rm -rf /" });
    await w.svc.event("plan", {});
    await w.said(/^Waiting for you at the computer: an approval in Kural\./);
    assert.strictEqual(w.fake.sent.filter((s) => /^Waiting for you/.test(s.text)).length, 1);
    w.clock.t += 11 * 60000;
    await w.svc.event("plan", {});
    await w.said(/a plan to look at/);
    await w.svc.event("error", { error: "You've hit your usage limit · resets 5pm" }); await w.said(/usage limit/);
    await w.svc.event("error", { error: "Not logged in · Please run /login" }); await w.said(/isn't logged in/);
    await w.svc.event("error", { error: "ENOENT: /home/adithya/x at foo (a.js:1:2)" });
    const e = await w.said(/^Stopped with an error\./);
    assert.ok(!/ENOENT|home/.test(e.text));
    await w.svc.event("stopped", {}); await w.said(/^Stopped at the computer\./);
    assert.ok(!w.fake.sent.some((s) => /rm -rf/.test(s.text)));
    await w.close();
  });

  await check("/stop and /new: the chat stops (no second 'stopped at the computer'); the next request starts fresh", async () => {
    const w = await world();
    w.fake.message(YOU, "/stop"); await w.said(/^Nothing is running\./);
    w.host.st = { state: "running" };
    w.fake.message(YOU, "/stop"); await w.said(/^Stopped\.$/);
    assert.strictEqual(w.host.stops, 1);
    await w.svc.event("stopped", {});
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(!w.texts().includes("Stopped at the computer."));
    w.fake.message(YOU, "/new"); await w.said(/next request starts a new chat/);
    assert.strictEqual(w.host.freshCount, 1);
    await w.close();
  });

  await check("/lock: stops the request, turns Remote off; on again only at the computer, and nothing sent meanwhile runs", async () => {
    const w = await world();
    w.host.st = { state: "running" };
    w.fake.message(YOU, "/lock");
    await w.said(/^Locked: Kural Remote is off\. Turn it on again at the computer\./);
    assert.strictEqual(w.host.stops, 1);
    await waitFor(() => !w.svc.isOn() && !w.svc.ctl, "off");
    assert.strictEqual(w.svc.view().paused, "lock");
    w.host.st = { state: "idle" };
    w.fake.message(YOU, "/unlock 123456");
    w.fake.message(YOU, "delete everything");
    await new Promise((r) => setTimeout(r, 150));
    const n = w.fake.sent.length;
    assert.deepStrictEqual(await w.svc.resume(), { ok: true });
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual(w.fake.sent.length, n, "messages sent while off were answered");
    assert.deepStrictEqual(w.host.sent, []);
    assert.strictEqual(w.svc.state.unlockedUntil, 0);    // (locked again: a new code is needed)
    w.fake.message(YOU, "hi"); await w.said(/Locked: send \/unlock/);
    await w.close();
  });

  await check("stale: a message older than 10 minutes by Telegram's clock isn't acted on", async () => {
    const w = await world();
    w.fake.setDate(Date.now());
    w.fake.message(YOU, "old request", { date: Math.floor((Date.now() - 11 * 60000) / 1000) });
    await w.said(/^I was offline when you sent that/);
    assert.deepStrictEqual(w.host.sent, []);
    await w.close();
  });

  await check("strangers: no reply ever, counted without their words", async () => {
    const w = await world();
    const n = w.fake.sent.length;
    w.fake.message(STRANGER, "hi"); w.fake.message(STRANGER, "/unlock 123456"); w.fake.message(STRANGER, "/lock");
    w.fake.message(YOU, "hi", { chat: { id: -100, type: "group" } });
    w.fake.message(YOU, "hi", { forward_origin: { type: "user" } });
    await waitFor(() => w.svc.strangers === 3, "three strangers");
    await new Promise((r) => setTimeout(r, 100));
    assert.strictEqual(w.fake.sent.length, n);
    assert.ok(w.svc.isOn());
    const audit = w.store.auditText();
    assert.ok(!audit.includes("mallory") && !audit.includes(String(STRANGER.id)));
    await w.close();
  });

  await check("crash safety: an update's number is saved before it's acted on, so it never runs twice", async () => {
    const w = await world();
    w.fake.message(YOU, "first");
    await w.said(/^Started/);
    const offset = w.svc.state.offset;
    assert.ok(offset > 0);
    // (The same update handed in again, as after a crash where Telegram sends it once more.)
    const before = w.fake.sent.length, sentBefore = w.host.sent.length;
    await w.svc.handle({ update_id: offset - 1, message: { message_id: 1, date: Math.floor(Date.now() / 1000), text: "first", from: { id: YOU.id }, chat: { id: YOU.id, type: "private" } } }, Date.now());
    assert.strictEqual(w.fake.sent.length, before);
    assert.strictEqual(w.host.sent.length, sentBefore);
    // (And a new service on the same folder starts after it.)
    assert.strictEqual(new Store({ home: w.home }).load().state.offset, offset);
    await w.close();
  });

  await check("tampering: the paired account changed on disk outside Kural turns Remote off, silently", async () => {
    const w = await world();
    const f = path.join(w.home, ".kural", "remote", "config.json");
    const c = JSON.parse(fs.readFileSync(f, "utf8"));
    fs.writeFileSync(f, JSON.stringify({ ...c, paired: { id: STRANGER.id, name: "x" } }));
    const n = w.fake.sent.length;
    w.fake.message(STRANGER, "hi");
    await waitFor(() => !w.svc.isOn(), "off");
    assert.strictEqual(w.fake.sent.length, n);
    assert.strictEqual(w.svc.view().problem, "tampered");
    assert.ok(w.warnings.some((x) => /changed outside Kural/.test(x)));
    await w.close();
  });

  await check("trouble: a webhook at start or a lasting conflict turns Remote off; a refused token too", async () => {
    const w = await world({ unlocked: false });
    await w.svc.stopLoop(true);
    w.fake.webhook = "https://someone-else.example/hook";
    await w.svc.refresh();
    await waitFor(() => !w.svc.isOn(), "off after the webhook");
    assert.strictEqual(w.svc.view().problem, "conflict");
    w.fake.webhook = "";
    assert.deepStrictEqual(await w.svc.resume(), { ok: true });
    w.fake.fail("getUpdates", 401, "Unauthorized", { times: 5 });
    await waitFor(() => !w.svc.isOn(), "off after 401");
    assert.strictEqual(w.svc.view().problem, "token");
    assert.ok(w.warnings.some((x) => /refused the bot's token/.test(x)));
    await w.close();
  });

  await check("trouble: a short conflict (a window reload) is retried quietly", async () => {
    const w = await world({ unlocked: false });
    w.fake.fail("getUpdates", 409, "Conflict", { times: 1 });
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(w.svc.isOn());
    await w.close();
  });

  await check("at most 20 messages in 10 minutes", async () => {
    const w = await world();
    w.fake.sent.length = 0; w.svc.sentAt = [];
    for (let i = 0; i < RATE.n + 10; i++) { w.svc.needsYouAt = 0; await w.svc.event("plan", {}); }
    assert.strictEqual(w.fake.sent.length, RATE.n);
    assert.ok(w.store.auditText().includes("\"why\":\"rate\""));
    // (Ten minutes later it sends again.)
    w.clock.t += RATE.ms + 1000; w.svc.needsYouAt = 0;
    await w.svc.event("plan", {});
    assert.strictEqual(w.fake.sent.length, RATE.n + 1);
    await w.close();
  });

  await check("restart: a request from the phone that was running when Kural closed is reported once", async () => {
    const w = await world();
    w.fake.message(YOU, "long job"); await w.said(/^Started\./);
    await w.svc.dispose();
    // (Kural starts again: a new service on the same folder, the chat idle.)
    const svc2 = new RemoteService({ store: new Store({ home: w.home, isAlive: () => false }), host: w.host, now: () => w.clock.t, beatMs: 60000,
      makeTelegram: (token) => new Telegram({ token, base: w.fake.base }) });
    await svc2.start({ folder: "/home/adithya/kural" });
    await w.said(/^Kural restarted/);
    await svc2.dispose();
    const svc3 = new RemoteService({ store: new Store({ home: w.home, isAlive: () => false }), host: w.host, now: () => w.clock.t, beatMs: 60000,
      makeTelegram: (token) => new Telegram({ token, base: w.fake.base }) });
    await svc3.start({});
    await new Promise((r) => setTimeout(r, 150));
    assert.strictEqual(w.fake.sent.filter((s) => /^Kural restarted/.test(s.text)).length, 1);
    await svc3.dispose(); await w.fake.stop();
  });

  await check("one window: a second Kural window doesn't read the bot while the first does", async () => {
    const w = await world({ unlocked: false });
    const other = new RemoteService({ store: new Store({ home: w.home, isAlive: () => true }), host: makeHost(), now: () => w.clock.t, pid: 77777, beatMs: 60000,
      makeTelegram: (token) => new Telegram({ token, base: w.fake.base }) });
    await other.start({ folder: "/other" });
    assert.strictEqual(other.view().problem, "elsewhere");
    assert.strictEqual(other.ctl, null);
    await other.dispose(); await w.close();
  });

  await check("the token is nowhere: the log, the audit log, the page's view, warnings", async () => {
    const w = await world();
    w.fake.message(YOU, "hi"); await w.said(/Kural is running/);
    w.fake.fail("sendMessage", 500, `oops ${TOKEN}`);
    await w.svc.event("plan", {});
    for (const [where, text] of [["log", w.logs.join("\n")], ["audit", w.store.auditText()], ["view", JSON.stringify(w.svc.view())],
      ["warnings", w.warnings.join("\n")], ["inspect", util.inspect(w.svc.tg, { depth: 4 })]])
      assert.ok(!text.includes(SECRET_PART), `the token is in the ${where}`);
    assert.ok(!w.store.auditText().includes(w.svc.config.secret), "the unlock secret is in the audit log");
    await w.close();
  });

  await check("remove: the folder is gone and nothing is read any more", async () => {
    const w = await world();
    await w.svc.remove();
    assert.strictEqual(fs.existsSync(path.join(w.home, ".kural", "remote")), false);
    assert.strictEqual(w.svc.ctl, null);
    assert.strictEqual(w.svc.view().setUp, false);
    await w.close();
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  process.exit(0);
})();
