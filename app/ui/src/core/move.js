// Coming from Kural 1.x (state.import, from host/import) for the page: when the wizard (views/Bring.vue) is there, and its words.
// It raises itself once, at the first start with something of 1.x; Settings, the menu and Welcome have it while something is still to do.
import { watch } from "vue"; import { S, asked } from "./store.js"; import * as A from "./actions.js";

export const many = (n, one, more) => (n === 1 ? one : more.replace("#", n));
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0] || "");
/** "cell-api, cell-panel and 3 more" */
export const some = (l, n = 3) => and(l.length > n + 1 ? [...l.slice(0, n), `${l.length - n} more`] : l);
export const NAME = { chats: "Chats", settings: "Editor settings and keys", extensions: "Extensions", devices: "Computers", roles: "Roles" };
/** "212 chats", for what came along. */
export const COUNT = { chats: ["1 chat", "# chats"], settings: ["1 setting or key", "# settings and keys"], texts: ["1 shortcut for messages", "# shortcuts for messages"], extensions: ["1 extension", "# extensions"], devices: ["1 computer", "# computers"], roles: ["1 role", "# roles"] };

/** What can be brought over, each with a tick. f: the answer of import.look. off: it is there and can't be read. */
export function rowsOf(f) {
  if (!f?.have) return []; const n = f.fresh || {}, no = f.unread || {}, from = f.folders.filter((x) => x.fresh), dirs = from.filter((x) => x.dir).length, out = [], add = (id, t, s, off) => out.push({ id, t, s, ...(off ? { off } : {}) });
  if (n.chats) add("chats", `${many(n.chats, n.chats < f.chats ? "1 new chat" : "1 chat", n.chats < f.chats ? "# new chats" : "# chats")}${!dirs ? "" : many(dirs, " of 1 project", " of # projects")}`, `${some(from.map((x) => x.name))}${no.chats ? ". More are there but can’t be read" : ""}`);
  else if (no.chats) add("chats", "Chats", "They are there but can’t be read", true);
  const bad = and([no.settings && "settings", no.keys && "keys"].filter(Boolean));
  if (n.settings) add("settings", and([f.settings && many(f.settings, "1 setting", "# settings"), f.keys && many(f.keys, "1 keyboard shortcut", "# keyboard shortcuts"), f.texts && many(f.texts, "1 shortcut for messages", "# shortcuts for messages")].filter(Boolean)), `Of the editor. What you have set in Kural 2 stays.${bad ? ` The ${bad} can’t be read.` : ""}`);
  else if (bad && !f.done) add("settings", NAME.settings, `The ${bad} are there but can’t be read`, true);
  if (n.extensions) add("extensions", many(n.extensions, "1 extension", "# extensions"), n.extensions === f.extensions.length ? some(f.extensions) : "");
  else if (no.extensions && !f.done) add("extensions", "Extensions", "Their list is there but can’t be read", true);
  if (n.devices) add("devices", many(n.devices, "1 computer", "# computers"), `${some(f.devices)}. ${n.devices === 1 ? "It wants its" : "Each wants its"} password once more.`);
  else if (no.database && !f.done) add("devices", "Computers", "The database of Kural 1.3, where they stand, can’t be read", true);
  if (n.roles) add("roles", many(n.roles, "1 role of your own", "# roles of your own"), `${some(f.roles)}. ${n.roles === 1 ? "It was a preference" : "They were preferences"} in Kural 1.3.`);
  return out;
}
/** How far the run is, 0 to 100. Chats and extensions are what takes the time. */
const LONG = { chats: 6, extensions: 3 }, long = (l) => l.reduce((n, w) => n + (LONG[w] || 1), 0);
export const percent = (i) => { if (i?.state !== "run") return 0; const at = Math.max(0, i.all.indexOf(i.what)); return Math.min(99, Math.round((100 * (long(i.all.slice(0, at)) + (i.of ? i.n / i.of : 0) * long([i.what]))) / long(i.all))); };
/** What still needs him: a computer that has its password by now doesn't. */
export const isDone = (h) => (h.k === "device" ? S.devices.find((d) => d.id === h.id)?.state !== "setup" : h.k === "ai" ? S.ais?.[h.id]?.state === "ok" : false);
/** (An AI he had in 1.3 is an offer, not a need.) */
export const needs = () => (S.import?.hands || []).filter((h) => h.k !== "ai" && !isDone(h));

export const open = () => { S.menu = null; S.quick = null; S.dialog = { name: "move" }; };
/** Esc, "Not now", "Done", or on with it in the background: what it means says where he is in it. */
export function shut() {
  const s = S.import?.state; back = false; S.dialog = null;
  if (s === "new") { S.import = { ...S.import, state: "later", raise: false }; A.call("import.do", { what: "later" }); }
  else if (s === "done") { S.import = { ...S.import, raise: false }; A.call("import.do", { what: "done" }); }
}
/** A button of something that needs him. Settings opens for it; when he leaves them, the rest is shown again. */
export function help(h) {
  if (h.k === "again") return A.act("import.run", { what: [h.what] });
  S.import = { ...S.import, raise: false }; back = true;
  if (h.k === "device") { A.settingsPage("Devices"); S.addComputer = h.id; } else A.settingsPage("AI");
}
let back = false;
export function startMove() {
  watch(() => [S.ready, S.import?.raise, S.dialog, asked.value, S.leaving], () => { if (S.ready && S.import?.raise && !S.dialog && !asked.value && !S.leaving) open(); });      // anything that closed it without an answer (a project opens) brings it back
  watch(() => S.page, (p, was) => { if (was !== "settings" || !back) return; back = false; if (S.import?.state === "done") needs().length ? S.dialog || open() : shut(); });
  // it went on in the background: he hears that it is over
  watch(() => S.import?.state, (s, was) => { if (s !== "done" || was !== "run" || S.dialog?.name === "move") return; const n = needs().length; A.toast(`Kural 1.3 is brought over.${n ? ` ${many(n, "1 thing needs", "# things need")} you.` : ""}`, open, "Show"); });
}
