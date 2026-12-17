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

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("voice-mode-barge: ALL PASS");
