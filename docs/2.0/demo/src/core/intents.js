// Words in, action out. Used for typed AND spoken words. No AI here: simple rules, which is also how the quick commands of the real Kural work. Owner: chat
//   handle(words, by)              the entrance for spoken words and Things to try: his own phrases, then like a message in the open chat
//   quick(text, by, c)             "open preflow, line 28", "dark mode", "run the tests": done at once, leaves no trace in the chat. false = these are words for a chat
//   understand(c, text, chips)     a message for chat c: a piece of work (stories.js), an answer (answers.js), several agents, a robot, or a short neutral run
import { S, files, project, code, chat, didOf, base, repoOf, need } from "./store.js";
import * as A from "./actions.js";
import { ACCENTS } from "./colors.js";
import { match, PRE } from "./stories.js"; import { follow } from "./follow.js"; import { answerFor, nearFiles, WHAT } from "./answers.js"; import { firstJob } from "../views/start/open.js";

const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ""), many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const matchFiles = (name) => { const n = plain(name), all = Object.keys(files.value), nm = (p) => plain(base(p).replace(/\.\w+$/, "")); const hit = all.filter((p) => plain(base(p)) === n || nm(p) === n); return hit.length ? hit : n.length > 2 ? all.filter((p) => plain(base(p)).includes(n)) : []; };
const lineOf = (re) => { const p = code.value.active, i = (files.value[p]?.text || "").split("\n").findIndex((l) => re.test(l)); return i + 1; };
// words that Kural hears but that don't matter: "please", "can you", "kural"
const tidy = (raw) => raw.trim().toLowerCase().replace(/[.!?\s]+$/, "").replace(/^(hey |hi |ok(ay)? )?kural,? /, "").replace(/^(please|can you|could you|would you|now|then|just) (please )?/, "").replace(/,? (please|now|for me|thanks|thank you)$/, "");

// ---------- reading code line by line, for the voice in Code
const EXPLAIN = { // for the sample files only: [pattern, what Kural says]
  "preflow.py": [[/^class PreflowSettings/, "The times that belong to this step."], [/^class Preflow\(/, "This is the step itself: gas first, then the arc."], [/^@dataclass/, "Nobody can change these values later."], [/def __post_init__/, "Python runs this check when the settings are made."], [/phase =/, "The name of this step in the cycle."], [/def __init__/, "This sets the step up."], [/super\(\)/, "First what every step needs."], [/self\.signals = /, "It keeps the wires to the cell: gas, arc and wire feeder."], [/self\.settings = /, "And the times you chose."], [/def enter/, "This runs once, when the step begins."], [/started_ms = now_ms/, "It remembers the start time."], [/gas_valve\(open=True\)/, "This line opens the gas valve."], [/def update/, "This runs in every cycle of the controller."], [/elapsed =/, "How long the gas has been flowing."], [/elapsed >=/, "Has it flowed long enough?"], [/return Phase\.IGNITION/, "Then the arc may start."], [/return Phase\.PREFLOW/, "If not, it waits another cycle."], [/MAX_PREFLOW_MS =/, "The longest time the operator may set, in milliseconds."], [/if not 0/, "It refuses times outside the limits."], [/raise ValueError/, "Then it stops with a clear error."], [/gas_preflow_ms: int/, "The normal value: half a second."]],
};
const generic = (l) => (/^\s*$/.test(l) ? "" : /^\s*(import|from|#include|using)\b/.test(l) ? "It brings in code from another file." : /\b(def|function|fn|func)\b|=>\s*\{?$/.test(l) ? "Here a function begins." : /\bclass\b/.test(l) ? "Here a class begins." : /\bif\b/.test(l) ? "It checks a condition." : /\breturn\b/.test(l) ? "It gives back the result." : /\bfor\b|\bwhile\b/.test(l) ? "It repeats the next lines." : /=/.test(l) ? "It stores a value." : /^\s*(#|\/\/|<!--)/.test(l) ? "A note from the author." : "");
export async function explain(from, to) {
  const p = code.value.active, f = files.value[p]; if (!f) return A.kural("Open a file first, then I can explain it."); const L = f.text.split("\n"), me = ++A.READ.n; from = Math.max(1, from || S.caret.line || 1); to = Math.min(L.length, Math.max(from, to || from)); if (from > L.length) return A.kural(`${base(p)} has only ${L.length} lines.`);
  A.go("code"); A.tick("explain"); let said = 0;
  for (let i = from; i <= to && me === A.READ.n && code.value.active === p; i++) { const s = (EXPLAIN[base(p)] || []).find(([re]) => re.test(L[i - 1]))?.[1] || generic(L[i - 1]); if (!s) continue; said++; S.mark = { path: p, from: i, to: i, n: Math.random(), read: true, note: s }; await A.kural(s, { chips: ["file:" + base(p), `arrow:line ${i}`], stay: i < to }); if (S.line.who === "you") return; }
  if (code.value.active === p && !said) A.kural("There is nothing to explain in these lines.");
}
export const stopReading = () => A.hush();

// ---------- quick commands
function openWords(name, line, to, long) {
  const hits = matchFiles(name.replace(/^(the|a|my)\s+/, "").replace(/\s+(file|again)$/, "")); if (!hits.length) { if (long || /\s\S+\s\S+\s/.test(name)) return false; A.kural(`There is no file called “${name}”.`); return true; }
  const say = (p) => { const n = files.value[p].text.split("\n").length; if (line && line > n) { A.openFile(p); return A.kural(`${base(p)} has only ${n} lines.`); } A.openFile(p, line, to); A.tick("goto"); A.kural(line ? `${base(p)}, line ${line}.` : `${base(p)}.`, { ms: 1600 }); };
  if (hits.length === 1) say(hits[0]); else { S.line.choices = []; A.kural(`There are ${hits.length}. Which one?`, { choices: hits.slice(0, 3).map((p) => [p, () => say(p)]), stay: true }); } return true;
}
/** Runs a command he typed and shows it in the chat. In Code it runs in the terminal he sees. */
export async function command(cmd, repo, c = chat.value) {
  if (S.page === "code" && S.termOpen) { if (repo) S.cwd[S.projectId] = repo; const r = await A.run(cmd); if (S.voice.on || !r.ok) A.kural(r.ok ? (r.running ? "It runs now." : "Done, no problems.") : r.why?.say || "That did not work.", r.fix ? { choices: [["Fix it", () => A.fixIt(chat.value, null, true)]], stay: true } : {}); if (!r.ok) A.tick("fails"); return r; }
  if (S.page !== "chat" && S.page !== "code") A.go("chat"); A.name(c, /^(pytest|npm test)/.test(cmd) ? "Run the tests" : cmd, true); c.items.push({ k: "term", repo: repo || S.cwd[c.project] || project.value.repos[0]?.id, cmd, out: [], state: "run" }); const it = c.items.at(-1), r = await A.run(cmd, { repo: it.repo, chatItem: it, pid: c.project });
  if (!r.ok) { if (r.why) { it.why = r.why; it.fix = r.fix; } A.tick("fails"); if (S.voice.on) A.kural(r.why?.say || "That did not work.", { inChat: c.id }); } return r;
}
const PLACE = [[/^(chat|code|board)$/, (w) => A.go(w)], [/^settings$/, () => A.settingsPage(S.settingsPage)], [/^(look|colou?rs?|fonts?|theme)$/, () => A.settingsPage("Look")], [/^(ai|accounts?|usage|limits?)( settings)?$/, () => A.settingsPage("AI")], [/^(connections?|connectors|devices|skills)$/, () => A.settingsPage("Connections")], [/^(voice)( settings)?$/, () => A.settingsPage("Voice")], [/^(shortcuts|keyboard shortcuts|general)$/, () => A.settingsPage("General")],
  [/^(rules|memory|repos|rules and memory|project page|project|access)$/, () => A.go("project")], [/^(preview|running page)$/, () => A.show("preview")], [/^(changes|review|the diff|diff)$/, () => A.review()], [/^terminal$/, () => { A.go("code"); S.termOpen = true; }], [/^(chats|my chats|all chats|history)$/, () => { A.go("chat"); if (S.narrow) S.list = true; else A.quick("", "chats"); }]];
export function quick(raw, by = "type", c = chat.value) {
  const t = tidy(raw); let m; if (!t) return false; const none = project.value.none;
  // commands: "$ git status", "run the tests", "pytest -q"
  if (!none && (raw.trim()[0] === "$" || (m = t.match(/^(?:run|start) (the tests?|tests?|all tests|the panel|the api|npm .+|pytest.*|git .+|docker .+)( again)?$/)) || (m = raw.trim().match(/^(git (?:status|st|diff|log|branch|push|pull|fetch|stash|switch|checkout|add|commit)\b.*|(?:npm|pnpm|yarn) (?:test|run|install|i|ci|start)\b.*|pytest\b.*|docker (?:ps|compose|images|logs)\b.*|ls(?: [-.\/\w]+)*|cd [\w.\/~-]+|cat [\w.\/-]+|pwd)$/)))) {
    let cmd = raw.trim()[0] === "$" ? raw.trim().slice(1).trim() : m[1], repo = S.cwd[S.projectId]; if (!cmd) return false;
    if (/^(the |all )?tests?$/.test(cmd)) { const mine = didOf(c).map(repoOf), r = [code.value.active && S.page === "code" ? repoOf(code.value.active) : "", ...mine, repo, project.value.repos[0]?.id].find((x) => /weld-module|cell-api|cell-panel/.test(x)); repo = r || repo; cmd = r === "weld-module" ? "pytest -q" : "npm test"; } if (/^pytest/.test(cmd) && files.value[PRE]) repo = "weld-module"; if (/^the api$/.test(cmd)) { repo = "cell-api"; cmd = "npm start"; } if (/^the panel$/.test(cmd)) { repo = "cell-panel"; cmd = "npm run dev"; } if (/^npm run dev/.test(cmd) && files.value[PRE]) repo = "cell-panel";
    command(cmd, repo, c); return true;
  }
  if (/^(stop|quiet|be quiet|enough|shut up)$/.test(t)) { if (c.status === "run" && by === "type") A.stopJob(c); else stopReading(); return true; }
  if (/^(mute( me)?|(microphone|voice|mic) off|turn off (the )?(voice|mic|microphone)|turn (the )?(microphone|mic|voice) off|i can.?t speak( now)?)$/.test(t)) { A.voice(false); return true; }
  if (/^(unmute( me)?|(microphone|voice|mic) on|turn on (the )?(voice|mic|microphone)|turn (the )?(microphone|mic|voice) on)$/.test(t)) { A.turnOnVoice ? A.turnOnVoice() : A.voice(true); return true; }
  // places
  if (!none && /^((show|see|open)( me)? )?(the |my |your |all )?changes$|^what (has )?changed$|^review( it| the changes| my changes)?$/.test(t)) { if (!didOf(c).length) A.kural("Nothing is changed in this chat."); else A.review(c.id); return true; }
  if ((m = t.match(/^(?:go to|open|show|show me|switch to|back to|go back to|take me to)(?: the| my)? (.+?)(?: page| view| tab)?$/))) { const p = PLACE.find(([re]) => re.test(m[1])); if (p) { p[1](m[1]); return true; } }
  if ((m = t.match(/^(dark|light)( mode| theme)?$|^(?:switch to |make (?:it|kural|the app|the window) |turn (?:it )?|use )(?:the )?(dark|light)( mode| theme)?$/))) { A.setLook({ mode: m[1] || m[3] }); return true; }
  if ((m = ACCENTS.find((a) => new RegExp(`^(?:(?:use|set|make|change|switch|i want) )?(?:the |my |kural.?s? |a )?(?:(?:accent|colou?r|theme)s? )+(?:to |is |of kural to )?${a.name.toLowerCase()}$|^(?:make )?(?:kural|the app) ${a.name.toLowerCase()}$|^${a.name.toLowerCase()} (?:accent|colou?r|theme)$`).test(t)))) { A.setLook({ accent: m.id }); return true; }
  if (/^(bigger|larger|smaller) (text|letters|font)$|^(make|set) the (text|letters|font) (bigger|larger|smaller) in kural$/.test(t)) { A.setLook({ size: Math.min(18, Math.max(11, S.look.size + (/smaller/.test(t) ? -1 : 1))) }); return true; }
  if ((m = t.match(/^(?:go to|open|switch to)(?: the)?(?: project)? (.+?)(?: project)?$/))) { const p = S.projects.find((x) => !x.none && x.name.toLowerCase() === m[1]); if (p) { A.openProject(p.id); return true; } }
  if ((m = t.match(/^(un)?pin (?:the )?(?:project )?(.+?)(?: project)?(?: (?:on|to) (?:the )?top)?$/)) && (m[2] === "this" || S.projects.some((x) => x.name.toLowerCase() === m[2]))) { const p = m[2] === "this" ? project.value : S.projects.find((x) => x.name.toLowerCase() === m[2]); if (!p.none && S.pins.includes(p.id) === !!m[1]) A.pinProject(p.id); return true; }
  if (/^(what|who) needs me( now)?$|^what is waiting( for me)?$|^anything (for me|new)$/.test(t)) { A.go("board"); if (!need.value) A.kural("Nothing needs you."); else if (S.voice.on) { const l = S.chats.filter((x) => x.status === "ask" && !x.parent).map((x) => x.title); A.kural(`${many(l.length, "chat")} ${l.length > 1 ? "need" : "needs"} you: ${l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0]}.`); } return true; }
  if (/^(new chat|start a new chat|open a new chat)$/.test(t)) { A.newChat(); A.go(S.page === "code" ? "code" : "chat"); return true; } if (/^(open|add|import) (a |my |another )?folder$|^clone (a )?repo$|^(new|start a new|make a new) project$/.test(t)) { S.dialog = { name: "project", step: /clone/.test(t) ? "clone" : /folder/.test(t) ? "folder" : undefined }; return true; }
  if (/^(connect|sign in|log in) (to |with )?(azure( devops)?|github|jira|figma)$/.test(t)) { A.settingsPage("Connections"); return true; } if (none) return false;
  // rules and memory: one grey line in the chat says it, with Undo
  if ((m = raw.trim().match(/^(?:please |kural,? )*(?:remember|don.t forget|note|merk dir)(?: that| this)?[:,]? (.{4,})$/i))) { A.remember(m[1], c.project, seen(c, m[1])); return true; }
  if ((m = raw.trim().match(/^(?:always|never|from now on,?) .{4,}$/i))) { A.addRule(raw.trim(), c.project, seen(c, raw)); return true; }
  // files and lines
  if ((m = t.match(/^(?:open|show me|show|go to)(?: me)?(?: this)?(?: file)? (.+?)(?:,? (?:and )?(?:go to |at |jump to |on )?line (\d+)(?: to (\d+))?)?$/)) && !/^line \d|^(me )?(how|what|why|where|all|every)\b/.test(m[1])) { if (openWords(m[1], +m[2] || 0, +m[3] || 0, /^show/.test(t) && !m[2])) return true; }
  if ((m = t.match(/^(?:go to |jump to )?line (\d+)(?: to (\d+))?$/))) { const p = code.value.active; if (!p) { A.kural("Open a file first."); return true; } const n = files.value[p].text.split("\n").length; if (+m[1] > n) { A.kural(`${base(p)} has only ${n} lines.`); return true; } A.openFile(p, +m[1], +m[2] || 0); A.tick("goto"); return true; }
  if (/^(explain|read|what does|what is|what's)\b/.test(t) && (S.page === "code" || /\blines? \d/.test(t))) {
    if ((m = t.match(/lines? (\d+)(?: (?:to|until|and|-) (\d+))?(?:.*?(?:next|following|after).*?(\d+)|.*?(\d+) lines)?/))) { explain(+m[1], +(m[2] || 0) || (m[3] || m[4] ? +m[1] + +(m[3] || m[4]) : +m[1])); return true; } if (/^(what does|what is|explain|tell me about) (this|the) (whole )?file( do| for)?$/.test(t)) { const f = base(code.value.active || ""); A.kural(f ? WHAT[f] || `${f} has ${files.value[code.value.active].text.split("\n").length} lines. Ask in the chat for more.` : "Open a file first.", { ms: 6000 }); return true; }
    if (/^(explain|read|what does|what is) (this|here|these|these lines|this line)( do| mean)?$/.test(t)) { explain(S.caret.from, S.caret.to); return true; } if (/^(explain|read) (this|the) (function|method)$/.test(t)) { const l = lineOf(/def enter|function|=> \{/); explain(l || 1, (l || 1) + 8); return true; }
  }
  if ((m = t.match(/^(?:find|search for|search|look for) (.+)$/))) { A.quick(m[1].replace(/^(the|a) /, "")); A.tick("find"); return true; }
  // what is there already
  if (/^(keep|keep it|keep them|keep all|yes keep it)$/.test(t) && Object.keys(S.pending).length) { A.keep(); return true; }
  if (/^(undo|undo it|undo that|undo this|take (it|that) back|revert( it)?)$/.test(t)) { const l = lastChange(c); if (S.page === "code" && Object.keys(S.pending).length) A.undo(); else if (l.length && A.didState(c, l).open.length) { const r = A.undoFiles(c, l); if (!r && c.items.slice(c.items.indexOf(l.at(-1))).some((x) => x.k === "me" && !x.joined)) c.items.push({ k: "line", t: `Undone: ${many(new Set(l.flatMap((x) => x.f.map((y) => y[0]))).size, "file")} of “${short(c, l)}”` }); if (r) A.kural(r.t, { choices: [["Undo anyway", () => A.undoFiles(c, l, true)], ["Look first", () => A.review(c.id)]], stay: true }); } else A.kural("There is nothing to undo.", { ms: 1800 }); return true; }
  if (/^(fix it|fix this|fix that|repair it|fix the (failing )?tests?)$/.test(t)) { if (A.previewWords?.(raw)) return true; const it = c.items.findLast((i) => i.k === "term" && i.state === "err" && !i.old); if (it || S.page === "code") { A.fixIt(c, it, !it); return true; } }
  if (/^commit( it| this| everything| the changes| my changes)?( and push( it)?)?$|^push( it| this| the changes)?$|^(make|open|create|send) (a |the )?(pull request|pr)s?$/.test(t)) { if (!didOf(c).length) A.kural("There is nothing to commit in this chat."); else A.openCommit ? A.openCommit(c.id) : A.review(c.id); return true; }
  if (/^(go|go ahead|start|build it|do it|yes|ok|okay)$/.test(t)) { const p = c.items.findLast((i) => i.k === "plan" && i.state === "open"); if (p && !c.items.some((i) => i.k === "ask" && !i.done)) { A.build(c, p); return true; } }
  if (/^(go on|continue|carry on|weiter)$/.test(t) && c.items.at(-1)?.k === "stop" && A.canGoOn(c)) { A.goOn(c); return true; }
  return false;
}
// the last answer that still has something to undo, also when he only asked something since. short: the message it belongs to
const parts = (c) => { const out = []; for (const i of c.items) { if (i.k === "me" && !i.joined) out.push([]); else if (i.k === "files" && i.f.length) (out.at(-1) || out[out.push([]) - 1]).push(i); } return out; }, lastChange = (c) => parts(c).findLast((l) => l.length && A.didState(c, l).open.length) || [];
const short = (c, l) => { const t = c.items.slice(0, c.items.indexOf(l[0])).findLast((x) => x.k === "me" && !x.joined)?.t || c.title; return t.length > 48 ? t.slice(0, 46).trim() + "..." : t; };
// the line about a rule or the memory needs a chat that is on the page
const seen = (c, words) => { if (S.page !== "chat" && S.page !== "code") A.go("chat"); A.name(c, words); return c; };

// ---------- words for a chat
const LANG = /\b(french|spanish|italian|polish|czech|turkish|portuguese|dutch|chinese|japanese|hindi|tamil)\b/;
/** What these words mean in chat c: a function that does it, or null when the demo does not know them. */
function meaning(c, text, chips = []) {
  const t = tidy(text), picks = chips.some((x) => x.k === "element"); if (project.value.none) return () => firstJob(c, text, chips);   // no folder yet: the first file makes one
  if (A.takesFix?.(text, chips)) return () => A.fixChips(c, text, chips) || neutral(c, text, chips);   // "Fix this." with a failed command or a problem as a chip: repair.js (code-side)
  if (!picks && c.alone !== text && !LANG.test(t) && /\b(split|share) (it|this|that|the work)\b|\b(two|three|four|five|six|\d) agents\b|\bsplit into agents\b|translate (the )?(whole|entire|all|panel|everything)|translate .*(panel|texts|pages)/.test(t)) return async () => { c.alone = text; const r = await A.split(c, text, chips); c.alone = ""; if (r === false) neutral(c, text, chips); };
  if (/\brestart\b.*\b(robot|program|controller|cell-robot)\b|\b(robot|program)\b.*\brestart\b/.test(t) && !/^(how|what|why|when)\b/.test(t) && A.prepareRobot) return () => { const dev = S.devices.find((d) => t.includes(d.id)) || S.devices.find((d) => d.machine) || { id: "cell-robot" }; if (c.isNew) A.name(c, `Restart ${dev.id}`); A.mine(c, text, chips); A.prepareRobot(c, dev.id); };
  const f = follow(c, text, t, chips); if (f) return f;   // "and the same for wire speed", "a bit more", "yes, do it" after an offer
  const w = match(text, chips, c.project); if (w) return () => A.begin(c, w.st, text, chips);
  const sm = t.match(/^show me (?:the )?(.+?)(?: code| line| part)?$/), a = answerFor(text) || (sm && answerFor(`Where is ${sm[1]}?`)); if (!a) return null;
  return () => { A.name(c, a.title); A.mine(c, text, chips); if (/cycle/.test(a.title)) A.tick("long"); return A.work(c, [...(a.read ? [A.look(a.read[0], a.read[1], a.read[2] || [], 1200)] : [[() => {}, 500]]), A.say(() => a.t(files.value))], { cost: 0.5, t }); };
}
export const knows = (c, text, chips) => !!meaning(c, text, chips);
// nothing prepared: a short run, and one line that says what this is
function neutral(c, text, chips) {
  A.name(c, text || chips[0]?.t); A.mine(c, text, chips); const l = nearFiles(text + " " + chips.map((x) => x.t).join(" "));
  return A.work(c, [A.look("Read the project", "Reading the project", null, 700), ...(l.length ? [A.look(`Read ${many(l.length, "file")}`, `Reading ${many(l.length, "file")}`, l, 1100)] : [[() => {}, 900]]), [() => A.demo(c), 0]], { cost: 0.3, t: text.toLowerCase() });
}
export async function understand(c, text, chips = []) {
  if (S.page !== "chat" && S.page !== "code") A.go("chat"); if (!project.value.none && !chips.some((x) => x.k === "element") && A.previewWords?.(text)) return;
  const f = meaning(c, text, chips); return f ? f() : neutral(c, text, chips);
}

/** The entrance for spoken words, for Things to try, and for words from a page without a chat. */
export async function handle(words, by = "type") {
  const raw = words.trim(); if (!raw) return; A.READ.n++; if (S.line.take?.(raw)) return; const t = tidy(raw), ch = S.line.choices; if (by === "voice") A.tick("voice");
  const mine = S.voice.own.find((x) => x.say.trim().toLowerCase() === t); if (mine && mine.does.trim().toLowerCase() !== t) return handle(mine.does, by);
  if (ch.length) { const N = { one: 1, two: 2, three: 3 }, i = N[t] || /^\d$/.test(t) ? (N[t] || +t) - 1 : ch.findIndex(([l]) => l.toLowerCase() === t); S.line.choices = []; if (ch[i]) { const d = ch[i][1]; return typeof d === "function" ? d() : pickKey(d); } }
  if (!/chat|code/.test(S.page) && !quickOnly(raw)) A.newChat(); return A.send(chat.value, raw, [], { by });
}
const quickOnly = (raw) => /^(go|open|show|switch|dark|light|run|find|search|what needs|who needs|bigger|smaller|colou?r|stop|mute|unmute|turn|\$)/i.test(raw.trim());
export function pickKey(k) { return k === "split-go" ? A.startSplit() : A.answer(k); }
export const fix = (c = chat.value) => { const it = c?.items.findLast((i) => i.k === "term" && i.state === "err" && !i.old); return A.fixIt(c, it || null, !it && S.page === "code"); };
