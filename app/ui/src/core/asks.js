// Which keys answer a question of the editor (views/Asked.vue).
/** It came while he typed: that key wasn't meant for it. Nor is one he still holds. One that came by itself has the keyboard, but on no button: Enter and
 *  the space bar mean nothing until he has turned to it (his), with Tab, an arrow or the mouse. Esc only puts it away. */
export const meant = (e, ms, his) => !["Enter", " ", "Escape"].includes(e.key) || (!e.repeat && ms >= 300 && (his || e.key === "Escape"));
