// The whole demo has ONE state. Every part reads S and calls the functions in actions.js. No part keeps its own copy.
import { reactive, computed } from "vue";
import { WELD_CELL, LINE_SCANNER, WELD_TIMER } from "../data/files.js";
import { CHATS } from "../data/chats.js";
import { RULE_FILES, MEMORY, PERSONAL } from "../data/rulefiles.js";
import { DEVICES, CONNECTORS, ACCOUNTS, PREFS } from "../data/settings.js";

const fileSet = (o) => Object.fromEntries(Object.entries(o).map(([p, text]) => [p, { text, base: text }]));
const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), linux = /Linux/.test(navigator.platform || "") && !/Android/.test(navigator.userAgent);

export const VOICE = false;                              // is voice on from the start? off: the user turns it on
export const fresh = () => ({
  stage: "app",                                          // "old" Kural 1.3 is on screen | "updating" | "app"
  first: false,                                          // the first start: no project yet
  os: mac ? "mac" : linux ? "ubuntu" : "win",           // "mac" | "win" | "ubuntu"
  look: { mode: "dark", accent: "peacock", hue: null, ui: "Hanken Grotesk", code: "JetBrains Mono", size: 13 },
  boardOf: "all",                                        // the project the Board shows, or all
  hid: false,                                            // Code: the column of the chat is closed
  under: "chat",                                         // the page behind the floating settings
  page: "chat",                                          // chat | code | board | project | settings
  settingsPage: "Look",
  right: null, wide: false,                              // the right side of Chat: null | "preview" | "changes". wide: changes take most of the page
  list: false,                                           // small window: the chat list (or the settings list) lies over the page
  fault: null,                                           // what stops Kural, an id of core/faults.js
  resets: "15:40",
  epoch: 0,                                              // counts up at every restart: work from before stops
  came: false,                                           // true after the update from 1.3: then some things "came along"
  narrow: false,                                         // true when the window is small: hide side columns behind a button
  menu: null,                                            // "project" | "chats" | "preview" | ... one open menu at a time
  dialog: null,                                          // {name, ...} one dialog at a time
  toast: null,                                           // {text, undo?}
  // projects. color = agent colour 1..4. access per repo: "edit" | "context" (read only) | "ask"
  projectId: "weld-cell",
  pins: ["weld-cell", "line-scanner"],                   // projects that stand on top as tabs, in his order
  projects: [
    { id: "weld-cell", name: "Weld cell", color: 1, about: "Robot weld cell: state machine, API, operator panel, setup.", shared: [], lastChat: "gas", lastPage: "chat",
      repos: [{ id: "weld-module", kind: "Python state machine", access: "edit" }, { id: "cell-api", kind: "Node backend", access: "edit" }, { id: "cell-panel", kind: "Vue operator panel", access: "edit" }, { id: "cell-deploy", kind: "Controller setup", access: "ask" }] },
    { id: "line-scanner", name: "Line scanner", color: 2, about: "Reads height profiles.", shared: [], lastChat: "profile", lastPage: "chat",
      repos: [{ id: "scanner-core", kind: "Python driver", access: "edit" }, { id: "scanner-view", kind: "Vue chart", access: "edit" }] },
    { id: "weld-timer", name: "Weld timer", color: 3, about: "Small tool: arc-on time per shift.", shared: [], lastChat: "timer", lastPage: "chat",
      repos: [{ id: "weld-timer", kind: "One page", access: "edit" }] },
  ],
  files: { "weld-cell": fileSet({ ...RULE_FILES["weld-cell"], ...WELD_CELL }), "line-scanner": fileSet({ ...RULE_FILES["line-scanner"], ...LINE_SCANNER }), "weld-timer": fileSet(WELD_TIMER) },   // rule files are files like all others
  // chats of all projects. folder "" = not in a folder. See data/chats.js for the item kinds.
  chats: structuredClone(CHATS).map((c) => ({ when: "older", at: "", seen: true, folder: "", pinned: false, status: "idle", sub: "", draft: { text: "", chips: [] }, mode: "agent", model: "", queue: [], did: [], items: [], ...c })),
  chatFolders: { "weld-cell": ["Ideas", "Bugs", "Release 2.4"], "line-scanner": ["Ideas"], "weld-timer": [] },
  chatId: "gas",
  // the Code form remembers this per project
  code: { "weld-cell": { open: ["weld-module/weld/preflow.py", "cell-panel/src/WeldSettings.vue"], active: "weld-module/weld/preflow.py", closed: ["cell-deploy"], side: "files" } },
  mark: null,                                            // {path, from, to, n} lines Kural points at in the editor (n changes on every call)
  caret: { path: "", line: 1, sel: "", from: 1, to: 1 }, // where the user is in the editor
  pending: {},                                           // path -> {before, by} : a change by Kural that waits for keep / undo
  termOpen: false,
  terms: { "weld-cell": [] },                            // terminal lines per project: {c:"cmd"|"out"|"ok"|"err"|"dim"|"acc", s, cwd?}
  cwd: { "weld-cell": "weld-module" },
  running: {},                                           // key repo -> command that keeps running (dev server)
  commits: { "weld-cell": [{ repo: "cell-panel", msg: "fix: login field too small on the tablet", at: "yesterday" }] },
  // the chat box and what Kural says. who: idle|you|kural. sound: Kural answers aloud, only when S.voice.on. how: hold|tap. pop: the quick box in the middle is open
  line: { who: "idle", text: "", soft: "", chips: [], choices: [], listening: false, sound: true, how: "hold", pop: false },
  // agents
  agents: 3,                                              // see core/agents.js
  split: { state: "none", agents: 3, parts: [], t: 0 },  // none | plan | working | done
  usage: 34, week: 12, model: "Opus 5.6", effort: "High",   // the model of new chats; c.model wins
 
  memory: structuredClone(MEMORY), personal: PERSONAL,       // project memory: {at, sum, text}. personal = ~/.claude/CLAUDE.md. Rules are files, see core/rules.js
  devices: structuredClone(DEVICES), connectors: structuredClone(CONNECTORS), accounts: structuredClone(ACCOUNTS),
  debugViews: false,                                     // Run and Debug, Output, Debug Console and Ports: hidden, as in Kural 1.x
  tabc: { on: true, speed: "Fast", engine: "Auto" },     // Tab Completion, the panel tab of Kural 1.x
  voice: { on: VOICE, lang: "English", name: "Clear", speed: 1, captions: true, own: [{ say: "morning", does: "Open the board and read what needs me" }], names: ["Schutzgas", "pytest", "Vite"] },
  note: null,                                            // one line above the chat box that is not a fault: {text, button?, run?, tone?}
  // ---- fields of the areas: add yours here, one line each, with a comment
  plugs: { from: [], have: [{ id: "code-review@anthropic", where: "all", on: true }] },   // code-side: plugins of Claude, see views/code/plugins.js. from: marketplaces he added; have: what is installed and where: "all" | "team" | "me"
  branch: {}, git: {}, touch: {},                        // code-side: branch per repo; the rest of Git, see core/git.js; files that light up in the Explorer: path -> {kind: "read"|"change", n}
  prefs: structuredClone(PREFS),                         // choices of the settings pages: limit, commands, allowed, notify, awake, mic, editor. See data/settings.js
  signing: "",                                           // the account or service whose sign in waits for the browser
  faults: [],                                            // everything that is wrong now: [{id, kind, chat?, project?}]. S.fault is the first of them, see core/faults.js
  faultStep: null,                                       // a fault is being repaired: {id, n, text, button?, run?}
  notice: null,                                          // a notification of the system, outside the window: {title, text, chat}
  update: null,                                          // null | {state: "ready"|"busy"|"failed", fails: how often it goes wrong first}
  version: "2.0.0",
  signFails: 0,                                          // how many times the next sign-in goes wrong (Things to try)
  back13: false,                                         // he went back to Kural 1.3: it does not ask again by itself
  held: null,                                            // the limit is free again, but he wants to be asked first: the ids of the chats that wait
  model0: "",                                            // the model from before ChatGPT took over
  stoppedN: 0,                                           // how many answers stopped when Kural was closed
  pv: { apps: null, at: {}, vals: {}, lang: "en", seen: {}, pick: false, hog: 0 },   // the preview: apps per project, at = what each chat looks at, vals = values he set on the page. See core/apps.js
  checks: {},                                            // changes: "pid/repo" -> the last run of its tests {state, out, why, sig}. Read it with A.checkOf(repo)
  rev: { commit: "", part: "", how: {}, run: null, look: null, next: {}, nums: {}, at: null, now: "", ask: {}, mine: false },   // changes: commit form open for this chat, one agent only, how he commits, what runs now, see core/send.js
  guide: {},                                             // which groups of "Things to try" are open
  tried: {},                                             // things to try, ticked off
});
export const S = reactive(fresh());

const KEEP = ["look", "tried"];                    // small per-viewer conveniences only
export const save = () => { try { localStorage.setItem("kural2-demo", JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, S[k]])))); } catch {} };
export const load = () => { try { const o = JSON.parse(localStorage.getItem("kural2-demo") || "{}"); for (const k of KEEP) if (o[k]) S[k] = typeof S[k] === "object" ? { ...S[k], ...o[k] } : o[k]; } catch {} };

// ---- handy views on the state
export const front = computed(() => (S.page === "settings" ? S.under : S.page));   // the page he sees, also behind the floating settings
export const project = computed(() => S.projects.find((p) => p.id === S.projectId));
export const files = computed(() => S.files[S.projectId] || {});
export const chat = computed(() => S.chats.find((c) => c.id === S.chatId));   // always there: openProject makes an empty one
export const code = computed(() => (S.code[S.projectId] ||= { open: [], active: "", closed: [], side: "files" }));
const asks = (l) => new Set(l.filter((c) => c.status === "ask" && !c.parent).map((c) => { const q = c.items.findLast((i) => i.k === "ask" && !i.done); return q?.same ? c.project + q.same : c.id; })).size, dead = (c) => c.cut === "agent" && c.status === "ask", over = (c) => !c.parent && !c.seen && !c.cut && c.status !== "run" && c.status !== "ask" && c.items.length;
export const need = computed(() => asks(S.chats));   // how many things wait for him, counted like the cards on the Board: the same question of several chats is one
/** how a project stands, for its tab: chats that work, need him, stopped by themselves, are finished and not looked at yet */
export const signs = (pid) => { const l = S.chats.filter((c) => c.project === pid && !c.parent); return { run: l.filter((c) => c.status === "run" && !c.held).length, ask: asks(l.filter((c) => !dead(c))), bad: l.filter(dead).length, done: l.filter(over).length }; };
/** the sign of one chat, the most urgent first: bad, ask, done or "" */
export const signOf = (c) => (dead(c) ? "bad" : c.status === "ask" ? "ask" : over(c) ? "done" : "");
export const badge = computed(() => need.value + S.chats.filter(over).length);   // the number on the icon of Kural: what waits for him and what is finished
export const changed = computed(() => Object.keys(files.value).filter((p) => files.value[p].text !== files.value[p].base));
export const repoOf = (path) => (path || "").split("/")[0];
// the files THIS chat changed and that are not committed yet
export const didOf = (c) => (c?.did || []).filter((p) => { const f = S.files[c.project]?.[p]; return f && f.text !== f.base; });
export const access = (path) => project.value.repos.find((r) => r.id === repoOf(path))?.access || "context";
export const base = (path) => path.split("/").pop();
export const mod = computed(() => (S.os === "mac" ? "⌘" : "Ctrl"));
export const alt = computed(() => (S.os === "mac" ? "⌥" : "Alt"));

// ---- the operator panel in the preview is made from the FILES: edit the code and the preview changes, and the other way round
export const panel = computed(() => {
  const f = S.files["weld-cell"] || {}, v = f["cell-panel/src/WeldSettings.vue"]?.text || "", css = (n, d) => (v.match(new RegExp(`--${n}:\\s*([^;\\n]+)`)) || [, d])[1].trim();
  const json = (l) => { try { return JSON.parse(f[`cell-panel/src/i18n/${l}.json`]?.text || "{}"); } catch { return null; } };
  const en = json("en"), de = json("de"), words = { en, de };
  const sliders = [...v.matchAll(/<SettingSlider([^>]*?)\/>/g)].map((m) => { const a = (n, d) => (m[1].match(new RegExp(`\\b${n}="([^"]*)"`)) || [, d])[1]; return { key: a("label", ""), unit: a("unit", ""), min: +a("min", 0), max: +a("max", 10), step: +a("step", 1), start: +a("start", 0), warn: a("warn", null) === null ? null : +a("warn") }; });
  return { broken: !en || !de || !/<main[\s\S]*<\/main>/.test(v), words, sliders, background: css("background", "#f3f4f1"), text: css("text", "#22262a"), bar: css("bar", "#2b3238"), slider: css("slider", "#48606e"), handle: parseInt(css("handle", "22px")) || 22, size: parseInt(css("text-size", "14px")) || 14, save: /class="save"/.test(v) };
});
