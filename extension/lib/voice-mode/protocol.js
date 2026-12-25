// Voice mode's messages (no vscode inside): the one place that says what travels between the chat page, Kural (the
// extension host, where the conductor lives) and the voice helper (a Python process Kural starts). Two hops:
//   page ⇄ host:   webview postMessage, wrapped as {type: "voiceMode", m: <message>}
//   host ⇄ helper: length-prefixed frames on stdio (framing.js), a JSON header + optional binary (PCM16 audio)
// Every message has `type`, `v` (PROTOCOL_VERSION) and `ts` (ms, the sender's clock); `turnId` where it belongs to an
// assistant turn, `utt` where it belongs to one stretch of the user's speech (the helper numbers those). Audio is PCM16
// little-endian, mono: 16 kHz from the microphone, the voice's own rate (`sampleRate`) for speech.
// validate(dir, msg) checks a message against its spec; receivers log and drop what doesn't pass, never throw.
const PROTOCOL_VERSION = 1;

// Field kinds: "s" string, "n" finite number, "i" integer >= 0, "b" boolean, "o" plain object, "a" array, "pcm" Int16Array,
// "e:<a|b|c>" one of the words, and a trailing "?" for an optional field.
const SPECS = {
  // ── page → host ──────────────────────────────────────────────────────────────────────────────
  page: {
    control: { action: "e:enable|disable|ptt_down|ptt_up|device_changed|consent|decline|mute|unmute|stop_job|approve|deny", detail: "o?" },
    mic_ready: { sampleRate: "n", device: "s?", processing: "o?" },   // (processing: the browser's echo cancellation etc., as applied)              // the microphone is open (sampleRate: what it delivers before resampling)
    mic_error: { code: "s", message: "s" },                    // NotAllowedError, NotFoundError, …
    audio_frame: { seq: "i", pcm: "pcm" },                     // 512 samples at 16 kHz (32 ms): one Silero window
    playback_started: { turnId: "i", chunkId: "i", outputLatencyMs: "n" },  // this chunk became audible
    playback_mark: { turnId: "i", chunkId: "i", playedMs: "n" },            // ~every 100 ms while playing
    playback_stopped: { turnId: "i", heardUpToChunk: "i", heardUpToMs: "n", reason: "e:interrupt|stop|disable" },  // answer to stop_playback
    playback_finished: { turnId: "i" },                        // every chunk of the turn played (and end_of_turn was received)
    ducked: { turnId: "i", level: "n", rampMs: "n" },          // the duck took effect (for the latency record)
    tap: { events: "a" },                                      // test only (KURAL_VOICE_E2E): what the player did
  },
  // ── host → page ──────────────────────────────────────────────────────────────────────────────
  host: {
    state: { state: "e:IDLE|LISTENING|THINKING|SPEAKING|INTERRUPTED", working: "b", turnId: "i", mic: "b", approval: "b?" },
    open_mic: { mode: "e:conversation|pushToTalk", device: "s?", tap: "b?" },   // (tap: test only, the player reports what it did)
    close_mic: {},
    transcript_partial: { utt: "i", text: "s" },
    transcript_final: { utt: "i", text: "s" },
    assistant_text: { turnId: "i", chunkId: "i", text: "s" },  // a caption: the words of one spoken chunk
    audio_chunk: { turnId: "i", chunkId: "i", pcm: "pcm", sampleRate: "n", text: "s", wordTimings: "a?" },
    end_of_turn: { turnId: "i", lastChunkId: "i" },            // no more chunks for this turn (lastChunkId -1: none were made)
    duck: { turnId: "i", level: "n", rampMs: "n" },            // lower the voice (barge-in reflex), keep playing
    unduck: { turnId: "i", rampMs: "n" },
    stop_playback: { turnId: "i", fadeMs: "n", reason: "e:interrupt|stop|disable" },
    job_status: { jobId: "i", phase: "e:started|progress|approval|done|failed|stopped", text: "s" },
    setup: { phase: "e:consent|downloading|installing|starting|ready|failed", pct: "n?", sizeMB: "n?", message: "s?" },
    error: { code: "s", message: "s" },
  },
  // ── host → helper ────────────────────────────────────────────────────────────────────────────
  toHelper: {
    hello: { config: "o" },                                    // first message: {stt: {model, language, threads}, turn: {...}, tts: {...}}
    config: { config: "o" },                                   // a setting changed
    audio: { seq: "i" },                                       // + binary: PCM16 16 kHz mono (normally 512 samples)
    mode: { speaking: "b" },                                   // Kural is talking: report speech fast, don't end turns on backchannels
    reset: {},                                                 // forget the current utterance (voice turned off, push-to-talk cancelled)
    end_utterance: {},                                         // push-to-talk released: finish the utterance now
    speak: { turnId: "i", chunkId: "i", text: "s", speed: "n?", first: "b?" },
    cancel: { turnId: "i" },                                   // drop every speak of this turn not yet answered
    ping: { id: "i" },
    shutdown: {},
  },
  // ── helper → host ────────────────────────────────────────────────────────────────────────────
  fromHelper: {
    ready: { models: "o", threads: "i?" },                     // models loaded; {stt, vad, turn, tts: names}
    vad: { utt: "i", speaking: "b", atMs: "n", prob: "n?" },   // speech started/stopped; atMs: audio time (from the first frame)
    transcript_partial: { utt: "i", text: "s", ms: "n?" },
    turn_end: { utt: "i", text: "s", prob: "n?", silenceMs: "n", sttMs: "n?", reason: "e:smart|silence|ptt|max" },
    utterance_dropped: { utt: "i", why: "s" },                 // speech that wasn't a turn (noise, no words)
    audio: { turnId: "i", chunkId: "i", sampleRate: "n", text: "s", ms: "n", wordTimings: "a?" },  // + binary PCM16
    speak_error: { turnId: "i", chunkId: "i", message: "s" },
    pong: { id: "i" },
    log: { level: "e:debug|info|warn|error", msg: "s" },
    error: { code: "s", message: "s", fatal: "b?" },
  },
};

const DIRS = Object.keys(SPECS);
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x) && !ArrayBuffer.isView(x);

function checkField(kind, v) {
  if (kind === "s") return typeof v === "string";
  if (kind === "n") return typeof v === "number" && Number.isFinite(v);
  if (kind === "i") return Number.isInteger(v) && v >= 0;
  if (kind === "b") return typeof v === "boolean";
  if (kind === "o") return isObj(v);
  if (kind === "a") return Array.isArray(v);
  if (kind === "pcm") return v instanceof Int16Array;
  if (kind.startsWith("e:")) return kind.slice(2).split("|").includes(v);
  return false;
}

// → "" when the message is fine, else why not. (lastChunkId may be -1: "none were made".)
function validate(dir, msg) {
  const specs = SPECS[dir];
  if (!specs) return `unknown direction ${dir}`;
  if (!isObj(msg)) return "not an object";
  const spec = specs[msg.type];
  if (!spec) return `unknown type ${JSON.stringify(msg.type)}`;
  if (msg.v !== PROTOCOL_VERSION) return `protocol version ${msg.v}, expected ${PROTOCOL_VERSION}`;
  if (typeof msg.ts !== "number" || !Number.isFinite(msg.ts)) return "no ts";
  for (const [name, raw] of Object.entries(spec)) {
    const optional = raw.endsWith("?"), kind = optional ? raw.slice(0, -1) : raw;
    const v = msg[name];
    if (v === undefined) { if (optional) continue; return `${msg.type}: ${name} missing`; }
    if (msg.type === "end_of_turn" && name === "lastChunkId" && v === -1) continue;
    if (!checkField(kind, v)) return `${msg.type}: ${name} should be ${kind}`;
  }
  return "";
}

// A message for `dir`, stamped with the version and time (now: injectable in tests).
function make(dir, type, fields = {}, now = Date.now) {
  const msg = { type, v: PROTOCOL_VERSION, ts: now(), ...fields };
  const why = validate(dir, msg);
  if (why) throw new Error(`voice mode: bad ${dir} message: ${why}`);
  return msg;
}

// Typed arrays may arrive from postMessage as an ArrayBuffer, another view or (older paths) a plain array of numbers.
function toInt16(x) {
  if (x instanceof Int16Array) return x;
  if (x instanceof ArrayBuffer) return new Int16Array(x.slice(0, x.byteLength - (x.byteLength % 2)));
  if (ArrayBuffer.isView(x)) return new Int16Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength - (x.byteLength % 2)));
  if (Array.isArray(x)) return Int16Array.from(x);
  if (isObj(x)) { const vals = Object.values(x); if (vals.every((n) => typeof n === "number")) return Int16Array.from(vals); }
  return null;
}

// What the page posted, made into a message (pcm turned back into an Int16Array) → {msg} or {why}.
function fromPage(raw) {
  if (!isObj(raw)) return { why: "not an object" };
  const msg = { ...raw };
  if ("pcm" in msg) { const p = toInt16(msg.pcm); if (!p) return { why: "pcm is not audio" }; msg.pcm = p; }
  const why = validate("page", msg);
  return why ? { why } : { msg };
}

module.exports = { PROTOCOL_VERSION, SPECS, DIRS, validate, make, fromPage, toInt16 };
