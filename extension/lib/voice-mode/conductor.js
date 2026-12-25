// Voice mode's conductor, the doing half (no vscode inside): it feeds events to the state machine (machine.js) and
// does what its effects say, with the parts behind their interfaces (interfaces.js): the voice helper, the talker,
// a chunker per turn, the barge-in policy, the history and the Claude Code bridge. The machine is the only thing that
// changes state; the parts only emit events. Every effect and event for an old turn is dropped (turnId).
//
// It also keeps a latency record per turn (speech end → turn end → talker → first token → first chunk → first audio
// made → first audio heard; and for interruptions: speech onset → duck → stop) for diagnostics and the tests.
const { initial, step } = require("./machine");

const FADE_MS = 80;               // the stop fade (no click)
const STOP_WAIT_MS = 1000;        // the page answers stop_playback with a bookmark; without one in time, the last mark counts
const TICK_MS = 50;               // the barge-in policy's clock while Kural talks
const RESTARTS = [1000, 2000, 4000, 8000, 16000];   // the helper's restart back-off; more crashes in 2 minutes: give up
const KEEP_TURNS = 30;

class Conductor {
  // parts: {helper, talker, makeChunker, barge, history, bridge} · post(type, fields): a host→page message ·
  // helperConfig(): Promise<config for hello> · settings(): {mode, inputDevice, speed, logTranscripts} ·
  // log(line) · record(ev) (test log) · now() (ms) · timers: {setTimeout, clearTimeout, setInterval, clearInterval}
  constructor({ helper, talker, makeChunker, barge, history, bridge, post, helperConfig, settings = () => ({}), log = () => {},
    record = () => {}, now = () => Date.now(), timers = globalThis }) {
    Object.assign(this, { helper, talker, makeChunker, barge, history, bridge, post, helperConfig, settings, log, record, now, timers });
    this.ctx = initial();
    this.turns = new Map();        // turnId → {chunker, nextChunk, asked: Set, answered: Set, talkerDone, sentEnd, firstAudio, texts: []}
    this.latency = [];             // the last KEEP_TURNS records
    this.lastMark = null;          // {turnId, chunkId, playedMs}
    this.stopWait = null;
    this.tickTimer = null;
    this.crashes = [];
    this.restartTimer = null;
    this.helperReady = false;
    this.utt = { onsetAt: null, speechEndAt: null, lastText: "" };
    this.wire();
  }

  // ── the parts' events → machine events ─────────────────────────────────────────────────────────
  wire() {
    const h = this.helper, t = this.talker, b = this.bridge;
    h.on("vad", (e) => this.onVad(e));
    h.on("partial", (e) => this.onPartial(e));
    h.on("turn_end", (e) => this.onTurnEnd(e));
    h.on("utterance_dropped", (e) => { this.trace("utterance_dropped", e); this.apply(this.barge.vad({ speaking: false, atMs: 0 }, this.now())); });
    h.on("audio", (e) => this.onAudio(e));
    h.on("speak_error", (e) => { this.log(`voice mode: the voice failed on turn ${e.turnId} chunk ${e.chunkId}: ${e.message}`); this.answered(e.turnId, e.chunkId); });
    h.on("error", (e) => { this.trace("helper_error", e); if (e.fatal && this.ctx.state !== "IDLE") this.post("error", { code: e.code, message: e.message }); });
    h.on("exit", (e) => this.onHelperExit(e));
    t.on("text", (e) => this.onTalkerText(e));
    t.on("done", (e) => this.onTalkerDone(e));
    t.on("failed", (e) => this.dispatch({ type: "talker_failed", turnId: e.turnId, message: e.message }));
    t.on("delegate", (e) => this.dispatch({ type: "delegate", turnId: e.turnId, task: e.task, now: this.now() }));
    t.on("stop_job", (e) => this.dispatch({ type: "stop_job_requested", turnId: e.turnId }));
    if (b) {
      b.on("progress", (e) => this.dispatch({ type: "job_progress", text: e.text, now: this.now() }));
      b.on("approval", (e) => this.dispatch({ type: "job_approval_needed", id: e.id, question: e.question }));
      b.on("approval_resolved", (e) => this.dispatch({ type: "approval_resolved", id: e.id }));
      b.on("done", (e) => this.dispatch({ type: "job_done", text: e.text }));
      b.on("failed", (e) => this.dispatch({ type: "job_failed", text: e.text }));
      b.on("stopped", (e) => this.dispatch({ type: "job_stopped", text: e.text }));
    }
  }

  // ── the machine ────────────────────────────────────────────────────────────────────────────────
  dispatch(ev) {
    const from = this.ctx.state, wasWorking = this.ctx.working;
    const { ctx, effects } = step(this.ctx, ev);
    this.ctx = ctx;
    const changed = from !== ctx.state || wasWorking !== ctx.working;
    if (changed || ev.type !== "user_speech") {
      this.log(`voice mode: [turn ${ctx.turnId}] ${from}${wasWorking ? "+WORKING" : ""} --${ev.type}--> ${ctx.state}${ctx.working ? "+WORKING" : ""}`);
      this.record({ kind: "transition", from, event: ev.type, to: ctx.state, working: ctx.working, turnId: ctx.turnId, at: this.now() });
    }
    for (const fx of effects) {
      try { this.run(fx); } catch (e) { this.log(`voice mode: effect ${fx.type} failed: ${e.stack || e.message}`); }
    }
    if (changed) this.stateChanged(from);
    return ctx;
  }

  stateChanged(from) {
    const s = this.ctx.state;
    this.post("state", { state: s, working: this.ctx.working, turnId: this.ctx.turnId, mic: s !== "IDLE", approval: !!(this.ctx.approval && this.ctx.approval.asked) });
    if (s === "SPEAKING" && from !== "SPEAKING") {
      this.helper.setSpeaking(true);
      this.apply(this.barge.speaking(this.ctx.turnId));
      this.startTicks();
    } else if (from === "SPEAKING" && s !== "SPEAKING") {
      this.helper.setSpeaking(false);
      this.barge.speaking(null);
      this.stopTicks();
    }
  }

  run(fx) {
    switch (fx.type) {
      case "helper_start": return this.startHelper();
      case "helper_stop": this.helperReady = false; this.timers.clearTimeout(this.restartTimer); this.restartTimer = null; return this.helper.stop();
      case "open_mic": { const s = this.settings(); return this.post("open_mic", { mode: s.mode === "pushToTalk" ? "pushToTalk" : "conversation", ...(s.inputDevice ? { device: s.inputDevice } : {}), ...(s.tap ? { tap: true } : {}) }); }
      case "close_mic": return this.post("close_mic", {});
      case "talker_start": return this.startTalker(fx);
      case "talker_cancel": return this.talker.cancel(fx.turnId);
      case "tts_cancel": { this.helper.cancel(fx.turnId); const turn = this.turns.get(fx.turnId); if (turn) turn.cancelled = true; return; }
      case "playback_start": return;   // (the page plays each chunk as it arrives; the state change starts the barge-in policy)
      case "playback_stop": return this.stopPlayback(fx);
      case "history_user": this.trace("history_user", { text: this.private(fx.text) }); return this.history.addUser(fx.text);
      case "history_retract_user": return this.history.retractUser();
      case "history_assistant": return this.commitAssistant(fx);
      case "history_truncate": { const r = this.history.truncate(fx.turnId, fx.heardUpToChunk, fx.heardUpToMs); this.trace("history_truncate", { turnId: fx.turnId, heardUpToChunk: fx.heardUpToChunk, heardUpToMs: fx.heardUpToMs, text: this.private(r.text), exact: r.exact }); return; }
      case "end_of_turn": { const turn = this.turns.get(fx.turnId); if (turn) { turn.talkerDone = true; this.maybeEnd(fx.turnId); } return; }
      case "speak_fixed": return this.speakFixed(fx);
      case "approval_answer": this.trace("approval_answer", { id: fx.id, allow: fx.allow }); if (this.bridge) this.bridge.answer(fx.id, fx.allow); return;
      case "job_start": this.trace("job_start", { task: this.private(fx.task) }); if (this.bridge) this.bridge.start(fx.task); return;
      case "job_followup": if (this.bridge) this.bridge.followup(fx.task); return;
      case "job_stop": if (this.bridge) this.bridge.stop(); return;
      case "show_error": return this.post("error", { code: "voice", message: fx.message });
      case "show_notice": return this.post("error", { code: "notice", message: fx.text });
      case "show_job": return this.post("job_status", { jobId: 0, phase: fx.phase, text: String(fx.text || "").slice(0, 2000) });
      case "stale": case "dropped_turn": case "unknown_event": return this.trace(fx.type, fx);
      default: this.log(`voice mode: no runner for effect ${fx.type}`);
    }
  }

  // ── listening ──────────────────────────────────────────────────────────────────────────────────
  onVad(e) {
    const now = this.now();
    if (e.speaking) this.utt.onsetAt = now; else this.utt.speechEndAt = now;
    this.trace("vad", { utt: e.utt, speaking: e.speaking, atMs: e.atMs });
    // (The policy always hears the voice detector, so it knows whether you're still talking when Kural starts; it acts
    // only while Kural speaks.)
    const actions = this.barge.vad({ speaking: e.speaking, atMs: e.atMs }, now);
    if (this.ctx.state === "SPEAKING") {
      if (e.speaking) this.mark(this.ctx.turnId, "speech_onset", now);
      this.apply(actions);
    }
    if (this.ctx.state !== "IDLE") this.dispatch({ type: "user_speech", speaking: !!e.speaking });
  }

  onPartial(e) {
    this.utt.lastText = e.text;
    this.post("transcript_partial", { utt: e.utt, text: e.text });
    if (this.ctx.state === "SPEAKING") this.apply(this.barge.partial(e.text, this.now()));
  }

  onTurnEnd(e) {
    const now = this.now();
    this.post("transcript_final", { utt: e.utt, text: e.text });
    this.trace("turn_end", { utt: e.utt, text: this.private(e.text), reason: e.reason, silenceMs: e.silenceMs, sttMs: e.sttMs, prob: e.prob });
    this.pendingLatency = { speech_end: this.utt.speechEndAt, turn_end: now, stt_ms: e.sttMs, reason: e.reason, silence_ms: e.silenceMs };
    // (The final transcript counts as the last partial: a short "stop it" may only be known now.)
    if (this.ctx.state === "SPEAKING") this.apply(this.barge.partial(e.text, now));
    if (this.ctx.state === "SPEAKING") this.apply(this.barge.vad({ speaking: false, atMs: 0 }, now));
    this.dispatch({ type: "turn_end", text: e.text });
  }

  // The barge-in policy's actions.
  apply(actions) {
    for (const a of actions || []) {
      if (a.turnId !== undefined && a.turnId !== this.ctx.turnId) continue;
      if (a.type === "duck") { this.mark(a.turnId, "duck_sent", this.now()); this.post("duck", { turnId: a.turnId, level: a.level, rampMs: a.rampMs }); }
      else if (a.type === "unduck") this.post("unduck", { turnId: a.turnId, rampMs: a.rampMs });
      else if (a.type === "interrupt") { this.mark(a.turnId, "interrupt_detected", this.now()); this.dispatch({ type: "interrupt", turnId: a.turnId }); }
    }
  }

  startTicks() { this.stopTicks(); this.tickTimer = this.timers.setInterval(() => this.apply(this.barge.tick(this.now())), TICK_MS); }
  stopTicks() { if (this.tickTimer) this.timers.clearInterval(this.tickTimer); this.tickTimer = null; }

  // ── speaking ───────────────────────────────────────────────────────────────────────────────────
  turn(turnId) {
    let t = this.turns.get(turnId);
    if (!t) {
      // (The helper makes speech one request at a time across turns: anything an older turn still has queued would
      // hold up this turn's first chunk.)
      for (const [id, old] of this.turns) if (id < turnId && !old.cancelled && !old.sentEnd) { old.cancelled = true; this.helper.cancel(id); }
      t = { chunker: this.makeChunker(), nextChunk: 0, asked: new Set(), answered: new Set(), talkerDone: false, sentEnd: false, firstAudio: false, cancelled: false };
      this.turns.set(turnId, t);
      for (const id of this.turns.keys()) if (id < turnId - 3) this.turns.delete(id);
    }
    return t;
  }

  startTalker(fx) {
    const turn = this.turn(fx.turnId);
    const rec = { turnId: fx.turnId, kind: fx.kind, ...(fx.kind === "user" ? this.pendingLatency : {}), talker_start: this.now() };
    if (fx.kind === "user") this.pendingLatency = null;
    this.latency.push(rec);
    if (this.latency.length > KEEP_TURNS) this.latency.shift();
    turn.rec = rec;
    this.talker.start({ turnId: fx.turnId, kind: fx.kind, text: fx.text, history: this.history.messages(),
      context: { job: this.bridge ? this.bridge.status() : null } });
  }

  onTalkerText(e) {
    if (e.turnId !== this.ctx.turnId) return;
    const turn = this.turn(e.turnId);
    if (turn.cancelled) return;
    if (turn.rec && !turn.rec.first_token) turn.rec.first_token = this.now();
    for (const piece of turn.chunker.push(e.text)) this.speakPiece(e.turnId, turn, piece);
  }

  onTalkerDone(e) {
    const turn = this.turns.get(e.turnId);
    if (!turn || turn.cancelled || e.turnId !== this.ctx.turnId) return;
    for (const piece of turn.chunker.end()) this.speakPiece(e.turnId, turn, piece);
    if (turn.rec && e.firstTokenMs !== undefined) turn.rec.first_token_ms = e.firstTokenMs;
    if (turn.nextChunk === 0) return this.dispatch({ type: "nothing_to_say", turnId: e.turnId });
    this.dispatch({ type: "talker_done", turnId: e.turnId });
  }

  speakPiece(turnId, turn, piece) {
    const spoken = String(piece.spoken || "").trim();
    if (!spoken) return;
    const chunkId = turn.nextChunk++;
    turn.asked.add(chunkId);
    if (chunkId === 0 && turn.rec) turn.rec.first_chunk = this.now();
    this.post("assistant_text", { turnId, chunkId, text: spoken });   // (the caption is what's said: a code piece's text is the code)
    this.helper.speak({ turnId, chunkId, text: spoken, first: chunkId === 0, speed: this.settings().speed || 1 });
  }

  // A sentence Kural says itself (an approval question, an error): no talker, straight to the voice.
  speakFixed(fx) {
    const turn = this.turn(fx.turnId);
    turn.rec = { turnId: fx.turnId, kind: fx.kind, talker_start: this.now() };
    for (const piece of [...turn.chunker.push(fx.text), ...turn.chunker.end()]) this.speakPiece(fx.turnId, turn, piece);
    turn.talkerDone = true;
    if (turn.nextChunk === 0) this.dispatch({ type: "nothing_to_say", turnId: fx.turnId });
  }

  onAudio(e) {
    const turn = this.turns.get(e.turnId);
    if (!turn || turn.cancelled || e.turnId !== this.ctx.turnId || this.ctx.state === "IDLE") return this.trace("stale_audio", { turnId: e.turnId, chunkId: e.chunkId });
    this.history.addChunk(e.turnId, e.chunkId, e.text, e.wordTimings);
    this.post("audio_chunk", { turnId: e.turnId, chunkId: e.chunkId, pcm: e.pcm, sampleRate: e.sampleRate, text: e.text, ...(e.wordTimings ? { wordTimings: e.wordTimings } : {}) });
    if (e.chunkId === 0 && turn.rec) { turn.rec.first_audio_ready = this.now(); turn.rec.tts_first_ms = e.ms; }
    if (!turn.firstAudio) { turn.firstAudio = true; this.dispatch({ type: "first_audio_ready", turnId: e.turnId }); }
    this.answered(e.turnId, e.chunkId);
  }

  answered(turnId, chunkId) {
    const turn = this.turns.get(turnId);
    if (!turn) return;
    turn.answered.add(chunkId);
    this.maybeEnd(turnId);
  }

  // Every chunk asked for has come back (or failed) and the talker is done: tell the page this turn has no more.
  maybeEnd(turnId) {
    const turn = this.turns.get(turnId);
    if (!turn || turn.sentEnd || !turn.talkerDone || turn.cancelled) return;
    if ([...turn.asked].some((id) => !turn.answered.has(id))) return;
    turn.sentEnd = true;
    const made = [...turn.answered].filter((id) => turn.asked.has(id));
    this.post("end_of_turn", { turnId, lastChunkId: made.length ? Math.max(...made) : -1 });
    if (!turn.firstAudio && this.ctx.state === "THINKING" && turnId === this.ctx.turnId) this.dispatch({ type: "nothing_to_say", turnId });
  }

  stopPlayback(fx) {
    this.post("stop_playback", { turnId: fx.turnId, fadeMs: FADE_MS, reason: fx.reason === "interrupt" ? "interrupt" : fx.reason === "disable" ? "disable" : "stop" });
    if (fx.reason !== "interrupt") return;
    this.timers.clearTimeout(this.stopWait);
    this.stopWait = this.timers.setTimeout(() => {
      this.stopWait = null;
      if (this.ctx.state !== "INTERRUPTED" || this.ctx.turnId !== fx.turnId) return;
      const m = this.lastMark && this.lastMark.turnId === fx.turnId ? this.lastMark : { chunkId: 0, playedMs: 0 };
      this.log("voice mode: the page didn't send where playback stopped; using the last mark");
      this.dispatch({ type: "playback_stopped", turnId: fx.turnId, heardUpToChunk: m.chunkId, heardUpToMs: m.playedMs });
    }, STOP_WAIT_MS);
  }

  commitAssistant(fx) {
    if (fx.heard === "all") { const text = this.history.heardAll(fx.turnId); return this.trace("history_assistant", { turnId: fx.turnId, text: this.private(text), heard: "all" }); }
    const m = this.lastMark && this.lastMark.turnId === fx.turnId ? this.lastMark : null;
    const r = this.history.truncate(fx.turnId, m ? m.chunkId : 0, m ? m.playedMs : 0);
    this.trace("history_assistant", { turnId: fx.turnId, text: this.private(r.text), heard: "partial" });
  }

  // ── the page ───────────────────────────────────────────────────────────────────────────────────
  onPage(m) {
    switch (m.type) {
      case "control": return this.control(m.action, m.detail);
      case "audio_frame": if (this.helperReady && this.ctx.state !== "IDLE") this.helper.audio(m.seq, m.pcm); return;
      case "mic_ready":
        this.log(`voice mode: microphone open (${m.sampleRate} Hz${m.processing ? `, ${Object.entries(m.processing).map(([k, v]) => `${k} ${v}`).join(", ")}` : ""})`);
        return this.trace("mic_ready", { sampleRate: m.sampleRate, processing: m.processing });
      case "mic_error": this.post("error", { code: m.code, message: micMessage(m) }); return this.dispatch({ type: "voice_disabled" });
      case "playback_started": {
        const turn = this.turns.get(m.turnId);
        if (turn && turn.rec && m.chunkId === 0 && !turn.rec.first_audio_played) { turn.rec.first_audio_played = this.now(); turn.rec.output_latency_ms = m.outputLatencyMs; this.logLatency(turn.rec); }
        return;
      }
      case "playback_mark": this.lastMark = { turnId: m.turnId, chunkId: m.chunkId, playedMs: m.playedMs }; return;
      case "playback_stopped":
        this.timers.clearTimeout(this.stopWait); this.stopWait = null;
        this.mark(m.turnId, "audio_faded", this.now());
        return this.dispatch({ type: "playback_stopped", turnId: m.turnId, heardUpToChunk: m.heardUpToChunk, heardUpToMs: m.heardUpToMs });
      case "playback_finished": return this.dispatch({ type: "playback_finished", turnId: m.turnId });
      case "ducked": return this.mark(m.turnId, "ducked", this.now());
      case "tap": return this.record({ kind: "tap", events: m.events });
    }
  }

  control(action) {
    switch (action) {
      case "enable": return this.dispatch({ type: "voice_enabled" });
      case "disable": return this.dispatch({ type: "voice_disabled" });
      case "ptt_up": return this.helper.endUtterance();
      case "ptt_down": return;
      case "stop_job": return this.dispatch({ type: "stop_job_requested" });
      case "approve": case "deny": if (this.ctx.approval && this.bridge) { const id = this.ctx.approval.id; this.bridge.answer(id, action === "approve"); this.dispatch({ type: "approval_resolved", id }); } return;
      default: this.trace("control", { action });
    }
  }

  // ── the helper's life ──────────────────────────────────────────────────────────────────────────
  async startHelper() {
    if (this.helper.alive()) return;
    this.helperReady = false;
    let config;
    try {
      config = await this.helperConfig();
      if (this.ctx.state === "IDLE") return;
      const r = await this.helper.start(config);
      if (this.ctx.state === "IDLE") { this.helper.stop(); return; }
      this.helperReady = true;
      this.log(`voice mode: helper ready (${Object.entries(r.models || {}).map(([k, v]) => `${k} ${v}`).join(", ")})`);
      this.record({ kind: "helper_ready", models: r.models });
      if (this.talker.warm) this.talker.warm();
    } catch (e) {
      this.log(`voice mode: the voice helper didn't start: ${e.message}`);
      if (this.ctx.state !== "IDLE") this.dispatch({ type: "fatal_error", message: e.userMessage || `Voice mode couldn't start: ${e.message}` });
    }
  }

  onHelperExit(e) {
    this.helperReady = false;
    this.record({ kind: "helper_exit", expected: e.expected, code: e.code, signal: e.signal });
    if (e.expected || this.ctx.state === "IDLE") return;
    const now = this.now();
    this.crashes = this.crashes.filter((t) => now - t < 120000).concat(now);
    if (this.crashes.length > RESTARTS.length) {
      this.log("voice mode: the voice helper keeps stopping; voice mode is off");
      return this.dispatch({ type: "fatal_error", message: "The voice helper keeps stopping, so voice mode turned off. The text chat works as before." });
    }
    this.log(`voice mode: the voice helper stopped (${e.signal || e.code}); restarting`);
    this.dispatch({ type: "helper_lost" });
    const wait = RESTARTS[this.crashes.length - 1];
    this.timers.clearTimeout(this.restartTimer);
    this.restartTimer = this.timers.setTimeout(() => { this.restartTimer = null; if (this.ctx.state !== "IDLE") this.startHelper(); }, wait);
  }

  // ── diagnostics ────────────────────────────────────────────────────────────────────────────────
  mark(turnId, key, at) {
    const rec = this.latency.find((r) => r.turnId === turnId);
    if (rec && rec[key] === undefined) rec[key] = at;
  }

  logLatency(rec) {
    const d = (a, b) => (rec[a] !== undefined && rec[b] !== undefined ? Math.round(rec[b] - rec[a]) : null);
    const parts = [["speech end → turn end", d("speech_end", "turn_end")], ["turn end → talker", d("turn_end", "talker_start")],
      ["talker → first token", d("talker_start", "first_token")], ["→ first chunk", d("first_token", "first_chunk")],
      ["→ audio made", d("first_chunk", "first_audio_ready")], ["→ heard", d("first_audio_ready", "first_audio_played")],
      ["speech end → heard", d("speech_end", "first_audio_played")]];
    this.log(`voice mode: turn ${rec.turnId} latency: ${parts.filter((p) => p[1] !== null).map((p) => `${p[0]} ${p[1]} ms`).join(", ")}`);
    this.record({ kind: "latency", ...rec });
  }

  diagnostics() {
    return { state: this.ctx.state, working: this.ctx.working, turnId: this.ctx.turnId, helper: this.helper.alive(), helperReady: this.helperReady,
      crashes: this.crashes.length, latency: this.latency.slice(-10) };
  }

  private(text) { return this.settings().logTranscripts ? text : `(${String(text || "").length} characters)`; }

  trace(kind, data) { this.record({ kind, ...data }); }

  dispose() {
    this.stopTicks();
    this.timers.clearTimeout(this.stopWait);
    this.timers.clearTimeout(this.restartTimer);
    if (this.ctx.state !== "IDLE") this.dispatch({ type: "voice_disabled" });
    else this.helper.stop();
    this.talker.stop();
  }
}

function micMessage(m) {
  if (m.code === "NotAllowedError") return "Kural wasn't allowed to use the microphone. Allow it in your system's privacy settings and try again.";
  if (m.code === "NotFoundError") return "No microphone found. Plug one in and try again.";
  if (m.code === "DeviceLost") return "The microphone went away. Voice mode turned off.";
  return `The microphone didn't work: ${m.message}`;
}

module.exports = { Conductor, FADE_MS, STOP_WAIT_MS, RESTARTS };
