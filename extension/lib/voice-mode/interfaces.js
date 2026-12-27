// Voice mode's parts and what each one promises (no vscode inside). The conductor (conductor.js) only talks to parts
// through these methods and events, so a real part and its stand-in (test/voice-mode/fakes.js) are interchangeable,
// and test/voice-mode-contract.test.js runs the same checks on both. Every part that works for an assistant turn
// takes its turnId, and cancel(turnId) stops that turn's work (a later turn's isn't touched).
//
// Events are emitted with EventEmitter's emit(name, payload); payloads are plain objects.

const INTERFACES = {
  // The voice helper, as Kural sees it (helper-client.js): one Python process doing voice detection, speech-to-text,
  // turn detection and the voice. Messages: protocol.js toHelper / fromHelper.
  helper: {
    methods: ["start", "stop", "audio", "setSpeaking", "reset", "endUtterance", "speak", "cancel", "configure", "alive"],
    // start(config) → Promise<{models}> · stop() → Promise · audio(seq, Int16Array) · setSpeaking(bool) · reset() ·
    // endUtterance() · speak({turnId, chunkId, text, first?, speed?}) · cancel(turnId) · configure(config) · alive() → bool
    events: ["vad", "partial", "turn_end", "utterance_dropped", "audio", "speak_error", "log", "error", "exit"],
    // vad {utt, speaking, atMs, prob?} · partial {utt, text, ms?} · turn_end {utt, text, prob?, silenceMs, sttMs?, reason} ·
    // utterance_dropped {utt, why} · audio {turnId, chunkId, sampleRate, text, ms, pcm: Int16Array, wordTimings?} ·
    // speak_error {turnId, chunkId, message} · log {level, msg} · error {code, message, fatal?} · exit {code, signal, expected}
  },
  // The fast talker (talker.js): Haiku (or Sonnet) through Kural's own Claude Code login, streaming. It writes what Kural
  // says; tags in its reply ask for work (<delegate>task</delegate>, <stop_job/>) and never reach the voice.
  talker: {
    methods: ["warm", "start", "cancel", "stop"],
    // warm() · start({turnId, kind, text, history, context}) (kind: user | progress | job_done | job_failed | job_stopped) ·
    // cancel(turnId) · stop()
    events: ["text", "delegate", "stop_job", "done", "failed"],
    // text {turnId, text} (spoken words, tags removed, as they stream) · delegate {turnId, task} · stop_job {turnId} ·
    // done {turnId, text, firstTokenMs?} · failed {turnId, message}
  },
  // Text into speakable pieces (chunker.js), pure: push(text) → [{text, spoken}] as soon as a piece is complete, end() →
  // the rest. `spoken` is normalised for the voice (numbers, units, paths, code, links).
  chunker: { methods: ["push", "end", "reset"], events: [] },
  // The Claude Code job (bridge.js): a message in the chat the voice mode was started in, run by that chat's Claude with
  // Kural's own permission rules. Approvals the chat asks about come here first so Kural can ask by voice; the card on
  // screen stays clickable.
  bridge: {
    methods: ["start", "followup", "stop", "answer", "status"],
    // start(task) → jobId · followup(text) · stop() → Promise<{changed: [paths]}> · answer(id, allow) · status() → {running, step, changed}
    events: ["progress", "approval", "approval_resolved", "done", "failed", "stopped"],
    // progress {jobId, text} · approval {jobId, id, question} · approval_resolved {jobId, id} · done {jobId, text, changed} ·
    // failed {jobId, text} · stopped {jobId, text, changed}
  },
  // Barge-in (barge.js), pure: what the voice detector and the transcript say while Kural talks → actions.
  barge: {
    methods: ["speaking", "vad", "partial", "tick", "reset"],
    // speaking(turnId|null) (Kural started/stopped talking) · vad({speaking, atMs}, now) · partial(text, now) · tick(now)
    // → each returns [{type: "duck"|"unduck"|"interrupt", ...}]
    events: [],
  },
  // What Kural remembers of the conversation (history.js): your turns as text, its own only as far as you heard them.
  history: {
    methods: ["addUser", "retractUser", "addChunk", "heardAll", "truncate", "messages", "clear"],
    // addUser(text) · retractUser() · addChunk(turnId, chunkId, text, wordTimings?) · heardAll(turnId) →
    // text · truncate(turnId, heardUpToChunk, heardUpToMs) → {text, exact} · messages() → [{role, text}] · clear()
    events: [],
  },
};

// The methods/events a part is missing (an empty list: it conforms).
function missing(obj, name) {
  const spec = INTERFACES[name];
  if (!spec) throw new Error(`no interface ${name}`);
  const out = spec.methods.filter((m) => typeof (obj && obj[m]) !== "function").map((m) => `method ${m}`);
  if (spec.events.length && typeof (obj && obj.on) !== "function") out.push("on() (an EventEmitter)");
  return out;
}

module.exports = { INTERFACES, missing };
