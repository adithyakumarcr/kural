// The messages between the host and the voice helper (helper/kural_voice, a Python process): frames on stdio (framing.js), a JSON
// header and sound as PCM16. Nothing listens on a port, and no sound touches the disk. protocol.py is the helper's half.
const VERSION = 2;
// "s" text, "n" number, "i" whole number from 0, "b" yes/no, "o" object, "l" list; "?" may be missing
const SPECS = {
  toHelper: {
    hello: { config: "o" }, config: { config: "o" },             // {stt: {modelDir}, turn: {smartTurnPath}, tts: {dir, voice}}
    begin: { hold: "b", hotwords: "s?", two: "b?" },                        // the microphone opens. hold: only `end` ends what he says, not silence
    // two: a conversation, the microphone stays open while Kural speaks: every sample of it is followed by the one the loudspeaker plays
    hint: { hotwords: "s" },                                      // other words to expect, while it is open
    audio: { seq: "i" },                                          // + PCM16, 16 kHz, mono
    end: { mark: "s" },                                           // it closes: the last turn_end, then `listened` with this mark
    reset: {},                                                    // forget what was said
    speak: { turnId: "i", chunkId: "i", text: "s", voice: "s?", speed: "n?", first: "b?", pause: "n?" },      // pause: seconds of silence behind it
    openers: { texts: "l", voice: "s?", speed: "n?" },             // what an answer often begins with: made ahead while nobody talks
    cancel: { turnId: "i" }, ping: { id: "i" }, shutdown: {},
  },
  fromHelper: {
    ready: { models: "o", threads: "i?" },
    vad: { utt: "i", speaking: "b", atMs: "n", prob: "n?" },
    stir: { on: "b" },                                            // a conversation: perhaps he begins to speak (vad says it is certain), or not
    transcript_partial: { utt: "i", text: "s", sure: "n?", ms: "n?", early: "b?" },      // early: it sounds like the whole sentence, before the silence says so
    turn_end: { utt: "i", text: "s", prob: "n?", silenceMs: "n", sttMs: "n?", reason: "s", sure: "n?" },      // reason: smart | silence | ptt | max. sure: Whisper's mean log probability, 0 is certain
    utterance_dropped: { utt: "i", why: "s" },
    listened: { mark: "s" },
    audio: { turnId: "i", chunkId: "i", sampleRate: "n", ms: "n" },                                            // + PCM16
    speak_error: { turnId: "i", chunkId: "i", message: "s" },
    pong: { id: "i" }, log: { level: "s", msg: "s" }, error: { code: "s", message: "s", fatal: "b?" },
  },
};
const is = (t, v) => t === "s" ? typeof v === "string" : t === "n" ? Number.isFinite(v) : t === "i" ? Number.isInteger(v) && v >= 0 : t === "b" ? typeof v === "boolean" : t === "l" ? Array.isArray(v) : !!v && typeof v === "object" && !Array.isArray(v);
/** "" when the message is right, else what is wrong. */
function validate(dir, m) {
  const spec = m && Object.hasOwn(SPECS[dir], m.type) ? SPECS[dir][m.type] : null; if (!spec) return `unknown message ${m?.type}`; if (m.v !== VERSION) return `version ${m.v} instead of ${VERSION}`;
  for (const [k, t] of Object.entries(spec)) { const maybe = t.endsWith("?"); if (m[k] === undefined || m[k] === null) { if (!maybe) return `${m.type}: ${k} is missing`; } else if (!is(maybe ? t.slice(0, -1) : t, m[k])) return `${m.type}: ${k} is wrong`; } return "";
}
function make(dir, type, fields = {}) { const m = { type, v: VERSION, ts: Date.now(), ...fields }, bad = validate(dir, m); if (bad) throw new Error(bad); return m; }
/** Sound from the page: over a real port an Int16Array, over JSON (the page in a browser) an object or a list. null: no sound. */
function toInt16(x) {
  if (x instanceof Int16Array) return x; if (x instanceof ArrayBuffer) return new Int16Array(x.slice(0, x.byteLength & ~1)); if (ArrayBuffer.isView(x)) return new Int16Array(x.buffer.slice(x.byteOffset, x.byteOffset + (x.byteLength & ~1)));
  const l = Array.isArray(x) ? x : x && typeof x === "object" ? Object.values(x) : null; return l && l.every((n) => typeof n === "number") ? Int16Array.from(l) : null;
}
module.exports = { VERSION, SPECS, validate, make, toInt16 };
