// What the chat box and the Ctrl P box share. Drafts: draft.js. Voice: voice.js. Finding: find.js. Owner: composer
import { computed, nextTick, shallowRef } from "vue"; import { S, chat, code } from "./store.js"; import * as A from "./actions.js"; import { pickKey } from "./intents.js";
export { host } from "./host.js"; export { mic, stopListen, speak, talkKey } from "./voice.js"; import { host } from "./host.js";
export const sent = { t: 0 };                            // when the last message went out
export const inner = shallowRef(null);                    // closes the open @ or / list of the chat box
export const busy = computed(() => chat.value?.status === "run");
/** One of the answers Kural offers (S.line.choices): by number, by click. */
export function pick(i) { const c = S.line.choices[i]; if (!c) return; S.line.choices = []; S.line.pop = false; Object.assign(S.line, { who: "idle", text: "", soft: "" }); if (typeof c[1] === "function") c[1](); else pickKey(c[1]); }
/** The cursor goes into the chat box. On a page without one: to the chat. */
export async function toBox() { S.line.pop = false; if (S.page === "chat" && !host.value) { S.right = null; S.wide = false; } else if (S.page !== "chat" && S.page !== "code") A.go("chat"); await nextTick(); S.line.focus = Math.random(); }
/** After a jump the cursor stands in the code, so the next key works there. */
export function toEditor(n = 0) { const e = [...document.querySelectorAll(".grp .monaco-editor textarea.inputarea,.grp .monaco-editor .native-edit-context")].find((x) => x.checkVisibility?.() ?? x.offsetParent); if (e) e.focus({ preventScroll: true }); if (n < 12 && (!e || document.activeElement !== e || n < 2)) setTimeout(() => S.page === "code" && toEditor(n + 1), 60); }
export const jump = (path, from, to) => { if (A.openFile(path, from, to)) { A.tick("goto"); toEditor(); } };
export const saveOpenFiles = () => { const d = code.value.dirty; if (d) for (const k in d) delete d[k]; };   // Kural and the tests read the files, so what he typed is saved first
/** The chosen row of a list comes into view. Only the list scrolls, never the page around it. */
export function show(l) { const r = l?.querySelector(".row.on"); if (!r) return; const a = l.getBoundingClientRect(), b = r.getBoundingClientRect(), k = a.height / l.offsetHeight || 1; if (b.top < a.top + 4) l.scrollTop -= (a.top - b.top) / k + 28; else if (b.bottom > a.bottom - 4) l.scrollTop += (b.bottom - a.bottom) / k + 5; }
