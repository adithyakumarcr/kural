// Talking to Kural. Voice is off until he turns it on; then: hold Alt K, or press the microphone. Owner: composer
// S.voice: on | loading 0..100 while it is fetched once | have: it is on this computer | denied: the system does not let Kural listen
// S.line: listening = the microphone is open. who "you" + text = the words he says; they appear in the chat box (or in the Ctrl P box on a page without one)
import { computed } from "vue"; import { S, alt, chat, files } from "./store.js"; import * as A from "./actions.js"; import { host } from "./host.js"; import { phrases } from "../data/try.js";
export const talkKey = computed(() => `${alt.value} K`);
export const talking = computed(() => S.line.listening || (S.line.who === "you" && !!S.line.text));

/** The switch: voice comes once from the net (1 GB), then it is on. The demo takes 3 seconds for it. */
export async function turnOnVoice() {
  if (S.voice.on || S.voice.loading) return; if (!S.voice.have) { S.voice.loading = 2; while (S.voice.loading && S.voice.loading < 100) { await A.sleep(100); if (S.voice.loading) S.voice.loading = Math.min(100, S.voice.loading + 3.4); } if (!S.voice.loading) return; }
  S.voice.loading = 0; S.voice.have = true; if (S.menu === "talk") { S.menu = null; S.line.focus = Math.random(); } A.voice(true); A.lineNote(`Hold ${talkKey.value} and talk.`, { ms: 12000, id: "hold" });
}
export const stopLoading = () => { S.voice.loading = 0; };
export const loaded = computed(() => `${Math.round(S.voice.loading || 0) * 10} MB of 1 GB`);

const notAllowed = () => { S.menu = null; S.note = { now: true, tone: "wait", text: "Kural may not use the microphone.", button: "Open system settings", run: () => { S.voice.denied = false; S.note = null; } }; if (!host.value) A.toast(S.note.text); };
export function listen() {
  if (!S.voice.on) return; if (S.voice.denied) return notAllowed(); if (S.note?.id === "hold") S.note = null;
  A.hush(); if (!host.value) S.line.pop = true; Object.assign(S.line, { who: "idle", text: "", soft: "", choices: [], listening: true }); S.menu = "say"; S.line.focus = Math.random();
}
// let go of the key: Kural stops listening. The example sentences of the demo stay until he clicks one or looks elsewhere
export function stopListen(all) { S.line.listening = false; if (all && S.menu === "say") S.menu = null; }
/** A press on the microphone. */
export function mic() { if (!S.voice.on) { S.menu = S.menu === "talk" ? null : "talk"; return; } S.line.listening || S.menu === "say" ? stopListen(true) : listen(); }
/** The words arrive one by one. In an empty box they go out at once; behind a half written sentence they only join it. */
export async function speak(t) {
  const c = chat.value, quick = !host.value || S.line.pop, half = !quick && c.draft.text.trim(); S.menu = null; S.line.listening = false; const ok = await A.hear(t); Object.assign(S.line, { who: "idle", text: "" }); if (!ok) return; A.tick("voice");
  if (half) { c.draft.text = `${c.draft.text.trimEnd()} ${t}`; S.line.focus = Math.random(); return; } if (quick) { S.line.pop = false; if (S.page !== "chat" && S.page !== "code") A.go("chat"); return A.send(chat.value, t, [], { by: "voice" }); }
  const chips = c.draft.chips; c.draft.chips = []; A.send(c, t, chips, { by: "voice" });
}
/** What he could say here: the demo has no microphone, so he clicks one of them. */
export const demoLines = () => [...new Set([...phrases(), "What needs me?", "Go to chat", "Open preflow and go to line 28", "Make it light"])].slice(0, 4);
