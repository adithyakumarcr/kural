// Voice mode's conductor, the pure state machine (extension/lib/voice-mode/machine.js): every transition of the build
// spec's §5 table, stale events (an old turnId) changing nothing, and the clear-yes rule for voice approvals.
const assert = require("assert");
const { initial, step, isClearYes, STATES } = require("../extension/lib/voice-mode/machine");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

// Runs events from a context; returns the last context and every effect type in order.
function run(ctx, ...events) {
  const all = [];
  for (const ev of events) { const r = step(ctx, ev); ctx = r.ctx; all.push(...r.effects); }
  return { ctx, fx: all, types: all.map((e) => e.type) };
}
const on = () => run(initial(), { type: "voice_enabled" }).ctx;
const thinking = () => run(on(), { type: "turn_end", text: "hello" }).ctx;
const speaking = () => run(thinking(), { type: "first_audio_ready", turnId: 1 }).ctx;

check("IDLE + voice_enabled → LISTENING: start the helper, open the mic", () => {
  const r = run(initial(), { type: "voice_enabled" });
  assert.strictEqual(r.ctx.state, "LISTENING");
  assert.deepStrictEqual(r.types, ["helper_start", "open_mic"]);
});

check("LISTENING + turn_end → THINKING: a new turnId, the user turn in history, the talker starts", () => {
  const r = run(on(), { type: "turn_end", text: "what time is it" });
  assert.strictEqual(r.ctx.state, "THINKING"); assert.strictEqual(r.ctx.turnId, 1);
  assert.deepStrictEqual(r.types, ["history_user", "talker_start"]);
  assert.deepStrictEqual(r.fx[1], { type: "talker_start", turnId: 1, kind: "user", text: "what time is it" });
});

check("an empty turn_end changes nothing", () => {
  const r = run(on(), { type: "turn_end", text: "  " });
  assert.strictEqual(r.ctx.state, "LISTENING"); assert.deepStrictEqual(r.types, []);
});

check("THINKING + user speech before any audio → LISTENING: reply dropped, the next speech joins the same turn", () => {
  const r = run(thinking(), { type: "user_speech", speaking: true });
  assert.strictEqual(r.ctx.state, "LISTENING");
  assert.deepStrictEqual(r.types, ["talker_cancel", "tts_cancel", "history_retract_user"]);
  const r2 = run(r.ctx, { type: "user_speech", speaking: false }, { type: "turn_end", text: "in Tokyo" });
  assert.strictEqual(r2.ctx.state, "THINKING"); assert.strictEqual(r2.ctx.turnId, 2);
  assert.strictEqual(r2.fx.find((e) => e.type === "talker_start").text, "hello in Tokyo");
});

check("THINKING + first_audio_ready → SPEAKING: playback starts", () => {
  const r = run(thinking(), { type: "first_audio_ready", turnId: 1 });
  assert.strictEqual(r.ctx.state, "SPEAKING"); assert.deepStrictEqual(r.types, ["playback_start"]);
});

check("SPEAKING + playback_finished → LISTENING: the whole reply counts as heard", () => {
  const r = run(speaking(), { type: "playback_finished", turnId: 1 });
  assert.strictEqual(r.ctx.state, "LISTENING");
  assert.deepStrictEqual(r.fx, [{ type: "history_assistant", turnId: 1, heard: "all" }]);
});

check("SPEAKING + interrupt → INTERRUPTED: talker, voice and playback stop", () => {
  const r = run(speaking(), { type: "interrupt", turnId: 1 });
  assert.strictEqual(r.ctx.state, "INTERRUPTED");
  assert.deepStrictEqual(r.types, ["talker_cancel", "tts_cancel", "playback_stop"]);
  assert.strictEqual(r.fx[2].reason, "interrupt");
});

check("INTERRUPTED + playback_stopped → LISTENING: history cut at the bookmark", () => {
  const r = run(speaking(), { type: "interrupt", turnId: 1 }, { type: "playback_stopped", turnId: 1, heardUpToChunk: 1, heardUpToMs: 420 });
  assert.strictEqual(r.ctx.state, "LISTENING");
  assert.deepStrictEqual(r.fx.at(-1), { type: "history_truncate", turnId: 1, heardUpToChunk: 1, heardUpToMs: 420 });
});

check("a turn that ends while INTERRUPTED is answered right after the bookmark arrives", () => {
  const r = run(speaking(), { type: "interrupt", turnId: 1 }, { type: "turn_end", text: "tell me about tests" },
    { type: "playback_stopped", turnId: 1, heardUpToChunk: 0, heardUpToMs: 100 });
  assert.strictEqual(r.ctx.state, "THINKING"); assert.strictEqual(r.ctx.turnId, 2);
  assert.deepStrictEqual(r.types.slice(-3), ["history_truncate", "history_user", "talker_start"]);
});

check("a turn_end while SPEAKING (a backchannel the barge-in policy didn't count) is dropped", () => {
  const r = run(speaking(), { type: "turn_end", text: "mm-hmm" });
  assert.strictEqual(r.ctx.state, "SPEAKING"); assert.deepStrictEqual(r.types, ["dropped_turn"]);
});

check("stale events from an older turn change nothing", () => {
  const s = speaking();
  for (const t of ["first_audio_ready", "playback_finished", "playback_stopped", "talker_done", "talker_failed", "nothing_to_say", "delegate", "interrupt", "stop_job_requested"]) {
    const r = step(s, { type: t, turnId: 0 });
    assert.strictEqual(r.ctx, s, t);
    assert.deepStrictEqual(r.effects.map((e) => e.type), ["stale"], t);
  }
});

check("talker_done → end_of_turn (no state change); nothing_to_say in THINKING → LISTENING", () => {
  assert.deepStrictEqual(run(speaking(), { type: "talker_done", turnId: 1 }).types, ["end_of_turn"]);
  const r = run(thinking(), { type: "nothing_to_say", turnId: 1 });
  assert.strictEqual(r.ctx.state, "LISTENING");
});

check("talker_failed in THINKING: an error on screen and a spoken one-liner", () => {
  const r = run(thinking(), { type: "talker_failed", turnId: 1, message: "rate limited" });
  assert.deepStrictEqual(r.types, ["show_error", "speak_fixed"]);
  assert.strictEqual(r.ctx.state, "THINKING");
});

check("delegate → WORKING beside the state; a second one goes to the running job", () => {
  const r = run(thinking(), { type: "delegate", turnId: 1, task: "refactor parse" });
  assert.strictEqual(r.ctx.working, true); assert.strictEqual(r.ctx.state, "THINKING");
  assert.deepStrictEqual(r.fx, [{ type: "job_start", task: "refactor parse", turnId: 1 }]);
  const r2 = run(r.ctx, { type: "delegate", turnId: 1, task: "also rename it" });
  assert.deepStrictEqual(r2.types, ["job_followup"]);
});

check("interrupting while WORKING stops the talker, not the job", () => {
  let c = run(thinking(), { type: "delegate", turnId: 1, task: "x" }, { type: "first_audio_ready", turnId: 1 }).ctx;
  const r = run(c, { type: "interrupt", turnId: 1 });
  assert.ok(!r.types.includes("job_stop")); assert.strictEqual(r.ctx.working, true);
});

check("a job just started: its first progress update isn't spoken within 25 s of Kural saying it started", () => {
  const c = run(on(), { type: "turn_end", text: "do it" }, { type: "delegate", turnId: 1, task: "x", now: 100000 }, { type: "nothing_to_say", turnId: 1 }).ctx;
  assert.deepStrictEqual(run(c, { type: "job_progress", text: "reading", now: 101000 }).types, ["show_job"]);
  assert.deepStrictEqual(run(c, { type: "job_progress", text: "reading", now: 126000 }).types, ["show_job", "talker_start"]);
});

check("stop_job_requested while working → job_stop", () => {
  const c = run(thinking(), { type: "delegate", turnId: 1, task: "x" }).ctx;
  assert.deepStrictEqual(run(c, { type: "stop_job_requested", turnId: 1 }).types, ["job_stop"]);
  assert.deepStrictEqual(run(thinking(), { type: "stop_job_requested", turnId: 1 }).types, []);
});

const working = () => run(on(), { type: "turn_end", text: "do it" }, { type: "delegate", turnId: 1, task: "x" }, { type: "nothing_to_say", turnId: 1 }).ctx;

check("job_progress while LISTENING is spoken at most every 25 s; the rest only on screen", () => {
  const r = run(working(), { type: "job_progress", text: "reading files", now: 100000 });
  assert.deepStrictEqual(r.types, ["show_job", "talker_start"]); assert.strictEqual(r.fx[1].kind, "progress");
  const back = run(r.ctx, { type: "nothing_to_say", turnId: r.ctx.turnId }).ctx;
  const r2 = run(back, { type: "job_progress", text: "editing", now: 110000 });
  assert.deepStrictEqual(r2.types, ["show_job"]);
  const r3 = run(back, { type: "job_progress", text: "editing", now: 126000 });
  assert.deepStrictEqual(r3.types, ["show_job", "talker_start"]);
});

check("job_progress while SPEAKING waits in the queue until the reply finished", () => {
  let c = run(working(), { type: "turn_end", text: "a question" }, { type: "first_audio_ready", turnId: 2 }).ctx;
  const r = run(c, { type: "job_progress", text: "half way", now: 100000 });
  assert.deepStrictEqual(r.types, ["show_job"]);
  const r2 = run(r.ctx, { type: "playback_finished", turnId: 2 });
  assert.deepStrictEqual(r2.types, ["history_assistant", "talker_start"]); assert.strictEqual(r2.fx[1].kind, "progress");
});

check("job_approval_needed while LISTENING → Kural asks by voice (a fixed sentence), never answers itself", () => {
  const r = run(working(), { type: "job_approval_needed", id: "p1", question: "Claude Code wants to delete two files. Go ahead?" });
  assert.strictEqual(r.ctx.state, "THINKING");
  assert.deepStrictEqual(r.types, ["show_job", "speak_fixed"]);
  assert.strictEqual(r.fx[1].text, "Claude Code wants to delete two files. Go ahead?");
  assert.ok(!r.types.includes("approval_answer"));
});

const asked = () => run(working(), { type: "job_approval_needed", id: "p1", question: "Delete? Go ahead?" },
  { type: "first_audio_ready", turnId: 2 }, { type: "playback_finished", turnId: 2 }).ctx;

check("the next turn answers the approval: a clear yes allows, anything else refuses", () => {
  const yes = run(asked(), { type: "turn_end", text: "Yes, go ahead." });
  assert.deepStrictEqual(yes.fx.find((e) => e.type === "approval_answer"), { type: "approval_answer", id: "p1", allow: true, heard: "Yes, go ahead." });
  const no = run(asked(), { type: "turn_end", text: "No, don't do that." });
  assert.strictEqual(no.fx.find((e) => e.type === "approval_answer").allow, false);
  const unsure = run(asked(), { type: "turn_end", text: "what files are those?" });
  assert.strictEqual(unsure.fx.find((e) => e.type === "approval_answer").allow, false);
  assert.ok(!unsure.types.includes("talker_start"), "the answer isn't also sent to the talker");
});

check("an approval while Kural is speaking is asked after the reply", () => {
  let c = run(working(), { type: "turn_end", text: "q" }, { type: "first_audio_ready", turnId: 2 }).ctx;
  const r = run(c, { type: "job_approval_needed", id: "p2", question: "OK?" });
  assert.deepStrictEqual(r.types, ["show_job"]);
  const r2 = run(r.ctx, { type: "playback_finished", turnId: 2 });
  assert.strictEqual(r2.fx.at(-1).type, "speak_fixed"); assert.strictEqual(r2.fx.at(-1).kind, "approval");
});

check("an approval clicked on screen isn't asked any more", () => {
  let c = run(working(), { type: "turn_end", text: "q" }, { type: "first_audio_ready", turnId: 2 }, { type: "job_approval_needed", id: "p2", question: "OK?" }).ctx;
  c = run(c, { type: "approval_resolved", id: "p2" }).ctx;
  const r = run(c, { type: "playback_finished", turnId: 2 });
  assert.ok(!r.types.includes("speak_fixed"));
});

check("job_done/failed/stopped clear WORKING and are summed up by voice (after the user stops talking)", () => {
  for (const [t, kind] of [["job_done", "job_done"], ["job_failed", "job_failed"], ["job_stopped", "job_stopped"]]) {
    const r = run(working(), { type: t, text: "result" });
    assert.strictEqual(r.ctx.working, false, t);
    assert.deepStrictEqual(r.types, ["show_job", "talker_start"], t); assert.strictEqual(r.fx[1].kind, kind);
  }
  let c = run(working(), { type: "user_speech", speaking: true }).ctx;
  const r = run(c, { type: "job_done", text: "ok" });
  assert.deepStrictEqual(r.types, ["show_job"], "waits while the user talks");
  assert.deepStrictEqual(run(r.ctx, { type: "user_speech", speaking: false }).types, ["talker_start"]);
});

check("voice_disabled from any state → IDLE: everything stops, mic closed, helper stopped", () => {
  for (const c of [on(), thinking(), speaking(), run(speaking(), { type: "interrupt", turnId: 1 }).ctx]) {
    const r = run(c, { type: "voice_disabled" });
    assert.strictEqual(r.ctx.state, "IDLE");
    assert.ok(r.types.includes("close_mic") && r.types.includes("helper_stop"), c.state);
    if (c.state !== "LISTENING") assert.ok(r.types.includes("talker_cancel"), c.state);
  }
  assert.deepStrictEqual(run(initial(), { type: "voice_disabled" }).types, []);
});

check("fatal_error → IDLE with an error shown", () => {
  const r = run(speaking(), { type: "fatal_error", message: "boom" });
  assert.strictEqual(r.ctx.state, "IDLE"); assert.ok(r.types.includes("show_error"));
});

check("helper_lost mid-reply → LISTENING with a notice; the conversation stays", () => {
  const r = run(speaking(), { type: "helper_lost" });
  assert.strictEqual(r.ctx.state, "LISTENING"); assert.strictEqual(r.ctx.turnId, 1);
  assert.ok(r.types.includes("show_notice") && r.types.includes("playback_stop"));
});

check("unknown events are reported, not thrown", () => {
  assert.deepStrictEqual(run(on(), { type: "nonsense" }).types, ["unknown_event"]);
});

check("only the five states are ever reached", () => {
  const evs = ["voice_enabled", "turn_end", "first_audio_ready", "interrupt", "playback_stopped", "playback_finished", "user_speech", "voice_disabled", "helper_lost", "nothing_to_say"];
  let c = initial(), seed = 3;
  for (let i = 0; i < 3000; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const t = evs[seed % evs.length];
    c = step(c, { type: t, turnId: c.turnId, text: "x y", speaking: !!(seed & 1), heardUpToChunk: 0, heardUpToMs: 0 }).ctx;
    assert.ok(STATES.includes(c.state));
  }
});

check("isClearYes: yes words count, anything with a no word or not starting with yes doesn't", () => {
  for (const s of ["Yes", "yes, go ahead", "Yeah do it", "Sure.", "OK", "go ahead"]) assert.ok(isClearYes(s), s);
  for (const s of ["No", "yes, but don't delete the tests", "maybe", "wait", "I think yes", "", "not yet", "yes stop"]) assert.ok(!isClearYes(s), s);
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
