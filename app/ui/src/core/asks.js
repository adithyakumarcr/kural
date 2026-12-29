// Which keys answer a question of the editor (views/Asked.vue), and a box whose button starts a download or can't be undone (Dialogs.vue, Talk.vue).
/** It came while he typed: that key wasn't meant for it. Nor is one he still holds. One that came by itself has the keyboard, but on no button: Enter and
 *  the space bar mean nothing until he has turned to it (his), with Tab, an arrow or the mouse. Esc only puts it away. */
export const meant = (e, ms, his) => !["Enter", " ", "Escape"].includes(e.key) || (!e.repeat && ms >= 300 && (his || e.key === "Escape"));
/** A menu or a box is closed: whether the keyboard goes into the chat box. at: what has it now; from: the button he pressed
 *  while he was writing. It never stays on the button that opened it: his next words would be lost, and a space would press it again. */
export const intoBox = (at, from) => !at || at === document.body || (at.matches("button") && !!(at === from || at.closest("[data-box]") || (from && at.closest(".cr") && at.closest(".cr") === from.closest(".cr"))));      // (.cr: a line of the chat list, its menu hangs at a button of its own)
/** He types, and the keyboard is on a button or on empty ground of the chat: the words belong into the chat box, from the first letter. right: a panel
 *  beside the chat is open, where letters can mean something (the changes, Design), so on nothing they stay where they are. */
export const strays = (e, at, right) => e.key?.length === 1 && e.key !== " " && !e.defaultPrevented && !e.isComposing && !e.repeat && (!(e.ctrlKey || e.altKey || e.metaKey) || !!e.getModifierState?.("AltGraph"))
  && (!at || at === document.body ? !right : !at.matches("input, textarea, select, [contenteditable]") && !!at.closest(".side, .crow, .cp, .tb"));
/** The second click of a double click that lands on another button than the first (Stop where Send was, a question where Open was): it wasn't meant for that one.
 *  The crosses of tabs slide under the mouse one after the other, there it is meant. -> what listens to the clicks: true, this one doesn't count */
export const slips = () => { let was = null; return (e) => { const b = e.target.closest?.("button, [role=menuitem], a") || null, x = (n) => n?.classList?.contains("x"), slipped = e.detail > 1 && !!b && b !== was && !(x(b) && x(was)); if (!slipped) was = b; return slipped; }; };
