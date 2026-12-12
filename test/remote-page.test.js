// Kural Remote's part of the Kural Settings page (media/settings.js: the overview's card and the Remote view), run on a
// small DOM: each setup step opens only after the one before, the token field is emptied once it's saved, the unlock
// key comes only in a reply, the buttons post what lib/remote/index.js expects, and the state the page gets from the
// host never holds the token or the secret (lib/remote/index.js ui.state on a real service).
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

function dom() {
  const nodes = [], listeners = {}, sent = [], document = { activeElement: null };
  function node(tag, text = "") {
    const classes = new Set(), attrs = {}, events = {};
    const n = { tag, nodeType: tag === "#text" ? 3 : 1, children: [], attrs, events, value: "", checked: false, disabled: false,
      style: { setProperty() {} }, dataset: {}, open: false,
      get className() { return [...classes].join(" "); }, set className(s) { classes.clear(); String(s).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, v) => v ? classes.add(c) : classes.delete(c) },
      get textContent() { return text + this.children.map((c) => c.textContent).join(""); }, set textContent(s) { text = String(s); this.children = []; },
      append(...kids) { this.children.push(...kids.map((k) => typeof k === "object" ? k : node("#text", String(k)))); },
      replaceChildren(...kids) { this.children = []; text = ""; this.append(...kids); },
      setAttribute(k, v) { attrs[k] = String(v); if (["id", "type", "disabled"].includes(k)) this[k] = k === "disabled" ? true : String(v); },
      getAttribute(k) { return attrs[k]; }, addEventListener(t, f) { (events[t] || (events[t] = [])).push(f); },
      focus() { document.activeElement = this; }, scrollIntoView() {},
      trigger(t) { for (const f of events[t] || []) f({ target: this }); },
    }; nodes.push(n); return n;
  }
  document.documentElement = node("html"); document.createElement = (tag) => node(tag); document.createTextNode = (s) => node("#text", s);
  document.getElementById = (id) => nodes.find((n) => n.id === id);
  const window = { addEventListener: (type, f) => (listeners[type] || (listeners[type] = [])).push(f), scrollTo() {} };
  // (media/qr/qrcode.js is a plain script: it sets window.qrcode. The stand-in DOM has no canvas, so no picture is drawn.)
  const run = (js) => new Function("acquireVsCodeApi", "document", "window", "setInterval", "setTimeout", "clearTimeout", js)(() => ({ postMessage: (m) => sent.push(m) }), document, window, () => 0, () => 0, () => {});
  const all = (pred, from = nodes) => from.filter(pred);
  const text = () => document.getElementById("app").textContent;
  const button = (label) => {
    const walk = (n) => [n, ...n.children.flatMap(walk)];
    return walk(document.getElementById("app")).find((n) => n.tag === "button" && n.textContent.trim().includes(label));
  };
  return { node, nodes, document, window, sent, run, all, text, button, message: (data) => { for (const f of listeners.message || []) f({ data }); } };
}

const base = { type: "state", cards: [{ id: "claude", name: "Claude", state: "on", who: "me", what: "", windows: [], tokens: null }],
  moods: { mine: [], builtIn: [], examples: [], limits: {}, hidden: [] }, shortcuts: { mine: [], limits: {} }, version: "test",
  usageSwitch: { enabled: false, threshold: 70, limits: {} }, learn: null, connectors: { claude: { supported: true } }, fullSetup: true };
const remote = (over = {}) => ({ setUp: false, corrupt: false, problem: null, bot: null, tokenEnd: null, groupsOff: true, pairing: null, pendingPair: null,
  paired: null, enrolled: false, enrolling: false, consent: false, on: false, paused: null, unlockedUntil: 0, awake: false, folder: null, serving: false,
  strangers: 0, here: "kural", trusted: true, servesHere: true, problemText: null, pausedText: null, autoWarning: "Auto mode is unrestricted.", ...over });

function page() {
  const d = dom(); d.node("div").id = "app";
  d.run(fs.readFileSync(path.join(__dirname, "../extension/media/qr/qrcode.js"), "utf8").replace(/^/, "var window_ = window;\n") + "\nwindow.qrcode = qrcode;");
  d.run(fs.readFileSync(path.join(__dirname, "../extension/media/settings.js"), "utf8"));
  return d;
}
const shown = (d) => { const walk = (n) => [n, ...n.children.flatMap(walk)]; return walk(d.document.getElementById("app")); };
const steps = (d) => shown(d).filter((n) => n.tag === "div" && /(^|\s)step(\s|$)/.test(n.className));
const open = (n) => !/\bshut\b/.test(n.className);

(async () => {
  await check("the overview: a Remote card that says it isn't set up, and Set up opens Remote's view", () => {
    const d = page();
    d.message({ ...base, remote: remote() });
    assert.match(d.text(), /Kural Remote \(Telegram\)/);
    assert.match(d.text(), /Not set up/);
    d.button("Set up").trigger("click");
    assert.match(d.text(), /Make the bot/);
  });

  await check("setup: only step 1 is open at first; the token is posted, then its field is emptied", () => {
    const d = page();
    d.message({ ...base, remote: remote(), section: "remote" });
    d.message({ type: "show", section: "remote" });
    let s = steps(d);
    assert.deepStrictEqual(s.map(open), [true, false, false, false]);
    const inputs = shown(d).filter((n) => n.tag === "input" && n.attrs.type === "password");
    inputs[0].value = "123456789:AAEexampleTOKENexampleTOKENexample12345";
    d.button("Check the token").trigger("click");
    const msg = d.sent.find((m) => m.type === "remoteToken");
    assert.ok(msg && msg.token.startsWith("123456789:"));
    d.message({ type: "remoteReply", what: "token", ok: true });
    assert.strictEqual(inputs[0].value, "");
    d.message({ ...base, remote: remote({ setUp: true, bot: { name: "Home", username: "home_bot" }, tokenEnd: "2345" }) });
    s = steps(d);
    assert.deepStrictEqual(s.map(open), [true, true, false, false]);
    assert.match(d.text(), /@home_bot/); assert.match(d.text(), /…2345/);
  });

  await check("a token error is shown and nothing is emptied", () => {
    const d = page();
    d.message({ ...base, remote: remote() }); d.message({ type: "show", section: "remote" });
    const input = shown(d).filter((n) => n.tag === "input" && n.attrs.type === "password")[0];
    input.value = "bad";
    d.button("Check the token").trigger("click");
    d.message({ type: "remoteReply", what: "token", error: "Telegram didn't accept this token." });
    assert.match(d.text(), /didn't accept/);
    assert.strictEqual(input.value, "bad");
  });

  await check("pairing: the code and the bot to send it to; then who asked, with Yes and No", () => {
    const d = page();
    const r = remote({ setUp: true, bot: { name: "Home", username: "home_bot" }, tokenEnd: "2345" });
    d.message({ ...base, remote: r }); d.message({ type: "show", section: "remote" });
    d.button("Show a pairing code").trigger("click");
    assert.strictEqual(d.sent.at(-1).type, "remotePairing");
    d.message({ ...base, remote: { ...r, pairing: { code: "7319-4402", link: "https://t.me/home_bot?start=73194402", until: Date.now() + 600000 } } });
    assert.match(d.text(), /\/pair 7319-4402/);
    d.message({ ...base, remote: { ...r, pendingPair: { id: 4242, name: "Adithya", username: "adithya" } } });
    assert.match(d.text(), /Telegram ID 4242/);
    d.button("Yes, pair").trigger("click");
    assert.deepStrictEqual(d.sent.at(-1), { type: "remotePair", yes: true });
  });

  await check("unlock code: the key only from a reply, grouped by four; the code is checked; then step 4 opens", () => {
    const d = page();
    const r = remote({ setUp: true, bot: { name: "Home", username: "home_bot" }, paired: { name: "Adithya" } });
    d.message({ ...base, remote: r }); d.message({ type: "show", section: "remote" });
    assert.deepStrictEqual(steps(d).map(open), [true, true, true, false]);
    assert.doesNotMatch(d.text(), /GEZD/);
    d.button("Show the key").trigger("click");
    assert.strictEqual(d.sent.at(-1).type, "remoteEnroll");
    d.message({ type: "remoteReply", what: "enroll", data: { secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", uri: "otpauth://totp/x?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" } });
    assert.match(d.text(), /GEZD GNBV GY3T/);
    assert.match(d.text(), /Microsoft Authenticator/);
    const code = shown(d).filter((n) => n.tag === "input" && /\bcode\b/.test(n.className))[0];
    code.value = "123456";
    d.button("Check the code").trigger("click");
    assert.deepStrictEqual(d.sent.at(-1), { type: "remoteConfirmEnroll", code: "123456" });
    d.message({ type: "remoteReply", what: "confirmEnroll", error: "That code didn't match." });
    assert.match(d.text(), /didn't match/);
    d.message({ type: "remoteReply", what: "confirmEnroll", ok: true });
    d.message({ ...base, remote: { ...r, enrolled: true } });
    assert.doesNotMatch(d.text(), /GEZD/);   // (gone once it's set up)
    assert.deepStrictEqual(steps(d).map(open), [true, true, true, true]);
    assert.match(d.text(), /Auto mode is unrestricted/);
    assert.match(d.text(), /nobody watching/);
    d.button("Turn on Kural Remote").trigger("click");
    assert.strictEqual(d.sent.at(-1).type, "remoteConsent");
  });

  await check("set up: the rows, and Pause, Lock now, the log, Unpair and Remove post their messages", () => {
    const d = page();
    const r = remote({ setUp: true, bot: { name: "Home", username: "home_bot" }, paired: { name: "Adithya" }, enrolled: true, consent: true, on: true,
      unlockedUntil: Date.now() + 41 * 3600000, folder: "kural", strangers: 2 });
    d.message({ ...base, remote: r }); d.message({ type: "show", section: "remote" });
    const t = d.text();
    assert.match(t, /Paired with/); assert.match(t, /kural \(this window\)/); assert.match(t, /unlocked for 41 more hours/);
    assert.match(t, /run in Auto/); assert.match(t, /2 messages from other Telegram accounts/);
    for (const [label, type] of [["Pause", "remotePause"], ["Lock now", "remoteLock"], ["Show what was sent", "remoteLog"], ["Unpair", "remoteUnpair"], ["Remove", "remoteRemove"]]) {
      d.button(label).trigger("click");
      assert.strictEqual(d.sent.at(-1).type, type, label);
    }
    const awake = shown(d).filter((n) => n.tag === "input" && n.attrs.type === "checkbox").pop();
    awake.checked = true; awake.trigger("change");
    assert.deepStrictEqual(d.sent.at(-1), { type: "remoteAwake", on: true });
    d.message({ ...base, remote: { ...r, on: false, paused: "lock", pausedText: "locked from your phone", unlockedUntil: 0 } });
    assert.match(d.text(), /Off: locked from your phone/);
    d.button("Turn on").trigger("click");
    assert.strictEqual(d.sent.at(-1).type, "remoteResume");
  });

  await check("the host's state for the page never holds the token or the unlock secret", async () => {
    const Module = require("module"), load = Module._load;
    const vscode = { workspace: { isTrusted: true, workspaceFolders: [], onDidGrantWorkspaceTrust: () => ({}), onDidChangeWorkspaceFolders: () => ({}),
        registerTextDocumentContentProvider: () => ({}), getConfiguration: () => ({ get: (_, d) => d }) },
      window: { createStatusBarItem: () => ({ show() {}, hide() {}, dispose() {} }), showWarningMessage: async () => undefined },
      commands: { registerCommand: () => ({}), executeCommand: () => {} }, env: { openExternal() {} }, extensions: { getExtension: () => null },
      Uri: { parse: (s) => ({ s }) }, EventEmitter: class { constructor() { this.event = () => {}; } fire() {} dispose() {} },
      StatusBarAlignment: { Right: 2 }, ThemeColor: class {}, MarkdownString: class { appendMarkdown() {} appendText() {} } };
    Module._load = function (r, ...a) { return r === "vscode" ? vscode : load.call(this, r, ...a); };
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "kural-remote-page-"));
    const realHome = os.homedir;
    os.homedir = () => home;
    try {
      const { registerRemote } = require("../extension/lib/remote");
      const { FakeTelegram, TOKEN } = require("./fake-telegram");
      const fake = new FakeTelegram(); await fake.start();
      process.env.KURAL_TELEGRAM_API = fake.base;
      const context = { subscriptions: [] };
      const chat = { isReady: () => true, remoteStatus: () => ({ state: "idle" }), remoteSend: async () => ({ ok: true }), remoteAnswer: () => true, remoteStop() {} };
      const page = { push() {} };
      const r = registerRemote(context, { chat, page });
      const replies = [];
      await page.remote.onPage({ type: "remoteToken", token: TOKEN, name: "Home" }, (x) => replies.push(x));
      await page.remote.onPage({ type: "remoteEnroll" }, (x) => replies.push(x));
      const state = JSON.stringify(page.remote.state());
      assert.ok(!state.includes(TOKEN.split(":")[1]), "token in the page's state");
      assert.ok(!state.includes(r.service.pendingSecret), "secret in the page's state");
      assert.ok(replies.some((x) => x.what === "enroll" && x.data && x.data.secret === r.service.pendingSecret));
      await r.service.dispose(); await fake.stop();
      delete process.env.KURAL_TELEGRAM_API;
    } finally { os.homedir = realHome; Module._load = load; }
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  process.exit(0);
})();
