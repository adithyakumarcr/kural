// Antigravity (extension/lib/ai/agy.js) against the stand-in test/fake-agy.js: the chat's events, modes, Undo copies,
// commands it isn't allowed to run, Stop, continuing a conversation, logged out.
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path");

if (process.platform === "win32") { console.log("agy: skipped on Windows (the stand-in is a script)"); process.exit(0); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-agy-test-"));
// (agy reads its hooks from ~/.gemini: Kural installs its approval gate there. A home of our own, never the real one.)
process.env.HOME = process.env.USERPROFILE = path.join(tmp, "home");
fs.mkdirSync(process.env.HOME);
process.env.FAKE_AGY_FILE = path.join(tmp, "state");
process.env.FAKE_AGY_LOG = path.join(tmp, "args.log");
fs.writeFileSync(process.env.FAKE_AGY_FILE, "ok");
const BIN = path.join(__dirname, "fake-agy.js");
fs.chmodSync(BIN, 0o755);
const agy = require("../extension/lib/ai/agy");
const usage = require("../extension/lib/ai/usage");
const store = path.join(tmp, "store");
const project = path.join(tmp, "project");
fs.mkdirSync(project);
fs.writeFileSync(path.join(project, "notes.txt"), "one\n");

let fail = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e.stack.split("\n").slice(0, 2).join(" ")); } };
const lastArgs = () => { const l = fs.readFileSync(process.env.FAKE_AGY_LOG, "utf8").trim().split("\n"); return JSON.parse(l[l.length - 1]); };

// Waits until cond() is true (polling), instead of a fixed pause that is too short on a busy computer.
const waitFor = async (cond, what, ms = 15000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`); await new Promise((r) => setTimeout(r, 10)); }
};
// Waits until value() has not changed for quietMs: "nothing more happens" without guessing how long that takes.
const settled = async (value, quietMs = 300, ms = 15000) => {
  const t0 = Date.now(); let last = value(), since = Date.now();
  while (Date.now() - since < quietMs) {
    if (Date.now() - t0 > ms) throw new Error("never settled");
    await new Promise((r) => setTimeout(r, 20));
    const v = value(); if (v !== last) { last = v; since = Date.now(); }
  }
};

// A chat with agy: send messages, collect what the chat would get.
function chat(opts = {}) {
  const events = [], perms = [], waiters = [];
  let exit = null;
  const a = new agy.AgyAgent({ bin: BIN, cwd: project, store, appendSystemPrompt: "Be brief.", mode: "agent", ...opts }, {
    onMessage: (m) => { events.push(m); if (m.type === "result") { const w = waiters.shift(); if (w) w(m); } },
    onPermission: async (req) => { perms.push(req); return { allow: true }; },
    onExit: (info) => { exit = info; for (const w of waiters.splice(0)) w({ type: "exit", ...info }); },
  });
  return {
    a, events, perms, exit: () => exit,
    ask: (text) => new Promise((res) => { waiters.push(res); a.send(text); }),
    text: () => events.filter((m) => m.type === "stream_event" && m.event.delta && m.event.delta.type === "text_delta").map((m) => m.event.delta.text).join(""),
    started: (from) => events.slice(from).some((m) => m.type === "stream_event" && m.event.delta && m.event.delta.text === "."),   // (the slow answer is streaming)
    tools: () => events.filter((m) => m.type === "assistant").flatMap((m) => m.message.content).filter((c) => c.type === "tool_use"),
  };
}

(async () => {
  await check("version, models, login check, limits", async () => {
    assert.strictEqual(await agy.agyVersion(BIN), "1.3.4");
    // One entry per model; its thinking levels go to the intensity.
    const models = await agy.agyModels(BIN);
    assert.deepStrictEqual(models.map((m) => [m.id, m.label]), [["gemini-3.8-flash", "Gemini 3.8 Flash"], ["gemini-3.8-pro", "Gemini 3.8 Pro"], ["claude-sonnet-5", "Claude Sonnet 5"]]);
    assert.deepStrictEqual(Object.keys(models[0].efforts), ["low", "medium", "high"]);
    assert.ok(!models[2].efforts);
    assert.deepStrictEqual(agy.groupModels(models), models);   // (grouping twice changes nothing)
    const a = await agy.agyAuth(BIN);
    assert.strictEqual(a.loggedIn, true); assert.strictEqual(a.email, "tester@example.com");
    const l = await agy.agyLimits(BIN);
    assert.strictEqual(l.windows[0].label, "Gemini"); assert.strictEqual(l.windows[0].usedPercent, 13);
    assert.strictEqual(usage.current("agy").windows.length, 2);
  });

  let first;
  await check("a message streams back as Claude-style events; instructions go before the first message only", async () => {
    const c = first = chat();
    assert.ok(c.a.start());
    const r = await c.ask("hello there");
    assert.strictEqual(r.is_error, false); assert.match(r.result, /You said: hello there/); assert.match(c.text(), /You said: hello there/);
    assert.ok(c.events.some((m) => m.type === "system" && m.subtype === "init"));
    const r2 = await c.ask("again");
    assert.match(r2.result, /You said: again/);
    const args = lastArgs();
    assert.deepStrictEqual(args.slice(args.indexOf("--add-dir"), args.indexOf("--add-dir") + 2), ["--add-dir", project]);
    assert.ok(args.includes("--disable-slash-commands"));
  });

  await check("Agent mode: edits happen after Kural's gate approved them (the chat keeps a copy first, for Undo); commands don't, and the answer says so", async () => {
    const c = first;
    assert.deepStrictEqual([lastArgs().includes("--mode"), lastArgs()[lastArgs().indexOf("--mode") + 1]], [true, "accept-edits"]);
    const r = await c.ask("edit notes");
    assert.match(fs.readFileSync(path.join(project, "notes.txt"), "utf8"), /two/);
    assert.deepStrictEqual(c.perms.map((p) => [p.tool_name, p.input.file_path]), [["Edit", path.join(project, "notes.txt")]]);
    assert.strictEqual(c.perms[0].gate, true);   // (asked through Kural's gate, before agy changed the file)
    assert.strictEqual(c.tools().find((t) => t.name === "Edit").input.file_path, path.join(project, "notes.txt"));
    assert.match(r.result, /added a line/);
    const r2 = await c.ask("run tests");
    assert.match(r2.result, /Not run in Multi-agent mode: `npm test`/); assert.match(r2.result, /Switch to Auto/);
  });

  await check("Stop ends the answer at once; the next message continues the same conversation", async () => {
    const c = first;
    const before = await c.ask("who");
    const conv = /conversation (\S+)/.exec(before.result)[1];
    const from = c.events.length;
    const p = c.ask("slow please");
    await waitFor(() => c.started(from), "the slow answer to start");
    c.a.interrupt();
    const r = await p;
    assert.strictEqual(r.result, "Stopped.");
    const after = await c.ask("who");
    assert.strictEqual(/conversation (\S+)/.exec(after.result)[1], conv);
    assert.ok(lastArgs().includes("--conversation"));
    c.a.kill();
  });

  await check("Auto mode runs commands; a reopened chat continues its conversation without repeating the instructions", async () => {
    const sid = first.a.sessionId;
    const c = chat({ mode: "auto", resume: sid });
    c.a.start();
    const r = await c.ask("run tests");
    assert.match(r.result, /tests pass/);
    assert.ok(lastArgs().includes("--dangerously-skip-permissions"));
    assert.ok(lastArgs().includes("--conversation"));
    assert.strictEqual(c.a.primed, true);
    c.a.kill();
  });

  await check("a conversation agy doesn't know any more: a new one, and the instructions are sent again", async () => {
    const all = JSON.parse(fs.readFileSync(path.join(store, "agy-sessions.json"), "utf8"));
    all["gone"] = { agy: "00000000-dead-beef-0000-000000000000", at: Date.now() };
    fs.writeFileSync(path.join(store, "agy-sessions.json"), JSON.stringify(all));
    const c = chat({ resume: "gone", mode: "plan" });
    c.a.start();
    await c.ask("hi");
    assert.strictEqual(lastArgs()[lastArgs().indexOf("--mode") + 1], "plan");
    assert.notStrictEqual(c.a.conv, "00000000-dead-beef-0000-000000000000");
    c.a.kill();
  });

  await check("a side question's map entry can be forgotten (forget), other chats keep theirs", async () => {
    const a = chat({ resume: undefined, sessionId: "side-1", mode: "plan" });
    a.a.start(); await a.ask("hi");
    const read = () => JSON.parse(fs.readFileSync(path.join(store, "agy-sessions.json"), "utf8"));
    assert.ok(read()["side-1"]);
    a.a.kill(); a.a.forget();
    assert.ok(!read()["side-1"]); assert.ok(read()["gone"] || Object.keys(read()).length >= 1);
  });

  await check("one-shot answers (Ask, commit messages) and Get started's test", async () => {
    assert.match(await agy.askAgy(BIN, { prompt: "name this commit", cwd: project }), /You said: name this commit/);
    const t = await agy.agyTest(BIN, { cwd: project });
    assert.strictEqual(t.ok, true);
  });

  await check("logged out: the chat and the test say to log in", async () => {
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "loggedout");
    assert.strictEqual((await agy.agyAuth(BIN)).loggedIn, false);
    const c = chat();
    c.a.start();
    const r = await c.ask("hello");
    assert.strictEqual(r.is_error, true); assert.strictEqual(r.result, agy.NOT_LOGGED_IN);
    await waitFor(() => c.exit(), "agy to exit");
    assert.strictEqual(c.exit().login, true);
    const t = await agy.agyTest(BIN, { cwd: project });
    assert.strictEqual(t.ok, false); assert.strictEqual(t.login, true);
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "ok");
  });

  await check("the intensity picks Gemini's thinking level", async () => {
    const models = await agy.agyModels(BIN);
    const v = (id, e) => agy.variantFor(models, id, e);
    assert.strictEqual(v("gemini-3.8-flash", "low"), "gemini-3.8-flash-low");
    assert.strictEqual(v("gemini-3.8-flash", "medium"), "gemini-3.8-flash-medium");
    assert.strictEqual(v("gemini-3.8-flash", "max"), "gemini-3.8-flash-high");      // (no Max: the highest there is)
    assert.strictEqual(v("gemini-3.8-pro", "low"), "gemini-3.8-pro-high");          // (only High)
    assert.strictEqual(v("claude-sonnet-5", "high"), "claude-sonnet-5");            // (no levels)
    assert.strictEqual(v("gemini-3.8-flash-high", "low"), "gemini-3.8-flash-high"); // (an exact id stays)
    // Listed plain and with a level: the plain one is Medium, so it stays reachable.
    const both = agy.groupModels([{ id: "g-pro", label: "G Pro" }, { id: "g-pro-high", label: "G Pro (High)" }]);
    assert.deepStrictEqual(both.map((m) => [m.id, m.efforts]), [["g-pro", { high: "g-pro-high", medium: "g-pro" }]]);
    assert.strictEqual(agy.variantFor(both, "g-pro", "medium"), "g-pro");
    const c = chat({ model: "gemini-3.8-flash", models, effort: "low" });
    c.a.start();
    assert.match((await c.ask("hi")).result, /You said: hi/);
    assert.strictEqual(lastArgs()[lastArgs().indexOf("--model") + 1], "gemini-3.8-flash-low");
    c.a.kill();
  });

  await check("a message sent while agy restarts (new model) is answered; one that can't start fails once, not forever", async () => {
    const c = chat();
    c.a.start();
    const p = c.ask("first");
    c.a.setModel("gemini-3.8-pro-high");   // before "init": a restart with the message still waiting
    const r = await p;
    assert.match(r.result, /You said: first/);
    assert.strictEqual(lastArgs()[lastArgs().indexOf("--model") + 1], "gemini-3.8-pro-high");
    // Now agy can't start any more (logged out): the next message gets the reason, and agy isn't started again and again.
    c.a.setModel("gemini-3.8-flash-high");
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "loggedout");
    const before = fs.readFileSync(process.env.FAKE_AGY_LOG, "utf8").split("\n").length;
    const r2 = await c.ask("second");
    assert.strictEqual(r2.is_error, true);
    await settled(() => fs.readFileSync(process.env.FAKE_AGY_LOG, "utf8").split("\n").length);   // (nothing more starts)
    assert.ok(fs.readFileSync(process.env.FAKE_AGY_LOG, "utf8").split("\n").length - before <= 2, "started once");
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "ok");
    c.a.kill();
  });

  await check("a message waiting behind a stopped answer still runs", async () => {
    const c = chat();
    c.a.start();
    const p1 = c.ask("slow one");
    const p2 = c.ask("queued one");
    await waitFor(() => c.started(0), "the slow answer to start");
    c.a.interrupt();
    assert.strictEqual((await p1).result, "Stopped.");
    assert.match((await p2).result, /You said: queued one/);
    c.a.kill();
  });

  await check("a message sent while it answers waits for the next turn, and is echoed only when agy takes it", async () => {
    const c = chat();
    c.a.start();
    const p1 = c.ask("slow one");
    const p2 = c.ask("queued one");
    const echoes = () => c.events.filter((m) => m.type === "user" && m.isReplay).map((m) => m.message.content);
    await waitFor(() => c.started(0), "the slow answer to start");
    assert.deepStrictEqual(echoes(), ["slow one"]);   // the queued one isn't taken yet
    await p1; await p2;
    assert.deepStrictEqual(echoes(), ["slow one", "queued one"]);
    const firstResult = c.events.findIndex((m) => m.type === "result");
    assert.ok(c.events.findIndex((m) => m.isReplay && m.message.content === "queued one") > firstResult);
    c.a.kill();
  });

  await check("switching mode sends that mode's instructions again", async () => {
    const c = chat({ mode: "ask" });
    c.a.start();
    await c.ask("hi");
    const sid = c.a.sessionId;
    c.a.kill();
    const d = chat({ mode: "agent", resume: sid });
    assert.strictEqual(d.a.primed, false);
    d.a.start();
    await d.ask("hi again");
    d.a.kill();
    const e = chat({ mode: "agent", resume: sid });
    assert.strictEqual(e.a.primed, true);
  });

  // The login screen as Get started runs it: agy in a terminal (here: pipes), what it shows fed to loginSession.
  const loginRun = (extraEnv, onCode) => new Promise((done) => {
    const seen = { urls: [], codes: 0, screen: "" };
    let p = null;
    const session = agy.loginSession(BIN, { onUrl: (u) => seen.urls.push(u), onCode: () => { seen.codes++; onCode(seen, p, session); } });
    const env = { ...process.env, ...extraEnv };
    for (const [k, v] of Object.entries(session.env)) { if (v === null) delete env[k]; else env[k] = v; }
    p = require("child_process").spawn(session.shellPath, [], { env, stdio: ["pipe", "pipe", "pipe"] });
    const feed = (d) => { seen.screen += d; session.feed(d); };
    p.stdout.on("data", feed); p.stderr.on("data", feed);
    const finish = () => { clearInterval(t); clearTimeout(cap); session.dispose(); p.once("close", () => done(seen)); p.kill(); setTimeout(() => done(seen), 3000).unref(); };
    const t = setInterval(() => { if (/Signed in/.test(seen.screen)) finish(); }, 100);
    const cap = setTimeout(finish, 15000);
  });

  await check("login screen: Kural finds the Google address and the code question, and types the code in", async () => {
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "loggedout");
    const seen = await loginRun({}, (s, p, session) => { session.codeGiven(); p.stdin.write(`${s.codes === 1 ? "wrong" : "4/kural-test"}\n`); });
    assert.strictEqual(seen.urls.length, 1); assert.match(seen.urls[0], /^https:\/\/accounts\.google\.com\/.*state=xyz$/);
    assert.strictEqual(seen.codes, 2, "asked again after a wrong code");
    assert.strictEqual(fs.readFileSync(process.env.FAKE_AGY_FILE, "utf8"), "ok");
    assert.strictEqual(agy._test.asksForCode("\x1b[1mEnter the authorization code:\x1b[0m "), true);
    assert.strictEqual(agy._test.asksForCode("Signed in as you@example.com"), false);
  });

  await check("login screen: agy opening the browser itself comes to Kural (once), and a wrapped address is found whole", async () => {
    if (process.platform === "win32") return;
    fs.writeFileSync(process.env.FAKE_AGY_FILE, "loggedout");
    const seen = await loginRun({ FAKE_AGY_LOGIN: "browser" }, () => {});
    assert.strictEqual(seen.urls.length, 1); assert.match(seen.urls[0], /^https:\/\/accounts\.google\.com\//);
    assert.strictEqual(fs.readFileSync(process.env.FAKE_AGY_FILE, "utf8"), "ok");
    const wrapped = "To sign in, open:\r\n  https://accounts.google.com/o/oauth2/auth?client_id=x&redirect_\r\nuri=https%3A%2F%2Fa&state=xyz\r\n\r\nWaiting...";
    assert.strictEqual(agy._test.findLoginUrl(wrapped, 0), "https://accounts.google.com/o/oauth2/auth?client_id=x&redirect_uri=https%3A%2F%2Fa&state=xyz");
    assert.strictEqual(agy._test.findLoginUrl("Open https://accounts.google.com/o/auth?x=1\r\nThen come back", 0), "https://accounts.google.com/o/auth?x=1");
  });

  await check("login screen of the real agy 1.3.4 (80 columns): the address is found whole, never a piece of it", async () => {
    // Recorded from agy 1.3.4 after choosing "Google OAuth" (fixtures/): the screen, and what agy gave `open`.
    const screen = fs.readFileSync(path.join(__dirname, "fixtures", "agy-1.3.4-login-screen.bin"), "utf8");
    const real = fs.readFileSync(path.join(__dirname, "fixtures", "agy-1.3.4-login-url.txt"), "utf8").trim();
    assert.strictEqual(agy._test.findLoginUrl(screen, 0), real);
    assert.strictEqual(agy._test.complete(real), true);
    // What Kural opened before: the address cut after its first pieces (Google: "Required parameter is missing").
    assert.strictEqual(agy._test.complete(real.slice(0, real.indexOf("s.googleusercontent"))), false);
    assert.strictEqual(agy._test.complete(real.replace(/&response_type=code/, "")), false);
    // Fed in small pieces, as a terminal does: nothing until the screen is quiet, then the whole address once.
    const urls = [];
    const s = agy.loginSession(BIN, { onUrl: (u) => urls.push(u), quietMs: 150 });
    try {
      for (let i = 0; i < screen.length; i += 40) { s.feed(screen.slice(i, i + 40)); await new Promise((r) => setTimeout(r, 5)); }
      assert.deepStrictEqual(urls, [], "no address while the screen is still being written");
      await new Promise((r) => setTimeout(r, 300));
      assert.deepStrictEqual(urls, [real]);
    } finally { s.dispose(); }
  });

  await check("real agy's logged-out message means \"not logged in\" (Log in, not a failed test)", async () => {
    assert.strictEqual(agy._test.friendly("error: authentication failed or timed out"), agy.NOT_LOGGED_IN);
  });

  await check("an agy older than the gate's version isn't started: the chat says to update it", async () => {
    // (a copy of the stand-in: the version is remembered per program file)
    const old = path.join(tmp, "old-agy.js");
    fs.copyFileSync(BIN, old); fs.chmodSync(old, 0o755);
    process.env.FAKE_AGY_VERSION = "1.2.7";
    try {
      assert.strictEqual(await agy.agyVersion(old), null);   // (Get started: "doesn't start", update)
      fs.writeFileSync(process.env.FAKE_AGY_LOG, "");
      const c = chat({ bin: old });
      assert.ok(c.a.start());
      const r = await c.ask("make a file");
      assert.strictEqual(r.is_error, true);
      assert.strictEqual(r.result, agy.TOO_OLD);
      assert.match(r.result, /1\.3\.4/);
      assert.ok(!fs.readFileSync(process.env.FAKE_AGY_LOG, "utf8").includes("stream-json"));   // agy never ran a conversation
      assert.ok(!fs.existsSync(path.join(project, "c.txt")));
    } finally { delete process.env.FAKE_AGY_VERSION; }
  });

  await check("an old agy: Get started learns its version, and \"Update for me\" runs agy's own update (not the installer)", async () => {
    const old = path.join(tmp, "old-agy-2.js");
    fs.copyFileSync(BIN, old); fs.chmodSync(old, 0o755);
    const updated = `${process.env.FAKE_AGY_FILE || path.join(os.tmpdir(), "kural-fake-agy-state")}.updated`;
    fs.rmSync(updated, { force: true });
    process.env.FAKE_AGY_VERSION = "1.2.16";
    try {
      const { CLIS } = require("../extension/lib/ai/clis");
      assert.strictEqual(await CLIS.agy.version(old), null);
      assert.strictEqual(await CLIS.agy.installedVersion(old), "1.2.16");
      assert.strictEqual(CLIS.agy.minVersion, "1.3.4");
      const installer = require("../extension/lib/ai/install");
      const r = await installer.install("agy", { update: { file: old, args: CLIS.agy.update.args, text: CLIS.agy.update.text } });
      assert.strictEqual(r.ok, true, r.output);
      assert.strictEqual(r.plan.how, "update");
      assert.match(r.output, /Updated to 1\.3\.4/);
      assert.strictEqual(await CLIS.agy.installedVersion(old), "1.3.4");
    } finally { delete process.env.FAKE_AGY_VERSION; fs.rmSync(updated, { force: true }); }
  });

  await check("agy's tool names and parameters → the chat's tools", async () => {
    const d = agy._test.describe;
    assert.deepStrictEqual(d("view_file", { AbsolutePath: "/a/b.py" }, "/x"), { name: "Read", input: { file_path: "/a/b.py" } });
    assert.deepStrictEqual(d("write_to_file", { TargetFile: "c.txt" }, "/x"), { name: "Write", input: { file_path: "/x/c.txt" } });
    assert.strictEqual(d("multi_replace_file_content", { TargetFile: "/a" }, "/x").name, "Edit");
    assert.deepStrictEqual(d("run_command", { CommandLine: "ls -la", Cwd: "/x" }, "/x").input.command, "ls -la");
    assert.strictEqual(d("search_web", { query: "kural" }, "/x").name, "WebSearch");
    assert.strictEqual(d("call_mcp_tool", { ServerName: "s" }, "/x").name, "mcp__agy__call_mcp_tool");
    assert.deepStrictEqual(agy._test.parseUsage("Gemini Models\tWeekly Limit Remaining\t40%").map((w) => w.usedPercent), [60]);
  });

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fail ? `agy: ${fail} FAILED` : "agy: ALL PASS");
  process.exit(fail ? 1 : 0);
})();
