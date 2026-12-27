// The Command Palette (Ctrl Shift P, F1, or ">" in the Ctrl P box). Names as in VS Code. api is set by Code.vue while it is on the page. Owner: composer
import { shallowRef } from "vue";
import { S, chat, code, files, project } from "./store.js";
import * as A from "./actions.js"; import { fit } from "./find.js"; import { toBox, toEditor, saveOpenFiles } from "./box.js"; import { mic, turnOnVoice } from "./voice.js";
import { layout, ensure, kb } from "../views/code/util.js";
export const api = shallowRef(null);
// does it in the Code form. That page may have to open first
const inCode = (f) => () => { if (S.page !== "code") A.go("code"); let n = 0; const go = () => (api.value ? f(api.value) : n++ < 30 && setTimeout(go, 50)); setTimeout(go, S.page === "code" && api.value ? 0 : 60); }, set = (n) => () => A.settingsPage(n), side = (id) => inCode((x) => x.pickSide(id, true)), ed = (id) => inCode((x) => { x.run?.(id); });
const debug = () => (S.debugViews ? inCode((x) => { S.debugViews = false; if (ensure().side === "run") x.pickSide("files", true); if (/out|debug|ports/.test(ensure().tab)) ensure().tab = "term"; }) : inCode((x) => { S.debugViews = true; x.pickSide("run", true); }))();
const own = () => !project.value.none, inFile = () => S.page === "code" && !!files.value[code.value.active], waits = () => Object.keys(S.pending).some((p) => files.value[p]);
const LIST = () => [
  ["Kural: New Chat", "alt mod N", () => { A.newChat(); A.go("chat"); }], ["Kural: Open Chat", "", () => { A.go("chat"); }], ["Kural: Open Code", "", () => A.go("code")], ["Kural: Open the Board", "shift mod J", () => A.go("board")], own() && ["Kural: Project Page", "", () => A.go("project")], own() && [S.pins.includes(S.projectId) ? "Kural: Unpin This Project" : "Kural: Pin This Project on Top", "", () => A.pinProject(S.projectId)], ["Kural: New Project...", "", () => (S.dialog = { name: "project" })],
  own() && ["Kural: Review Changes", "", () => A.review()], own() && ["Kural: Show Preview", "", () => A.show("preview")], waits() && ["Kural: Keep All Changes", "", () => A.keep()], waits() && ["Kural: Undo All Changes", "", () => A.undo()],
  own() && ["Kural: Split into Agents", "", () => { if (S.page !== "chat" && S.page !== "code") A.go("chat"); const d = chat.value.draft, t = d.text.trim(); if (!t) { A.addChip({ k: "skill", t: "split" }); return toBox(); } d.text = ""; A.split(chat.value, t, d.chips.splice(0)); }], ["Kural: Write to Kural", "mod L", toBox], [S.voice.on ? "Kural: Turn Voice Off" : "Kural: Turn Voice On", "", () => (S.voice.on ? A.voice(false) : turnOnVoice())], S.voice.on && ["Kural: Talk", "alt K", mic],
  ["View: Toggle Primary Side Bar Visibility", "mod B", inCode(() => layout.side())], ["View: Toggle Panel Visibility", "mod J", inCode(() => layout.panel())], ["View: Toggle Chat", "alt mod B", inCode(() => layout.chat())],
  ["View: Show Explorer", "shift mod E", side("files")], ["View: Show Search", "shift mod F", side("find")], ["View: Show Source Control", "ctrl shift G", side("git")], ["View: Show Extensions", "shift mod X", side("ext")], ["View: Show Problems", "shift mod M", inCode((x) => { S.termOpen = true; ensure().tab = "prob"; })],
  [S.debugViews ? "View: Hide Run and Debug" : "View: Show Run and Debug", "shift mod D", debug], ["View: Show Output", "shift mod U", inCode(() => { S.termOpen = true; ensure().tab = "out"; })], ["View: Split Editor Right", "mod \\", inCode((x) => x.beside())],
  ["Terminal: Toggle Terminal", "ctrl `", inCode((x) => x.toggleTerm())], ["Terminal: Create New Terminal", "ctrl shift `", inCode((x) => x.newTerm())], ["Terminal: New on a Device", "", inCode((x) => (x.deviceTerm || x.newTerm)())], ["Tab Completion: " + (S.tabc.on ? "Turn Off" : "Turn On"), "", () => { S.tabc.on = !S.tabc.on; }],
  ["File: New File...", "", inCode((x) => x.newFile())], ["File: Save", "mod S", saveOpenFiles], ["File: Open Folder...", "", () => (S.dialog = { name: "project" })], ["Go to File...", "mod P", () => A.quick("")], ["Go to Line/Column...", "ctrl G", () => A.quick(":")], ["Go to Symbol in Editor...", "shift mod O", () => A.quick("@")], own() && ["Go to Symbol in Project...", "", () => A.quick("#")],
  ["Go Back", "alt Left", inCode((x) => x.travel(-1))], ["Go Forward", "alt Right", inCode((x) => x.travel(1))], inFile() && ["Debug: Toggle Breakpoint", "F9", inCode((x) => x.breakpoint())], inFile() && ["Format Document", "shift alt F", inCode((x) => x.format())], ["Search: Replace in Files", "shift mod H", inCode((x) => x.replaceAll())],
  ["Git: Commit", "", side("git")], ["Git: Push", "", inCode((x) => (x.push || (() => x.pickSide("git", true)))())], ["Git: Pull", "", inCode((x) => (x.pull || (() => x.pickSide("git", true)))())], ["Git: Create Pull Request", "", () => A.review()],
  ["Plugins: Add Marketplace", "", inCode((x) => { ensure().ext = "Plugins"; x.pickSide("ext", true); setTimeout(() => x.addMarketplace?.(), 60); })], ["Extensions: Install Extensions", "", inCode((x) => { ensure().ext = "Extensions"; x.pickSide("ext", true); })],
  ["Preferences: Color Theme", "", set("Look")], [A.mode() === "dark" ? "Preferences: Use Light Mode" : "Preferences: Use Dark Mode", "", () => A.setLook({ mode: A.mode() === "dark" ? "light" : "dark" })], ["Preferences: Open Settings", "mod ,", () => (S.page === "code" ? A.editorSettings() : A.settingsPage(S.settingsPage))], ["Preferences: Open Kural Settings", "", () => A.settingsPage(S.settingsPage)], ["Preferences: Open Keyboard Shortcuts", "", () => (S.dialog = { name: "keys" })],
  ["Help: What’s New", "", () => (S.dialog = { name: "whatsnew" })],
].filter(Boolean);
const row = ([t, k, f], s = 0) => ({ kind: "cmd", t, end: k ? kb(k) : "", s, do: f });
/** All commands that fit, for ">". */
export function commands(q, max = 60, loose = true) { const w = q.trim().toLowerCase(); if (!w) return LIST().slice(0, max).map((x) => row(x)); return LIST().map((x) => [x, Math.max(fit(w, x[0], loose), ...x[0].split(/: /).map((y) => fit(w, y, loose)), w.split(/\s+/).every((y) => x[0].toLowerCase().includes(y)) ? 60 : 0)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).slice(0, max).map(([x, s]) => row(x, s)); }

/** The keys that the palette names work on every page: the ones of the Code form open it first. */
export const command = (name) => LIST().find((x) => x[0].startsWith(name))?.[2]();
// What the K menu on Windows and Ubuntu calls: api.run("save")
const RUN = { save: saveOpenFiles, undo: ed("undo"), redo: ed("redo"), find: ed("actions.find"), findfiles: side("find"), selectall: ed("editor.action.selectAll"), copydown: ed("editor.action.copyLinesDownAction"), debug, newterm: inCode((x) => x.newTerm()), keys: () => (S.dialog = { name: "keys" }) };
api.run = (n) => RUN[n]?.();
export { toEditor };
