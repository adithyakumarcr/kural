// Barge-in policy (extension/lib/voice-mode/barge.js): duck on the first speech event, interrupt only on real words after
// 300 ms of speech or after 1.2 s of speech with no transcript; coughs and backchannels never interrupt; nothing after an
// interrupt or once Kural stopped talking; a new turn starts clean. Time is passed in by hand (no timers).
const assert = require("assert");
const { BargePolicy, realWords, words, DEFAULTS } = require("../extension/lib/voice-mode/barge");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

const types = (acts) => acts.map((a) => a.type);
const on = (b, now) => b.vad({ speaking: true, atMs: now }, now);
const off = (b, now) => b.vad({ speaking: false, atMs: now }, now);
// Ticks every 50 ms from `from` to `to` (inclusive), all actions in order with the time they came.
const ticks = (b, from, to) => { const out = []; for (let t = from; t <= to; t += 50) for (const a of b.tick(t)) out.push({ ...a, at: t }); return out; };

check("the defaults are the brief's", () => {
  assert.deepStrictEqual(DEFAULTS, { minSpeechMs: 300, duckLevel: 0.2, duckRampMs: 60, unduckRampMs: 200, graceMs: 250, longSpeechMs: 1200, lateMs: 1500 });
  const b = new BargePolicy({ minSpeechMs: 500, duckLevel: "x" });
  assert.strictEqual(b.opts.minSpeechMs, 500); assert.strictEqual(b.opts.duckLevel, 0.2);
});

check("the first speech event ducks at once, with the level and ramp; a second 'on' doesn't duck again", () => {
  const b = new BargePolicy();
  assert.deepStrictEqual(b.speaking(1), []);
  assert.deepStrictEqual(on(b, 1000), [{ type: "duck", turnId: 1, level: 0.2, rampMs: 60 }]);
  assert.deepStrictEqual(on(b, 1010), []);
});

check("a cough (vad on 150 ms, off, no words) ducks, then unducks after the grace time, never interrupts", () => {
  const b = new BargePolicy();
  b.speaking(1);
  assert.deepStrictEqual(types(on(b, 0)), ["duck"]);
  const during = ticks(b, 50, 150);
  assert.deepStrictEqual(off(b, 150), []);
  const after = ticks(b, 200, 3000);
  assert.deepStrictEqual(types(during), []);
  assert.deepStrictEqual(after.map((a) => [a.type, a.at]), [["unduck", 400]]);
  assert.deepStrictEqual(after[0], { type: "unduck", turnId: 1, rampMs: 200, at: 400 });
});

check("a cough Whisper writes as '[cough]' or 'you' doesn't interrupt either", () => {
  for (const text of ["[cough]", "(coughs)", "*cough*", "You", "you.", "[BLANK_AUDIO]"]) {
    const b = new BargePolicy();
    b.speaking(1); on(b, 0);
    const acts = [...b.partial(text, 400), ...ticks(b, 400, 600)];
    acts.push(...off(b, 600), ...ticks(b, 650, 2000));
    assert.ok(!types(acts).includes("interrupt"), `${text}: ${JSON.stringify(acts)}`);
    assert.strictEqual(types(acts).filter((t) => t === "unduck").length, 1, text);
  }
});

check("'mm-hmm' ducks and never interrupts; the transcript ends it at once when the speech is over", () => {
  const b = new BargePolicy();
  b.speaking(3);
  assert.deepStrictEqual(types(on(b, 0)), ["duck"]);
  const acts = [...ticks(b, 50, 350), ...b.partial("Mm-hmm.", 360), ...ticks(b, 400, 500)];
  assert.deepStrictEqual(types(acts), []);
  assert.deepStrictEqual(off(b, 520), [{ type: "unduck", turnId: 3, rampMs: 200 }]);
  assert.deepStrictEqual(types(ticks(b, 550, 3000)), []);
});

check("'mm-hmm' transcribed after the speech ended unducks with that partial", () => {
  const b = new BargePolicy();
  b.speaking(3); on(b, 0); off(b, 400);
  assert.deepStrictEqual(types(b.tick(450)), []);
  assert.deepStrictEqual(b.partial("Mhm", 500), [{ type: "unduck", turnId: 3, rampMs: 200 }]);
  assert.deepStrictEqual(types(ticks(b, 550, 3000)), []);
});

check("every backchannel and filler on the list is not a real word; real words are", () => {
  for (const t of ["mm-hmm", "Mm hmm.", "mhm", "uh-huh", "Uh huh", "hmm", "Hmmm...", "yeah", "Yeah, yeah.", "yep", "yes", "okay", "OK.",
    "right", "sure", "uh", "um", "Ummm", "oh", "ah", "Ahh", "wow", "cool", "nice", "got it", "I see", "Got it, got it.", "all right",
    "alright", "thank you", "thanks", "makes sense", "sounds good", "mmm", "mmhmm", "Oh, okay.", "Yeah, I see.", "[laughs]", ""])
    assert.deepStrictEqual(realWords(t), [], t);
  for (const [t, real] of [["wait, stop", ["wait", "stop"]], ["No.", ["no"]], ["oh no", ["no"]], ["yeah but", ["but"]],
    ["Hold on", ["hold", "on"]], ["actually", ["actually"]], ["I", ["i"]], ["see", ["see"]], ["okay so what about 5", ["so", "what", "about", "5"]],
    ["Don't", ["don't"]], ["it’s wrong", ["it's", "wrong"]]])
    assert.deepStrictEqual(realWords(t), real, t);
  assert.deepStrictEqual(words("Mm-hmm, it's [noise] fine."), ["mm", "hmm", "it's", "fine"]);
});

check("'wait stop' after 300 ms of speech interrupts, once; nothing more for that turn", () => {
  const b = new BargePolicy();
  b.speaking(2);
  assert.deepStrictEqual(types(on(b, 1000)), ["duck"]);
  assert.deepStrictEqual(types(ticks(b, 1050, 1300)), []);
  assert.deepStrictEqual(b.partial("wait, stop", 1320), [{ type: "interrupt", turnId: 2 }]);
  assert.deepStrictEqual(b.partial("wait, stop it", 1400), []);
  assert.deepStrictEqual(off(b, 1500), []);
  assert.deepStrictEqual(ticks(b, 1550, 4000), []);
  assert.deepStrictEqual(on(b, 4100), []);
});

check("a real word before 300 ms waits until 300 ms: the next tick interrupts", () => {
  const b = new BargePolicy();
  b.speaking(4); on(b, 0);
  assert.deepStrictEqual(b.partial("stop", 120), []);
  const acts = ticks(b, 150, 600);
  assert.deepStrictEqual(acts.map((a) => [a.type, a.at]), [["interrupt", 300]]);
});

check("a real word before 300 ms waits until 300 ms: the next partial interrupts (no tick in between)", () => {
  const b = new BargePolicy();
  b.speaking(4); on(b, 0);
  assert.deepStrictEqual(b.partial("no", 200), []);
  assert.deepStrictEqual(b.partial("no wait", 310), [{ type: "interrupt", turnId: 4 }]);
});

check("a short real word whose speech lasted < 300 ms doesn't interrupt; the voice comes back", () => {
  const b = new BargePolicy();
  b.speaking(4); on(b, 0);
  b.partial("no", 150); off(b, 200);
  const acts = ticks(b, 250, 2000);
  assert.deepStrictEqual(acts.map((a) => [a.type, a.at]), [["unduck", 450]]);
});

check("a transcript that comes after the grace time still interrupts (speech ≥ 300 ms with real words)", () => {
  const b = new BargePolicy();
  b.speaking(5); on(b, 0); off(b, 420);
  assert.deepStrictEqual(ticks(b, 450, 700).map((a) => [a.type, a.at]), [["unduck", 700]]);
  assert.deepStrictEqual(b.partial("stop it", 800), [{ type: "interrupt", turnId: 5 }]);
});

check("a transcript that comes very late (after lateMs) changes nothing", () => {
  const b = new BargePolicy();
  b.speaking(5); on(b, 0); off(b, 420);
  ticks(b, 450, 700);
  assert.deepStrictEqual(b.partial("stop it", 420 + 1600), []);
});

check("long speech with no transcript interrupts at 1.2 s", () => {
  const b = new BargePolicy();
  b.speaking(6); on(b, 0);
  const acts = ticks(b, 50, 3000);
  assert.deepStrictEqual(acts.map((a) => [a.type, a.at]), [["interrupt", 1200]]);
});

check("long speech that is only backchannels ('yeah yeah right') doesn't interrupt", () => {
  const b = new BargePolicy();
  b.speaking(6); on(b, 0);
  b.partial("yeah", 400); b.partial("yeah yeah right", 900);
  const acts = ticks(b, 950, 2000);
  assert.deepStrictEqual(types(acts), []);
  assert.deepStrictEqual(types(off(b, 2000)), ["unduck"]);   // at once: the transcript was only backchannel
  assert.deepStrictEqual(types(b.tick(2300)), []);
});

check("a gap shorter than the grace time is the same stretch: 'wait … stop' counts from the first word", () => {
  const b = new BargePolicy();
  b.speaking(7);
  assert.deepStrictEqual(types(on(b, 0)), ["duck"]);
  off(b, 150);
  assert.deepStrictEqual(b.tick(200), []);
  assert.deepStrictEqual(on(b, 250), []);   // still ducked: no second duck
  assert.deepStrictEqual(b.partial("wait stop", 320), [{ type: "interrupt", turnId: 7 }]);
});

check("speech again after the voice came back is a new stretch: it ducks again and counts from 0", () => {
  const b = new BargePolicy();
  b.speaking(8); on(b, 0); off(b, 100);
  assert.deepStrictEqual(types(ticks(b, 150, 400)), ["unduck"]);
  assert.deepStrictEqual(types(on(b, 1000)), ["duck"]);
  assert.deepStrictEqual(b.partial("stop", 1100), []);
  assert.deepStrictEqual(types(b.tick(1300)), ["interrupt"]);
});

check("before Kural talks and after speaking(null), events do nothing", () => {
  const b = new BargePolicy();
  assert.deepStrictEqual([...on(b, 0), ...b.partial("wait stop", 500), ...b.tick(2000), ...off(b, 2100), ...b.tick(3000)], []);
  b.speaking(9); on(b, 4000);
  assert.deepStrictEqual(b.speaking(null), []);
  assert.deepStrictEqual([...b.partial("wait stop", 4500), ...b.tick(6000), ...off(b, 6100), ...b.tick(7000), ...on(b, 8000)], []);
});

check("a new turn resets: what was heard during the last one doesn't count", () => {
  const b = new BargePolicy();
  b.speaking(10); on(b, 0); b.partial("hmm", 100); off(b, 200);
  assert.deepStrictEqual(b.speaking(11), []);
  assert.deepStrictEqual(ticks(b, 250, 2000), []);   // no unduck for a duck of the old turn
  assert.deepStrictEqual(types(on(b, 3000)), ["duck"]);
  assert.strictEqual(on(b, 3000)[0], undefined);
  assert.deepStrictEqual(b.partial("stop", 3100), []);
  assert.deepStrictEqual(b.tick(3300), [{ type: "interrupt", turnId: 11 }]);
  // after an interrupt, a new turn works again (you were still talking: the vad never said off, so it ducks at once)
  assert.deepStrictEqual(types(b.speaking(12)), ["duck"]);
  assert.deepStrictEqual(on(b, 5000), []);
});

check("Kural starting a turn while you're already talking ducks at once and times your speech from its start", () => {
  const b = new BargePolicy();
  on(b, 0);                                   // nobody's speaking for Kural yet
  assert.deepStrictEqual(b.speaking(13), [{ type: "duck", turnId: 13, level: 0.2, rampMs: 60 }]);
  assert.deepStrictEqual(types(ticks(b, 50, 1150)), []);
  assert.deepStrictEqual(types(b.tick(1200)), ["interrupt"]);
});

check("reset() forgets everything, the voice detector too", () => {
  const b = new BargePolicy();
  b.speaking(14); on(b, 0);
  assert.deepStrictEqual(b.reset(), []);
  assert.deepStrictEqual(b.tick(5000), []);
  assert.deepStrictEqual(b.speaking(15), []);   // not "already talking"
  assert.deepStrictEqual(types(on(b, 6000)), ["duck"]);
});

check("every method returns a list, whatever it's given", () => {
  const b = new BargePolicy();
  for (const r of [b.speaking(undefined), b.vad(undefined, 0), b.vad({}, 0), b.partial(undefined, 0), b.partial(null, 0), b.tick(0), b.reset()])
    assert.ok(Array.isArray(r));
  b.speaking(1);
  for (const r of [b.vad(null, 1), b.partial(undefined, 2), b.partial(42, 3), b.tick(NaN)]) assert.ok(Array.isArray(r));
});

check("random event streams: one duck before any unduck/interrupt, never two interrupts, no actions without a turn", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const texts = ["", "mm-hmm", "yeah", "wait", "stop that", "[cough]", "um", "no", "okay so"];
  for (let run = 0; run < 2000; run++) {
    const b = new BargePolicy();
    let now = 0, turn = null, ducked = false, interrupted = false;
    for (let i = 0; i < 40; i++) {
      now += Math.floor(rnd() * 200);
      const r = rnd();
      let acts;
      if (r < 0.08) { turn = rnd() < 0.2 ? null : (turn || 0) + 1; acts = b.speaking(turn); ducked = false; interrupted = false; }
      else if (r < 0.35) acts = b.vad({ speaking: rnd() < 0.5, atMs: now }, now);
      else if (r < 0.55) acts = b.partial(texts[Math.floor(rnd() * texts.length)], now);
      else acts = b.tick(now);
      for (const a of acts) {
        assert.ok(turn !== null && a.turnId === turn, JSON.stringify(a));
        assert.ok(!interrupted, "action after interrupt");
        if (a.type === "duck") { assert.ok(!ducked, "two ducks"); ducked = true; }
        if (a.type === "unduck") { assert.ok(ducked, "unduck without duck"); ducked = false; }
        if (a.type === "interrupt") interrupted = true;
      }
    }
  }
});

// ---- E4 and E5 in miniature: the machine + the real BargePolicy + the real History, with FakeHelper's events ----
// A small loop of this test's own (not the conductor: Stage 3 writes that), wired the way the conductor should be:
//   helper vad      → machine user_speech, then barge.vad(ev, now) → actions
//   helper partial  → barge.partial(text, now) → actions
//   helper turn_end → barge.partial(text, now) (the final transcript) → actions, then machine turn_end
//   helper audio    → history.addChunk(turnId, chunkId, text, wordTimings), page audio_chunk; the first → first_audio_ready
//   barge duck/unduck → page duck/unduck at once · barge interrupt → machine interrupt
//   the machine entering SPEAKING → barge.speaking(turnId) + helper.setSpeaking(true); leaving it → speaking(null) + false
//   effects: history_user/_retract_user/_assistant/_truncate → History; talker_start → a scripted talker that speaks
//   its chunks through helper.speak; talker_cancel/tts_cancel → helper.cancel; playback_stop → page stop_playback
const { step, initial } = require("../extension/lib/voice-mode/machine");
const { History } = require("../extension/lib/voice-mode/history");
const { FakeHelper } = require("./voice-mode/fakes");

function miniLoop(replies) {
  const helper = new FakeHelper({ ttsMs: 2 }), barge = new BargePolicy(), history = new History();
  const L = { helper, barge, history, ctx: initial(), now: 0, page: [], effects: [], firstAudio: new Set() };
  const toPage = (type, fields) => L.page.push({ type, at: L.now, ...fields });
  const applyBarge = (acts) => {
    for (const a of acts) {
      if (a.type === "duck") toPage("duck", { turnId: a.turnId, level: a.level, rampMs: a.rampMs });
      else if (a.type === "unduck") toPage("unduck", { turnId: a.turnId, rampMs: a.rampMs });
      else if (a.type === "interrupt") fire({ type: "interrupt", turnId: a.turnId });
    }
  };
  const run = (e) => {
    L.effects.push(e);
    switch (e.type) {
      case "helper_start": helper.start({ engines: "fake" }); break;
      case "history_user": history.addUser(e.text); break;
      case "history_retract_user": history.retractUser(); break;
      case "history_assistant":
        if (e.heard === "all") history.heardAll(e.turnId);
        else history.truncate(e.turnId, 0, 0);   // (no bookmark in this loop: nothing counted as heard)
        break;
      case "history_truncate": history.truncate(e.turnId, e.heardUpToChunk, e.heardUpToMs); break;
      case "talker_start": {
        const chunks = replies[e.text] || ["Okay."];
        chunks.forEach((text, chunkId) => helper.speak({ turnId: e.turnId, chunkId, text, first: chunkId === 0 }));
        fire({ type: "talker_done", turnId: e.turnId });
        break;
      }
      case "talker_cancel": case "tts_cancel": helper.cancel(e.turnId); break;
      case "playback_stop": toPage("stop_playback", { turnId: e.turnId, fadeMs: 80, reason: e.reason }); break;
      case "end_of_turn": toPage("end_of_turn", { turnId: e.turnId }); break;
      default: break;
    }
  };
  const fire = (ev) => {
    const was = L.ctx.state;
    const r = step(L.ctx, ev);
    L.ctx = r.ctx;
    if (was !== "SPEAKING" && L.ctx.state === "SPEAKING") { applyBarge(barge.speaking(L.ctx.turnId)); helper.setSpeaking(true); }
    if (was === "SPEAKING" && L.ctx.state !== "SPEAKING") { barge.speaking(null); helper.setSpeaking(false); }
    for (const e of r.effects) run(e);
  };
  helper.on("vad", (p) => { fire({ type: "user_speech", speaking: p.speaking }); applyBarge(barge.vad(p, L.now)); });
  helper.on("partial", (p) => applyBarge(barge.partial(p.text, L.now)));
  helper.on("turn_end", (p) => { applyBarge(barge.partial(p.text, L.now)); fire({ type: "turn_end", text: p.text }); });
  helper.on("audio", (a) => {
    history.addChunk(a.turnId, a.chunkId, a.text, a.wordTimings);
    toPage("audio_chunk", { turnId: a.turnId, chunkId: a.chunkId, text: a.text });
    if (!L.firstAudio.has(a.turnId)) { L.firstAudio.add(a.turnId); fire({ type: "first_audio_ready", turnId: a.turnId }); }
  });
  L.fire = fire;
  L.at = (ms) => { L.now = ms; applyBarge(barge.tick(ms)); };   // the conductor's ~50 ms tick
  L.vad = (speaking, ms) => { L.now = ms; helper.emit("vad", { utt: 1, speaking, atMs: ms }); };
  L.partial = (text, ms) => { L.now = ms; helper.emit("partial", { utt: 1, text }); };
  L.turnEnd = (text, ms) => { L.now = ms; helper.emit("turn_end", { utt: 1, text, silenceMs: 300, reason: "smart" }); };
  L.pageTypes = () => L.page.map((p) => p.type);
  return L;
}

const until = async (fn, ms = 2000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error("timed out"); await new Promise((r) => setTimeout(r, 2)); } };
const REPLY = { "explain the build": ["First, it fetches the source.", "Then it applies the patches in order.", "Finally it builds the app."] };

async function speakingTurn() {
  const L = miniLoop(REPLY);
  L.fire({ type: "voice_enabled" });
  L.turnEnd("explain the build", 0);
  assert.strictEqual(L.ctx.state, "THINKING");
  await until(() => L.history.pending(1).length === 3);
  assert.strictEqual(L.ctx.state, "SPEAKING");
  assert.deepStrictEqual(L.helper.calls.filter((c) => c[0] === "setSpeaking").map((c) => c[1]), [true]);
  return L;
}

(async () => {
  const acheck = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

  await acheck("E4 in miniature: 'wait, stop' over Kural → duck at once, interrupt, history keeps only what was heard", async () => {
    const L = await speakingTurn();
    L.at(950);
    L.vad(true, 1000);
    // the duck reaches the page within the vad event itself (no delay in the policy)
    assert.deepStrictEqual(L.page.filter((p) => p.type === "duck"), [{ type: "duck", at: 1000, turnId: 1, level: 0.2, rampMs: 60 }]);
    L.at(1050); L.partial("wait", 1100); L.at(1150); L.at(1200); L.at(1250);
    assert.strictEqual(L.ctx.state, "SPEAKING", "a real word before 300 ms waits");
    L.partial("wait, stop", 1320);
    assert.strictEqual(L.ctx.state, "INTERRUPTED");
    const stop = L.page.find((p) => p.type === "stop_playback");
    assert.deepStrictEqual(stop, { type: "stop_playback", at: 1320, turnId: 1, fadeMs: 80, reason: "interrupt" });
    assert.ok(L.helper.cancelled.has(1), "the voice drops the rest of the turn");
    assert.deepStrictEqual(L.helper.calls.filter((c) => c[0] === "setSpeaking").map((c) => c[1]), [true, false]);
    // the page's bookmark: 65 ms into chunk 1 (FakeHelper's words last 30 ms: "Then" 0-30, "it" 30-60, "applies" 60-90)
    L.fire({ type: "playback_stopped", turnId: 1, heardUpToChunk: 1, heardUpToMs: 65, reason: "interrupt" });
    assert.strictEqual(L.ctx.state, "LISTENING");
    assert.deepStrictEqual(L.history.messages(), [{ role: "user", text: "explain the build" },
      { role: "assistant", text: "First, it fetches the source. Then it —", cut: true }]);
    // the rest of what you said is your next turn; the policy is quiet now
    L.vad(false, 1600); L.at(1700); L.at(2000);
    assert.ok(!L.pageTypes().includes("unduck"), "no unduck after the stop");
    L.turnEnd("wait, stop. Just tell me how long it takes.", 2100);
    assert.strictEqual(L.ctx.state, "THINKING");
    assert.deepStrictEqual(L.history.messages().map((m) => m.role), ["user", "assistant", "user"]);
    assert.ok(!L.effects.some((e) => e.type === "dropped_turn"));
  });

  await acheck("E4, the transcript ending before the bookmark arrives: the turn waits for it, history stays in order", async () => {
    const L = await speakingTurn();
    L.vad(true, 1000); L.partial("hold on", 1350);
    assert.strictEqual(L.ctx.state, "INTERRUPTED");
    L.vad(false, 1500); L.turnEnd("hold on a second", 1600);
    assert.strictEqual(L.ctx.state, "INTERRUPTED");
    L.fire({ type: "playback_stopped", turnId: 1, heardUpToChunk: 0, heardUpToMs: 100, reason: "interrupt" });
    // chunk 0 "First, it fetches the source." words end at 30, 60, 90 … → "First, it fetches" by 100 ms
    assert.deepStrictEqual(L.history.messages(), [{ role: "user", text: "explain the build" },
      { role: "assistant", text: "First, it fetches —", cut: true }, { role: "user", text: "hold on a second" }]);
    assert.strictEqual(L.ctx.state, "THINKING");
  });

  await acheck("E5 in miniature: 'mm-hmm' over Kural → duck, unduck, no interrupt; the whole turn is kept after playback_finished", async () => {
    const L = await speakingTurn();
    L.vad(true, 1000);
    L.at(1050); L.partial("Mm-hmm.", 1200); L.at(1250); L.at(1300);
    L.vad(false, 1400);
    for (let t = 1450; t <= 3000; t += 50) L.at(t);
    L.turnEnd("Mm-hmm.", 1700);
    assert.deepStrictEqual(L.page.filter((p) => p.type === "duck" || p.type === "unduck").map((p) => [p.type, p.at]), [["duck", 1000], ["unduck", 1400]]);
    assert.ok(!L.pageTypes().includes("stop_playback"));
    assert.strictEqual(L.ctx.state, "SPEAKING");
    assert.ok(L.effects.some((e) => e.type === "dropped_turn" && e.text === "Mm-hmm."), "the backchannel isn't a turn");
    L.fire({ type: "playback_finished", turnId: 1 });
    assert.strictEqual(L.ctx.state, "LISTENING");
    assert.deepStrictEqual(L.history.messages(), [{ role: "user", text: "explain the build" },
      { role: "assistant", text: "First, it fetches the source. Then it applies the patches in order. Finally it builds the app." }]);
    assert.deepStrictEqual(L.helper.calls.filter((c) => c[0] === "setSpeaking").map((c) => c[1]), [true, false]);
  });

  await acheck("E5 with a cough (no transcript at all): duck, unduck after the grace time, the turn plays on", async () => {
    const L = await speakingTurn();
    L.vad(true, 1000); L.at(1050); L.at(1100); L.vad(false, 1150);
    for (let t = 1200; t <= 2500; t += 50) L.at(t);
    assert.deepStrictEqual(L.page.filter((p) => p.type === "duck" || p.type === "unduck").map((p) => [p.type, p.at]), [["duck", 1000], ["unduck", 1400]]);
    assert.strictEqual(L.ctx.state, "SPEAKING");
    L.fire({ type: "playback_finished", turnId: 1 });
    assert.strictEqual(L.history.messages()[1].text.endsWith("builds the app."), true);
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  console.log("voice-mode-barge: ALL PASS");
})();
