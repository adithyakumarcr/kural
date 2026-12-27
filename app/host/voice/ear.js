// One sentence he says, from the open microphone to its final words. The page sends the sound, the helper turns it into words; they come
// back while he talks. A held key ends only when he lets go. In a conversation (free) the microphone stays open: his silence ends a sentence, the
// next one follows, and he may speak over Kural. No sound and no word of it is kept or logged.
const { parse } = require("./commands"), { toInt16 } = require("./protocol"), LONG = 90 * 10, NAMES = 150, UNSURE = -0.8, GUESSED = -0.95, SURE = -0.75;       // sound that waits for the helper: at most 90 s; what the names of the open file may take: ms. GUESSED: below it is what Whisper makes of a cough over Kural's voice. SURE: before that ends what Kural says (until then it only waits)

/** Whisper sometimes answers with signs nobody says: solid blocks, notes, broken letters. Letters, digits and the punctuation of normal text stay. */
// Whisper writes a sentence in capitals now and then
const calm = (t) => (/ /.test(t) && /[A-Z]{2}/.test(t) && !/[a-z]/.test(t) ? t[0] + t.slice(1).toLowerCase() : t);
const clean = (t) => calm(String(t || "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\p{P}\p{Sc}\s+<=>|~^`°×÷©®™]/gu, " ").replace(/\s+/g, " ").trim());

/** Said while Kural speaks only to show that he listens: it goes on. */
const NOD = /^(?:(?:mm+|m+h+m+|mm+ ?h+m+|hm+|uh ?huh|aha|ah|oh|okay|ok|yeah|yep|right|i see|got it|good|nice|great|cool|exactly)[\s,.!-]*)+$/i, bare = (t) => t.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
/** Kural's own words out of the loudspeaker: most of what was heard, in their order. */
function echoes(heard, said) {
  const a = bare(heard), b = bare(said); if (!a.length || !b.length) return false; if (a.length < 3) return ` ${b.join(" ")} `.includes(` ${a.join(" ")} `) && !a.some((w) => /^(stop|wait|no|yes|yeah|kural|quiet)$/.test(w)); let row = new Array(b.length + 1).fill(0);
  for (const w of a) { const next = [0]; for (let j = 1; j <= b.length; j++) next[j] = w === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]); row = next; } return row[b.length] >= a.length * 0.8;
}

/** speech: the mouth, {pause(), go(), sounds, words}. asks(): a yes is waited for, so a yes is no nod. wake() -> the helper, ready. names(session) -> words to expect, steer(session) those that are there at once. open(on): his microphone. finish(session, text) -> {what, say?, list?}: what the words mean. */
module.exports = ({ wake, names, steer = () => "", open, finish, emit, how, speech = null, asks = () => false, log = () => {} }) => {
  let cur = null;
  const words = (s, a) => { if (!s.gone) emit("voice.words", { id: s.id, ...a }); }, all = (s, t = "") => [...s.parts, t].filter(Boolean).join(" ");
  const close = (s) => { s.gone = true; if (cur === s) { cur = null; open(false); speech?.go(); } };
  const hears = (s, on) => { if (!s.gone && s.shown !== on) { s.shown = on; emit("voice.hears", { id: s.id, on }); } };
  const hints = async (s) => { const hot = await Promise.resolve(names(s)).catch(() => ""); if (cur === s && hot && s.h) s.h.send("hint", { hotwords: hot }); };
  const result = async (s, t, sure) => { try { return await finish(s, t, sure > UNSURE); } catch (e) { log(`voice: ${e.stack}`); return { what: "bad", say: e.why ? e.message : "That didn’t work." }; } };
  /** In a conversation: a sound that was no sentence. Kural goes on where it was. */
  function nothing(s) { const was = s.live; s.live = false; s.parts = []; s.sure = 0; if (was) { words(s, { t: "", done: true, what: "none" }); if (!s.doing) open(false); } hears(s, "no"); speech?.go(); }
  // (a yes that Kural itself just said is none)
  const own = (s, t) => s.during && (echoes(t, s.during) || (asks() && bare(t).length < 3 && bare(t).every((w) => bare(s.during).includes(w))));
  // one or two words over Kural's voice that ask for nothing Kural knows: what a loud loudspeaker leaves of its own words. It must never answer itself
  const scrap = (s, t, sure) => s.during && !asks() && bare(t).length < 3 && !/^\W*(stop|wait|no|kural|quiet|hey)\b/i.test(t) && !parse(t) && (bare(t).length < 2 || sure < SURE);
  /** A sentence of a conversation is complete. What it means may take a second; he can go on talking meanwhile. */
  function sentence(s, t, sure) {
    if (!t || own(s, t) || (s.during && (sure < GUESSED || (NOD.test(t) && !asks()))) || scrap(s, t, sure)) return nothing(s); s.live = false; s.parts = []; s.sure = 0; s.doing++; open(true); hears(s, "no"); words(s, { t });
    s.turn = s.turn.then(async () => { if (s.gone) return; const r = await result(s, t, sure); s.doing--; if (s.gone) return; words(s, { t, done: true, ...r }); if (!s.doing && !s.live) open(false); hints(s); });
  }
  async function end(s) {
    if (s.over) return; s.over = true; const t = all(s).trim(); let r = { what: "none" };
    if (t) r = await result(s, t, s.sure);
    words(s, { t, done: true, ...r }); close(s);
  }
  async function start({ id, chat = "", project = "", tap, free }) {
    if (cur) drop(cur, true); const s = (cur = { id, chat, project, free: !!free, hold: free ? false : tap === undefined ? how() !== "tap" : !tap, live: false, during: "", shown: "no", doing: 0, turn: Promise.resolve(), parts: [], wait: [], sure: 0, n: 0, h: null, end: false, over: false, gone: false, t0: Date.now() }); open(true); if (s.free) open(false);
    const [h, hot] = await Promise.all([wake(), Promise.race([Promise.resolve(names(s)).catch(() => steer(s)), new Promise((r) => setTimeout(() => r(steer(s)), NAMES))])]); if (cur !== s) return;
    s.h = h; h.send("begin", { hold: s.hold, ...(s.free ? { two: true } : {}), ...(hot ? { hotwords: hot } : {}) }); for (const x of s.wait) h.send("audio", { seq: s.n++ }, x); s.wait = []; if (s.end) h.send("end", { mark: s.id });
  }
  function drop(s, tell) { if (!tell) s.gone = true; else words(s, { t: "", done: true, what: "none", ...(s.free ? { over: true } : {}) }); s.over = true; s.h?.send("reset"); close(s); }

  return {
    get on() { return !!cur; }, get id() { return cur?.id || ""; },
    get free() { return !!cur?.free; },
    /** Where he is now, for a conversation that goes on while he opens other chats. */
    at({ chat, project }) { if (cur?.free) Object.assign(cur, { chat: chat || "", project: project || "" }); },
    // the first sign, then certain speech: Kural gets quieter, then silent. What it was the words will say
    stir({ on }) { const s = cur; if (s?.free && (s.shown === "no" || s.shown === "maybe")) hears(s, on ? "maybe" : "no"); },
    vad({ speaking }) { const s = cur; if (!s?.free || !speaking || s.live) return; s.during = speech?.sounds ? speech.words || " " : ""; hears(s, "yes"); speech?.pause(); },
    dropped() { const s = cur; if (s?.free) nothing(s); },
    start: (a) => start(a).catch((e) => { const s = cur; if (s?.id === a.id) { words(s, { t: "", done: true, what: "bad", say: e.message, ...(s.free ? { over: true } : {}) }); s.over = true; close(s); } }),
    sound({ id, pcm }) { const s = cur; if (s?.id !== id || s.end) return; const x = toInt16(pcm); if (!x?.length) return; if (s.h) s.h.send("audio", { seq: s.n++ }, x); else if (s.wait.length < LONG) s.wait.push(x); },
    end({ id, drop: no }) { const s = cur; if (s?.id !== id) return; if (s.free) { s.h?.send("reset"); s.over = true; return close(s); } if (no) return drop(s); if (s.end) return; s.end = true; s.h?.send("end", { mark: s.id }); },
    stop() { if (cur) drop(cur, true); },
    // from the helper
    partial({ text, sure = 0 }) { const s = cur, t = clean(text); if (!s || s.over || !t) return; if (s.free && !s.live) { if (!/[\p{L}\p{N}]/u.test(t) || (s.during && (sure < SURE || NOD.test(t) || bare(t).length < 2 && !/^\W*(stop|wait|no|kural|quiet|hey)\b/i.test(t))) || own(s, t)) return; s.live = true; open(true); } words(s, { t: all(s, t) }); },
    turn({ text, reason, sure = 0 }) { const s = cur; if (!s || s.over) return; s.parts.push(clean(text).replace(/(?<=\w),$/, "")); s.sure = Math.min(s.sure, sure); if (s.free) return reason === "max" ? words(s, { t: all(s) }) : sentence(s, all(s).trim(), s.sure); if (!s.hold && !s.end && reason !== "max") { s.h.send("reset"); end(s); } else if (!s.end) words(s, { t: all(s) }); },
    listened({ mark }) { const s = cur; if (s?.id === mark) end(s); },
  };
};
module.exports.clean = clean; module.exports.echoes = echoes;
