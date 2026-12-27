// Which keys answer a question of the editor (views/Asked.vue), and a box whose button starts a download or can't be undone (Dialogs.vue, Talk.vue).
/** It came while he typed: that key wasn't meant for it. Nor is one he still holds. One that came by itself has the keyboard, but on no button: Enter and
 *  the space bar mean nothing until he has turned to it (his), with Tab, an arrow or the mouse. Esc only puts it away. */
export const meant = (e, ms, his) => !["Enter", " ", "Escape"].includes(e.key) || (!e.repeat && ms >= 300 && (his || e.key === "Escape"));
/** A menu or a box is closed: whether the keyboard goes into the chat box. at: what has it now; from: the button he pressed
 *  while he was writing. It never stays on the button that opened it: his next words would be lost, and a space would press it again. */
export const intoBox = (at, from) => !at || at === document.body || (at.matches("button") && !!(at === from || at.closest("[data-box]")));
