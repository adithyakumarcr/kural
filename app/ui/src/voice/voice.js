// Voice mode: the one way to talk to Kural. A click (or Alt K) begins a conversation, a click, Alt K or Esc ends it. In between the microphone
// is open: their silence ends a sentence, Kural answers aloud, and they may speak over it (the first sound makes it quieter, words stop it, a cough
// doesn't). The host understands and answers (host/voice); what belongs to the page is done in does.js. While Kural's window is not in front the
// microphone is closed: it says "Paused", what it was asked is still answered, and it listens again when they are back.
// Nothing here can move a machine: see does.js.
import { computed, watch } from "vue";
import { S, chat, floats, near, project } from "../core/store.js";
import { call, frame, toast, settingsPage, toBox } from "../core/actions.js";
import { doIt } from "./does.js"; import { inPlaces } from "../core/spot.js";
import { createMic } from "./mic.js";
import { createPlayer } from "./player.js";

/** A conversation without a word ends after this. work: while something they asked for is still being done. */
export const LIMIT = { quiet: 5 * 60000, work: 30 * 60000 };
const ASK = 30000, SILENCE = 40, T = S.talk;
const tell = async (name, args) => { if (!name.startsWith("voice.")) throw new Error(name); return (await call(name, args)) || { ok: false }; };   // only ever the messages of the voice
export const talkKey = computed(() => (S.os === "mac" ? "⌥K" : "Alt K"));
export const ready = computed(() => S.voice.on && S.voice.state === "ready");
export const loading = computed(() => S.voice.state === "load");
/** What the button says: one word for what happens now. */
export const doing = computed(() => (!T.on ? "" : T.speaks && !T.over ? "Speaking" : T.thinks && !T.t ? "Thinking" : S.win.focused ? "Listening" : "Paused"));
const size = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(/\.0$/, "")} GB` : `${Math.round(n / 1e6)} MB`);
export const loaded = computed(() => (S.voice.total ? `${size(S.voice.got)} of ${size(S.voice.total)}` : `${Math.round(S.voice.load)} %`));
export const filesSize = computed(() => (S.voice.total ? size(S.voice.total) : "1 GB"));
/** The chat box is on the screen: it shows the conversation. Elsewhere the title bar does, and what must be read comes as a small message or in the Ctrl P box.
 *  A chat that is only just opened ("New chat as a critic") has its box in a moment: what was said waits for it. */
export const boxed = computed(() => S.page !== "settings" && !S.quick && !project.value.none && (!!near.value || !!S.chats[S.chatId]) && ((S.page === "chat" && !(S.narrow && S.right)) || (S.page === "code" && !S.hid && S.codeTab === "chat")));

export let mic, player;
export const theMic = () => (parts(), mic);
/** The tests give their own. */
export function use(m, p) { mic = m; player = p; }
const parts = () => { if (!mic) use(createMic({ asking: () => asks }), createPlayer({ played: (say, n) => tell("voice.played", { say, n }), onPart, onChange: (say) => { T.speaks = say; if (!say) T.trying = ""; }, onBlocked: () => { tell("voice.hush"); note("This computer played no sound."); } })); };

// ---------- one short line: above the chat box, or a small message where there is no box
let gone = 0, mine = 0, put = 0;                                                        // mine: the small message of voice on the screen. put: when the last line came
/** What was said about the sentence before goes. A question stays until it is answered, and what has a button too. */
const old = () => { if (S.note && !S.note.ask && !S.note.button) { clearTimeout(gone); S.note = null; } if (S.toast?.n === mine) S.toast = null; };
/** Nobody answered: the question goes from the screen, and the host forgets it at the same moment. Not while he is talking. */
const late = (n) => { if (S.note !== n) return; if (T.t || T.speaks) return void (gone = setTimeout(late, 1000, n)); note("No answer. Nothing was done."); tell("voice.pick", { id: "late", n: 0 }); };
export function note(text, { ms = 6000, bad = false, id = "", button, run, ask = false } = {}) {
  clearTimeout(gone); S.note = null; old(); if (!text) return; T.cap = ""; put = performance.now(); text = inPlaces(text);      // he reads "L12", and hears "line 12"
  if (!boxed.value && !button && (!ask || S.dialog)) { if (S.quick?.talk) S.quick = null; if (!ask) { toast(text); mine = S.toast?.n; return; } }
  if (!boxed.value && !S.dialog) S.quick ||= { talk: true };
  const n = (S.note = { text, id, tone: bad ? "bad" : "", ask, button, run: run && (() => { S.note = null; run(); }) });
  if (ask) gone = setTimeout(late, ASK, S.note); else if (ms) gone = setTimeout(() => { if (S.note?.text === n.text) S.note = null; }, ms);
}
const PAGE = { button: "Voice settings", run: () => { S.quick = null; settingsPage("Voice"); } };
const TROUBLE = {
  no: ["Kural may not use the microphone. The system’s settings decide that.", {}], none: ["There is no microphone.", PAGE],
  busy: ["The microphone doesn’t answer. Another program may be using it.", PAGE], gone: ["The microphone was unplugged.", PAGE], mute: ["No sound comes from this microphone.", PAGE],
};
// After one No macOS never asks again, and a Yes in its settings counts from the next start on
const DENIED = ["macOS doesn’t let Kural use the microphone. Allow it in System Settings, Privacy & Security, Microphone, then start Kural again.", { button: "Open System Settings", run: () => frame()?.call("app.open", { what: "mic" }) }];
const troubleOf = (why) => (why === "no" && S.os === "mac" ? DENIED : TROUBLE[why] || TROUBLE.busy);
export const micTrouble = (why) => troubleOf(why)[0];
/** What helps besides trying again: {button, run}, or null. */
export const micHelp = (why) => (why === "no" && S.os === "mac" ? DENIED[1] : null);
const trouble = (why) => { const [t, o] = troubleOf(why); note(t, { bad: true, ms: 0, ...(o.button ? o : { button: "Try again", run: begin }) }); };

// ---------- the files
let asked = false;                                                             // they fetched it here: say once that it is there
/** Fetch the files, or start it again after it failed. */
export async function turnOn() { T.err = ""; asked = true; const r = await tell("voice.set", { set: { on: true } }); if (r.ok === false) { asked = T.begins = false; T.err = r.t || "Voice mode didn’t start."; } }
export const cancelLoad = () => { asked = false; return tell("voice.cancel"); };
export const removeFiles = () => tell("voice.remove");
export function set(o) { Object.assign(S.voice, o); return tell("voice.set", { set: o }); }

// ---------- the conversation
let now = null, watching = 0;                                                  // now: {id, said: when somebody last said something, n: pieces of sound, size: how long one is, heard: the open microphone, over}

/** The button and its key. */
export function toggle() {
  if (now) return end(); if (S.dialog) return; const v = S.voice;
  if (v.on && v.state === "ready") return begin();
  if (T.begins) return (T.begins = false);
  if (v.have && /^(off|start)$/.test(v.state)) { T.begins = true; S.menu = null; if (v.state === "off") turnOn(); return; }      // the files are there: it begins by itself in a moment
  if (boxed.value) S.menu = S.menu === "talk" ? null : "talk"; else note(v.state === "load" ? `Voice mode: ${loaded.value} is here.` : v.state === "bad" ? v.t || "Voice mode stopped." : `Voice mode needs about ${filesSize.value} once.`, { ms: 9000, ...PAGE });
}
async function begin() {
  T.begins = false; if (now || S.dialog) return; if (S.quick) S.quick = null;
  if (asks) return note("macOS asks whether Kural may use the microphone. Answer it first.");
  if (/^(denied|restricted)$/.test(says)) { may(true); return trouble("no"); }                             // (asked anew: they may have changed it)
  parts(); player.quiet(); note(""); S.menu = null; const s = (now = { id: "v-" + Math.random().toString(36).slice(2), said: performance.now(), n: 0, size: 1024, heard: null, over: false });
  clear(); T.id = s.id; T.on = true;
  tell("voice.start", { id: s.id, ...place() }).then((r) => { if (r.ok === false && now === s) { drop(s); note(r.t || "Voice mode didn’t start.", { bad: true }); } });
  if (S.win.focused) listen(s);
  clearInterval(watching); watching = setInterval(() => { if (now !== s) return clearInterval(watching); const works = !!chat.value && chat.value.status !== "idle"; if (performance.now() - s.said > (works ? LIMIT.work : LIMIT.quiet)) { end(); note(works ? "Voice mode ended: nobody said anything for half an hour." : "Voice mode ended after five quiet minutes.", { ms: 0, button: "Start again", run: begin }); } else count(); }, Math.min(1000, LIMIT.quiet / 4));
}
// A headset that is unplugged: the rest would come out of the loudspeaker, in front of everybody. The last microphone that is unplugged: Linux says nothing, it only gets silent.
let outs = 0, ins = 0;
async function count() {
  const l = await navigator.mediaDevices?.enumerateDevices?.().catch(() => null); if (!l?.length) return; const of = (k) => l.filter((d) => d.kind === k).length, n = of("audiooutput"), m = of("audioinput");
  if (n < outs && T.speaks) hush(); outs = n; if (!m && ins && now?.heard) { end(); trouble("gone"); } ins = m;
}
const place = () => ({ ...(chat.value?.id ? { chat: chat.value.id } : {}), ...(S.projectId ? { project: S.projectId } : {}) });
const clear = () => { T.t = ""; T.cap = ""; thought(); T.over = false; T.level = 0; };
/** The microphone opens. Silent from the start: said after 3 s, as a headset needs a moment before it sends anything, and taken back when a sound comes after all. */
function listen(s) {
  let mute = null, sound = false, n = 0; const h = (s.heard = mic.open({ id: S.voice.mic, player, onGone: () => { if (now === s) { end(); trouble("gone"); } },
    onLevel: (v) => { if (now !== s) return; T.level = v; if (T.speaks) s.said = performance.now(); },
    onPiece: (pcm) => { if (s.over) return; s.size = pcm.length || s.size; tell("voice.sound", { id: s.id, n: s.n++, pcm }); if (++n > 93 && !sound && n % 16 === 0) h.then((m) => { if (now !== s) return; if (m.peak()) { sound = true; if (mute && S.note === mute) { note(""); shut(); } } else if (!mute && !S.note?.ask) { trouble("mute"); mute = S.note; } }, () => {}); } }));
  h.catch((e) => { if (!s.over && s.heard === h) { end(); trouble(e.why); } });
}
/** Another window is in front: the microphone closes. What they were just saying is over, so some silence goes behind it. */
async function deaf(s) { const h = s.heard; s.heard = null; T.level = 0; const m = await h?.catch(() => null); await m?.close(); if (now === s && m && !s.heard) for (let i = 0; i < SILENCE; i++) tell("voice.sound", { id: s.id, n: s.n++, pcm: new Int16Array(s.size) }); }
/** It is over: Kural neither listens nor speaks. text: why, when it wasn't they who ended it. True when there was one. */
export function end(text) {
  T.begins = false; const s = now; if (!s) return false; const some = T.list.length || S.note?.ask; if (some) noList(true); if (some || S.note?.button !== "Try again") note(""); drop(s); player.quiet(); if (text) note(text); return true;
}
function drop(s) { if (now === s) now = null; s.over = true; clearInterval(watching); s.heard?.then((m) => m.close(), () => {}); tell("voice.end", { id: s.id }); T.on = false; T.id = ""; clear(); shut(); }
const shut = () => { if (S.quick?.talk && !T.list.length && !S.note?.button && !S.note?.ask) S.quick = null; };
export function hush() { player?.quiet(); T.trying = ""; tell("voice.hush"); }
/** The numbers go away. told: they took them away themselves; the host forgets them too, or a "two" later on would choose something nobody sees. */
const noList = (told) => { if (told) tell("voice.pick", { id: T.pick, n: 0 }); if (T.cap === T.say) T.cap = ""; T.list = []; T.say = ""; T.pick = ""; };
/** One of the numbered choices: by a click, or the keys 1 to 5. */
export function pick(n) { const id = T.pick; if (!T.list.some((x) => x.n === n)) return false; noList(); shut(); picked = id; tell("voice.pick", { id, n }); return true; }
let picked = "";

// ---------- the keyboard in the page. In the editor and the preview the frame hears it (core/keys.js run)
const letter = (e) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code === "KeyK" ? "k" : "");      // on a Mac ⌥K types a sign of its own
export function press(e) {
  const used = () => { e.preventDefault(); e.stopPropagation(); return true; };
  if (e.key === "Escape") return esc() ? used() : false;
  if (T.list.length && /^[1-5]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !S.dialog) return pick(+e.key) && used();
  if (letter(e) !== "k" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.getModifierState?.("AltGraph")) return false;
  if (!e.repeat) toggle(); return used();
}
/** A list over the chat box: the files after an @. */
const lists = () => !!globalThis.document?.querySelector?.('[data-box] [role="listbox"]');
/** What lies over the page goes first, also Settings and Manage project, then the numbers, then the conversation. */
export function esc() { if (S.menu || lists() || S.dialog || (S.quick && !S.quick.talk)) return false; if (T.list.length) { noList(true); shut(); return true; } if (T.begins) { T.begins = false; return true; } return !floats(S.page) && end(); }

// ---------- what the host says
/** Between its first written words and their sound Kural still thinks: "Listening" would flash up there. */
let soon = 0; const SOUND = 3000, thought = (on = false) => { clearTimeout(soon); soon = 0; T.thinks = on; };
const parts_ = new Map();                                                      // "say n" -> the words of this piece, until it sounds
/** This piece begins to sound: its words stand above the box. A question or a note that says the same stays. */
function onPart(say, n) { const key = `${say} ${n}`, t = parts_.get(key); parts_.delete(key); if (!t || !now) return; now.said = performance.now(); if (S.note && (S.note.ask || S.note.button || S.note.text.includes(t))) return; if (S.note) note(""); T.cap = t; }
// In Code the keyboard is in the editor: a "1" would be written into his file, so it comes over to the box.
const numbers = (a) => { note(""); T.cap = ""; T.list = a.list.slice(0, 5).map((x) => (x.sub ? { ...x, sub: inPlaces(x.sub) } : x)); T.say = a.say || "Which one?"; T.pick = a.id; if (!boxed.value) S.quick = { talk: true }; else if (S.page === "code") toBox(); };
const ON = {
  "voice.words"(a) {
    const mine = now?.id === a.id; if (!mine && a.id !== picked) return; if (now) now.said = performance.now();
    if (!a.done) { if (a.t !== T.t) { if (!T.t && performance.now() - put > 1200) old(); T.t = a.t; } return; }
    if (mine) T.t = ""; else picked = "";
    if (a.over) { const s = now; if (s) { now = null; s.over = true; s.heard?.then((m) => m.close(), () => {}); T.on = false; T.id = ""; clear(); } if (a.say) note(a.say, { bad: true, ms: 0, button: "Try again", run: begin }); return shut(); }      // the host ended it
    if (a.what === "pick" && a.list?.length) return numbers(a);
    if (T.list.length && a.what !== "none") noList();                          // the host has dropped it as well. "none": nobody said anything, both keep it
    if (a.what !== "none") { if (a.say || a.what === "bad") note(a.say || "That didn’t work.", { bad: a.what === "bad", ask: a.what === "ask", ms: a.what === "bad" ? 9000 : 5000 }); else note(""); } shut();
  },
  async "voice.do"(a) {
    if (S.quick?.talk && !S.note?.ask && !T.list.length) S.quick = null; let v = false; if (a.name === "off") { v = end(); } else try { v = await doIt(a.name, a.args); } catch { /* the host says that it didn't work */ }
    if (a.r) tell("voice.done", { r: a.r, ok: v !== false, ...(v && v !== true ? { v } : {}) });
  },
  "voice.hears"(a) { if (now?.id !== a.id) return; if (a.on === "yes" && soon) thought(); T.over = a.on === "yes"; if (a.on === "maybe") player.duck(); else if (a.on === "yes") player.pause(); else player.go(); },
  "voice.thinks"(a) { if (now?.id !== a.id) return; thought(a.on); if (a.says && !T.speaks) { T.thinks = true; soon = setTimeout(thought, SOUND); } },
  "voice.speak"(a) { parts(); if (a.t) parts_.set(`${a.say} ${a.n}`, inPlaces(a.t)); if (parts_.size > 200) parts_.clear(); player.piece(a); if (soon && T.speaks) thought(); },
  "voice.quiet": (a) => player?.quiet(a.say),
};
export function onVoice(name, a) { ON[name]?.(a); }

/** "Listen": how this voice sounds. */
export async function sample(name, speed) { parts(); player.quiet(); T.trying = name; const r = await tell("voice.sample", { name, speed }); if (r.ok === false) { if (T.trying === name) T.trying = ""; if (r.t) toast(r.t); } }

// ---------- the page
/** The frame: may the microphone open, and is there something Esc would stop. */
let says = "", asks = false, nth = 0;                                                     // what macOS says about the microphone, and that its question is open
async function may(on) { const n = ++nth, t = S.os === "mac" && setTimeout(() => n === nth && (asks = true), 400), r = await frame()?.call("win.mic", { on, busy: !!(T.on || T.list.length) }); clearTimeout(t); if (n !== nth) return; asks = false; if (r?.mic) says = r.mic; }
export function startVoice() {
  watch([() => S.ready && S.linked, () => S.voice.on && ["start", "ready"].includes(S.voice.state)], ([up1, on]) => { if (up1) { may(on); if (on) { parts(); mic.warm().catch(() => {}); } } }, { immediate: true });
  watch([() => S.voice.on, () => S.voice.state, () => S.linked], ([on, state, linked], was) => {
    if (was[1] === "ready" && was[2] && !(on && state === "ready" && linked)) { const talked = !!now; end(); player?.quiet(); if (talked && on && state !== "bad") note("Voice mode had to stop.", { bad: true, ms: 0, button: "Try again", run: toggle }); if (talked && state === "bad") asked = true; }
    // (also when it never came to be on: the files stopped coming while he worked on something else)
    if (state === "bad" && (asked || T.begins)) { asked = T.begins = false; if (S.menu !== "talk" && !(S.page === "settings" && S.settingsPage === "Voice")) note(S.voice.t || "Voice mode stopped.", { bad: true, ms: 0, button: "Try again", run: () => { T.begins = S.voice.have; turnOn(); } }); }
    if (on && state === "ready") { if (T.begins && S.win.focused) begin(); else if (asked && S.page !== "settings") { if (S.menu === "talk") S.menu = null; note("Voice mode is ready.", { ms: 0, button: "Start", run: begin }); } asked = T.begins = false; }
  });
  watch(() => S.win.focused, (on) => { const s = now; if (!s) return; if (!on) deaf(s); else if (!s.heard) { s.said = performance.now(); listen(s); } });
  watch([() => S.chatId, () => S.projectId], () => { if (now) tell("voice.at", place()); });
  watch(() => !!(T.on || T.list.length), () => { if (S.ready && S.linked && S.voice.on) may(true); });
  watch(() => S.quick, (q, was) => { if (was?.talk && !q) { if (S.note?.ask && !boxed.value) { S.note = null; clearTimeout(gone); tell("voice.pick", { id: "", n: 0 }); } if (S.note?.button) S.note = null; if (T.list.length) noList(true); } });      // they closed the box
  let first = true; watch(() => S.ready, (on) => { if (on && first) { first = false; if (S.voice.on) { tell("voice.hush"); tell("voice.pick", { id: "", n: 0 }); } } });       // what the page before this one began to play is over, and so are its numbers
  addEventListener("pagehide", () => { if (now) tell("voice.end", { id: now.id }); if (T.speaks) tell("voice.hush"); });
  watch(() => T.speaks, (on) => on && count()); navigator.mediaDevices?.addEventListener?.("devicechange", count);
}
