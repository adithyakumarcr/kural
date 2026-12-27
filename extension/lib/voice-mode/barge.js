// Barge-in (no vscode, no timers, no I/O): what the voice detector and the transcript say while Kural talks → actions.
// The conductor calls these and does what comes back:
//   {type: "duck", turnId, level, rampMs}  lower Kural's voice at once and keep playing (the "quiet within 200 ms" reflex)
//   {type: "unduck", turnId, rampMs}       it was a cough, a click or a backchannel: the voice comes back
//   {type: "interrupt", turnId}            you're really talking over Kural: the machine's `interrupt` event
// Duck on the first speech event (nothing waits in here), interrupt only on real words after minSpeechMs of speech, or
// after longSpeechMs of speech with no transcript yet (the transcript is late, but someone is clearly talking). A cough,
// "mm-hmm" or "yeah" never interrupts. After an interrupt nothing more happens for that turn. `now` is the caller's clock
// (ms) when the event arrived; all durations are measured on it, never on the audio clock (atMs), so vad, partial and
// tick agree with each other.
// For the conductor: call speaking(turnId) when a turn's first chunk becomes audible (SPEAKING) and speaking(null) when it
// stops (finished, interrupted, voice off); pass the helper's vad and transcript_partial events, and also a turn_end's
// text to partial() (while Kural talks the machine drops that turn as a backchannel, but it is the final transcript).

// Words that only say "go on" (backchannels), fillers, and what Whisper writes for noise. While Kural speaks, "yes" is a
// backchannel too: Kural asks its own yes/no questions (approvals) while LISTENING, not while it talks. "no", "wait",
// "stop", "but", "actually" are real words. "you" alone is Whisper's usual guess for a cough or a breath.
const BACKCHANNEL_WORDS = new Set([
  "mhm", "mm", "hmm", "hm", "uh", "um", "er", "erm", "ah", "oh", "ooh", "aha", "huh",
  "yeah", "yea", "yep", "yup", "yes", "ya", "okay", "ok", "kay", "alright", "right", "sure", "cool", "nice", "great",
  "wow", "gotcha", "true", "exactly", "indeed", "totally", "interesting", "thanks", "you",
]);
const BACKCHANNEL_PHRASES = new Set(["mm hmm", "uh huh", "got it", "i see", "all right", "thank you", "makes sense",
  "fair enough", "sounds good", "of course"]);
// Drawn-out spellings: "mmm", "hmmm", "ummm", "uhhh", "ahh", "ohh", "mmhmm".
const STRETCHED = [/^m+$/, /^m+h+m+$/, /^h+m+$/, /^u+h+$/, /^u+m+$/, /^a+h+$/, /^o+h+$/, /^e+r+m*$/];

// The words of a transcript, lowercase, without punctuation or Whisper's notes ("[cough]", "(laughs)", "*sigh*").
function words(text) {
  return String(text || "").toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, " ").replace(/[‘’]/g, "'")
    .replace(/-/g, " ").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);
}

const isBackchannelWord = (w) => BACKCHANNEL_WORDS.has(w) || STRETCHED.some((re) => re.test(w));

// The words that aren't backchannels or fillers (two-word phrases first: "got it", "i see").
function realWords(text) {
  const ws = words(text), out = [];
  for (let i = 0; i < ws.length; i++) {
    if (i + 1 < ws.length && BACKCHANNEL_PHRASES.has(`${ws[i]} ${ws[i + 1]}`)) { i++; continue; }
    if (!isBackchannelWord(ws[i])) out.push(ws[i]);
  }
  return out;
}

// lateMs: how long after a stretch of speech ended its transcript may still interrupt (Whisper's partials come every
// ~0.3-0.4 s, so "stop it" can be transcribed after the grace time already brought the voice back).
const DEFAULTS = { minSpeechMs: 300, duckLevel: 0.2, duckRampMs: 60, unduckRampMs: 200, graceMs: 250, longSpeechMs: 1200, lateMs: 1500 };

class BargePolicy {
  constructor(opts = {}) {
    this.opts = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) if (Number.isFinite(opts[k])) this.opts[k] = opts[k];
    this.reset();
  }

  // Everything forgotten, the voice detector's state too.
  reset() {
    this.turn = null;
    this.voice = { on: false, since: null };   // what the voice detector says right now (kept across turns)
    this.fresh();
    return [];
  }

  // A new turn (or none): what was decided for the last one is dropped.
  fresh() {
    this.done = false;        // interrupted: nothing more for this turn
    this.ducked = false;
    this.start = null;        // when this stretch of speech started (now), null: nobody is talking over Kural
    this.end = null;          // when it stopped (now), null while it goes on
    this.text = "";           // the latest partial transcript of it
    this.settled = false;     // it was let go (unduck): only a late transcript of it may still interrupt
  }

  // Kural started talking for turnId (or stopped: null). If you're already talking, the new turn ducks at once.
  speaking(turnId) {
    this.turn = Number.isInteger(turnId) ? turnId : null;
    this.fresh();
    if (this.turn === null || !this.voice.on) return [];
    this.start = this.voice.since;
    return this.duck();
  }

  // The voice detector: {speaking, atMs} (atMs: the helper's audio clock, only kept for the record), arriving at `now`.
  vad(ev, now) {
    const on = !!(ev && ev.speaking);
    if (on && !this.voice.on) this.voice = { on: true, since: now };
    else if (!on && this.voice.on) this.voice = { on: false, since: null };
    if (!this.live()) return [];
    if (on) {
      // A short gap (within graceMs, before the voice came back) is the same stretch of speech: "wait … stop".
      if (this.start === null || this.settled) { this.start = now; this.text = ""; this.settled = false; }
      this.end = null;
      return this.ducked ? [] : this.duck();
    }
    if (this.start !== null && this.end === null) {
      this.end = now;
      // A transcript that already says it was only "mm-hmm": the voice comes back now, not after the grace time.
      if (this.text.trim() && !realWords(this.text).length) return this.unduck();
    }
    return [];
  }

  // A partial transcript of what you're saying now (the whole utterance so far).
  partial(text, now) {
    if (!this.live() || this.start === null) return [];
    if (this.settled && now - this.end > this.opts.lateMs) return [];
    if (String(text || "").trim()) this.text = String(text);
    const out = this.decide(now);
    if (out.length) return out;
    // Speech already over and only backchannel words in it: no reason to keep the voice low.
    if (this.end !== null && this.ducked && this.text && !realWords(this.text).length) return this.unduck();
    return [];
  }

  // About every 50 ms.
  tick(now) {
    if (!this.live() || this.start === null) return [];
    const out = this.decide(now);
    if (out.length) return out;
    if (this.end !== null && this.ducked && now - this.end >= this.opts.graceMs) return this.unduck();
    return [];
  }

  // ---- inside ----
  live() { return this.turn !== null && !this.done; }

  // How long this stretch of speech lasted (so far, or until it stopped).
  speechMs(now) { return (this.end !== null ? this.end : now) - this.start; }

  decide(now) {
    const ms = this.speechMs(now);
    if (ms >= this.opts.minSpeechMs && realWords(this.text).length) return this.interrupt();
    if (ms >= this.opts.longSpeechMs && !words(this.text).length) return this.interrupt();
    return [];
  }

  duck() {
    this.ducked = true;
    return [{ type: "duck", turnId: this.turn, level: this.opts.duckLevel, rampMs: this.opts.duckRampMs }];
  }

  unduck() {
    this.ducked = false;
    this.settled = true;
    return [{ type: "unduck", turnId: this.turn, rampMs: this.opts.unduckRampMs }];
  }

  interrupt() {
    this.done = true;
    return [{ type: "interrupt", turnId: this.turn }];
  }
}

module.exports = { BargePolicy, DEFAULTS, realWords, words, BACKCHANNEL_WORDS, BACKCHANNEL_PHRASES };
