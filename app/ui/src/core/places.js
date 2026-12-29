// What this window remembers of each chat by itself, over a restart too: where he was reading (only when that was not the end), and
// the message of his that he was changing. Both leave with the chat. And of each project which of its apps he looks at in the preview.
const get = (key) => { try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
let soon = 0;
/** The browser writes what a page stores to the disk only after a while: after this it is there at once, also when Kural is ended by force. */
export const down = () => { soon ||= setTimeout(() => { soon = 0; globalThis.window?.kural?.frame?.call("ui.keep"); }, 200); soon.unref?.(); };
const MOST = 300, all = [];
/** A Map in the page's store: the newest MOST keys, written a moment after the last change and before the page goes. */
function stored(key, ms) {
  const m = new Map(Object.entries(get(key))); let t = 0;
  const save = () => { clearTimeout(t); t = 0; while (m.size > MOST) m.delete(m.keys().next().value); try { m.size ? localStorage.setItem(key, JSON.stringify(Object.fromEntries(m))) : localStorage.removeItem(key); down(); } catch { /* no store: it lasts until the window closes */ } };
  const later = () => { t ||= setTimeout(save, ms); t.unref?.(); }; all.push(() => t && save());
  return { get: (k) => m.get(k), set(k, v) { if (v == null && !m.has(k)) return; m.delete(k); if (v != null) m.set(k, v); later(); } };
}
globalThis.addEventListener?.("beforeunload", () => all.forEach((f) => f()));

const at = stored("kural.places", 800), edits = stored("kural.edits", 300), shown = stored("kural.previewApp", 300);
/** Where he was: {k: the block at the top, y: how far below its start}, nothing at the end. Beside the code it is a place of its own (side). */
export const placeOf = (chat, side) => at.get((side ? "s" : "") + chat), putPlace = (chat, side, v) => at.set((side ? "s" : "") + chat, v);
/** The words of messages he changes: {t, chips: the names in them, was: the message as it is, wait}, the one he was in last at the end. */
export const editOf = (chat, item) => edits.get(chat)?.[item] || null;
export const lastEdit = (chat) => Object.entries(edits.get(chat) || {}).at(-1) || null;
export function putEdit(chat, item, v) { const { [item]: _, ...rest } = edits.get(chat) || {}, now = v ? { ...rest, [item]: v } : rest; edits.set(chat, Object.keys(now).length ? now : null); }
/** The chat is deleted, or its messages from there on. */
export const forget = (chat) => { edits.set(chat, null); at.set(chat, null); at.set("s" + chat, null); };
/** The app he chose in the preview of a project. */
export const appPlace = (project) => shown.get(project), putApp = (project, id) => shown.set(project, id);
