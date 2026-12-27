// Voice mode's Claude Code bridge (extension/lib/voice-mode/bridge.js) on a stand-in chat: a job is a message in the
// chat; its steps become progress, its cards become voice approvals answered through the chat's own card, its end
// becomes done/failed/stopped with what changed. Plus the chat's side: observeTab, tabEvent and answerPermission
// exist and are called where the chat runs steps, cards and the end of an answer.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { Bridge, questionFor, stepWords, summaryOf } = require("../extension/lib/voice-mode/bridge");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

function fakeChat() {
  const c = { sent: [], stopped: 0, answers: [], watchers: new Set(), perms: new Set() };
  c.sendText = (tabId, text) => { c.sent.push([tabId, text]); return Promise.resolve(); };
  c.stop = () => { c.stopped++; };
  c.answerPermission = (tabId, pid, allow) => { c.answers.push([pid, allow]); if (!c.perms.has(pid)) return false; c.perms.delete(pid); c.fire("permissionDone", { pid, state: allow ? "allowed" : "denied" }); return true; };
  c.observe = (tabId, h) => { c.watchers.add(h); return () => c.watchers.delete(h); };
  c.fire = (kind, data) => { for (const h of c.watchers) if (h[kind]) h[kind](data); };
  return c;
}
const collect = (b) => { const ev = []; for (const e of ["progress", "approval", "approval_resolved", "done", "failed", "stopped"]) b.on(e, (p) => ev.push([e, p])); return ev; };
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  await check("start sends the task as a message in the chat; steps become short progress words", async () => {
    const chat = fakeChat(), b = new Bridge({ chat, tabId: "t1" }), ev = collect(b);
    const id = b.start("Refactor parse() in src/tokenizer.js");
    assert.strictEqual(id, 1);
    assert.deepStrictEqual(chat.sent, [["t1", "Refactor parse() in src/tokenizer.js"]]);
    chat.fire("step", { name: "Read", detail: "src/tokenizer.js" });
    chat.fire("step", { name: "Bash", detail: "npm test" });
    assert.deepStrictEqual(ev.map((e) => e[1].text), ["reading tokenizer.js", "running a command"]);
    assert.deepStrictEqual(b.status(), { running: true, step: "running a command", changed: [] });
  });

  await check("a card becomes an approval question; a voice answer goes through the chat's own card", async () => {
    const chat = fakeChat(), b = new Bridge({ chat, tabId: "t1" }), ev = collect(b);
    b.start("Delete the old notes");
    chat.perms.add("p1");
    chat.fire("permission", { pid: "p1", tool: "Bash", input: { command: "rm -f notes-old.txt", description: "Delete notes-old.txt" } });
    assert.deepStrictEqual(ev[0], ["approval", { jobId: 1, id: "p1", question: "Claude Code wants to run a command to delete notes-old.txt. Go ahead?" }]);
    assert.strictEqual(b.answer("p1", false), true);
    assert.deepStrictEqual(chat.answers, [["p1", false]]);
    assert.deepStrictEqual(ev[1], ["approval_resolved", { jobId: 1, id: "p1" }]);
    assert.strictEqual(b.answer("p1", true), false, "an answered card can't be answered again");
  });

  await check("a card clicked on screen resolves the voice question too", async () => {
    const chat = fakeChat(), b = new Bridge({ chat, tabId: "t1" }), ev = collect(b);
    b.start("x");
    chat.fire("permission", { pid: "p9", tool: "Write", input: { file_path: "/a/b/new.js" } });
    assert.match(ev[0][1].question, /create or overwrite the file new\.js/);
    chat.fire("permissionDone", { pid: "p9", state: "allowed" });
    assert.deepStrictEqual(ev[1], ["approval_resolved", { jobId: 1, id: "p9" }]);
  });

  await check("the end: done with a spoken-friendly summary, failed with the error, stopped with what changed", async () => {
    let chat = fakeChat(), b = new Bridge({ chat, tabId: "t1" }), ev = collect(b);
    b.start("x");
    chat.fire("replyDone", { text: "I split it.\n\n```js\ncode()\n```\nAll tests pass.", error: null, changed: ["src/tokenizer.js"] });
    assert.strictEqual(ev[0][0], "done");
    assert.strictEqual(ev[0][1].text, "I split it. (code on screen) All tests pass. Files changed: tokenizer.js.");
    assert.deepStrictEqual(b.status().running, false);
    chat = fakeChat(); b = new Bridge({ chat, tabId: "t1" }); ev.length = 0; b.on("failed", (p) => ev.push(["failed", p]));
    b.start("x"); chat.fire("replyDone", { text: "", error: "Claude's usage limit was reached", changed: [] });
    assert.deepStrictEqual(ev[0][1].text, "Claude's usage limit was reached");
    chat = fakeChat(); b = new Bridge({ chat, tabId: "t1" }); const st = []; b.on("stopped", (p) => st.push(p));
    b.start("x");
    const r = await b.stop();
    assert.strictEqual(chat.stopped, 1); assert.deepStrictEqual(r.changed, []);
    chat.fire("replyDone", { text: "", error: "stopped", changed: ["a.js", "b.js"] });
    assert.strictEqual(st[0].text, "Stopped. Already changed: a.js, b.js.");
  });

  await check("a pending card is resolved when the job ends; nothing more after the end", async () => {
    const chat = fakeChat(), b = new Bridge({ chat, tabId: "t1" }), ev = collect(b);
    b.start("x");
    chat.fire("permission", { pid: "p2", tool: "Edit", input: { file_path: "a.js" } });
    chat.fire("replyDone", { text: "ok", error: null, changed: [] });
    assert.deepStrictEqual(ev.map((e) => e[0]), ["approval", "approval_resolved", "done"]);
    chat.fire("step", { name: "Read", detail: "x" });
    assert.strictEqual(ev.length, 3);
  });

  await check("no chat: start reports a failure instead of throwing", async () => {
    const b = new Bridge({ chat: null, tabId: null }), ev = collect(b);
    b.start("x"); await tick();
    assert.strictEqual(ev[0][0], "failed");
  });

  await check("questionFor and stepWords cover the usual tools; summaries are capped", () => {
    assert.strictEqual(questionFor("Edit", { file_path: "/x/y/app.ts" }), "Claude Code wants to change the file app.ts. Go ahead?");
    assert.strictEqual(questionFor("WebFetch", { url: "https://example.com/a" }), "Claude Code wants to open a web page on example.com. Go ahead?");
    assert.strictEqual(questionFor("mcp__github__create_pr", {}), "Claude Code wants to use the github connector. Go ahead?");
    assert.strictEqual(questionFor("Bash", { command: "npm   test" }), "Claude Code wants to run a command that uses npm. Go ahead?");
    // (seen with real Claude Code: a command with no description; its paths and arguments are never read out)
    assert.strictEqual(questionFor("Bash", { command: "cat notes-old.txt; ls src; git ls-files --error-unmatch notes-old.txt" }),
      "Claude Code wants to run a command that uses cat, ls and git. Go ahead?");
    assert.strictEqual(questionFor("Bash", { command: "cd /x && FOO=1 /usr/bin/rm -rf build | tee a | grep b && make" }),
      "Claude Code wants to run a command that uses rm, tee, grep and more. Go ahead?");
    assert.strictEqual(stepWords({ name: "Grep", detail: "parse" }), "searching the code");
    assert.ok(summaryOf("x".repeat(5000)).length <= 800);
  });

  await check("the chat calls its watchers where steps, cards and answers happen", () => {
    const chat = fs.readFileSync(path.join(__dirname, "../extension/lib/chat/index.js"), "utf8");
    assert.ok(/observeTab\(tabId, handlers\)/.test(chat) && /answerPermission\(tabId, pid, allow\)/.test(chat));
    assert.ok(/this\.tabEvent\(tab, "step"/.test(chat));
    assert.ok(/r\.perms\.set\(pid, resolve\); this\.tabEvent\(tab, "permission"/.test(chat), "the card is registered before voice mode hears of it");
    assert.ok(/this\.tabEvent\(tab, "permissionDone"/.test(chat));
    assert.ok(/this\.tabEvent\(tab, "replyDone"/.test(chat));
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
