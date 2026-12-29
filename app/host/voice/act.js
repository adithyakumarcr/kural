// Doing what he said, on this computer, in one path: a yes that is waited for, a number of a list, a card, a command Kural knows (commands.js),
// something on the screen by its name (the page says what is there, so there is no list to keep here). Everything else is for the talker
// (talker.js); when that finds that the program itself is meant, Claude's quick model chooses from the same things (choose.js). Several names fit:
// he gets numbers. It never guesses.
// What deletes, commits, runs, sends or allows something is asked back first, and only the next sentence can be the yes. A card for a machine
// takes no word at all: the engine wants a held key, and nothing here can say that one is held. test/safety.test.js proves it.
const { BOARD } = require("../../protocol/messages.mjs"), C = require("./commands"), N = require("./names"), { choose } = require("./choose"), { safe, programs } = require("./safe");
/** On the screen or in the editor: things that need his yes. A name that is not here and still does harm asks in its own dialog, as with the mouse. */
const HARM = /\b(delete|remove|discard|clear|empty|forget|reset|erase|commit|push|pull|pull request|merge|rebase|run|start|restart|build|build it|execute|install|uninstall|update|deploy|send|sign (?:in|out)|log (?:in|out)|trust|auto|allow|always|turn off|overwrite|replace all|anyway|take back|go back to here|import|quit|undo (?:all|the|everything)|connect|take out|as it came|close kural|stop and close)\b|^(?:bring over|clone)$|^use (?:it|all|this role)\b|^add$/i;
const HELP = "Say what you want: open a file, go to line 20, next error, search for a word, new chat, show changes, commit, or the name of anything on the screen. For everything else just talk with me.";
/** On a permission card, what one yes is not enough for: it deletes, sends away, or changes the computer. Then he hears it once more. */
const RISK = /\b(rm|rmdir|unlink|shred|delete|del|remove|uninstall|purge|prune|clean|drop|truncate|reset|restore|checkout|rebase|force|push|publish|deploy|release|merge|commit|kill|killall|pkill|sudo|doas|chmod|chown|mv|dd|mkfs|curl|wget|ssh|scp|rsync|install|update|upgrade|systemctl|osascript|diskutil|launchctl|tccutil|csrutil|trash|srm|brew|softwareupdate|installer|networksetup|scutil|pmset|tmutil|ditto|hdiutil|eject|shutdown|reboot|winget|icacls|taskkill|powershell|pwsh|remove-item|set-itemproperty|stop-process|dscl|nvram|spctl|fdesetup|sysadminctl|pfctl|chflags|crontab|wipefs|fdisk|parted|poweroff|halt|schtasks|vssadmin|bcdedit|netsh|robocopy|msiexec|clear-(?:recyclebin|content|disk)|format-volume)\b|\s-f\b|\n/i, STOOD = 1500, HEARD = 900;
/** Everyday words that change the computer only as the name of a program: `open x.dmg`, `defaults write`, `format d:`. */
const PROGRAM = /(?:^|[;&|(`\n]|\b(?:env|nohup|xargs|exec|time)\s)\s*(?:\w+=\S*\s+)*(?:\S*\/)?(?:open|defaults|security|format|reg|at|del|net|sc|service|bless|mas|erase|rd|ri|cipher)(?:\.exe)?\s/i;
const YES_FOR = 40000, HOLD = "This is for a machine. It needs your key: hold Enter on its card.", NO_STOP = "I can’t stop a machine. Use its emergency stop.", FIRST = "A question is open. Say allow, or no.", NOT = "All right, not done.", LOOK = "This one can’t be undone. Open its card first, then say allow.", LATE = "No answer. Nothing was done.", CANT = "That isn’t possible now.", SYMBOLS = 400;
const did = (say) => ({ what: "did", ...(say ? { say } : {}) }), bad = (say) => ({ what: "bad", say }), CHAT = { what: "chat" }, base = (p) => p.split("/").pop(), dir = (p) => p.split("/").slice(0, -1).join("/"), short = (t, n = 160) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** What he reads when it is done. What he sees anyway needs no voice. */
const PAGES = { chat: "The chat.", code: "Code.", ...(BOARD ? { board: "The board." } : {}), settings: "The settings." }, SETS = { Look: "Colours and themes.", AI: "AI.", Roles: "Roles.", Skills: "Skills.", Shortcuts: "Shortcuts.", Devices: "Remote PC.", Connectors: "Connectors.", Plugins: "Plugins.", KuralRules: "Kural Rules.", Voice: "Voice.", General: "General." }, KEYS = { zoomIn: "Bigger.", zoomOut: "Smaller.", zoomReset: "Normal size.", next: "The next project.", prev: "The previous project.", projects: "Your projects.", manage: "Manage project.", closeProject: "Closing the project.", nextChat: "The next chat.", prevChat: "The previous chat.", closeChat: "The chat is closed. It is still in the list.", splitChatRight: "Split.", splitChatDown: "Split." };
const NAV = { back: "Back.", forward: "Forward.", lastEdit: "Your last change.", down: "Down.", up: "Up.", top: "The top.", end: "The end.", closeTab: "Closed.", nextTab: "The next file.", prevTab: "The previous file.", save: "Saved.", definition: "The definition.", references: "Where it is used.", sidebar: "The side bar.", panel: "The panel.", terminal: "The terminal.", explorer: "The Explorer.", scm: "Source Control.", nextChange: "The next change.", prevChange: "The previous change.", keep: "Kept.", undo: "Undone." };

/** can: {files(project) -> [path], lines(project, path) -> how many, 0: unknown, empty(chat) -> yes: nothing was said in it, editor(project) -> {path, line} | null, open(project, path, line, to), ask(project, name, args) -> {ok, v}, coded(project), page(), projects(), recent(project) -> [path],
 *  cards(chat) -> [{id, what, t, buttons: [[label, key]], qs}], answer(chat, card, key), picks(chat, card, answers), go(name, args): "voice.do", page_(name, args) -> its answer, screen() -> [{id, t}]: what he could click now,
 *  last() -> what Kural said last (the id of a say), spoke() -> when the talker last spoke, tests(project) -> [{repo, cmd}],
 *  opens: Code may need a few seconds the first time, that is waited for,
 *  commands(project, words) -> [{id, t, yes}] of the editor, plan(chat), commit(chat, plan, what), quick(prompt, system, signal), hush(), again() -> yes, read(chat) -> yes, faster(by) -> yes} */
/** A password is typed by his own hand in the page: his yes only says that he has. */
const may = (c) => (c.page === "type" ? "Have you typed it?" : "Shall I allow it?");
module.exports = (can) => {
  const seen = new WeakMap(); let ask = null, part = null, list = null;            // ask: what a yes does: {say, run, no: what a no does, late: when nobody answers}. It stands until it is answered, whatever else was heard. part: answers so far to a card with several questions. list: the numbers on his screen, exactly as long as the page shows them: {l: [run], shown}
  const entries = (l) => { let e = seen.get(l); if (!e) seen.set(l, (e = l.map((p) => { const t = base(p), dot = t.lastIndexOf("."); return { t, path: p, ext: dot > 0 ? t.slice(dot + 1).toLowerCase() : "", words: N.split(t) }; }))); return e; };
  /** He hears what it is, then his next sentence decides. */
  function sure(say, run, o = {}) { ask = { say: short(say, 260), run, ...o, until: Date.now() + YES_FOR }; return { what: "ask", say: ask.say, tell: true }; }
  const keep = (q, say) => { ask = { ...q, h: null, until: Date.now() + YES_FOR }; return { what: "ask", say: `${say} ${q.say}` }; };
  /** A question counts as long as it was the last thing Kural said: a yes to something else must never reach it. */
  const valid = (q) => Date.now() < q.until && (!q.h || q.h.id === can.last());
  /** The page does it, and he reads what; or why not. */
  async function show(name, args, say) { const r = await can.page_(name, args); return !r?.ok || r.v?.no ? bad(r?.v?.no || CANT) : did(r.v?.t || say); }
  /** A menu, a window or a box that lies over the page goes first. null: there is none. */
  async function shut(name = "shut") { const r = await can.page_("key", { name }); return r?.ok && r.v?.t ? did(r.v.t) : null; }
  /** One: do it. Several: numbers. */
  function several(project, r, run, sub) {
    if (r.one) return run(r.one); if (!r.many) return null;
    const shown = { what: "pick", say: "Which one?", list: r.many.map((x, i) => ({ n: i + 1, t: x.t, sub: sub(x) })) }; list = { l: r.many.map((x) => () => run(x)), shown }; return shown;
  }
  /** "Open readme" is often heard as "open read" when no names of his files help the listener. */
  const README = /^(?:the |my )?(?:(?:read|reed|raid|red|rad)[ -]?(?:me|mi|my)|read|reed|red)(?= (?:in|from|of|dot) |\.\w|$)/;
  /** What people call a file besides its name: "the deploy script". */
  const SORT = / (?:document|doc|script|config|configuration|workflow|module|component|class|page|view|code|source)$/;
  async function filesLike(project, q, all = "") {
    if (all) { const n = N.split(all).join(""), l = entries(await can.files(project)).filter((x) => N.split(x.t).join("") === n); if (l.length === 1) return { one: l[0] }; }
    const r = await fits(project, q); if (r.one || r.many) return r; if (README.test(q)) return fits(project, q.replace(README, "readme")); return SORT.test(q) ? fits(project, q.replace(SORT, "")) : r;
  }
  /** Whisper cut the name off and wrote so: "Open pre-." The files that begin like that, what he had open first. null: none. */
  const CUT = /[a-z]-[\s.,!?]*$/i;
  /** It also writes such a name without the dash: "Open pre." Then three letters are needed, and no everyday word. Asked only when nothing has that name. */
  const beginning = (project, q) => (N.split(q).join("").length < 3 || /^(?:the|this|these|them|those|that|you|your|her|him|his|one|more|some|something|any|anything|else|file|files|folder|code)$/.test(q) ? null : begins(project, q));
  async function begins(project, q) {
    const n = N.split(q).join(""), recent = can.recent(project), l = n.length < 2 ? [] : entries(await can.files(project)).filter((x) => x.words.join("").startsWith(n)).sort((a, b) => recent.includes(b.path) - recent.includes(a.path)); return l.length ? (l.length === 1 ? { one: l[0] } : { many: l.slice(0, 5) }) : null;
  }
  async function fits(project, q) {
    const m = /^(.+?) (?:in|from|of) (?:the )?(.+?)(?: folder| repo| repository)?$/.exec(q), all = entries(await can.files(project)), now = can.editor(project)?.path, recent = can.recent(project); let l = all;
    const look = (words, from) => N.rank(words, from).map((x) => ({ ...x, score: x.score + (x.path === now ? 0.02 : recent.includes(x.path) ? 0.04 : 0) + (now && dir(now) === dir(x.path) ? 0.01 : 0) })).sort((a, b) => b.score - a.score);
    const whole = N.choose(look(q, l)); if (whole.one || whole.many || !m) return whole;
    const where = N.split(m[2]).join(""); l = all.filter((x) => dir(x.path).split("/").some((d) => N.split(d).join("") === where)); if (!l.length) { const dirs = [...new Set(all.flatMap((x) => dir(x.path).split("/")))].filter(Boolean).map((t) => ({ t, words: N.split(t) })), alike = dirs.filter((x) => N.sound(x.words.join("")) === N.sound(m[2].replace(/ /g, ""))), d = N.choose(N.rank(m[2], dirs)).one || (alike.length === 1 && alike[0]); if (d) l = all.filter((x) => dir(x.path).split("/").includes(d.t)); } return l.length ? N.choose(look(m[1], l)) : {};
  }
  const has = (n) => `${n} ${n === 1 ? "line" : "lines"}`;
  const openFile = (project, { line, to } = {}) => async (x) => {
    const n = line ? await can.lines(project, x.path) : 0; if (n && line > n) { can.open(project, x.path); return did(`Opened ${x.t}. It has ${has(n)}.`); } if (n && to > n) to = n > line ? n : undefined;
    can.open(project, x.path, line, to); return did(`Opened ${x.t}${line ? `, line ${line}${to ? ` to ${to}` : ""}` : ""}.`);
  };
  async function folder(project, q) {
    const all = [...new Set((await can.files(project)).flatMap((p) => { const l = p.split("/").slice(0, -1); return l.map((_, i) => l.slice(0, i + 1).join("/")); }))].map((path) => ({ path, t: base(path), words: N.split(base(path)) })), fit = (w) => N.choose(N.rank(w, all)), r = fit(q);
    return several(project, r.one || r.many ? r : fit(`${q}s`), (x) => nav(project, "command", `voice:folder ${x.path}`, `The folder ${x.t}.`), (x) => dir(x.path));
  }
  const noFile = (q) => bad(`I found no file called “${short(q, 60)}”.`);

  async function named(project, a) {
    const r = await can.ask(project, "names", {}).catch(() => null), here = r?.ok ? r.v : null, sub = (x) => `${base(x.path)}, line ${x.line}`, go = (x) => { can.open(project, x.path, x.line, x.to); return did(`${x.t}, line ${x.line}.`); };
    const last = (n) => n.replace(/\(.*$/s, "").split(/[.:#]+/).filter(Boolean).pop() || n, rows = (v) => (v?.list || []).slice(0, SYMBOLS).map((x) => ({ ...x, path: x.path || v.path, words: N.split(last(x.t)) }));
    const mine = N.choose(N.rank(a.q, rows(here))); if (mine.one || mine.many) return several(project, mine, go, sub);
    if (!a.sure && !a.where) { const f = await filesLike(project, a.q); if (f.one || f.many) return several(project, f, openFile(project), (x) => dir(x.path)); }
    const w = await can.ask(project, "names", { q: N.spoken(a.q).words.join(" ") }).catch(() => null), far = N.choose(N.rank(a.q, rows(w?.ok ? w.v : null))); if (far.one || far.many) return several(project, far, go, sub);
    return a.sure || (!a.where && a.q.split(" ").length <= 2) ? bad(`I found no “${short(a.q, 60)}” here.`) : CHAT;
  }
  const CHATS = { closeTab: "closeChat", nextTab: "nextChat", prevTab: "prevChat" };
  async function nav(project, what, q, word = NAV[what]) {
    if (what === "back") { const r = await shut(); if (r) return r; }
    if (can.page() !== "code") { if (what === "back") return show("back", undefined, word); if (/^(down|up|top|end)$/.test(what)) return show("scroll", { to: what }, word); if (CHATS[what] && can.page() === "chat") return show("key", { name: CHATS[what] }, KEYS[CHATS[what]]); can.go("code"); if (/^(closeTab|nextTab|prevTab|undo|keep)$/.test(what)) return bad("That works in Code. It is open now."); for (let i = 0; i < 40 && !can.coded(project) && can.opens; i++) await new Promise((r) => setTimeout(r, 200)); } if (!can.coded(project)) return bad("Code is still starting.");
    const r = await can.ask(project, "nav", { what, ...(q ? { q } : {}) }); if (!r?.ok) return bad(r?.v?.t || "That didn’t work."); const t = r.v?.t || ""; return t ? { what: "did", say: short(t, 200), tell: true } : did(word);
  }

  /** A word or two that fit nothing and were hardly heard: a sound, no sentence. */
  async function meaning(s, text, sure = true) {
    const l = list, r = await meant(s, text, sure); if (r.what !== "chat" || r.t || sure || C.plain(text).split(" ").length > 2) return r;
    if (!l) return { what: "none" }; list = l; return { ...l.shown, say: `I heard: “${short(text.replace(/[.,!?\s]+$/, ""), 40)}”. Which one?` };
  }
  /** Is this for the talker, as far as it can be said without doing anything? Then it may begin to think before he has quite finished. */
  const talks = (at, text) => !ask && !list && !can.cards(at.chat).length && !C.parse(text) && !C.yes(text) && !C.refuses(text) && !C.alone(text) && C.plain(text).split(" ").length > 1;
  async function meant(at, text, sureOf) {
    const { chat } = at, cards = can.cards(chat), a = C.parse(text), l = list, q = ask && valid(ask) ? ask : null, no = C.refuses(text), few = C.plain(text).split(" ").length <= 2; list = ask = null;       // whatever he says now, the page takes the list away, unless it gets one again
    if (a?.do === "machine") return { ...bad(NO_STOP), tell: true };
    if (q) {
      if (C.yes(text)) return sureOf && (!q.h || q.h.heard.ms > HEARD) ? q.run() : { ...keep(q, "Was that a yes?"), tell: true }; if (no || /^(cancel|stop|never mind|nothing|leave it|close|go back|back)$/.test(C.plain(text))) return q.no ? q.no() : did(NOT);
      if (!a && (few || !sureOf)) return keep(q, `I heard: “${short(text.replace(/[.,!?\s]+$/, ""), 40)}”.`); await q.late?.();       // half a word is no answer: the question stays. Anything else he says means something else
    }
    if (l) { const n = C.choice(text); if (n === 0) return did(); if (n) list = l; if (n > l.l.length) return { ...l.shown, say: `The list ends at ${l.l.length}.` }; if (n) return pick(n); }
    if (cards.length) { const r = await card(chat, cards, text, a, sureOf); if (r) return r; }
    if (no) { const r = await shut(); if (r) return r; } if (no || C.yes(text)) return CHAT;      // to what the talker said last: it can start work with it, and allow nothing
    if (a) { const r = await run(at, a, text); if (r) return r; }
    return choice(at, text);
  }
  /** A card waits. A question takes one of its answers at once; a permission asks back what it is about. null: his words are about something else. */
  async function card(chat, cards, text, a, sureOf) {
    const c = cards.at(-1), t = C.plain(text), no = C.refuses(text), robot = cards.find((x) => x.what === "robot"), label = (x) => x.buttons.find((b) => b[0] && C.plain(b[0]) === t);
    if (a?.do === "card") return { what: "did", say: c.what === "robot" ? HOLD : spokenCard(c), tell: true };
    if (robot && (C.agrees(text) || label(robot)) && !no) return { ...bad(HOLD), tell: true };       // also when another card lies beside it: a yes could be meant for this one
    if (c.what === "robot") return no ? (await can.answer(chat, c.id, "no"), did("Not sent.")) : null;
    if (c.qs?.length) {
      if (/^(?:skip|skip (?:it|this|that|the question))$/.test(t)) { part = null; await can.answer(chat, c.id, "skip"); return did("Skipped."); }
      if (part?.id !== c.id) part = { id: c.id, answers: {} }; const now = c.qs.find((x) => !(x.q in part.answers)), n = C.choice(text), hit = n && now.opts[n - 1] ? now.opts[n - 1] : N.choose(N.rank(t.replace(/^(?:take|use|choose|pick|i want|i'd say|the answer is|answer) /, ""), now.opts.map((o) => ({ ...o, words: N.split(o.t) })))).one; if (!hit) return null;
      part.answers[now.q] = hit.t; const next = c.qs.find((x) => !(x.q in part.answers)); if (next) return { what: "did", say: asked(next), tell: true }; const all = part.answers; part = null; await can.picks(chat, c.id, all); return did(`${hit.t}.`);
    }
    const refuse = c.buttons.some((x) => x[1] === "no") ? async () => { await can.answer(chat, c.id, "no"); return did("Not allowed."); } : null; if (no) return refuse && refuse();
    const b = label(c) || (C.agrees(text) && c.buttons[0]); if (b) {
      const allow = async () => { if (await hidden(c)) return bad(LOOK); await can.answer(chat, c.id, b[1]); return did(`${b[0]}.`); }, clear = sureOf && ((C.yes(text) && !((can.spoke?.() || 0) > c.at)) || b === label(c) || /^(?:allow|run|do|accept|approve)(?: (?:it|this|that))?$/.test(t));
      // one yes: the only card, he sees it, it has stood there while he spoke, and the engine finds nothing special in it (else it would not offer "Always")
      if (clear && cards.length === 1 && b[1] === "yes" && /^(permission|files)$/.test(c.what) && c.buttons.some((x) => x[1] === "always") && !(typeof c.code === "string" && (c.t.length + c.code.length > 400 || RISK.test(`${c.t} ${c.code}`) || PROGRAM.test(c.code))) && Date.now() - c.at > STOOD && (await can.page_("key", { name: "sees" }))?.v?.t) return allow();
      return sure(`${wants(c)}${b === c.buttons[0] ? "" : ` ${b[0]}.`} ${may(c)}`, allow, refuse ? { no: refuse } : {});
    }
    return a?.do === "send" ? { ...bad(FIRST), tell: true } : null;
  }
  const asked = (q) => `${q.q} ${q.opts.map((o, i) => `${i + 1}: ${o.t}.`).join(" ")}`, spokenCard = (c) => (c.qs?.length ? asked(c.qs[0]) : `${wants(c)} ${c.page === "type" ? "Say yes when you have typed it." : "Say allow, or no."}`);
  const command = (c) => (c.what === "permission" ? c.code || /`([^`]+)`/.exec(c.t)?.[1] || "" : ""), grave = (c) => { const k = command(c); return !!k && (RISK.test(k) || PROGRAM.test(k)); };
  /** What can do harm for good is allowed only while he has it in front of him. */
  const hidden = async (c) => grave(c) && !(await can.page_("key", { name: "sees" }))?.v?.t;
  /** What a card wants, as a person would say it: the programs, never the command. What can do harm is said to be that. */
  function wants(c) { const p = programs(command(c)), where = / in ([\w. -]+)\?/.exec(c.t.replace(/`[^`]*`/, ""))?.[1]; return `${p ? `Claude wants to run ${p}${where ? ` in ${where}` : ""}.` : short(safe(c.t), 180)}${grave(c) ? " It can change or delete things for good, so look at it on the screen first." : ""}`; }
  /** A card of work he gave away: asked aloud, and his next clear yes counts. speak(t) -> {id, heard} of the mouth. false: another question is open, later. */
  function announce(chat, id, speak) {
    const open = () => can.cards(chat).find((x) => x.id === id), c = open(); if (!c) return true; if (ask && valid(ask)) return false; ask = null; if (c.what === "robot") return speak(HOLD), true; if (c.qs?.length) { part = null; speak(asked(c.qs[0])); return true; }
    const yes = c.buttons.find((b) => b[1] === "yes"); if (!yes) return speak("Something waits for you in the chat."), true; const say = short(`${wants(c)} ${may(c)}`, 300), key = (k, t) => async () => { if (!open()) return did("That is answered already."); if (k === "yes" && (await hidden(c))) return { ...bad(LOOK), tell: true }; await can.answer(chat, id, k); return did(t); };
    ask = { say, h: speak(say), until: Infinity, run: key("yes", `${yes[0]}.`), ...(c.buttons.some((b) => b[1] === "no") ? { no: key("no", "Not allowed.") } : {}) }; return true;
  }

  /** A command Kural knows. null: not this one after all. */
  async function run({ chat, project }, a, text) {
    switch (a.do) {
      case "quiet": can.hush(); return did();
      case "again": case "read": return (a.do === "again" && can.again()) || can.read(chat) || can.again() ? did() : bad("There is nothing to read.");
      case "speed": return did(can.faster(a.by));
      case "help": return { what: "did", say: HELP, tell: true };
      case "off": can.go("off"); return did("I stopped listening.");
      case "card": return CHAT;
      case "stopJob": can.go("stop", chat ? { id: chat } : {}); return did("Stopping the answer.");
      case "page": return show(a.name, undefined, PAGES[a.name]);
      case "theme": return show("theme", { mode: a.mode }, a.mode === "dark" ? "Dark mode." : "Light mode.");
      case "key": return show("key", { name: a.name }, KEYS[a.name]);
      case "shut": return (await shut()) || ((!a.bare || a.close) && (await shut("side"))) || (a.bare && a.close && project && can.page() === "code" ? nav(project, "closeTab") : bad(!a.bare ? "That is not open." : a.close ? "Nothing is open to close." : "There is nothing to cancel."));
      case "newChat": {
        if (!a.role) return show("new", undefined, "A new chat.");
        const l = (can.roles?.(project) || []).map((r) => ({ t: r.name, id: r.id, from: r.from === "project" ? "From the project" : r.from === "mine" ? "Yours" : "" })), r = N.choose(N.rank(a.role, l)); return several("", r, (x) => show("new", { role: x.id }, `A new chat as ${x.t}.`), (x) => x.from) || (a.heard ? CHAT : bad(`I know no role called ${short(a.role, 40)}.`)); }
      // a file of that name goes first when he said only the name ("open plugins"), unless the settings are in front of him
      case "set": {
        const l = a.bare && project && can.page() !== "settings" ? entries(await can.files(project)).filter((x) => N.split(x.ext ? x.t.slice(0, -x.ext.length - 1) : x.t).join("") === N.split(a.bare).join("")) : [];
        if (l.length) return several(project, l.length === 1 ? { one: l[0] } : { many: l.slice(0, 5) }, openFile(project), (x) => dir(x.path));
        return a.page === "Rules" ? show("key", { name: "rules" }, project ? "The rules of this project." : "Kural Rules.") : show("settings", { page: a.page }, SETS[a.page]); }
      case "changes": return show("changes", chat ? { id: chat } : {}, "The changes.");
      case "undoAll": return chat ? sure("Undo everything Kural changed in this chat. Shall I?", () => show("key", { name: "undoAll" }, "The files are as before.")) : bad("Open the chat first whose changes you mean.");
      case "clearChats": { const r = await can.page_("key", { name: "clearChats" }), away = () => can.page_("key", { name: "shut" }); if (!r?.ok || r.v?.no) return bad(r?.v?.no || CANT); return sure(`Delete all chats${r.v?.t ? ` of ${r.v.t}` : ""}. Shall I?`, () => show("key", { name: "clearYes" }, "Deleting the chats."), { no: async () => { await away(); return did(NOT); }, late: away }); }
      case "send": { const r = await can.page_("send"); return r?.ok && !r.v?.no ? did("Sent.") : bad(r?.v?.no || r?.v?.t || "The box is empty."); }
      case "clear": { const r = await can.page_("clear", { look: true }); if (!r?.ok || r.v?.no) return bad(r?.v?.no || CANT); } return sure("Clear the message. Shall I?", async () => { await can.page_("clear"); return did("Cleared."); });
      case "commit": return commit(chat, a.what);
      case "project": { const r = N.choose(N.rank(a.q, can.projects())); return several("", r, (x) => show("project", { id: x.id }, `Opened ${x.t}.`), (x) => x.about || "") || bad(`I found no project called “${short(a.q, 60)}”.`); }
    }
    if (!project) return bad("Open a project first.");
    if (a.do === "nav") return nav(project, a.what, a.q, a.what === "search" ? `Searching for “${short(a.q || "", 60)}”.` : a.word);
    // Claude runs them, so that a test that reaches a machine meets its card (a terminal would not ask)
    if (a.do === "tests") { const l = (await can.tests?.(project).catch(() => [])) || [], here = can.editor(project)?.path.split("/")[0], x = l.find((y) => y.repo === here) || l[0], of = l.length > 1 ? ` of ${x.repo}` : ""; return x ? sure(`Run the tests${of} with ${x.cmd}. Shall I?`, () => ({ ...CHAT, t: `Run the tests${of} with \`${x.cmd}\`.` })) : CHAT; }
    if (a.do === "folder") { const r = await folder(project, a.q); if (r) return r; const x = await choice({ chat, project }, text, true); return x.what === "chat" ? bad(`I found no folder called “${short(a.q, 60)}”.`) : x; }
    if (a.do === "delete") { const e = !a.q && can.editor(project)?.path, r = a.q ? await filesLike(project, a.q, a.all) : e ? { one: { path: e, t: base(e) } } : null; if (!r) return bad("No file is open in Code."); return several(project, r, (x) => sure(`Move ${x.t}${dir(x.path).includes("/") ? ` in ${dir(x.path)}` : ""} to the bin. Shall I?`, () => nav(project, "command", `voice:delete ${x.path}`, `${x.t} is in the bin.`)), (x) => dir(x.path)) || noFile(a.q); }
    if (a.do === "line") { const e = can.editor(project); if (!e) return bad("No file is open in Code."); const n = await can.lines(project, e.path); if (n && a.line > n) return bad(`This file has ${has(n)}.`); const to = n && a.to > n ? (n > a.line ? n : undefined) : a.to; can.open(project, e.path, a.line, to); return did(`Line ${a.line}${to ? ` to ${to}` : ""}.`); }
    if (a.do === "open") { const r = await several(project, (CUT.test(text) && (await begins(project, a.q))) || (await filesLike(project, a.q, a.all)), openFile(project, a), (x) => dir(x.path)); if (r) return r; const there = await choice({ chat, project }, text, true, false); if (there.what !== "chat") return there; const cut = await several(project, (await beginning(project, a.q)) || {}, openFile(project, a), (x) => dir(x.path)); if (cut) return cut; const x = await choice({ chat, project }, text, true); return x.what === "chat" && (a.sure || a.line || a.q.split(" ").length <= 2) ? noFile(a.q) : x; }
    if (a.do === "name") { const r = await named(project, a); if (r.what === "did" || r.what === "pick") return r; const x = await choice({ chat, project }, text, true); return x.what === "chat" ? r : x; }
    return null;
  }
  /** What is committed is said first. Never to the default branch: that wants its name typed. */
  async function commit(chat, what) {
    if (what === "main") return { ...bad("Main wants its name typed. Say show the changes, and commit it there."), tell: true };
    if (!chat) return bad("Open the chat first whose changes you mean."); const p = await can.plan(chat), l = (p?.repos || []).filter((r) => !r.stop), n = l.reduce((k, r) => k + r.files.length, 0); if (!n) return bad(p?.repos?.[0]?.why ? `${base(p.repos[0].repo)} ${p.repos[0].why}` : "This chat changed nothing. Your own changes are in Source Control.");
    const push = what === "push" && l.some((r) => r.remote); return sure(`Commit${push ? " and push" : ""} ${n} ${n === 1 ? "file" : "files"}${l.length > 1 ? ` in ${l.length} repositories` : ""} to ${p.branch}: “${short(l[0].msg.split("\n")[0], 100)}”. Shall I?`, async () => { try { await can.commit(chat, p, l.map((r) => r.repo), push ? "push" : "commit"); return did(push ? "Committing and pushing." : "Committing."); } catch (e) { return { ...bad(e.why === "ask" ? `${p.branch} is the main branch. Its name has to be typed.` : e.message), tell: true }; } });
  }
  // ---------- everything he could click
  const VERB = /^(?:click|press|push|tap|hit|open|show|show me|select|choose|pick|take|use|switch to|go to|turn on|change to|set)(?: on)? (?:the )?|(?: button| menu| tab| panel)$/g;
  function click(x) { const go = async () => { const r = await can.page_("act", { id: x.id, t: x.t }); return r?.ok ? did(`${short(x.t, 60)}.`) : bad(r?.v?.t || "That is not on the screen any more."); }; return HARM.test(x.t) || x.yes ? sure(`${short(x.t, 100)}. Shall I?`, go) : go(); }
  /** By its own name, or (asked_) by what Claude's quick model makes of the sentence. known: a command was understood but its file or name is not there. */
  async function choice({ chat, project }, text, known = false, asked_ = known) {
    const t = C.plain(text), n = t.split(" ").length; if (C.alone(text)) return CHAT; const all_ = (await can.screen()) || [], acts = all_.filter((x) => !x.off);
    if (n <= 7) { const bare = t.replace(VERB, ""), same = acts.filter((x) => { const y = C.plain(x.t); return y === t || y === bare || C.plain(x.t.split(": ").pop()) === bare; }); if (same.length) return several(project, same.length === 1 ? { one: same[0] } : { many: same.slice(0, 5) }, click, (x) => x.sub || ""); const off = n > 1 && all_.find((x) => x.off && [t, bare].includes(C.plain(x.t.split(": ").pop()))); if (off) return bad(`${short(off.t.split(": ").pop(), 60)}: not possible now.`);
      if (bare !== t && bare.length > 3 && !N.spoken(bare).ext) { const r = N.choose(N.rank(bare, acts.map((x) => ({ ...x, words: N.split(x.t.split(": ").pop()) })).filter((x) => x.words.length)).filter((x) => x.score > 0.82)); if (r.one || r.many) return several(project, r, click, (x) => x.sub || ""); } }      // misheard a little: "open world chart colors"
    if (!can.quick || !asked_) return CHAT;
    const [all, commands] = project ? await Promise.all([can.files(project).catch(() => []), can.commands(project, t).catch(() => [])]) : [[], []], files = [...new Set([...N.near(t, entries(all)).map((x) => x.path), ...(project ? can.recent(project).slice(0, 8) : [])])];
    const r = await choose(can.quick, { text, page: can.page(), project: can.projects().find((p) => p.id === project)?.t || "", file: project ? can.editor(project)?.path : "", acts, files, commands });
    if (r.none) return bad("I didn’t understand that."); if (!r.steps) return CHAT; let last = CHAT;
    for (const s of r.steps) {
      if (s.act) last = await click(s.act); else if (s.file) last = await openFile(project, s)({ path: s.file, t: base(s.file) }); else if (s.command) { const c = s.command, go = async () => { can.go("code"); const x = await can.ask(project, "nav", { what: "command", q: c.id }); return x?.ok ? did(`${c.t}.`) : bad(x?.v?.t || "That didn’t work."); }; last = await (c.yes ? sure(`${c.t}. Shall I?`, go) : go()); }
      else { const a = C.parse(s.say); last = a && a.do !== "machine" && !(known && (a.do === "open" || a.do === "name")) ? (await run({ chat, project }, a, s.say)) || CHAT : CHAT; }
      if (last.what !== "did") break;       // a yes, a number or a failure: the rest waits for his next words
    }
    return last;
  }
  /** 0: the page took the list away. */
  const pick = async (n) => { const l = list; list = null; if (!n) { ask = null; return did(); } const x = l?.l[n - 1]; return x ? x() : bad("This list is over."); };
  /** Nobody answered: the page took the question away. */
  const late = async () => { const q = ask; ask = null; await q?.late?.(); return q ? { ...did(LATE), tell: true } : did(); };
  /** The talker found that the program itself is meant. */
  const program = (at, text) => { list = ask = null; return choice(at, text, false, true); };
  /** His own words are the answer to a question card. */
  async function free(at, text) {
    const c = can.cards(at.chat).findLast((x) => x.qs?.length && x.what === "question"); if (!c) return bad("No question is open."); if (part?.id !== c.id) part = { id: c.id, answers: {} };
    const now = c.qs.find((x) => !(x.q in part.answers)); part.answers[now.q] = text; const next = c.qs.find((x) => !(x.q in part.answers)); if (next) return { what: "did", say: asked(next), tell: true }; const all = part.answers; part = null; await can.picks(at.chat, c.id, all); return did("Answered.");
  }
  return { meaning, pick, late, talks, program, free, announce, get asks() { return !!ask && valid(ask); } };
};
Object.assign(module.exports, { HOLD, NO_STOP, FIRST, NOT, HARM, LATE, LOOK, RISK, PROGRAM });
