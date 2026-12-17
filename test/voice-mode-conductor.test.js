// Voice mode's conductor (extension/lib/voice-mode/conductor.js) with every part a stand-in (test/voice-mode/fakes.js)
// and a stand-in chat page that plays what it gets: a whole conversation, an interruption with the history cut at the
// bookmark, a backchannel that doesn't stop Kural, a job handed to Claude Code while the talk goes on, voice approvals
// (no, then yes), the helper crashing and coming back, and voice mode turned off. Real parts replace the stand-ins as
// the tracks land (the same scenarios run in the end-to-end tests inside Kural).
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const { Conductor } = require("../extension/lib/voice-mode/conductor");
const F = require("./voice-mode/fakes");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 3000, what = "condition") => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error(`timed out waiting for ${what}`); await sleep(5); } };

// Real parts when a track has landed them, else the stand-ins.
const real = (file, name) => { const p = path.join(__dirname, "../extension/lib/voice-mode", file); return fs.existsSync(p) ? require(p)[name] : null; };
const Chunker = real("chunker.js", "Chunker") || F.FakeChunker;
const Barge = real("barge.js", "BargePolicy") || F.FakeBarge;
const History = real("history.js", "History") || F.FakeHistory;

// The page: plays each chunk for `chunkMs`, reports marks, finishes, and answers stop_playback with a bookmark.
class FakePage {
  constructor(c, { chunkMs = 60 } = {}) {
    this.c = c; this.chunkMs = chunkMs; this.posts = []; this.queue = []; this.playing = null; this.ended = new Map(); this.stoppedTurns = new Set();
  }
  post(type, f) {
    this.posts.push({ type, ...f });
    if (type === "audio_chunk" && !this.stoppedTurns.has(f.turnId)) { this.queue.push(f); this.pump(); }
    if (type === "end_of_turn") { this.ended.set(f.turnId, f.lastChunkId); this.pump(); }
    if (type === "stop_playback") this.stop(f.turnId);
  }
  pump() {
    if (this.playing) return;
    const next = this.queue.shift();
    if (!next) {
      const last = this.lastTurn;
      if (last !== undefined && this.ended.has(last) && !this.finished?.has(last)) { (this.finished ||= new Set()).add(last); setTimeout(() => this.c.onPage({ type: "playback_finished", turnId: last }), 1); }
      return;
    }
    this.lastTurn = next.turnId;
    this.playing = { ...next, start: Date.now() };
    this.c.onPage({ type: "playback_started", turnId: next.turnId, chunkId: next.chunkId, outputLatencyMs: 0 });
    this.c.onPage({ type: "playback_mark", turnId: next.turnId, chunkId: next.chunkId, playedMs: 0 });
    this.playing.timer = setTimeout(() => { this.playing = null; this.pump(); }, this.chunkMs);
  }
  stop(turnId) {
    this.stoppedTurns.add(turnId);
    const p = this.playing;
    const heard = p ? { heardUpToChunk: p.chunkId, heardUpToMs: Date.now() - p.start } : { heardUpToChunk: 0, heardUpToMs: 0 };
    if (p) clearTimeout(p.timer);
    this.playing = null; this.queue = this.queue.filter((q) => q.turnId !== turnId);
    setTimeout(() => this.c.onPage({ type: "playback_stopped", turnId, ...heard, reason: "interrupt" }), 5);
  }
  types() { return this.posts.map((p) => p.type); }
  last(type) { return [...this.posts].reverse().find((p) => p.type === type); }
}

function setup({ replies = {}, fallback, chunkMs } = {}) {
  const helper = new F.FakeHelper({ ttsMs: 3 }), talker = new F.FakeTalker({ replies, fallback, tokenMs: 1, piece: 12 });
  const bridge = new F.FakeBridge(), history = new History(), records = [];
  let page;
  const c = new Conductor({ helper, talker, makeChunker: () => new Chunker(), barge: new Barge(), history, bridge,
    post: (type, f) => page.post(type, f), helperConfig: async () => ({ engines: "fake" }), settings: () => ({ logTranscripts: true }),
    record: (e) => records.push(e) });
  page = new FakePage(c, { chunkMs });
  return { c, helper, talker, bridge, history, page, records };
}
const on = async (s) => { s.c.onPage({ type: "control", action: "enable" }); await until(() => s.c.helperReady, 1000, "helper ready"); };
const state = (s) => s.c.ctx.state;

(async () => {
  await check("a whole turn: listening → thinking → speaking → listening, history holds both sides, latency recorded", async () => {
    const s = setup({ replies: { "what does the build script do": "It builds the app. Then it packages it." } });
    await on(s);
    assert.strictEqual(state(s), "LISTENING");
    assert.ok(s.page.types().includes("open_mic"));
    s.helper.say("what does the build script do");
    assert.strictEqual(state(s), "THINKING");
    await until(() => state(s) === "SPEAKING", 2000, "speaking");
    await until(() => state(s) === "LISTENING", 3000, "back to listening");
    const msgs = s.history.messages();
    assert.deepStrictEqual(msgs.map((m) => m.role), ["user", "assistant"]);
    assert.match(msgs[1].text, /builds the app/);
    const speaks = s.helper.calls.filter((x) => x[0] === "speak").map((x) => x[1]);
    assert.ok(speaks.length >= 2 && speaks[0].first && !speaks[1].first, "the first chunk is marked first");
    const rec = s.c.latency.at(-1);
    for (const k of ["turn_end", "talker_start", "first_token", "first_chunk", "first_audio_ready", "first_audio_played"]) assert.ok(rec[k] !== undefined, k);
    assert.ok(s.page.types().includes("end_of_turn"));
  });

  await check("an interruption: duck at speech onset, stop on real words, history cut at the bookmark, the new turn answered", async () => {
    const long = "First sentence here. Second sentence follows. Third sentence now. Fourth one too. Fifth and last.";
    const s = setup({ replies: { "tell me a story": long, "tell me about tests instead": "Tests check code." }, chunkMs: 250 });
    await on(s);
    s.helper.say("tell me a story");
    await until(() => state(s) === "SPEAKING", 2000, "speaking");
    await sleep(100);
    s.helper.emit("vad", { utt: 9, speaking: true, atMs: 0 });
    assert.ok(s.page.last("duck"), "ducked at once");
    await sleep(320);
    s.helper.emit("partial", { utt: 9, text: "wait stop" });
    s.helper.emit("vad", { utt: 9, speaking: false, atMs: 400 });   // (Barge waits for words; the fake's tick is a no-op)
    await until(() => s.page.last("stop_playback"), 1000, "stop_playback");
    assert.strictEqual(s.page.last("stop_playback").reason, "interrupt");
    await until(() => state(s) === "LISTENING", 1000, "listening after the bookmark");
    const cut = s.history.messages().at(-1);
    assert.strictEqual(cut.role, "assistant");
    assert.ok(!/Fifth and last/.test(cut.text), `history only has what was heard: ${cut.text}`);
    s.helper.emit("turn_end", { utt: 9, text: "tell me about tests instead", silenceMs: 300, reason: "smart" });
    await until(() => state(s) === "LISTENING" && s.history.messages().at(-1).text === "Tests check code.", 3000, "the new turn answered");
    const stopAt = s.page.posts.findIndex((p) => p.type === "stop_playback");
    const audioAfter = s.page.posts.slice(stopAt).filter((p) => p.type === "audio_chunk" && p.turnId === 1);
    assert.strictEqual(audioAfter.length, 0, "no audio of the stopped turn reaches the page after the stop");
  });

  await check("a backchannel (mm-hmm) ducks and unducks but doesn't stop Kural; its turn_end is dropped", async () => {
    const s = setup({ replies: { "explain closures": "A closure keeps variables. It remembers its scope. That's it." }, chunkMs: 250 });
    await on(s);
    s.helper.say("explain closures");
    await until(() => state(s) === "SPEAKING", 2000, "speaking");
    s.helper.emit("vad", { utt: 5, speaking: true, atMs: 0 });
    s.helper.emit("partial", { utt: 5, text: "Mm-hmm" });
    await sleep(350);
    s.helper.emit("partial", { utt: 5, text: "Mm-hmm." });
    s.helper.emit("vad", { utt: 5, speaking: false, atMs: 400 });
    s.helper.emit("turn_end", { utt: 5, text: "Mm-hmm.", silenceMs: 300, reason: "smart" });
    assert.ok(s.page.last("duck") && s.page.last("unduck"));
    assert.ok(!s.page.last("stop_playback"));
    await until(() => state(s) === "LISTENING", 3000, "finished speaking");
    assert.match(s.history.messages().at(-1).text, /That's it/);
    assert.ok(s.records.some((r) => r.kind === "dropped_turn"));
  });

  await check("real work goes to Claude Code; the talk goes on while it runs; the result is summed up by voice", async () => {
    const s = setup({ replies: { "refactor parse": "<delegate>Refactor parse() in src/tokenizer.js</delegate>On it. I'll tell you when it's done.", "what is a tokenizer": "It splits text into pieces." } });
    await on(s);
    s.helper.say("refactor parse");
    await until(() => s.bridge.calls.some((x) => x[0] === "start"), 1000, "job started");
    assert.strictEqual(s.bridge.calls.find((x) => x[0] === "start")[1], "Refactor parse() in src/tokenizer.js");
    assert.strictEqual(s.c.ctx.working, true);
    await until(() => state(s) === "LISTENING", 3000, "ack spoken");
    assert.ok(!s.helper.calls.some((x) => x[0] === "speak" && /delegate/.test(x[1].text)), "tags are never spoken");
    s.helper.say("what is a tokenizer");
    await until(() => state(s) === "LISTENING" && s.history.messages().at(-1).text === "It splits text into pieces.", 3000, "follow-up answered while working");
    assert.strictEqual(s.c.ctx.working, true);
    s.bridge.finish("I split parse() into two functions.");
    assert.strictEqual(s.c.ctx.working, false);
    const kinds = s.talker.calls.filter((x) => x[0] === "start").map((x) => x[1].kind);
    assert.strictEqual(kinds.at(-1), "job_done");
    assert.strictEqual(s.talker.calls.filter((x) => x[0] === "start").at(-1)[1].text, "I split parse() into two functions.");
  });

  await check("a voice approval: asked with a fixed sentence; \"no\" refuses, then \"yes\" allows; nothing runs without a yes", async () => {
    const s = setup({ replies: { "delete the old notes": "<delegate>Delete notes-old.txt</delegate>Okay, starting." } });
    await on(s);
    s.helper.say("delete the old notes");
    await until(() => state(s) === "LISTENING" && s.c.ctx.working, 3000, "job running");
    s.bridge.approval("p1", "Claude Code wants to run a command: delete notes-old.txt. Go ahead?");
    await until(() => s.helper.calls.some((x) => x[0] === "speak" && /Go ahead\?/.test(x[1].text)), 1000, "question spoken");
    await until(() => state(s) === "LISTENING", 2000, "question finished");
    assert.deepStrictEqual(s.bridge.answers, []);
    s.helper.say("No, don't do that.");
    assert.deepStrictEqual(s.bridge.answers, [["p1", false]]);
    assert.deepStrictEqual(s.bridge.ran, []);
    await until(() => state(s) === "LISTENING", 2000, "ack");
    s.bridge.approval("p2", "Claude Code wants to run a command: delete notes-old.txt. Go ahead?");
    await until(() => state(s) === "LISTENING" && s.c.ctx.approval && s.c.ctx.approval.asked, 2000, "asked again");
    s.helper.say("Yes, go ahead.");
    assert.deepStrictEqual(s.bridge.answers, [["p1", false], ["p2", true]]);
    assert.deepStrictEqual(s.bridge.ran, ["p2"]);
  });

  await check("you keep talking before Kural says anything: the reply is dropped and your words join one turn", async () => {
    const s = setup({ replies: {}, fallback: (req) => `You asked: ${req.text}.` });
    s.talker.tokenMs = 40;
    await on(s);
    s.helper.say("what time is it");
    assert.strictEqual(state(s), "THINKING");
    s.helper.emit("vad", { utt: 2, speaking: true, atMs: 0 });
    assert.strictEqual(state(s), "LISTENING");
    s.helper.emit("vad", { utt: 2, speaking: false, atMs: 500 });
    s.helper.emit("turn_end", { utt: 2, text: "in Tokyo", silenceMs: 300, reason: "smart" });
    const starts = s.talker.calls.filter((x) => x[0] === "start");
    assert.strictEqual(starts.at(-1)[1].text, "what time is it in Tokyo");
    assert.deepStrictEqual(s.history.messages().filter((m) => m.role === "user").map((m) => m.text), ["what time is it in Tokyo"]);
  });

  await check("the helper crashing mid-reply: voice restarted notice, back to listening, restarted after a second", async () => {
    const s = setup({ replies: { "hello": "Hello there. How are you today? I'm fine." }, chunkMs: 200 });
    await on(s);
    s.helper.say("hello");
    await until(() => state(s) === "SPEAKING", 2000, "speaking");
    s.helper.crash();
    assert.strictEqual(state(s), "LISTENING");
    assert.ok(s.page.posts.some((p) => p.type === "error" && /Voice restarted/.test(p.message)));
    await until(() => s.helper.alive(), 2500, "restarted");
    assert.ok(s.c.helperReady);
  });

  await check("turning voice mode off: mic closed, helper stopped, talker cancelled, IDLE", async () => {
    const s = setup({ replies: { "hi": "Hi! Long answer one. Long answer two. Long answer three." }, chunkMs: 200 });
    await on(s);
    s.helper.say("hi");
    await until(() => state(s) === "SPEAKING", 2000, "speaking");
    s.c.onPage({ type: "control", action: "disable" });
    assert.strictEqual(state(s), "IDLE");
    assert.ok(s.page.types().includes("close_mic"));
    assert.ok(s.helper.calls.some((x) => x[0] === "stop"));
    assert.ok(s.talker.calls.some((x) => x[0] === "cancel"));
    assert.strictEqual(s.helper.alive(), false);
    assert.strictEqual(s.page.last("state").state, "IDLE");
  });

  await check("a helper that can't start turns voice mode off with the reason", async () => {
    const s = setup();
    s.helper.start = () => Promise.reject(new Error("no python"));
    s.c.onPage({ type: "control", action: "enable" });
    await until(() => state(s) === "IDLE", 1000, "idle");
    assert.ok(s.page.posts.some((p) => p.type === "error" && /no python/.test(p.message)));
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  process.exit(0);
})();
