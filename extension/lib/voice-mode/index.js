// Voice mode, Kural's side: a spoken conversation with the chat's Claude. The chat wires it (lib/chat/index.js): page
// messages {type: "voiceMode", m} come to onPage(); what it says goes back only to the page that started it. The parts:
//   machine.js (the pure state machine) · conductor.js (does what the machine says) · helper-client.js (the Python voice
//   helper: listening and the voice) · talker.js (Haiku) · chunker.js · barge.js · history.js · bridge.js (Claude Code
//   jobs in this chat) · env.js (the helper's Python and models, downloaded once after you agree)
// Nothing runs and nothing is downloaded until you start voice mode; the text chat never depends on any of it.
// One voice session per window, in one chat.
const fs = require("fs");
const os = require("os");
const path = require("path");
const vscode = require("vscode");
const { fromPage, make } = require("./protocol");
const { Conductor } = require("./conductor");
const { HelperClient } = require("./helper-client");
const { Bridge } = require("./bridge");
const { VoiceEnv } = require("./env");
const e2e = require("./e2e-control");

const cfg = () => vscode.workspace.getConfiguration("kural.voiceMode");

class VoiceMode {
  // chat: the ChatView · isClaude(tab): the chat's model is a Claude one · claudeReady(): Claude is set up
  constructor({ context, chat, log, isClaude = () => true, claudeReady = () => true }) {
    Object.assign(this, { context, chat, log, isClaude, claudeReady });
    const storage = context.globalStorageUri.fsPath;
    this.env = new VoiceEnv({ dir: path.join(storage, "voice-mode"), listenDir: path.join(storage, "listen"), log });
    this.session = null;   // {tabId, pane, conductor, helper, talker, bridge, history, inject}
    this.installing = null;
    this.control = e2e.start(this.testCommands(), log);
  }

  // Its commands and settings watch (the chat's register() adds them).
  register() {
    return [
      vscode.commands.registerCommand("kural.voiceMode.toggle", () => this.toggleFromKey()),
      vscode.commands.registerCommand("kural.voiceMode.diagnostics", () => this.showDiagnostics()),
      vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration("kural.voiceMode") && this.session) this.reconfigure(); }),
    ];
  }

  settings() {
    const c = cfg();
    return { enabled: c.get("enabled", true), mode: c.get("mode", "conversation"), inputDevice: c.get("inputDevice", ""), outputDevice: c.get("outputDevice", ""),
      sttModel: c.get("stt.model", "base.en"), speed: Math.min(2, Math.max(0.5, Number(c.get("tts.speed", 1)) || 1)),
      silenceMs: Number(c.get("turn.silenceMs", 2400)) || 2400, minSpeechMs: Number(c.get("bargeIn.minSpeechMs", 300)) || 300,
      talkerModel: c.get("talker.model", "haiku") === "sonnet" ? "sonnet" : "haiku", logTranscripts: !!c.get("debug.logTranscripts", false),
      tap: !!this.control };   // (test only: the player reports what it played)
  }

  record(ev) { if (this.control) this.control.record(ev); }

  // ── the page ─────────────────────────────────────────────────────────────────────────────────
  post(pane, type, fields) {
    const m = make("host", type, fields);
    if (pane) this.chat.postTo(pane, { type: "voiceMode", tabId: this.session ? this.session.tabId : undefined, m });
    if (type !== "audio_chunk") this.record({ kind: "host", type, ...(type === "state" ? { state: fields.state, working: fields.working } : {}) });
  }

  onPage(tab, pane, raw) {
    const r = fromPage(raw);
    if (r.why) { this.log(`voice mode: dropped a page message: ${r.why}`); return; }
    const m = r.msg;
    if (m.type === "control") {
      if (m.action === "enable") { const inject = !!this.testInject; this.testInject = false; return this.start(tab, pane, { inject }); }
      if (m.action === "consent") return this.consent(tab, pane);
      if (m.action === "decline") { this.pendingStart = null; return this.post(pane, "setup", { phase: "failed", message: "Voice mode needs those downloads. You can start it again any time." }); }
    }
    const s = this.session;
    if (!s || s.tabId !== tab.id) return;
    if (m.type === "control" && m.action === "disable") return this.end();
    if (m.type === "audio_frame") { s.frames = (s.frames || 0) + 1; if (s.inject) return; }
    s.conductor.onPage(m);
  }

  async start(tab, pane, opts = {}) {
    const st = this.settings();
    if (!st.enabled) return;
    if (this.session && this.session.tabId === tab.id) { this.session.pane = pane || this.session.pane; return; }
    if (this.session) this.end();
    if (tab.visiting) return this.post(pane, "error", { code: "visiting", message: "This chat is from another project. Continue it here first." });
    if (!this.isClaude(tab)) return this.post(pane, "error", { code: "not_claude", message: "Voice mode talks with Claude. Pick a Claude model for this chat first." });
    if (!this.claudeReady()) return this.post(pane, "error", { code: "no_claude", message: "Voice mode needs Claude. Set it up in Get started first." });
    const status = await this.env.status(st.sttModel).catch((e) => ({ ready: false, error: e.message, parts: [], totalMB: 0 }));
    if (status.unsupported) return this.post(pane, "error", { code: "unsupported", message: "Voice mode isn't available for this computer yet." });
    if (!status.ready) {
      this.pendingStart = { tabId: tab.id, pane, opts };
      return this.post(pane, "setup", { phase: "consent", sizeMB: status.totalMB, message: `Voice mode runs on this computer and needs ${status.parts.map((p) => p.what).join(", ")} (about ${status.totalMB} MB, once). Only the words go to Claude; your voice never leaves this computer.` });
    }
    this.begin(tab, pane, opts);
  }

  async consent(tab, pane) {
    if (this.installing) return;
    const st = this.settings();
    this.installing = new AbortController();
    try {
      await this.env.install(st.sttModel, { signal: this.installing.signal, onProgress: (p) => this.post(pane, "setup", { phase: p.phase === "ready" ? "starting" : p.phase, pct: p.pct, message: p.what ? `Getting ${p.what}…` : "" }) });
      this.installing = null;
      const want = this.pendingStart; this.pendingStart = null;
      const t = want ? this.chat.tab(want.tabId) : tab;
      if (t) this.begin(t, want ? want.pane : pane, want ? want.opts : {});
    } catch (e) {
      this.installing = null;
      this.log(`voice mode: setup failed: ${e.message}`);
      this.post(pane, "setup", { phase: "failed", message: `Voice mode couldn't be set up: ${e.message}` });
    }
  }

  begin(tab, pane, { inject = false } = {}) {
    const st = this.settings();
    const { Talker } = require("./talker");
    const { Chunker } = require("./chunker");
    const { BargePolicy } = require("./barge");
    const { History } = require("./history");
    const paths = this.env.paths(st.sttModel);
    const helper = new HelperClient({ python: paths.python, log: this.log });
    const talker = new Talker({ model: () => this.settings().talkerModel, log: this.log, cwd: () => this.chat.root() || os.tmpdir() });
    const history = new History();
    const bridge = new Bridge({ chat: this.chatFace(), tabId: tab.id, log: this.log });
    const s = { tabId: tab.id, pane, helper, talker, history, bridge, inject, frames: 0 };
    for (const e of ["done", "failed", "stopped"]) bridge.on(e, () => { const t = this.chat.tab(s.tabId); if (t) delete t.voiceJob; });
    s.conductor = new Conductor({ helper, talker, makeChunker: () => new Chunker(), barge: new BargePolicy({ minSpeechMs: st.minSpeechMs }), history, bridge,
      post: (type, fields) => this.post(s.pane, type, fields), helperConfig: async () => this.helperConfig(), settings: () => this.settings(),
      log: this.log, record: (ev) => this.record(ev) });
    this.session = s;
    this.log(`voice mode: on in chat ${tab.id}${inject ? " (test audio)" : ""}`);
    s.conductor.dispatch({ type: "voice_enabled" });
    if (inject) this.startInjector(s);
  }

  helperConfig() {
    const st = this.settings(), p = this.env.paths(st.sttModel);
    const threads = Math.max(2, Math.min(8, (os.availableParallelism ? os.availableParallelism() : os.cpus().length) - 2));
    return { engines: process.env.KURAL_VOICE_FAKE_ENGINES === "1" ? "fake" : "real",
      stt: { model: st.sttModel, modelDir: p.whisper, language: "en", threads, computeType: "int8" },
      vad: { threshold: 0.5, minSpeechMs: 96, endSilenceMs: 250 },
      turn: { smartTurn: true, smartTurnPath: p.smartTurn, quickMs: 300, silenceMs: st.silenceMs, threshold: 0.8 },
      tts: { engine: "supertonic", dir: p.supertonic, voice: "F1", threads: Math.min(4, threads), speed: st.speed } };
  }

  reconfigure() {
    const s = this.session;
    if (!s) return;
    if (!this.settings().enabled) return this.end();
    s.helper.configure(this.helperConfig());
  }

  // The chat as the bridge needs it.
  chatFace() {
    const chat = this.chat;
    return {
      sendText: (tabId, text) => { const tab = chat.tab(tabId); if (!tab) throw new Error("the chat was closed"); tab.voiceJob = true; return chat.send(tab, [{ t: "text", v: text }], []); },
      stop: (tabId) => chat.handle({ type: "stop", tabId }, chat.cur()),
      answerPermission: (tabId, pid, allow) => chat.answerPermission(tabId, pid, allow),
      observe: (tabId, handlers) => chat.observeTab(tabId, handlers),
    };
  }

  end() {
    const s = this.session;
    if (!s) return;
    this.session = null;
    this.stopInjector(s);
    try { s.conductor.dispose(); } catch (e) { this.log(`voice mode: ${e.message}`); }
    s.bridge.dispose();
    const t = this.chat.tab(s.tabId); if (t) delete t.voiceJob;
    this.post(s.pane, "state", { state: "IDLE", working: false, turnId: s.conductor.ctx.turnId, mic: false });
    this.post(s.pane, "close_mic", {});
    this.log(`voice mode: off in chat ${s.tabId}`);
  }

  tabClosed(id) { if (this.session && this.session.tabId === id) this.end(); }

  toggleFromKey() {
    const pane = this.chat.cur();
    if (pane) this.chat.postTo(pane, { type: "voiceModeToggle" });
  }

  showDiagnostics() {
    const s = this.session;
    const d = s ? s.conductor.diagnostics() : { state: "IDLE (voice mode is off)" };
    const lines = [`voice mode diagnostics: state ${d.state}${d.working ? " + working" : ""}, helper ${d.helper ? (d.helperReady ? "ready" : "starting") : "not running"}, restarts ${d.crashes || 0}`];
    for (const r of d.latency || []) {
      const x = (a, b) => (r[a] !== undefined && r[b] !== undefined ? `${Math.round(r[b] - r[a])}` : "–");
      lines.push(`  turn ${r.turnId} (${r.kind}): speech end→turn end ${x("speech_end", "turn_end")} ms · turn end→first token ${x("turn_end", "first_token")} · →first chunk ${x("first_token", "first_chunk")} · →audio made ${x("first_chunk", "first_audio_ready")} · →heard ${x("first_audio_ready", "first_audio_played")} · speech end→heard ${x("speech_end", "first_audio_played")}${r.speech_onset ? ` · interrupt: onset→duck ${x("speech_onset", "ducked")} · →faded ${x("speech_onset", "audio_faded")}` : ""}`);
    }
    for (const l of lines) this.log(l);
    require("../log").showLog();
    return lines;
  }

  // ── test only (KURAL_VOICE_E2E) ──────────────────────────────────────────────────────────────
  // Test audio goes in as if from the microphone, at the microphone's pace (512 samples every 32 ms), with silence in
  // between, so the helper's timing is real.
  startInjector(s) {
    s.queue = []; s.seq = 0; s.speechStarts = []; s.quietFrames = 16;
    const t0 = Date.now();
    // (Paced by the clock, not by the timer: timers drift, a 32 ms interval runs a little slow.)
    s.injectTimer = setInterval(() => {
      if (this.session !== s) return;
      const due = Math.floor((Date.now() - t0) / 32);
      while (s.seq < due) {
        const frame = s.queue.length ? s.queue.shift() : new Int16Array(512);
        // (When each stretch of speech went in: loud frames after half a second of quiet. The tests time from it.)
        let sum = 0; for (let i = 0; i < frame.length; i += 4) sum += frame[i] * frame[i];
        const loud = Math.sqrt(sum / (frame.length / 4)) > 600;
        if (loud && s.quietFrames >= 16) s.speechStarts.push(Date.now());
        s.quietFrames = loud ? 0 : (s.quietFrames || 0) + 1;
        s.conductor.onPage({ type: "audio_frame", v: 1, ts: Date.now(), seq: s.seq++, pcm: frame });
      }
    }, 16);
  }

  // (test only) The chat panel on screen and its page loaded.
  async pageReady(ms = 20000) {
    await this.chat.reveal();
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const p = this.chat.cur(); if (p && p.ready) return p; await new Promise((r) => setTimeout(r, 100)); }
    return this.chat.cur();
  }

  stopInjector(s) { if (s && s.injectTimer) clearInterval(s.injectTimer); }

  queueWav(file) {
    const s = this.session;
    if (!s || !s.inject) throw new Error("voice mode isn't on with test audio");
    const b = fs.readFileSync(file);
    let at = 12;
    while (b.toString("ascii", at, at + 4) !== "data") at += 8 + b.readUInt32LE(at + 4);
    const n = b.readUInt32LE(at + 4) / 2, pcm = new Int16Array(n);
    for (let i = 0; i < n; i++) pcm[i] = b.readInt16LE(at + 8 + i * 2);
    for (let i = 0; i < n; i += 512) { const f = new Int16Array(512); f.set(pcm.subarray(i, Math.min(n, i + 512))); s.queue.push(f); }
    return { frames: Math.ceil(n / 512), seconds: n / 16000 };
  }

  testCommands() {
    const chat = () => this.chat;
    const s = () => this.session;
    return {
      ping: () => "pong",
      claude_ready: () => require("../ai/claude").isSetUp(),
      // (a fresh profile: Get started's Claude way, which finds the fake Claude, checks it and runs its test by itself)
      setup_claude: async () => { await vscode.commands.executeCommand("kural.getStarted", "claude"); return true; },
      settings: () => this.settings(),
      kural_log: ({ n = 400 } = {}) => require("../log")._lines.slice(-n),
      chat_send: async ({ text }) => {
        const c = chat(), tab = c.active() || c.newTab(true);
        await c.send(tab, [{ t: "text", v: String(text) }], []);
        return { tabId: tab.id };
      },
      chat_last: () => {
        const tab = chat().active();
        const m = tab && [...tab.messages].reverse().find((x) => x.role === "assistant");
        return m ? { text: (m.blocks || []).filter((b) => b.k === "text").map((b) => b.text || "").join("") || m.text || "", running: tab.status === "running" || tab.status === "waiting" } : null;
      },
      chat_messages: () => {
        const tab = chat().active();
        return tab ? tab.messages.map((m) => ({ role: m.role, text: (m.blocks || []).filter((b) => b.k === "text").map((b) => b.text).join("") || m.text || "",
          perms: (m.blocks || []).filter((b) => b.k === "perm").map((b) => b.state) })) : [];
      },
      chat_open: async () => !!(await this.pageReady()),
      test_inject_next: ({ inject = true } = {}) => { this.testInject = !!inject; return true; },
      voice_on: async ({ inject = true } = {}) => {
        await this.pageReady();
        const c = chat(), tab = c.active() || c.newTab(true);
        await this.start(tab, c.cur(), { inject });
        return { tabId: tab.id, on: !!this.session };
      },
      // (the real way: the page's button, the page's microphone)
      voice_on_page: async () => { const p = await this.pageReady(); if (p) chat().postTo(p, { type: "voiceModeToggle" }); return !!p; },
      voice_off: () => { const was = !!this.session; this.end(); return was; },
      inject: ({ wav }) => this.queueWav(path.isAbsolute(wav) ? wav : path.join(__dirname, "../../..", wav)),
      state: () => (s() ? { ...s().conductor.diagnostics(), frames: s().frames, approval: s().conductor.ctx.approval, queueLeft: (s().queue || []).length, speechStarts: s().speechStarts || [] } : { state: "IDLE", helper: false }),
      history: () => (s() ? s().history.messages() : []),
      latency: () => (s() ? s().conductor.latency : []),
      kill_helper: () => { const h = s() && s().helper; if (!h || !h.proc) return false; const pid = h.proc.pid; process.kill(pid, "SIGKILL"); return pid; },
      helper_pid: () => (s() && s().helper.proc ? s().helper.proc.pid : null),
      diagnostics: () => this.showDiagnostics(),
    };
  }

  dispose() { this.end(); if (this.installing) this.installing.abort(); if (this.control) this.control.close(); }
}

module.exports = { VoiceMode };
