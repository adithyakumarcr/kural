// The one who talks with him. A sentence that is no command goes to a quick model at once, with the conversation as he heard it and what is on
// his screen, and its answer is spoken while it is still being written. Real work it gives to the chat, where he sees it (<work>); it says how that
// went when it is over. It has no tools: everything it can have done is one of five marks, and none of them allows anything or moves a machine.
//   ahead(at, text)   it sounds like his whole sentence: begin already. Nothing is said or done before said() comes with the same words
//   said(at, text)    his sentence        cut()   he talks over it: quiet, and only what he heard is remembered
//   nothing()         it was no sentence: what he asked before is answered after all        finished(job)   work he gave away has ended
const { Prose } = require("./prose"), { plainText } = require("./mouth"), { safe } = require("./safe"), { fence, one } = require("./sees"), { SYSTEM, SHORT, NO, WAITS, ENDS } = require("./says");
const LINES = 30, LETTERS = 9000, LATE = 1000, THINKS = 250, REMEMBERS = 10 * 60000, JOIN = 12000, WORK = 6000;
// Nobody answers a voice within its first second: who talks again by then was not done yet, and both parts are one question. And work waits this
// long after his sentence, so that half an order never starts
const REACT = 1000, HOLD = 1300, TAKEN = /^\W*(?:(?:no|oh|wait|please|kural)\W+)*(?:stop(?! (?:talking|speaking))|cancel|never ?mind|forget)\b/i;
const ANSWER = /^\s*(?:yes|no|sure|okay|right|not (?:yet|now|quite|really))[.,!]+/i, MOMENT = "one moment";
const same = (a, b) => { const f = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return f(a) === f(b); }, pieces = (t) => { const p = new Prose(); return [...p.push(t), ...p.end()]; };

/** Its text and its marks, as they come: push(text) -> [{t} | {mark, body}]. */
function marks() {
  let buf = ""; const FULL = /^<\s*(?:(work)\s*>([\s\S]*?)<\s*\/\s*work\s*>|(stop|window|answer|nothing)\s*\/?\s*>(?:\s*<\s*\/\s*\3\s*>)?)/i, START = /^<\s*\/?\s*[a-z]{0,8}\s*\/?\s*$/i;
  const read = (end) => {
    const out = []; for (;;) {
      const i = buf.indexOf("<"); if (i < 0) { if (buf) out.push({ t: buf }); buf = ""; return out; } if (i) { out.push({ t: buf.slice(0, i) }); buf = buf.slice(i); } const m = FULL.exec(buf);
      if (m) { out.push(m[1] ? { mark: "work", body: m[2].trim() } : { mark: m[3].toLowerCase() }); buf = buf.slice(m[0].length); continue; }
      if (/^<\s*work\s*>/i.test(buf)) { if (!end) return out; out.push({ mark: "work", body: buf.replace(/^<\s*work\s*>/i, "").replace(/<[^>]*$/, "").trim() }); buf = ""; return out; }      // (it forgot to close it)
      if (!end && START.test(buf)) return out; out.push({ t: buf[0] === "<" && START.test(buf) ? "" : "<" }); buf = START.test(buf) ? "" : buf.slice(1);
    }
  };
  return { push(t) { buf += t; return read(false); }, end: () => read(true) };
}

/** ask(prompt, system, {signal, more(text), thinks()}) -> {text} | {error, t?} | {cancelled}. sees(at) -> the situation. job(at, task) -> true when the chat has it, else why not. window(at, text), answer(at, text), stop(at): what the marks do; their `at` is where he was when he said it, he may be in another chat by now.
 *  thinks(at, on, says): he waits for an answer; says: he doesn't any more, its first words are there and will sound in a moment. bad(at, t): it can't answer, t says why. calm(): nobody talks, nothing is asked: now it may speak by itself. */
module.exports = ({ ask, mouth, sees, job, stop, window: win, answer, thinks = () => {}, bad, calm = () => true, wait = LATE, log = () => {}, now = Date.now }) => {
  let talk = [], run = null, held = null, latest = null, early = null, lost = null, jobs = [], timer = null, last = 0, nth = 0, spoke = 0;
  /** A line of the conversation: what he heard of it. */
  const heard = (x) => { if (!x.r) return x.t; const h = x.r.say?.heard; return !h?.t ? "" : h.t + (h.all ? "" : " —"); };
  function said() { const l = []; let n = 0; for (const x of talk.slice(-LINES).reverse()) { const t = heard(x); if (!t) continue; const s = x.who === "note" ? `(${one(t, 600)})` : `${x.who === "me" ? "They" : "You"}: ${one(t, 1200)}`; n += s.length; if (n > LETTERS) break; l.unshift(s); } return fence(safe(l.join("\n"))) || "(It begins now.)"; }
  const add = (who, t, r) => { talk.push(r ? { who, r } : { who, t }); if (talk.length > LINES * 2) talk.splice(0, talk.length - LINES); last = now(); };

  // ---------- one answer
  const here = (at, r) => ({ id: at.id, get said() { return r.text; }, chat: at.chat, project: at.project, get gone() { return at.gone; }, /** A chat that had to be made for it: it is where he is now. */ made(chat) { this.chat = chat; if (!at.chat) at.chat = chat; } });
  function begin(at, text, told = "") {
    const r = { at, text, told, live: false, over: false, out: [], marks: marks(), prose: new Prose({ quick: true }), head: "", say: null, any: false, does: false, slow: false, stop: new AbortController() }; r.in = here(at, r);
    const p = `<conversation>\n${said()}\n</conversation>\n${sees(at)}\n${told || `<said>${fence(text)}</said>\n${SHORT}`}`;
    Promise.resolve().then(() => ask(p, SYSTEM, { signal: r.stop.signal, more: (t) => take(r, r.marks.push(t)), thinks: () => { r.slow = true; if (r.live) late(r, THINKS); } })).then((v) => finish(r, v || {}), (e) => { log(`voice: ${e.stack}`); finish(r, { error: "stopped" }); }); return r;
  }
  function take(r, l) { if (r.stop.signal.aborted) return; for (const x of l) { if (r.live) one_(r, x); else r.out.push(x); } }
  function one_(r, x) { if (x.mark) mark(r, x); else if (!r.quiet) speak(r, r.prose.push(begins(r, x.t))); }
  /** "Can you open the settings?" makes it write "Not yet. One moment.": the yes or no before that is left out. It waits only for the word behind it, and its sound needs that too. */
  function begins(r, t, end = false) {
    if (r.head === null) return t; const h = (r.head += t), rest = h.replace(ANSWER, ""), said = rest !== h, l = rest.trimStart().toLowerCase();
    if (!end && (said ? MOMENT.startsWith(l) : /^\s*[a-z’' ]{0,12}$/i.test(h))) return ""; r.head = null; return said && l.startsWith(MOMENT) ? rest : h;
  }
  function speak(r, l) { if (!l.length || r.quiet) return; r.any = true; clearTimeout(r.late); r.say ||= mouth.say({ chat: r.at.chat }); if (!r.told) thinks(r.at, false, true); spoke = now(); r.say.add(l.map((p) => ({ ...p, text: safe(p.text), spoken: safe(p.spoken) }))); }
  /** The first word is late: said once, and not remembered. */
  function late(r, ms) { if (r.any || r.does || r.over || r.told || r.waited) return; clearTimeout(r.late); r.late = setTimeout(() => { if (run !== r || r.any || r.does || r.over || r.waited) return; r.waited = true; const t = WAITS[nth++ % WAITS.length]; r.say ||= mouth.say({ chat: r.at.chat }); r.say.add([{ text: t, spoken: t, pause: 0.2, aside: true }]); }, ms); }
  function live(r) { r.live = true; r.when = now(); run = latest = r; if (!r.told) thinks(r.at, true); const l = r.out; r.out = []; for (const x of l) one_(r, x); if (r.end) end(r, r.end); else if (!r.any && !r.does) late(r, r.slow ? THINKS : wait); }
  function finish(r, v) { if (r.stop.signal.aborted || v.cancelled) return; if (r.live) end(r, v); else r.end = v; }
  function end(r, v) {
    if (r.over) return; if (!v.error) take(r, r.marks.end()); speak(r, r.quiet ? [] : [...r.prose.push(begins(r, "", true)), ...r.prose.end()]); r.over = true; clearTimeout(r.late);
    if (v.error && !r.any && !r.does) { if (r.told) { speak(r, pieces(r.told_())); } else { forget(r); talk.pop(); r.say?.skip(); bad(r.at, v.t || NO[v.error] || NO.stopped); } }
    r.say?.done(); if (!r.told) thinks(r.at, false); if (run === r) run = null; later();
  }
  const forget = (r) => { talk = talk.filter((x) => x.r !== r); };
  /** A mark counts only in the answer to his own words: what a chat or a file says can't set one off. */
  function mark(r, { mark: m, body }) {
    if (r.told || r.does) return; r.does = true; if (m !== "work" && m !== "stop") r.quiet = true; clearTimeout(r.late); const at = r.in; if (m !== "window") speak(r, r.prose.push(begins(r, "", true))); if (m !== "work") thinks(r.at, false);
    if (m === "nothing") { const i = talk.findLastIndex((x) => x.who === "me"); if (i >= 0) talk.splice(i, 1); return; }
    if (m === "stop") return void stop(at); if (m === "window") return void win(at, r.text); if (m === "answer") return void answer(at, r.text);
    const task = body.slice(0, WORK); if (!task) return; const go = () => { clearTimeout(held?.timer); held = null; Promise.resolve(job(at, task)).catch(() => false).then((ok) => { thinks(r.at, false); if (ok === true) add("note", `You gave this to Claude in the chat: ${task}`); else { const why = ok || NO.hand; add("note", `The chat did not get this: ${task}. ${why}`); bad(r.at, why); } }); };
    held = { r, go, timer: setTimeout(go, Math.max(0, r.when + HOLD - now())) };
  }
  /** He was not done when it began: what it said so far, and work that hasn't started, are taken back, and his next words belong to these. */
  function unfinished(r) { const h = r.say?.heard, waits = held?.r === r; if (r.told || (r.does && !waits)) return false; return !h?.t ? run === r || waits || (r.any && !h?.any) : h.ms < REACT && !(r.over && h.all && !waits); }

  // ---------- work that has ended: said when it is quiet
  function later() { clearTimeout(timer); timer = null; if (!jobs.length) return; if (run || early || held || !calm()) return void (timer = setTimeout(later, 250)); tell(jobs.shift()); }
  function tell(j) {
    const { at, task, how, t, files = [], why = "" } = j;
    const short = pieces(String(t || "").slice(0, 4000)).slice(0, 2).map((p) => p.text).join(" "), word = how === "done" ? short || ENDS.done : ENDS[how] || ENDS.error;
    add("note", `The work "${one(task, 200)}" has ended: ${how === "done" ? "done" : how === "plan" ? "a plan is ready, they must say build it" : `it failed. ${why}`}`);
    const r = begin(at, "", `<finished>\nTheir task: ${fence(safe(one(task, 600)))}\nHow it ended: ${how === "done" ? "Claude is done." : how === "plan" ? "Claude wrote a plan. Nothing is changed yet; it starts when they press Build it." : `It stopped: ${one(why || "an error", 300)}`}${files.length ? `\nFiles changed: ${files.slice(0, 12).join(", ")}` : ""}\nWhat Claude wrote at the end:\n${fence(safe(String(t || "(nothing)").slice(-4000)))}\n</finished>`); r.told_ = () => word; r.job = j; add("kural", "", r); live(r);
  }

  return {
    get busy() { return !!run; }, /** When it last said something by itself. */ get spoke() { return spoke; },
    begin() { if (now() - last > REMEMBERS) talk = []; lost = null; jobs = []; },
    ahead(at, text) { const t = lost && now() - lost.when < JOIN ? `${lost.text} ${text}` : text; if (early && same(early.text, t)) return; early?.stop.abort(); early = begin(at, t); },
    /** Its words went on, or it was something else. */
    back() { early?.stop.abort(); early = null; },
    said(at, text) {
      if ((run && !run.told) || (!run && held)) this.cut(); else if (run) { run.stop.abort(); run = null; } let t = text; if (lost && now() - lost.when < JOIN) { t = `${lost.text} ${text}`; const i = talk.findLastIndex((x) => x.who === "me"); if (i >= 0) talk.splice(i, 1); } lost = null;
      let r = early; early = null; if (r && !same(r.text, t)) { r.stop.abort(); r = null; } r ||= begin(at, t); Object.assign(r, { at, text: t }); add("me", t); add("kural", "", r); live(r);
    },
    cut() {
      const r = run || latest; latest = null; if (!r) return; const h = r.say?.heard; if (unfinished(r)) { const go = held?.r === r ? held.go : null; if (go) { clearTimeout(held.timer); held = null; thinks(r.at, false); } lost = { text: r.text, at: r.at, when: now(), go }; forget(r); } if (!run) return; if (r.job && !h?.t) { forget(r); talk.pop(); jobs.unshift(r.job); setTimeout(later, 300); } r.stop.abort(); r.over = true; clearTimeout(r.late); run = null; if (!r.told) thinks(r.at, false);
    },
    /** Quiet, by his hand: what he asked for is still done, and his next words are a new question. */
    hush() { held?.go(); this.cut(); lost = null; },
    nothing() { early?.stop.abort(); early = null; if (lost && now() - lost.when < JOIN) { const l = lost; lost = null; const i = talk.findLastIndex((x) => x.who === "me"); if (i >= 0) talk.splice(i, 1); this.said(l.at, l.text); } },
    /** A command did it: known to whoever answers next. */
    did(text, say) { early?.stop.abort(); early = null; const go = lost?.go; lost = latest = null; if (go && !TAKEN.test(text)) go(); add("note", `They said "${one(text, 200)}" and Kural did it${say ? `: ${one(say, 200)}` : ""}`); },
    finished(j) { jobs.push(j); later(); },
    end() { held?.go(); latest = null; clearTimeout(timer); early?.stop.abort(); early = null; if (run) { run.stop.abort(); clearTimeout(run.late); run.over = true; if (!run.told) thinks(run.at, false); run = null; } jobs = []; lost = null; },
    get talk() { return said(); },
  };
};
module.exports.marks = marks;
