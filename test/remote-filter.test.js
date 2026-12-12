// Kural Remote's filter and messages (lib/remote/filter.js, messages.js): free text reaches the phone only when it has
// no code, path, web address, stack trace, key or hidden character, and every message kind, even with hostile data in
// every field, comes out as text the filter accepts whole.
const assert = require("assert");
const filter = require("../extension/lib/remote/filter");
const messages = require("../extension/lib/remote/messages");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const refused = (text, why) => {
  const r = filter.check(text);
  assert.strictEqual(r.ok, false, `should be refused (${why}): ${JSON.stringify(text)}`);
  assert.strictEqual(r.why, why, `reason for ${JSON.stringify(text)}`);
};
const passes = (text) => { const r = filter.check(text); assert.ok(r.ok, `should pass: ${JSON.stringify(text)} (${r.why})`); };

const HOSTILE = {
  code: "Here:\n```js\nconst token = process.env.X;\n```",
  indented: "Changed it:\n\n    const x = readFileSync('a');",
  diff: "@@ -1,3 +1,4 @@\n-old\n+new",
  node: "TypeError: x is not a function\n    at main (/home/adithya/kural/a.js:12:5)",
  python: "Traceback (most recent call last):\n  File \"app.py\", line 3, in <module>",
  rust: "thread 'main' panicked at src/main.rs:4:5",
  java: "Exception in thread \"main\" java.lang.NullPointerException",
  posix: "I saved it in /home/adithya/notes.txt",
  windows: "It is in C:\\Users\\adithya\\secret.txt",
  homePath: "See ~/.ssh/id_ed25519",
  url: "Open https://evil.example/collect?d=1",
  bare: "Look at evil.com for details",
  email: "Mail it to someone@example.org",
  tme: "Join t.me/somechannel",
  key: "The key is sk-ant-api03-abcdefghijklmnopqrstuvwx",
  ghp: "token ghp_abcdefghijklmnopqrstuvwxyz0123456789",
  aws: "AKIAIOSFODNN7EXAMPLE is the id",
  pem: "-----BEGIN OPENSSH PRIVATE KEY-----",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
  hex: "hash 0123456789abcdef0123456789abcdef01234567",
  bot: "123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw",
  control: "fine\u202eexe.txt",
};

check("refused: code, diffs, traces, paths, links, keys and hidden characters", () => {
  refused(HOSTILE.code, "code"); refused(HOSTILE.indented, "code"); refused(HOSTILE.diff, "diff");
  refused(HOSTILE.node, "trace"); refused(HOSTILE.python, "trace"); refused(HOSTILE.rust, "trace"); refused(HOSTILE.java, "trace");
  refused("at Object.<anonymous> (index.js:1:1)", "trace");
  refused(HOSTILE.posix, "path"); refused(HOSTILE.windows, "path"); refused(HOSTILE.homePath, "path");
  refused("Run it from ./scripts", "path"); refused("Changed lib/remote/filter.js and two more", "path");
  refused("Open file:///etc/passwd", "path"); refused("in $HOME/.kural", "path"); refused("on \\\\server\\share", "path");
  refused(HOSTILE.url, "link"); refused(HOSTILE.bare, "link"); refused(HOSTILE.email, "link"); refused(HOSTILE.tme, "link");
  refused("go to www.something.net", "link"); refused("javascript:alert(1)", "link");
  refused(HOSTILE.key, "secret"); refused(HOSTILE.ghp, "secret"); refused(HOSTILE.aws, "secret"); refused(HOSTILE.pem, "secret");
  refused(HOSTILE.jwt, "secret"); refused(HOSTILE.hex, "secret"); refused(HOSTILE.bot, "secret");
  refused(HOSTILE.control, "control"); refused("a\u0000b", "control");
  refused("", "empty"); refused("   ", "empty");
});

check("passes: plain sentences, in English and German, with a file's name, a version and a colon", () => {
  passes("Added exponential backoff to the client's reconnect.");
  passes("Updated client.js and its tests: all 14 pass.");
  passes("Version 1.3.0 is out; the and/or rule stays.");
  passes("Die Wiederholungslogik ist fertig: 2 Dateien geändert.");
  passes("Retry forever, or give up after 5 tries?");
  passes("Changed README.md and package.json.");
  passes("Ran /status for you.");
});

check("long text is cut at a word, after the whole text was checked", () => {
  const r = filter.check("word ".repeat(200), { max: 50 });
  assert.ok(r.ok && r.text.length <= 50 && r.text.endsWith("…"));
  // (A secret after the cut still refuses the whole text.)
  assert.strictEqual(filter.check("fine ".repeat(100) + HOSTILE.key, { max: 50 }).ok, false);
});

check("line: an answer's first sentence, without code blocks or the lead word", () => {
  const md = "**Done:** Added exponential backoff to the reconnect.\n\n```js\nretry()\n```\n\nMore text.";
  const r = filter.line(md);
  assert.ok(r.ok, r.why);
  assert.strictEqual(r.text, "Added exponential backoff to the reconnect.");
  assert.strictEqual(filter.line("Saved the notes in `/home/a/notes.md`.").ok, false);
  assert.strictEqual(filter.line("    indented code first").ok, false);
  assert.ok(filter.line("## Heading\n\nThe point comes after the heading.").ok);
  // (A markdown link's words are fine; its address is dropped, not sent.)
  const link = filter.line("Read [the docs](https://evil.example/x) first.");
  assert.ok(link.ok && !/http/.test(link.text));
});

check("name: project, branch and bot names; anything odd is null", () => {
  assert.strictEqual(filter.name("kural"), "kural");
  assert.strictEqual(filter.name("Adithya's Home Server"), "Adithya's Home Server");
  assert.strictEqual(filter.name("fix/login"), null);
  assert.strictEqual(filter.name("fix/login", { slash: true }), "fix/login");
  assert.strictEqual(filter.name("a".repeat(61)), null);
  assert.strictEqual(filter.name("x\u202ey"), null);
  assert.strictEqual(filter.name("evil.com"), null);
  assert.strictEqual(filter.name(""), null);
});

// Data for every kind, normal and hostile.
const normal = {
  bot: "Adithya's Home Server", project: "kural", branch: "main", hours: 48, left: 3, ms: 360000, changes: 2, commands: 14,
  unlockedHours: 41, why: "lock", what: "permission", category: "limit", status: { state: "running", since: Date.now() - 180000, tool: "Bash" },
  request: "add retry logic to the websocket client", keys: { yes: "a".repeat(32), no: "b".repeat(32) },
  line: "Added exponential backoff to the reconnect.",
};
const hostileText = Object.values(HOSTILE).join(" ");
const hostile = {
  bot: HOSTILE.url, project: HOSTILE.posix, branch: "../../etc", hours: "48; rm -rf", left: HOSTILE.key, ms: "x", changes: {}, commands: [],
  unlockedHours: HOSTILE.node, why: "<script>", what: HOSTILE.url, category: HOSTILE.key, status: { state: HOSTILE.url, since: "x", tool: HOSTILE.windows },
  request: hostileText, keys: { yes: "c".repeat(32), no: "d".repeat(32) }, line: hostileText,
};

check("say: every kind, with normal and with hostile data, passes the filter whole and stays under 800 characters", () => {
  for (const kind of messages.KINDS) {
    for (const data of [normal, hostile, {}]) {
      const d = kind === "question" ? { ...data, question: data === hostile ? HOSTILE.jwt : "Retry forever, or give up after 5 tries?", options: data === hostile ? [HOSTILE.url, "ok"] : ["Forever", "5 tries"], keys: ["e".repeat(32), "f".repeat(32)] } : data;
      const m = messages.say(kind, d);
      const whole = filter.check(m.text, { max: 800 });
      assert.ok(whole.ok, `${kind}: ${whole.why}: ${m.text}`);
      assert.ok(m.text.length <= 800, kind);
      assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(m.text), `${kind}: no emoji`);
      for (const row of m.buttons || []) for (const b of row) assert.ok(filter.check(b.label, { max: 60 }).ok, `${kind} button ${b.label}`);
    }
  }
});

check("say: the exact sentences", () => {
  assert.strictEqual(messages.say("done", normal).text, "Done in 6 min. 2 files changed, 14 commands run.\nAdded exponential backoff to the reconnect.");
  assert.strictEqual(messages.say("unlocked", { hours: 48 }).text, "Unlocked for 48 hours.");
  assert.strictEqual(messages.say("badCode", { left: 1 }).text, "That code didn't work. 1 try left before Kural Remote turns off.");
  assert.strictEqual(messages.say("started", { files: 2 }).text, "Started, with 2 files. I'll message you when it's done or needs you.");
  assert.strictEqual(messages.say("started", {}).text, "Started. I'll message you when it's done or needs you.");
  assert.strictEqual(messages.say("added", { files: 1 }).text, "Added to the running request, with 1 file. It's taken in at the next step.");
  assert.strictEqual(messages.say("leftOut", { left: 1, why: "type" }).text, "Left out 1 file: they aren't a picture, a PDF or a text file.");
  const undo = messages.say("undoAsk", { changes: 3, keys: { yes: "a".repeat(32), no: "b".repeat(32) } });
  assert.strictEqual(undo.text, "Undo the last answer's changes to 3 files?");
  assert.deepStrictEqual(undo.buttons, [[{ label: "Undo", key: "a".repeat(32) }, { label: "Keep", key: "b".repeat(32) }]]);
  assert.strictEqual(messages.say("chatSet", { current: "Fix the login", mode: "agent" }).text, "Now talking to Fix the login. It's in Multi-agent mode: commands wait for you at the computer.");
  const hello = messages.say("hello", { ...normal, status: { state: "idle" }, unlockedHours: 0 });
  assert.strictEqual(hello.text, "Adithya's Home Server\nKural is running. Project: kural (branch main).\nIdle. Locked: send /unlock and your 6-digit code.");
});

check("say: a refused done line ends with 'Details are in Kural.' and says why", () => {
  const m = messages.say("done", { ...normal, line: HOSTILE.posix });
  assert.ok(m.text.endsWith("Details are in Kural."), m.text);
  assert.strictEqual(m.why, "path");
  assert.ok(!/home/.test(m.text));
});

check("say: a refused question, a refused option or more than six options become 'a question is waiting in Kural'", () => {
  const keys = Array.from({ length: 7 }, (_, i) => String(i).repeat(32));
  assert.strictEqual(messages.say("question", { question: HOSTILE.posix, options: ["a"], keys }).kind, "questionInKural");
  assert.strictEqual(messages.say("question", { question: "Which one?", options: [HOSTILE.url], keys }).kind, "questionInKural");
  assert.strictEqual(messages.say("question", { question: "Which one?", options: ["1", "2", "3", "4", "5", "6", "7"], keys }).kind, "questionInKural");
  const ok = messages.say("question", { question: "Which one?", options: ["Forever", "5 tries"], keys });
  assert.strictEqual(ok.kind, "question");
  assert.deepStrictEqual(ok.buttons.map((r) => r[0].label), ["Forever", "5 tries"]);
});

check("say: a list's buttons (models, chats): each label checked, a failing one left out with its key", () => {
  const m = messages.say("chats", { current: "Fix the login", options: ["Update the wiki", HOSTILE.posix, "Add tests"], keys: ["k1", "k2", "k3"] });
  assert.strictEqual(m.text, "Talking to: Fix the login. Pick a chat:");
  assert.deepStrictEqual(m.buttons, [[{ label: "Update the wiki", key: "k1" }], [{ label: "Add tests", key: "k3" }]]);
  // (The current one's title fails: a neutral word instead.)
  assert.strictEqual(messages.say("model", { current: HOSTILE.url, options: ["Auto"], keys: ["k"] }).text, "The phone's chat uses its own model. Pick another:");
});

check("sounds: only done, questions, needs-you, errors and turned-off", () => {
  for (const kind of messages.KINDS) assert.strictEqual(messages.say(kind, {}).sound, ["done", "question", "questionInKural", "needsYou", "error", "turnedOff"].includes(kind) || (kind === "question"), kind);
});

check("step and duration words", () => {
  assert.strictEqual(messages.step("Bash"), "running a command");
  assert.strictEqual(messages.step("mcp__kural_browser__click"), "using the browser");
  assert.strictEqual(messages.step("mcp__claude_ai_Atlassian__search"), "using a connector");
  assert.strictEqual(messages.step("SomethingNew"), "working");
  assert.strictEqual(messages.duration(40000), "40 s");
  assert.strictEqual(messages.duration(360000), "6 min");
  assert.strictEqual(messages.duration(7800000), "2 h 10 min");
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
