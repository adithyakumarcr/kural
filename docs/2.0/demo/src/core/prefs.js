// What the settings pages do: accounts, commands, the editor. Owner: settings
import { S } from "./store.js";
import * as A from "./actions.js";
// ---------- accounts: Claude, API key, ChatGPT. state "in use" | "ready" | "not set"
export const account = (id) => S.accounts.find((a) => a.id === id);
export const accountReady = (id) => !!account(id) && account(id).state !== "not set";
export const inUse = () => S.accounts.find((a) => a.state === "in use")?.id || "claude";
export function useAccount(id) { if (!accountReady(id)) return false; for (const a of S.accounts) if (a.state !== "not set") a.state = a.id === id ? "in use" : "ready"; return true; }
export function addAccount(id) { const a = account(id); if (a.state === "not set") a.state = "ready"; }
export function dropAccount(id) { if (inUse() === id) A.goOnWith("claude"); account(id).state = "not set"; if (S.prefs.limit === id) S.prefs.limit = "wait"; }
// The browser opens and he signs in there. id: "claude", "chatgpt" or a connector. Ends the fault that asked for it
const over = (f) => { if (S.faults.some((x) => x.id === f)) A.endFault(f); };
let turn = 0;
export async function signIn(id) {
  const me = ++turn; S.signing = id; await A.sleep(2000); if (me !== turn) return false; S.signing = "";
  const c = S.connectors.find((x) => x.id === id); if (c) { c.out = false; c.on = true; over(id); } else if (account(id)) { addAccount(id); if (id === "claude") over("login"); } return true;
}
export function stopSignIn() { turn++; S.signing = ""; }
// ---------- commands Kural may run without asking. Per project, as in Claude Code: {cmd, project}
const real = (pid) => pid || S.projectId;
export const mayRun = (cmd, pid) => S.prefs.allowed.some((a) => a.project === real(pid) && (cmd === a.cmd || cmd.startsWith(a.cmd + " ")));
export function allowCommand(cmd, pid) { const c = cmd.trim(); if (c && !S.prefs.allowed.some((a) => a.cmd === c && a.project === real(pid))) S.prefs.allowed.push({ cmd: c, project: real(pid) }); }
// ---------- two projects never have the same name
export const nameTaken = (name, id) => S.projects.some((p) => !p.none && p.id !== id && p.name.trim().toLowerCase() === name.trim().toLowerCase());
export function freeName(name) { let n = name, i = 2; while (nameTaken(n)) n = `${name} ${i++}`; return n; }
// ---------- the editor: what he changed in VS Code's settings, as options for Monaco. z = the zoom of the app
export function editorOptions(z = 1) {
  const e = S.prefs.editor, o = {}, has = (k) => k in e, put = (k, f) => has(k) && f(e[k]);
  put("editor.fontSize", (v) => { const own = (z * 13) / S.look.size; o.fontSize = Math.round(v * own * 10) / 10; o.lineHeight = Math.round(v * 1.6 * own); });   // not changed: the text size of the app. Changed: these pixels, whatever the app has
  put("editor.fontLigatures", (v) => (o.fontLigatures = v)); put("editor.minimap.enabled", (v) => (o.minimap = { enabled: v })); put("editor.stickyScroll.enabled", (v) => (o.stickyScroll = { enabled: v, maxLineCount: 3 })); put("editor.bracketPairColorization.enabled", (v) => (o.bracketPairColorization = { enabled: v })); put("editor.guides.indentation", (v) => (o.guides = { indentation: v }));
  for (const k of ["wordWrap", "lineNumbers", "renderWhitespace", "cursorBlinking", "cursorStyle", "renderLineHighlight", "scrollBeyondLastLine"]) put("editor." + k, (v) => (o[k] = v)); return o;
}
export function editorSettings() { A.go("code"); A.openTab("@settings"); }   // VS Code's own page, a tab in the editor. Views/Code.vue draws it
