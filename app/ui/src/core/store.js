// The page's one state. S = what the host keeps (STATE of protocol/messages.mjs), the chats that are open (S.open, each made by
// protocol/chat.mjs apply() from the host's events) and what only this page knows. Nothing here decides anything the host decides.
import { reactive, computed } from "vue";
import { STATE } from "../../../protocol/messages.mjs";
import { panes } from "./panes.js";

const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), linux = /Linux/.test(navigator.platform || "") && !/Android/.test(navigator.userAgent);

export const fresh = () => ({
  ...STATE(),
  open: {},                 // id -> the whole chat (META + MORE)
  going: {},                // chat -> his messages that the host has not taken yet, because it hangs: [{id, t, chips}]. They show as waiting
  touched: {},              // project -> when something in its files changed (event "changes")
  spares: {},               // project -> the chat box of a project that has no chat yet: the host makes the chat when he sends
  // ---- only the page
  ready: false,             // the host has answered app.hello
  linked: true,             // false while the link to the host is lost
  host: "",                 // why the host can't start, in his words
  os: mac ? "mac" : linux ? "ubuntu" : "win",
  app: !!(typeof window !== "undefined" && window.kural?.frame),   // inside Kural's window, not a plain browser
  win: { focused: true, max: false, full: false },
  projectId: "", chatId: "",      // chatId: the chat of the active pane. Only actions.js sets it (sync), from rows
  inner: {},                // chat -> the agent of it whose own chat stands in its place (its tab stays the leading chat's)
  rows: {},                 // project -> its open chats: rows of tabs in up to four panes (core/panes.js)
  codeBar: {},              // project -> {h, bg, fg, line}: the bar at the foot of its Code as it is drawn now. The chat beside it goes on with it
  page: "chat",             // welcome | chat | code | project | settings (| board, when it is on)
  under: "chat",            // the page behind a floating window: Settings, Manage project
  settingsPage: "Look",
  showKeys: false,          // General opens with the keyboard shortcuts unfolded
  addComputer: false,       // Settings, Computers: the form for a new one opens by itself; an id: the one of this computer, for its password
  right: null, wide: false, // the right side of Chat: null | "preview" | "changes"
  hid: false,               // Code: the column of the chat is closed
  gave: false,              // ... only because the window is small: a bigger one opens it again
  narrow: false,
  held: 0,                    // the text size Settings stays at while he presses its buttons
  tight: false,               // no room for the chat beside the editor: the column gives way, the title bar brings it over it
  list: false,              // small window: the chat list lies over the page
  menu: null,               // one open menu at a time
  dialog: null,             // {name, ...}
  quick: null,              // the search box (Ctrl+Space): {chats?} or null
  found: { n: 0, hits: [] },  // ... the text in files it found (event "search.hits"); n: of which search
  answer: { n: 0 },           // ... its answer to a question: {n, t, at, done, bad}
  rulesAt: null,              // {text, n}: Manage project opens at its rules, with this text in the field
  settingsFind: null,         // {row, n}: Settings scrolls to this row and marks it
  nameTab: 0,               // counts up: the name of the chat in front can be typed (F2)
  focusBox: 0,              // counts up: the chat box takes the keyboard
  sends: "",                // the chat whose box sends now by itself: he pressed Enter before it was there
  floats: 0,                // menus and lists that are open and not in S (useFloat)
  toast: null,              // {text, undo?, n}
  asks: [],                 // questions of the editors, in their order: {id, project, ask, checked, values, done?}
  bell: null,               // the list of the editor's bell, while it is open: {project, quiet, items}
  dim: {},                  // project -> quick | box: a box of the editor stands in the middle, the page is dimmed with it
  leaving: false,           // he pressed the window's X: a question about it comes over whatever is open
  fromEditor: null,         // a menu the editor's bridge asked for: {project, a, t, items: [{t, on?}], at?}
  note: null,               // one line above the chat box that is not a fault: {text, tone?, button?, run?}. Set by voice/voice.js note()
  talk: { id: "", on: false, begins: false, t: "", thinks: false, over: false, level: 0, list: [], say: "", pick: "", speaks: "", cap: "", trying: "", err: "" },   // voice mode: a conversation goes on (on) or will in a moment (begins), their words so far (t), Kural is about to answer (thinks), they speak over it (over), numbered choices (list), the say that sounds now (speaks) and its words (cap), the voice they try in Settings
  codeTab: "chat",          // Code: what the column shows, "chat" | "changes"
  changesAt: null,          // {path, n}: the changes show this file (read by views/changes)
  seek: null,               // {id, q}: a chat that was opened from a place found in it: its Find line opens with these words
  finding: "",              // a repo whose new place he types on the page of the project (only without the program)
  codeState: {},            // project -> "starting" | "ready" | "gone"
  codeRoom: null,           // {project, at, part?}: something of the editor was asked for just now, and must be seen beside the chat (event "code.room")
  codeParts: {},            // project -> {side, panel}: which parts of the editor are open (event "code.layout")
  editor: {},               // project -> {chip, left}: the file open in Code (event "editor"); left = he took the chip off
  pages: {},                // chat -> its AI's page, as the frame says it (core/browse.js)
  pv: { app0: {} /* chats where he wants the app and not the AI's page */, once: {} /* chats where the AI's page has opened the right side already */, stale: {}, app: {}, width: "full", held: false /* he works on the app in Design, and something waits there */, shown: false, url: "", loading: false, error: "", mine: true /* false: his app led to a website */ },   // the preview
});
export const S = reactive(fresh());

export const floats = (page) => page === "settings" || page === "project";      // these two are windows over the page he is on
export const front = computed(() => (floats(S.page) ? S.under : S.page));       // the page he sees, also behind such a window
// the projects that have a tab, in the order of the tabs
export const tabbed = computed(() => { const at = (p) => (S.tabs.indexOf(p.id) + 1 || 1e9); return S.projects.filter((p) => !p.closed).sort((a, b) => at(a) - at(b)); });
export const project = computed(() => S.projects.find((p) => p.id === S.projectId) || { id: "", name: "", color: 1, repos: [], folders: [], none: true });
export const chat = computed(() => (S.chatId ? S.open[S.chatId] : S.spares[S.projectId]) || null);
/** The chat that stands where this one is open: itself, or the agent of it he looks into. */
export const faceOf = (id) => { const a = S.inner[id]; return a && S.chats[a] && S.open[a] ? a : id; };
/** The chat whose box he writes in. `chat` stays the leading one, whose name, changes and preview these are. */
export const near = computed(() => (S.chatId ? S.open[faceOf(S.chatId)] : null) || chat.value);
/** The chats of every project, newest first, without the agents. Worked out once for all that ask: the tabs, the list and Welcome ask for every project. */
const perProject = computed(() => { const m = new Map(); for (const c of Object.values(S.chats)) if (!c.parent) { const l = m.get(c.project); if (l) l.push([c.at, c]); else m.set(c.project, [[c.at, c]]); } for (const [k, l] of m) m.set(k, l.sort((a, b) => b[0] - a[0]).map((x) => x[1])); return m; });
export const chatsOf = (pid) => perProject.value.get(pid) || [];
/** Does the chat in front stand on the screen now? Only then has he seen what it says. */
export const onScreen = () => S.win.focused && ((S.page === "chat" && !(S.narrow && S.right)) || (S.page === "code" && !S.hid));
/** All chats that stand on the screen now: one in each pane. Behind an agent's view the leading chat is not seen. */
export const inSight = () => (onScreen() && S.rows[S.projectId] ? panes(S.rows[S.projectId]).map((p) => p.on && faceOf(p.on)).filter(Boolean) : []);
/** How a chat stands: tabs, the list and the Board all read this one. "" | ask | run | bad | done. bad stays until it is solved, seen or not. */
export const stateOf = (c) => {
  if (c.status !== "idle") return c.status;
  if (!c.closed && ((c.cut && c.sub !== "Stopped" && c.sub !== "Waits") || / is not (sent|committed)$/.test(c.sub))) return "bad";   // stopped by itself (also by a close or a crash), or not sent. closed: he put it aside
  if (planOf(c)) return "ask";
  return !c.seen && !c.closed && (c.sign === "bad" || c.sign === "done") ? c.sign : c.behind ? "run" : "";   // 5B11: a command that runs on
};
/** A plan waits for "Build it", until he says something else or puts the chat in Done. */
export const planOf = (c) => c.status === "idle" && c.sub === "A plan is ready" && !c.closed;
/** The question of the editor he sees now: of the project he is in, after a box of Kural's own. One of another project waits, with a number at its tab. */
export const asked = computed(() => (S.dialog && !S.leaving ? null : S.asks.find((q) => q.project === S.projectId) || null));
const marks = computed(() => { const m = new Map(); for (const [pid, l] of perProject.value) { const s = { ask: 0, bad: 0, done: 0, run: 0 }; for (const c of l) { const k = stateOf(c); if (k) s[k]++; } m.set(pid, s); } return m; });
export const signs = (pid) => { const s = marks.value.get(pid), q = pid === S.projectId ? 0 : S.asks.filter((x) => x.project === pid).length; return { bad: 0, done: 0, run: 0, ...s, ask: q + (s?.ask || 0) }; };
/** The chats of a project that say something: what needs him first, then what stopped by itself, what is finished and not seen, and what works. -> [{c, k}] */
const RANK = { ask: 0, bad: 1, done: 2, run: 3 }, WORDS = { ask: "needs you", bad: "stopped by itself", done: "finished, not opened yet", run: "working" };
const telling = computed(() => { const m = new Map(); for (const [pid, l] of perProject.value) { const t = l.map((c) => ({ c, k: stateOf(c) })).filter((x) => x.k); if (t.length) m.set(pid, t.sort((a, b) => RANK[a.k] - RANK[b.k])); } return m; });
export const MOST = 4;      // so many of them have a row of their own, more are a number
export const tells = (pid) => telling.value.get(pid) || [];
export const wordOf = ({ c, k }) => (k === "bad" && / is not (sent|committed)$/.test(c.sub) ? c.sub.replace(/^(.*) (is not \w+)$/, "$2") : WORDS[k]);
/** A chat in it works or waits for him. Then it can't be taken off the lists, and one he took off is there again. */
export const busy = (p) => tells(p.id).some((x) => x.k === "ask" || x.k === "run");
export const kept = (p) => !p.off || busy(p);
/** The same of all other projects, for the list of chats. -> [{c, k, p}] */
export const elsewhere = computed(() => S.projects.filter((p) => p.id !== S.projectId && kept(p)).flatMap((p) => tells(p.id).map((x) => ({ ...x, p }))).sort((a, b) => RANK[a.k] - RANK[b.k] || b.c.at - a.c.at));
/** Two projects with one name: the folder that tells them apart, for a quiet word beside the name. "" when the name is enough. */
export function hint(p) {
  const at = (x) => String(x.folder || x.top || x.repos?.[0]?.dir || "").split(/[\\/]/).filter(Boolean), same = S.projects.filter((x) => x.id !== p?.id && !x.off && x.name.trim().toLowerCase() === p?.name.trim().toLowerCase()).map(at); if (!p || !same.length) return "";
  const own = at(p); let n = 1; while (n < own.length && same.some((x) => x.slice(-n).join("/") === own.slice(-n).join("/"))) n++; return n > 2 ? `${own.at(-n)}/.../${own.at(-1)}` : own.slice(-n).join("/");
}
/** The name of a repository as he knows it: its folder's. The id in paths ("api/a.js") stays the same when the folder is moved. */
export const repoName = (id, pid = S.projectId) => { const [a, ...rest] = String(id || "").split("/"); return [S.projects.find((p) => p.id === pid)?.repos.find((r) => r.id === a)?.name || a, ...rest].join("/"); };
export const base = (path) => String(path || "").split("/").pop();
export const repoOf = (path) => String(path || "").split("/")[0];
export const mod = computed(() => (S.os === "mac" ? "⌘" : "Ctrl ")), alt = computed(() => (S.os === "mac" ? "⌥" : "Alt "));
/** Enhance: on a Mac Option with a letter writes a sign (€, é), so Ctrl goes with it. */
export const wandKey = computed(() => (S.os === "mac" ? "⌃⌥E" : "Alt E")), isWand = (e) => e.code === "KeyE" && e.altKey && !e.metaKey && e.ctrlKey === (S.os === "mac");

/** "09:40", "Mon", "3 Nov": how old, in as few letters as needed. */
export function when(at, now = Date.now()) {
  if (!at) return "";
  const d = new Date(at), n = new Date(now), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (days <= 0) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return days < 7 ? d.toLocaleDateString("en-GB", { weekday: "short" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
/** "today" | "week" | "older" */
export function group(at, now = Date.now()) {
  const n = new Date(now), start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return at >= start ? "today" : at >= start - 6 * 864e5 ? "week" : "older";
}
