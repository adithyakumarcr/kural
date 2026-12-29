// What spoken words may do in the page ("voice.do"). The names here are for words Kural knows by itself; everything else is what is on the
// screen: "list" says what he could click now (buttons, rows, the entries of closed menus), "act" clicks one of them. So a new button or menu
// can be reached by voice without a line here. The host asks him back before anything that deletes, commits or runs (host/voice/act.js).
// A card for a machine is not in the list, and a click would not send it either: it wants a key held by a person (views/chat/Robot.vue).
import { BOARD } from "../../../protocol/messages.mjs"; import { S, chat, near, floats, asked } from "../core/store.js";
import { go, back, openChat, openProject, settingsPage, setLook, theme, stop, review, newChat, toBox, setDraft, send, stepTab, closeTab, splitTab, closeProject, clearChats, listed, undoFiles, redoFiles, leftOf, toast, shutAsk, trustSeen, rowsOf } from "../core/actions.js";
import { chatAs, roleOf } from "../core/roles.js"; import { toRules } from "../core/rules.js"; import { used } from "../core/mentions.js"; import { withTyped, open as openPlace } from "../core/shortcuts.js";
import { tabs } from "../core/panes.js";
import { run } from "../core/keys.js";
import { openFileOf } from "../core/here.js"; import { inWin } from "../core/native.js";
import { MENUS } from "../kit/menus.js";

const PAGES = ["Look", "AI", "Roles", "Skills", "Shortcuts", "Connectors", "Plugins", "Voice", "General"], MOST = 400;
// not by voice at all: a card for a machine, what says which computers move something, voice mode's own button. Nor as something on the screen: the
// answers of a permission card ("Read", "Open", "Change it"). They go through act.js, which says what it is about and wants a clear yes
const NOT = '.ro,.vm,[data-voice="no"],[inert],[aria-hidden="true"]', CLICK = 'button,a[href],summary,input[type="checkbox"],input[type="radio"],[role="button"],[role="tab"],[role="option"],[role="switch"],[role="menuitem"],[role="treeitem"]';
// nothing lies over it: at its top, its middle and its bottom one finds the card itself
const uncovered = (el, r) => [r.top + 2, (r.top + r.bottom) / 2, r.bottom - 2].every((y) => el.contains(document.elementFromPoint(r.left + 6, y)));
const words = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 90), seen = (el) => el.isConnected && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
const name = (el) => words(el.getAttribute("aria-label") || (el.labels?.[0]?.innerText ?? "") || el.innerText || el.title);
let list = [];
const DEVICE = () => S.dialog?.name === "moves" || (S.page === "settings" && S.settingsPage === "Devices");
/** What he could click now; off: it is there but can't be used now. A dialog lies over everything else: then only what is in it. */
function screen() {
  list = []; if (DEVICE()) return []; const root = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].filter((d) => seen(d) && !d.closest(NOT)).at(-1), over = S.dialog && root ? root : document.body, had = new Set();
  const add = (t, f, el, off) => { if (!t || list.length >= MOST || (!el && had.has(t))) return; had.add(t); list.push({ t, f, el, off: !!off }); };
  for (const el of over.querySelectorAll(CLICK)) { if (el.closest(NOT) || !seen(el)) continue; const on = el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked") ?? el.getAttribute("aria-selected"); add(name(el) + (on === "true" ? " (on)" : ""), () => el.click(), el, el.disabled); }
  for (const m of MENUS) { const { title, items, root: r } = m(); if (!r || !over.contains(r) || r.closest(NOT) || !seen(r)) continue; for (const x of items) if (x?.t && x.run) add(words(`${title}: ${x.t}`), () => { S.menu = null; x.run(); }, null, x.off); }
  return list.map((x, id) => ({ id, t: x.t, ...(x.off ? { off: true } : {}) }));
}
const box = () => (S.page === "chat" || S.page === "code" ? near.value : null);

const inChat = () => S.page === "chat" || (S.page === "code" && !S.hid && S.codeTab === "chat"), step = (d) => { if (S.page !== "code") go("chat"); if (!S.projectId || tabs(rowsOf(S.projectId)).length < 2) return { no: "No other chat is open here." }; stepTab(d); };
/** What has no key of its own (core/keys.js). -> nothing: done, {t}: done, and this is what it was, {no}: why not. */
const MORE = {
  /** The changes or the preview beside the chat, only when he says close: a mere "no" leaves them. */
  side() {
    if (S.page === "code" && !S.hid && S.codeTab && S.codeTab !== "chat") { const t = S.codeTab === "changes" ? "The changes are closed." : "The preview is closed."; S.codeTab = "chat"; return { t }; }
    if (S.page !== "chat" || !S.right) return { no: "Nothing is open." }; const t = S.right === "changes" ? "The changes are closed." : "The preview is closed."; S.right = null; S.wide = false; return { t }; },
  /** One step back, as Esc does it: what lies over the page. Nothing there: {no}. */
  shut() {
    if (S.quick && !S.quick.talk) { S.quick = null; return { t: "The search is closed." }; } if (S.menu) { S.menu = null; return { t: "The menu is closed." }; }
    if (S.dialog) { if (S.dialog.name === "trust") trustSeen(S.dialog.project); S.dialog = null; return { t: "Closed. Nothing was done." }; }
    if (asked.value) { const q = asked.value; if (q.ask.stay) return { no: "This question needs an answer." }; shutAsk(q); return { t: "Closed. Nothing was done." }; }
    if (S.list) { S.list = false; return { t: "The list is closed." }; } if (floats(S.page)) { const t = S.page === "settings" ? "The settings are closed." : "Manage project is closed."; back(); return { t }; } return { no: "Nothing is open." };
  },
  projects() { S.menu = "project"; }, manage: () => go("project"), rules: () => toRules(), closeProject: () => { if (!S.projectId) return { no: "No project is open." }; closeProject(); },
  nextChat: () => step(1), prevChat: () => step(-1), closeChat: () => { if (!S.chatId) return { no: "No chat is open." }; closeTab(); }, splitChatRight: () => { go("chat"); splitTab("right"); }, splitChatDown: () => { go("chat"); splitTab("down"); },
  /** Manage project's own question. His yes, spoken or on its button, is the same one. */
  clearChats() { const id = S.projectId; if (!id) return { no: "No project is open." }; if (!listed(id).length) return { no: "There are no chats in this project." }; S.dialog = { name: "clear", project: id }; return { t: S.projects.find((p) => p.id === id)?.name || "" }; },
  clearYes() { const d = S.dialog; if (d?.name !== "clear") return { no: "The question is closed." }; S.dialog = null; clearChats(d.project); },
  async undoAll() {
    const c = chat.value; if (!c?.id) return { no: "Open the chat first whose changes you mean." }; const r = await undoFiles(c, {}); if (r.why === "ask") { review(c.id); return { no: r.t }; } if (r.ok === false) return { no: r.t || "That didn’t work." };
    if (r.left?.length) return { no: leftOf(r) }; if (!r.files?.length) return { no: "Nothing is changed in this chat any more." }; const t = `${r.files.length} ${r.files.length === 1 ? "file is" : "files are"} as before.`; toast(t, () => redoFiles(c, {})); return { t: "The changes are undone." };
  },
  /** Is the card that waits on the screen, the only one, all of it? Scrolled away it lies behind the box or the tabs, and still inside the window. */
  sees() { const l = [...document.querySelectorAll(".asks")].filter(seen), r = l[0] && inWin(l[0]); return l.length === 1 && inChat() && !floats(S.page) && !S.menu && chat.value?.status === "ask" && r.top >= 0 && r.bottom <= innerHeight && uncovered(l[0], r) ? { t: "yes" } : { no: "" }; },
};
export const DOES = {
  chat: ({ id }) => { id && S.chats[id] ? openChat(id, "chat") : go("chat"); },
  code: () => go("code"),
  ...(BOARD ? { board: () => go("board") } : {}),
  settings: ({ page }) => settingsPage(PAGES.find((p) => p.toLowerCase() === String(page || "").toLowerCase()) || "Look"),
  project: ({ id }) => { id && S.projects.some((p) => p.id === id) ? openProject(id) : go("project"); },
  back: () => back(),
  theme: ({ mode }) => { setLook({ mode: ["dark", "light", "system"].includes(mode) ? mode : theme() === "dark" ? "light" : "dark" }); },
  changes: ({ id }) => { review(id && S.chats[id] ? id : S.chatId); },
  stop: ({ id }) => { const c = id ? S.open[id] : chat.value; if (c?.id && c.status !== "idle") stop(c); },
  new: ({ role } = {}) => { if (!S.projectId) return { no: "Open a project first." }; if (role) { if (!roleOf(role)) return { no: "This role is not there any more." }; chatAs(role); return S.dialog?.name === "role" ? { t: "This role comes from the project. Read it first." } : undefined; } if (S.page !== "code") go("chat"); newChat().then(toBox); },
  key: ({ name }) => (Object.hasOwn(MORE, name) ? MORE[name]() : run(name)),
  list: () => screen(),
  act: ({ id, t }) => { const x = list[id]; if (!x || x.t !== t || x.off || DEVICE() || (x.el && (!seen(x.el) || x.el.disabled || x.el.closest(NOT)))) return false; x.f(); },
  /** What fills most of the page: the chat, the changes, a page of the settings. */
  scroll({ to }) {
    const size = (e) => e.clientHeight * e.clientWidth, el = [...document.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 8 && /auto|scroll/.test(getComputedStyle(e).overflowY) && seen(e) && !e.closest("[inert]")).sort((a, b) => size(b) - size(a))[0]; if (!el) return false;
    el.scrollTo({ top: to === "top" ? 0 : to === "end" ? el.scrollHeight : el.scrollTop + (to === "up" ? -0.7 : 0.7) * el.clientHeight, behavior: "smooth" });
  },
  /** Work they gave away while talking: a message in the chat it belongs to, a new one when none is open. What stands in the box stays there. */
  async job({ t, id }) {
    const c = id ? S.open[id] : near.value, text = String(t || "").trim(); if (!c || !text) return false;
    if (!inChat() || (S.narrow && S.right && c.id === near.value?.id)) {      // (they went on to another chat meanwhile: they stay there)
      S.quick = null; if (S.page === "code" && (!c.id || c.id === near.value?.id)) { S.hid = false; S.codeTab = "chat"; } else if (c.id) await openChat(c.id, S.page === "code" ? "code" : "chat"); else go("chat"); if (S.narrow) S.right = null; }
    const file = S.page === "code" && openFileOf(c), had = c.draft, r = await send(c, text, file ? [file] : [], { by: "voice", ...(c.id ? { keep: true } : {}) }); if (!c.id && near.value && had.text) setDraft(near.value, had.text, had.chips); return r?.ok === false ? { no: r.t || "" } : { id: c.id || near.value?.id || "" };
  },
  /** As Enter in the box does it (core/Composer.vue): with the shortcuts he only typed, and without what isn't named any more. */
  send() {
    const c = box(); if (!c) return false; const t = c.draft.text.trim(), all = used(t, withTyped(t, c.draft.chips, S.shortcuts.list)), empty = openPlace(all), file = S.page === "code" && openFileOf(c); if (!t && !all.length) return false;
    if (empty) return { no: `/${empty.t} has a place to fill in first.` }; send(c, t, file ? [...all, file] : all, { by: "voice" });
  },
  /** look: is there anything to clear? */
  clear({ look } = {}) { const c = box(); if (!c) return false; if (look) return c.draft.text.trim() ? true : { no: "There are no words in the box." }; setDraft(c, ""); },
};
const BEHIND = new Set(["list", "act", "stop", "theme", "off", "shut", "clearYes"]);         // what goes on while a dialog lies over the page
/** -> what it says, or false: that was not possible. */
export function doIt(name, args) {
  if (!Object.hasOwn(DOES, name) || (S.dialog && !BEHIND.has(name === "key" ? args?.name : name))) return S.dialog ? { no: "Close the question on the screen first." } : false;
  return DOES[name](args || {}) ?? true;
}
