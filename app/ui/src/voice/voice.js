// Talking to Kural. Off until he turns it on. Then: hold Alt K (or tap it, or press the microphone), talk, let go. The words come back
// from the host as he says them; what they mean is done by the host, or here (does.js), or they go out as his message.
// A tap or a click begins a conversation: the microphone stays open, his silence ends a sentence and the next one follows, and he may speak over
// Kural (the first sound makes it quiet, words stop it, a cough doesn't). A second tap, Esc or "stop listening" ends it; while Kural's window is not
// in front it hears nothing. With the held key his words go out when he lets go: whatever else closes the microphone
// (another window, Esc, silence, an unplugged cable) sends nothing, the words so far stay in the box. While the key is held any other key takes
// the sentence back, because the desktop may keep Alt Esc for itself (GNOME does). Nothing here can move a machine: see does.js.
import { computed, watch } from "vue";
import { S, chat, near } from "../core/store.js";
import { call, frame, toast, go, openChat, settingsPage, send, setDraft } from "../core/actions.js";
import { openFileOf } from "../core/here.js";
import { doIt } from "./does.js";
import { createMic } from "./mic.js";
import { createPlayer } from "./player.js";

/** How long the microphone stays open without a word: in a conversation, and while the key is held. move: until the editor says that the key is held there now. */
export const LIMIT = { tap: 5 * 60000, held: 120000, move: 900 };
const ASK = 30000, SHORT = 500, TAIL = 150, SLOW = 30000, T = S.talk;
const tell = async (name, args) => { if (!name.startsWith("voice.")) throw new Error(name); return (await call(name, args)) || { ok: false }; };   // only ever the messages of the voice
export const talkKey = computed(() => (S.os === "mac" ? "⌥K" : "Alt K"));
/** What takes his sentence back now. */
export const takeBack = computed(() => (T.on ? (T.hold ? `${S.os === "mac" ? "Delete" : "Backspace"} takes it back` : "Esc stops listening") : ""));
export const ready = computed(() => S.voice.on && S.voice.state === "ready");
export const loading = computed(() => S.voice.state === "load");
const size = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(/\.0$/, "")} GB` : `${Math.round(n / 1e6)} MB`);
export const loaded = computed(() => (S.voice.total ? `${size(S.voice.got)} of ${size(S.voice.total)}` : `${Math.round(S.voice.load)} %`));
export const filesSize = computed(() => (S.voice.total ? size(S.voice.total) : "1 GB"));
/** The chat box he sees now takes the words. On a page without one: the Ctrl P box. */
export const boxed = computed(() => S.page !== "settings" && !S.quick && !!chat.value && ((S.page === "chat" && !(S.narrow && S.right)) || (S.page === "code" && !S.hid && S.codeTab === "chat")));

export let mic, player;
export const theMic = () => (parts(), mic);
/** The tests give their own. */
export function use(m, p) { mic = m; player = p; }
const parts = () => { if (!mic) use(createMic({ asking: () => asks }), createPlayer({ played: (say, n) => tell("voice.played", { say, n }), onChange: (say) => { T.speaks = say; if (!say) T.trying = ""; }, onBlocked: () => { tell("voice.hush"); note("This computer played no sound."); } })); };

// ---------- one short line: above the chat box, or a small message where there is no box
let gone = 0, mine = 0, put = 0;                                                        // mine: the small message of voice on the screen. put: when the last line came
/** What was said about the sentence before goes. A question stays until it is answered, and what has a button too. */
const old = () => { if (S.note && !S.note.ask && !S.note.button) { clearTimeout(gone); S.note = null; } if (S.toast?.n === mine) S.toast = null; };
/** Nobody answered: the question goes from the screen, and the host forgets it at the same moment. Not while he is talking. */
const late = (n) => { if (S.note !== n) return; if (now?.held || T.wait || T.t) return void (gone = setTimeout(late, 1000, n)); note("No answer. Nothing was done."); tell("voice.pick", { id: "late", n: 0 }); };
export function note(text, { ms = 6000, bad = false, id = "", button, run, ask = false } = {}) {
  clearTimeout(gone); S.note = null; old(); if (!text) return; put = performance.now();
  if (!boxed.value && !button && (!ask || S.dialog)) { if (S.quick?.talk) S.quick = null; if (!ask) { toast(text); mine = S.toast?.n; return; } }
  if (!boxed.value && !S.dialog) S.quick ||= { talk: true };
  const n = (S.note = { text, id, tone: bad ? "bad" : "", ask, button, run: run && (() => { S.note = null; run(); }) });
  if (ask) gone = setTimeout(late, ASK, S.note); else if (ms) gone = setTimeout(() => { if (S.note?.text === n.text) S.note = null; }, ms);
}
const PAGE = { button: "Voice settings", run: () => { S.quick = null; settingsPage("Voice"); } };
const TROUBLE = {
  no: ["Kural may not use the microphone. The system’s settings decide that.", {}], none: ["There is no microphone.", PAGE],
  busy: ["The microphone doesn’t answer. Another program may be using it.", PAGE], gone: ["The microphone was unplugged. What you said is in the box.", PAGE], mute: ["No sound comes from this microphone.", PAGE],
};
// After one No macOS never asks again, and a Yes in its settings counts from the next start on
const DENIED = ["macOS doesn’t let Kural use the microphone. Allow it in System Settings, Privacy & Security, Microphone, then start Kural again.", { button: "Open System Settings", run: () => frame()?.call("app.open", { what: "mic" }) }];
const troubleOf = (why) => (why === "no" && S.os === "mac" ? DENIED : TROUBLE[why] || TROUBLE.busy);
export const micTrouble = (why) => troubleOf(why)[0];
/** What helps besides trying again: {button, run}, or null. */
export const micHelp = (why) => (why === "no" && S.os === "mac" ? DENIED[1] : null);
const trouble = (why) => { const [t, o] = troubleOf(why); note(t, { bad: true, ms: 0, ...(o.button ? o : { button: "Try again", run: () => down("click") }) }); };

// ---------- on and off
let asked = false;                                                             // he turned it on here: say once how it goes
export async function turnOn() { T.err = ""; asked = true; const r = await tell("voice.set", { set: { on: true } }); if (r.ok === false) { asked = false; T.err = r.t || "Voice didn’t start."; } }
export const turnOff = () => tell("voice.set", { set: { on: false } });
export const cancelLoad = () => { asked = false; return tell("voice.cancel"); };
export const removeFiles = () => tell("voice.remove");
export function set(o) { Object.assign(S.voice, o); return tell("voice.set", { set: o }); }

// ---------- he talks
let again_ = false;                                                             // the conversation goes on when Kural's window is in front again
let now = null, tail = null, unheard = 0, watching = 0, ends = 0; const open = new Map();                                        // now: the sentence he is saying. open: those whose answer hasn't come: id -> {chat, timer}
const show = () => { T.t = ""; T.wait = false; T.level = 0; };
const shut = () => { if (S.quick?.talk && !T.list.length && !S.note?.button && !S.note?.ask) S.quick = null; };

/** The key went down, or he clicked the microphone. */
export function down(by = "key") {
  if (!S.voice.on || S.dialog) return;
  if (now) { if (!now.held) leave(); else if (by === "key" && !k) now.here = false; return; }      // held: the editor has the keyboard now, and the key with it
  if (S.voice.state !== "ready") return note(S.voice.state === "bad" ? S.voice.t || "Voice stopped." : "Voice is starting. One moment.", S.voice.state === "bad" ? { bad: true, ms: 0, button: "Try again", run: turnOn } : {});
  if (asks) return note("macOS asks whether Kural may use the microphone. Answer it first.");
  if (/^(denied|restricted)$/.test(says)) { may(true); return trouble("no"); }                             // (asked anew: he may have changed it)
  begin(by === "key" && S.voice.how !== "tap", by === "key" && k);
}
/** The key is up again. */
export function up() { if (now?.held) finish(); }
/** The conversation is over. A sentence he was in the middle of stays in the box. */
function leave(text) { const some = cut(); again_ = false; if (text || some) note(some ? "Kural stopped listening. What you said is in the box." : text); }

async function begin(held, here) {
  parts(); player.quiet(); if (!S.note?.ask) note(""); S.menu = null;
  if (!boxed.value && held) S.quick = { ...(S.quick || {}), talk: true };
  const s = (now = { id: "v-" + Math.random().toString(36).slice(2), held, here, t0: performance.now(), said: performance.now(), n: 0, over: false, heard: null, last: 0, gap: 0 });      // here: the key is held in the page. last, gap: its repeats. said: when he last said something
  open.set(s.id, { chat: near.value?.id || "", timer: 0 }); T.id = s.id; T.on = true; T.hold = held; show();
  tell("voice.start", { id: s.id, ...(chat.value?.id ? { chat: chat.value.id } : {}), ...(S.projectId ? { project: S.projectId } : {}), ...(held ? {} : { free: true }) }).then((r) => { if (r.ok === false && now === s) { drop(s); note(r.t || "Voice didn’t start.", { bad: true }); } });
  s.heard = mic.open({ id: S.voice.mic, ...(held ? {} : { player }), onLevel: (v) => { if (now !== s) return; T.level = v; if (T.speaks) s.said = performance.now(); if (held && v > 0.25 && !T.t && performance.now() - s.t0 < 20000) s.said = performance.now(); }, onPiece: (pcm) => { if (!s.over) tell("voice.sound", { id: s.id, n: s.n++, pcm }); }, onGone: () => { if (now !== s) return; cut(); trouble("gone"); } });      // (the words can come late when the helper just wakes: until then a sound counts)
  // Silent from the start: said after 3 s, as a headset needs a moment before it sends anything, and taken back when a sound comes after all. A question of Kural stays
  let mute = null, told = false; const heard = (m) => { if (now !== s) return; if (m.peak()) { if (mute && S.note === mute) { note(""); shut(); } told = true; mute = null; } else if (!mute && !S.note?.ask) { trouble("mute"); mute = S.note; } };
  clearInterval(watching); watching = setInterval(() => { if (now !== s) return clearInterval(watching); if (!held && !told && s.n > 93) s.heard.then(heard, () => {}); if (performance.now() - s.said > (s.held ? LIMIT.held : LIMIT.tap)) { const some = cut(); note(some ? "Kural stopped listening. What you said is in the box." : s.held ? "Kural heard nothing." : "Kural stopped listening after five quiet minutes.", { ms: some || !s.held ? 6000 : 4000 }); } }, Math.min(500, LIMIT.tap / 4));
  s.heard.catch((e) => { if (!s.over) { drop(s); trouble(e.why); } });
}
/** The microphone closes, and it wasn't he who ended his sentence: nothing goes out and nothing he said is done, the words so far go into the box. */
function cut() { const s = now || tail; if (!s) return false; const some = keep(open.get(s.id), T.t); drop(s); return some; }
function keep(o, text) { const c = (o?.chat && S.open[o.chat]) || near.value, t = (text || "").trim(); if (!t || !c) return false; setDraft(c, join(c.draft.text, t)); return true; }
async function finish() {
  const s = now; if (!s) return; now = null; tail = s; T.on = false; T.level = 0; const ms = performance.now() - s.t0;
  if (ms < SHORT) { drop(s); return begin(false, false); }                       // a tap: he wants to talk with free hands
  T.wait = true; await new Promise((r) => setTimeout(r, TAIL));                // the end of the last word is still on its way
  const m = await s.heard.catch(() => null); if (!m || s.over) return; await m.close(); if (s.over) return; s.over = true; tail = null;
  const o = open.get(s.id), silent = s.n > 9 && !m.peak(); if (!o) return;
  if (silent) { drop(s); return trouble("mute"); }
  o.timer = setTimeout(() => { drop(s); note("That took too long. Please say it again.", { bad: true }); }, SLOW);
  if ((await tell("voice.end", { id: s.id })).ok === false && open.has(s.id)) drop(s);
}
/** Forget this sentence, and close the microphone whatever state it is in. */
function drop(s) {
  if (now === s) now = null; if (tail === s) tail = null; const told = s.over; s.over = true; clearTimeout(open.get(s.id)?.timer); open.delete(s.id); s.heard?.then((m) => m.close(), () => {});
  if (!told || S.voice.on) tell("voice.end", { id: s.id, drop: true }); if (T.id === s.id) { T.on = false; T.id = ""; show(); shut(); }
}
/** Esc, or a click on the sign: he stops listening and speaking. True when there was something to stop. */
export function esc() {
  const was = !!(now || T.wait || T.list.length || T.speaks); if (!was) return false;
  again_ = false; if (now) cut(); else if (T.wait) { const id = T.id, o = open.get(id); keep(o, T.t); clearTimeout(o?.timer); open.delete(id); tell("voice.end", { id, drop: true }); T.id = ""; show(); }
  if (T.list.length) noList(true); if (T.speaks) hush(); shut(); return true;
}
export function hush() { player?.quiet(); T.trying = ""; tell("voice.hush"); }
/** The numbers go away. tell: he took them away himself; the host forgets them too, or a "two" later on would choose something nobody sees. */
const noList = (told) => { if (told) tell("voice.pick", { id: T.pick, n: 0 }); T.list = []; T.say = ""; open.delete(T.pick); T.pick = ""; };
/** One of the numbered choices: by a click, or the keys 1 to 5. */
export function pick(n) { const id = T.pick; if (!T.list.some((x) => x.n === n)) return false; noList(); shut(); open.set(id, { chat: near.value?.id || "", timer: 0 }); tell("voice.pick", { id, n }); return true; }

// ---------- the keyboard in the page. In the editor and the preview the frame hears it (core/keys.js)
let k = false, back = false;                                                                 // K is down: its repeats are not typed, also when Alt was let go first
const letter = (e) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code === "KeyK" ? "k" : "");
export function press(e) {
  const used = () => { e.preventDefault(); e.stopPropagation(); return true; };
  if (/^(Alt|AltGraph|F24)$/.test(e.key)) return false;                        // F24: the frame's own, see frame/mic.js
  if (letter(e) !== "k") {
    if (now?.held) { cut(); back = true; return used(); }                      // any other key takes it back
    if (back) { if (e.repeat || e.altKey) return used(); back = false; }       // it is still down, or Alt is: Alt Backspace would delete a word
  }
  if (e.key === "Escape") return (now || (!S.menu && !S.dialog)) && esc() ? used() : false;
  if (T.list.length && /^[1-5]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !S.dialog) return pick(+e.key) && used();
  if (letter(e) !== "k") return false; if (k && e.repeat) { again(e); return used(); }      // (pressed anew: the key-up before was lost, as macOS does while Cmd is down)
  if (!S.voice.on || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
  k = true; if (!e.repeat) down("key"); return used();
}
export function release(e) { const it = letter(e) === "k"; if (it) k = false; if (!it && e.key !== "Alt") return; back = false; clearTimeout(ends); const s = now; if (s?.here && s.last && e.timeStamp - s.last > Math.max(80, s.gap * 2)) stopped(); else up(); }
/** A held key repeats until another one is pressed. When the repeats end and it didn't come up, he pressed one that the desktop kept for
 *  itself (Alt Esc in GNOME), or the desktop took the keyboard: that is no letting go. Without any repeats nothing can be said. */
function again(e) {
  const s = now; if (!s?.here) return; if (s.last) s.gap = Math.max(s.gap, Math.min(e.timeStamp - s.last, S.os === "mac" ? 2000 : 1000 /* as frame/mic.js */)); s.last = e.timeStamp;
  const wait = () => { clearTimeout(ends); const ms = Math.max(S.os === "mac" && !s.gap ? 2500 : 600, s.gap * 4), due = performance.now() + ms; ends = setTimeout(() => { if (now !== s || !s.here) return; if (performance.now() - due > 100) return wait(); stopped(); }, ms); }; wait();      // late itself: the computer is busy, his keys are late as well
}
/** This view lost the keyboard: the key will not come up here any more. That is no letting go: the frame hears it repeat in the editor and
 *  says so. If it doesn't, nobody would notice when he lets go. */
export const away = () => { k = back = false; clearTimeout(ends); const s = now; if (s?.here) setTimeout(() => { if (now === s && s.here) stopped(); }, LIMIT.move); };
const stopped = () => cut() && note("Kural stopped listening. What you said is in the box.", { ms: 30000 });

// ---------- what the host says
const SMALL = new Set(("a about add after all also always an and another any are as ask at be because before being both but by call can change check clean commit compare copy could create delete did do does don't done each either else every explain fetch find first fix for from get give go had has have he help her here his how i'd if in instead into is isn't it it's its just keep last less let let's like list look make maybe merge more most move much my never new next no not nothing now of off on once one only open or other our out over please print pull push put read remove rename replace rewrite run same say search see send set she should show since so some start still stop such take tell test than that that's the their them then there there's these they this those three to today too try turn two under undo until up update us use very wait want was we were what what's when where which while who why with without won't work would write yes yet you your").split(" "));
/** Behind half a sentence his words go on with it: no capital at a common word (a name, "I" and "API" keep theirs), no full stop at the end. */
export function join(a, b) {
  if (!a.trim()) return b; if (/[.!?…]\s*$|\n\s*$/.test(a)) return a.replace(/[ \t]+$/, "") + (a.endsWith("\n") ? "" : " ") + b;
  const w = /^[A-Za-z’']+/.exec(b)?.[0] || ""; if (/^[A-Z][a-z’']*$/.test(w) && w !== "I" && SMALL.has(w.toLowerCase().replace(/’/g, "'"))) b = b[0].toLowerCase() + b.slice(1);
  return `${a.trimEnd()} ${b.replace(/([^.])\.$/, "$1")}`;
}
/** His words are a message. In an empty box they go out at once, behind a half written sentence they only join it. */
/** say: the host isn't sure that he meant to send this. It waits in the box, and say is the line above it. */
async function message(o, text, say) {
  const t = text.trim(), c = (o.chat && S.open[o.chat]) || near.value; if (!t || !c) return;
  if (!boxed.value || (c.id && c.id !== near.value?.id)) {                           // from the Board and other pages: to the chat, so that he sees what comes
    S.quick = null; if (S.page === "code" && (!c.id || c.id === near.value?.id)) { S.hid = false; S.codeTab = "chat"; } else if (c.id) await openChat(c.id, S.page === "code" ? "code" : "chat"); else go("chat");
    if (S.page === "chat" && S.narrow) S.right = null;
  }
  const asks = c.items.some((i) => i.k === "ask" && i.qs && !i.done && !i.off);          // a question of Kural with a list: the words may stand there, the answer is his key
  if (asks || say || c.draft.text.trim()) { setDraft(c, join(c.draft.text, t)); S.focusBox++; if (asks) note("Press Enter to answer with this."); else if (say) note(say, { ms: 12000 }); return; }
  const file = S.page === "code" && openFileOf(c); setDraft(c, t); await send(c, t, [...c.draft.chips, ...(file ? [file] : [])], { by: "voice" });
}
const numbers = (a, o) => { T.list = a.list.slice(0, 5); T.say = a.say || "Which one?"; T.pick = a.id; open.set(a.id, o); if (!boxed.value) S.quick = { talk: true }; };
/** One sentence of a conversation: what it did stands above the box, and he talks on. */
function heard(a, o) {
  T.t = ""; now.said = performance.now(); if (a.what === "pick" && a.list?.length) return numbers(a, o); if (T.list.length && a.what !== "none") { T.list = []; T.say = ""; T.pick = ""; } shut(); if (a.what === "none") return;
  result(a, { chat: near.value?.id || o.chat });
}
/** What the host made of a sentence. It answers this one: what stood there before goes, an answered question too. */
function result(a, o) {
  note(""); if (a.what === "chat") return message(o, a.t, a.say);
  if (a.say || a.what === "bad") note(a.say || "That didn’t work.", { bad: a.what === "bad", ask: a.what === "ask", ms: a.what === "bad" ? 9000 : 5000 }); shut();
}
let kept = 0;                                                                  // when words stayed in the box because voice fell over
const ON = {
  "voice.words"(a) {
    const o = open.get(a.id); if (!o) return; const mine = T.id === a.id;
    if (!a.done) { if (mine && a.t !== T.t) { if (!T.t && performance.now() - put > 1200) old(); T.t = a.t; if (now?.id === a.id) now.said = performance.now(); } return; }
    if (now?.id === a.id && !now.held && !a.over) return heard(a, o); clearTimeout(o.timer); open.delete(a.id); const early = now?.id === a.id; if (early) { const s = now; now = null; s.over = true; s.heard?.then((m) => m.close(), () => {}); }
    if (early && a.what === "none" && !a.t && keep(o, T.t)) { T.id = ""; T.on = false; show(); shut(); kept = Date.now(); return; }      // the host gave up, not he
    if (mine) { T.id = ""; T.on = false; show(); }
    if (a.what === "pick" && a.list?.length) return numbers(a, o);
    if (T.list.length && a.what !== "none") noList();                          // the host has dropped it as well. "none": nobody said anything, both keep it
    if (!T.on) shut();
    if (a.what === "none") { unheard = Date.now(); return T.list.length || S.note?.ask ? undefined : note("Kural heard nothing.", { ms: 4000 }); }
    result(a, o);
  },
  async "voice.do"(a) {
    if (S.quick?.talk && !now && !S.note?.ask) S.quick = null; let v = false; if (a.name === "off") { T.t = ""; leave(); v = true; } else try { v = await doIt(a.name, a.args); } catch { /* the host says that it didn't work */ }
    if (a.r) tell("voice.done", { r: a.r, ok: v !== false, ...(v && v !== true ? { v } : {}) });
  },
  "voice.hears"(a) { if (now?.id !== a.id) return; if (a.on === "maybe") player.duck(); else if (a.on === "yes") player.pause(); else player.go(); },
  "voice.speak"(a) { parts(); if (T.on && now?.held !== false) player.quiet(a.say); player.piece(a); },   // he talks: whatever is still on its way isn't played
  "voice.quiet": (a) => player?.quiet(a.say),
};
export function onVoice(name, a) { ON[name]?.(a); }

/** "Listen": how this voice sounds. */
export async function sample(name, speed) { parts(); player.quiet(); T.trying = name; const r = await tell("voice.sample", { name, speed }); if (r.ok === false) { if (T.trying === name) T.trying = ""; if (r.t) toast(r.t); } }

// ---------- the page
function stopAll() { if (now && keep(open.get(now.id), T.t)) kept = Date.now(); clearInterval(watching); for (const o of open.values()) clearTimeout(o.timer); open.clear(); if (now) { const s = now; now = null; s.over = true; s.heard?.then((m) => m.close(), () => {}); } T.id = ""; T.on = false; noList(T.list.length > 0 && S.linked); show(); shut(); player?.quiet(); }
/** The frame: may the microphone open, and is there something Esc would stop. */
let says = "", asks = false, nth = 0;                                                     // what macOS says about the microphone, and that its question is open
async function may(on) { const n = ++nth, t = S.os === "mac" && setTimeout(() => n === nth && (asks = true), 400), r = await frame()?.call("win.mic", { on, busy: !!(T.on || T.wait || T.speaks || T.list.length) }); clearTimeout(t); if (n !== nth) return; asks = false; if (r?.mic) says = r.mic; }
export function startVoice() {
  watch([() => S.ready && S.linked, () => S.voice.on && ["start", "ready"].includes(S.voice.state)], ([up1, on]) => { if (up1) { may(on); if (on) { parts(); mic.warm().catch(() => {}); } } }, { immediate: true });
  watch([() => S.voice.on, () => S.voice.state, () => S.linked], ([on, state, linked], was) => {
    const lost = was[1] === "ready" && was[2] && !(on && state === "ready" && linked), talked = !!(now || T.wait || Date.now() - unheard < 1000 || Date.now() - kept < 1000), spoke = !!T.speaks;      // the host ends his sentence first, then says why
    if (lost) { stopAll(); if (on && state !== "bad" && (talked || spoke)) note(`Voice had to start again. ${!talked ? "The answer is on the screen." : Date.now() - kept < 1000 ? "What you said is in the box." : "Please say it once more."}`, { bad: true }); }
    if (on && state === "bad" && (talked || spoke || asked)) note(S.voice.t || "Voice stopped.", { bad: true, ms: 0, button: "Try again", run: turnOn });
    if (on && state === "ready" && asked) { asked = false; if (S.menu === "talk") S.menu = null; S.focusBox++; if (boxed.value) note(S.voice.how === "tap" ? `Press ${talkKey.value} and talk.` : `Hold ${talkKey.value} and talk, or tap it to keep talking.`, { ms: 12000, id: "hold" }); }
  });
  watch(() => S.voice.aloud, (on) => { if (!on && T.speaks) hush(); });
  watch(() => S.win.focused, (on) => { if (!on) { k = back = false; again_ = now ? !now.held : false; const back_ = again_; stopped(); again_ = back_; } else if (again_ && !now) { again_ = false; if (S.voice.on && S.voice.state === "ready" && !S.dialog) begin(false, false); } });
  watch([() => S.chatId, () => S.projectId], () => { if (now && !now.held) tell("voice.at", { ...(S.chatId ? { chat: S.chatId } : {}), ...(S.projectId ? { project: S.projectId } : {}) }); });
  watch(() => T.on && !boxed.value && !S.quick && !S.dialog && !!(T.hold || T.t), (on) => on && (S.quick = { talk: true }));      // he goes to a page without a box while he talks: his words are seen there too
  watch(() => !!(T.on || T.wait || T.speaks || T.list.length), () => { if (S.ready && S.linked && S.voice.on) may(true); });
  watch(() => S.quick, (q, was) => { if (was?.talk && !q) { if (S.note?.ask && !boxed.value) { S.note = null; clearTimeout(gone); tell("voice.pick", { id: "", n: 0 }); } if (S.note?.button) S.note = null; if (now?.held || T.list.length) esc(); } });      // he closed the box
  let first = true; watch(() => S.ready, (on) => { if (on && first) { first = false; if (S.voice.on) { tell("voice.hush"); tell("voice.pick", { id: "", n: 0 }); } } });       // what the page before this one began to play is over, and so are its numbers
  addEventListener("pagehide", () => { if (now) { tell("voice.end", { id: now.id, drop: true }); } if (T.speaks) tell("voice.hush"); });
  // a headset that is unplugged: the rest would come out of the loudspeaker, in front of everybody
  let outs = 0; const count = async () => { const n = ((await navigator.mediaDevices?.enumerateDevices().catch(() => [])) || []).filter((d) => d.kind === "audiooutput").length; if (n < outs && T.speaks) hush(); outs = n; };
  watch(() => T.speaks, (on) => on && count()); navigator.mediaDevices?.addEventListener?.("devicechange", count);
}
