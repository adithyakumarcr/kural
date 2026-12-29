// A conversation, from the open microphone to the words of every sentence. The page sends the sound, the helper turns it into words; they come
// back while he talks. The microphone stays open: his silence ends a sentence, the next one follows, and he may speak over Kural. No sound and
// no word of it is kept or logged.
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

/** speech: the mouth, {pause(), go(), sounds, words}. asks(): a yes is waited for, so a yes is no nod. wake() -> the helper, ready. names(session) -> words to expect, steer(session) those that are there at once. open(on): his microphone.
 *  finish(session, text) -> {what, say?, list?}: what the words mean. early(session, text): this sounds like the whole sentence, before the silence says so; early(session, ""): it was not. empty(session): what stopped Kural was no sentence. thinks(): Kural is about to answer: a cough or a nod is no new sentence then either. */
module.exports = ({ wake, names, steer = () => "", open, finish, early = () => {}, empty = () => {}, emit, speech = null, asks = () => false, thinks = () => false, log = () => {} }) => {
  let cur = null;
  const words = (s, a) => { if (!s.gone) emit("voice.words", { id: s.id, ...a }); }, all = (s, t = "") => [...s.parts, t].filter(Boolean).join(" ");
  const close = (s) => { s.gone = true; if (cur === s) { cur = null; open(false); speech?.go(); } };
  const hears = (s, on) => { if (!s.gone && s.shown !== on) { s.shown = on; emit("voice.hears", { id: s.id, on }); } };
  const hints = async (s) => { const hot = await Promise.resolve(names(s)).catch(() => ""); if (cur === s && hot && s.h) s.h.send("hint", { hotwords: hot }); };
  const result = async (s, t, sure) => { try { return await finish(s, t, sure > UNSURE, sure); } catch (e) { log(`voice: ${e.stack}`); return { what: "bad", say: e.why ? e.message : "That didn’t work." }; } };
  /** In a conversation: a sound that was no sentence. Kural goes on where it was. */
  function nothing(s) { const was = s.live; s.live = false; ahead(s, ""); s.parts = []; s.sure = 0; if (was) { words(s, { t: "", done: true, what: "none" }); if (!s.doing) open(false); } hears(s, "no"); speech?.go(); if (was) empty(s); }
  const ahead = (s, t) => { if (t || s.early) { s.early = t; early(s, t); } };
  // (a yes that Kural itself just said is none)
  const own = (s, t) => s.during && (echoes(t, s.during) || (asks() && bare(t).length < 3 && bare(t).every((w) => bare(s.during).includes(w))));
  // one or two words over Kural's voice that ask for nothing Kural knows: what a loud loudspeaker leaves of its own words. It must never answer itself
  const scrap = (s, t, sure) => s.during && !asks() && bare(t).length < 3 && !/^\W*(stop|wait|no|kural|quiet|hey)\b/i.test(t) && !parse(t) && (bare(t).length < 2 || sure < SURE);
  /** A sentence of a conversation is complete. What it means may take a second; he can go on talking meanwhile. */
  function sentence(s, t, sure) {
    if (!t || own(s, t) || (s.during && (sure < GUESSED || (NOD.test(t) && !asks()))) || scrap(s, t, sure)) return nothing(s); s.live = false; s.early = ""; s.parts = []; s.sure = 0; s.doing++; open(true); hears(s, "no"); words(s, { t });
    s.turn = s.turn.then(async () => { if (s.gone) return; const r = await result(s, t, sure); s.doing--; if (s.gone) return; words(s, { t, done: true, ...r }); if (!s.doing && !s.live) open(false); hints(s); });
  }
  async function start({ id, chat = "", project = "" }) {
    if (cur) drop(cur, true); const s = (cur = { id, chat, project, live: false, during: "", shown: "no", early: "", doing: 0, turn: Promise.resolve(), parts: [], wait: [], sure: 0, n: 0, h: null, gone: false }); open(false);
    await attach(s);
  }
  async function attach(s) {
    const [h, hot] = await Promise.all([wake(), Promise.race([Promise.resolve(names(s)).catch(() => steer(s)), new Promise((r) => setTimeout(() => r(steer(s)), NAMES))])]); if (cur !== s || s.h) return;
    s.h = h; h.send("begin", { hold: false, two: true, ...(hot ? { hotwords: hot } : {}) }); for (const x of s.wait) h.send("audio", { seq: s.n++ }, x); s.wait = [];
  }
  function drop(s, tell) { if (tell) words(s, { t: "", done: true, what: "none", over: true }); s.h?.send("reset"); close(s); }

  return {
    get on() { return !!cur; }, get id() { return cur?.id || ""; }, get session() { return cur; },
    /** He is in the middle of a sentence, or it is being understood. */
    get talking() { return !!cur && (cur.live || cur.shown === "yes" || cur.doing > 0); },
    /** Where he is now, for a conversation that goes on while he opens other chats. */
    at({ chat, project }) { if (cur) Object.assign(cur, { chat: chat || "", project: project || "" }); },
    // the first sign, then certain speech: Kural gets quieter, then silent. What it was the words will say
    stir({ on }) { const s = cur; if (s && (s.shown === "no" || s.shown === "maybe")) hears(s, on ? "maybe" : "no"); },
    vad({ speaking }) { const s = cur; if (!s || !speaking) return; ahead(s, ""); if (s.live) return; s.during = speech?.sounds ? speech.words || " " : thinks() ? " " : ""; hears(s, "yes"); speech?.pause(); },
    dropped() { const s = cur; if (s) nothing(s); },
    start: (a) => start(a).catch((e) => { const s = cur; if (s?.id === a.id) { words(s, { t: "", done: true, what: "bad", say: e.message, over: true }); close(s); } }),
    sound({ id, pcm }) { const s = cur; if (s?.id !== id) return; const x = toInt16(pcm); if (!x?.length) return; if (s.h) s.h.send("audio", { seq: s.n++ }, x); else if (s.wait.length < LONG) s.wait.push(x); },
    end({ id }) { if (cur?.id === id) drop(cur); },
    stop() { if (cur) drop(cur, true); },
    /** The helper is a new one: the conversation goes on with it. -> he was in the middle of a sentence, and it is lost. */
    again() { const s = cur; if (!s) return false; const lost = s.live; s.h = null; s.n = 0; nothing(s); attach(s).catch(() => {}); return lost; },
    // from the helper
    partial({ text, sure = 0, early: whole }) { const s = cur, t = clean(text); if (!s || !t) return; if (!s.live) { if (!/[\p{L}\p{N}]/u.test(t) || (s.during && (sure < SURE || NOD.test(t) || bare(t).length < 2 && !/^\W*(stop|wait|no|kural|quiet|hey)\b/i.test(t))) || own(s, t)) return; s.live = true; open(true); } words(s, { t: all(s, t) }); if (whole && sure > UNSURE) ahead(s, all(s, t)); },
    turn({ text, reason, sure = 0 }) { const s = cur; if (!s) return; s.parts.push(clean(text).replace(/(?<=\w),$/, "")); s.sure = Math.min(s.sure, sure); if (reason === "max") words(s, { t: all(s) }); else sentence(s, all(s).trim(), s.sure); },
  };
};
module.exports.clean = clean; module.exports.echoes = echoes;
