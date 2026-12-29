// What Kural says aloud, piece by piece. A "say" is one thing it says: its pieces are sentences, made one after the other and at most
// a few seconds ahead of what he hears, so that another voice or speed counts from the next sentence. One say at a time: the next one
// waits until this one has been heard. Nothing sounds while he talks: in a conversation his first sound stops it at once (pause), and when it was
// only a cough it goes on where it was (go).
//   speech: {make({turnId, chunkId, text, voice, speed, first, pause}), cancel(turnId)}   the helper; the sound comes back through got()
//   first: he waits for it, or will in a moment (the piece before was short): a little less fine, much sooner
//   look(): {name, speed}   what he chose, asked for every piece
const AHEAD = 3.5, DRY = 10, AGAIN = 0.25, DRYING = 0.8, RATE = 16000, SILENCE = 320;      // the last message of a say that ended early holds 20 ms of silence: a player can't make sound of nothing
const plainText = (t) => String(t).replace(/```[\s\S]*?```/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`~]+|^#+ |(?<!\w)_+|_+(?!\w)/g, "").replace(/\s+/g, " ").trim();

module.exports = ({ emit, speech, look, now = () => performance.now() / 1000, log = () => {} }) => {
  let latest = "", cur = null, next = null, open = false, still = false, seq = 0, timer = null, old = null; const run = Date.now().toString(36);
  /** pieces: [{text, spoken, pause}]. done: nothing more comes. */
  const fresh = (o) => ({ id: `s-${run}-${++seq}`, turn: seq, pieces: [], at: 0, out: 0, making: null, done: false, last: false, end: 0, starts: [], played: -1, ...o });
  const send = (s, pcm, rate, last, t) => { latest = s.id; const len = pcm.length / rate, n = s.out++; s.end = Math.max((s.paused || now()) + 0.05, s.end) + len; s.starts[n] = s.end - len; if (last) s.last = true; emit("voice.speak", { say: s.id, n, pcm, rate, ...(last ? { last: true } : {}), ...(s.chat ? { chat: s.chat } : {}), ...(t ? { t } : {}) }); };
  /** He has heard all of it (the page says so; without its word the clock does, which stands still while he talks over it). */
  const heard = (s) => s.last && (s.played >= s.out - 1 || (s.paused || now()) > s.end + 0.6);

  function pump() {
    clearTimeout(timer); timer = null; const s = cur; if (!s) { if (next && !open) { cur = next; next = null; return pump(); } return; } if (s.making || s.paused || still) return;
    if (s.last) { if (!heard(s)) return void (timer = setTimeout(pump, 100)); old = s; cur = null; return pump(); }
    if (open) return; const p = s.pieces[s.at];
    if (!p) {
      // Claude works before the next sentence: the same say goes on. Only after ten silent seconds it ends, because the page lets go of it after twelve; what comes then begins a new one
      const over = s.out && now() > s.end + DRY; if (s.out && !s.done && !over) timer = setTimeout(pump, (s.end + DRY - now()) * 1000 + 10);
      if (s.done || over) { if (s.out) send(s, new Int16Array(SILENCE), RATE, true); else { cur = null; pump(); } } return; }
    const left = s.end - now(); if (s.out && left > AHEAD) return void (timer = setTimeout(pump, (left - AHEAD) * 1000 + 10));
    const { name, speed } = look(); s.making = p; speech.make({ turnId: s.turn, chunkId: s.at, text: p.spoken, voice: s.voice || name, speed: s.speed || speed, first: (!s.out || left < DRYING) && !s.voice, pause: p.pause });
  }
  /** The sound of a piece is there. null: it could not be made, the next one goes on. */
  function got({ turnId, chunkId, pcm, sampleRate }) { const s = cur; if (!s?.making || s.turn !== turnId || s.at !== chunkId) return; if (still && !s.out) return void (s.ready = { turnId, chunkId, pcm, sampleRate }); const p = s.making; s.making = null; s.at++; if (pcm?.length) send(s, pcm, sampleRate, s.done && s.at >= s.pieces.length, plainText(p.text)); pump(); }
  /** Quiet, now. What was being said can be asked for again. */
  function cut() { const s = cur; clearTimeout(timer); timer = null; if (!s) return; speech.cancel(s.turn); if (s.out && !heard(s)) emit("voice.quiet", { say: s.id }); s.stoppedAt = Math.max(0, s.starts.findLastIndex((t) => t <= (s.paused || now()))); s.closed = true; s.closedAt = now(); old = s; cur = null; }

  /** What of a say he has heard so far (t; not the words said only to bridge a wait), if that was all of it, and for how many ms it sounds. */
  const heardOf = (s) => { const t = s.paused || Math.min(now(), s.closedAt || Infinity), l = s.pieces.filter((_, i) => s.starts[i] !== undefined && s.starts[i] <= t); return { t: l.filter((p) => !p.aside).map((p) => plainText(p.text)).join(" "), any: !!l.length, all: s.done && l.length === s.pieces.length && !(s.closedAt && s.closedAt < s.end - 0.5), ms: s.starts[0] === undefined ? 0 : Math.max(0, (t - s.starts[0]) * 1000) }; };
  const api = {
    /** The say that sounded last. */
    get last() { return latest; },
    get busy() { return !!cur || !!next; },
    /** Something new. now: it doesn't wait for the end of the other. Returns {add(pieces), done()}. */
    say({ chat = "", voice = "", speed = 0, at = "", pieces = [], done = false } = {}) {
      const s = fresh({ chat, voice, speed, pieces: [...pieces], done }); if (at === "now") cut();
      // what is not made yet of the one before is old by now: he hears its sentence to the end, then this one
      if (cur && !cur.last) { cur.pieces.length = Math.min(cur.pieces.length, cur.at + (cur.making ? 1 : 0)); cur.done = cur.closed = true; } if (cur) next = s; else cur = s; pump();
      let on = s, over = false;
      return { get id() { return on.id; }, get heard() { return heardOf(on); }, /** He stopped it. */ get closed() { return !!on.closed; }, /** What has no sound yet is old: it isn't said any more. */ skip() { if (!on.closed) on.pieces.length = Math.min(on.pieces.length, on.at + (on.making ? 1 : 0)); }, add(l) { if (over || on.closed) return; if (on.last) { on = fresh({ chat }); if (cur) next = on; else cur = on; } on.pieces.push(...l); if (on === cur) pump(); }, done() { over = true; if (on.closed) return; on.done = true; if (on === cur) pump(); } };
    },
    line: (t, o = {}) => api.say({ at: "now", ...o, pieces: [{ text: t, spoken: o.spoken || t, pause: 0 }], done: true }),
    hush() { next = null; cut(); }, got, pump,
    /** His microphone opens (on) or closes. What Kural was saying is over; what came meanwhile is said afterwards. */
    mic(on) { open = on; still = false; if (on) cut(); else pump(); },
    /** He makes a sound while Kural speaks. The page is silent already; here the clock stands still until it is clear what it was. What
     *  hasn't begun to sound doesn't begin now either: he went on talking after a pause, and Kural had just thought of its answer. */
    pause() { still = true; const s = cur; if (!s || s.paused) return; s.paused = now(); clearTimeout(timer); timer = null; },
    go() { const s = cur; still = false; if (s?.ready) { const a = s.ready; s.ready = null; return got(a); } if (!s?.paused) return pump(); const d = now() - s.paused + AGAIN; s.starts = s.starts.map((t) => (t > s.paused ? t + d : t)); if (s.end > s.paused) s.end += d; s.paused = 0; pump(); },
    /** Does Kural speak now, or did it until a moment ago; and what of it he has just heard. */
    get sounds() { const s = cur || old; return !!s?.out && (!!cur?.paused || now() < Math.min(s.end, s.closedAt || Infinity) + 0.4); },
    get words() { const s = cur || old; if (!s) return ""; const t = s.paused || now(); return s.pieces.filter((_, i) => s.starts[i] !== undefined && s.starts[i] <= t + 0.3).slice(-3).map((p) => p.spoken).join(" "); },
    /** "again": the last thing from its start, or from the sentence he interrupted. */
    again(from = "start") { const s = old; if (!s?.pieces.length) return false; const k = from === "start" ? 0 : Math.min(s.stoppedAt ?? s.pieces.length, s.pieces.length); if (k >= s.pieces.length) return false; next = null; cut(); api.say({ chat: s.chat, voice: s.voice, pieces: s.pieces.slice(k), done: true }); return true; },
    played({ say, n }) { const s = cur; if (s?.id !== say) return; s.played = Math.max(s.played, n); if (heard(s)) pump(); else if (s.starts[n + 1] !== undefined) { const late = now() - s.starts[n + 1]; if (Math.abs(late) < 5) { for (let i = n + 1; i < s.starts.length; i++) s.starts[i] += late; s.end += late; } } },
    /** The helper ended by itself: the sentence it was making is made once more by the next one, then left out. */
    back() { const s = cur; if (s?.making) { if (s.making.tried) s.at++; s.making.tried = true; s.making = s.ready = null; } pump(); },
    stop() { next = null; clearTimeout(timer); cur = null; },
  };
  return api;
};
module.exports.plainText = plainText;
