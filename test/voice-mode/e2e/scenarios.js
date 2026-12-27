// The scenarios (build spec §13.1, E1–E10). Each: {title, opts (Run options), test(run, assert) → metrics}.
// Audio goes in through the test-only injector (voice_on {inject: true}: the helper hears it at the microphone's pace),
// except E2b, which uses the page's real microphone code with Chromium's fake microphone playing a WAV.
const fs = require("fs");
const path = require("path");
const { sleep } = require("./harness");
const FIX = path.join(__dirname, "../../fixtures/voice-mode");
const wav = (name) => path.join(FIX, name);

const LONG = "Sure. The build script compiles the extension first. Then it downloads the editor. After that it rebrands it. Then it packages everything into one file. Finally it checks the package. That's the whole flow.";
const SCRIPT = [
  { match: "job made progress", reply: "Still working on it." },
  { match: "job finished", reply: "The job is done. The details are in the chat." },
  { match: "job failed", reply: "The job failed. The details are in the chat." },
  { match: "job was stopped", reply: "The job stopped." },
  { match: "build script", reply: LONG },
  { match: "tests instead", reply: "The tests run with npm test. Each file prints ok or fail." },
  { match: "refactor", reply: "<delegate>Refactor the parse function in src/tokenizer.js</delegate>On it. I'll tell you when it's done." },
  { match: "tokenizer\\?|what is a tokenizer", reply: "A tokenizer splits text into small pieces called tokens." },
  { match: "delete the old notes", reply: "<delegate>Delete the file notes-old.txt in the project</delegate>Okay, I'll have Claude Code do that." },
];

// Claude ready, voice mode on with test audio, the helper loaded.
async function voiceOn(run, { inject = true } = {}) {
  await run.cmd("setup_claude");
  await run.until("claude_ready", (r) => r === true, { timeoutMs: 40000, every: 500 });
  await run.cmd("chat_open");
  await run.cmd("test_inject_next", { inject });   // (the next start from the page takes its audio from the test)
  await run.click(".vm-btn");
  await run.until("state", (s) => s.state !== "IDLE", { timeoutMs: 10000 });
  await run.until("state", (s) => s.helperReady && s.state === "LISTENING", { timeoutMs: 120000, every: 300 });
}
const transitions = (run) => run.events().filter((e) => e.kind === "transition");
const kinds = (run, kind) => run.events().filter((e) => e.kind === kind);
const states = (run) => transitions(run).map((t) => t.to);
// The latency record of the first user turn whose audio was heard.
const heardRec = (lat) => lat.find((r) => r.kind === "user" && r.first_audio_played);

module.exports = {
  E1: {
    title: "Kural starts with voice mode on; the text chat still answers",
    opts: { settings: { "kural.voiceMode.enabled": true }, script: SCRIPT },
    async test(run, assert) {
      assert.strictEqual(await run.cmd("ping"), "pong");
      assert.strictEqual((await run.cmd("settings")).enabled, true);
      await voiceOn(run);
      await run.cmd("chat_send", { text: "hello from the test" });
      const last = await run.until("chat_last", (r) => r && /You said: hello from the test/.test(r.text) && !r.running, { timeoutMs: 30000 });
      assert.deepStrictEqual(await run.errorLines(), [], "no Kural errors in the log");
      return { reply: JSON.stringify(last.text.slice(0, 40)) };
    },
  },

  E2: {
    title: "A simple question: transcript, LISTENING → THINKING → SPEAKING → LISTENING, first audio timed",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("question.wav") });
      const te = await run.until("state", () => kinds(run, "turn_end").length > 0, { timeoutMs: 15000 }).then(() => kinds(run, "turn_end")[0]);
      await run.until("state", (s) => s.state === "LISTENING" && transitions(run).some((t) => t.to === "SPEAKING"), { timeoutMs: 40000 });
      const seq = states(run).filter((x, i, a) => x !== a[i - 1]);
      const i = seq.indexOf("THINKING");
      assert.deepStrictEqual(seq.slice(i, i + 3), ["THINKING", "SPEAKING", "LISTENING"], `states: ${seq.join(" → ")}`);
      const rec = heardRec(await run.cmd("latency"));
      assert.ok(rec, "a latency record with the first audio heard");
      const ms = (a, b) => Math.round(rec[b] - rec[a]);
      const tap = kinds(run, "tap").flatMap((t) => t.events);
      const gaps = tap.filter((e) => e.kind === "gap" && e.ms > 20);
      assert.strictEqual(gaps.length, 0, `gaps between chunks: ${JSON.stringify(gaps.slice(0, 3))}`);
      const speechEndToHeard = ms("speech_end", "first_audio_played");
      // (Target ≤ 1.2 s needs a GPU; this machine has none. Kept as a known gap if over; a hard ceiling catches a hang.)
      assert.ok(speechEndToHeard < 6000, `speech end → first audio heard ${speechEndToHeard} ms`);
      return { transcript: JSON.stringify(te.text), speech_end_to_heard_ms: speechEndToHeard, turn_end_to_heard_ms: ms("turn_end", "first_audio_played"),
        speech_end_to_turn_end_ms: ms("speech_end", "turn_end"), first_token_ms: ms("talker_start", "first_token"), tts_first_ms: rec.tts_first_ms, gpu_target_met: speechEndToHeard <= 1200 };
    },
  },

  E2b: {
    title: "The real microphone path: the page's capture with Chromium's fake microphone reaches the helper",
    opts: { script: SCRIPT, wav: wav("question.wav") },
    async test(run, assert) {
      await run.cmd("setup_claude");
      await run.until("claude_ready", (r) => r === true, { timeoutMs: 40000, every: 500 });
      await run.cmd("chat_open");
      await run.click(".vm-btn");
      await run.until("state", (s) => s.helperReady && s.frames > 50, { timeoutMs: 120000, every: 500 });
      await run.until("state", () => kinds(run, "turn_end").some((e) => /build script/i.test(e.text)), { timeoutMs: 30000 });
      const st = await run.cmd("state");
      await run.cmd("voice_off");
      return { frames: st.frames, heard: JSON.stringify(kinds(run, "turn_end")[0].text) };
    },
  },

  E3: {
    title: "A thinking pause mid-sentence: one turn, not two",
    opts: { script: [{ match: ".", reply: "Okay." }] },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("pause.wav") });
      await run.until("state", (s) => s.queueLeft === 0, { timeoutMs: 30000 });
      await sleep(3500);
      const ends = kinds(run, "turn_end");
      assert.strictEqual(ends.length, 1, `turn ends: ${JSON.stringify(ends.map((e) => [e.text, e.reason]))}`);
      assert.match(ends[0].text, /fellow Americans/i); assert.match(ends[0].text, /country/i);
      return { text: JSON.stringify(ends[0].text), reason: ends[0].reason };
    },
  },

  E4: {
    title: "Interrupting mid-reply: quiet within 200 ms, history cut at the bookmark, the new turn answered",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("question.wav") });
      await run.until("state", (s) => s.state === "SPEAKING", { timeoutMs: 40000 });
      await sleep(1500);
      await run.cmd("inject", { wav: wav("interrupt.wav") });
      await run.until("state", () => transitions(run).some((t) => t.to === "INTERRUPTED"), { timeoutMs: 15000 });
      await run.until("state", (s) => s.state === "LISTENING" || s.state === "THINKING" || s.state === "SPEAKING", { timeoutMs: 10000 });
      await run.until("history", (h) => h.some((m) => m.role === "user" && /tests/i.test(m.text)), { timeoutMs: 30000 });
      await run.until("state", (s) => s.state === "LISTENING", { timeoutMs: 30000 });
      const hist = await run.cmd("history");
      const cut = hist.find((m) => m.role === "assistant");
      assert.ok(cut && !/That's the whole flow/.test(cut.text), `the stored reply holds only what was heard: ${cut && cut.text}`);
      const lat = await run.cmd("latency");
      const rec = lat.find((r) => r.speech_onset);
      assert.ok(rec, "an interruption record");
      // From where the speech starts in the audio (the injector's clock + the helper's audio time), so the voice
      // detector's own delay counts; the page ducks over 60 ms after the "ducked" it reports.
      const st0 = await run.cmd("state");
      const audioOnset = st0.speechStarts[1];   // (the injector's clock: when "Wait, stop" went in)
      assert.ok(audioOnset, `speech starts: ${JSON.stringify(st0.speechStarts)}`);
      const onsetToDuck = Math.round((rec.ducked || rec.duck_sent) + 60 - audioOnset);
      const tap = kinds(run, "tap").flatMap((t) => t.events);
      const fadeEnd = tap.find((e) => e.kind === "fade_end" || e.kind === "stop");
      assert.ok(onsetToDuck <= 200, `speech onset → ducked ${onsetToDuck} ms`);
      assert.ok(hist.some((m) => m.role === "assistant" && /npm test/.test(m.text)), "the new turn was answered");
      return { onset_to_ducked_ms: onsetToDuck, detect_ms: Math.round(rec.speech_onset - audioOnset), onset_to_interrupt_ms: Math.round(rec.interrupt_detected - audioOnset), onset_to_silent_ms: rec.audio_faded ? Math.round(rec.audio_faded - audioOnset) : null, heard: JSON.stringify((cut.text || "").slice(0, 80)), tap_events: tap.length, fade: fadeEnd ? fadeEnd.kind : null };
    },
  },

  E5: {
    title: "\"Mm-hmm\" during a reply: playback continues",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("question.wav") });
      await run.until("state", (s) => s.state === "SPEAKING", { timeoutMs: 40000 });
      await sleep(1200);
      await run.cmd("inject", { wav: wav("mmhmm.wav") });
      await run.until("state", (s) => s.state === "LISTENING", { timeoutMs: 40000 });
      assert.ok(!transitions(run).some((t) => t.to === "INTERRUPTED"), "never interrupted");
      const hist = await run.cmd("history");
      assert.ok(hist.some((m) => m.role === "assistant" && /That's the whole flow/.test(m.text)), "the whole reply was heard");
      return { ducks: kinds(run, "host").filter((e) => e.type === "duck").length, dropped: kinds(run, "dropped_turn").length };
    },
  },

  E6: {
    title: "Keyboard noise while listening: no turn",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("typing.wav") });
      await run.until("state", (s) => s.queueLeft === 0, { timeoutMs: 20000 });
      await sleep(3000);
      assert.strictEqual(kinds(run, "turn_end").length, 0, "no turn");
      assert.ok(!transitions(run).some((t) => t.to === "THINKING"), "Kural never answered");
      return { vad_events: kinds(run, "vad").length };
    },
  },

  E7: {
    title: "Real work: delegated to Claude Code, WORKING shown, the talker still answers a follow-up",
    opts: { script: SCRIPT, jobMs: 20000 },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("refactor.wav") });
      await run.until("state", (s) => s.working, { timeoutMs: 30000 });
      assert.ok(kinds(run, "job_start").length === 1, "one job started");
      await run.until("state", (s) => s.state === "LISTENING" && s.working, { timeoutMs: 30000 });
      await run.cmd("inject", { wav: wav("followup.wav") });
      await run.until("history", (h) => h.some((m) => m.role === "assistant" && /small pieces/.test(m.text)), { timeoutMs: 40000 });
      const mid = await run.cmd("state");
      assert.ok(mid.working, "the job still runs while the talker answered");
      await run.until("state", (s) => !s.working, { timeoutMs: 40000 });
      const msgs = await run.cmd("chat_messages");
      assert.ok(msgs.some((m) => m.role === "assistant" && /split parse\(\)/.test(m.text)), "the job's answer (with its code) is in the chat");
      await run.until("state", (s) => s.state === "LISTENING", { timeoutMs: 30000 });
      const spoken = kinds(run, "host").filter((e) => e.type === "assistant_text");
      return { job_turns: kinds(run, "transition").filter((t) => t.event === "job_done").length };
    },
  },

  E8: {
    title: "A Claude Code approval: a spoken \"no\" refuses; only a \"yes\" runs it",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      const reqs = () => { try { return fs.readFileSync(path.join(run.dir, "claude-requests.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
      await run.cmd("inject", { wav: wav("delete.wav") });
      await run.until("state", (s) => s.approval && s.approval.asked && s.state === "LISTENING", { timeoutMs: 60000 });
      await run.cmd("inject", { wav: wav("no.wav") });
      await run.until("state", () => reqs().some((r) => r.permission === "Bash"), { timeoutMs: 30000 });
      assert.deepStrictEqual(reqs().filter((r) => r.permission).map((r) => r.allowed), [false], "refused on no");
      await run.until("state", (s) => !s.working && s.state === "LISTENING", { timeoutMs: 40000 });
      await run.cmd("inject", { wav: wav("delete.wav") });
      await run.until("state", (s) => s.approval && s.approval.asked && s.state === "LISTENING", { timeoutMs: 60000 });
      await run.cmd("inject", { wav: wav("yes.wav") });
      await run.until("state", () => reqs().filter((r) => r.permission).length === 2, { timeoutMs: 30000 });
      assert.deepStrictEqual(reqs().filter((r) => r.permission).map((r) => r.allowed), [false, true], "ran only after yes");
      const msgs = await run.cmd("chat_messages");
      return { cards: JSON.stringify(msgs.flatMap((m) => m.perms)) };
    },
  },

  E9: {
    title: "The helper killed mid-turn: \"voice restarted\", it comes back, the text chat is fine",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("question.wav") });
      await run.until("state", (s) => s.state === "SPEAKING", { timeoutMs: 40000 });
      const pid = await run.cmd("kill_helper");
      assert.ok(pid, "killed");
      await run.until("state", (s) => s.state === "LISTENING", { timeoutMs: 10000 });
      assert.ok(kinds(run, "host").some((e) => e.type === "error"), "a notice went to the page");
      await run.until("state", (s) => s.helperReady, { timeoutMs: 120000, every: 500 });
      const pid2 = await run.cmd("helper_pid");
      assert.ok(pid2 && pid2 !== pid, "a new helper");
      await run.cmd("chat_send", { text: "still there?" });
      await run.until("chat_last", (r) => r && /still there/.test(r.text) && !r.running, { timeoutMs: 30000 });
      return { old_pid: pid, new_pid: pid2 };
    },
  },

  E10: {
    title: "Voice mode off: mic released, helper stopped, nothing left running",
    opts: { script: SCRIPT },
    async test(run, assert) {
      await voiceOn(run);
      const pid = await run.cmd("helper_pid");
      await run.cmd("voice_off");
      await sleep(2500);
      let alive = true;
      try { process.kill(pid, 0); } catch { alive = false; }
      assert.strictEqual(alive, false, `helper ${pid} still running`);
      const st = await run.cmd("state");
      assert.strictEqual(st.state, "IDLE");
      assert.ok(kinds(run, "host").some((e) => e.type === "close_mic"), "the page was told to release the microphone");
      return { helper_pid: pid };
    },
  },

  // ── real Claude (opt in: KURAL_E2E_REAL_CLAUDE=1 node test/voice-mode/e2e/run.js R1 R2) ─────────────────────
  R1: {
    title: "Real Haiku: a question by voice, the real first-audio time",
    real: true,
    opts: { realClaude: true },
    async test(run, assert) {
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("question.wav") });
      await run.until("state", (s) => s.state === "LISTENING" && transitions(run).some((t) => t.to === "SPEAKING"), { timeoutMs: 60000 });
      const rec = heardRec(await run.cmd("latency"));
      const hist = await run.cmd("history");
      const ms = (a, b) => Math.round(rec[b] - rec[a]);
      return { speech_end_to_heard_ms: ms("speech_end", "first_audio_played"), speech_end_to_turn_end_ms: ms("speech_end", "turn_end"),
        haiku_first_token_ms: ms("talker_start", "first_token"), first_chunk_after_token_ms: ms("first_token", "first_chunk"), tts_first_ms: rec.tts_first_ms,
        reply: JSON.stringify((hist.find((m) => m.role === "assistant") || {}).text || "").slice(0, 160) };
    },
  },

  R2: {
    title: "Real Claude Code: a delete is asked by voice; \"no\" keeps the file",
    real: true,
    opts: { realClaude: true },
    async test(run, assert) {
      const file = path.join(run.dir, "project/notes-old.txt");
      await voiceOn(run);
      await run.cmd("inject", { wav: wav("delete.wav") });
      await run.until("state", (s) => s.working, { timeoutMs: 60000 });
      await run.until("state", (s) => (s.approval && s.approval.asked && s.state === "LISTENING") || !s.working, { timeoutMs: 180000, every: 500 });
      const asked = (await run.cmd("state")).approval;
      if (!asked) return { note: "Claude Code finished without asking (it may have chosen not to delete): see the chat", exists: fs.existsSync(file) };
      await run.cmd("inject", { wav: wav("no.wav") });
      await run.until("state", (s) => !s.approval || !s.approval.asked, { timeoutMs: 30000 });
      await sleep(4000);
      assert.ok(fs.existsSync(file), "the file is still there after \"no\"");
      const msgs = await run.cmd("chat_messages");
      return { first_card: JSON.stringify(msgs.flatMap((m) => m.perms)), kept_after_no: fs.existsSync(file),
        spoken_question: JSON.stringify(((await run.cmd("history")).find((m) => /Go ahead/.test(m.text)) || {}).text || "") };
    },
  },

  // ── the first-time setup through the page (opt in: KURAL_E2E_SETUP=1 …/run.js S1; downloads ~200 MB) ──────────
  S1: {
    title: "First start: the consent bar, Download and start, then listening (no dev environment)",
    setup: true,
    opts: { env: { KURAL_VOICE_PYTHON: "", KURAL_VOICE_MODELS: "" } },
    async test(run, assert) {
      await run.cmd("setup_claude");
      await run.until("claude_ready", (r) => r === true, { timeoutMs: 40000, every: 500 });
      await run.cmd("chat_open");
      await run.click(".vm-btn");
      await run.until("state", () => kinds(run, "host").some((e) => e.type === "setup"), { timeoutMs: 20000 });
      assert.strictEqual((await run.cmd("state")).state, "IDLE", "nothing runs before you agree");
      const t0 = Date.now();
      await run.click(".vm-bar .cb.primary");
      await run.until("state", (s) => s.helperReady && s.state === "LISTENING", { timeoutMs: 900000, every: 1000 });
      return { setup_s: Math.round((Date.now() - t0) / 1000) };
    },
  },
};
