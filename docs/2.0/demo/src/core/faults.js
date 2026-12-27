// When Kural can't go on: one sentence, one button, one place. Owner: around. See team/eng-around.md section 3
//
// For core/Line.vue and the Board: fault(c) = null or
//   { id, tone: "grey" (it waits by itself) | "wait" (he is needed) | "bad" (work is in danger),
//     text,                     one sentence
//     button, run,              the one button. With a button but WITHOUT run the button opens the menu `more`
//     more, moreText,           menu entries as in kit/Menu.vue. With run they stand behind a second, quiet button (moreText)
//     also,                     { text, run }, a plain quiet button beside it
//     raw }                     the program's own words, shown with Copy after a click on the sentence
// S.note has the same shape: { text, button, run, more, moreText, tone }. It is the line that is not a fault.
// blocked(c): the AI can't work now. What he types waits in c.queue and goes out by itself when the fault ends.
// setFault(id, kind) = this and nothing else is wrong. raise / endFault = one more, one less. needs("git") = may I? if not, the line says why.
import { watch, nextTick } from "vue";
import { S, project, chat, code, didOf } from "./store.js";
import * as A from "./actions.js";
export { firstJob, addProject } from "../views/start/open.js";   // the first idea without a folder, a new project
import { account, accountReady, useAccount, signIn, stopSignIn, inUse } from "./prefs.js";

const win = () => S.os === "win", mac = () => S.os === "mac", names = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const repo = () => S.faults.find((f) => f.id === "folder")?.repo || "This folder";
const waiting = () => !!chat.value?.queue?.length || !!chat.value?.draft?.text;
const openFrom = [["Homebrew", "brew upgrade claude-code"], ["", "winget upgrade Anthropic.ClaudeCode"], ["", "sudo apt update && sudo apt install --only-upgrade claude-code"]];
const upgrade = () => (mac() ? openFrom[0][1] : win() ? openFrom[1][1] : openFrom[2][1]);
const data = () => S.faults.find((f) => f.id === "access")?.path || dataOf(), dataOf = () => (project.value.none ? (win() ? "C:\\Users\\you\\Kural" : "~/Kural") : (project.value.repos.find((r) => r.id === "cell-deploy") || project.value.repos.at(-1)).id + "/data"), rights = () => (win() ? `icacls ${data().replace(/\//g, "\\")} /grant %USERNAME%:F /T` : `sudo chown -R $USER ${data()}`);

// he signs in: the same words everywhere, and he may change his mind
let tries = 0;
async function signThen(id) {
  const f = S.signFails > 0 && S.faults.find((x) => FAULTS[x.id].steps), me = ++tries;
  if (f) { S.signing = id; await A.sleep(2000); if (me !== tries || S.signing !== id) return; S.signing = ""; S.signFails--; step(f.id, { tone: "wait", text: "The sign-in didn’t work.", button: "Try again", run: () => { S.faultStep = null; signThen(id); }, raw: "OAuth error: invalid_grant. The code was used already, or it is too old." }); return; }
  if (!(await signIn(id))) return; if (id === "claude") endFault("login"); else if (id === "azure") endFault("azure"); else goOnWith(id);
}
const browser = () => /^(claude|chatgpt|azure)$/.test(S.signing) && { text: "Waiting for your browser.", button: "Open again", run: () => signThen(S.signing), more: null, also: { text: "Cancel", run: stopSignIn } };

// ---------- the list. short: for the "What if" menu, in this order. stops: the AI can't work. kinds: the same trouble in another form
export const FAULTS = {
  limit: { short: "Limit reached", tone: "wait", stops: true, button: "Continue now", waits: (f) => (f.kind === "week" ? "until Monday, 09:00" : f.kind === "key" ? "for more money on the API key" : f.hold ? "for you or 15:40" : "until 15:40"),
    text: (f) => (f.hold || S.prefs.limit === "ask" ? "Claude’s 5 hours are used up. Free again at 15:40." : "Claude’s 5 hours are used up. Kural continues at 15:40."),
    more: (f) => [...others(), ...(f.kind ? [] : ["-", { t: f.hold ? "Continue by itself at 15:40" : "Don’t continue by itself", run: () => (f.hold = !f.hold) }])],
    raw: "Claude usage limit reached. Your limit will reset at 3:40pm (Europe/Berlin).", steps: () => S.signing !== "azure" && browser(),
    start: (f) => { S.usage = 100; S.resets = f.kind === "week" ? "Mon" : "15:40"; if (f.kind === "week") S.week = 100; if (!f.kind && /key|chatgpt/.test(S.prefs.limit) && accountReady(S.prefs.limit)) goOnWith(S.prefs.limit); },
    end: (f, how) => { if (how === "other") return; S.usage = 3; S.resets = "20:40"; if (f.kind === "week") S.week = 1; },
    kinds: { week: { text: "This week is used up. Free again on Monday, 09:00.", raw: "Claude usage limit reached. Your weekly limit will reset on Monday at 9am (Europe/Berlin).", asks: true },
      key: { text: "Today’s 10 dollars are used.", button: "Raise to 20", run: () => { const k = account("key"); if (k) k.perDay = 20; endFault("limit"); }, more: null, raw: "The limit per day of your API key is reached: 10.00 of 10.00 USD." } } },
  offline: { short: "No internet", tone: "grey", stops: true, waits: "for the internet", text: () => (waiting() ? "No internet. Kural sends this when you are back." : "No internet. Kural continues when you are back."), raw: "API Error: Connection error.\ngetaddrinfo ENOTFOUND api.anthropic.com",
    kinds: { blocked: { tone: "wait", waits: "for this network to let Claude through", text: "This network doesn’t let Kural reach Claude.", button: "Copy for IT", run: () => copy("Kural needs https://api.anthropic.com and https://claude.ai, port 443.\nError: unable to get local issuer certificate"), raw: "API Error: unable to get local issuer certificate\nHost: api.anthropic.com:443" } } },
  slow: { short: "Slow answer", tone: "grey", stops: true, waits: "for Claude", text: "Claude is slow right now. Kural keeps trying.", button: "Stop", autoEnd: 14000, raw: "API Error 529: Overloaded.\nTry 3 of 10, the next one in 8 s.",
    run: (f) => { const c = S.chats.find((x) => x.id === f.chat); endFault("slow"); if (c?.status === "run") A.stopJob(c); }, start: async (f) => { f.wait = true; const c = await worker(); if (!S.faults.includes(f)) return; if (!c) return void drop("slow"); f.chat = c.id; f.wait = false; },
    kinds: { gone: { tone: "wait", autoEnd: 0, text: "Claude doesn’t answer. Your message is kept.", button: "Try again", run: () => tryAgain("slow", "Kural tries again."), raw: "API Error 529: Overloaded.\nTry 10 of 10." } } },
  login: { short: "Claude signed out", tone: "wait", stops: true, waits: "for your sign-in", text: () => (S.first ? "Kural works with your Claude account." : "Claude needs you to sign in again."), button: "Sign in", run: () => signThen("claude"), raw: "API Error 401: OAuth token has expired. Please run /login.",
    more: () => (S.first ? others(true) : null), moreText: "More options", steps: () => S.signing !== "azure" && browser() },
  claude: { short: "Claude Code missing", tone: "wait", stops: true, waits: "for Claude Code", text: "Kural works with Claude Code. It isn’t on this computer.", button: "Install", run: () => install("claude", "Claude Code", () => { if (S.first) raise("login"); }), raw: () => (win() ? "claude: The term ‘claude’ is not recognized.\nLooked in %USERPROFILE%\\.local\\bin, %APPDATA%\\npm and PATH." : "claude: command not found\nLooked in ~/.local/bin, /opt/homebrew/bin, /usr/local/bin and ~/.nvm."),
    also: { text: "Choose the file", run: () => chooseFile() },
    kinds: { old: { text: "Claude Code is too old for this Kural.", button: "Update", run: () => inTerminal("claude", upgrade()), also: null, raw: "Claude Code 2.0.14. Kural needs 2.1.0 or newer." },
      new: { text: "This Claude Code is newer than Kural knows.", button: "Update Kural", run: () => { S.update = { state: "ready", fails: 0 }; S.menu = "update"; }, also: null, raw: "Claude Code 3.0.0. Kural 2.0.0 knows versions up to 2.9." },
      plan: { text: "This account has no Claude Code. It needs a paid plan.", button: "Use another account", run: () => { S.faults.find((f) => f.id === "claude").kind = ""; endFault("claude"); raise("login"); signThen("claude"); }, also: null, raw: "API Error 403: Your plan does not include Claude Code." } } },
  git: { short: "No Git", tone: "wait", stops: true, waits: "for Git", text: "Kural needs Git. It isn’t on this computer.", button: "Install Git", run: () => install("git", "Git"), raw: () => (win() ? "git: The term ‘git’ is not recognized." : mac() ? "xcrun: error: invalid active developer path, missing xcrun at: /Library/Developer/CommandLineTools/usr/bin/xcrun" : "git: command not found"),
    kinds: { folder: { text: "This folder has no Git yet.", button: "Turn on Git", run: () => endFault("git"), raw: "fatal: not a git repository (or any of the parent directories): .git" } } },
  access: { short: "May not write", tone: "wait", here: true, text: () => `Kural may not write to ${data()}. It belongs to ${win() ? "the administrator" : "root"}.`, button: "Show the fix", run: () => inTerminal("access", rights()), raw: () => (win() ? `EPERM: operation not permitted, open ‘${data().replace(/\//g, "\\")}\\backup.json’` : `EACCES: permission denied, open ‘${data()}/backup.json’`) },
  folder: { short: "Folder gone", tone: "wait", stops: true, here: true, waits: () => `for ${repo()}`, text: () => `${repo()} isn’t where it was.`, button: "Find it", run: findIt, raw: () => `ENOENT: no such file or directory, stat ‘${win() ? "C:\\Code\\" : "~/Code/"}${repo()}’` },
  disk: { short: "Disk full", tone: "bad", stops: true, waits: "for space on the disk", text: "The disk is full. Kural stopped, nothing is lost.", button: () => (storage().free ? `Free ${storage().free} GB` : "Look again"),
    run: async () => { const own = storage().free, n = step("disk", { text: own ? "Kural removes copies of finished agents." : "Looking for space." }); await freeStorage(); if (still(n)) endFault("disk"); }, raw: () => `ENOSPC: no space left on device, write\n\nKural keeps ${storage().all} GB here. ${storage().free ? `It can remove ${storage().free} GB: copies of finished agents. Your files are not touched.` : "There is nothing of its own left to remove."}` },
  agent: { short: "Agent stopped", tone: "wait", text: "", start: died },   // the line comes from the chat itself, see cutLine: it stays there until he used it
  crash: { short: "Kural crashed", tone: "wait", text: (f) => "Kural closed unexpectedly. Everything is back" + (f.halted > 1 ? `, ${["", "", "two", "three", "four", "five"][f.halted] || f.halted} answers had stopped.` : f.halted ? ", one answer had stopped." : "."), button: () => (S.chats.some((c) => c.cut) ? "Continue" : ""), run: () => { drop("crash"); for (const c of S.chats) if (c.cut) goOnCut(c); }, raw: "Kural 2.0.0 ended with signal 11 (SIGSEGV) in the graphics process.\nReport: 2026-12-24-2214.dmp", start: crashed,
    kinds: { twice: { text: "Kural closed twice. It runs without your extensions now.", button: "Turn them on", run: () => { drop("crash"); for (const c of S.chats) if (c.cut) goOnCut(c); } } } },
  azure: { short: "Azure DevOps signed out", tone: "wait", text: "Azure DevOps needs you to sign in again.", button: "Sign in", run: () => signThen("azure"), raw: "TF400813: The user is not authorized to access this resource. The token ended today at 08:00.", start: () => outOf("azure", true), end: () => outOf("azure", false), steps: () => S.signing === "azure" && browser() },
  robot: { short: "Robot not reachable", tone: "wait", here: true, text: "cell-robot doesn’t answer.", button: "Try again", run: () => tryAgain("robot", "Kural calls cell-robot."), raw: () => `ssh: connect to host ${S.devices.find((d) => d.id === "cell-robot")?.at || "cell-robot"} port 22: Connection timed out`, start: () => device("no answer"), end: () => device("reachable"),
    kinds: { other: { text: "cell-robot looks like another computer. Was it reinstalled?", button: "Yes, connect", run: () => endFault("robot"), raw: "WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!\nThe fingerprint for the ED25519 key sent by the remote host is\nSHA256:kQ0x9dPfV2mTq1rB6n4uHq8xJw3cYt5eLz7aGs0iRvE." } } },
};
// several at once: the first of these is the one he sees
const ORDER = ["disk", "claude", "git", "login", "limit", "offline", "folder", "slow", "agent", "crash", "access", "azure", "robot"];

// ---------- reading it
const spec = (f) => ({ ...FAULTS[f.id], ...(FAULTS[f.id].kinds?.[f.kind] || {}) }), val = (x, f) => (typeof x === "function" ? x(f) : x);
const applies = (f, c) => !f.wait && (!f.chat || f.chat === c?.id) && (!f.project || f.project === (c?.project || S.projectId));
const sorted = () => [...S.faults].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
function draw(f) {
  const s = spec(f), now = S.faultStep?.id === f.id ? S.faultStep : s.steps?.() || null, o = { ...s, ...(now || {}) }, more = val(o.more, f);
  return { id: f.id, kind: f.kind, tone: now?.tone || s.tone, text: val(o.text, f), button: val(o.button, f) || "", run: o.run ? () => o.run(f) : null, more: more?.length ? more : null, moreText: o.moreText || "", also: now ? now.also || null : s.also || null, raw: val(o.raw, f) || "" };
}
// line: for the line above the chat box, a crash speaks for all chats there. Without it: for a card on the Board, a chat that stopped speaks for itself.
// The chat of a split shows no second Continue of its own while fault(c).id is "cut" (views/agents/Split.vue)
export function fault(c = chat.value, line = false) {
  const f = sorted().find((x) => x.id !== "agent" && applies(x, c)), first = f && (ORDER.indexOf(f.id) < ORDER.indexOf("agent") || (line && f.id === "crash")); return c?.cut && !first ? cutLine(c) : f ? draw(f) : null;
}
export const blocked = (c = chat.value) => S.faults.some((f) => spec(f).stops && applies(f, c)) || !!S.held?.includes(c?.id);   // can the AI work now?
export const needs = (id) => { if (S.fault === id || S.faults.some((f) => f.id === id)) { S.line.focus = Math.random(); return false; } return true; };   // before something that needs Git: false, and the line is there already

// ---------- a failure is known everywhere (FIX.md D9). Ask these, never S.fault. All are reactive and cheap
/** the same sentence and the same button as above the chat box, for a place that shows a failure itself: lineOf("azure") -> {text, button, run, more, raw} or null. Used by: Source Control, Changes, Explorer, Project page, Settings, Board */
export const lineOf = (id) => { const f = S.faults.find((x) => x.id === id); return f ? draw(f) : null; };
const has = (id, pid) => S.faults.find((f) => f.id === id && (!f.project || !pid || f.project === pid));
/** Git is not on this computer: no branches, no commit, no split, "git" is an unknown command. Used by: code-side (Source Control, status bar, terminal), changes (Commit), agents (Split), chat (branch in the head) */
export const gitMissing = () => !!has("git");
/** Azure DevOps is signed out or switched off: a push works, a pull request does not. Used by: changes (after the push: lineOf("azure") or A.signIn("azure")), settings (Connectors) */
export const azureOut = () => { const c = S.connectors.find((x) => x.id === "azure"); return !!has("azure") || !!c?.out || !c?.on; };
/** "ok" | "missing" | "old" | "new" (Claude Code itself) | "plan" (no paid plan) | "out" (signed out) | "limit" | "offline". Used by: settings (AI), code-side ("claude" in the terminal, "claude: command not found" when missing), code-edit (tab completion) */
export const claudeState = () => { const c = has("claude"), l = has("limit"); return c ? c.kind || "missing" : has("login") ? "out" : l && l.kind !== "key" ? "limit" : has("offline") ? "offline" : "ok"; };
/** the folder of this repo is not where it was. Used by: code-side (Explorer, Source Control, terminal), settings (Project page), changes (no commit there) */
export const folderGone = (repo, pid = S.projectId) => { const f = has("folder", pid); return !!f && f.project === pid && f.repo === repo; };
/** Kural may not write here. Used by: code-edit (saving), changes */
export const mayNotWrite = (path, pid = S.projectId) => { const f = has("access", pid); return !!f && (path + "/").startsWith(f.path + "/"); };
/** nothing can be written any more. Used by: code-edit (saving), changes (Commit), agents (Split) */
export const diskFull = () => !!has("disk");
/** this device does not answer: "cell-robot". Used by: agents (robot card), code-side (robot terminal), settings (Devices) */
export const deviceAway = (id) => id === "cell-robot" && !!has("robot");
/** chat c stopped without him: its agent died, or Kural was closed. It stays like this until he presses Continue, writes or discards, also when nothing else is wrong any more.
    null or {why: "agent"|"closed", name, text, button: "Continue", run}. c.status is "ask" meanwhile, so it counts as "Needs you". Used by: agents (Board card), chat (list, stop line), core/Line.vue through fault(c) */
export const stoppedAgent = (c = chat.value) => (c?.cut ? cutLine(c) : null);
/** why a message of chat c waits, a few words for under the message: "Waits for the internet". "" when nothing stops it. Used by: chat, composer */
export const waitWhy = (c = chat.value) => { if (S.held?.includes(c?.id) || c?.cut) return "Waits until you press Continue"; const f = sorted().find((x) => spec(x).stops && applies(x, c)), w = f && spec(f).waits; return w ? "Waits " + val(w, f) : ""; };
/** what Kural itself keeps on the disk, in GB: {all, free}. free = what it can remove. freeStorage() removes it. Used by: settings (General), the line "The disk is full" */
export const storage = () => { const all = S.prefs?.storage ?? 1.2; return { all, free: all > 0.5 ? Math.round((all - 0.3) * 10) / 10 : 0 }; };
export async function freeStorage() { await A.sleep(1500); if (S.prefs.storage > 0.5) S.prefs.storage = 0.3; }

// ---------- changing it
const repoFor = (c) => { const l = project.value.repos.map((r) => r.id); return didOf(c).map((p) => p.split("/")[0]).find((r) => l.includes(r)) || l[0] || ""; };   // the repo this chat works in
export function raise(id, kind = "") {
  if (!FAULTS[id] || S.stage === "old") return; if (S.faults.some((f) => f.id === id)) drop(id, "other"); const c = chat.value, here = FAULTS[id].here;
  S.faults.push({ id, kind, hold: false, halted: 0, wait: false, chat: /^(agent|slow)$/.test(id) ? c?.id : null, project: here ? S.projectId : null, repo: id === "folder" ? repoFor(c) : "", path: id === "access" ? dataOf() : "" }); const f = S.faults.at(-1);
  sync(); spec(f).start?.(f); const n = spec(f).autoEnd; if (!S.faults.includes(f)) return; if (n) A.sleep(n).then(() => { if (S.faults.includes(f)) endFault(id); }); if (spec(f).tone !== "grey" && id !== "agent") tell({ title: "Kural", text: val(spec(f).text, f), chat: c?.id, kind: "note" });
}
// how: "" the cause is gone | "other" another way was taken
function drop(id, how = "") { const f = S.faults.find((x) => x.id === id); if (!f) return; S.faults = S.faults.filter((x) => x !== f); if (S.faultStep?.id === id) S.faultStep = null; spec(f).end?.(f, how); sync(); return f; }
export function endFault(id) {
  focusBox();   const f = drop(id); if (!f) return;
  // he said "not by itself", or it took days: then Kural asks before it goes on
  const l = S.chats.filter((c) => !c.parent && (c.status === "run" || c.queue.length)).map((c) => c.id), n = l.length; if (id === "limit" && n && (f.hold || f.kind === "week" || S.prefs.limit === "ask")) { S.held = l; S.note = { text: `Your limit is free again. Continue with ${names(n, "chat", "chats")}?`, button: "Continue", run: () => { S.note = null; S.held = null; flush(); } }; }
}
export function setFault(id, kind = "") { stopSignIn(); for (const f of [...S.faults]) if (f.id !== id || f.kind !== kind) endFault(f.id); if (id && !S.faults.length) raise(id, kind); }
const sync = () => { S.fault = sorted()[0]?.id || null; };
watch(() => S.fault, (id) => { if (id !== (sorted()[0]?.id || null)) setFault(id); });   // someone wrote S.fault directly

// ---------- repairing it: every step stands in the same line
let turn = 0;
function step(id, o) { S.faultStep = { id, n: ++turn, tone: "grey", run: null, more: null, button: "", ...o }; return turn; }
const still = (n) => S.faultStep?.n === n;
async function install(id, name, then) {
  const n = step(id, { text: `Installing ${name}.` }); for (let s = 1; s <= 5; s++) { await A.sleep(700); if (!still(n)) return; S.faultStep.text = `Installing ${name}, ${s * 8} s.`; }
  await A.sleep(500); if (still(n)) { endFault(id); then?.(); }
}
const inTerminal = (id, cmd) => { if (project.value.none) { copy(cmd); return step(id, { tone: "wait", text: "The command is copied. Run it in a terminal.", button: "Done", run: () => endFault(id) }); } prepare(cmd); step(id, { tone: "wait", text: "The command is in the terminal. Press Enter there.", button: "Show it again", run: () => prepare(cmd) }); };
async function tryAgain(id, text) { const n = step(id, { text }); await A.sleep(1600); if (still(n)) endFault(id); }
async function findIt(f) {
  const r = repo(), n = step("folder", { text: `Looking for ${r}.` }); await A.sleep(1400); if (!still(n)) return;
  step("folder", { tone: "wait", text: `Found it: ${win() ? "C:\\Archive\\" : "~/Archive/"}${r}.`, button: "Use it", run: () => endFault("folder"), moreText: "More options", more: [{ t: "Choose another folder...", run: () => pickFolder(() => endFault("folder")) }, { t: "Look again", run: () => findIt(f) }] });
}
const pickFile = (dir, then) => { const i = Object.assign(document.createElement("input"), { type: "file", webkitdirectory: dir }); i.onchange = () => i.files.length && then(i.files[0]); i.click(); }, pickFolder = (then) => pickFile(true, then), chooseFile = () => pickFile(false, () => { endFault("claude"); if (S.first) raise("login"); });
const copy = (t) => navigator.clipboard?.writeText(t).catch(() => {});
const outOf = (id, v) => { const c = S.connectors.find((x) => x.id === id); if (c) c.out = v; }, device = (state) => { const d = S.devices.find((x) => x.id === "cell-robot"); if (d) d.state = state; };

// ---------- another account takes over
const NAME = { claude: "Claude", key: "Your API key", chatgpt: "ChatGPT" };
const others = (first) => [
  { t: first ? "Use an API key" : accountReady("key") ? "With the API key" : "Add an API key", run: () => (accountReady("key") ? goOnWith("key") : A.settingsPage("AI")) },
  { t: accountReady("chatgpt") ? "With ChatGPT" : "Sign in to ChatGPT", run: () => (accountReady("chatgpt") ? goOnWith("chatgpt") : signThen("chatgpt")) }];
export function goOnWith(id) {
  if (!accountReady(id) || inUse() === id) return; useAccount(id); if (id !== "claude" && !S.model0) S.model0 = S.model; S.model = id === "claude" || id === "key" ? S.model0 || S.model : NAME[id]; if (id === "claude") { S.model0 = ""; S.note = null; }
  for (const c of S.chats) if (c.items.length && (c.id === S.chatId || c.status === "run" || c.queue.length)) { c.items.push({ k: "line", t: `${NAME[id]} continues from here.` }); if (id === "chatgpt") { c.model0 = c.model; c.model = ""; } else if (c.model0) { c.model = c.model0; c.model0 = ""; } }
  for (const f of ["limit", "login"]) { const was = S.faults.some((x) => x.id === f); if (!was) continue; drop(f, "other"); if (f === "limit") back(); }
}
// the first start: he added an API key in the settings instead of signing in
watch(() => S.first && accountReady("key") && S.faults.some((f) => f.id === "login"), (go) => go && goOnWith("key"));
// Claude is free again: Kural asks, it never changes back by itself
async function back() { S.usage = 100; await A.sleep(30000); if (inUse() === "claude") return; S.usage = 3; S.resets = "20:40"; S.note = { text: "Claude is free again.", button: "Back to Claude", run: () => goOnWith("claude") }; }

// ---------- a command that only his Enter starts. It stands in the terminal of the Code form
export async function prepare(cmd) {
  if (project.value.none) return; if (S.page !== "code") A.go("code"); S.termOpen = true; code.value.tab = "term"; const l = A.shell(), t = l && !l.busy && !l.run && (!l.draft || l.draft === cmd) ? l : A.openShell(""); A.useTerm(t.id); t.dir = ""; S.cwd[S.projectId] = ""; t.draft = cmd;
  for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 40)); const e = [...document.querySelectorAll(".win [data-shell]")].find((x) => x.value === cmd); if (e) { e.focus(); e.setSelectionRange(1e6, 1e6); return; } }
}
// the pretend shell asks here first (core/shell.js). true = it was one of ours, and it worked
export async function fixCommand(cmd, sink = () => {}) {
  const c = cmd.trim(); if (/^(brew upgrade claude-code|winget upgrade Anthropic\.ClaudeCode|sudo apt .*claude-code|claude update)$/.test(c)) { await A.sleep(700); sink("claude-code 2.0.14 -> 2.1.9"); sink({ c: "ok", s: "Claude Code 2.1.9 is installed" }); if (S.faults.some((f) => f.id === "claude" && f.kind === "old")) endFault("claude"); return true; }
  if (/^sudo chown -R \$USER \S+$/.test(c) || /^icacls \S+ \/grant/.test(c)) { await A.sleep(400); if (win()) sink("Successfully processed 3 files; Failed processing 0 files"); endFault("access"); return true; } return false;
}

// ---------- jobs: stop them without losing anything, continue later, send what waited
// why: "agent" it died, "closed" Kural was closed. The chat keeps it (c.cut) and shows it until he continues
function halt(c, why = "") {
  if (!c || c.status !== "run") return 0; if (c.t0) { c.spent = A.seconds(c, true); c.t0 = 0; } c.halt = (c.halt || 0) + 1; c.held = false; c.status = "idle"; c.sub = "stopped"; c.stopped = true; for (const i of c.items) { if (i.k === "term" && i.state === "run") { i.state = "ok"; i.off = true; } if (i.live) i.live = false; }
  if (why) { c.cut = why; c.sub = why === "agent" ? "stopped by itself" : "stopped when Kural closed"; if (!c.parent) c.status = "ask"; } return 1;
}
function cutLine(c) {
  const n = didOf(c).length, name = c.parent ? `The ${c.part} agent` : `“${c.title}”`, agent = c.cut === "agent";
  return { id: "cut", why: c.cut, name, tone: "wait", text: agent ? `${name} stopped by itself. ${n > 1 ? `Its ${n} changed files are kept.` : n ? "Its changed file is kept." : "Nothing is lost."}` : `${name} stopped when Kural closed.`, button: "Continue", run: () => goOnCut(c), more: null, moreText: "", also: null, raw: agent ? "Claude Code ended with code 137.\nKilled: not enough memory (npm test used 7.4 GB)." : "" };
}
function goOnCut(c) { focusBox(); c.cut = ""; c.stopped = false; const f = S.faults.find((x) => x.id === "agent" && x.chat === c.id); if (f) drop("agent"); c.status = "idle"; A.goOn(c); if (S.note?.cut && !S.chats.some((x) => x.cut)) S.note = null; }
// it counts as "needs you" as long as it can continue. He wrote something new, or discarded the work: over
watch(() => S.chats.filter((c) => c.cut).map((c) => c.id + c.status + !!A.canGoOn(c) + (c.split?.state || "")).join(), () => { for (const c of S.chats) if (c.cut && c.status !== "ask") { if (c.status === "run" || (!c.parent && !A.canGoOn(c) && c.split?.state !== "stop" && c.split?.state !== "working")) { c.cut = ""; c.stopped = false; if (S.faults.some((f) => f.id === "agent" && f.chat === c.id)) drop("agent"); } else if (!c.parent) c.status = "ask"; } const k = S.faults.find((f) => f.id === "crash" && f.halted); if (k && !S.chats.some((c) => c.cut)) drop("crash"); });
// "What if" touches only a chat that works: the one he looks at, or another one. Nothing works: then a prepared job starts in a new chat
async function worker() {
  const run = S.chats.filter((x) => !x.parent && x.status === "run"), c = run.find((x) => x.id === S.chatId) || run.find((x) => x.project === S.projectId) || run[0]; if (c) { if (c.id !== S.chatId) A.openChat(c.id); return c; }
  if (!S.projects.some((p) => p.id === "weld-cell")) return A.sleep(60).then(() => null); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); if (S.page !== "code") A.go("chat");
  const F = S.files["weld-cell"], built = /MAX_PREFLOW_MS/.test(F["weld-module/weld/preflow.py"]?.text || ""), dark = /--background:\s*#1/.test(F["cell-panel/src/WeldSettings.vue"]?.text || ""), n = A.newChat(); A.send(n, !built ? "Let the operator set a gas pre-flow time, 0 to 5 seconds, default 0.5." : dark ? "Make the panel light" : "Make the panel dark");
  for (let i = 0; i < 40 && n.status !== "run"; i++) await A.sleep(50); return n.status === "run" ? n : null;
}
const firstFile = async (c, f) => { for (let i = 0; i < 80 && c.status === "run" && !didOf(c).length; i++) { await A.sleep(100); if (!S.faults.includes(f)) return false; } await A.sleep(300); return S.faults.includes(f); };
// the agent changes its first file, then it stops. In a split it is one of the agents
async function died(f) {
  f.wait = true; const kid = S.chats.find((x) => x.parent && (x.id === S.chatId || x.parent === S.chatId) && x.status === "run"), c = kid || (await worker()); if (!S.faults.includes(f)) return; if (!c) return void drop("agent");
  f.chat = c.id; if (!(await firstFile(c, f))) return; f.wait = false; if (!halt(c, "agent")) drop("agent");   // it was quicker
}
async function crashed(f) {
  if (!f.kind && Date.now() - (crashed.at || 0) < 120000 && crashed.at > crashed.born) f.kind = "twice"; if (!S.chats.some((x) => x.status === "run")) { f.wait = true; const c = await worker(); if (!S.faults.includes(f) || (c && !(await firstFile(c, f)))) return; f.wait = false; }
  let n = 0; for (const c of S.chats) if (!c.parent) n += halt(c, "closed"); f.halted = n; S.menu = S.dialog = null; crashed.at = Date.now(); S.stage = "opening"; await A.sleep(1100); if (S.stage === "opening") { S.stage = "app"; focusBox(true); } if (!n) { await A.sleep(9000); if (S.faults.includes(f)) drop("crash"); }   // nothing to continue: the line only tells it
}
crashed.born = 0; watch(() => S.epoch, () => (crashed.born = Date.now()));
// the focus never falls on nothing: a button that goes away gives it to the chat box
export function focusBox(always) { const e = document.activeElement, was = always || e?.closest?.(".kline"); if (was) nextTick(() => setTimeout(() => { if (!S.dialog && (!document.activeElement || document.activeElement === document.body)) S.line.focus = Math.random(); }, 30)); }
// when a fault ends, everything that waited goes out: one message in every chat, the next ones follow by themselves (jobs.js)
export function flush() { for (const c of [...S.chats]) if (c.queue.length && c.status !== "run" && !blocked(c)) { const m = c.queue.shift(); A.send(c, m.text, m.chips, { late: true }); } }
watch(() => [S.faults.filter((f) => spec(f).stops).length, S.epoch], ([n, e], [was, e0]) => { if (e === e0 && n < was) flush(); });

// he writes on: a note that only tells something is gone, and so is the line of a crash. What stopped keeps its Continue in its own chat and on the Board
watch(() => [S.chatId, (chat.value?.items.filter((i) => i.k === "me").length || 0) + (chat.value?.queue.length || 0), S.epoch], ([id, n, e], [id0, n0, e0]) => { if (id !== id0 || e !== e0 || n <= n0) return; if (S.note?.once) S.note = null; if (S.faults.some((f) => f.id === "crash" && !f.wait)) drop("crash"); });

// ---------- a notification of the system: a chat he is not looking at needs him, is done or stopped, or Kural is closed. Settings > General: always, when I'm away, never
// S.notice = {title, text, chat, kind: "done" | "ask" | "bad", project, pile: [the ones before it]}. The number on its icon is store.js: badge
const away = () => S.stage === "closed" || document.hidden || !document.hasFocus(), chatOf = (o) => S.chats.find((c) => c.id === o.chat), sees = (c) => A.inSight(c) || (S.page === "board" && S.stage === "app" && (S.boardOf === "all" || S.boardOf === c.project));   // the Board shows every chat, a notification would say it twice
export function tell(o) {
  const c = chatOf(o), m = S.prefs?.notify || "always"; if (m === "never" || S.stage === "old" || !(away() || (m === "always" && !(c ? sees(c) : /chat|code/.test(S.page) && S.stage === "app")))) return;
  show([{ ...o, kind: o.kind || (c?.cut ? "bad" : c?.status === "ask" ? "ask" : "done"), project: S.projects.find((p) => p.id === c?.project && !p.none)?.name || "" }, ...pileNow()].filter((x, i, l) => l.findIndex((y) => y.chat === x.chat) === i).sort((x, y) => RANK[x.kind] - RANK[y.kind]));
}
const RANK = { bad: 0, ask: 1, note: 1, done: 2 };   // what needs him lies on top
const pileNow = () => { if (!S.notice) return []; const { pile = [], hold, ...now } = S.notice; return [now, ...pile]; };
function show(l) {   // "done" goes after 8 seconds, what needs him after 20. The tab keeps the number
  if (!l.length) return void (S.notice = null); const n = Math.random(); S.notice = { ...l[0], n, pile: l.slice(1) }; if (S.stage === "closed") return;
  (async () => { const wait = async (ms) => { do await A.sleep(ms); while (S.notice?.n === n && S.notice.hold); return S.notice?.n === n; }; if (!(await wait(8000))) return; if (S.notice.kind === "done") return void (S.notice = null); S.notice.pile = S.notice.pile.filter((o) => o.kind !== "done"); if (await wait(12000)) S.notice = null; })();
}
// what he opened, answered or deleted meanwhile needs no notification any more
const holds = (o) => { const c = chatOf(o); if (o.kind === "note") return S.faults.length > 0; return !!c && !sees(c) && (o.kind === "done" ? !c.seen && c.status !== "run" : c.status === "ask"); };
watch(() => [S.chatId, S.page, S.stage, S.hid, S.boardOf, S.faults.length, S.chats.map((c) => c.id + c.status + c.seen)].join(), () => { if (!S.notice || S.stage === "closed") return; const l = pileNow(), left = l.filter(holds); if (left.length < l.length) show(left); });
let seen = new Map(), at = -1;
watch(() => S.chats.map((c) => c.id + ":" + c.status).join(), () => {
  const old = at === S.epoch ? seen : null; at = S.epoch; seen = new Map(S.chats.map((c) => [c.id, c.status])); if (!old) return;
  for (const c of S.chats) { const was = old.get(c.id); if (was !== "run" || c.status === "run" || c.parent || (c.stopped && c.cut !== "agent")) continue; if (c.cut) tell({ title: c.title, text: didOf(c).length ? "Its changes are kept." : "Nothing is lost.", chat: c.id }); else if (c.status === "ask") tell({ title: c.title, text: [...c.items].reverse().find((i) => i.k === "ask" && !i.done)?.t || "Kural has a question.", chat: c.id }); else if (c.sub !== "stopped") tell({ title: c.title, text: didOf(c).length ? names(didOf(c).length, "file", "files") + " changed" : firstWords(c), chat: c.id }); }
}, { immediate: true });
// the beginning of an answer without changes
const firstWords = (c) => { const t = String(c.items.findLast((i) => i.k === "ans")?.t || "").replace(/[`*#]/g, "").split("\n")[0]; return t.length > 90 ? t.slice(0, 88).replace(/\s\S*$/, "") + "..." : t; };
export function openNotice() { const { pile = [], ...o } = S.notice || {}; if (!S.notice) return; show(pile); if (S.stage === "closed") openAgain(); S.dialog = null; S.line.pop = false; if (o.chat && S.chats.some((c) => c.id === o.chat)) A.openChat(o.chat); }

// ---------- closing and opening the window
export const working = () => { const l = S.chats.filter((c) => c.status === "run"), kids = l.filter((c) => c.parent), top = l.filter((c) => !c.parent && !kids.some((k) => k.parent === c.id)); return kids.length + top.length; };
export function closeApp(how = "") {   // how: "stop" stops everything | "finish" the agents go on without a window
  if (how === "stop") { S.stoppedN = working(); for (const c of S.chats) if (!c.parent) halt(c, "closed"); } S.menu = S.dialog = null; A.hush(); S.stage = "closed"; if (how !== "finish") return;
  goAlong();
}
// "Fix login on tablet" waits until he looks at it (jobs.js). Without the window of 2.0 it just goes on: Kural is closed, or 1.3 is still there
export function goAlong() { const c = S.chats.find((x) => x.id === "tablet" && x.status === "run"), j = c && A.jobOf?.(c); if (j && !j.at) { c.halt++; c.status = "idle"; j.at = 1; A.goOn(c); } }
/** the update does not wait: what works stops, and can continue in 2.0 */
export const cutWork = () => { for (const c of S.chats) if (!c.parent) halt(c, "closed"); };
export function openAgain() {
  S.stage = "app"; focusBox(true); if (S.notice) show(pileNow()); const n = S.stoppedN; S.stoppedN = 0; if (n) S.note = { cut: true, once: true, get text() { return `${names(S.chats.filter((c) => c.cut).length, "chat", "chats")} stopped when Kural closed.`; }, button: "Continue", run: () => { S.note = null; for (const c of S.chats) if (c.cut) goOnCut(c); } };
}

// ---------- Kural 2.x updates itself, only when he says so
export async function checkUpdate() { await A.sleep(900); if (S.version === "2.0.0") S.update ||= { state: "ready", fails: 0 }; return !!S.update; }
export async function runUpdate() {
  const u = S.update; if (!u) return; S.menu = null; for (const c of S.chats) if (!c.parent) halt(c); S.stage = "opening"; await A.sleep(1600); if (S.stage !== "opening") return; S.stage = "app";
  if (u.fails > 0) { u.fails--; u.state = "failed"; S.menu = "update"; return; } S.version = "2.0.1"; S.update = null; S.note = { text: "This is Kural 2.0.1.", once: true }; A.sleep(6000).then(() => { if (/^This is Kural 2\.0\.1/.test(S.note?.text || "")) S.note = null; }); const l = S.chats.filter((c) => c.stopped); for (const c of l) { c.stopped = false; A.goOn(c); }
}
// a 2.x update that waits for the agents
watch(() => S.update?.state === "wait" && !working(), (go) => go && runUpdate());
// back to 1.3: it does not ask at once to update again
export function goBack() { A.restart("old", "old"); S.back13 = true; }
