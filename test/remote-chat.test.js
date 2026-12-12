// Kural Remote's side of the chat (lib/chat/index.js: remoteTab, remoteSend, remoteStatus, remoteAnswer, remoteEvent,
// notify, finishReply): the phone's own Auto tab, "From your phone" on its messages, the events Remote hears even while
// you look at the chat, the files count on "done", Stop, and a question answered from the phone. The real chat code
// with a stand-in program, like test/queue.test.js.
const assert = require("assert"), Module = require("module");
const load = Module._load;
const vscode = { workspace: { isTrusted: true, workspaceFolders: [], textDocuments: [], getConfiguration: () => ({ get: (_, d) => d }) },
  window: { state: { focused: true } }, env: { appRoot: "/unused" }, commands: { executeCommand: () => {} }, Uri: { file: (f) => ({ scheme: "file", fsPath: f }) } };
const proxy = new Proxy(vscode, { get: (o, k) => o[k] || new Proxy(function () {}, { get: () => () => {} }) });
Module._load = function (r, ...a) { return r === "vscode" ? proxy : load.call(this, r, ...a); };
const { ChatView } = require("../extension/lib/chat");
const { Attachments } = require("../extension/lib/chat/attachments");
const { REMOTE_NOTE } = require("../extension/lib/chat/prompts");
const brain = require("../extension/lib/ai");
brain.providerOf = (model) => ({ ready: () => true, label: model, id: brain.engineOf(model) });

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const tick = () => new Promise((r) => setTimeout(r, 5));

function fixture() {
  const chat = Object.create(ChatView.prototype), posted = [], sent = [], events = [];
  let made = 0;
  Object.assign(chat, { tabs: [], routingJobs: new Map(), runtime: new Map(), localReady: new Map(), attachments: new Attachments(),
    panes: [], post: (m) => posted.push(m), postTo: (_, m) => posted.push(m), postTabs: () => {}, save: () => {}, remember: () => {}, isReady: () => true,
    endDevice: () => {}, shown: () => true, onScreen: () => true, warm: () => {}, here: { key: "w", name: "kural" }, clearNotice: () => {}, notifier: null,
    lastChoices: () => ({ model: "sonnet", effort: "medium", mode: "agent", mood: "default" }), activate: () => {}, cur: () => null,
    buildPrompt: async (text) => text, prepareLocal: async () => ({ ok: true }), procKey: (t) => t.model, projectRoots: () => ["/p"], root: () => "/p",
    changes: { summary: () => [{ file: "/p/a.js", rel: "a.js" }, { file: "/p/b.js", rel: "b.js" }] },
    summarizeTitle: () => {}, usageOptions: () => ({ enabled: false }), switchUsage: async () => {},
    startProc: (t) => {
      made++;
      const r = { proc: { echoes: true, exited: false, send: (c) => sent.push(c), kill: () => {}, setModel: () => {}, interrupt() { this.interrupted = true; }, request: async () => ({}) },
        procKey: t.model, agents: new Map(), perms: new Map(), tasks: new Map(), steers: [], expect: [] };
      chat.runtime.set(t.id, r); return r;
    },
  });
  chat.remote = { event: (kind, info) => { events.push([kind, info]); } };
  const r = (tab) => chat.runtime.get(tab.id);
  const result = (tab, extra = {}) => chat.onClaude(tab, r(tab), { type: "result", subtype: "success", is_error: false, result: "done", ...extra });
  const say = (tab, text) => chat.onClaude(tab, r(tab), { type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
  return { chat, posted, sent, events, r, result, say, made: () => made };
}

(async () => {
  await check("the phone's tab: one Auto chat, found again; /new makes another; a closed one is replaced", async () => {
    const f = fixture();
    assert.strictEqual(f.chat.remoteTab(), null);
    const a = f.chat.remoteTab({ create: true });
    assert.ok(a.remote); assert.strictEqual(a.mode, "auto"); assert.strictEqual(a.title, "From your phone");
    assert.strictEqual(f.chat.remoteTab({ create: true }), a);
    a.createdAt = 1;
    const b = f.chat.remoteTab({ create: true, fresh: true });
    assert.notStrictEqual(b, a);
    assert.strictEqual(f.chat.remoteTab(), b);
    f.chat.tabs = f.chat.tabs.filter((t) => t !== b && t !== a);
    const c = f.chat.remoteTab({ create: true });
    assert.ok(c !== a && c !== b && c.remote);
    assert.strictEqual(f.chat.summary(c).remote, true);
  });

  await check("a request from the phone: a message marked 'phone'; while it works, a queued one marked too", async () => {
    const f = fixture();
    assert.deepStrictEqual(await f.chat.remoteSend("add retry logic"), { ok: true });
    const tab = f.chat.remoteTab();
    assert.strictEqual(tab.messages[0].origin, "phone");
    assert.strictEqual(f.sent[0], "add retry logic");
    assert.strictEqual(tab.status, "running");
    f.r(tab).turn.dispatched = true;
    f.chat.onClaude(tab, f.r(tab), { type: "user", isReplay: true, message: { role: "user", content: f.sent[0] } });
    assert.deepStrictEqual(await f.chat.remoteSend("also the docs"), { ok: true });
    f.chat.onClaude(tab, f.r(tab), { type: "user", isReplay: true, message: { role: "user", content: f.sent[1] } });
    const steer = tab.messages[1].blocks.find((b) => b.k === "steer");
    assert.strictEqual(steer.origin, "phone");
    // (A message typed at the computer isn't marked.)
    const other = f.chat.newTab(false);
    await f.chat.send(other, [{ t: "text", v: "local" }], []);
    assert.strictEqual(other.messages[0].origin, undefined);
  });

  await check("not trusted, or nothing set up: no request", async () => {
    const f = fixture();
    vscode.workspace.isTrusted = false;
    assert.deepStrictEqual(await f.chat.remoteSend("x"), { error: "untrusted" });
    vscode.workspace.isTrusted = true;
    f.chat.isReady = () => false;
    assert.deepStrictEqual(await f.chat.remoteSend("x"), { error: "setup" });
    assert.strictEqual(f.sent.length, 0);
  });

  await check("status: idle, then working with its last step", async () => {
    const f = fixture();
    assert.deepStrictEqual(f.chat.remoteStatus(), { state: "idle" });
    await f.chat.remoteSend("go");
    const tab = f.chat.remoteTab();
    tab.messages[1].blocks.push({ k: "tool", name: "Bash" });
    const st = f.chat.remoteStatus();
    assert.strictEqual(st.state, "running"); assert.strictEqual(st.tool, "Bash"); assert.ok(st.since > 0);
  });

  await check("done: Remote hears it even while you look at the chat, with the files and commands counted", async () => {
    const f = fixture();
    await f.chat.remoteSend("go");
    const tab = f.chat.remoteTab();
    tab.messages[1].blocks.push({ k: "tool", name: "Bash" }, { k: "tool", name: "Bash" }, { k: "tool", name: "Read" });
    f.say(tab, "Added the retry. ");
    f.result(tab);
    const done = f.events.find((e) => e[0] === "done");
    assert.ok(done, JSON.stringify(f.events));
    assert.strictEqual(done[1].changes, 2); assert.strictEqual(done[1].commands, 2);
    assert.match(done[1].text, /Added the retry/);
    assert.ok(done[1].ms >= 0);
  });

  await check("only the phone's chat: another chat's answer isn't sent to the phone", async () => {
    const f = fixture();
    const other = f.chat.newTab(false);
    await f.chat.send(other, [{ t: "text", v: "local work" }], []);
    f.result(other);
    assert.deepStrictEqual(f.events, []);
  });

  await check("Stop: the phone's stop interrupts the chat; Remote hears 'stopped'", async () => {
    const f = fixture();
    await f.chat.remoteSend("go");
    const tab = f.chat.remoteTab();
    f.chat.remoteStop();
    assert.ok(f.r(tab).proc.interrupted);
    f.chat.onClaude(tab, f.r(tab), { type: "result", subtype: "error_during_execution", is_error: true });
    assert.ok(f.events.some((e) => e[0] === "stopped"));
    assert.ok(!f.events.some((e) => e[0] === "done"));
  });

  await check("a question: Remote gets it with its options; the phone's pick answers the card; then 'answered'", async () => {
    const f = fixture();
    await f.chat.remoteSend("go");
    const tab = f.chat.remoteTab(), r = f.r(tab);
    const questions = [{ question: "Retry forever, or give up after 5 tries?", options: [{ label: "Forever" }, { label: "5 tries" }] }];
    const waiting = f.chat.askUser(tab, r, { input: { questions } });
    await tick();
    const q = f.events.find((e) => e[0] === "question");
    assert.ok(q); assert.deepStrictEqual(q[1].questions, questions);
    assert.strictEqual(f.chat.remoteAnswer("nope", 0), false);
    assert.strictEqual(f.chat.remoteAnswer(q[1].pid, 1), true);
    const out = await waiting;
    assert.deepStrictEqual(out.updatedInput.answers, { "Retry forever, or give up after 5 tries?": "5 tries" });
    assert.ok(f.events.some((e) => e[0] === "answered" && e[1].pid === q[1].pid));
    // (Answered once: a second answer finds nothing.)
    assert.strictEqual(f.chat.remoteAnswer(q[1].pid, 0), false);
  });

  await check("a question answered in the phone's own words", async () => {
    const f = fixture();
    await f.chat.remoteSend("go");
    const tab = f.chat.remoteTab();
    const waiting = f.chat.askUser(tab, f.r(tab), { input: { questions: [{ question: "Name?", options: ["a", "b"] }] } });
    await tick();
    const pid = f.events.find((e) => e[0] === "question")[1].pid;
    assert.ok(f.chat.remoteAnswer(pid, "call it retryPolicy"));
    assert.deepStrictEqual((await waiting).updatedInput.answers, { "Name?": "call it retryPolicy" });
  });

  await check("the instruction: only the phone's chat gets the note about its first sentence", () => {
    assert.match(REMOTE_NOTE, /first sentence|one plain sentence/);
    const src = require("fs").readFileSync(require.resolve("../extension/lib/chat/index.js"), "utf8");
    assert.ok(src.includes("(tab.remote ? REMOTE_NOTE : \"\")"));
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  process.exit(0);
})();
